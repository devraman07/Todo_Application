import { db } from "../../db/index.js";
import { tasks } from "../../schemas/index.js";
import { eq, desc, and } from "drizzle-orm";

export const todoRepository = {
  async create(todoData) {
    const [todo] = await db.insert(tasks).values(todoData).returning();
    return todo;
  },

  async findById(id) {
    const [todo] = await db
      .select()
      .from(tasks)
      .where(eq(tasks.id, id));

    return todo;
  },

  async findByUserId(userId, { category, priority, limit = 50, offset = 0 } = {}) {
    const conditions = [eq(tasks.userId, userId)];

    if (category) conditions.push(eq(tasks.category, category));
    if (priority !== undefined) conditions.push(eq(tasks.priority, priority));

    return await db
      .select()
      .from(tasks)
      .where(and(...conditions))
      .orderBy(desc(tasks.createdAt))
      .limit(limit)
      .offset(offset);
  },

  async findAll({ category, priority, limit = 50, offset = 0 } = {}) {
    const conditions = [];

    if (category) conditions.push(eq(tasks.category, category));
    if (priority !== undefined) conditions.push(eq(tasks.priority, priority));

    return await db
      .select()
      .from(tasks)
      .where(conditions.length > 0 ? and(...conditions) : undefined)
      .orderBy(desc(tasks.createdAt))
      .limit(limit)
      .offset(offset);
  },

  async update(id, todoData) {
    const [todo] = await db
      .update(tasks)
      .set({ ...todoData, updatedAt: new Date() })
      .where(eq(tasks.id, id))
      .returning();

    return todo;
  },

  async delete(id) {
    const [todo] = await db
      .delete(tasks)
      .where(eq(tasks.id, id))
      .returning();

    return todo;
  },
};