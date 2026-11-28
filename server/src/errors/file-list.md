File list for centralized error handling system:

1. apps/api/src/errors/app-error.js
   Responsibility: Base AppError class; holds status, code, message, and optional details. All other error subclasses extend this.

2. apps/api/src/errors/codes.js
   Responsibility: Single error-code constants file; exports all error code strings (VALIDATION_FAILED, UNAUTHENTICATED, FORBIDDEN, NOT_FOUND, CONFLICT, PAYLOAD_TOO_LARGE, UNSUPPORTED_MEDIA_TYPE, RATE_LIMITED, INTERNAL_ERROR, SERVICE_UNAVAILABLE) so no string code is typed by hand anywhere else.

3. apps/api/src/errors/response.js
   Responsibility: Response-formatting helper; builds the standard error body JSON (with error.code, error.message, requestId, and optional details) and reads requestId from the request.

4. apps/api/src/errors/validator.js
   Responsibility: Pure function that converts Zod validation errors into a VALIDATION_FAILED AppError with a details array of {field, issue} objects. Unit-testable without Express.

5. apps/api/src/errors/mapper.js
   Responsibility: Pure function that maps error types to (statusCode, errorCode) tuples. Maps Drizzle Postgres error codes (23505→CONFLICT, 23503→NOT_FOUND, 23514→VALIDATION_FAILED) and handles any unrecognized error → INTERNAL_ERROR. Testable in isolation without starting Express.

6. apps/api/src/middleware/error-handler.js
   Responsibility: Central Express error-handling middleware (four-argument signature). Converts AppError instances directly, converts Zod errors via validator, converts body-parser errors into INVALID_JSON/PAYLOAD_TOO_LARGE/UNSUPPORTED_MEDIA_TYPE, converts express-rate-limit responses into RATE_LIMITED with Retry-After, converts Drizzle/Neon Postgres errors per the mapping, and converts any unrecognized error to INTERNAL_ERROR. Mounted last.

7. apps/api/src/middleware/not-found.js
   Responsibility: Not-found handler for unknown routes; mounted before the error handler, returns NOT_FOUND in the standard format JSON.

8. apps/api/src/middleware/logging.js
   Responsibility: Logging policy: 4xx errors logged at warn/info with requestId, code, and path (bodies never logged); 5xx errors logged at error with full stack trace, then reported to Sentry. Never logs passwords, tokens, cookies, or Authorization headers.

Dependency order (creation order):
- codes.js must be created first (constants used by all other files)
- app-error.js created second (base class used by subclasses)
- response.js, validator.js, mapper.js created third (pure functions, no dependencies on Express)
- error-handler.js created fourth (depends on all above: AppError, codes, response, validator, mapper)
- not-found.js created fifth (depends on response helper)
- logging.js created sixth (depends on error-handler and response for format)