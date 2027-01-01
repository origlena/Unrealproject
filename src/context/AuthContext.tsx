import React, { createContext, useContext, useEffect, useState, useCallback, useRef, ReactNode } from 'react';
import type { Session, User as SupabaseUser } from '@supabase/supabase-js';
import { isBrowserSupabaseConfigured, supabase } from '../lib/supabase';
import { apiRequest } from '../lib/api';
import { userService } from '../services/userService';
import { UserProfile, UserRole } from '../types';

export type ProfileRole = 'admin' | 'student' | 'educator';

export interface UnifiedUser {
  uid: string;
  email: string | null;
  displayName: string | null;
  photoURL: string | null;
  phone?: string;
  role: ProfileRole;
  provider: 'supabase';
}

export interface SignUpResult {
  user: SupabaseUser | null;
  session: Session | null;
  needsEmailVerification: boolean;
  message: string;
}

export interface SignInResult {
  user: SupabaseUser;
  profile: UserProfile | null;
  role: ProfileRole;
}

interface SupabaseProfileRow {
  id: string;
  email: string | null;
  full_name: string | null;
  phone: string | null;
  avatar_url: string | null;
  role: string | null;
  created_at: string | null;
  updated_at: string | null;
}

const mapAuthError = (err: any): string => {
  const msg = String(err?.message || '').trim();
  const lower = msg.toLowerCase();

  if (lower.includes('invalid login credentials')) {
    return 'Incorrect email or password. Please check your credentials and try again.';
  }
  if (lower.includes('email not confirmed')) {
    return 'Please verify your email address using the confirmation link sent to your inbox before signing in.';
  }
  if (lower.includes('user already registered') || lower.includes('already been registered')) {
    return 'An account with this email already exists. Try signing in or resetting your password.';
  }
  if (lower.includes('password should be at least')) {
    return 'Password must be at least 6 characters long.';
  }
  if (lower.includes('rate limit') || lower.includes('too many requests')) {
    return 'Too many attempts. Please wait a moment and try again.';
  }
  if (lower.includes('failed to fetch') || lower.includes('network')) {
    return 'Network connection error. Please check your internet connection and try again.';
  }
  if (lower.includes('new password should be different')) {
    return 'Your new password must be different from your current password.';
  }
  return msg || 'Authentication failed. Please try again.';
};

const normalizeProfileRole = (raw?: string | null): ProfileRole => {
  if (raw === 'admin') return 'admin';
  if (raw === 'educator') return 'educator';
  return 'student';
};

const toUserRole = (role: ProfileRole): UserRole => {
  if (role === 'admin') return 'admin';
  if (role === 'educator') return 'educator';
  return 'customer';
};

const toUnifiedUser = (
  user: SupabaseUser,
  role: ProfileRole,
  profile?: UserProfile | null
): UnifiedUser => ({
  uid: user.id,
  email: user.email || null,
  displayName:
    profile?.name ||
    (typeof user.user_metadata?.full_name === 'string' && user.user_metadata.full_name) ||
    user.email?.split('@')[0] ||
    'Maker',
  photoURL: profile?.photoURL || null,
  phone: profile?.phone || (typeof user.user_metadata?.phone === 'string' ? user.user_metadata.phone : ''),
  role,
  provider: 'supabase',
});

const requireSupabaseClient = () => {
  if (!supabase || !isBrowserSupabaseConfigured) {
    throw new Error(
      'Authentication is not configured yet. Add VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY (sb_publishable_...) to your environment settings.'
    );
  }
  return supabase;
};

const SUSPENDED_MSG =
  'Your account has been suspended. Contact craftolearn@gmail.com for help.';

