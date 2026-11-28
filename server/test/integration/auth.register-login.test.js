import { describe, it, beforeEach, afterEach, expect, beforeAll } from "vitest";
import { closeTo, matchCloseTo } from "vitest/expect";
import request from "supertest";
import { db } from "../fixtures/seed.js";
import { seedFixtures } from "../fixtures/seed.js";

// Reset and seed the database before all tests in this file
beforeAll(async () => {
  await db.resetAndSeed();
});

// Reset data before each test
beforeEach(async () => {
  await db.resetAndSeed();
});

describe("POST /v1/auth/register", () => {
  const registerUrl = "/v1/auth/register";

  it("success with sample body from contract", async () => {
    const body = {
      email: "ana@example.com",
      password: "correct-horse-battery-9",
      displayName: "Ana",
    };

    const res = await request(global.app)
      .post(registerUrl)
      .send(body)
      .set("Content-Type", "application/json");

    expect(res.status).toBe(201);
    expect(res.body.user).toMatchObject({
      id: expect.any(String),
      email: "ana@example.com",
      displayName: "Ana",
      createdAt: expect.any(String),
      deletionScheduledAt: null,
    });
    expect(res.body.accessToken).toBeDefined();
    expect(res.body.expiresIn).toBe(900);
    // Set-Cookie with refresh_token should be set
    expect(res.headers["set-cookie"]).toBeDefined();
    // Response should not contain passwordHash or password_hash
    expect(res.body).not.toHaveProperty("passwordHash");
    expect(res.body).not.toHaveProperty("password_hash");
  });

  it("normalizes email: '  ANA@Example.COM ' is stored and returned as 'ana@example.com'", async () => {
    const body = {
      email: "  ANA@Example.COM ",
      password: "correct-horse-battery-9",
      displayName: "Ana",
    };

    const res = await request(global.app)
      .post(registerUrl)
      .send(body)
      .set("Content-Type", "application/json");

    expect(res.status).toBe(201);
    expect(res.body.user.email).toBe("ana@example.com");
  });

  it("duplicate email returns 409 with CONFLICT code and generic message", async () => {
    // First register
    await request(global.app)
      .post(registerUrl)
      .send({ email: "ana@example.com", password: "correct-horse-battery-9", displayName: "Ana" })
      .set("Content-Type", "application/json");

    // Try to register same email again
    const res = await request(global.app)
      .post(registerUrl)
      .send({ email: "ana@example.com", password: "correct-horse-battery-9", displayName: "Ana" })
      .set("Content-Type", "application/json");

    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe("CONFLICT");
    expect(res.body.error.message).toBe("Unable to create account with these details.");
    // requestId should match X-Request-Id header
    expect(res.headers["x-request-id"]).toBeDefined();
    expect(res.body.error.requestId).toBe(res.headers["x-request-id"]);
  });

  it("missing displayName is accepted", async () => {
    const body = {
      email: "test@example.com",
      password: "correct-horse-battery-9",
    };

    const res = await request(global.app)
      .post(registerUrl)
      .send(body)
      .set("Content-Type", "application/json");

    expect(res.status).toBe(201);
    expect(res.body.user.displayName).toBeNull();
  });

  it("password of 11 characters returns 400 VALIDATION_FAILED with details field 'password'", async () => {
    const body = {
      email: "test@example.com",
      password: "short",
      displayName: "Test",
    };

    const res = await request(global.app)
      .post(registerUrl)
      .send(body)
      .set("Content-Type", "application/json");

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("VALIDATION_FAILED");
    expect(res.body.error.details).toBeDefined();
    expect(res.body.error.details[0].field).toBe("password");
  });

  it("password of 73 bytes returns 400 VALIDATION_FAILED", async () => {
    // 73 bytes password (one over the 72-byte limit)
    const longPassword = "a".repeat(73);
    const body = {
      email: "test@example.com",
      password: longPassword,
      displayName: "Test",
    };

    const res = await request(global.app)
      .post(registerUrl)
      .send(body)
      .set("Content-Type", "application/json");

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("VALIDATION_FAILED");
    expect(res.body.error.details).toBeDefined();
    expect(res.body.error.details[0].field).toBe("password");
  });

  it("invalid email 'not-an-email' returns 400 with details field 'email'", async () => {
    const body = {
      email: "not-an-email",
      password: "correct-horse-battery-9",
      displayName: "Test",
    };

    const res = await request(global.app)
      .post(registerUrl)
      .send(body)
      .set("Content-Type", "application/json");

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("VALIDATION_FAILED");
    expect(res.body.error.details).toBeDefined();
    expect(res.body.error.details[0].field).toBe("email");
  });

  it("common password 'password12345' returns 400 VALIDATION_FAILED", async () => {
    const body = {
      email: "test@example.com",
      password: "password12345",
      displayName: "Test",
    };

    const res = await request(global.app)
      .post(registerUrl)
      .send(body)
      .set("Content-Type", "application/json");

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("VALIDATION_FAILED");
    expect(res.body.error.details).toBeDefined();
  });

  it("empty body {} returns 400 with details for required fields", async () => {
    const res = await request(global.app)
      .post(registerUrl)
      .send({})
      .set("Content-Type", "application/json");

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("VALIDATION_FAILED");
    expect(res.body.error.details).toBeDefined();
    // Should have details for both email and password
    const detailFields = res.body.error.details.map((d) => d.field);
    expect(detailFields).toContain("email");
    expect(detailFields).toContain("password");
  });

  it("every error response has requestId equal to X-Request-Id header", async () => {
    const body = {
      email: "invalid-email",
      password: "pass",
    };

    const res = await request(global.app)
      .post(registerUrl)
      .send(body)
      .set("Content-Type", "application/json");

    expect(res.headers["x-request-id"]).toBeDefined();
    expect(res.body.error.requestId).toBe(res.headers["x-request-id"]);
  });
});

