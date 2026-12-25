const AppError = require('../utils/AppError');

// validate({ body, query, params }) checks each part of the request against a Zod schema.
// Parsed (cleaned, type-converted) values are put on req.valid for the controller to use.
function validate(schemas: Record<string, any>) {
  return (req, res, next) => {
    req.valid = {};
    for (const [part, schema] of Object.entries(schemas) as [string, any][]) {
      const result = schema.safeParse(req[part] ?? {});
      if (!result.success) {
        const details = result.error.issues.map((issue) => ({ field: issue.path.join('.'), message: issue.message }));
        return next(new AppError(400, 'Validation failed', 'VALIDATION_ERROR', details));
      }
      req.valid[part] = result.data;
    }
    return next();
  };
}

module.exports = validate;
