# Security

This is practice code I wrote while relearning Solidity. It has not been
audited, and I would not put real money through it.

## What I checked

- **Re-entrancy.** `release`, `refund` and `resolveDispute` are all marked
  `nonReentrant` (OpenZeppelin `ReentrancyGuard`), and each one updates the
  escrow state *before* sending ETH. The test suite includes a malicious
  freelancer contract (`contracts/ReentrancyAttacker.sol`) that tries to call
  `release()` again from its `receive()` function; it gets exactly one
  payment and the re-entrant call fails.
- **Access control.** Delivery can only be marked by the freelancer, release
  and refund only by the client, dispute resolution only by the arbiter.
  Every role check is covered by a test, including calls from unrelated
  addresses.
- **State machine.** Release requires `Delivered`; refund requires the
  deadline to have passed; a disputed escrow can't be released or refunded
  directly — only the arbiter can move it. Each invalid transition is tested.
- **No silent failures.** ETH transfers use low-level `call` and revert with
  `TransferFailed` if the send fails, so funds can't silently stay locked in
  a half-finished state.
- **No owner backdoors.** The contract inherits `Ownable` (for future admin
  use) but the owner has no function that moves escrowed funds. Only the
  client, freelancer and arbiter named in an escrow can affect it.

## Known limits

- **Single arbiter, all-or-nothing.** One address decides a dispute and pays
  the full amount to one side. There is no split, no appeal, and no way to
  replace the arbiter. If the arbiter key is lost, a disputed escrow is stuck
  forever.
- **No partial milestones.** One escrow covers one lump sum. Splitting a job
  into stages means creating one escrow per stage.
- **Deadline is client-side trust.** The client can only refund after the
  deadline, but nothing forces the freelancer to deliver before it — a
  freelancer who goes quiet just makes the client wait until the deadline.
- **No protection against a bad arbiter.** The client picks the arbiter at
  creation. Picking an address the freelancer controls, or one that can be
  bribed, defeats the dispute path entirely.
- **Front-running and griefing.** A freelancer can see a pending release or
  dispute transaction; there is nothing time-sensitive enough here for that
  to matter much, but the contract doesn't try to hide anything.
- **The API trusts the RPC.** `GET /escrows/:id` returns whatever the
  configured RPC node says. If the node lies, the API lies. Verify against
  the chain before acting on it.
- **No rate limiting or auth on the API.** It's read-only, but don't expose
  it as a public service without adding that.

## What I still need to check

- I haven't run a gas report or looked at whether the storage layout is
  wasteful for larger use.
- I haven't tested deployment on Sepolia (no RPC key yet) — the deploy
  script exists but hasn't been run.
- I haven't had anyone else review the contract. A second pair of eyes
  before any real use would be the first thing I'd want.
