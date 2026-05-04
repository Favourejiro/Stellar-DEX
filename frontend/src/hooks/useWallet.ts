"use client";

import { useState, useCallback } from "react";
import {
  isConnected,
  getPublicKey,
  signTransaction,
} from "@stellar/freighter-api";

export interface WalletState {
  connected: boolean;
  publicKey: string | null;
  connect: () => Promise<void>;
  signTx: (xdr: string, network: string) => Promise<string>;
  error: string | null;
}

export function useWallet(): WalletState {
  const [publicKey, setPublicKey] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const connect = useCallback(async () => {
    setError(null);
    try {
      const connected = await isConnected();
      if (!connected) {
        setError("Freighter not installed. Please install the extension.");
        return;
      }
      const key = await getPublicKey();
      setPublicKey(key);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Wallet connection failed");
    }
  }, []);

  const signTx = useCallback(
    async (xdr: string, network: string): Promise<string> => {
      const result = await signTransaction(xdr, { networkPassphrase: network });
      return result;
    },
    []
  );

  return { connected: !!publicKey, publicKey, connect, signTx, error };
}
