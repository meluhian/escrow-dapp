// Address of the deployed MilestoneEscrow contract.
// Set NEXT_PUBLIC_ESCROW_ADDRESS in .env.local after deploying (see README).
export const ESCROW_ADDRESS = (process.env.NEXT_PUBLIC_ESCROW_ADDRESS || "") as `0x${string}`;

export const ESCROW_ABI = [
  {
    type: "function",
    name: "createEscrow",
    stateMutability: "payable",
    inputs: [
      { name: "freelancer", type: "address" },
      { name: "arbiter", type: "address" },
      { name: "deadline", type: "uint256" },
      { name: "description", type: "string" },
    ],
    outputs: [{ name: "escrowId", type: "uint256" }],
  },
  {
    type: "function",
    name: "markDelivered",
    stateMutability: "nonpayable",
    inputs: [{ name: "escrowId", type: "uint256" }],
    outputs: [],
  },
  {
    type: "function",
    name: "release",
    stateMutability: "nonpayable",
    inputs: [{ name: "escrowId", type: "uint256" }],
    outputs: [],
  },
  {
    type: "function",
    name: "refund",
    stateMutability: "nonpayable",
    inputs: [{ name: "escrowId", type: "uint256" }],
    outputs: [],
  },
  {
    type: "function",
    name: "getEscrow",
    stateMutability: "view",
    inputs: [{ name: "escrowId", type: "uint256" }],
    outputs: [
      {
        name: "",
        type: "tuple",
        components: [
          { name: "client", type: "address" },
          { name: "freelancer", type: "address" },
          { name: "arbiter", type: "address" },
          { name: "amount", type: "uint256" },
          { name: "deadline", type: "uint256" },
          { name: "state", type: "uint8" },
          { name: "description", type: "string" },
        ],
      },
    ],
  },
] as const;

export const STATE_NAMES = [
  "Awaiting delivery",
  "Delivered",
  "Released",
  "Refunded",
  "Disputed",
];
