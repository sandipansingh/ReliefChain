// SPDX-License-Identifier: MIT
pragma solidity ^0.8.30;

interface IDonationManager {
    struct Campaign {
        uint96  totalRaised;
        uint96  totalDisbursed;
        bool    active;
        uint48  createdAt;
        string  disasterTag;
    }

    function donate(uint256 campaignId, bool isAnonymous) external payable;

    function donateERC20(
        uint256 campaignId,
        address token,
        uint256 amount,
        bool isAnonymous
    ) external;

    function releaseFunds(
        uint256 campaignId,
        uint256 proposalId,
        address payable beneficiary,
        uint256 amount,
        bytes32 expectedProofHash
    ) external;

    function createCampaign(string calldata disasterTag) external returns (uint256 campaignId);

    function deactivateCampaign(uint256 campaignId) external;

    function availableBalance(uint256 campaignId) external view returns (uint256);

    function getCampaign(uint256 campaignId) external view returns (Campaign memory);

    function campaignCount() external view returns (uint256);
}
