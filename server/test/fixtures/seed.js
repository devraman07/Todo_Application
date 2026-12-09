import { db } from "../../src/db/index.js";
import { users, tasks, idempotencyKeys, refreshTokens } from "../../src/schemas/index.js";
import bcrypt from "bcryptjs";

// Reset and seed the database
export const seedFixtures = {
  // Sample user for testing
  users: {
    ana: {
      email: "ana@example.com",
      password: "correct-horse-battery-9",
      displayName: "Ana",
    },
    rateuser: {
      email: "rateuser@example.com",
      password: "correct-horse-battery-9",
      displayName: "Rate",
    },
    pending: {
      email: "pending@example.com",
      password: "test-pw",
      displayName: "Pending",
    },
  },
};

// Add resetAndSeed and db helper directly to db object for test expectations
db.resetAndSeed = async () => {
  // Clear all tables
  await db.delete(tasks);
  await db.delete(idempotencyKeys);
  await db.delete(refreshTokens);
  await db.delete(users);

  // Don't pre-create users - tests register their own users
  // Just ensure the database is clean
};

db.users = {
  insert: async (data) => {
    return await db.insert(users).values(data).returning();
  }
};

export { db };