interface AuthContextType {
  currentUser: UnifiedUser | null;
  userProfile: UserProfile | null;
  session: Session | null;
  role: ProfileRole;
  isAdmin: boolean;
  isEducator: boolean;
  loading: boolean;
  isRecoveryMode: boolean;
  needsProfileCompletion: boolean;
  authConfigured: boolean;
  authNotice: string | null;
  clearAuthNotice: () => void;
  signUp: (email: string, password: string, fullName: string, phone?: string) => Promise<SignUpResult>;
  signIn: (email: string, password: string) => Promise<SignInResult>;
  resetPassword: (email: string) => Promise<void>;
  updatePassword: (newPassword: string) => Promise<void>;
  signOut: () => Promise<void>;
  logout: () => Promise<void>;
  refreshProfile: () => Promise<void>;
  markProfileComplete: (updated: {
    name?: string;
    educationLevel?: string;
    institution?: string;
    stemFocus?: string[];
    city?: string;
    state?: string;
    contactEmail?: string;
  }) => void;
  getIdToken: (forceRefresh?: boolean) => Promise<string | null>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const [session, setSession] = useState<Session | null>(null);
  const [currentUser, setCurrentUser] = useState<UnifiedUser | null>(null);
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [role, setRole] = useState<ProfileRole>('student');
  const [loading, setLoading] = useState<boolean>(true);
  const [isRecoveryMode, setIsRecoveryMode] = useState<boolean>(false);
  const [needsProfileCompletion, setNeedsProfileCompletion] = useState<boolean>(false);
  const [authNotice, setAuthNotice] = useState<string | null>(null);
  const sessionVersionRef = useRef(0);

  const clearAuthNotice = useCallback(() => setAuthNotice(null), []);

