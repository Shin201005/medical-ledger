const fs = require("node:fs");
const path = require("node:path");
const { ethers } = require("hardhat");
describe("Gas measurements (local EVM, not Sepolia prices)", function () {
  it("writes reproducible transaction gas for requirement operations", async () => {
    const [admin, issuer, holder, manager, doctor] = await ethers.getSigners();
    const Factory = await ethers.getContractFactory("MedicalRecordRegistry");
    const contract = await Factory.deploy();
    await contract.waitForDeployment();
    const rows = [];
    const record = async (name, tx) => {
      const receipt = await tx.wait();
      rows.push({
        operation: name,
        gasUsed: receipt.gasUsed.toString(),
        atOneGweiETH: ethers.formatEther(receipt.gasUsed * 1000000000n),
      });
    };
    await record("deploy", contract.deploymentTransaction());
    await record(
      "whitelist issuer",
      await contract.setHospitalRole(issuer.address, true),
    );
    await record(
      "whitelist manager",
      await contract.setInspectorRole(manager.address, true),
    );
    await record(
      "scope issuer",
      await contract.setWalletScope(issuer.address, ethers.id("demo-org")),
    );
    await record(
      "scope manager",
      await contract.setWalletScope(manager.address, ethers.id("demo-org")),
    );
    const id = ethers.id("gas-demo");
    const payloadHash=ethers.sha256(ethers.toUtf8Bytes('synthetic-encrypted-demo'));
    const bytes=ethers.getBytes(ethers.concat(['0x01551220',payloadHash]));
    let accumulator=0,bits=0,base32='';const alphabet='abcdefghijklmnopqrstuvwxyz234567';
    for(const byte of bytes){accumulator=(accumulator<<8)|byte;bits+=8;while(bits>=5){bits-=5;base32+=alphabet[(accumulator>>>bits)&31];}}
    if(bits)base32+=alphabet[(accumulator<<(5-bits))&31];
    const cid='b'+base32;
    const cidV0=ethers.encodeBase58(ethers.concat(['0x1220',payloadHash]));
    await record('issueMedicalRecord CIDv0 46 chars',await contract.connect(issuer).issueMedicalRecord(ethers.id('gas-cid-v0'),ethers.keccak256(ethers.toUtf8Bytes('DN4010123456789J00'+cidV0)),holder.address,cidV0));
    const commitment = ethers.keccak256(
      ethers.toUtf8Bytes("DN4010123456789J00" + cid),
    );
    await record(
      "issueMedicalRecord",
      await contract
        .connect(issuer)
        .issueMedicalRecord(id, commitment, holder.address, cid),
    );
    await record(
      "grantDoctorAccess",
      await contract
        .connect(holder)
        .grantDoctorAccess(id, doctor.address, 3600),
    );
    await record(
      "revokeDoctorAccess",
      await contract.connect(holder).revokeDoctorAccess(id, doctor.address),
    );
    await record(
      "invalidateRecord",
      await contract.connect(manager).invalidateRecord(id),
    );
    const report = {
      cidLengths:{v0:cidV0.length,v1:cid.length},
      network: "Hardhat local EVM",
      solidity: "0.8.24",
      note: "Local gas units; 1 gwei is an illustration, not a testnet fee quote. Public view via eth_call has no transaction fee.",
      rows,
      verifyMedicalRecordEstimate: (
        await contract.verifyMedicalRecord.estimateGas(id)
      ).toString(),
    };
    const output = path.resolve(
      __dirname,
      "../../docs/blockchain-security/gas-report.json",
    );
    fs.mkdirSync(path.dirname(output), { recursive: true });
    fs.writeFileSync(output, JSON.stringify(report, null, 2));
    console.log(JSON.stringify(report, null, 2));
  });
});
