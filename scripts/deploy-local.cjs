const fs = require("fs");
const { JsonRpcProvider, Contract } = require("ethers");
const { execFileSync } = require("child_process");
async function main() {
  const p = process.env.DEPLOYMENT_PATH || "deployment.json",
    provider = new JsonRpcProvider(process.env.RPC_URL);
  if (fs.existsSync(p)) {
    const prior = JSON.parse(fs.readFileSync(p));
    if ((await provider.getCode(prior.address)) !== "0x") {
      const current=new Contract(prior.address,["function VERSION() view returns(uint256)"],provider);
      if(Number(await current.VERSION())!==4) throw new Error("Existing contract is not V4. Preserve old deployment; explicitly deploy V4 for the local test environment.");
      console.log("Existing local V4 contract retained");
      return;
    }
  }
  execFileSync(
    process.execPath,
    [
      require.resolve("hardhat/internal/cli/cli"),
      "run",
      "scripts/deploy.cjs",
      "--network",
      "localhost",
    ],
    { cwd: "/app/contracts", stdio: "inherit" },
  );
}
main().catch((e) => {
  console.error(e.message);
  process.exitCode = 1;
});