  const loadSupabaseProfile = useCallback(
    async (
      user: SupabaseUser,
      activeSession?: Session | null,
      authProviderHint?: 'email_password' | 'email_otp' | 'email_link' | 'whatsapp_otp'
    ): Promise<{ profile: UserProfile; role: ProfileRole; needsCompletion: boolean } | null> => {
      const fallbackName =
        (typeof user.user_metadata?.full_name === 'string' && user.user_metadata.full_name.trim()) ||
        user.email?.split('@')[0] ||
        'Maker';
      const fallbackPhone =
        typeof user.user_metadata?.phone === 'string' ? user.user_metadata.phone.trim() : '';

      let profileRow: SupabaseProfileRow | null = null;
      let serverNeedsCompletion = false;
      let serverProfileMeta: {
        fullName?: string;
        authProvider?: string;
        educationLevel?: string;
        institution?: string;
        stemFocus?: string[];
        city?: string;
        state?: string;
        contactEmail?: string;
        phone?: string;
        phoneVerified?: boolean;
      } = {};
      let syncIsAdmin = false;
      let suspendedError: any = null;

      // Parallelize profile read & role sync to save 1 full RTT on mobile 4G
      const profilePromise = supabase
        ? Promise.resolve(
            supabase
              .from('profiles')
              .select('id, email, full_name, phone, avatar_url, role, created_at, updated_at')
              .eq('id', user.id)
              .maybeSingle()
          )
            .then(({ data }) => (data ? (data as SupabaseProfileRow) : null))
            .catch(() => null)
        : Promise.resolve(null);

      const syncPromise = activeSession?.access_token
        ? apiRequest<{
            isAdmin?: boolean;
            role?: string;
            needsProfileCompletion?: boolean;
            profileCompleted?: boolean;
            profile?: typeof serverProfileMeta;
          }>('/api/auth/sync-role', {
            method: 'POST',
            authRequired: true,
            body: authProviderHint
              ? JSON.stringify({ authProvider: authProviderHint })
              : undefined,
          }).catch((syncErr: any) => {
            if (syncErr?.status === 403) {
              suspendedError = syncErr;
            }
            return null;
          })
        : Promise.resolve(null);

      const [loadedProfileRow, syncRes] = await Promise.all([profilePromise, syncPromise]);

      if (suspendedError && supabase) {
        sessionVersionRef.current += 1;
        await supabase.auth.signOut().catch(() => {});
        setSession(null);
        setCurrentUser(null);
        setUserProfile(null);
        setRole('student');
        setNeedsProfileCompletion(false);
        setAuthNotice(suspendedError?.message || SUSPENDED_MSG);
        setLoading(false);
        return null;
      }

      profileRow = loadedProfileRow;
      if (syncRes?.isAdmin === true) {
        syncIsAdmin = true;
      }
      if (typeof syncRes?.needsProfileCompletion === 'boolean') {
        serverNeedsCompletion = syncRes.needsProfileCompletion;
      }
      if (syncRes?.profile && typeof syncRes.profile === 'object') {
        serverProfileMeta = syncRes.profile;
      }

      let derivedRole: ProfileRole = syncIsAdmin ? 'admin' : normalizeProfileRole(profileRow?.role);

      // Merge optional extended profile fields from the app's users store
      let extended: UserProfile | null = null;
      if (activeSession?.access_token) {
        try {
          extended = await userService.getUserProfile(user.id);
          if (!extended) {
            extended = await userService.createUserProfile({
              uid: user.id,
              name: profileRow?.full_name || fallbackName,
              email: user.email || '',
              photoURL: profileRow?.avatar_url || '',
            });
          }
        } catch {
          extended = null;
        }
      }

      const effectiveProfile: UserProfile = {
        uid: user.id,
        name: serverProfileMeta.fullName || profileRow?.full_name || extended?.name || fallbackName,
        email: profileRow?.email || user.email || extended?.email || '',
        phone: serverProfileMeta.phone || profileRow?.phone || extended?.phone || fallbackPhone,
        phoneVerified: serverProfileMeta.phoneVerified ?? extended?.phoneVerified,
        photoURL: profileRow?.avatar_url || extended?.photoURL || '',
        bio: extended?.bio || '',
        specialization: extended?.specialization || '',
        gradeLevel: serverProfileMeta.educationLevel || extended?.gradeLevel || '',
        educationLevel: serverProfileMeta.educationLevel || extended?.educationLevel || extended?.gradeLevel || '',
        institution: serverProfileMeta.institution || extended?.institution || '',
        stemFocus: serverProfileMeta.stemFocus || extended?.stemFocus || [],
        city: serverProfileMeta.city || extended?.city || '',
        state: serverProfileMeta.state || extended?.state || '',
        contactEmail: serverProfileMeta.contactEmail || extended?.contactEmail || '',
        authProvider: serverProfileMeta.authProvider || authProviderHint || extended?.authProvider || '',
        profileCompleted: !serverNeedsCompletion,
        avatarColor: extended?.avatarColor || '',
        shippingAddress: extended?.shippingAddress,
        role: toUserRole(derivedRole),
        createdAt: profileRow?.created_at || extended?.createdAt || user.created_at || new Date().toISOString(),
        updatedAt: profileRow?.updated_at || extended?.updatedAt,
      };

      return { profile: effectiveProfile, role: derivedRole, needsCompletion: serverNeedsCompletion };
    },
    []
  );

  const applySession = useCallback(
    async (
      nextSession: Session | null,
      isActive?: () => boolean,
      authProviderHint?: 'email_password' | 'email_otp' | 'email_link' | 'whatsapp_otp'
    ) => {
      const version = ++sessionVersionRef.current;
      setSession(nextSession);
      if (!nextSession?.user) {
        if ((!isActive || isActive()) && version === sessionVersionRef.current) {
          setCurrentUser(null);
          setUserProfile(null);
          setRole('student');
          setNeedsProfileCompletion(false);
        }
        return;
      }

      const loaded = await loadSupabaseProfile(nextSession.user, nextSession, authProviderHint);
      if (!loaded) {
        return;
      }
      const { profile, role: derivedRole, needsCompletion } = loaded;
      if ((!isActive || isActive()) && version === sessionVersionRef.current) {
        setRole(derivedRole);
        setUserProfile(profile);
        setNeedsProfileCompletion(needsCompletion);
        setCurrentUser(toUnifiedUser(nextSession.user, derivedRole, profile));
      }
    },
    [loadSupabaseProfile]
  );

