import crypto from "node:crypto";
import { z } from "zod";
import { Op } from "sequelize";
import { Audit } from "../../config/db.js";
import { assert } from "../../utils/errors.js";
import { canonical, validAudit } from "../../services/audit-signature.js";
const signature = (data) =>
  crypto
    .createHmac("sha256", Buffer.from(process.env.AUDIT_SIGNING_KEY, "hex"))
    .update(canonical(data))
    .digest("hex");
const hex = z.string().regex(/^[a-f0-9]{64}$/);
export const checkpointSchema = z
  .object({
    version: z.literal(1),
    createdAt: z.string().datetime(),
    entries: z
      .array(
        z
          .object({
            id: z.string().uuid(),
            eventHash: hex,
            eventSignature: hex,
          })
          .strict(),
      )
      .max(2000),
    signature: hex,
  })
  .strict();
export async function createCheckpoint() {
  const count = await Audit.count();
  assert(count <= 2000, 422, "AUDIT_CHECKPOINT_LIMIT");
  const rows = await Audit.findAll({ order: [["id", "ASC"]] });
  assert(
    rows.every(
      (row) => row.eventHash && validAudit(row, process.env.AUDIT_SIGNING_KEY),
    ),
    409,
    "AUDIT_UNSIGNED_HISTORY",
  );
  const data = {
    version: 1,
    createdAt: new Date().toISOString(),
    entries: rows.map((row) => ({
      id: row.id,
      eventHash: row.eventHash,
      eventSignature: row.eventSignature,
    })),
  };
  return { ...data, signature: signature(data) };
}
export async function verifyCheckpoint(input) {
  const { signature: submitted, ...data } = checkpointSchema.parse(input);
  const expected = signature(data);
  assert(
    crypto.timingSafeEqual(
      Buffer.from(submitted, "hex"),
      Buffer.from(expected, "hex"),
    ),
    409,
    "AUDIT_CHECKPOINT_INVALID",
  );
  const rows = await Audit.findAll({
    where: { id: { [Op.in]: data.entries.map((e) => e.id) } },
  });
  const map = new Map(rows.map((row) => [row.id, row]));
  const issues = [];
  for (const entry of data.entries) {
    const row = map.get(entry.id);
    if (!row) issues.push({ id: entry.id, reason: "MISSING_EVENT" });
    else if (
      row.eventHash !== entry.eventHash ||
      row.eventSignature !== entry.eventSignature ||
      !validAudit(row, process.env.AUDIT_SIGNING_KEY)
    )
      issues.push({ id: entry.id, reason: "CHANGED_EVENT" });
  }
  return {
    checked: data.entries.length,
    valid: issues.length === 0,
    issues,
    checkpointAt: data.createdAt,
    notice:
      "Chỉ đối chiếu các sự kiện đã có trong checkpoint với PostgreSQL; dùng thêm kiểm tra Cassandra. Giữ checkpoint ngoài database để phát hiện mất cả bản gốc.",
  };
}
