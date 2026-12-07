"use client";

import { useState } from "react";
import { parseEther, formatEther } from "viem";
import {
  useAccount,
  useConnect,
  useDisconnect,
  useReadContract,
  useWriteContract,
} from "wagmi";
import { ESCROW_ABI, ESCROW_ADDRESS, STATE_NAMES } from "../lib/contract";

const inputStyle = {
  display: "block",
  width: "100%",
  padding: 8,
  marginBottom: 12,
  boxSizing: "border-box" as const,
};

export default function Home() {
  const { address, isConnected } = useAccount();
  const { connect, connectors, error: connectError } = useConnect();
  const { disconnect } = useDisconnect();
  const { writeContract, isPending, error: writeError } = useWriteContract();

  const [freelancer, setFreelancer] = useState("");
  const [arbiter, setArbiter] = useState("");
  const [amount, setAmount] = useState("0.1");
  const [days, setDays] = useState("7");
  const [description, setDescription] = useState("");
  const [lookupId, setLookupId] = useState("0");
  const [releaseId, setReleaseId] = useState("0");

  const { data: escrow, refetch } = useReadContract({
    address: ESCROW_ADDRESS || undefined,
    abi: ESCROW_ABI,
    functionName: "getEscrow",
    args: [BigInt(lookupId || "0")],
    query: { enabled: !!ESCROW_ADDRESS && lookupId !== "" },
  });

  function createEscrow(e: React.FormEvent) {
    e.preventDefault();
    const deadline = BigInt(Math.floor(Date.now() / 1000) + Number(days) * 86400);
    writeContract({
      address: ESCROW_ADDRESS,
      abi: ESCROW_ABI,
      functionName: "createEscrow",
      args: [freelancer as `0x${string}`, arbiter as `0x${string}`, deadline, description],
      value: parseEther(amount),
    });
  }

  function releaseEscrow(e: React.FormEvent) {
    e.preventDefault();
    writeContract({
      address: ESCROW_ADDRESS,
      abi: ESCROW_ABI,
      functionName: "release",
      args: [BigInt(releaseId)],
    });
  }

  return (
    <main>
      <h1>Milestone Escrow</h1>
      <p>
        A client deposits ETH, the freelancer marks the work delivered, and the
        client releases payment. An arbiter settles disputes; after the deadline
        the client can take a refund.
      </p>

      {!ESCROW_ADDRESS && (
        <p>
          No contract address set. Deploy the contract first, then set
          NEXT_PUBLIC_ESCROW_ADDRESS in frontend/.env.local.
        </p>
      )}

      {isConnected ? (
        <p>
          Connected as {address}{" "}
          <button onClick={() => disconnect()}>Disconnect</button>
        </p>
      ) : (
        <div>
          {connectors.map((c) => (
            <button key={c.id} onClick={() => connect({ connector: c })}>
              Connect {c.name}
            </button>
          ))}
          {connectError && <p>{connectError.message}</p>}
        </div>
      )}

      <h2>Create escrow</h2>
      <form onSubmit={createEscrow}>
        <input style={inputStyle} placeholder="Freelancer address (0x…)" value={freelancer} onChange={(e) => setFreelancer(e.target.value)} required />
        <input style={inputStyle} placeholder="Arbiter address (0x…)" value={arbiter} onChange={(e) => setArbiter(e.target.value)} required />
        <input style={inputStyle} placeholder="Amount in ETH" value={amount} onChange={(e) => setAmount(e.target.value)} required />
        <input style={inputStyle} placeholder="Deadline in days" value={days} onChange={(e) => setDays(e.target.value)} required />
        <input style={inputStyle} placeholder="Description of the work" value={description} onChange={(e) => setDescription(e.target.value)} required />
        <button type="submit" disabled={!isConnected || !ESCROW_ADDRESS || isPending}>
          {isPending ? "Confirm in wallet…" : "Create escrow"}
        </button>
      </form>

      <h2>Look up an escrow</h2>
      <input style={inputStyle} placeholder="Escrow id" value={lookupId} onChange={(e) => setLookupId(e.target.value)} />
      <button onClick={() => refetch()}>Look up</button>
      {escrow && (
        <ul>
          <li>Client: {escrow.client}</li>
          <li>Freelancer: {escrow.freelancer}</li>
          <li>Arbiter: {escrow.arbiter}</li>
          <li>Amount: {formatEther(escrow.amount)} ETH</li>
          <li>Deadline: {new Date(Number(escrow.deadline) * 1000).toLocaleString()}</li>
          <li>State: {STATE_NAMES[escrow.state]}</li>
          <li>Description: {escrow.description}</li>
        </ul>
      )}

      <h2>Release payment</h2>
      <form onSubmit={releaseEscrow}>
        <input style={inputStyle} placeholder="Escrow id" value={releaseId} onChange={(e) => setReleaseId(e.target.value)} required />
        <button type="submit" disabled={!isConnected || !ESCROW_ADDRESS || isPending}>
          Release to freelancer
        </button>
      </form>

      {writeError && <p>Transaction failed: {writeError.message}</p>}
    </main>
  );
}
