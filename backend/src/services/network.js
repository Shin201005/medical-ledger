import { HDNodeWallet } from "ethers";
import { env } from "../config/env.js";
import { assert } from "../utils/errors.js";
const localWallets = new Set(
  Array.from({ length: 20 }, (_, index) =>
    HDNodeWallet.fromPhrase(
      "test test test test test test test test test test test junk",
      undefined,
      `m/44'/60'/0'/0/${index}`,
    ).address.toLowerCase(),
  ),
);
export function assertSafeWallet(wallet) {
  assert(
    typeof wallet === "string" &&
      /^0x[0-9a-fA-F]{40}$/.test(wallet) &&
      !/^0x0{40}$/i.test(wallet),
    422,
    "WALLET_REQUIRED",
  );
  assert(
    env.chainId === 31337 || !localWallets.has(wallet?.toLowerCase()),
    422,
    "LOCAL_WALLET_FORBIDDEN",
  );
}
export function assertRecordNetwork(record) {
  const chainId =
    record.metadata?.chainId ?? record.metadata?.intendedChainId ?? 31337;
  assert(Number(chainId) === env.chainId, 409, "RECORD_NETWORK_MISMATCH");
}
