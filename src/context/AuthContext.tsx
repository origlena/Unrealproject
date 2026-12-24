import React, { createContext, useContext, useEffect, useState, ReactNode } from 'react';
import {
  User as FirebaseUser,
  onAuthStateChanged,
  signInWithPopup,
  signOut as firebaseSignOut,
} from 'firebase/auth';
import { auth, googleProvider } from '../lib/firebase';
import { apiRequest } from '../lib/api';
import { userService } from '../services/userService';
import { UserProfile } from '../types';

const mapAuthError = (err: any): string => {
  const code = err?.code || '';
  const message = err?.message || '';

  switch (code) {
    case 'auth/too-many-requests':
      return 'Too many attempts. Please wait a moment before trying again.';
    case 'auth/popup-closed-by-user':
      return 'Google sign-in was closed before completing.';
    case 'auth/cancelled-popup-request':
      return 'Sign-in was cancelled.';
    case 'auth/network-request-failed':
      return 'Network connection issue. Please check your connection.';
    case 'auth/popup-blocked':
      return 'Sign-in popup was blocked by your browser. Please allow popups and try again.';
    default:
      return message || 'Authentication failed. Please try again.';
  }
};

export interface UnifiedUser {
  uid: string;
  email: string | null;
  displayName: string | null;
  photoURL: string | null;
  provider: 'firebase';
  rawFirebaseUser?: FirebaseUser | null;
}

const toUnifiedUser = (user: FirebaseUser, profile?: UserProfile | null): UnifiedUser => ({
  uid: user.uid,
  email: user.email,
  displayName: profile?.name || user.displayName || user.email?.split('@')[0] || 'Maker',
  photoURL: user.photoURL || profile?.photoURL || null,
  provider: 'firebase',
  rawFirebaseUser: user,
});

interface AuthContextType {
  currentUser: UnifiedUser | null;
  userProfile: UserProfile | null;
  isAdmin: boolean;
  isEducator: boolean;
  loading: boolean;
  loginWithGoogle: () => Promise<UserProfile | null>;
  logout: () => Promise<void>;
  refreshProfile: () => Promise<void>;
  getIdToken: (forceRefresh?: boolean) => Promise<string | null>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(null);
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [currentUser, setCurrentUser] = useState<UnifiedUser | null>(null);
  const [hasAdminClaim, setHasAdminClaim] = useState(false);
  const [loading, setLoading] = useState<boolean>(true);

  const syncFirebaseUser = async (user: FirebaseUser): Promise<UserProfile | null> => {
    let claimAdmin = false;
    try {
      const tokenResult = await user.getIdTokenResult();
      claimAdmin = tokenResult.claims?.admin === true;
    } catch {
      claimAdmin = false;
    }

    if (!claimAdmin) {
      try {
        const syncRes = await apiRequest<{ isAdmin?: boolean; claimsUpdated?: boolean }>(
          '/api/auth/sync-role',
          { method: 'POST', authRequired: true }
        );
        if (syncRes?.isAdmin === true) {
          claimAdmin = true;
          if (syncRes.claimsUpdated) {
            await user.getIdToken(true);
          }
        }
      } catch {
        // Non-fatal: server remains authority; continue with existing claim/profile.
      }
    }

    setHasAdminClaim(claimAdmin);

    try {
      let profile = await userService.getUserProfile(user.uid);
      if (!profile) {
        profile = await userService.createUserProfile({
          uid: user.uid,
          name: user.displayName || user.email?.split('@')[0] || 'Maker',
          email: user.email || '',
          photoURL: user.photoURL || '',
        });
      }
      const effectiveProfile: UserProfile =
        claimAdmin && profile.role !== 'admin' ? { ...profile, role: 'admin' } : profile;
      setUserProfile(effectiveProfile);
      setCurrentUser(toUnifiedUser(user, effectiveProfile));
      return effectiveProfile;
    } catch (err) {
      console.warn('Firestore profile synchronization notice:', err);
      const fallback: UserProfile = {
        uid: user.uid,
        name: user.displayName || user.email?.split('@')[0] || 'Maker',
        email: user.email || '',
        photoURL: user.photoURL || '',
        role: claimAdmin ? 'admin' : 'customer',
        createdAt: new Date().toISOString(),
      };
      setUserProfile(fallback);
      setCurrentUser(toUnifiedUser(user, fallback));
      return fallback;
    }
  };

  useEffect(() => {
    let isSubscribed = true;

    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      if (!isSubscribed) return;

      if (user) {
        setFirebaseUser(user);
        await syncFirebaseUser(user);
      } else {
        setFirebaseUser(null);
        setUserProfile(null);
        setCurrentUser(null);
        setHasAdminClaim(false);
      }
      if (isSubscribed) setLoading(false);
    });

    return () => {
      isSubscribed = false;
      unsubscribe();
    };
  }, []);

  const loginWithGoogle = async (): Promise<UserProfile | null> => {
    try {
      const res = await signInWithPopup(auth, googleProvider);
      setFirebaseUser(res.user);
      return await syncFirebaseUser(res.user);
    } catch (err: any) {
      throw new Error(mapAuthError(err));
    }
  };

  const logout = async () => {
    try {
      await firebaseSignOut(auth);
    } catch (e) {
      console.warn('Sign out notice:', e);
    }
    setFirebaseUser(null);
    setUserProfile(null);
    setCurrentUser(null);
    setHasAdminClaim(false);
  };

  const refreshProfile = async () => {
    if (auth.currentUser) {
      await syncFirebaseUser(auth.currentUser);
    }
  };

  const getIdToken = async (forceRefresh = false): Promise<string | null> => {
    if (!auth.currentUser) return null;
    try {
      return await auth.currentUser.getIdToken(forceRefresh);
    } catch {
      return null;
    }
  };

  // Client UI check only — server & Firestore Rules remain the authority.
  const isAdmin = hasAdminClaim || userProfile?.role === 'admin';
  const isEducator = isAdmin || userProfile?.role === 'educator';

  return (
    <AuthContext.Provider
      value={{
        currentUser,
        userProfile,
        isAdmin,
        isEducator,
        loading,
        loginWithGoogle,
        logout,
        refreshProfile,
        getIdToken,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = (): AuthContextType => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
