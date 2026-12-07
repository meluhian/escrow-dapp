// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import "@openzeppelin/contracts/access/Ownable.sol";
import "@openzeppelin/contracts/utils/ReentrancyGuard.sol";

/// @title MilestoneEscrow
/// @notice A simple milestone escrow: a client deposits ETH, the freelancer
///         marks work delivered, the client releases payment, and a trusted
///         arbiter can resolve disputes. If the deadline passes without a
///         release, the client can claim a refund.
/// @dev I wrote this while learning Solidity again. It is not audited — do not use it with real funds.
contract MilestoneEscrow is Ownable, ReentrancyGuard {
    enum State {
        AwaitingDelivery,
        Delivered,
        Released,
        Refunded,
        Disputed
    }

    struct Escrow {
        address client;
        address freelancer;
        address arbiter;
        uint256 amount;
        uint256 deadline;
        State state;
        string description;
    }

    uint256 public nextEscrowId;
    mapping(uint256 => Escrow) public escrows;

    event EscrowCreated(
        uint256 indexed escrowId,
        address indexed client,
        address indexed freelancer,
        uint256 amount,
        uint256 deadline
    );
    event Delivered(uint256 indexed escrowId);
    event Released(uint256 indexed escrowId, uint256 amount);
    event Refunded(uint256 indexed escrowId, uint256 amount);
    event Disputed(uint256 indexed escrowId);
    event DisputeResolved(uint256 indexed escrowId, address indexed winner, uint256 amount);

    error ZeroAmount();
    error DeadlineInPast();
    error InvalidEscrow();
    error NotClient();
    error NotFreelancer();
    error NotArbiter();
    error InvalidState();
    error DeadlineNotReached();
    error TransferFailed();

    modifier onlyClient(uint256 escrowId) {
        if (msg.sender != escrows[escrowId].client) revert NotClient();
        _;
    }

    modifier onlyFreelancer(uint256 escrowId) {
        if (msg.sender != escrows[escrowId].freelancer) revert NotFreelancer();
        _;
    }

    modifier onlyArbiter(uint256 escrowId) {
        if (msg.sender != escrows[escrowId].arbiter) revert NotArbiter();
        _;
    }

    constructor() Ownable(msg.sender) {}

    /// @notice Create an escrow by depositing ETH for a freelancer.
    /// @param freelancer The address that will receive the funds on release.
    /// @param arbiter The address trusted to resolve disputes.
    /// @param deadline Unix timestamp after which the client may claim a refund.
    /// @param description Short human-readable description of the work.
    /// @return escrowId The id of the newly created escrow.
    function createEscrow(
        address freelancer,
        address arbiter,
        uint256 deadline,
        string calldata description
    ) external payable returns (uint256 escrowId) {
        if (msg.value == 0) revert ZeroAmount();
        if (deadline <= block.timestamp) revert DeadlineInPast();

        escrowId = nextEscrowId++;
        escrows[escrowId] = Escrow({
            client: msg.sender,
            freelancer: freelancer,
            arbiter: arbiter,
            amount: msg.value,
            deadline: deadline,
            state: State.AwaitingDelivery,
            description: description
        });

        emit EscrowCreated(escrowId, msg.sender, freelancer, msg.value, deadline);
    }

    /// @notice Freelancer marks the work as delivered.
    function markDelivered(uint256 escrowId) external onlyFreelancer(escrowId) {
        Escrow storage e = escrows[escrowId];
        if (e.state != State.AwaitingDelivery) revert InvalidState();
        e.state = State.Delivered;
        emit Delivered(escrowId);
    }

    /// @notice Client releases the escrowed funds to the freelancer.
    function release(uint256 escrowId) external nonReentrant onlyClient(escrowId) {
        Escrow storage e = escrows[escrowId];
        if (e.state != State.Delivered) revert InvalidState();

        e.state = State.Released;
        uint256 amount = e.amount;
        (bool ok, ) = e.freelancer.call{value: amount}("");
        if (!ok) revert TransferFailed();

        emit Released(escrowId, amount);
    }

    /// @notice Client claims a refund after the deadline passes.
    function refund(uint256 escrowId) external nonReentrant onlyClient(escrowId) {
        Escrow storage e = escrows[escrowId];
        if (e.state != State.AwaitingDelivery && e.state != State.Delivered) {
            revert InvalidState();
        }
        if (block.timestamp < e.deadline) revert DeadlineNotReached();

        e.state = State.Refunded;
        uint256 amount = e.amount;
        (bool ok, ) = e.client.call{value: amount}("");
        if (!ok) revert TransferFailed();

        emit Refunded(escrowId, amount);
    }

    /// @notice Either the client or the freelancer can raise a dispute.
    function raiseDispute(uint256 escrowId) external {
        Escrow storage e = escrows[escrowId];
        if (msg.sender != e.client && msg.sender != e.freelancer) revert InvalidState();
        if (e.state != State.AwaitingDelivery && e.state != State.Delivered) {
            revert InvalidState();
        }
        e.state = State.Disputed;
        emit Disputed(escrowId);
    }

    /// @notice The arbiter resolves a dispute, paying the whole escrow to one side.
    /// @param payFreelancer If true the freelancer is paid; otherwise the client is refunded.
    function resolveDispute(uint256 escrowId, bool payFreelancer) external nonReentrant onlyArbiter(escrowId) {
        Escrow storage e = escrows[escrowId];
        if (e.state != State.Disputed) revert InvalidState();

        address winner = payFreelancer ? e.freelancer : e.client;
        e.state = payFreelancer ? State.Released : State.Refunded;
        uint256 amount = e.amount;
        (bool ok, ) = winner.call{value: amount}("");
        if (!ok) revert TransferFailed();

        emit DisputeResolved(escrowId, winner, amount);
    }

    /// @notice Read a full escrow record.
    function getEscrow(uint256 escrowId) external view returns (Escrow memory) {
        if (escrowId >= nextEscrowId) revert InvalidEscrow();
        return escrows[escrowId];
    }
}
