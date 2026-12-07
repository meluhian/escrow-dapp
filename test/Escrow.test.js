const { expect } = require("chai");
const { ethers } = require("hardhat");

const ONE_ETH = ethers.parseEther("1");
const DAY = 24 * 60 * 60;

async function deploy() {
  const [owner, client, freelancer, arbiter, stranger] = await ethers.getSigners();
  const Escrow = await ethers.getContractFactory("MilestoneEscrow");
  const escrow = await Escrow.deploy();
  return { escrow, owner, client, freelancer, arbiter, stranger };
}

async function createEscrow(escrow, client, freelancer, arbiter, value = ONE_ETH) {
  const deadline = (await ethers.provider.getBlock("latest")).timestamp + 7 * DAY;
  const tx = await escrow
    .connect(client)
    .createEscrow(freelancer.address, arbiter.address, deadline, "Build a landing page", { value });
  const receipt = await tx.wait();
  const id = receipt.logs
    .map((l) => { try { return escrow.interface.parseLog(l); } catch { return null; } })
    .find((p) => p && p.name === "EscrowCreated").args.escrowId;
  return { id, deadline };
}

describe("MilestoneEscrow", function () {
  it("creates an escrow and stores its fields", async function () {
    const { escrow, client, freelancer, arbiter } = await deploy();
    const { id } = await createEscrow(escrow, client, freelancer, arbiter);
    const e = await escrow.getEscrow(id);
    expect(e.client).to.equal(client.address);
    expect(e.freelancer).to.equal(freelancer.address);
    expect(e.arbiter).to.equal(arbiter.address);
    expect(e.amount).to.equal(ONE_ETH);
    expect(e.state).to.equal(0); // AwaitingDelivery
    expect(await ethers.provider.getBalance(escrow.target)).to.equal(ONE_ETH);
  });

  it("rejects zero-value deposits and past deadlines", async function () {
    const { escrow, client, freelancer, arbiter } = await deploy();
    const future = (await ethers.provider.getBlock("latest")).timestamp + DAY;
    await expect(
      escrow.connect(client).createEscrow(freelancer.address, arbiter.address, future, "x")
    ).to.be.revertedWithCustomError(escrow, "ZeroAmount");
    const past = (await ethers.provider.getBlock("latest")).timestamp - 1;
    await expect(
      escrow.connect(client).createEscrow(freelancer.address, arbiter.address, past, "x", { value: ONE_ETH })
    ).to.be.revertedWithCustomError(escrow, "DeadlineInPast");
  });

  it("happy path: deliver then release pays the freelancer", async function () {
    const { escrow, client, freelancer, arbiter } = await deploy();
    const { id } = await createEscrow(escrow, client, freelancer, arbiter);
    await escrow.connect(freelancer).markDelivered(id);
    expect((await escrow.getEscrow(id)).state).to.equal(1); // Delivered
    const before = await ethers.provider.getBalance(freelancer.address);
    await expect(escrow.connect(client).release(id))
      .to.emit(escrow, "Released").withArgs(id, ONE_ETH);
    expect((await escrow.getEscrow(id)).state).to.equal(2); // Released
    expect(await ethers.provider.getBalance(freelancer.address)).to.equal(before + ONE_ETH);
  });

  it("rejects release before delivery and double release", async function () {
    const { escrow, client, freelancer, arbiter } = await deploy();
    const { id } = await createEscrow(escrow, client, freelancer, arbiter);
    await expect(escrow.connect(client).release(id))
      .to.be.revertedWithCustomError(escrow, "InvalidState");
    await escrow.connect(freelancer).markDelivered(id);
    await escrow.connect(client).release(id);
    await expect(escrow.connect(client).release(id))
      .to.be.revertedWithCustomError(escrow, "InvalidState");
  });

  it("enforces roles: only freelancer delivers, only client releases", async function () {
    const { escrow, client, freelancer, arbiter, stranger } = await deploy();
    const { id } = await createEscrow(escrow, client, freelancer, arbiter);
    await expect(escrow.connect(stranger).markDelivered(id))
      .to.be.revertedWithCustomError(escrow, "NotFreelancer");
    await expect(escrow.connect(client).markDelivered(id))
      .to.be.revertedWithCustomError(escrow, "NotFreelancer");
    await escrow.connect(freelancer).markDelivered(id);
    await expect(escrow.connect(stranger).release(id))
      .to.be.revertedWithCustomError(escrow, "NotClient");
    await expect(escrow.connect(freelancer).release(id))
      .to.be.revertedWithCustomError(escrow, "NotClient");
  });

  it("refund works after the deadline and not before", async function () {
    const { escrow, client, freelancer, arbiter } = await deploy();
    const { id } = await createEscrow(escrow, client, freelancer, arbiter);
    await expect(escrow.connect(client).refund(id))
      .to.be.revertedWithCustomError(escrow, "DeadlineNotReached");
    await ethers.provider.send("evm_increaseTime", [8 * DAY]);
    await ethers.provider.send("evm_mine");
    const before = await ethers.provider.getBalance(client.address);
    const tx = await escrow.connect(client).refund(id);
    const receipt = await tx.wait();
    const gas = receipt.gasUsed * receipt.gasPrice;
    expect((await escrow.getEscrow(id)).state).to.equal(3); // Refunded
    expect(await ethers.provider.getBalance(client.address)).to.equal(before + ONE_ETH - gas);
    await expect(escrow.connect(client).refund(id))
      .to.be.revertedWithCustomError(escrow, "InvalidState");
  });

  it("dispute: arbiter can pay either side, non-arbiter cannot", async function () {
    const { escrow, client, freelancer, arbiter, stranger } = await deploy();
    const { id } = await createEscrow(escrow, client, freelancer, arbiter);
    await expect(escrow.connect(stranger).raiseDispute(id))
      .to.be.revertedWithCustomError(escrow, "InvalidState");
    await escrow.connect(freelancer).raiseDispute(id);
    expect((await escrow.getEscrow(id)).state).to.equal(4); // Disputed
    await expect(escrow.connect(stranger).resolveDispute(id, true))
      .to.be.revertedWithCustomError(escrow, "NotArbiter");
    const before = await ethers.provider.getBalance(freelancer.address);
    await expect(escrow.connect(arbiter).resolveDispute(id, true))
      .to.emit(escrow, "DisputeResolved").withArgs(id, freelancer.address, ONE_ETH);
    expect(await ethers.provider.getBalance(freelancer.address)).to.equal(before + ONE_ETH);

    // Second escrow: arbiter rules for the client.
    const { id: id2 } = await createEscrow(escrow, client, freelancer, arbiter);
    await escrow.connect(client).raiseDispute(id2);
    await escrow.connect(arbiter).resolveDispute(id2, false);
    expect((await escrow.getEscrow(id2)).state).to.equal(3); // Refunded
  });

  it("cannot release or refund a disputed escrow", async function () {
    const { escrow, client, freelancer, arbiter } = await deploy();
    const { id } = await createEscrow(escrow, client, freelancer, arbiter);
    await escrow.connect(freelancer).markDelivered(id);
    await escrow.connect(client).raiseDispute(id);
    await expect(escrow.connect(client).release(id))
      .to.be.revertedWithCustomError(escrow, "InvalidState");
    await ethers.provider.send("evm_increaseTime", [8 * DAY]);
    await ethers.provider.send("evm_mine");
    await expect(escrow.connect(client).refund(id))
      .to.be.revertedWithCustomError(escrow, "InvalidState");
  });

  it("getEscrow reverts for a nonexistent id", async function () {
    const { escrow } = await deploy();
    await expect(escrow.getEscrow(99)).to.be.revertedWithCustomError(escrow, "InvalidEscrow");
  });

  it("re-entrancy attack on release pays the freelancer exactly once", async function () {
    const { escrow, client, arbiter } = await deploy();
    const Attacker = await ethers.getContractFactory("ReentrancyAttacker");
    const attacker = await Attacker.deploy(escrow.target);
    const deadline = (await ethers.provider.getBlock("latest")).timestamp + 7 * DAY;
    const tx = await escrow
      .connect(client)
      .createEscrow(attacker.target, arbiter.address, deadline, "Attack test", { value: ONE_ETH });
    const receipt = await tx.wait();
    const id = receipt.logs
      .map((l) => { try { return escrow.interface.parseLog(l); } catch { return null; } })
      .find((p) => p && p.name === "EscrowCreated").args.escrowId;
    await attacker.setEscrowId(id);
    await attacker.markDelivered();

    await escrow.connect(client).release(id);
    expect((await escrow.getEscrow(id)).state).to.equal(2); // Released
    // Attacker got exactly 1 ETH — the re-entrant call failed inside receive().
    expect(await ethers.provider.getBalance(attacker.target)).to.equal(ONE_ETH);
    expect(await ethers.provider.getBalance(escrow.target)).to.equal(0);
    expect(await attacker.reentryAttempts()).to.equal(1);
  });
});
