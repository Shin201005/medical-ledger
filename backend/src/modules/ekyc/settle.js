import { db, EkycJob, User } from "../../config/db.js";
import { audit } from "../../services/audit.js";

// Only QUEUED can settle, so worker completion, enqueue errors and timeout recovery
// cannot refund the same attempt twice or overwrite a completed result.
export async function settleIdentity(id, decision, refund = false) {
  return db.transaction(async (transaction) => {
    const job = await EkycJob.findByPk(id, {
      transaction,
      lock: transaction.LOCK.UPDATE,
    });
    if (!job || job.status !== "QUEUED") return false;
    const user = await User.findByPk(job.userId, {
      transaction,
      lock: transaction.LOCK.UPDATE,
    });
    await job.update(decision, { transaction });
    await user.update(
      {
        ekycStatus:
          decision.status === "SERVICE_ERROR" ? "UNVERIFIED" : decision.status,
        ...(refund ? { ekycFailures: Math.max(0, user.ekycFailures - 1) } : {}),
        ...(decision.status === "APPROVED" ? { ekycFailures: 0 } : {}),
      },
      { transaction },
    );
    await audit(user.id, "EKYC_" + decision.status, null, "OK", transaction);
    return true;
  });
}
