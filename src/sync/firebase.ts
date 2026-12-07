import { getApp, getApps, initializeApp, type FirebaseApp } from 'firebase/app';
import { getAuth, signInAnonymously, type Auth } from 'firebase/auth';
import { initializeFirestore, type Firestore } from 'firebase/firestore';

/**
 * Firebase config comes from .env (see .env.example). Values starting with
 * EXPO_PUBLIC_ are bundled into the app. Firebase web config is not secret;
 * the data is protected by Firestore security rules (firestore.rules).
 */
const config = {
  apiKey: process.env.EXPO_PUBLIC_FIREBASE_API_KEY,
  authDomain: process.env.EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN,
  projectId: process.env.EXPO_PUBLIC_FIREBASE_PROJECT_ID,
  storageBucket: process.env.EXPO_PUBLIC_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: process.env.EXPO_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
  appId: process.env.EXPO_PUBLIC_FIREBASE_APP_ID,
};

export const isFirebaseConfigured = Boolean(config.apiKey && config.projectId && config.appId);

let app: FirebaseApp | null = null;
let db: Firestore | null = null;
let auth: Auth | null = null;

export function getFirebase() {
  if (!isFirebaseConfigured) return null;
  if (!app) {
    app = getApps().length ? getApp() : initializeApp(config);
    // Long polling is more reliable than WebChannel on React Native and weak mobile networks.
    db = initializeFirestore(app, { experimentalForceLongPolling: true });
    auth = getAuth(app);
  }
  return { app, db: db!, auth: auth! };
}

/**
 * Temporary: anonymous sign-in so Firestore rules can require a logged-in user.
 * Replaced by real staff accounts and roles in Sprint 4.
 */
export async function ensureSignedIn() {
  const fb = getFirebase();
  if (!fb) throw new Error('Firebase is not configured. Copy .env.example to .env and fill it in.');
  if (!fb.auth.currentUser) await signInAnonymously(fb.auth);
  return fb.auth.currentUser!;
}
