import { db } from "../../db/index.js";
import { tasks } from "../../schemas/index.js";
import { eq, isNull, gte, lt, gt, desc, asc, sql, and } from "drizzle-orm";


export const todoRepository = {
  async create({ userId, category, title, notes, priority, dueAt }, tx) {
    const dbClient = tx || db;
    // dueAt is already a Date (validated by bodyToDB/service layer) or undefined
    const [todo] = await dbClient.insert(tasks).values({
      userId,
      category,
      title,
      notes,
      priority,
      dueAt,
    }).returning();
    return todo;
  },

  async findById(id) {
    const [todo] = await db
      .select()
      .from(tasks)
      .where(eq(tasks.id, id));

    return todo;
  },

  async findByUserId(userId, { status, due, date, q, sort, order, limit = 50, offset = 0, category } = {}) {
    const conditions = [eq(tasks.userId, userId)];

    if (category) {
      conditions.push(eq(tasks.category, category));
    }

    // Status filter
    if (status === 'completed') {
      conditions.push(isNull(tasks.completedAt).not());
    } else if (status === 'all') {
      // No additional filter
    } else {
      // default 'open' - completed tasks have completedAt set
      conditions.push(isNull(tasks.completedAt));
    }

    // Due date filter using dueAt (timestamptz)
    if (due) {
      if (due === 'today') {
        if (!date) throw new Error('date is required for due=today');
        conditions.push(lte(tasks.dueAt, sql`${date}T00:00:00.000Z`));
      } else if (due === 'overdue') {
        if (!date) throw new Error('date is required for due=overdue');
        conditions.push(lt(tasks.dueAt, sql`${date}T00:00:00.000Z`));
      } else if (due === 'upcoming') {
        if (!date) throw new Error('date is required for due=upcoming');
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
    const allowedFields = ['title', 'notes', 'priority', 'dueAt'];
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

  // Get tasks due on or before a date
  async getDueTasks(userId, date, { q, sort, order, limit = 50, cursor, category } = {}) {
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
      query = query.limit(limit + 1);
    }

    const data = await query;
    const hasMore = data.length > limit;
    const pageData = hasMore ? data.slice(0, -1) : data;
    const nextCursor = hasMore ? data[data.length - 1].id : null;

    return { data: pageData, page: { limit: limit || 50, hasMore, nextCursor } };
  },

  // Get tasks due after a date (upcoming)
  async getUpcomingTasks(userId, date, { q, sort, order, limit = 50, cursor, category } = {}) {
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
      query = query.limit(limit + 1);
    }

    const data = await query;
    const hasMore = data.length > limit;
    const pageData = hasMore ? data.slice(0, -1) : data;
    const nextCursor = hasMore ? data[data.length - 1].id : null;

    return { data: pageData, page: { limit: limit || 50, hasMore, nextCursor } };
  },

  // Get completed tasks (tasks with completedAt set)
  async getCompletedTasks(userId, { q, sort, order, limit = 50, cursor, category } = {}) {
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
      query = query.limit(limit + 1);
    }

    const data = await query;
    const hasMore = data.length > limit;
    const pageData = hasMore ? data.slice(0, -1) : data;
    const nextCursor = hasMore ? data[data.length - 1].id : null;

    return { data: pageData, page: { limit: limit || 50, hasMore, nextCursor } };
  },
};