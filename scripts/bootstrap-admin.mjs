import bcrypt from "bcryptjs";
import { User, Audit, db } from "../backend/src/config/db.js";
import { registry, chainHealth } from "../backend/src/services/blockchain.js";
import { assertSafeWallet } from "../backend/src/services/network.js";
import { passwordSchema } from "../backend/src/modules/auth/validation.js";
try {
  await chainHealth();
  const email = process.env.ADMIN_EMAIL?.trim().toLowerCase(),
    wallet = process.env.ADMIN_WALLET?.toLowerCase();
  if (
    !email ||
    !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) ||
    !/^0x[0-9a-f]{40}$/.test(wallet || "")
  )
    throw new Error("Set ADMIN_EMAIL/ADMIN_WALLET");
  assertSafeWallet(wallet);
  if ((await registry().sysAdmin()).toLowerCase() !== wallet)
    throw new Error("ADMIN_WALLET must be the contract deployer");
  await db.transaction(async (transaction) => {
    const existing = await User.findOne({ where: { email }, transaction });
    if (existing) {
      if (
        existing.role !== "ADMIN" ||
        existing.wallet?.toLowerCase() !== wallet
      )
        throw new Error("Existing account differs; not overwritten");
      console.log("ADMIN retained; password unchanged.");
      return;
    }
    if (await User.count({ transaction }))
      throw new Error(
        "DB is not empty; login existing ADMIN and use Link wallet, or create a separate demo project",
      );
    const password = passwordSchema.parse(process.env.ADMIN_PASSWORD);
    const user = await User.create(
      {
        email,
        name: process.env.ADMIN_NAME || "Quan tri Sepolia",
        role: "ADMIN",
        wallet,
        passwordHash: await bcrypt.hash(password, 12),
        active: true,
      },
      { transaction },
    );
    await Audit.create(
      {
        actorId: user.id,
        action: "INITIAL_ADMIN_CREATED",
        outcome: "OK",
        context: { source: "bootstrap-sepolia" },
      },
      { transaction },
    );
    console.log(
      "New ADMIN created. No demo wallets or patient fixtures were seeded.",
    );
  });
} catch {
  console.error(
    "ADMIN bootstrap failed. Check empty DB, ADMIN_* and contract deployer. Existing users are never reset.",
  );
  process.exitCode = 1;
} finally {
  await db.close();
}
