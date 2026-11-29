import { db } from "../../src/db/index.js";
import { users, lists, tasks, idempotencyKeys, refreshTokens } from "../../src/schemas/index.js";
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
  await db.delete(lists);
  await db.delete(users);

  const passwordHashAna = await bcrypt.hash("correct-horse-battery-9", 12);
  const passwordHashRate = await bcrypt.hash("correct-horse-battery-9", 12);
  const passwordHashPending = await bcrypt.hash("test-pw", 12);

  const now = new Date();

  // Insert users
  const [ana] = await db.insert(users).values({
    email: "ana@example.com",
    passwordHash: passwordHashAna,
    displayName: "Ana",
  }).returning();

  const [rate] = await db.insert(users).values({
    email: "rateuser@example.com",
    passwordHash: passwordHashRate,
    displayName: "Rate",
  }).returning();

  // Insert inbox lists
  await db.insert(lists).values([
    {
      userId: ana.id,
      name: "Inbox",
      isInbox: true,
    },
    {
      userId: rate.id,
      name: "Inbox",
      isInbox: true,
    },
  ]);
};

db.users = {
  insert: async (data) => {
    return await db.insert(users).values(data).returning();
  }
};

export { db };