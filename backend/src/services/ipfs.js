import { env } from "../config/env.js";
export const ipfs = {
  async pin(buffer) {
    const form = new FormData();
    form.append("file", new Blob([buffer]), "encrypted.bin");
    const base =
      process.env.STORAGE_PROVIDER === "pinata"
        ? "https://api.pinata.cloud/pinning/pinFileToIPFS"
        : `${env.ipfs}/api/v0/add?pin=true`;
    const headers =
      process.env.STORAGE_PROVIDER === "pinata"
        ? { Authorization: `Bearer ${process.env.PINATA_JWT}` }
        : {};
    const r = await fetch(base, {
      method: "POST",
      headers,
      body: form,
      signal: AbortSignal.timeout(30000),
    });
    if (!r.ok) throw new Error("IPFS_UPLOAD_FAILED");
    const data = await r.json();
    return data.Hash || data.IpfsHash;
  },
  async get(cid) {
    const r = await fetch(
      `${env.ipfs}/api/v0/cat?arg=${encodeURIComponent(cid)}`,
      { method: "POST", signal: AbortSignal.timeout(30000) },
    );
    if (!r.ok) throw new Error("IPFS_READ_FAILED");
    return Buffer.from(await r.arrayBuffer());
  },
  async health() {
    const r = await fetch(`${env.ipfs}/api/v0/id`, {
      method: "POST",
      signal: AbortSignal.timeout(3000),
    });
    if (!r.ok) throw new Error("IPFS_DOWN");
  },
};
