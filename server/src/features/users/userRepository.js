import { db } from "../../db/index.js";
import { users } from "../../schemas/index.js";
import { eq, sql } from "drizzle-orm";

export const userRepository = {
  async create(userData, tx) {
    const client = tx || db;
    const [user] = await client
      .insert(users)
      .values(userData)
      .returning();

    return user;
  },

  async findById(id, tx) {
    const client = tx || db;
    const result = await client.query.users.findFirst({
      where: eq(users.id, id),
    });
    return result;
  },

  async findByEmail(email, tx) {
    // Normalize email to lowercase for case-insensitive lookup
    const normalizedEmail = email.trim().toLowerCase();
    const client = tx || db;
    const [user] = await client
      .select()
      .from(users)
      .where(sql`lower(${users.email}) = ${normalizedEmail}`)
      .limit(1);

    return user || null;
  },

  // Keep findByName for backward compatibility but mark as deprecated
  async findByName(name, tx) {
    // Note: This looks up by name, not email. Use findByEmail for contract compliance.
    const client = tx || db;
    const [user] = await client
      .select()
      .from(users)
      .where(eq(users.displayName, name))
      .limit(1);

    return user || null;
  },

  async findAll(tx) {
    const client = tx || db;
    return await client.query.users.findMany();
  },

  async update(id, userData, tx) {
    const client = tx || db;
    const [user] = await client
      .update(users)
      .set({ ...userData, updatedAt: new Date() })
      .where(eq(users.id, id))
      .returning();
    return user;
  },

  async delete(id, tx) {
    const client = tx || db;
    const [user] = await client.delete(users).where(eq(users.id, id)).returning();
    return user;
  },
};