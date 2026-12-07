import NetInfo from '@react-native-community/netinfo';
import { useSQLiteContext } from 'expo-sqlite';
import { createContext, createElement, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { AppState } from 'react-native';

import { isFirebaseConfigured } from './firebase';
import { getSyncStatus, syncNow, type SyncResult } from './sync';

const SYNC_EVERY_MS = 15 * 60 * 1000;

export interface SyncState {
  pending: number;
  conflicts: number;
  lastSyncAt: string | null;
  online: boolean;
  syncing: boolean;
  error: string | null;
  lastResult: SyncResult | null;
}

/**
 * Syncs automatically: when the app opens, when the network comes back,
 * when the app returns to the foreground, and every 15 minutes.
 */
export function useAutoSync(enabled = true) {
  const db = useSQLiteContext();
  const [state, setState] = useState<SyncState>({
    pending: 0,
    conflicts: 0,
    lastSyncAt: null,
    online: false,
    syncing: false,
    error: null,
    lastResult: null,
  });

  const refresh = useCallback(async () => {
    const s = await getSyncStatus(db);
    setState((prev) => ({ ...prev, ...s }));
  }, [db]);

  const run = useCallback(async () => {
    if (!enabled) return;
    if (!isFirebaseConfigured) {
      setState((prev) => ({ ...prev, error: 'Firebase not configured (.env missing)' }));
      return;
    }
    setState((prev) => ({ ...prev, syncing: true, error: null }));
    try {
      const lastResult = await syncNow(db);
      setState((prev) => ({ ...prev, lastResult }));
    } catch (e) {
      setState((prev) => ({ ...prev, error: e instanceof Error ? e.message : String(e) }));
    } finally {
      setState((prev) => ({ ...prev, syncing: false }));
      await refresh();
    }
  }, [db, refresh, enabled]);

  useEffect(() => {
    refresh();
    let wasOnline = false;
    const unsubNet = NetInfo.addEventListener((net) => {
      const online = Boolean(net.isConnected && net.isInternetReachable !== false);
      setState((prev) => ({ ...prev, online }));
      if (online && !wasOnline) run();
      wasOnline = online;
    });
    const appSub = AppState.addEventListener('change', (s) => {
      if (s === 'active' && wasOnline) run();
    });
    const timer = setInterval(() => wasOnline && run(), SYNC_EVERY_MS);
    return () => {
      unsubNet();
      appSub.remove();
      clearInterval(timer);
    };
  }, [run, refresh]);

  return { ...state, syncNow: run, refresh };
}

type SyncContextValue = ReturnType<typeof useAutoSync>;
const SyncContext = createContext<SyncContextValue | null>(null);

/** Mount once near the root so syncing runs whichever screen is open. */
export function SyncProvider({ children, enabled }: { children: ReactNode; enabled: boolean }) {
  const value = useAutoSync(enabled);
  return createElement(SyncContext.Provider, { value }, children);
}

export function useSync() {
  const ctx = useContext(SyncContext);
  if (!ctx) throw new Error('useSync must be used inside <SyncProvider>');
  return ctx;
}
