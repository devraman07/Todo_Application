import crypto from "crypto";

export const idempotencyMiddleware = (req, res, next) => {
  // Extract Idempotency-Key header if present
  const idempotencyKey = req.headers["idempotency-key"];

  // If no key, proceed normally
  if (!idempotencyKey) {
    return next();
  }

  // Validate key format: non-empty string, max 255 characters
  if (typeof idempotencyKey !== "string" || idempotencyKey === "" || idempotencyKey.length > 255) {
    const error = new Error("Invalid Idempotency-Key format");
    error.status = 400;
    error.message = `Idempotency-Key must be a non-empty string up to 255 characters`;
    return next(error);
  }

  // Store key on request object for use in controller
  req.idempotencyKey = idempotencyKey.trim();

  next();
};