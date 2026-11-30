import test from "node:test";
import assert from "node:assert/strict";
import { createStorage, gatewayUrl } from "../src/services/ipfs.js";
const cid = "bafy" + "a".repeat(40);
test("Pinata upload uses bearer and ciphertext only; download uses configured gateway not local daemon", async () => {
  const calls = [];
  const ciphertext = Buffer.from('{"body":"encrypted-only"}');
  const storage = createStorage({
    provider: () => "pinata",
    jwt: () => "test-secret",
    gateway: () => "https://demo.mypinata.cloud",
    fetcher: async (url, options) => {
      calls.push({ url, options });
      if (url.includes("pinFileToIPFS")) {
        assert.equal(options.headers.Authorization, "Bearer test-secret");
        assert.equal(
          await options.body.get("file").text(),
          ciphertext.toString(),
        );
        return Response.json({ IpfsHash: cid });
      }
      if (url.includes("testAuthentication"))
        return Response.json({ ok: true });
      return new Response(ciphertext);
    },
  });
  assert.equal(await storage.pin(ciphertext), cid);
  assert.deepEqual(await storage.get(cid, "pinata"), ciphertext);
  await storage.health();
  assert.equal(calls[1].url, `https://demo.mypinata.cloud/ipfs/${cid}`);
  assert.equal(calls[1].options.headers, undefined);
});
test("Legacy local provider preserved and invalid CID/config never causes untrusted requests", async () => {
  let calls = 0;
  const storage = createStorage({
    provider: () => "pinata",
    jwt: () => "",
    fetcher: async (url) => {
      calls++;
      return new Response("cipher");
    },
  });
  assert.equal((await storage.get(cid, "local")).toString(), "cipher");
  assert.equal(calls, 1);
  await assert.rejects(storage.get("../private", "pinata"));
  assert.equal(calls, 1);
  await assert.rejects(
    storage.pin(Buffer.from("x")),
    (e) => e.code === "PINATA_CONFIG_INVALID",
  );
  assert.equal(calls, 1);
  assert.throws(() => gatewayUrl("http://localhost"));
  assert.throws(() => gatewayUrl("https://127.0.0.1"));
});
test("Provider failures are sanitized and do not expose response body/token", async () => {
  const storage = createStorage({
    provider: () => "pinata",
    jwt: () => "private",
    fetcher: async () =>
      new Response("SECRET_PROVIDER_DETAIL", { status: 401 }),
  });
  await assert.rejects(
    storage.pin(Buffer.from("cipher")),
    (e) => e.code === "PINATA_UPLOAD_FAILED" && !e.message.includes("SECRET"),
  );
});
