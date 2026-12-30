import { env } from "../config/env.js";
import { AppError, assert } from "../utils/errors.js";
const cidPattern = /^(?:Qm[1-9A-HJ-NP-Za-km-z]{44}|b[a-z2-7]{20,120})$/;
export function gatewayUrl(value) {
  const url = new URL(value || "https://gateway.pinata.cloud");
  assert(
    url.protocol === "https:" &&
      !url.username &&
      !url.password &&
      !url.search &&
      !url.hash &&
      url.pathname === "/" &&
      !/^(?:localhost|127\.|0\.|10\.|192\.168\.|169\.254\.|\[)/i.test(
        url.hostname,
      ),
    503,
    "PINATA_CONFIG_INVALID",
  );
  return url.origin;
}
export function createStorage({
  localApi = () => env.ipfs,
  provider = () => process.env.STORAGE_PROVIDER || "local",
  jwt = () => process.env.PINATA_JWT,
  gateway = () =>
    process.env.PINATA_GATEWAY_URL || "https://gateway.pinata.cloud",
  fetcher = fetch,
} = {}) {
  async function checked(url, options, code) {
    let response;
    try {
      response = await fetcher(url, {
        ...options,
        redirect: "error",
        signal: AbortSignal.timeout(30000),
      });
    } catch {
      throw new AppError(503, code);
    }
    assert(response.ok, 503, code);
    return response;
  }
  function token() {
    const value = jwt();
    assert(
      typeof value === "string" && value.length > 0,
      503,
      "PINATA_CONFIG_INVALID",
    );
    return value;
  }
  async function localGet(cid) {
    return Buffer.from(
      await (
        await checked(
          `${typeof localApi === "function" ? localApi() : localApi}/api/v0/cat?arg=${encodeURIComponent(cid)}`,
          { method: "POST" },
          "IPFS_READ_FAILED",
        )
      ).arrayBuffer(),
    );
  }
  async function remoteGet(cid) {
    return Buffer.from(
      await (
        await checked(
          `${gatewayUrl(gateway())}/ipfs/${encodeURIComponent(cid)}`,
          {},
          "PINATA_READ_FAILED",
        )
      ).arrayBuffer(),
    );
  }
  return {
    async pin(buffer) {
      const form = new FormData();
      form.append("file", new Blob([buffer]), "encrypted.bin");
      const remote = provider() === "pinata";
      if (remote) {
        form.append("pinataOptions", JSON.stringify({ cidVersion: 1 }));
        form.append(
          "pinataMetadata",
          JSON.stringify({ name: "encrypted-medical-record" }),
        );
      }
      const response = await checked(
        remote
          ? "https://api.pinata.cloud/pinning/pinFileToIPFS"
          : `${typeof localApi === "function" ? localApi() : localApi}/api/v0/add?pin=true`,
        {
          method: "POST",
          headers: remote ? { Authorization: `Bearer ${token()}` } : {},
          body: form,
        },
        remote ? "PINATA_UPLOAD_FAILED" : "IPFS_UPLOAD_FAILED",
      );
      const result = await response.json();
      const cid = result.Hash || result.IpfsHash;
      assert(
        typeof cid === "string" && cidPattern.test(cid),
        503,
        "IPFS_INVALID_CID",
      );
      return cid;
    },
    async get(cid, storedProvider) {
      assert(
        typeof cid === "string" && cidPattern.test(cid),
        422,
        "IPFS_INVALID_CID",
      );
      if (storedProvider === "pinata") return remoteGet(cid);
      if (storedProvider === "local" || provider() === "local")
        return localGet(cid);
      // Bản ghi cũ chưa lưu tên provider; giữ khả năng đọc tệp local sau khi chuyển sang Pinata.
      try {
        return await localGet(cid);
      } catch {
        return remoteGet(cid);
      }
    },
    async health() {
      if (provider() === "pinata") {
        gatewayUrl(gateway());
        await checked(
          "https://api.pinata.cloud/data/testAuthentication",
          { headers: { Authorization: `Bearer ${token()}` } },
          "PINATA_AUTH_FAILED",
        );
      } else
        await checked(
          `${typeof localApi === "function" ? localApi() : localApi}/api/v0/id`,
          { method: "POST" },
          "IPFS_DOWN",
        );
    },
  };
}
export const ipfs = createStorage();
