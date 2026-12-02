import { delegatedCallMatches } from "./delegated-receipt.js";
import {
  Contract,
  Interface,
  JsonRpcProvider,
  keccak256,
  toUtf8Bytes,
} from "ethers";
import fs from "node:fs";
import { AppError } from "../utils/errors.js";
import { env } from "../config/env.js";
export const abi = [
  "function setWalletScope(address,bytes32)",
  "function walletScope(address) view returns(bytes32)",
  "function sysAdmin() view returns(address)",
  "function setHospitalRole(address,bool)",
  "function setInspectorRole(address,bool)",
  "function isHospitalIssuer(address) view returns(bool)",
  "function isHealthInspector(address) view returns(bool)",
  "function VERSION() view returns(uint256)",
  "function recordCid(bytes32) view returns(string)",
  "function issueMedicalRecord(bytes32,bytes32,address,string)",
  "function grantDoctorAccess(bytes32,address,uint64)",
  "function revokeDoctorAccess(bytes32,address)",
  "function invalidateRecord(bytes32)",
  "function verifyMedicalRecord(bytes32) view returns(bool exists,bool invalidated,bytes32 recordHash,uint64 createdAt)",
  "function hasAccess(bytes32,address) view returns(bool)",
  "function accessConsents(bytes32,address) view returns(uint64)",
];
export const iface = new Interface(abi);
export const provider = new JsonRpcProvider(env.rpc);
export const codeHash = (id) => keccak256(toUtf8Bytes(id));
export function address() {
  if (env.contract) return env.contract;
  const p =
    process.env.DEPLOYMENT_PATH ||
    new URL("../../../deployment.json", import.meta.url);
  const deployment = JSON.parse(fs.readFileSync(p));
  if (Number(deployment.chainId) !== env.chainId) throw new AppError(503, "DEPLOYMENT_NETWORK_MISMATCH");
  return deployment.address;
}
export function registry(contractAddress = address()) {
  return new Contract(contractAddress, abi, provider);
}
export async function chainHealth() {
  const network = await provider.getNetwork();
  if (Number(network.chainId) !== env.chainId) throw new AppError(503, "WRONG_CHAIN");
  if ((await provider.getCode(address())) === "0x")
    throw new AppError(503, "CONTRACT_NOT_DEPLOYED");
  if (Number(await registry().VERSION()) !== 4) throw new AppError(503, "CONTRACT_VERSION_MISMATCH");
}
export async function validateReceipt(op, txHash, wallet) {
  await chainHealth();
  const [tx, receipt] = await Promise.all([
    provider.getTransaction(txHash),
    provider.getTransactionReceipt(txHash),
  ]);
  if (!tx || !receipt)
    throw Object.assign(new Error("TRANSACTION_PENDING"), {
      status: 409,
      code: "TRANSACTION_PENDING",
    });
  if (receipt.status !== 1)
    throw Object.assign(new Error("TRANSACTION_REVERTED"), {
      status: 409,
      code: "TRANSACTION_REVERTED",
    });
  const direct =
    tx.to?.toLowerCase() === op.to.toLowerCase() &&
    tx.from.toLowerCase() === wallet?.toLowerCase() &&
    tx.data.toLowerCase() === op.data.toLowerCase() &&
    Number(tx.chainId) === op.chainId && tx.value === 0n;
  if (!direct && !delegatedCallMatches(op, tx, receipt, wallet, iface))
    throw Object.assign(new Error("TRANSACTION_MISMATCH"), {
      status: 422,
      code: "TRANSACTION_MISMATCH",
    });
  const head = Number(await provider.send("eth_blockNumber", []));
  const canonical = await provider.send("eth_getBlockByNumber", [
    "0x" + receipt.blockNumber.toString(16),
    false,
  ]);
  if (canonical?.hash !== receipt.blockHash)
    throw Object.assign(new Error("REORG_DETECTED"), {
      status: 409,
      code: "REORG_DETECTED",
    });
  const confirmations = head - receipt.blockNumber + 1;
  if (confirmations < Number(process.env.CHAIN_CONFIRMATIONS || 1))
    throw Object.assign(new Error("WAIT_CONFIRMATIONS"), {
      status: 409,
      code: "WAIT_CONFIRMATIONS",
    });
  return receipt;
}
