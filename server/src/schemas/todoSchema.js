import { pgTable, uuid, varchar, text, timestamp, integer, smallint, date, foreignKey, index, sql } from "drizzle-orm/pg-core";

// Import users table reference (we only need the table object for references)
import { users } from "./userSchema.js";
import { lists } from "./lists.js";

const timestamps = {
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().default(sql`now()`),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().default(sql`now()`),
};

// ─── tasks ───────────────────────────────────────────────
export const tasks = pgTable("tasks", {
  id: uuid("id").primaryKey().default(sql`gen_random_uuid()`),
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  listId: uuid("list_id").notNull(),
  title: varchar("title", { length: 255 }).notNull(),
  notes: text("notes"),
  priority: smallint("priority").notNull().default(1),
  dueDate: date("due_date", { mode: "string" }), // 'YYYY-MM-DD', no time zone
  completedAt: timestamp("completed_at", { withTimezone: true }),
  version: integer("version").notNull().default(1),
  ...timestamps,
}, (t) => [
  // Composite FK: the list must belong to the same user as the task
  foreignKey({
    name: "tasks_list_owner_fk",
    columns: [t.listId, t.userId],
    foreignColumns: [lists.id, lists.userId],
  }).onDelete("restrict"),

  index("idx_tasks_user_list").on(t.userId, t.listId),
  index("idx_tasks_open_due")
    .on(t.userId, t.dueDate)
    .where(sql`${t.completedAt} is null`),
  index("idx_tasks_user_completed").on(t.userId, t.completedAt),
  index("idx_tasks_title_search")
    .using("gin", sql`to_tsvector('simple', ${t.title})`),

  check("tasks_title_not_blank", sql`length(trim(${t.title})) > 0`),
  check("tasks_notes_max", sql`length(${t.notes}) <= 5000`),
  check("tasks_priority_range", sql`${t.priority} between 0 and 2`),
  check("tasks_version_positive", sql`${t.version} >= 1`),
]);