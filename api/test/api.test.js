// Integration test for the escrow API.
// Spins up a local Hardhat node, deploys MilestoneEscrow, creates one escrow,
// then exercises GET /health and GET /escrows/:id over real HTTP.
const { test, before, after } = require("node:test");
const assert = require("node:assert/strict");
const { spawn } = require("node:child_process");
const path = require("node:path");
const { ethers } = require("ethers");

const ROOT = path.join(__dirname, "..", "..");
const RPC_URL = "http://127.0.0.1:8545";
const API_PORT = 3101;

let nodeProc;
let server;
let app;
let contractAddress;
let escrowId;

async function waitForRpc(timeoutMs = 30000) {
  const provider = new ethers.JsonRpcProvider(RPC_URL);
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      await provider.getBlockNumber();
      return provider;
    } catch {
      await new Promise((r) => setTimeout(r, 500));
    }
  }
  throw new Error("Hardhat node did not start in time");
}

before(async () => {
  nodeProc = spawn(path.join(ROOT, "node_modules", ".bin", "hardhat"), ["node", "--port", "8545"], {
    cwd: ROOT,
    stdio: "ignore",
    detached: true,
  });
  const provider = await waitForRpc();

  const artifact = require(path.join(ROOT, "artifacts", "contracts", "Escrow.sol", "MilestoneEscrow.json"));
  const [deployer, client, freelancer, arbiter] = await Promise.all(
    [0, 1, 2, 3].map((i) => provider.getSigner(i))
  );
  const factory = new ethers.ContractFactory(artifact.abi, artifact.bytecode, deployer);
  const contract = await factory.deploy();
  await contract.waitForDeployment();
  contractAddress = await contract.getAddress();

  const deadline = Math.floor(Date.now() / 1000) + 7 * 24 * 60 * 60;
  const tx = await contract
    .connect(client)
    .createEscrow(freelancer.address, arbiter.address, deadline, "API test escrow", {
      value: ethers.parseEther("0.5"),
    });
  const receipt = await tx.wait();
  escrowId = Number(
    receipt.logs
      .map((l) => { try { return contract.interface.parseLog(l); } catch { return null; } })
      .find((p) => p && p.name === "EscrowCreated").args.escrowId
  );

  const { createApp } = require("../index");
  app = createApp({ rpcUrl: RPC_URL, contractAddress });
  await new Promise((resolve) => { server = app.listen(API_PORT, resolve); });
});

after(async () => {
  if (server) await new Promise((resolve) => server.close(resolve));
  if (app) await app.close();
  if (nodeProc) {
    try { process.kill(-nodeProc.pid, "SIGKILL"); } catch { nodeProc.kill("SIGKILL"); }
    await new Promise((resolve) => nodeProc.once("exit", resolve));
  }
});

test("GET /health reports ok and the current block", async () => {
  const res = await fetch(`http://127.0.0.1:${API_PORT}/health`);
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.status, "ok");
  assert.equal(body.contract, contractAddress);
  assert.ok(typeof body.blockNumber === "number");
});

test("GET /escrows/:id returns the created escrow", async () => {
  const res = await fetch(`http://127.0.0.1:${API_PORT}/escrows/${escrowId}`);
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.id, escrowId);
  assert.equal(body.amountEth, "0.5");
  assert.equal(body.stateName, "AwaitingDelivery");
  assert.equal(body.description, "API test escrow");
  assert.ok(body.client.startsWith("0x"));
});

test("GET /escrows/:id returns 404 for a missing escrow", async () => {
  const res = await fetch(`http://127.0.0.1:${API_PORT}/escrows/999`);
  assert.equal(res.status, 404);
  const body = await res.json();
  assert.match(body.error, /not found/);
});

test("GET /escrows/:id returns 400 for a non-numeric id", async () => {
  const res = await fetch(`http://127.0.0.1:${API_PORT}/escrows/abc`);
  assert.equal(res.status, 400);
});
