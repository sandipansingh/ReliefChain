// SPDX-License-Identifier: MIT
pragma solidity ^0.8.30;

/**
 * @title FundReleaseManager
 * @notice Orchestrates the fund release pipeline for ReliefChain. Provides
 *         helper functions to encode fund-release proposals and verify all
 *         preconditions before execution. Acts as the coordination layer
 *         between DAOGovernance, ProofRegistry, and DonationManager.
 * @dev This contract does NOT hold funds. It constructs and validates
 *      governance proposals that, when executed via the TimelockController,
 *      call DonationManager.releaseFunds(). The three-layer defense against
 *      double-spending is enforced at: (1) TimelockController operation hash,
 *      (2) Governor proposal state, (3) DonationManager.proposalExecuted.
 */

import "@openzeppelin/contracts/proxy/utils/Initializable.sol";
import "@openzeppelin/contracts/proxy/utils/UUPSUpgradeable.sol";
import "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import "./interfaces/IProofRegistry.sol";
import "./interfaces/IIdentityGate.sol";
import "./interfaces/IDonationManager.sol";

contract FundReleaseManager is
    Initializable,
    ReentrancyGuard,
    UUPSUpgradeable
{

    /// @notice DonationManager (escrow) contract
    IDonationManager public donationManager;

    /// @notice ProofRegistry for proof verification
    IProofRegistry public proofRegistry;

    /// @notice Identity gate for SSI verification
    IIdentityGate public identityGate;

    /// @notice TimelockController address (governance)
    address public governance;

    /// @notice Track release request nonces to prevent duplicate submissions
    mapping(bytes32 => bool) public releaseRequestSubmitted;

    /// @notice Approved release requests awaiting governance execution
    mapping(uint256 => ReleaseRequest) public releaseRequests;

    struct ReleaseRequest {
        uint256 campaignId;
        uint256 proposalId;
        address payable beneficiary;
        uint256 amount;
        bytes32 proofHash;
        address requester;
        uint48  submittedAt;
        bool    executed;
    }

    /// @dev Reserved storage gap for future upgrades
    uint256[42] private __gap;

    event ReleaseRequested(
        uint256 indexed proposalId,
        uint256 indexed campaignId,
        address indexed beneficiary,
        uint256 amount,
        bytes32 proofHash,
        address requester
    );

    event ReleaseExecuted(
        uint256 indexed proposalId,
        uint256 indexed campaignId,
        address indexed beneficiary,
        uint256 amount
    );

    error OnlyGovernance();
    error RequesterNotVerified();
    error ProofNotAnchored();
    error ProofHashMismatch();
    error InsufficientCampaignBalance();
    error DuplicateReleaseRequest();
    error ReleaseAlreadyExecuted();
    error ZeroAmount();
    error ZeroAddress();
    error RequestNotFound();

    modifier onlyGovernance() {
        if (msg.sender != governance) revert OnlyGovernance();
        _;
    }

    /// @custom:oz-upgrades-unsafe-allow constructor
    constructor() {
        _disableInitializers();
    }

    /// @param _donationManager  DonationManager (escrow) address
    /// @param _proofRegistry    ProofRegistry address
    /// @param _identityGate     NGORequestManager address
    /// @param _governance       TimelockController address
    function initialize(
        address _donationManager,
        address _proofRegistry,
        address _identityGate,
        address _governance
    ) external initializer {
        if (
            _donationManager == address(0) ||
            _proofRegistry == address(0) ||
            _identityGate == address(0) ||
            _governance == address(0)
        ) revert ZeroAddress();

        donationManager = IDonationManager(_donationManager);
        proofRegistry = IProofRegistry(_proofRegistry);
        identityGate = IIdentityGate(_identityGate);
        governance = _governance;
    }

    /// @notice Submit a fund release request. Only SSI-verified NGOs may submit.
    /// @dev This creates a release request record and validates all preconditions.
    ///      The actual release happens when the governance proposal is executed
    ///      via the TimelockController calling DonationManager.releaseFunds().
    /// @param campaignId   Source campaign ID.
    /// @param proposalId   Governor proposal ID (must have proof anchored).
    /// @param beneficiary  Address that will receive the funds.
    /// @param amount       Amount in wei to release.
    /// @param proofHash    Expected keccak256 of the proof bundle bytes.
    function submitReleaseRequest(
        uint256 campaignId,
        uint256 proposalId,
        address payable beneficiary,
        uint256 amount,
        bytes32 proofHash
    ) external nonReentrant {
        if (!identityGate.isVerified(msg.sender)) revert RequesterNotVerified();
        if (amount == 0) revert ZeroAmount();
        if (beneficiary == address(0)) revert ZeroAddress();

        // Deduplicate by (proposalId, campaignId, beneficiary, amount)
        bytes32 requestKey = keccak256(
            abi.encodePacked(proposalId, campaignId, beneficiary, amount)
        );
        if (releaseRequestSubmitted[requestKey]) revert DuplicateReleaseRequest();

        if (!proofRegistry.isAnchored(proposalId)) revert ProofNotAnchored();

        bytes32 storedHash = proofRegistry.contentHash(proposalId);
        if (storedHash != proofHash) revert ProofHashMismatch();

        uint256 available = donationManager.availableBalance(campaignId);
        if (available < amount) revert InsufficientCampaignBalance();

        releaseRequestSubmitted[requestKey] = true;
        releaseRequests[proposalId] = ReleaseRequest({
            campaignId: campaignId,
            proposalId: proposalId,
            beneficiary: beneficiary,
            amount: amount,
            proofHash: proofHash,
            requester: msg.sender,
            submittedAt: uint48(block.timestamp),
            executed: false
        });

        emit ReleaseRequested(
            proposalId,
            campaignId,
            beneficiary,
            amount,
            proofHash,
            msg.sender
        );
    }

    /// @notice Execute a release request. Only callable by governance (TimelockController)
    ///         after the DAO proposal has passed and the timelock delay has elapsed.
    /// @dev Calls DonationManager.releaseFunds() which independently enforces
    ///      both the governance gate and the proof gate.
    /// @param proposalId Governor proposal ID.
    function executeRelease(uint256 proposalId)
        external
        nonReentrant
        onlyGovernance
    {
        ReleaseRequest storage req = releaseRequests[proposalId];
        if (req.submittedAt == 0) revert RequestNotFound();
        if (req.executed) revert ReleaseAlreadyExecuted();

        // Re-validate proof before execution
        if (!proofRegistry.isAnchored(proposalId)) revert ProofNotAnchored();
        bytes32 storedHash = proofRegistry.contentHash(proposalId);
        if (storedHash != req.proofHash) revert ProofHashMismatch();

        // Mark as executed before external call (CEI pattern)
        req.executed = true;

        // DonationManager.releaseFunds enforces its own dual-gate checks
        donationManager.releaseFunds(
            req.campaignId,
            req.proposalId,
            req.beneficiary,
            req.amount,
            req.proofHash
        );

        emit ReleaseExecuted(
            proposalId,
            req.campaignId,
            req.beneficiary,
            req.amount
        );
    }

    /// @notice Validate all preconditions for a fund release without executing.
    ///         Useful for front-end pre-flight checks.
    /// @return proofAnchored  Whether proof exists in ProofRegistry.
    /// @return hashMatches    Whether the provided hash matches the stored hash.
    /// @return sufficientFunds Whether the campaign has enough balance.
    function validateRelease(
        uint256 campaignId,
        uint256 proposalId,
        uint256 amount,
        bytes32 proofHash
    )
        external
        view
        returns (
            bool proofAnchored,
            bool hashMatches,
            bool sufficientFunds
        )
    {
        proofAnchored = proofRegistry.isAnchored(proposalId);

        if (proofAnchored) {
            bytes32 storedHash = proofRegistry.contentHash(proposalId);
            hashMatches = (storedHash == proofHash);
        }

        uint256 available = donationManager.availableBalance(campaignId);
        sufficientFunds = (available >= amount);
    }

    /// @notice Encode the calldata for a releaseFunds proposal.
    ///         Useful for constructing Governor proposals off-chain.
    /// @return target   DonationManager address.
    /// @return value    0 (no MATIC sent with the call).
    /// @return callData Encoded releaseFunds call.
    function encodeReleaseProposal(
        uint256 campaignId,
        uint256 proposalId,
        address payable beneficiary,
        uint256 amount,
        bytes32 proofHash
    )
        external
        view
        returns (
            address target,
            uint256 value,
            bytes memory callData
        )
    {
        target = address(donationManager);
        value = 0;
        callData = abi.encodeCall(
            IDonationManager.releaseFunds,
            (campaignId, proposalId, beneficiary, amount, proofHash)
        );
    }

    /// @notice Get a release request by proposal ID.
    function getReleaseRequest(uint256 proposalId)
        external
        view
        returns (ReleaseRequest memory)
    {
        return releaseRequests[proposalId];
    }

    function _authorizeUpgrade(address) internal override onlyGovernance {}
}
