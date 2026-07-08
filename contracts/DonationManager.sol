// SPDX-License-Identifier: MIT
pragma solidity ^0.8.30;

/**
 * @title DonationManager
 * @notice Escrow contract for ReliefChain. Holds MATIC and ERC-20 donations
 *         per disaster campaign. Funds are released only through the dual-gate
 *         mechanism: DAO governance approval AND matching IPFS proof hash.
 * @dev Optimized for Polygon PoS gas costs via storage packing, custom errors,
 *      calldata parameters, and events-over-storage for donation history.
 *      Uses UUPS upgradeability gated by the TimelockController.
 */

import "@openzeppelin/contracts/proxy/utils/Initializable.sol";
import "@openzeppelin/contracts/proxy/utils/UUPSUpgradeable.sol";
import "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import "./interfaces/IProofRegistry.sol";

contract DonationManager is
    Initializable,
    ReentrancyGuard,
    UUPSUpgradeable
{
    using SafeERC20 for IERC20;

    /// @notice TimelockController address (sole caller for privileged functions)
    address public governance;

    /// @notice ProofRegistry for dual-gate verification
    IProofRegistry public proofRegistry;

    /// @notice Total number of campaigns created
    uint48 public campaignCount;

    /// @dev Storage-packed campaign struct. First 5 fields fit in 1 slot (31 bytes).
    struct Campaign {
        uint96  totalRaised;       // 12 bytes — max ~79B MATIC, sufficient
        uint96  totalDisbursed;    // 12 bytes
        bool    active;            //  1 byte
        uint48  createdAt;         //  6 byte
        string  disasterTag;       // separate slot (dynamic)
    }

    /// @notice campaignId => Campaign
    mapping(uint256 => Campaign) public campaigns;

    /// @notice campaignId => tokenAddress => balance
    mapping(uint256 => mapping(address => uint256)) public campaignTokenBalances;

    /// @notice proposalId => already-executed flag (double-spend guard)
    mapping(uint256 => bool) public proposalExecuted;

    /// @notice Whitelisted ERC-20 tokens
    mapping(address => bool) public allowedTokens;

    /// @notice Cumulative native MATIC donated across all campaigns
    uint256 public totalDonations;

    /// @dev Reserved storage gap for future upgrades
    uint256[44] private __gap;

    event CampaignCreated(uint256 indexed campaignId, string disasterTag);
    event CampaignDeactivated(uint256 indexed campaignId);
    event Donated(
        uint256 indexed campaignId,
        address indexed donor,
        uint256 amount,
        bool    isAnonymous
    );
    event DonatedERC20(
        uint256 indexed campaignId,
        address indexed donor,
        address indexed token,
        uint256 amount,
        bool    isAnonymous
    );
    event FundsReleased(
        uint256 indexed campaignId,
        uint256 indexed proposalId,
        address indexed beneficiary,
        uint256 amount
    );
    event TokenWhitelisted(address indexed token, bool allowed);

    error CampaignInactive();
    error InsufficientBalance();
    error OnlyGovernance();
    error ProposalAlreadyExecuted();
    error ProofNotAnchored();
    error ProofHashMismatch();
    error TransferFailed();
    error ZeroAmount();
    error ZeroAddress();
    error TokenNotAllowed();

    modifier onlyGovernance() {
        if (msg.sender != governance) revert OnlyGovernance();
        _;
    }

    /// @custom:oz-upgrades-unsafe-allow constructor
    constructor() {
        _disableInitializers();
    }

    /// @param _governance   TimelockController address
    /// @param _proofRegistry ProofRegistry contract address
    function initialize(
        address _governance,
        address _proofRegistry
    ) external initializer {
        if (_governance == address(0) || _proofRegistry == address(0))
            revert ZeroAddress();

        governance = _governance;
        proofRegistry = IProofRegistry(_proofRegistry);
    }

    /// @notice Donate native MATIC to a campaign.
    /// @param campaignId Target campaign ID.
    /// @param isAnonymous  If true, donor address is suppressed in events.
    function donate(uint256 campaignId, bool isAnonymous) external payable {
        if (msg.value == 0) revert ZeroAmount();
        Campaign storage c = campaigns[campaignId];
        if (!c.active) revert CampaignInactive();

        c.totalRaised += uint96(msg.value);
        totalDonations += msg.value;

        emit Donated(
            campaignId,
            isAnonymous ? address(0) : msg.sender,
            msg.value,
            isAnonymous
        );
    }

    /// @notice Donate whitelisted ERC-20 tokens to a campaign.
    /// @param campaignId Target campaign ID.
    /// @param token      ERC-20 token address (must be whitelisted).
    /// @param amount     Token amount (caller must have approved this contract).
    /// @param isAnonymous  If true, donor address is suppressed in events.
    function donateERC20(
        uint256 campaignId,
        address token,
        uint256 amount,
        bool isAnonymous
    ) external {
        if (amount == 0) revert ZeroAmount();
        if (!allowedTokens[token]) revert TokenNotAllowed();
        Campaign storage c = campaigns[campaignId];
        if (!c.active) revert CampaignInactive();

        IERC20(token).safeTransferFrom(msg.sender, address(this), amount);
        campaignTokenBalances[campaignId][token] += amount;

        emit DonatedERC20(
            campaignId,
            isAnonymous ? address(0) : msg.sender,
            token,
            amount,
            isAnonymous
        );
    }

    /// @notice Release funds to a beneficiary. Enforces BOTH:
    ///         Gate 1 — Governance approval (caller must be TimelockController)
    ///         Gate 2 — IPFS proof must be anchored AND expectedProofHash must match
    /// @dev    Follows checks-effects-interactions. ReentrancyGuard as defense-in-depth.
    /// @param campaignId        Source campaign.
    /// @param proposalId        Governor proposal ID (links to proof).
    /// @param beneficiary       Recipient address.
    /// @param amount            Amount in wei.
    /// @param expectedProofHash Expected keccak256 of the proof bundle bytes.
    function releaseFunds(
        uint256 campaignId,
        uint256 proposalId,
        address payable beneficiary,
        uint256 amount,
        bytes32 expectedProofHash
    ) external nonReentrant onlyGovernance {
        if (amount == 0) revert ZeroAmount();
        if (beneficiary == address(0)) revert ZeroAddress();
        if (proposalExecuted[proposalId]) revert ProposalAlreadyExecuted();
        if (!proofRegistry.isAnchored(proposalId)) revert ProofNotAnchored();

        // Gate 2b: Verify proof hash matches stored proof
        bytes32 storedHash = proofRegistry.contentHash(proposalId);
        if (storedHash != expectedProofHash) revert ProofHashMismatch();

        Campaign storage c = campaigns[campaignId];
        uint256 available = uint256(c.totalRaised) - uint256(c.totalDisbursed);
        if (available < amount) revert InsufficientBalance();

        proposalExecuted[proposalId] = true;
        c.totalDisbursed += uint96(amount);

        (bool ok, ) = beneficiary.call{value: amount}("");
        if (!ok) revert TransferFailed();

        emit FundsReleased(campaignId, proposalId, beneficiary, amount);
    }

    /// @notice Create a new disaster campaign. Only callable via governance.
    function createCampaign(string calldata disasterTag)
        external
        onlyGovernance
        returns (uint256 campaignId)
    {
        campaignId = ++campaignCount;
        campaigns[campaignId] = Campaign({
            totalRaised: 0,
            totalDisbursed: 0,
            active: true,
            createdAt: uint48(block.timestamp),
            disasterTag: disasterTag
        });
        emit CampaignCreated(campaignId, disasterTag);
    }

    /// @notice Deactivate a campaign (no new donations). Only callable via governance.
    function deactivateCampaign(uint256 campaignId)
        external
        onlyGovernance
    {
        campaigns[campaignId].active = false;
        emit CampaignDeactivated(campaignId);
    }

    /// @notice Whitelist or delist an ERC-20 token. Only callable via governance.
    function whitelistToken(address token, bool allowed)
        external
        onlyGovernance
    {
        allowedTokens[token] = allowed;
        emit TokenWhitelisted(token, allowed);
    }

    /// @notice Available (undisbursed) native MATIC balance for a campaign.
    function availableBalance(uint256 campaignId)
        external
        view
        returns (uint256)
    {
        Campaign storage c = campaigns[campaignId];
        return uint256(c.totalRaised) - uint256(c.totalDisbursed);
    }

    /// @notice Get full campaign data.
    function getCampaign(uint256 campaignId)
        external
        view
        returns (Campaign memory)
    {
        return campaigns[campaignId];
    }

    function _authorizeUpgrade(address) internal override onlyGovernance {}

    /// @dev Reject raw MATIC transfers. Must use donate().
    receive() external payable {
        revert("Use donate()");
    }
}
