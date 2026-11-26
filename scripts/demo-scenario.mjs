import dotenv from "dotenv";
import fs from "node:fs";
import { HDNodeWallet, JsonRpcProvider } from "ethers";
import { User, db } from "../backend/src/config/db.js";
dotenv.config();
if (process.env.DEMO_MODE !== "true") throw new Error("DEMO_MODE required");
if (Number(process.env.CHAIN_ID || 31337) !== 31337) throw new Error("Local demo automation is disabled on Sepolia; use MetaMask test wallets");
const base = process.env.API_URL || "http://localhost:3000",
  origin = process.env.APP_ORIGIN,
  provider = new JsonRpcProvider(process.env.RPC_URL);
const sessions = {};
async function login(role) {
  const first = await fetch(base + "/api/v1/auth/csrf");
  let cookies = first.headers.getSetCookie().map((c) => c.split(";")[0]);
  const csrf = (await first.json()).data.csrfToken;
  const r = await fetch(base + "/api/v1/auth/login", {
    method: "POST",
    headers: {
      Origin: origin,
      "Content-Type": "application/json",
      "X-CSRF-Token": csrf,
      Cookie: cookies.join("; "),
    },
    body: JSON.stringify({
      email: role + "@demo.local",
      password: process.env.DEMO_PASSWORD,
    }),
  });
  if (!r.ok) throw new Error("DEMO_LOGIN_FAILED " + r.status);
  const body = (await r.json()).data;
  sessions[role] = {
    user: body.user,
    csrf: body.csrfToken,
    cookie: r.headers
      .getSetCookie()
      .map((c) => c.split(";")[0])
      .join("; "),
  };
}
async function api(role, path, body, headers = {}) {
  const s = sessions[role];
  const r = await fetch(base + "/api/v1" + path, {
    method: body === undefined ? "GET" : "POST",
    headers: {
      Origin: origin,
      Cookie: s.cookie,
      "X-CSRF-Token": s.csrf,
      ...(body instanceof FormData
        ? {}
        : { "Content-Type": "application/json" }),
      ...headers,
    },
    body:
      body === undefined
        ? undefined
        : body instanceof FormData
          ? body
          : JSON.stringify(body),
  });
  const out = await r.json();
  if (!r.ok) throw new Error(`${path}: ${out.error?.code || r.status}`);
  return out.data;
}
async function sign(role, index, payload) {
  const op = await api(role, "/blockchain/operations", payload);
  const signer = HDNodeWallet.fromPhrase(
    process.env.DEMO_MNEMONIC,
    undefined,
    `m/44'/60'/0'/0/${index}`,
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
  return api(role, `/blockchain/operations/${op.id}/confirm`, {
    txHash: tx.hash,
  });
}
try {
  for (const role of ["admin", "issuer", "holder", "manager"])
    await login(role);
  const users = await api("admin", "/users");
  const issuer = users.find((u) => u.email === "issuer@demo.local"),
    holder = users.find((u) => u.email === "holder@demo.local"),
    manager = users.find((u) => u.email === "manager@demo.local"),
    doctor = users.find((u) => u.email === "holder-doctor@demo.local");
  await sign("admin", 0, {
    kind: "WHITELIST",
    userId: issuer.id,
    enabled: true,
  });
  await sign("admin", 0, {
    kind: "WHITELIST",
    userId: manager.id,
    enabled: true,
  });
  if (holder.ekycStatus !== "APPROVED") {
    const pending = (await api("admin", "/ekyc")).find(
      (j) => j.userId === holder.id && j.status === "REVIEW_REQUIRED",
    );
    if (!pending)
      throw new Error(
        "Run demo seed first; no synthetic manual review fixture",
      );
    await api("admin", `/ekyc/${pending.id}/review`, {
      decision: "APPROVED",
      reason:
        "DEMO: hồ sơ hoàn toàn giả, xét duyệt thủ công để demo; không chạy nhận dạng AI.",
    });
  }
  await sign("admin", 0, { kind: "SCOPE", userId: issuer.id });
  await sign("admin", 0, { kind: "SCOPE", userId: manager.id });
  if (doctor.ekycStatus !== "APPROVED") {
    const pending = (await api("admin", "/ekyc")).find(
      (j) => j.userId === doctor.id && j.status === "REVIEW_REQUIRED",
    );
    if (pending)
      await api("admin", `/ekyc/${pending.id}/review`, {
        decision: "APPROVED",
        reason:
          "DEMO: xét duyệt hồ sơ bác sĩ giả, không thực thi nhận dạng AI.",
      });
  }
  const results = [];
  for (const [label, key, invalidate] of [
    ["Hồ sơ demo chuyển tuyến", "demo-referral-v3", false],
    ["Giấy khám demo hậu kiểm", "demo-invalidation-v3", true],
  ]) {
    const form = new FormData();
    form.append("ownerId", holder.id);
    form.append("title", label);
    form.append("icd10", "J00");
    form.append(
      "file",
      new Blob([
        fs.readFileSync(new URL("../tests/fixtures/demo.pdf", import.meta.url)),
      ]),
      "demo.pdf",
    );
    const record = await api("issuer", "/records", form, {
      "Idempotency-Key": key,
    });
    if (record.status === "PENDING_SYNC")
      await sign("issuer", 1, { kind: "ISSUE", recordId: record.id });
    if (!invalidate)
      await sign("holder", 2, {
        kind: "GRANT",
        recordId: record.id,
        granteeId: doctor.id,
        duration: 86400,
      });
    else if (record.status !== "INVALIDATED")
      await sign("manager", 3, {
        kind: "INVALIDATE",
        recordId: record.id,
        reason: "DEMO: tình huống hậu kiểm giả, không chứa dữ liệu thật.",
      });
    results.push({
      id: record.id,
      verify: base + "/api/v1/verify/" + record.id,
    });
  }
  fs.writeFileSync(
    new URL("../demo-output.json", import.meta.url),
    JSON.stringify(
      {
        notice:
          "Synthetic data; real local IPFS and Ethereum transactions, eKYC manual fixture only.",
        records: results,
      },
      null,
      2,
    ),
  );
  console.log(
    "Demo records prepared with real local transactions. See demo-output.json.",
  );
} finally {
  provider.destroy();
  await db.close();
}
