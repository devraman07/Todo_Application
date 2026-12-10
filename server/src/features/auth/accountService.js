import { db } from "../../db/index.js";
import { users, tasks } from "../../schemas/index.js";
import { eq, and } from "drizzle-orm";
import bcrypt from "bcryptjs";
import crypto from "crypto";

export const accountService = {
  // Export all user data
  async exportUserData(userId) {
    // Get user
    const user = await db.query.users.findFirst({
      where: eq(users.id, userId),
    });

    if (!user) {
      const error = new Error("User not found");
      error.status = 404;
      error.code = "NOT_FOUND";
      throw error;
    }

    // Get all tasks for user
    const userTasks = await db.query.tasks.findMany({
      where: eq(tasks.userId, userId),
      orderBy: (tasks, { asc }) => [asc(tasks.createdAt)],
    });

    return {
      exportedAt: new Date().toISOString(),
      user: {
        id: user.id,
        email: user.email,
        displayName: user.displayName,
        createdAt: user.createdAt.toISOString(),
      },
      tasks: userTasks.map((task) => ({
        id: task.id,
        category: task.category,
        title: task.title,
        notes: task.notes,
        priority: task.priority,
        dueAt: task.dueAt?.toISOString() || null,
        completedAt: task.completedAt?.toISOString() || null,
        createdAt: task.createdAt.toISOString(),
        updatedAt: task.updatedAt.toISOString(),
        version: task.version,
      })),
    };
  },

  // Schedule account deletion
  async scheduleDeletion(userId, password) {
    // Get user with password hash
    const user = await db.query.users.findFirst({
      where: eq(users.id, userId),
    });

    if (!user) {
      const error = new Error("User not found");
      error.status = 404;
      error.code = "NOT_FOUND";
      throw error;
    }

    // Verify password
    const isPasswordValid = await bcrypt.compare(password, user.passwordHash);
    if (!isPasswordValid) {
      const error = new Error("Password is incorrect.");
      error.status = 401;
      error.code = "UNAUTHENTICATED";
      throw error;
    }

    // Check if already scheduled
    if (user.deletedAt) {
      return {
        scheduledDeletionAt: user.deletedAt.toISOString(),
        message:
          "Your account will be permanently deleted on the date shown. Log in before then to cancel.",
      };
    }

    // Schedule deletion in 14 days
    const scheduledDeletionAt = new Date(Date.now() + 14 * 24 * 60 * 60 * 1000);

    await db
      .update(users)
      .set({ deletedAt: scheduledDeletionAt })
      .where(eq(users.id, userId));

    return {
      scheduledDeletionAt: scheduledDeletionAt.toISOString(),
      message:
        "Your account will be permanently deleted on the date shown. Log in before then to cancel.",
    };
  },

  // Cancel account deletion
  async cancelDeletion(userId) {
    const user = await db.query.users.findFirst({
      where: eq(users.id, userId),
    });

    if (!user) {
      const error = new Error("User not found");
      error.status = 404;
      error.code = "NOT_FOUND";
      throw error;
    }

    // Clear deletedAt
    await db
      .update(users)
      .set({ deletedAt: null })
      .where(eq(users.id, userId));
  },
};