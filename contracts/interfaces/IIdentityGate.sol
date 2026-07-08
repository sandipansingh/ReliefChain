// SPDX-License-Identifier: MIT
pragma solidity ^0.8.30;

interface IIdentityGate {
    function register(
        bytes32 didHash,
        address wallet,
        bytes calldata oracleSignature,
        uint256 nonce,
        uint256 expiry
    ) external;

    function revoke(address wallet) external;

    function isVerified(address wallet) external view returns (bool);

    function didToAddress(bytes32 didHash) external view returns (address);

    function getVotes(address account) external view returns (uint256);

    function getPastVotes(address account, uint256 timepoint) external view returns (uint256);

    function getPastTotalSupply(uint256 timepoint) external view returns (uint256);
}
