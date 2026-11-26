import fs from "node:fs";
import dotenv from "dotenv";
import {
  Contract,
  ContractFactory,
  JsonRpcProvider,
  Wallet,
  HDNodeWallet,
  getAddress,
} from "ethers";
const root = new URL("../", import.meta.url);
const readEnv = (name) => {
  const file = new URL(name, root);
  return fs.existsSync(file) ? dotenv.parse(fs.readFileSync(file)) : {};
};
const settings = readEnv(".env"),
  secret = readEnv(".env.sepolia-deploy");
let provider;
try {
  const rpc = secret.SEPOLIA_RPC_URL || settings.SEPOLIA_RPC_URL;
  if (!rpc?.startsWith("https://")) throw new Error("HTTPS_RPC_REQUIRED");
  if (!/^(0x)?[a-fA-F0-9]{64}$/.test(secret.DEPLOYER_PRIVATE_KEY || ""))
    throw new Error("SEPARATE_DEPLOYER_KEY_REQUIRED");
  provider = new JsonRpcProvider(rpc);
  if (Number((await provider.getNetwork()).chainId) !== 11155111)
    throw new Error("SEPOLIA_ONLY");
  const wallet = new Wallet(
    secret.DEPLOYER_PRIVATE_KEY.startsWith("0x")
      ? secret.DEPLOYER_PRIVATE_KEY
      : "0x" + secret.DEPLOYER_PRIVATE_KEY,
    provider,
  );
  const local = Array.from({ length: 20 }, (_, i) =>
    HDNodeWallet.fromPhrase(
      "test test test test test test test test test test test junk",
      undefined,
      `m/44'/60'/0'/0/${i}`,
    ).address.toLowerCase(),
  );
  if (local.includes(wallet.address.toLowerCase()))
    throw new Error("PUBLIC_LOCAL_WALLET_FORBIDDEN");
  const artifact = JSON.parse(
    fs.readFileSync(
      new URL(
        "contracts/artifacts/contracts/MedicalRecordRegistry.sol/MedicalRecordRegistry.json",
        root,
      ),
    ),
  );
  const path = new URL("deployment-sepolia.json", root);
  const prior = fs.existsSync(path) ? JSON.parse(fs.readFileSync(path)) : null;
  const existing =
    settings.CONTRACT_ADDRESS ||
    (prior?.chainId === 11155111 ? prior.address : "");
  let output;
  if (existing && !process.argv.includes("--new-contract")) {
    const c = new Contract(getAddress(existing), artifact.abi, provider);
    if (
      (await provider.getCode(existing)) === "0x" ||
      Number(await c.VERSION()) !== 4
    )
      throw new Error("EXISTING_CONTRACT_NOT_V4");
    if ((await c.sysAdmin()).toLowerCase() !== wallet.address.toLowerCase())
      throw new Error("DEPLOYER_NOT_EXISTING_ADMIN");
    output = {
      ...prior,
      address: getAddress(existing),
      chainId: 11155111,
      version: 4,
      admin: wallet.address,
    };
    console.log("Existing V4 retained; no new transaction.");
  } else {
    const c = await new ContractFactory(
      artifact.abi,
      artifact.bytecode,
      wallet,
    ).deploy();
    const receipt = await c
      .deploymentTransaction()
      .wait(Math.max(1, Number(secret.DEPLOY_CONFIRMATIONS || 2)));
    output = {
      address: await c.getAddress(),
      chainId: 11155111,
      version: 4,
      admin: wallet.address,
      txHash: receipt.hash,
    };
  }
  if (prior && prior.address !== output.address)
    fs.writeFileSync(
      new URL(`deployment-sepolia-${Date.now()}.json`, root),
      JSON.stringify(prior, null, 2),
    );
  fs.writeFileSync(path, JSON.stringify(output, null, 2) + "\n");
  console.log(JSON.stringify(output, null, 2));
  console.log(
    "Set CONTRACT_ADDRESS and ADMIN_WALLET in .env. Keep the private key OUT of .env/backend.",
  );
} catch (error) {
  // Provider errors may contain URLs/API keys or signed raw transactions. Do not print them.
  const safe = new Set([
    "HTTPS_RPC_REQUIRED",
    "SEPARATE_DEPLOYER_KEY_REQUIRED",
    "SEPOLIA_ONLY",
    "PUBLIC_LOCAL_WALLET_FORBIDDEN",
    "EXISTING_CONTRACT_NOT_V4",
    "DEPLOYER_NOT_EXISTING_ADMIN",
  ]);
  console.error(
    safe.has(error.message)
      ? error.message
      : "DEPLOY_FAILED: check RPC, testnet ETH, key file and network on your machine.",
  );
  process.exitCode = 1;
} finally {
  provider?.destroy();
}