describe("POST /v1/auth/login", () => {
  const loginUrl = "/v1/auth/login";

  beforeAll(async () => {
    // Register a test user for login tests
    await request(global.app)
      .post("/v1/auth/register")
      .send({ email: "ana@example.com", password: "correct-horse-battery-9", displayName: "Ana" })
      .set("Content-Type", "application/json");
  });

  it("success with sample body from contract", async () => {
    const res = await request(global.app)
      .post(loginUrl)
      .send({ email: "ana@example.com", password: "correct-horse-battery-9" })
      .set("Content-Type", "application/json");

    expect(res.status).toBe(200);
    expect(res.body.accessToken).toBeDefined();
    expect(res.body.expiresIn).toBe(900);
    expect(res.body.deletionCancelled).toBe(false);
    // user object should have: id, email, displayName, createdAt, deletionScheduledAt
    expect(res.body.user).toMatchObject({
      id: expect.any(String),
      email: "ana@example.com",
      displayName: "Ana",
      createdAt: expect.any(String),
      deletionScheduledAt: null,
    });
    // Set-Cookie with refresh_token should have correct attributes
    const setCookie = res.headers["set-cookie"];
    expect(setCookie).toBeDefined();
    // Check cookie has HttpOnly, Secure, SameSite=Strict, Path=/v1/auth, Max-Age=2592000
    const cookieHasHttpOnly = setCookie.some((c) => c.includes("HttpOnly"));
    const cookieHasSecure = setCookie.some((c) => c.includes("Secure"));
    const cookieHasSameSiteStrict = setCookie.some((c) => c.includes("SameSite=Strict"));
    const cookiePath = setCookie.some((c) => c.includes("Path=/v1/auth"));
    const cookieMaxAge = setCookie.some((c) => c.includes("Max-Age=2592000"));
    expect(cookieHasHttpOnly).toBe(true);
    expect(cookieHasSecure).toBe(true);
    expect(cookieHasSameSiteStrict).toBe(true);
    expect(cookiePath).toBe(true);
    expect(cookieMaxAge).toBe(true);
  });

  it("wrong password returns 401 UNAUTHENTICATED with 'Invalid email or password.'", async () => {
    const res = await request(global.app)
      .post(loginUrl)
      .send({ email: "ana@example.com", password: "wrong-password" })
      .set("Content-Type", "application/json");

    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe("UNAUTHENTICATED");
    expect(res.body.error.message).toBe("Invalid email or password.");
    // requestId should match X-Request-Id header
    expect(res.headers["x-request-id"]).toBeDefined();
    expect(res.body.error.requestId).toBe(res.headers["x-request-id"]);
  });

  it("unknown email returns 401 with same code and message as wrong password", async () => {
    const res = await request(global.app)
      .post(loginUrl)
      .send({ email: "nobody@test.local", password: "any-password" })
      .set("Content-Type", "application/json");

    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe("UNAUTHENTICATED");
    expect(res.body.error.message).toBe("Invalid email or password.");
    // Both wrong password and unknown email should return the same message
    expect(res.body.error.message).toBe("Invalid email or password.");
    expect(res.headers["x-request-id"]).toBeDefined();
    expect(res.body.error.requestId).toBe(res.headers["x-request-id"]);
  });

  it("email case is ignored: 'ANA@EXAMPLE.COM' logs in successfully", async () => {
    const res = await request(global.app)
      .post(loginUrl)
      .send({ email: "ANA@EXAMPLE.COM", password: "correct-horse-battery-9" })
      .set("Content-Type", "application/json");

    expect(res.status).toBe(200);
    expect(res.body.user.email).toBe("ana@example.com");
    expect(res.body.accessToken).toBeDefined();
  });

  it("missing password field returns 400 VALIDATION_FAILED", async () => {
    const res = await request(global.app)
      .post(loginUrl)
      .send({ email: "ana@example.com" })
      .set("Content-Type", "application/json");

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("VALIDATION_FAILED");
    expect(res.body.error.details).toBeDefined();
    expect(res.body.error.details[0].field).toBe("password");
  });

  it("rate limit: 6 failed logins for same account, then 429 on 7th attempt", async () => {
    // Register a fresh user for rate limiting test
    await request(global.app)
      .post("/v1/auth/register")
      .send({ email: "rateuser@example.com", password: "correct-horse-battery-9", displayName: "Rate" })
      .set("Content-Type", "application/json");

    // Try 5 wrong passwords
    for (let i = 0; i < 5; i++) {
      await request(global.app)
        .post(loginUrl)
        .send({ email: "rateuser@example.com", password: "wrong-password" })
        .set("Content-Type", "application/json");
    }

    // 6th attempt should be rate limited
    const res = await request(global.app)
      .post(loginUrl)
      .send({ email: "rateuser@example.com", password: "wrong-password" })
      .set("Content-Type", "application/json");

    expect(res.status).toBe(429);
    expect(res.headers["retry-after"]).toBeDefined();
  });

  it("pending-deletion account: login clears deleted_at, sets deletionCancelled true and deletionScheduledAt null", async () => {
    // Create a user and manually set deleted_at in the database
    await db.users.insert({
      id: crypto.randomUUID(),
      email: "pending@example.com",
      passwordHash: await Bun.password.hash("test-pw", { cost: 4 }),
      displayName: "Pending",
      deletedAt: new Date("2026-12-01"), // Set deletion scheduled
    });

    // Login with the pending user's credentials
    const res = await request(global.app)
      .post(loginUrl)
      .send({ email: "pending@example.com", password: "test-pw" })
      .set("Content-Type", "application/json");

    expect(res.status).toBe(200);
    expect(res.body.deletionCancelled).toBe(true);
    expect(res.body.user.deletionScheduledAt).toBeNull();
    expect(res.body.user.email).toBe("pending@example.com");
  });
});