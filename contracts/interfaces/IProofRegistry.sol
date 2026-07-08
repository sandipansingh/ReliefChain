// SPDX-License-Identifier: MIT
pragma solidity ^0.8.30;

interface IProofRegistry {
    struct ProofBundle {
        bytes32 contentHash;
        uint48  timestamp;
        address submitter;
        string  ipfsCid;
    }

    function anchorProof(
        uint256 proposalId,
        string calldata cid,
        bytes32 contentHash
    ) external;

    function isAnchored(uint256 proposalId) external view returns (bool);

    function getProof(uint256 proposalId) external view returns (ProofBundle memory);

    function contentHash(uint256 proposalId) external view returns (bytes32);
}
