import { env } from "../../config/env.js";
import { assert } from "../../utils/errors.js";
export async function clean(file) {
  assert(file, 422, "FILE_REQUIRED");
  const form = new FormData();
  form.append("file", new Blob([file.buffer]), "lab.csv");
  const result = await fetch(`${env.ai}/api/lab/clean`, {
    method: "POST",
    headers: { "x-service-token": env.aiToken },
    body: form,
    signal: AbortSignal.timeout(30000),
  });
  assert(
    result.ok,
    result.status === 422 ? 422 : result.status === 413 ? 413 : 503,
    result.status === 422
      ? "CSV_INVALID"
      : result.status === 413
        ? "FILE_TOO_LARGE"
        : "CSV_SERVICE_UNAVAILABLE",
  );
  return result.json();
}
