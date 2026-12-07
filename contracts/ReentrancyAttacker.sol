// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import "./Escrow.sol";

/// @notice A malicious "freelancer" that tries to re-enter `release()` when it
///         receives ETH, in order to drain the escrow twice.
contract ReentrancyAttacker {
    MilestoneEscrow public immutable escrow;
    uint256 public escrowId;
    uint256 public reentryAttempts;

    constructor(address escrowAddress) {
        escrow = MilestoneEscrow(payable(escrowAddress));
    }

    function setEscrowId(uint256 id) external {
        escrowId = id;
    }

    function markDelivered() external {
        escrow.markDelivered(escrowId);
    }

    receive() external payable {
        reentryAttempts++;
        // Only try once to avoid an infinite loop; the guard should block this.
        if (reentryAttempts == 1) {
            try escrow.release(escrowId) {} catch {}
        }
    }
}
