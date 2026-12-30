import { db, EkycJob, User } from "../../config/db.js";
import { audit } from "../../services/audit.js";

// Chỉ trạng thái QUEUED mới được kết thúc, để worker, lỗi enqueue và khôi phục quá giờ
// không hoàn lượt hai lần hay ghi đè kết quả đã hoàn tất.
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
