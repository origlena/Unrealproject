import { initializeApp, getApps, getApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider } from 'firebase/auth';
import { getStorage } from 'firebase/storage';
import { getAnalytics, isSupported, Analytics } from 'firebase/analytics';
import { ORIGLENA_FIREBASE_CONFIG } from '../config/firebaseProject';

const metaEnv = (import.meta as any).env || {};
const measurementId = String(metaEnv.VITE_FIREBASE_MEASUREMENT_ID || '').trim();

// Firebase is used strictly for Authentication (Google Sign-In) & optional Analytics.
// Primary database is Supabase (PostgreSQL).
const firebaseConfig = {
  apiKey: metaEnv.VITE_FIREBASE_API_KEY || ORIGLENA_FIREBASE_CONFIG.apiKey,
  authDomain: metaEnv.VITE_FIREBASE_AUTH_DOMAIN || ORIGLENA_FIREBASE_CONFIG.authDomain,
  projectId: metaEnv.VITE_FIREBASE_PROJECT_ID || ORIGLENA_FIREBASE_CONFIG.projectId,
  storageBucket: metaEnv.VITE_FIREBASE_STORAGE_BUCKET || ORIGLENA_FIREBASE_CONFIG.storageBucket,
  messagingSenderId:
    metaEnv.VITE_FIREBASE_MESSAGING_SENDER_ID || ORIGLENA_FIREBASE_CONFIG.messagingSenderId,
  appId: metaEnv.VITE_FIREBASE_APP_ID || ORIGLENA_FIREBASE_CONFIG.appId,
  ...(measurementId ? { measurementId } : {}),
};

export const app = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);

export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export const storage = getStorage(app);

export let analytics: Analytics | null = null;
if (typeof window !== 'undefined' && measurementId) {
  isSupported()
    .then((supported) => {
      if (supported) {
        analytics = getAnalytics(app);
      }
    })
    .catch((err) => {
      console.warn('Firebase Analytics skipped:', err);
    });
}
