import { db } from "../../db/index.js";
import { users } from "../../schemas/index.js";
import { eq, sql } from "drizzle-orm";

export const userRepository = {
  async create(userData) {
    const [user] = await db
      .insert(users)
      .values(userData)
      .returning();

    return user;
  },

  async findById(id) {
    const result = await db.query.users.findFirst({
      where: eq(users.id, id),
    });
    return result;
  },

  async findByEmail(email) {
    // Normalize email to lowercase for case-insensitive lookup
    const normalizedEmail = email.trim().toLowerCase();
    const [user] = await db
      .select()
      .from(users)
      .where(sql`lower(${users.email}) = ${normalizedEmail}`)
      .limit(1);

    return user || null;
  },

  // Keep findByName for backward compatibility but mark as deprecated
  async findByName(name) {
    // Note: This looks up by name, not email. Use findByEmail for contract compliance.
    const [user] = await db
      .select()
      .from(users)
      .where(eq(users.displayName, name))
      .limit(1);

    return user || null;
  },

  async findAll() {
    return await db.query.users.findMany();
  },

  async update(id, userData) {
    const [user] = await db
      .update(users)
      .set({ ...userData, updatedAt: new Date() })
      .where(eq(users.id, id))
      .returning();
    return user;
  },

  async delete(id) {
    const [user] = await db.delete(users).where(eq(users.id, id)).returning();
    return user;
  },
};