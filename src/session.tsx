import { useSQLiteContext } from 'expo-sqlite';
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { AppState } from 'react-native';

import { audit } from '@/db/audit';
import { getFacility, getSmsLanguage, type Facility, type SmsLanguage } from '@/db/device';
import { verifyPin, type User } from '@/db/users';

/** Lock the app when it has been in the background this long (shared phones). */
const LOCK_AFTER_MS = 5 * 60 * 1000;
const MAX_ATTEMPTS = 5;
const COOLDOWN_MS = 30 * 1000;

interface Session {
  ready: boolean;
  facility: Facility | null;
  user: User | null;
  smsLanguage: SmsLanguage;
  /** Returns null on success, or a message explaining why login failed. */
  login: (userId: string, pin: string) => Promise<string | null>;
  logout: () => Promise<void>;
  reload: () => Promise<void>;
}

const SessionContext = createContext<Session | null>(null);

export function SessionProvider({ children }: { children: ReactNode }) {
  const db = useSQLiteContext();
  const [ready, setReady] = useState(false);
  const [facility, setFacility] = useState<Facility | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [smsLanguage, setSmsLanguage] = useState<SmsLanguage>('en');
  const failures = useRef<{ count: number; until: number }>({ count: 0, until: 0 });
  const backgroundedAt = useRef<number | null>(null);

  const reload = useCallback(async () => {
    const [f, lang] = await Promise.all([getFacility(db), getSmsLanguage(db)]);
    setFacility(f);
    setSmsLanguage(lang);
    setReady(true);
  }, [db]);

  useEffect(() => {
    let alive = true;
    Promise.all([getFacility(db), getSmsLanguage(db)]).then(([f, lang]) => {
      if (!alive) return;
      setFacility(f);
      setSmsLanguage(lang);
      setReady(true);
    });
    return () => {
      alive = false;
    };
  }, [db]);

  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'background') backgroundedAt.current = Date.now();
      if (state === 'active' && backgroundedAt.current && Date.now() - backgroundedAt.current > LOCK_AFTER_MS) {
        setUser(null);
      }
      if (state === 'active') backgroundedAt.current = null;
    });
    return () => sub.remove();
  }, []);

  const login = useCallback(
    async (userId: string, pin: string) => {
      const f = failures.current;
      if (Date.now() < f.until) {
        return `Too many wrong PINs. Try again in ${Math.ceil((f.until - Date.now()) / 1000)} seconds.`;
      }
      const u = await verifyPin(db, userId, pin);
      if (!u) {
        f.count += 1;
        await audit(db, userId, 'login_failed');
        if (f.count >= MAX_ATTEMPTS) {
          f.count = 0;
          f.until = Date.now() + COOLDOWN_MS;
          return 'Too many wrong PINs. Wait 30 seconds and try again.';
        }
        return `Wrong PIN. ${MAX_ATTEMPTS - f.count} tries left.`;
      }
      failures.current = { count: 0, until: 0 };
      await audit(db, u.id, 'login');
      setUser(u);
      return null;
    },
    [db],
  );

  const logout = useCallback(async () => {
    if (user) await audit(db, user.id, 'logout');
    setUser(null);
  }, [db, user]);

  return (
    <SessionContext.Provider value={{ ready, facility, user, smsLanguage, login, logout, reload }}>
      {children}
    </SessionContext.Provider>
  );
}

export function useSession() {
  const s = useContext(SessionContext);
  if (!s) throw new Error('useSession must be used inside <SessionProvider>');
  return s;
}
