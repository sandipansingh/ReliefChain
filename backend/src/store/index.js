/*
 * In-memory data store for ReliefChain backend.
 *
 * Replaces PostgreSQL/Prisma for hackathon simplicity.
 * Data is re-indexed from blockchain events on server startup.
 * No persistence between restarts — that is acceptable for local/testnet demos.
 */

const store = {
  /* campaignId (number) => Campaign object */
  campaigns: new Map(),

  /* Array of Donation objects */
  donations: [],

  /* proposalId (string) => Proposal object */
  proposals: new Map(),

  /* proposalId (string) => Proof object */
  proofs: new Map(),

  /* Array of FundRelease objects */
  releases: [],

  /* wallet (lowercase string) => Identity object */
  identities: new Map(),

  /* contractName (string) => lastBlock (number) */
  cursors: new Map(),
};

export default store;
