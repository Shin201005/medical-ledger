import { messages, uniqueCode } from "./messages.js";
export class AppError extends Error {
  constructor(status, code, message = code) {
    super(message);
    this.status = status;
    this.code = code;
  }
}
export const assert = (ok, status, code) => {
  if (!ok) throw new AppError(status, code);
};
export const wrap = (fn) => (req, res, next) =>
  Promise.resolve(fn(req, res, next)).catch(next);
export const ok = (res, data, status = 200) =>
  res.status(status).json({ data });
export function errors(err, req, res, next) {
  let status = err.status || 503;
  let code =
    err instanceof AppError ||
    (Number.isInteger(err.status) &&
      err.status >= 400 &&
      err.status < 500 &&
      /^[A-Z][A-Z0-9_]+$/.test(err.code || ""))
      ? err.code
      : "SERVICE_UNAVAILABLE";
  let fields;
  if (err.name === "SequelizeUniqueConstraintError") {
    status = 409;
    code = uniqueCode(err, req.originalUrl);
  } else if (err.name === "ZodError") {
    status = 422;
    code = "VALIDATION_ERROR";
    fields = err.issues.map((issue) => ({
      field: issue.path.join("."),
      message:
        messages[issue.message] ||
        "Giá trị chưa hợp lệ. Vui lòng kiểm tra định dạng và độ dài.",
    }));
  } else if (err.name === "MulterError") {
    status = err.code === "LIMIT_FILE_SIZE" ? 413 : 422;
    code = err.code === "LIMIT_FILE_SIZE" ? "FILE_TOO_LARGE" : "UPLOAD_INVALID";
  } else if (err.type === "entity.parse.failed") {
    status = 400;
    code = "INVALID_JSON";
  } else if (err.type === "entity.too.large") {
    status = 413;
    code = "FILE_TOO_LARGE";
  }
  res.status(status).json({
    error: {
      code,
      message:
        messages[code] ||
        (status === 403
          ? messages.ROLE_FORBIDDEN
          : messages.SERVICE_UNAVAILABLE),
      ...(fields ? { fields } : {}),
    },
    requestId: req.id,
  });
}
