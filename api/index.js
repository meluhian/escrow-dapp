const express = require("express");
const { ethers } = require("ethers");
const fs = require("fs");
const path = require("path");

const STATE_NAMES = ["AwaitingDelivery", "Delivered", "Released", "Refunded", "Disputed"];

// Minimal ABI for reading escrow state — kept in sync with contracts/Escrow.sol.
const ABI = [
  "function nextEscrowId() view returns (uint256)",
  "function getEscrow(uint256 escrowId) view returns (tuple(address client, address freelancer, address arbiter, uint256 amount, uint256 deadline, uint8 state, string description))",
];

function loadAbi() {
  // Prefer the compiled artifact when the contract has been built.
  const artifactPath = path.join(__dirname, "..", "artifacts", "contracts", "Escrow.sol", "MilestoneEscrow.json");
  try {
    return JSON.parse(fs.readFileSync(artifactPath, "utf8")).abi;
  } catch {
    return ABI;
  }
}

function createApp({ rpcUrl, contractAddress } = {}) {
  const rpc = rpcUrl || process.env.RPC_URL || "http://127.0.0.1:8545";
  const address = contractAddress || process.env.ESCROW_ADDRESS;
  const provider = new ethers.JsonRpcProvider(rpc);
  const contract = address ? new ethers.Contract(address, loadAbi(), provider) : null;

  const app = express();
  app.use(express.json());

  app.get("/health", async (req, res) => {
    try {
      const blockNumber = await provider.getBlockNumber();
      res.json({ status: "ok", rpcUrl: rpc, blockNumber, contract: address || null });
    } catch (err) {
      res.status(503).json({ status: "error", error: err.message });
    }
  });

  app.get("/escrows/:id", async (req, res) => {
    if (!contract) {
      return res.status(503).json({ error: "ESCROW_ADDRESS is not configured" });
    }
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id < 0) {
      return res.status(400).json({ error: "escrow id must be a non-negative integer" });
    }
    try {
      const e = await contract.getEscrow(id);
      res.json({
        id,
        client: e.client,
        freelancer: e.freelancer,
        arbiter: e.arbiter,
        amountWei: e.amount.toString(),
        amountEth: ethers.formatEther(e.amount),
        deadline: Number(e.deadline),
        deadlineISO: new Date(Number(e.deadline) * 1000).toISOString(),
        state: Number(e.state),
        stateName: STATE_NAMES[Number(e.state)],
        description: e.description,
      });
    } catch (err) {
      res.status(404).json({ error: `escrow ${id} not found`, detail: err.shortMessage || err.message });
    }
  });

  // Lets tests shut the provider down cleanly so the process can exit.
  app.close = async () => {
    await provider.destroy();
  };

  return app;
}

module.exports = { createApp };
