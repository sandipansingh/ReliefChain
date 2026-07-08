# ReliefChain — Complete Setup Guide

This guide covers everything from a fresh clone to a live demo:
local development, testnet smart contract deployment, and hosting the backend and frontend.

No Docker, no PostgreSQL, no Redis required.  
The backend is entirely in-memory and re-indexes blockchain events on startup.

---

## Table of Contents

1. [Prerequisites](#1-prerequisites)
2. [Install Dependencies](#2-install-dependencies)
3. [Environment Files](#3-environment-files)
4. [Compile Smart Contracts](#4-compile-smart-contracts)
5. [Local Development](#5-local-development)
6. [Deploy to Polygon Amoy Testnet](#6-deploy-to-polygon-amoy-testnet)
7. [Run Backend Against Testnet](#7-run-backend-against-testnet)
8. [Build and Host Frontend](#8-build-and-host-frontend)
9. [Host Backend for Demo](#9-host-backend-for-demo)
10. [MetaMask Setup](#10-metamask-setup)
11. [Demo Walkthrough](#11-demo-walkthrough)
12. [Project Structure](#12-project-structure)

---

## 1. Prerequisites

| Tool     | Minimum version | Install                      |
| -------- | --------------- | -----------------------------|
| Node.js  | 20.x LTS        | https://nodejs.org           |
| npm      | 10.x            | bundled with Node.js         |
| Git      | any             | https://git-scm.com          |
| MetaMask | any             | https://metamask.io/download |

Verify your environment:

```bash
node -v   # v20.x.x
npm -v    # 10.x.x
```

You will also need:

- A **Pinata** account for IPFS uploads — free tier is fine: https://app.pinata.cloud
- A **throwaway test wallet** with its private key for deploying to testnet (never use a wallet holding real funds)

---

## 2. Install Dependencies

Run these from the project root:

```bash
# Hardhat + Solidity toolchain
npm install

# Express backend
cd backend && npm install && cd ..

# React frontend
cd frontend && npm install && cd ..
```

---

## 3. Environment Files

There are three `.env` files to create — one per layer.

### Root (deployment only)

```bash
cp .env.example .env
```

This is only needed when deploying to a real network. For local Hardhat you can skip it.

```ini
# .env (root)
RPC_URL_AMOY=https://rpc-amoy.polygon.technology
DEPLOYER_PRIVATE_KEY=0x_YOUR_TEST_WALLET_PRIVATE_KEY
# Optional — defaults to deployer address on testnet
# ORACLE_ADDRESS=0x_ORACLE_SIGNER_ADDRESS
```

### Backend

```bash
cp backend/.env.example backend/.env
```

Key values to fill in:

```ini
# backend/.env

NODE_ENV=development
PORT=4000

# RPC — use localhost for Hardhat, Amoy URL for testnet
RPC_URL=http://127.0.0.1:8545
CHAIN_ID=31337

# Paste your Pinata JWT (https://app.pinata.cloud -> API Keys -> Generate)
PINATA_JWT=eyJhbGciOi...your_jwt_here
PINATA_GATEWAY=https://gateway.pinata.cloud

# Contract addresses — filled in after running the deploy script (steps 5 or 6)
TIMELOCK_CONTROLLER_ADDRESS=
DONATION_MANAGER_ADDRESS=
NGO_REQUEST_MANAGER_ADDRESS=
DAO_GOVERNANCE_ADDRESS=
PROOF_REGISTRY_ADDRESS=
FUND_RELEASE_MANAGER_ADDRESS=
REPUTATION_MANAGER_ADDRESS=

# CORS — Vite dev server
CORS_ORIGIN=http://localhost:5173

# JWT secret — change this before any public deployment
JWT_SECRET=reliefchain-dev-secret-change-this
JWT_EXPIRES_IN=7d
```

### Frontend

```bash
cp frontend/.env.example frontend/.env
```

```ini
# frontend/.env

VITE_API_URL=http://localhost:4000
VITE_CHAIN_ID=31337
VITE_RPC_URL=http://127.0.0.1:8545
VITE_EXPLORER_URL=https://amoy.polygonscan.com

# Contract addresses — same values as backend/.env
VITE_DONATION_MANAGER_ADDRESS=
VITE_NGO_REQUEST_MANAGER_ADDRESS=
VITE_DAO_GOVERNANCE_ADDRESS=
VITE_PROOF_REGISTRY_ADDRESS=
VITE_FUND_RELEASE_MANAGER_ADDRESS=
VITE_REPUTATION_MANAGER_ADDRESS=

VITE_IPFS_GATEWAY=https://gateway.pinata.cloud/ipfs
```

---

## 4. Compile Smart Contracts

```bash
npx hardhat compile
```

All seven contracts must compile without errors:

- TimelockController (OpenZeppelin, no source file needed)
- NGORequestManager
- ProofRegistry
- DonationManager
- FundReleaseManager
- DAOGovernance
- ReputationManager

---

## 5. Local Development

This is the fastest way to run everything with no real funds needed.

### Terminal 1 — Start the local Hardhat blockchain

```bash
npx hardhat node
```

Keep this running. It prints 20 funded test accounts with private keys — save them.

### Terminal 2 — Deploy contracts locally

```bash
npx hardhat run scripts/deploy.js --network localhost
```

The script prints the seven contract addresses. Copy the two blocks it shows directly into `backend/.env` and `frontend/.env`.

### Terminal 3 — Start the backend

```bash
cd backend
npm run dev
```

API is available at http://localhost:4000. Confirm it is running:

```bash
curl http://localhost:4000/api/health
# {"status":"ok","timestamp":"..."}
```

### Terminal 4 — Start the frontend

```bash
cd frontend
npm run dev
```

Open http://localhost:5173.

---

## 6. Deploy to Polygon Amoy Testnet

Polygon Amoy is the recommended testnet for demos — it is fast, free, and supported by MetaMask.

### Step 1 — Fund your deployer wallet

Your deployer wallet needs testnet MATIC (POL). Get some from the official faucet:

```
https://faucet.polygon.technology
```

Select **Polygon Amoy** and paste your wallet address. You need at least 0.5 MATIC to cover deployment gas.

Alternative faucets if the main one is slow:
- https://www.alchemy.com/faucets/polygon-amoy
- https://faucets.chain.link

### Step 2 — Set your deployer key

Open the root `.env` file you created in step 3:

```ini
DEPLOYER_PRIVATE_KEY=0x_your_test_wallet_private_key_here
```

Confirm the wallet has a positive balance before deploying:

```bash
# Quick balance check
npx hardhat run --network amoy - <<'EOF'
const [d] = await ethers.getSigners();
const bal = await ethers.provider.getBalance(d.address);
console.log(d.address, ethers.formatEther(bal), "MATIC");
EOF
```

### Step 3 — Deploy

```bash
npx hardhat run scripts/deploy.js --network amoy
```

Deployment takes 1-3 minutes and costs roughly 0.1-0.3 MATIC total. The script prints all addresses when it finishes.

Example output:

```
══════════════════════════════════════════════════════════════════════
  RELIEFCHAIN — CONTRACT DEPLOYMENT
══════════════════════════════════════════════════════════════════════
  Network:    amoy
  Deployer:   0xYOUR_ADDRESS
  Balance:    0.500000 MATIC
...
  TimelockController: 0xAAAA...
  NGORequestManager:  0xBBBB...
  ProofRegistry:      0xCCCC...
  DonationManager:    0xDDDD...
  FundReleaseManager: 0xEEEE...
  DAOGovernance:      0xFFFF...
  ReputationManager:  0xGGGG...

  Copy into backend/.env:
  TIMELOCK_CONTROLLER_ADDRESS=0xAAAA...
  ...

  Copy into frontend/.env:
  VITE_DONATION_MANAGER_ADDRESS=0xDDDD...
  ...
```

### Step 4 — Update both .env files

Open `backend/.env` and `frontend/.env` and paste the addresses the script printed.

Also update these in `backend/.env`:

```ini
RPC_URL=https://rpc-amoy.polygon.technology
CHAIN_ID=80002
```

And in `frontend/.env`:

```ini
VITE_CHAIN_ID=80002
VITE_RPC_URL=https://rpc-amoy.polygon.technology
```

### Step 5 — Verify on Polygonscan (optional)

You can see all deployed contracts on:

```
https://amoy.polygonscan.com/address/0xYOUR_CONTRACT_ADDRESS
```

---

## 7. Run Backend Against Testnet

Once `backend/.env` has the testnet addresses and RPC URL:

```bash
cd backend
npm run dev
```

The event listener connects to Amoy and re-indexes all past events. This may take 10-30 seconds on first start.

For production / always-on hosting, see [section 9](#9-host-backend-for-demo).

---

## 8. Build and Host Frontend

### Build

```bash
cd frontend
npm run build
```

This creates a `frontend/dist/` directory with static files.

### Option A — Deploy to Vercel (recommended, free)

1. Install the Vercel CLI:

   ```bash
   npm install -g vercel
   ```

2. Deploy:

   ```bash
   cd frontend
   vercel --prod
   ```

3. When prompted, set the environment variables. Paste the VITE_ values from `frontend/.env`. You can also set them in the Vercel dashboard under Project -> Settings -> Environment Variables.

4. Vercel gives you a URL like `https://reliefchain.vercel.app`.

### Option B — Deploy to Netlify (free)

1. Install the Netlify CLI:

   ```bash
   npm install -g netlify-cli
   ```

2. Deploy:

   ```bash
   cd frontend
   netlify deploy --prod --dir dist
   ```

3. Set the VITE_ environment variables in the Netlify dashboard under Site -> Environment Variables, then redeploy.

### Option C — Serve locally for demo

If you only need the frontend accessible on your machine during a presentation:

```bash
cd frontend
npm run preview
```

This serves the production build at http://localhost:4173.

---

## 9. Host Backend for Demo

The backend is a standard Node.js/Express app. Any platform that runs Node 20 works.

### Option A — Railway (recommended, free tier available)

1. Create an account at https://railway.app
2. Create a new project, choose "Deploy from GitHub repo"
3. Point it to the `backend/` folder (set the root directory to `backend`)
4. Add all environment variables from `backend/.env` in the Railway dashboard (Variables tab)
5. Set the start command: `npm start`
6. Railway gives you a public URL like `https://reliefchain-api.up.railway.app`
7. Update `VITE_API_URL` in your frontend `.env` to that URL, then rebuild and redeploy the frontend

### Option B — Render (free tier available)

1. Create an account at https://render.com
2. New -> Web Service -> connect your GitHub repo
3. Set root directory to `backend`
4. Build command: `npm install`
5. Start command: `npm start`
6. Add all environment variables from `backend/.env`
7. Deploy — Render gives you a public URL

### Option C — Run locally, expose with ngrok (quickest for a short demo)

If you just need the backend reachable from the internet for a few hours:

```bash
# Install ngrok (https://ngrok.com/download)
ngrok http 4000
```

This gives you a temporary public URL. Update `VITE_API_URL` in the frontend to it.

### Important: Update CORS

When the frontend is on a different domain than localhost, update `backend/.env`:

```ini
CORS_ORIGIN=https://your-frontend-url.vercel.app
```

Restart the backend after changing this.

---

## 10. MetaMask Setup

### For local Hardhat

Add a custom network to MetaMask:

| Field        | Value                   |
| ------------ | ----------------------- |
| Network name | Hardhat Local           |
| RPC URL      | http://127.0.0.1:8545   |
| Chain ID     | 31337                   |
| Currency     | ETH                     |

Then import a test account: copy a private key from the `npx hardhat node` output and use MetaMask -> Import Account -> Paste private key.

### For Polygon Amoy Testnet

MetaMask supports adding Amoy automatically. Go to:

```
https://chainlist.org/chain/80002
```

Click "Add to MetaMask". Then fund your wallet using the faucet links in section 6.

---

## 11. Demo Walkthrough

### Step 1 — Verify SSI Identity

A wallet must be SSI-verified before it can vote in the DAO.

On local networks, the deployer wallet is the oracle. Use it to attest your test wallet identity via the Identity tab in the frontend.

### Step 2 — Donate

- Go to the Donate page
- Select a campaign
- Enter an amount and confirm in MetaMask

### Step 3 — NGO Submits a Release Request

- Go to the NGO Dashboard
- Upload a geo-tagged proof image (JPEG with GPS EXIF metadata works best)
- Submit the request — this anchors the IPFS CID on-chain

### Step 4 — DAO Voting

- Go to DAO Voting
- Review the proposal
- Cast your vote (requires SSI-verified wallet)

### Step 5 — Fund Release

After the voting period ends and quorum is met, queue and execute the proposal to release funds.

---

## 12. Project Structure

```
reliefchain/
  contracts/          Solidity smart contracts
  scripts/deploy.js   Hardhat deployment script (all 7 contracts)
  hardhat.config.js   Network config (localhost + Polygon Amoy)
  .env.example        Root env for deployment keys
  backend/
    src/
      controllers/    Route handlers — read from in-memory store
      services/       blockchain.js, eventListener.js, ipfs.js, cache.js
      store/          In-memory data store (Map-based, re-indexed on startup)
      routes/         Express route definitions
      middleware/     auth.js, validate.js, rateLimiter.js, errorHandler.js
      config/         index.js (env), abis.js (contract ABIs)
      utils/          logger.js, error classes
    .env.example      Backend env template
  frontend/
    src/
      pages/          Landing, Donate, NGODashboard, DAOVoting, FundTracker
      components/     Charts, layout, proof builder, common UI
      context/        WalletContext, AuthContext
      hooks/          useContract, useDonation, useProposals, useProofAnchor
      lib/            contracts.js, api.js, formatters.js, ipfs.js
    .env.example      Frontend env template
  docs/
    ARCHITECTURE.md
    SMART_CONTRACT_SPEC.md
    THREAT_MODEL.md
    ADVERSARIAL_ATTACK_SCENARIO.md
```

---

## Quick-start Checklist

### Local dev

- [ ] `npm install` in root, `backend/`, and `frontend/`
- [ ] `cp backend/.env.example backend/.env` — fill in `PINATA_JWT`
- [ ] `cp frontend/.env.example frontend/.env`
- [ ] `npx hardhat node` (Terminal 1)
- [ ] `npx hardhat run scripts/deploy.js --network localhost` (Terminal 2)
- [ ] Copy addresses from deploy output into `backend/.env` and `frontend/.env`
- [ ] `cd backend && npm run dev` (Terminal 3)
- [ ] `cd frontend && npm run dev` (Terminal 4)
- [ ] Open http://localhost:5173

### Testnet + hosted demo

- [ ] Fund deployer wallet on Polygon Amoy faucet
- [ ] Set `DEPLOYER_PRIVATE_KEY` in root `.env`
- [ ] `npx hardhat run scripts/deploy.js --network amoy`
- [ ] Copy addresses + set `RPC_URL` and `CHAIN_ID=80002` in `backend/.env`
- [ ] Copy addresses + set `VITE_CHAIN_ID=80002` and `VITE_RPC_URL` in `frontend/.env`
- [ ] Deploy backend to Railway/Render, note the public URL
- [ ] Set `VITE_API_URL` to backend public URL
- [ ] Set `CORS_ORIGIN` in `backend/.env` to frontend domain, restart backend
- [ ] `cd frontend && npm run build`, deploy `dist/` to Vercel/Netlify
- [ ] Add Polygon Amoy to MetaMask and fund your test wallet
