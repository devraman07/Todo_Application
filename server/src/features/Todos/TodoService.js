import { todoRepository } from "./TodoRepository.js";
import { db } from "../../db/index.js";
import { eq, isNull, gte, lt, gt, desc, asc, sql, and } from "drizzle-orm";
import { tasks } from "../../schemas/index.js";
import { idempotencyRepository } from "./idempotencyRepository.js";

export const todoService = {
  async createTodo(userId, { category, title, notes, priority, dueAt }, idempotencyKey) {
    // If no idempotency key, just create the todo
    if (!idempotencyKey) {
      return await todoRepository.create({ userId, category, title, notes, priority, dueAt });
    }

    // With idempotency key: wrap key reservation, task creation, and response save in a single transaction
    return await db.transaction(async (tx) => {
      const { status, record } = await idempotencyRepository.getOrReserveKey(
        userId,
        idempotencyKey,
        "/tasks",
        "POST",
        { category, title, notes, priority, dueAt },
        tx // pass transaction to use the same tx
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

      // Create the todo within the same transaction
      const todo = await todoRepository.create({
        userId,
        category,
        title,
        notes,
        priority,
        dueAt,
      }, tx);

      // Save response within the same transaction
      await idempotencyRepository.saveResponse(userId, idempotencyKey, 201, todo, tx);

      return todo;
    });
  },

  async getDueTasks(userId, { date, q, sort, order, limit, cursor, category } = {}) {
    const conditions = [eq(tasks.userId, userId), lte(tasks.dueAt, sql`${date}T00:00:00.000Z`)];

    if (category) {
      conditions.push(eq(tasks.category, category));
    }

    // Search query
    if (q) {
      conditions.push(sql`to_tsvector('simple', ${tasks.title}) @@ plainto_tsquery('simple', ${q})`);
    }

    // Sort
    const sortField = sort || 'dueAt';
    const sortOrder = order === 'desc' ? desc : asc;
    let orderByExpr;
    if (sortField === 'dueAt') {
      orderByExpr = sortOrder(tasks.dueAt.nullsLast());
    } else if (sortField === 'priority') {
      orderByExpr = sortOrder(tasks.priority);
    } else if (sortField === 'createdAt') {
      orderByExpr = sortOrder(tasks.createdAt);
    } else {
      orderByExpr = desc(tasks.dueAt.nullsLast());
    }

    // Pagination with cursor
    let query = db.select().from(tasks).where(and(...conditions)).orderBy(orderByExpr);

    if (cursor) {
      const cursorId = cursor;
      query = query.where(tasks.id < cursorId);
    }

    if (limit) {
      query = query.limit(limit + 1); // Get one extra to determine hasMore
    }

    const data = await query;
    const hasMore = data.length > limit;
    const pageData = hasMore ? data.slice(0, -1) : data;
    const nextCursor = hasMore ? data[data.length - 1].id : null;

    return { data: pageData, page: { limit: limit || 50, hasMore, nextCursor } };
  },

  async getUpcomingTasks(userId, { date, q, sort, order, limit, cursor, category } = {}) {
    const conditions = [eq(tasks.userId, userId), gt(tasks.dueAt, sql`${date}T00:00:00.000Z`)];

    if (category) {
      conditions.push(eq(tasks.category, category));
    }

    // Search query
    if (q) {
      conditions.push(sql`to_tsvector('simple', ${tasks.title}) @@ plainto_tsquery('simple', ${q})`);
    }

    // Sort
    const sortField = sort || 'dueAt';
    const sortOrder = order === 'desc' ? desc : asc;
    let orderByExpr;
    if (sortField === 'dueAt') {
      orderByExpr = sortOrder(tasks.dueAt.nullsLast());
    } else if (sortField === 'priority') {
      orderByExpr = sortOrder(tasks.priority);
    } else if (sortField === 'createdAt') {
      orderByExpr = sortOrder(tasks.createdAt);
    } else {
      orderByExpr = asc(tasks.dueAt.nullsLast());
    }

    // Pagination with cursor
    let query = db.select().from(tasks).where(and(...conditions)).orderBy(orderByExpr);

    if (cursor) {
      const cursorId = cursor;
      query = query.where(tasks.id < cursorId);
    }

    if (limit) {
      query = query.limit(limit + 1); // Get one extra to determine hasMore
    }

    const data = await query;
    const hasMore = data.length > limit;
    const pageData = hasMore ? data.slice(0, -1) : data;
    const nextCursor = hasMore ? data[data.length - 1].id : null;

    return { data: pageData, page: { limit: limit || 50, hasMore, nextCursor } };
  },

  async getCompletedTasks(userId, { q, sort, order, limit, cursor, category } = {}) {
    const conditions = [eq(tasks.userId, userId), isNull(tasks.completedAt).not()];

    if (category) {
      conditions.push(eq(tasks.category, category));
    }

    // Search query
    if (q) {
      conditions.push(sql`to_tsvector('simple', ${tasks.title}) @@ plainto_tsquery('simple', ${q})`);
    }

    // Sort
    const sortField = sort || 'dueAt';
    const sortOrder = order === 'desc' ? desc : asc;
    let orderByExpr;
    if (sortField === 'dueAt') {
      orderByExpr = sortOrder(tasks.dueAt.nullsLast());
    } else if (sortField === 'priority') {
      orderByExpr = sortOrder(tasks.priority);
    } else if (sortField === 'createdAt') {
      orderByExpr = sortOrder(tasks.createdAt);
    } else {
      orderByExpr = asc(tasks.dueAt.nullsLast());
    }

    // Pagination with cursor
    let query = db.select().from(tasks).where(and(...conditions)).orderBy(orderByExpr);

    if (cursor) {
      const cursorId = cursor;
      query = query.where(tasks.id < cursorId);
    }

    if (limit) {
      query = query.limit(limit + 1); // Get one extra to determine hasMore
    }

    const data = await query;
    const hasMore = data.length > limit;
    const pageData = hasMore ? data.slice(0, -1) : data;
    const nextCursor = hasMore ? data[data.length - 1].id : null;

    return { data: pageData, page: { limit: limit || 50, hasMore, nextCursor } };
  },

  async getTodoById(id, userId) {
    const todo = await todoRepository.findById(id);
    if (!todo) {
      throw new Error("Todo not found");
    }
    if (todo.userId !== userId) {
      throw new Error("Unauthorized");
    }
    return todo;
  },

  async getUserTodos(userId, filters = {}) {
    const { status, due, date, q, sort, order, limit, cursor, category } = filters;
    const conditions = [eq(tasks.userId, userId)];

    if (category) {
      conditions.push(eq(tasks.category, category));
    }

    // Status filter
    if (status === 'completed') {
      conditions.push(isNull(tasks.completedAt));
    } else if (status === 'all') {
      // No additional filter for status - return all
    } else {
      // default 'open' - completed tasks are null completedAt
      conditions.push(isNull(tasks.completedAt));
    }

    // Due date filter using dueAt (timestamptz)
    if (due) {
      if (due === 'today') {
        if (!date) {
          const error = new Error('date is required for due=today');
          error.status = 400;
          error.code = "VALIDATION_FAILED";
          throw error;
        }
        // due today or earlier and open - use server clock date at start of request
        conditions.push(lte(tasks.dueAt, sql`${date}T00:00:00.000Z`));
      } else if (due === 'overdue') {
        if (!date) {
          const error = new Error('date is required for due=overdue');
          error.status = 400;
          error.code = "VALIDATION_FAILED";
          throw error;
        }
        conditions.push(lt(tasks.dueAt, sql`${date}T00:00:00.000Z`));
      } else if (due === 'upcoming') {
        if (!date) {
          const error = new Error('date is required for due=upcoming');
          error.status = 400;
          error.code = "VALIDATION_FAILED";
          throw error;
        }
        conditions.push(gt(tasks.dueAt, sql`${date}T00:00:00.000Z`));
      } else if (due === 'none') {
        conditions.push(isNull(tasks.dueAt));
      }
    }

    // Search query
    if (q) {
      conditions.push(sql`to_tsvector('simple', ${tasks.title}) @@ plainto_tsquery('simple', ${q})`);
    }

    // Sort
    const sortField = sort || 'dueAt';
    const sortOrder = order === 'desc' ? desc : asc;
    let orderByExpr;
    if (sortField === 'dueAt') {
      orderByExpr = sortOrder(tasks.dueAt.nullsLast());
    } else if (sortField === 'priority') {
      orderByExpr = sortOrder(tasks.priority);
    } else if (sortField === 'createdAt') {
      orderByExpr = sortOrder(tasks.createdAt);
    } else {
      orderByExpr = desc(tasks.dueAt.nullsLast());
    }

    // Pagination with cursor
    let query = db.select().from(tasks).where(and(...conditions)).orderBy(orderByExpr);

    if (cursor) {
      // Cursor-based pagination - id as tie-breaker
      const cursorId = cursor; // opaque cursor, decode as needed
      query = query.where(tasks.id < cursorId);
    }

    if (limit) {
      query = query.limit(limit + 1); // Get one extra to determine hasMore
    }

    const data = await query;
    const hasMore = data.length > limit;
    const pageData = hasMore ? data.slice(0, -1) : data;
    const nextCursor = hasMore ? data[data.length - 1].id : null;

    return { data: pageData, page: { limit: limit || 50, hasMore, nextCursor } };
  },

  async updateTodo(id, userId, { title, notes, priority, dueAt, category, version }) {
    const todo = await todoRepository.findById(id);
    if (!todo) {
      throw new Error("Todo not found");
    }
    if (todo.userId !== userId) {
      throw new Error("Unauthorized");
    }

    // Check if only version is sent (no actual changes)
    const hasActualChanges = title !== undefined ||
                             notes !== undefined ||
                             priority !== undefined ||
                             dueAt !== undefined ||
                             category !== undefined;
    if (!hasActualChanges) {
      throw new Error("At least one field to update is required");
    }

    // Version check for concurrent updates
    if (version !== undefined && version !== todo.version) {
      throw new Error("This task was changed elsewhere. Reload and try again.");
    }

    const [updated] = await todoRepository.update(id, {
      title,
      notes,
      priority,
      dueAt,
      category,
      version: todo.version + 1,
      updatedAt: new Date(),
    });

    // Important: completedAt must NOT be changed by PATCH
    // Only complete/reopen endpoints should change completedAt
    if (updated.completedAt !== undefined) {
      // Remove completedAt if it was somehow set
      delete updated.completedAt;
    }

    return updated;
  },

  async deleteTodo(id, userId) {
    const todo = await todoRepository.findById(id);
    if (!todo) {
      throw new Error("Todo not found");
    }
    if (todo.userId !== userId) {
      throw new Error("Unauthorized");
    }
    return await todoRepository.delete(id);
  },

  async completeTodo(id, userId) {
    const todo = await todoRepository.findById(id);
    if (!todo) {
      throw new Error("Todo not found");
    }
    if (todo.userId !== userId) {
      throw new Error("Unauthorized");
    }

    // Idempotent: if already completed, return existing state
    if (todo.completedAt) {
      return todo;
    }

    const now = new Date();
    const [updated] = await todoRepository.update(id, {
      completedAt: now,
      version: todo.version + 1,
      updatedAt: now,
    });

    return updated;
  },

  async reopenTodo(id, userId) {
    const todo = await todoRepository.findById(id);
    if (!todo) {
      throw new Error("Todo not found");
    }
    if (todo.userId !== userId) {
      throw new Error("Unauthorized");
    }

    // Idempotent: if already open, return existing state
    if (!todo.completedAt) {
      return todo;
    }

    const [updated] = await todoRepository.update(id, {
      completedAt: null,
      version: todo.version + 1,
      updatedAt: new Date(),
    });

    return updated;
  },
};