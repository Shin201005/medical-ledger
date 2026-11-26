import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import dotenv from "dotenv";
dotenv.config({ path: new URL("../../.env", import.meta.url) });
test("Sepolia rejects public local wallets and legacy record use, without making RPC requests", () => {
  const environment = {
    ...process.env,
    CHAIN_ID: "11155111",
    SEPOLIA_RPC_URL: "https://example.invalid",
    CONTRACT_ADDRESS: "0x1111111111111111111111111111111111111111",
  };
  delete environment.DEPLOYER_PRIVATE_KEY;
  const module = new URL("../src/services/network.js", import.meta.url).href;
  const code = `import assert from 'node:assert/strict';
 const {assertSafeWallet,assertRecordNetwork}=await import(${JSON.stringify(module)});
 assert.throws(()=>assertSafeWallet('0xf39fd6e51aad88f6f4ce6ab8827279cfffb92266'),e=>e.code==='LOCAL_WALLET_FORBIDDEN');
 assert.throws(()=>assertSafeWallet('0x'+'0'.repeat(40)));
 assertSafeWallet('0x1111111111111111111111111111111111111111');
 assert.throws(()=>assertRecordNetwork({metadata:{chainId:31337}}),e=>e.code==='RECORD_NETWORK_MISMATCH');
 assert.throws(()=>assertRecordNetwork({metadata:{}}),e=>e.code==='RECORD_NETWORK_MISMATCH');
 assertRecordNetwork({metadata:{chainId:11155111}});`;
  const result = spawnSync(
    process.execPath,
    ["--input-type=module", "-e", code],
    { env: environment, encoding: "utf8" },
  );
  assert.equal(result.status, 0, result.stderr);
});
