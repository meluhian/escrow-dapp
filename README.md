# Milestone Escrow

A small escrow dapp: a client deposits ETH for a piece of work, the freelancer
marks it delivered, and the client releases the payment. If the two sides
disagree, a named arbiter decides who gets the money. If the deadline passes
with no release, the client can take a refund.

I learned Solidity, JavaScript and Node.js about five years ago and haven't
used them professionally since. I built this to work through them again —
writing the contract, testing the failure cases, and wiring up an API and a
frontend around it. I have no professional experience in the field, so treat
this as practice code, not something to put real money into.

## What is in here

- `contracts/Escrow.sol` — the escrow contract. One escrow per id, with a
  client, a freelancer, an arbiter, an amount, a deadline and a state
  (awaiting delivery, delivered, released, refunded, disputed).
- `contracts/ReentrancyAttacker.sol` — a test-only contract that tries to
  re-enter `release()` when it receives ETH. It exists so the test suite can
  prove the guard works.
- `test/Escrow.test.js` — 10 Hardhat tests: creating escrows, the happy path,
  role checks, refunds before/after the deadline, disputes resolved both
  ways, and the re-entrancy attempt.
- `api/` — a small Express API (plain JavaScript, ethers.js) that reads
  escrow state from the chain. `GET /health` and `GET /escrows/:id`.
- `frontend/` — a minimal Next.js app (wagmi/viem) to connect a wallet,
  create an escrow, look one up, and release payment.
- `scripts/deploy.js` — deploys to Sepolia. I haven't run it yet; see below.

## Running it

Prerequisites: Node 24, npm 10.

```bash
# Contract: compile and test
npm install
npx hardhat test

# API (needs a local chain running: `npx hardhat node` in another terminal,
# and ESCROW_ADDRESS set after deploying locally)
cd api
npm install
npm test        # spins up its own Hardhat node, deploys, and tests the endpoints
npm start       # serves on :3001

# Frontend
cd frontend
npm install
npm run build
npm run dev     # http://localhost:3000
```

Set the contract address for the frontend in `frontend/.env.local`:

```
NEXT_PUBLIC_ESCROW_ADDRESS=0x...
```

## Deploying to Sepolia

Not done yet — I don't have a Sepolia RPC key set up. When I do:

1. Copy `.env.example` to `.env` and fill in `SEPOLIA_RPC_URL` and
   `PRIVATE_KEY` (a throwaway testnet key, never a real one).
2. Add a Sepolia network to `hardhat.config.js` — right now it only has the
   default local network, on purpose.
3. Run `npx hardhat run scripts/deploy.js --network sepolia`.

## What I relearned doing this

- Solidity 0.8.24 with OpenZeppelin 5: `Ownable` takes the initial owner in
  the constructor now, and `ReentrancyGuard` is `nonReentrant` on the
  functions that move ETH.
- Checks-effects-interactions: every function that sends ETH updates state
  first, then calls out, and the release/refund/dispute functions are guarded
  against re-entrancy. The test with the attacker contract confirms a second
  payout can't happen.
- ethers v6: `JsonRpcProvider`, `ContractFactory`, and `parseEther` /
  `formatEther` instead of the v5 `utils` helpers.
- wagmi v2: the `wagmi/connectors` barrel also pulls in the Base Account
  connector, which needs optional `@x402` packages that aren't installed and
  breaks a Next.js build. Importing `injected` from `@wagmi/core` directly
  avoids that. See the comment in `frontend/wagmi.ts`.
- Next 15 needs TypeScript 5; npm pulled in TypeScript 7 on its own, so the
  frontend pins `typescript@^5` as a dev dependency.

## Project structure

```
escrow-dapp/
├── contracts/          Escrow.sol, ReentrancyAttacker.sol (test only)
├── test/               Hardhat tests
├── scripts/            deploy.js (Sepolia, not run yet)
├── api/                Express API + node:test integration tests
├── frontend/           Next.js + wagmi/viem
├── hardhat.config.js
├── .env.example
├── README.md
├── SECURITY.md
└── LICENSE
```

## Limits

- The arbiter is a single address the client picks at creation. If that
  address is lost or uncooperative, a disputed escrow stays stuck.
- Disputes are all-or-nothing: the arbiter pays the whole amount to one side.
  There is no split and no appeal.
- The API is read-only and has no auth. It is a thin view over the contract,
  not a service to trust on its own — check the chain.
- The contract is not audited. See SECURITY.md.
