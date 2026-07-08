// SPDX-License-Identifier: MIT
pragma solidity ^0.8.30;

/**
 * @title ReputationManager
 * @notice Tracks on-chain reputation scores for NGOs based on request history.
 *         score = (completedProjects * 100) / totalRequests
 *         Score is 0-100 and influences DAO voter trust on the frontend.
 */
contract ReputationManager {

    address public governance;

    struct NGO {
        address wallet;
        uint256 reputationScore;    // 0-100
        uint256 completedProjects;
        uint256 totalRequests;
    }

    mapping(address => NGO) public ngos;

    event RequestRecorded(address indexed ngo, uint256 totalRequests);
    event CompletionRecorded(address indexed ngo, uint256 score, uint256 completed, uint256 total);
    event GovernanceUpdated(address indexed oldGovernance, address indexed newGovernance);

    error OnlyGovernance();
    error ZeroAddress();

    modifier onlyGovernance() {
        if (msg.sender != governance) revert OnlyGovernance();
        _;
    }

    constructor(address _governance) {
        if (_governance == address(0)) revert ZeroAddress();
        governance = _governance;
    }

    /*
     * Called when an NGO submits a fund request.
     * Increments totalRequests and recalculates score.
     */
    function recordRequest(address ngo) external onlyGovernance {
        if (ngo == address(0)) revert ZeroAddress();
        NGO storage n = ngos[ngo];
        if (n.wallet == address(0)) n.wallet = ngo;
        n.totalRequests++;
        n.reputationScore = _score(n.completedProjects, n.totalRequests);
        emit RequestRecorded(ngo, n.totalRequests);
    }

    /*
     * Called when DAO approves and funds are released to an NGO.
     * Increments completedProjects and recalculates score.
     */
    function recordCompletion(address ngo) external onlyGovernance {
        if (ngo == address(0)) revert ZeroAddress();
        NGO storage n = ngos[ngo];
        if (n.wallet == address(0)) n.wallet = ngo;
        n.completedProjects++;
        // Guard: completedProjects cannot exceed totalRequests
        if (n.totalRequests < n.completedProjects) {
            n.totalRequests = n.completedProjects;
        }
        n.reputationScore = _score(n.completedProjects, n.totalRequests);
        emit CompletionRecorded(ngo, n.reputationScore, n.completedProjects, n.totalRequests);
    }

    function getReputation(address ngo) external view returns (uint256) {
        return ngos[ngo].reputationScore;
    }

    function getNGOStats(address ngo) external view returns (NGO memory) {
        return ngos[ngo];
    }

    function updateGovernance(address newGovernance) external onlyGovernance {
        if (newGovernance == address(0)) revert ZeroAddress();
        emit GovernanceUpdated(governance, newGovernance);
        governance = newGovernance;
    }

    function _score(uint256 completed, uint256 total) internal pure returns (uint256) {
        if (total == 0) return 0;
        return (completed * 100) / total;
    }
}
