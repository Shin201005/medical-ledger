import { spawnSync } from "node:child_process";
if (process.argv[2] !== "RESET_DEMO_ONLY") {
  throw new Error(
    "Explicit reset requires RESET_DEMO_ONLY. See docs/BACKUP_RESTORE.md.",
  );
}
// Deliberately scoped to a separate, disposable demo project. Production project is never targeted.
const r = spawnSync(
  "docker",
  [
    "compose",
    "-p",
    "medical-ledger-disposable-demo",
    "down",
    "--volumes",
    "--remove-orphans",
  ],
  { stdio: "inherit" },
);
process.exit(r.status ?? 1);
