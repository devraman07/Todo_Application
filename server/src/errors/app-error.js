// Base AppError class — all application errors extend this.
// Holds status code, error code, message, and optional details array.

import { Code } from './codes.js'

class AppError extends Error {
  constructor({ status, code, message, details } = {}) {
    super(message)
    this.name = this.constructor.name
    this.status = status
    this.code = code || Code.INTERNAL_ERROR
    this.message = message
    this.details = details || []

    // Ensure non-enumerable stack trace
    Error.captureStackTrace(this, this.constructor)
  }
}

export default AppError