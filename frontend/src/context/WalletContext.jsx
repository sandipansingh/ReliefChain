/**
 * WalletContext.jsx — MetaMask / ethers.js wallet state.
 *
 * Provides:
 *   wallet.address          — connected account (null if disconnected)
 *   wallet.provider         — ethers BrowserProvider
 *   wallet.signer           — ethers Signer
 *   wallet.chainId          — current chain (number)
 *   wallet.connecting       — boolean
 *   wallet.isPolygon        — true when on Polygon Amoy (80002)
 *   wallet.targetChainName  — "Polygon Amoy"
 *   wallet.connect()        — trigger MetaMask connection
 *   wallet.disconnect()     — clear state
 *   wallet.switchToPolygon() — switch to Polygon Amoy
 */

import {
  createContext,
  useContext,
  useEffect,
  useReducer,
  useCallback,
} from "react";
import { BrowserProvider } from "ethers";
import toast from "react-hot-toast";

// Hardhat localhost (chain 31337) for development
const TARGET_CHAIN_ID = 31337;
const POLYGON_PARAMS = {
  chainId: "0x7a69",
  chainName: "Hardhat Localhost",
  nativeCurrency: { name: "ETH", symbol: "ETH", decimals: 18 },
  rpcUrls: ["http://127.0.0.1:8545"],
  blockExplorerUrls: [],
};
const POLYGON_CHAIN_ID = TARGET_CHAIN_ID;
const CONNECTED_KEY = "rc_wallet_connected";

const WalletContext = createContext(null);

const initialState = {
  address: null,
  provider: null,
  signer: null,
  chainId: null,
  connecting: false,
  error: null,
};

function reducer(state, action) {
  switch (action.type) {
    case "CONNECTING":
      return { ...state, connecting: true, error: null };
    case "CONNECTED":
      return {
        ...state,
        connecting: false,
        address: action.address,
        provider: action.provider,
        signer: action.signer,
        chainId: action.chainId,
        error: null,
      };
    case "DISCONNECTED":
      return { ...initialState };
    case "CHAIN_CHANGED":
      return { ...state, chainId: action.chainId };
    case "ERROR":
      return { ...state, connecting: false, error: action.error };
    default:
      return state;
  }
}

export function WalletProvider({ children }) {
  const [state, dispatch] = useReducer(reducer, initialState);

  const connect = useCallback(async (forceAccountPicker = false) => {
    if (!window.ethereum) {
      toast.error("MetaMask not detected. Please install the extension.");
      return;
    }
    dispatch({ type: "CONNECTING" });
    try {
      const provider = new BrowserProvider(window.ethereum);
      // forceAccountPicker uses wallet_requestPermissions so MetaMask shows
      // the account chooser — lets user switch from real account to test account.
      if (forceAccountPicker) {
        await provider.send("wallet_requestPermissions", [
          { eth_accounts: {} },
        ]);
      } else {
        await provider.send("eth_requestAccounts", []);
      }
      const signer = await provider.getSigner();
      const address = await signer.getAddress();
      const network = await provider.getNetwork();
      const chainId = Number(network.chainId);
      localStorage.setItem(CONNECTED_KEY, "1");
      dispatch({ type: "CONNECTED", address, provider, signer, chainId });
    } catch (err) {
      const message =
        err.code === 4001
          ? "Connection rejected by user."
          : err.message ?? "Failed to connect wallet.";
      dispatch({ type: "ERROR", error: message });
      toast.error(message);
    }
  }, []);

  const disconnect = useCallback(() => {
    localStorage.removeItem(CONNECTED_KEY);
    dispatch({ type: "DISCONNECTED" });
  }, []);

  const switchToPolygon = useCallback(async () => {
    if (!window.ethereum) return;
    try {
      await window.ethereum.request({
        method: "wallet_switchEthereumChain",
        params: [{ chainId: POLYGON_PARAMS.chainId }],
      });
      // Re-sync app state — chainChanged event is not always reliable
      await connect();
    } catch (err) {
      // Chain not added yet — add it, then connect
      if (err.code === 4902) {
        try {
          await window.ethereum.request({
            method: "wallet_addEthereumChain",
            params: [POLYGON_PARAMS],
          });
          await connect();
        } catch {
          toast.error("Failed to add Polygon Amoy network.");
        }
      } else if (err.code !== 4001) {
        // 4001 = user rejected, don't show error for that
        toast.error("Failed to switch network.");
      }
    }
  }, [connect]);

  useEffect(() => {
    if (!window.ethereum) return;

    const onAccountsChanged = async (accounts) => {
      if (accounts.length === 0) {
        localStorage.removeItem(CONNECTED_KEY);
        dispatch({ type: "DISCONNECTED" });
        return;
      }
      // Re-init provider on account change
      const provider = new BrowserProvider(window.ethereum);
      const signer = await provider.getSigner();
      const address = await signer.getAddress();
      const network = await provider.getNetwork();
      dispatch({
        type: "CONNECTED",
        address,
        provider,
        signer,
        chainId: Number(network.chainId),
      });
    };

    const onChainChanged = (chainIdHex) => {
      // Number() handles both "0x13882" (hex) and "80002" (decimal) formats
      dispatch({ type: "CHAIN_CHANGED", chainId: Number(chainIdHex) });
    };

    const onDisconnect = () => {
      dispatch({ type: "DISCONNECTED" });
    };

    window.ethereum.on("accountsChanged", onAccountsChanged);
    window.ethereum.on("chainChanged", onChainChanged);
    window.ethereum.on("disconnect", onDisconnect);

    // Auto-reconnect: use eth_requestAccounts if user was previously
    // connected (flag in localStorage). This is silent on already-authorised
    // sites. Fall back to passive eth_accounts otherwise.
    if (localStorage.getItem(CONNECTED_KEY)) {
      connect().catch(() => {
        localStorage.removeItem(CONNECTED_KEY);
      });
    } else {
      window.ethereum
        .request({ method: "eth_accounts" })
        .then((accounts) => {
          if (accounts.length > 0) connect();
        })
        .catch(() => {});
    }

    return () => {
      window.ethereum.removeListener("accountsChanged", onAccountsChanged);
      window.ethereum.removeListener("chainChanged", onChainChanged);
      window.ethereum.removeListener("disconnect", onDisconnect);
    };
  }, [connect]);

  const isPolygon = state.chainId === POLYGON_CHAIN_ID;

  return (
    <WalletContext.Provider
      value={{
        ...state,
        isPolygon,
        targetChainName: POLYGON_PARAMS.chainName,
        connect,
        connectWithPicker: () => connect(true),
        disconnect,
        switchToPolygon,
        POLYGON_CHAIN_ID,
      }}
    >
      {children}
    </WalletContext.Provider>
  );
}

export function useWallet() {
  const ctx = useContext(WalletContext);
  if (!ctx) throw new Error("useWallet must be used within WalletProvider");
  return ctx;
}
