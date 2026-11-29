import { db } from "../../db/index.js";
import { lists, tasks } from "../../schemas/index.js";
import { eq, isNull, and, sql } from "drizzle-orm";

export const listsRepository = {
  async findByUserId(userId, { status, name } = {}) {
    const conditions = [eq(lists.userId, userId)];

    if (status === 'open') {
      conditions.push(isNull(lists.completedAt));
    } else if (status === 'completed') {
      conditions.push(isNot(lists.completedAt));
    }

    if (name) {
      conditions.push(eq(lists.name, name));
    }

    return await db.select().from(lists).where(and(...conditions));
  },

  async findInbox(userId) {
    const [inboxList] = await db.select().from(lists).where(
      and(eq(lists.userId, userId), isNull(lists.isInbox))
    );
    return inboxList;
  },

  async createList(userId, name) {
    const [list] = await db.insert(lists).values({
      userId,
      name,
      isInbox: false,
      position: 0,
    }).returning();
    return list;
  },

  async getCounts(userId) {
    const [result] = await db.select({
      openTasks: sql`count(case when ${tasks.completedAt} is null then 1 end)`,
      completedTasks: sql`count(case when ${tasks.completedAt} is not null then 1 end)`,
    }).from(tasks).where(eq(tasks.userId, userId));

    return {
      openTasks: Number(result.openTasks),
      completedTasks: Number(result.completedTasks),
    };
  },

  async setPosition(userId, listId, position) {
    await db.update(lists)
      .set({ position })
      .where(and(eq(lists.id, listId), eq(lists.userId, userId)));
  },

  async deleteList(userId, listId) {
    const [deleted] = await db.delete(lists)
      .where(and(eq(lists.id, listId), eq(lists.userId, userId)))
      .returning();

    return deleted ? deleted.id : null;
  },

  async renameList(userId, listId, newName) {
    const [updated] = await db.update(lists)
      .set({ name: newName })
      .where(and(eq(lists.id, listId), eq(lists.userId, userId)))
      .returning();

    return updated;
  },
};