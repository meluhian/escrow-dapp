// Deploy MilestoneEscrow to Sepolia.
// Requires a .env file (see .env.example) with SEPOLIA_RPC_URL and PRIVATE_KEY.
// This script is NOT run as part of local testing — deployment is pending a
// Sepolia RPC key.
const hre = require("hardhat");

async function main() {
  const [deployer] = await hre.ethers.getSigners();
  console.log("Deploying with:", deployer.address);

  const Escrow = await hre.ethers.getContractFactory("MilestoneEscrow");
  const escrow = await Escrow.deploy();
  await escrow.waitForDeployment();

  console.log("MilestoneEscrow deployed to:", await escrow.getAddress());
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
