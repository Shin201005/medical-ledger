// Explicit trust-on-first-use baseline for old unsigned logs; never claims past authenticity.
import { Audit, db } from "../backend/src/config/db.js";
import {
  audit,
  cass,
  initAudit,
  flushAudit,
} from "../backend/src/services/audit.js";
import { signAudit } from "../backend/src/services/audit-signature.js";
if (!process.argv.includes("--accept-trusted-history"))
  throw new Error(
    "Requires --accept-trusted-history after reviewing/backing up old logs. This establishes a baseline; it cannot prove history before signing.",
  );
let adopted = 0;
try {
  await initAudit();
  while (true) {
    const rows = await Audit.findAll({
      where: { eventHash: null },
      limit: 100,
    });
    if (!rows.length) break;
    for (const row of rows) {
      await row.update({
        ...signAudit(row, process.env.AUDIT_SIGNING_KEY),
        deliveredAt: null,
      });
      adopted++;
    }
  }
  while (await Audit.count({ where: { deliveredAt: null } }))
    await flushAudit(cass, { adoptTrustedLegacy: true });
  await audit(null, "AUDIT_LEGACY_BASELINE_ADOPTED");
  await flushAudit();
  console.log(
    `Established baseline for ${adopted} unsigned PostgreSQL events; existing content was not changed. Keep an external signed checkpoint.`,
  );
} finally {
  await cass.shutdown();
  await db.close();
}
