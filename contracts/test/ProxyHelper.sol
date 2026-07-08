// SPDX-License-Identifier: MIT
pragma solidity ^0.8.30;

// This file exists solely to force Hardhat to compile ERC1967Proxy so that
// scripts/gasAnalysis.js can deploy UUPS proxies without the hardhat-upgrades plugin.
// Do NOT deploy this contract on mainnet or any production environment.

import "@openzeppelin/contracts/proxy/ERC1967/ERC1967Proxy.sol"; // solhint-disable-line