  useEffect(() => {
    let active = true;
    const checkActive = () => active;

    if (!supabase || !isBrowserSupabaseConfigured) {
      setLoading(false);
      return () => {
        active = false;
      };
    }

    // Check hash & query for password recovery link arrival (implicit hash or PKCE code)
    const hash = window.location.hash || '';
    const search = window.location.search || '';
    const onResetPath = window.location.pathname.replace(/\/+$/, '') === '/reset-password';
    if (
      hash.includes('type=recovery') ||
      search.includes('type=recovery') ||
      (onResetPath && search.includes('code='))
    ) {
      setIsRecoveryMode(true);
    }

    const init = async () => {
      try {
        const { data } = await supabase.auth.getSession();
        if (!active) return;
        await applySession(data.session ?? null, checkActive);
      } catch (err) {
        console.warn('Supabase session restore notice:', err);
      } finally {
        if (active) setLoading(false);
      }
    };

    init();

    const { data: subscription } = supabase.auth.onAuthStateChange((event, nextSession) => {
      if (!active) return;
      if (event === 'PASSWORD_RECOVERY') {
        setIsRecoveryMode(true);
      }
      if (event === 'SIGNED_OUT') {
        setIsRecoveryMode(false);
        setSession(null);
        setCurrentUser(null);
        setUserProfile(null);
        setRole('student');
        setNeedsProfileCompletion(false);
        return;
      }

      // Defer async profile reads outside the synchronous auth callback
      window.setTimeout(() => {
        if (!active) return;
        void applySession(nextSession, checkActive);
      }, 0);
    });

    return () => {
      active = false;
      subscription.subscription.unsubscribe();
    };
  }, [applySession]);

  const signUp = async (
    email: string,
    password: string,
    fullName: string,
    phone?: string
  ): Promise<SignUpResult> => {
    const client = requireSupabaseClient();
    const cleanEmail = email.trim().toLowerCase();
    const cleanName = fullName.trim();
    const cleanPhone = (phone || '').trim();

    const { data, error } = await client.auth.signUp({
      email: cleanEmail,
      password,
      options: {
        data: {
          full_name: cleanName,
          phone: cleanPhone,
        },
        emailRedirectTo: `${window.location.origin}/login`,
      },
    });

    if (error) {
      throw new Error(mapAuthError(error));
    }

    const hasSession = Boolean(data.session && data.user);

    if (hasSession && data.session && data.user) {
      // Ensure profile row exists in case DB trigger hasn't fired yet
      try {
        await client.from('profiles').upsert(
          {
            id: data.user.id,
            email: cleanEmail,
            full_name: cleanName,
            phone: cleanPhone,
            role: 'student',
          },
          { onConflict: 'id', ignoreDuplicates: true }
        );
      } catch {
        // Non-fatal: trigger or later sync handles profile creation
      }
      await applySession(data.session);
      return {
        user: data.user,
        session: data.session,
        needsEmailVerification: false,
        message: 'Account created! Redirecting to your account...',
      };
    }

    return {
      user: data.user ?? null,
      session: null,
      needsEmailVerification: true,
      message: `We've sent a confirmation link to ${cleanEmail}. Please verify your email before signing in.`,
    };
  };

