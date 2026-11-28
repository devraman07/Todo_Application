// Request ID middleware — generates a unique request ID and adds it
// to req.requestId, and also sets the X-Request-Id response header.
// Based on API contract: "Every response includes X-Request-Id. The same ID
// appears in error bodies."
import { v4 as uuidv4 } from "uuid";

export function requestIdMiddleware(req, res, next) {
  const requestId = uuidv4();
  req.requestId = requestId;
  res.setHeader("X-Request-Id", requestId);
  next();
}