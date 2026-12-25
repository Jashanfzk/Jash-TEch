const mongoose = require('mongoose');
const AppError = require('../utils/AppError');

function notFound(req, res, next) {
  next(new AppError(404, `Route ${req.method} ${req.originalUrl} not found`, 'NOT_FOUND'));
}

// Turns known library errors into AppErrors so every response has the same shape
function normalize(err: any) {
  if (err instanceof AppError) return err;
  if (err instanceof mongoose.Error.ValidationError) {
    const details = Object.values(err.errors).map((value: any) => ({ field: value.path, message: value.message }));
    return new AppError(400, 'Validation failed', 'VALIDATION_ERROR', details);
  }
  if (err instanceof mongoose.Error.CastError) return new AppError(400, `Invalid ${err.path}`, 'INVALID_ID');
  if (err.code === 11000) return new AppError(409, 'That record already exists', 'DUPLICATE');
  if (err.type === 'entity.parse.failed') return new AppError(400, 'Request body is not valid JSON', 'INVALID_JSON');
  if (err.type === 'entity.too.large') return new AppError(413, 'Request body is too large', 'PAYLOAD_TOO_LARGE');
  return null;
}

// Express 5 forwards errors thrown in async handlers here, so routes need no try/catch.
// The 4-argument signature is what tells Express this is an error handler.
function errorHandler(err, req, res, _next) {
  const known = normalize(err);
  if (!known) {
    req.log?.error({ err }, 'Unhandled error');
    return res.status(500).json({ error: { message: 'Something went wrong', code: 'INTERNAL_ERROR' } });
  }
  const body: Record<string, any> = { message: known.message, code: known.code };
  if (known.details) body.details = known.details;
  return res.status(known.status).json({ error: body });
}

module.exports = { notFound, errorHandler };
