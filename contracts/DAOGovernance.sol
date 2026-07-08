// SPDX-License-Identifier: MIT
pragma solidity ^0.8.30;

/**
 * @title DAOGovernance
 * @notice OpenZeppelin Governor fork for ReliefChain. SSI-gated proposal
 *         creation and voting. 1-person-1-vote via IdentityGate checkpoints.
 *         10% quorum of total verified voters at snapshot block.
 *         Proposals are queued through TimelockController before execution.
 * @dev Non-upgradeable by design. To change governance logic, deploy a new
 *      Governor and re-grant Timelock roles while revoking old ones.
 *      Duplicate proposals are prevented by OpenZeppelin's proposal hash
 *      mechanism (identical targets+values+calldatas+descriptionHash revert).
 */

import "@openzeppelin/contracts/governance/Governor.sol";
import "@openzeppelin/contracts/governance/extensions/GovernorSettings.sol";
import "@openzeppelin/contracts/governance/extensions/GovernorCountingSimple.sol";
import "@openzeppelin/contracts/governance/extensions/GovernorVotes.sol";
import "@openzeppelin/contracts/governance/extensions/GovernorTimelockControl.sol";
import "./interfaces/IIdentityGate.sol";
import "./interfaces/IProofRegistry.sol";

contract DAOGovernance is
    Governor,
    GovernorSettings,
    GovernorCountingSimple,
    GovernorVotes,
    GovernorTimelockControl
{

    /// @notice Identity gate for SSI verification checks
    IIdentityGate public immutable identityGate;

    /// @notice Proof registry for proof existence checks
    IProofRegistry public immutable proofRegistry;

    /// @notice Minimum absolute quorum floor (prevents low-voter-pool attacks)
    uint256 public immutable minimumQuorum;

    /// @notice Track proposal description hashes to prevent duplicate proposals
    mapping(bytes32 => bool) private _proposalDescriptionUsed;

    error ProposerNotVerified();
    error VoterNotVerified();
    error DuplicateProposal();

    event QuorumReached(uint256 indexed proposalId, uint256 forVotes, uint256 totalVotes);

    /// @param _votesToken        NGORequestManager (implements IVotes via ERC-5805)
    /// @param _timelock          TimelockController for delayed execution
    /// @param _identityGate      NGORequestManager address for SSI checks
    /// @param _proofRegistry     ProofRegistry address
    /// @param _votingDelay       Blocks before voting starts (43200 ~ 1 day on Polygon)
    /// @param _votingPeriod      Blocks voting is open (129600 ~ 3 days on Polygon)
    /// @param _proposalThreshold Minimum votes to create proposal (1)
    /// @param _minimumQuorum     Absolute minimum number of votes for quorum (e.g. 10)
    constructor(
        IVotes _votesToken,
        TimelockController _timelock,
        IIdentityGate _identityGate,
        IProofRegistry _proofRegistry,
        uint48 _votingDelay,
        uint32 _votingPeriod,
        uint256 _proposalThreshold,
        uint256 _minimumQuorum
    )
        Governor("DAOGovernance")
        GovernorSettings(_votingDelay, _votingPeriod, _proposalThreshold)
        GovernorVotes(_votesToken)
        GovernorTimelockControl(_timelock)
    {
        identityGate = _identityGate;
        proofRegistry = _proofRegistry;
        minimumQuorum = _minimumQuorum;
    }

    /// @notice Create a new proposal. Only SSI-verified addresses may propose.
    /// @dev Prevents duplicate proposals by tracking description hashes.
    function propose(
        address[] memory targets,
        uint256[] memory values,
        bytes[] memory calldatas,
        string memory description
    ) public override returns (uint256) {
        if (!identityGate.isVerified(msg.sender))
            revert ProposerNotVerified();

        // Prevent duplicate proposals with identical descriptions
        bytes32 descHash = keccak256(bytes(description));
        if (_proposalDescriptionUsed[descHash]) revert DuplicateProposal();
        _proposalDescriptionUsed[descHash] = true;

        return super.propose(targets, values, calldatas, description);
    }

    /// @dev Override internal vote cast to enforce SSI verification.
    function _castVote(
        uint256 proposalId,
        address account,
        uint8 support,
        string memory reason,
        bytes memory params
    ) internal override returns (uint256) {
        if (!identityGate.isVerified(account))
            revert VoterNotVerified();
        return super._castVote(proposalId, account, support, reason, params);
    }

    /// @notice Quorum is the greater of 10% of total SSI-verified voters at
    ///         the snapshot block OR the absolute minimum quorum floor.
    /// @dev Prevents attacks on small voter pools where 10% is trivially low.
    function quorum(uint256 timepoint)
        public
        view
        override(Governor)
        returns (uint256)
    {
        uint256 percentQuorum = (token().getPastTotalSupply(timepoint) * 10) / 100;
        return percentQuorum > minimumQuorum ? percentQuorum : minimumQuorum;
    }

    function votingDelay()
        public
        view
        override(Governor, GovernorSettings)
        returns (uint256)
    {
        return super.votingDelay();
    }

    function votingPeriod()
        public
        view
        override(Governor, GovernorSettings)
        returns (uint256)
    {
        return super.votingPeriod();
    }

    function proposalThreshold()
        public
        view
        override(Governor, GovernorSettings)
        returns (uint256)
    {
        return super.proposalThreshold();
    }

    function state(uint256 proposalId)
        public
        view
        override(Governor, GovernorTimelockControl)
        returns (ProposalState)
    {
        return super.state(proposalId);
    }

    function proposalNeedsQueuing(uint256 proposalId)
        public
        view
        override(Governor, GovernorTimelockControl)
        returns (bool)
    {
        return super.proposalNeedsQueuing(proposalId);
    }

    function _queueOperations(
        uint256 proposalId,
        address[] memory targets,
        uint256[] memory values,
        bytes[] memory calldatas,
        bytes32 descriptionHash
    ) internal override(Governor, GovernorTimelockControl) returns (uint48) {
        return super._queueOperations(
            proposalId, targets, values, calldatas, descriptionHash
        );
    }

    function _executeOperations(
        uint256 proposalId,
        address[] memory targets,
        uint256[] memory values,
        bytes[] memory calldatas,
        bytes32 descriptionHash
    ) internal override(Governor, GovernorTimelockControl) {
        super._executeOperations(
            proposalId, targets, values, calldatas, descriptionHash
        );
    }

    function _cancel(
        address[] memory targets,
        uint256[] memory values,
        bytes[] memory calldatas,
        bytes32 descriptionHash
    ) internal override(Governor, GovernorTimelockControl) returns (uint256) {
        return super._cancel(targets, values, calldatas, descriptionHash);
    }

    function _executor()
        internal
        view
        override(Governor, GovernorTimelockControl)
        returns (address)
    {
        return super._executor();
    }
}
