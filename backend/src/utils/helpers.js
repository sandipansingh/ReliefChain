import { ethers } from "ethers";

/**
 * Format wei to human-readable MATIC string.
 */
function formatMatic(weiValue) {
  return ethers.formatEther(weiValue);
}

/**
 * Parse MATIC string to wei BigInt.
 */
function parseMatic(maticString) {
  return ethers.parseEther(maticString);
}

/**
 * Validate an Ethereum address.
 */
function isValidAddress(address) {
  return ethers.isAddress(address);
}

/**
 * Truncate address for display: 0x1234...abcd
 */
function truncateAddress(address) {
  if (!address) return "";
  return `${address.slice(0, 6)}...${address.slice(-4)}`;
}

/**
 * Sleep for given ms — useful for retry backoff.
 */
function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Retry an async function with exponential backoff.
 */
async function retry(fn, maxRetries = 3, baseDelay = 1000) {
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      return await fn();
    } catch (err) {
      if (attempt === maxRetries) throw err;
      const delay = baseDelay * Math.pow(2, attempt);
      await sleep(delay);
    }
  }
}

export {
  formatMatic,
  parseMatic,
  isValidAddress,
  truncateAddress,
  sleep,
  retry,
};
