// Transaction: Create task with idempotency key
// Wraps key reservation, task creation, and response storage in a single transaction.
// Reuses repository functions with the transaction executor.

import { idempotencyRepository } from "../../features/Todos/idempotencyRepository.js";
import { todoRepository } from "../../features/Todos/TodoRepository.js";
import { bodyToDB } from "../../features/Todos/taskMapper.js";

/**
 * Creates a task with idempotency key protection, running inside a database transaction.
 * @param {object} input - { userId, category, title, notes, priority, dueAt, idempotencyKey, endpointPath, method }
 * @param {object} input.userId - User UUID
 * @param {string} input.category - Task category
 * @param {string} input.title - Task title
 * @param {string|null} input.notes - Optional task notes
 * @param {number} input.priority - Task priority (0-2)
 * @param {string|Date|null} input.dueAt - Optional due timestamp
 * @param {string} input.idempotencyKey - Idempotency key from request header
 * @param {string} input.endpointPath - Path for idempotency key storage (e.g. "/tasks")
 * @param {string} input.method - HTTP method (e.g. "POST")
 * @returns {object} The created task or replayed response
 * @throws {Error} With status 409 if idempotency key reused with different body
 */
export async function createTaskWithIdempotency(input) {
  const { userId, category, title, notes, priority, dueAt, idempotencyKey, endpointPath, method } = input;

  return await db.transaction(async (tx) => {
    const { status, record } = await idempotencyRepository.getOrReserveKey(
      userId,
      idempotencyKey,
      endpointPath,
      method,
      { category, title, notes, priority, dueAt },
      tx
    );

    if (status === "CONFLICT") {
      const error = new Error("Idempotency-Key used with different request body");
      error.status = 409;
      throw error;
    }
    if (status === "EXISTS") {
      return JSON.parse(record.responseBody);
    }
    if (status === "PROCESSING") {
      const error = new Error("Request already processing");
      error.status = 409;
      throw error;
    }

    // Convert request body values to database-ready values (string -> Date conversion)
    const dbValues = bodyToDB({ category, title, notes, priority, dueAt });

    // Create the todo within the same transaction
    const todo = await todoRepository.create({
      userId,
      category: dbValues.category,
      title: dbValues.title,
      notes: dbValues.notes,
      priority: dbValues.priority,
      dueAt: dbValues.dueAt,
    }, tx);

    // Save response within the same transaction
    await idempotencyRepository.saveResponse(userId, idempotencyKey, 201, todo, tx);

    return todo;
  });
}
