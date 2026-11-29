import { db } from "../../db/index.js";
import { tasks, lists } from "../../schemas/index.js";
import { and, eq, isNull } from "drizzle-orm";

export const todoRepository = {
  async create(todoData, tx) {
    const dbClient = tx || db;
    // Resolve listId: if omitted, default to user's Inbox; if provided, validate ownership
    const { userId, listId, ...rest } = todoData;

    let resolvedListId = listId;
    if (!resolvedListId) {
      // Default to Inbox - find the user's Inbox list
      const [inboxList] = await dbClient.select().from(lists).where(and(eq(lists.userId, userId), isNull(lists.isInbox)));
      if (!inboxList) {
        const error = new Error("Inbox list not found for user");
        error.status = 404;
        error.code = "NOT_FOUND";
        throw error;
      }
      resolvedListId = inboxList.id;
    } else {
      // Validate that the provided listId belongs to the user
      const [list] = await dbClient.select().from(lists).where(and(eq(lists.id, resolvedListId), eq(lists.userId, userId)));
      if (!list) {
        const error = new Error("List not found or does not belong to user");
        error.status = 404;
        error.code = "NOT_FOUND";
        throw error;
      }
    }

    const [todo] = await dbClient.insert(tasks).values({ ...rest, userId, listId: resolvedListId }).returning();
    return todo;
  },

  async findById(id) {
    const [todo] = await db
      .select()
      .from(tasks)
      .where(eq(tasks.id, id));

    return todo;
  },

  async findByUserId(userId, { status, due, date, q, sort, order, limit = 50, offset = 0 } = {}) {
    const conditions = [eq(tasks.userId, userId)];

    // Status filter
    if (status === 'completed') {
      conditions.push(isNull(tasks.completedAt).not());
    } else if (status === 'all') {
      // No additional filter
    } else {
      // default 'open' - completed tasks have completedAt set
      conditions.push(isNull(tasks.completedAt));
    }

    // Due date filter
    if (due) {
      if (due === 'today') {
        if (!date) throw new Error('date is required for due=today');
        conditions.push(gte(tasks.dueDate, date));
      } else if (due === 'overdue') {
        if (!date) throw new Error('date is required for due=overdue');
        conditions.push(lt(tasks.dueDate, date));
      } else if (due === 'upcoming') {
        if (!date) throw new Error('date is required for due=upcoming');
        conditions.push(gt(tasks.dueDate, date));
      } else if (due === 'none') {
        conditions.push(isNull(tasks.dueDate));
      }
    }

    // Search query
    if (q) {
      conditions.push(sql`to_tsvector('simple', ${tasks.title}) @@ plainto_tsquery('simple', ${q})`);
    }

    // Sort
    const sortField = sort || 'dueDate';
    const sortOrder = order === 'desc' ? desc : asc;
    let orderByExpr;
    if (sortField === 'dueDate') {
      orderByExpr = sortOrder(tasks.dueDate.nullsLast());
    } else if (sortField === 'priority') {
      orderByExpr = sortOrder(tasks.priority);
    } else if (sortField === 'createdAt') {
      orderByExpr = sortOrder(tasks.createdAt);
    } else {
      orderByExpr = desc(tasks.dueDate.nullsLast());
    }

    return await db
      .select()
      .from(tasks)
      .where(and(...conditions))
      .orderBy(orderByExpr)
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
    // Extract version from todoData for version check
    const { version, ...updateData } = todoData;

    // Check version if provided
    if (version !== undefined) {
      const [existing] = await db
        .select()
        .from(tasks)
        .where(eq(tasks.id, id));

      if (existing.version !== version) {
        throw new Error("This task was changed elsewhere. Reload and try again.");
      }
    }

    const [todo] = await db
      .update(tasks)
      .set({ ...updateData, updatedAt: new Date() })
      .where(eq(tasks.id, id))
      .returning();

    // Important: completedAt must NOT be changed by PATCH through the repository
    // The service layer handles this - but we ensure only proper fields are updated
    const allowedFields = ['title', 'notes', 'priority', 'dueDate', 'listId'];
    const filteredUpdate = {};
    for (const key of Object.keys(updateData)) {
      if (allowedFields.includes(key)) {
        filteredUpdate[key] = updateData[key];
      }
    }

    return { ...todo, ...filteredUpdate, updatedAt: new Date() };
  },

  async delete(id) {
    const [todo] = await db
      .delete(tasks)
      .where(eq(tasks.id, id))
      .returning();

    return todo;
  },
};