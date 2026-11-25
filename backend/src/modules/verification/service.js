import { assertRecordNetwork } from "../../services/network.js";
import { Record } from "../../config/db.js";
import { registry, codeHash, chainHealth } from "../../services/blockchain.js";
export async function verify(id, hash) {
  await chainHealth();
  const row = await Record.findByPk(id);
  if (row) assertRecordNetwork(row);
  const r = await registry(row?.metadata?.chainContract).verifyMedicalRecord(
    codeHash(id),
  );
  return {
    id,
    exists: r.exists,
    valid: r.exists && !r.invalidated,
    invalidated: r.invalidated,
    integrity: hash
      ? r.exists && r.recordHash.toLowerCase() === hash.toLowerCase()
      : null,
    createdAt: r.exists ? Number(r.createdAt) : null,
  };
}
