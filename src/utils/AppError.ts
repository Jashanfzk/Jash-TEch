// An error we expect and want to show to the client, e.g. 404 or 403.
// Anything that is not an AppError is treated as an unexpected 500.
class AppError extends Error {
  status: number;
  code: string;
  details?: unknown;
  constructor(status, message, code = 'ERROR', details) {
    super(message);
    this.name = 'AppError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

module.exports = AppError;
