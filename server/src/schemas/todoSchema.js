import { pgTable, serial, text, timestamp, integer, pgEnum } from "drizzle-orm/pg-core";
import { users } from "./userSchema.js";

export const categoryEnum = pgEnum("category", ["personal", "work", "shopping", "health", "other"]);
export const priorityEnum = pgEnum("priority", ["low", "medium", "high", "urgent"]);

export const todos = pgTable("todos", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  description: text("description"),
  category: categoryEnum("category").default("personal").notNull(),
  priority: priorityEnum("priority").default("medium").notNull(),
  createdBy: integer("created_by")
    .references(() => users.id, { onDelete: "cascade" })
    .notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});