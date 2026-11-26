import dotenv from "dotenv";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import crypto from "node:crypto";
import { spawnSync } from "node:child_process";
import { HDNodeWallet, JsonRpcProvider } from "ethers";
import { User, Record, db } from "../backend/src/config/db.js";
dotenv.config();
if (Number(process.env.CHAIN_ID || 31337) !== 31337) throw new Error("Local demo automation is disabled on Sepolia; use MetaMask test wallets");
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "medical-batch-")),
  provider = new JsonRpcProvider(process.env.RPC_URL);
const base = process.env.API_URL || "http://localhost:3000";
try {
  const holder = await User.findOne({ where: { email: "holder@demo.local" } }),
    issuer = await User.findOne({ where: { email: "issuer@demo.local" } });
  assert.equal(holder.ekycStatus, "APPROVED", "Run seed + demo-scenario first");
  fs.copyFileSync(
    new URL("../tests/fixtures/demo.pdf", import.meta.url),
    path.join(dir, "demo.pdf"),
  );
  const title = "Synthetic batch " + crypto.randomBytes(6).toString("hex");
  const row = `${holder.id},${title},j00,demo.pdf,0000000001\n`;
  fs.writeFileSync(
    path.join(dir, "lab.csv"),
    "owner_id,title,icd10,file_name,insurance_id\n" +
      row +
      row +
      `${holder.id},Wrong owner insurance,J00,demo.pdf,0000000999\n` +
      `${holder.id},Unsafe file,J00,../outside.pdf,0000000001\n`,
  );
  const python =
    process.env.PYTHON_EXECUTABLE ||
    path.resolve(
      process.platform === "win32"
        ? ".venv/Scripts/python.exe"
        : ".venv/bin/python",
    );
  let output;
  for (let n = 0; n < 2; n++) {
    const result = spawnSync(
      python,
      [
        "scripts/batch_lab_sync.py",
        path.join(dir, "lab.csv"),
        dir,
        path.join(dir, "output.json"),
      ],
      {
        env: {
          ...process.env,
          BATCH_EMAIL: issuer.email,
          BATCH_PASSWORD: process.env.DEMO_PASSWORD,
        },
        encoding: "utf8",
      },
    );
    assert.equal(result.status, 0, result.stderr);
    output = JSON.parse(fs.readFileSync(path.join(dir, "output.json")));
    assert.equal(output.prepared.length, 1);
    assert.equal(output.rejected.length, 2);
    assert.equal(output.failed.length, 1);
  }
  assert.equal(
    await Record.count({ where: { issuerId: issuer.id, title } }),
    1,
  );
  const op = output.prepared[0];
  const signer = HDNodeWallet.fromPhrase(
    process.env.DEMO_MNEMONIC,
    undefined,
    "m/44'/60'/0'/0/1",
  ).connect(provider);
  const tx = await signer.sendTransaction({
    to: op.to,
    data: op.data,
    nonce: Number(
      await provider.send("eth_getTransactionCount", [
        signer.address,
        "pending",
      ]),
    ),
  });
  await tx.wait();
  const pre = await fetch(base + "/api/v1/auth/csrf");
  const token = (await pre.json()).data.csrfToken;
  const login = await fetch(base + "/api/v1/auth/login", {
    method: "POST",
    headers: {
      Origin: process.env.APP_ORIGIN,
      "Content-Type": "application/json",
      Cookie: pre.headers
        .getSetCookie()
        .map((c) => c.split(";")[0])
        .join("; "),
      "X-CSRF-Token": token,
    },
    body: JSON.stringify({
      email: issuer.email,
      password: process.env.DEMO_PASSWORD,
    }),
  });
  assert.equal(login.status, 200);
  const session = (await login.json()).data;
  const confirmed = await fetch(
    base + `/api/v1/blockchain/operations/${op.id}/confirm`,
    {
      method: "POST",
      headers: {
        Origin: process.env.APP_ORIGIN,
        "Content-Type": "application/json",
        Cookie: login.headers
          .getSetCookie()
          .map((c) => c.split(";")[0])
          .join("; "),
        "X-CSRF-Token": session.csrfToken,
      },
      body: JSON.stringify({ txHash: tx.hash }),
    },
  );
  assert.equal(confirmed.status, 200, JSON.stringify(await confirmed.json()));
  assert.equal((await Record.findByPk(op.recordId)).status, "ISSUED");
  console.log(
    "PASS CSV -> Pandas -> owner insurance check -> GCM/IPFS -> JSON calldata -> real chain receipt; duplicate batch creates one record, invalid insurance rejected.",
  );
} finally {
  provider.destroy();
  await db.close();
  fs.rmSync(dir, { recursive: true, force: true });
}
