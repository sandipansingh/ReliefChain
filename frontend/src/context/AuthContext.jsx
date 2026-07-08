/**
 * AuthContext.jsx — SIWE (Sign-In With Ethereum) authentication state.
 *
 * Handles:
 *  - Fetching a nonce from the backend
 *  - Constructing and signing a SIWE message via MetaMask
 *  - Storing the resulting JWT
 *  - Exposing isAuthenticated, isNGO, and signIn/signOut helpers
 */

import {
  createContext,
  useContext,
  useState,
  useCallback,
  useEffect,
} from "react";
import { SiweMessage } from "siwe";
import toast from "react-hot-toast";
import { useWallet } from "./WalletContext";
import { auth as authApi } from "../lib/api";

const AuthContext = createContext(null);
const JWT_KEY = "rc_jwt";
const USER_KEY = "rc_user";

function loadStoredUser() {
  try {
    const raw = localStorage.getItem(USER_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function AuthProvider({ children }) {
  const { address, signer, chainId } = useWallet();
  const [user, setUser] = useState(loadStoredUser);
  const [signing, setSigning] = useState(false);

  const isAuthenticated = Boolean(user && user.address === address);
  const isNGO = isAuthenticated && Boolean(user?.isVerified);

  const signIn = useCallback(async () => {
    if (!signer || !address) {
      toast.error("Connect your wallet first.");
      return;
    }
    setSigning(true);
    try {
      const { nonce } = await authApi.nonce();
      const message = new SiweMessage({
        domain: window.location.host,
        address,
        statement: "Sign in to ReliefChain — decentralized disaster relief.",
        uri: window.location.origin,
        version: "1",
        chainId: chainId ?? 137,
        nonce,
      });
      const preparedMsg = message.prepareMessage();
      const signature = await signer.signMessage(preparedMsg);
      const result = await authApi.verify(preparedMsg, signature);
      const { token, address: verifiedAddress, isVerified } = result.data;
      const userRecord = { address: verifiedAddress, isVerified };
      localStorage.setItem(JWT_KEY, token);
      localStorage.setItem(USER_KEY, JSON.stringify(userRecord));
      setUser(userRecord);
      toast.success("Signed in successfully.");
    } catch (err) {
      const msg =
        err.code === 4001
          ? "Signature rejected."
          : err.message ?? "Sign-in failed.";
      toast.error(msg);
    } finally {
      setSigning(false);
    }
  }, [signer, address, chainId]);

  const signOut = useCallback(() => {
    localStorage.removeItem(JWT_KEY);
    localStorage.removeItem(USER_KEY);
    setUser(null);
    toast("Signed out.");
  }, []);

  useEffect(() => {
    if (!address && user) {
      signOut();
    }
  }, [address, user, signOut]);

  return (
    <AuthContext.Provider
      value={{ user, isAuthenticated, isNGO, signing, signIn, signOut }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
}
