import { db } from "../../db/index.js";
import { todos } from "../../schemas/index.js";
import { eq, desc, and } from "drizzle-orm";

export const todoRepository = {
  async create(todoData) {
    const [todo] = await db.insert(todos).values(todoData).returning();
    return todo;
  },

  async findById(id) {
    const [todo] = await db.select().from(todos).where(eq(todos.id, id));
    return todo;
  },

  async findByUserId(userId, { category, priority, limit = 50, offset = 0 } = {}) {
    const conditions = [eq(todos.createdBy, userId)];

    if (category) conditions.push(eq(todos.category, category));
    if (priority) conditions.push(eq(todos.priority, priority));

    return await db
      .select()
      .from(todos)
      .where(and(...conditions))
      .orderBy(desc(todos.createdAt))
      .limit(limit)
      .offset(offset);
  },

  async findAll({ category, priority, limit = 50, offset = 0 } = {}) {
    const conditions = [];

    if (category) conditions.push(eq(todos.category, category));
    if (priority) conditions.push(eq(todos.priority, priority));

    return await db
      .select()
      .from(todos)
      .where(conditions.length > 0 ? and(...conditions) : undefined)
      .orderBy(desc(todos.createdAt))
      .limit(limit)
      .offset(offset);
  },

  async update(id, todoData) {
    const [todo] = await db
      .update(todos)
      .set({ ...todoData, updatedAt: new Date() })
      .where(eq(todos.id, id))
      .returning();
    return todo;
  },

  async delete(id) {
    const [todo] = await db.delete(todos).where(eq(todos.id, id)).returning();
    return todo;
  },
};