  const signIn = async (email: string, password: string): Promise<SignInResult> => {
    const client = requireSupabaseClient();
    const cleanEmail = email.trim().toLowerCase();

    const { data, error } = await client.auth.signInWithPassword({
      email: cleanEmail,
      password,
    });

    if (error || !data.user || !data.session) {
      throw new Error(mapAuthError(error));
    }

    setAuthNotice(null);
    const version = ++sessionVersionRef.current;
    setSession(data.session);
    const loaded = await loadSupabaseProfile(data.user, data.session, 'email_password');
    if (!loaded) {
      throw new Error(SUSPENDED_MSG);
    }
    const { profile, role: derivedRole, needsCompletion } = loaded;
    if (version === sessionVersionRef.current) {
      setRole(derivedRole);
      setUserProfile(profile);
      setNeedsProfileCompletion(needsCompletion);
      setCurrentUser(toUnifiedUser(data.user, derivedRole, profile));
      setIsRecoveryMode(false);
    }

    return {
      user: data.user,
      profile,
      role: derivedRole,
    };
  };

  const resetPassword = async (email: string): Promise<void> => {
    const client = requireSupabaseClient();
    const cleanEmail = email.trim().toLowerCase();
    const { error } = await client.auth.resetPasswordForEmail(cleanEmail, {
      redirectTo: `${window.location.origin}/reset-password`,
    });
    if (error) {
      throw new Error(mapAuthError(error));
    }
  };

  const updatePassword = async (newPassword: string): Promise<void> => {
    const client = requireSupabaseClient();
    const { error } = await client.auth.updateUser({
      password: newPassword,
    });
    if (error) {
      throw new Error(mapAuthError(error));
    }
    setIsRecoveryMode(false);
  };

  const signOut = async (): Promise<void> => {
    sessionVersionRef.current += 1;
    try {
      if (supabase) {
        await supabase.auth.signOut();
      }
    } catch (e) {
      console.warn('Sign out notice:', e);
    }
    setSession(null);
    setCurrentUser(null);
    setUserProfile(null);
    setRole('student');
    setNeedsProfileCompletion(false);
    setIsRecoveryMode(false);
    setAuthNotice(null);
  };

  const refreshProfile = async (): Promise<void> => {
    if (!supabase) return;
    const { data } = await supabase.auth.getSession();
    if (data.session) {
      await applySession(data.session);
    }
  };

  const markProfileComplete = useCallback(
    (updated: {
      name?: string;
      educationLevel?: string;
      institution?: string;
      stemFocus?: string[];
      city?: string;
      state?: string;
      contactEmail?: string;
    }) => {
      setNeedsProfileCompletion(false);
      setUserProfile((prev) =>
        prev
          ? {
              ...prev,
              name: updated.name || prev.name,
              educationLevel: updated.educationLevel ?? prev.educationLevel,
              gradeLevel: updated.educationLevel ?? prev.gradeLevel,
              institution: updated.institution ?? prev.institution,
              stemFocus: updated.stemFocus ?? prev.stemFocus,
              city: updated.city ?? prev.city,
              state: updated.state ?? prev.state,
              contactEmail: updated.contactEmail ?? prev.contactEmail,
              profileCompleted: true,
            }
          : prev
      );
      setCurrentUser((prev) =>
        prev
          ? {
              ...prev,
              displayName: updated.name || prev.displayName,
            }
          : prev
      );
    },
    []
  );

  const getIdToken = async (_forceRefresh = false): Promise<string | null> => {
    if (!supabase) return null;
    try {
      const { data } = await supabase.auth.getSession();
      return data.session?.access_token || null;
    } catch {
      return null;
    }
  };

  const isAdmin = Boolean(currentUser) && role === 'admin';
  const isEducator = isAdmin || (Boolean(currentUser) && role === 'educator');

  return (
    <AuthContext.Provider
      value={{
        currentUser,
        userProfile,
        session,
        role,
        isAdmin,
        isEducator,
        loading,
        isRecoveryMode,
        needsProfileCompletion,
        authConfigured: isBrowserSupabaseConfigured,
        authNotice,
        clearAuthNotice,
        signUp,
        signIn,
        resetPassword,
        updatePassword,
        signOut,
        logout: signOut,
        refreshProfile,
        markProfileComplete,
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
