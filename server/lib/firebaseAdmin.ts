import { initializeApp, getApps, getApp, cert, applicationDefault, App } from 'firebase-admin/app';
import { getAuth, Auth } from 'firebase-admin/auth';
import { getFirestore, Firestore } from 'firebase-admin/firestore';

export const DEFAULT_FIREBASE_PROJECT_ID = 'origlena-5109f';

let cachedApp: App | null = null;
let cachedDb: Firestore | null = null;
let cachedAuth: Auth | null = null;
let warnedInvalidCert = false;

export function isValidServiceAccountEmail(email?: string | null): boolean {
  const value = String(email || '').trim().toLowerCase();
  return value.includes('@') && value.endsWith('gserviceaccount.com');
}

export function isValidPrivateKey(key?: string | null): boolean {
  const normalized = String(key || '').replace(/\\n/g, '\n').trim();
  return normalized.includes('-----BEGIN') && normalized.includes('PRIVATE KEY-----');
}

export function resolveFirestoreDatabaseId(rawDatabaseId?: string | null): string | undefined {
  const dbId = String(rawDatabaseId || '').trim();
  if (!dbId || dbId === '(default)') return undefined;
  return dbId;
}

export function getFirebaseProjectId(): string {
  return (
    process.env.FIREBASE_PROJECT_ID ||
    process.env.GOOGLE_CLOUD_PROJECT ||
    DEFAULT_FIREBASE_PROJECT_ID
  ).trim();
}

export function getFirestoreDatabaseId(): string | undefined {
  return resolveFirestoreDatabaseId(process.env.FIREBASE_DATABASE_ID);
}

export function getAdminApp(): App {
  if (cachedApp) return cachedApp;
  if (getApps().length > 0) {
    cachedApp = getApp();
    return cachedApp;
  }

  const projectId = getFirebaseProjectId() || DEFAULT_FIREBASE_PROJECT_ID;
  const serviceAccountJson = process.env.FIREBASE_SERVICE_ACCOUNT_JSON?.trim();
  const clientEmail = process.env.FIREBASE_CLIENT_EMAIL?.trim();
  const privateKey = process.env.FIREBASE_PRIVATE_KEY?.replace(/\\n/g, '\n').trim();

  if (serviceAccountJson) {
    try {
      const parsed = JSON.parse(serviceAccountJson);
      if (typeof parsed.private_key === 'string') {
        parsed.private_key = parsed.private_key.replace(/\\n/g, '\n');
      }
      if (isValidServiceAccountEmail(parsed.client_email) && isValidPrivateKey(parsed.private_key)) {
        cachedApp = initializeApp({
          credential: cert(parsed),
          projectId: parsed.project_id || projectId,
        });
        return cachedApp;
      }
      if (!warnedInvalidCert) {
        warnedInvalidCert = true;
        console.warn(
          '[firebaseAdmin] Ignoring invalid FIREBASE_SERVICE_ACCOUNT_JSON; falling back to Application Default Credentials.'
        );
      }
    } catch {
      if (!warnedInvalidCert) {
        warnedInvalidCert = true;
        console.warn(
          '[firebaseAdmin] Failed to parse FIREBASE_SERVICE_ACCOUNT_JSON; falling back to Application Default Credentials.'
        );
      }
    }
  }

  if (clientEmail && privateKey) {
    if (isValidServiceAccountEmail(clientEmail) && isValidPrivateKey(privateKey)) {
      cachedApp = initializeApp({
        credential: cert({
          projectId,
          clientEmail,
          privateKey,
        }),
        projectId,
      });
      return cachedApp;
    }
    if (!warnedInvalidCert) {
      warnedInvalidCert = true;
      console.warn(
        '[firebaseAdmin] Ignoring invalid FIREBASE_CLIENT_EMAIL/FIREBASE_PRIVATE_KEY (expected a service account email and PEM private key); falling back to Application Default Credentials.'
      );
    }
  }

  // Default: Application Default Credentials (Cloud Run / least-privilege IAM, no private keys)
  cachedApp = initializeApp({
    credential: applicationDefault(),
    projectId,
  });
  return cachedApp;
}

export function getAdminAuth(): Auth {
  if (!cachedAuth) {
    cachedAuth = getAuth(getAdminApp());
  }
  return cachedAuth;
}

export function getAdminDb(): Firestore {
  if (!cachedDb) {
    const app = getAdminApp();
    const databaseId = getFirestoreDatabaseId();
    cachedDb = databaseId ? getFirestore(app, databaseId) : getFirestore(app);
  }
  return cachedDb;
}
