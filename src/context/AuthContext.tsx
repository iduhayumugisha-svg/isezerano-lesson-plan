import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';
import type { User as FirebaseUser } from 'firebase/auth';
import { UserProfile, UserStatus } from '../types/platform';
import {
  initFirestoreAsync,
  getFirebaseAuth as getStorageFirebaseAuth,
  getFirebaseAuthAsync,
  getFirebaseConfig
} from '../config/firebase';

const LOCAL_USER_KEY = 'isezerano_user_session';

export const SUPER_ADMIN_EMAIL = (
  (import.meta as any).env?.VITE_ADMIN_EMAIL || 'twizerefelix90@gmail.com'
)
  .toLowerCase()
  .trim();

export const isAuthorizedAdminEmail = (email?: string | null): boolean => {
  if (!email) return false;
  return email.trim().toLowerCase() === SUPER_ADMIN_EMAIL;
};

export const getFirebaseAuth = () => {
  return getStorageFirebaseAuth();
};

const verifyAdminSessionUser = async (fbUser: FirebaseUser): Promise<boolean> => {
  if (!fbUser || fbUser.isAnonymous) return false;
  let hasAdminClaim = false;
  try {
    const tokenResult = await fbUser.getIdTokenResult();
    hasAdminClaim = Boolean(tokenResult.claims && tokenResult.claims.admin === true);
  } catch {
    // ignore token claim inspection errors
  }
  return hasAdminClaim || isAuthorizedAdminEmail(fbUser.email);
};

/**
 * Fetch the verified Administrator profile for an active Firebase Auth session.
 * Non-admin accounts are not granted profiles or portal access.
 */
export const getUserProfile = async (uid: string): Promise<UserProfile | null> => {
  const auth = await getFirebaseAuthAsync();
  if (!auth?.currentUser || auth.currentUser.uid !== uid) {
    return null;
  }

  const isAdminUser = await verifyAdminSessionUser(auth.currentUser);
  if (!isAdminUser) {
    return null;
  }

  const userEmail = auth.currentUser.email || '';
  const db = await initFirestoreAsync();

  if (db) {
    try {
      const { doc, getDoc } = await import('firebase/firestore');
      const userDoc = await getDoc(doc(db, 'users', uid));
      if (userDoc.exists()) {
        const data = userDoc.data();
        return {
          uid,
          email: userEmail,
          displayName: data.displayName || auth.currentUser.displayName || 'Administrator',
          role: 'admin',
          status: 'active' as UserStatus,
          createdAt: data.createdAt || new Date().toISOString(),
          updatedAt: data.updatedAt || new Date().toISOString()
        };
      }
    } catch (err) {
      console.warn('Could not read admin profile from Firestore:', err);
    }
  }

  return {
    uid,
    email: userEmail,
    displayName: auth.currentUser.displayName || 'Administrator',
    role: 'admin',
    status: 'active',
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  };
};

/**
 * Admin-only email & password sign in
 */
export const signIn = async (
  email: string,
  password: string
): Promise<{ success: boolean; user?: UserProfile; isAdmin?: boolean; error?: string }> => {
  const auth = await getFirebaseAuthAsync();
  if (!auth) {
    return { success: false, error: 'Firebase Authentication is not configured.' };
  }

  try {
    const { signInWithEmailAndPassword, signOut: fbSignOut } = await import('firebase/auth');
    const credential = await signInWithEmailAndPassword(auth, email.trim(), password);
    const fbUser = credential.user;
    const isAdminUser = await verifyAdminSessionUser(fbUser);

    if (!isAdminUser) {
      await fbSignOut(auth);
      localStorage.removeItem(LOCAL_USER_KEY);
      return {
        success: false,
        error: 'Access Denied: Administrator authorization is required.'
      };
    }

    const profile = (await getUserProfile(fbUser.uid)) || {
      uid: fbUser.uid,
      email: fbUser.email || email.trim(),
      displayName: fbUser.displayName || 'Administrator',
      role: 'admin',
      status: 'active',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };

    const db = await initFirestoreAsync();
    if (db) {
      try {
        const { doc, setDoc } = await import('firebase/firestore');
        await setDoc(doc(db, 'users', fbUser.uid), profile, { merge: true });
      } catch {
        // non-blocking
      }
    }

    localStorage.setItem(LOCAL_USER_KEY, JSON.stringify(profile));
    return { success: true, user: profile, isAdmin: true };
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Invalid email or password';
    return { success: false, error: message };
  }
};

/**
 * Admin-only Google Sign-In
 */
export const signInWithGoogle = async (): Promise<{
  success: boolean;
  user?: UserProfile;
  isAdmin?: boolean;
  error?: string;
  code?: string;
}> => {
  const auth = await getFirebaseAuthAsync();

  if (!auth) {
    const config = getFirebaseConfig();
    if (!config.apiKey) {
      return {
        success: false,
        error:
          'Firebase Web API Key is missing for project "isezerano-news". Please configure your Firebase Web App credentials.',
        code: 'MISSING_API_KEY'
      };
    }
    return {
      success: false,
      error: 'Firebase Authentication is not configured or failed to initialize.',
      code: 'AUTH_UNAVAILABLE'
    };
  }

  try {
    const { GoogleAuthProvider, signInWithPopup, signOut: fbSignOut } = await import('firebase/auth');
    const provider = new GoogleAuthProvider();
    provider.setCustomParameters({ prompt: 'select_account' });
    const credential = await signInWithPopup(auth, provider);
    const fbUser = credential.user;

    let hasAdminClaim = false;
    try {
      const idTokenResult = await fbUser.getIdTokenResult(true);
      hasAdminClaim = Boolean(idTokenResult.claims && idTokenResult.claims.admin === true);
    } catch (claimErr) {
      console.warn('Could not read ID token claims:', claimErr);
    }

    const userEmail = (fbUser.email || '').toLowerCase().trim();
    const isAdminUser = hasAdminClaim || isAuthorizedAdminEmail(userEmail);

    if (!isAdminUser) {
      await fbSignOut(auth);
      localStorage.removeItem(LOCAL_USER_KEY);
      return {
        success: false,
        isAdmin: false,
        error:
          'Access Denied: This Google account is not authorized to access the Administrator Portal.'
      };
    }

    const finalProfile: UserProfile = {
      uid: fbUser.uid,
      email: userEmail,
      displayName: fbUser.displayName || 'Administrator',
      role: 'admin',
      status: 'active',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };

    const db = await initFirestoreAsync();
    if (db) {
      try {
        const { doc, setDoc } = await import('firebase/firestore');
        await setDoc(doc(db, 'users', fbUser.uid), finalProfile, { merge: true });
      } catch (e) {
        console.warn('Failed to sync admin document in Firestore:', e);
      }
    }

    localStorage.setItem(LOCAL_USER_KEY, JSON.stringify(finalProfile));
    return { success: true, user: finalProfile, isAdmin: true };
  } catch (err: unknown) {
    const fbError = err as { code?: string; message?: string };
    const errCode = fbError.code || '';

    if (errCode === 'auth/popup-closed-by-user') {
      return {
        success: false,
        error: 'Google sign-in was cancelled (the account selection window was closed).',
        code: errCode
      };
    }
    if (errCode === 'auth/popup-blocked') {
      return {
        success: false,
        error:
          'Google sign-in popup was blocked by your browser. Please allow popups for this site and try again.',
        code: errCode
      };
    }
    if (errCode === 'auth/unauthorized-domain') {
      const currentHost = typeof window !== 'undefined' ? window.location.hostname : 'this domain';
      return {
        success: false,
        error: `Domain authorization required: "${currentHost}" is not yet added to Authorized Domains for project "isezerano-news". Please add "${currentHost}" in Firebase Console > Authentication > Settings > Authorized domains.`,
        code: errCode
      };
    }
    if (errCode === 'auth/operation-not-allowed') {
      return {
        success: false,
        error:
          'Google Sign-In is not enabled as an Authentication provider. Please go to Firebase Console > Authentication > Sign-in method and enable Google.',
        code: errCode
      };
    }
    if (errCode === 'auth/invalid-api-key') {
      return {
        success: false,
        error:
          'The Firebase Web API Key is invalid. Please check the Web API Key in Firebase Console for project "isezerano-news".',
        code: errCode
      };
    }

    const message = err instanceof Error ? err.message : 'Google sign-in was cancelled or failed';
    return { success: false, error: message, code: errCode };
  }
};

/**
 * Sign out completely
 */
export const signOut = async (): Promise<void> => {
  const auth = await getFirebaseAuthAsync();
  if (auth) {
    try {
      const { signOut: fbSignOut } = await import('firebase/auth');
      await fbSignOut(auth);
    } catch (err) {
      console.warn('Firebase sign out warning:', err);
    }
  }
  if (typeof localStorage !== 'undefined') {
    localStorage.removeItem(LOCAL_USER_KEY);
  }
};

const shouldEagerlyLoadAuthSdk = (): boolean => {
  if (typeof window !== 'undefined') {
    const pathname = window.location.pathname.toLowerCase();
    const hash = window.location.hash.toLowerCase();
    const search = new URLSearchParams(window.location.search);
    if (
      pathname === '/admin' ||
      pathname.startsWith('/admin/') ||
      pathname === '/manage' ||
      pathname.startsWith('/manage/') ||
      hash === '#admin' ||
      hash === '#manage' ||
      search.get('page') === 'admin'
    ) {
      return true;
    }
  }
  if (typeof localStorage !== 'undefined') {
    try {
      if (localStorage.getItem(LOCAL_USER_KEY)) return true;
    } catch {
      // ignore
    }
  }
  return false;
};

/**
 * Subscribe to Admin Auth state changes cleanly without blocking public visitor boot
 */
export const subscribeToAuth = (
  callback: (user: UserProfile | null) => void,
  forceInit = false
): (() => void) => {
  if (!forceInit && !shouldEagerlyLoadAuthSdk()) {
    callback(null);
    return () => {};
  }

  let active = true;
  let innerUnsub: (() => void) | null = null;

  Promise.all([getFirebaseAuthAsync(), import('firebase/auth')])
    .then(([auth, { onAuthStateChanged }]) => {
      if (!active) return;
      if (!auth) {
        if (typeof localStorage !== 'undefined') {
          localStorage.removeItem(LOCAL_USER_KEY);
        }
        callback(null);
        return;
      }

      innerUnsub = onAuthStateChanged(auth, async (fbUser: FirebaseUser | null) => {
        if (!active) return;
        if (fbUser && !fbUser.isAnonymous) {
          const profile = await getUserProfile(fbUser.uid);
          if (!active) return;
          if (profile && profile.status === 'active') {
            if (typeof localStorage !== 'undefined') {
              localStorage.setItem(LOCAL_USER_KEY, JSON.stringify(profile));
            }
            callback(profile);
            return;
          }
        }
        if (typeof localStorage !== 'undefined') {
          localStorage.removeItem(LOCAL_USER_KEY);
        }
        callback(null);
      });
    })
    .catch(() => {
      if (active) callback(null);
    });

  return () => {
    active = false;
    innerUnsub?.();
  };
};

/**
 * Send password reset email
 */
export const sendPasswordReset = async (email: string): Promise<{ success: boolean; error?: string }> => {
  const auth = await getFirebaseAuthAsync();
  if (auth) {
    try {
      const { sendPasswordResetEmail } = await import('firebase/auth');
      await sendPasswordResetEmail(auth, email.trim());
      return { success: true };
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Failed to send password reset email';
      return { success: false, error: message };
    }
  }
  return { success: false, error: 'Firebase Auth is not connected yet.' };
};

export interface AuthContextType {
  user: UserProfile | null;
  isAdmin: boolean;
  isLoading: boolean;
  signIn: (email: string, pass: string) => Promise<{ success: boolean; user?: UserProfile; isAdmin?: boolean; error?: string }>;
  signInWithGoogle: () => Promise<{ success: boolean; user?: UserProfile; isAdmin?: boolean; error?: string; code?: string }>;
  signOutUser: () => Promise<void>;
  sendResetEmail: (email: string) => Promise<{ success: boolean; error?: string }>;
  refreshProfile: () => Promise<void>;
  ensureAuthSession: () => void;
}

export const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(() => shouldEagerlyLoadAuthSdk());
  const authUnsubRef = useRef<(() => void) | null>(null);
  const authInitializedRef = useRef<boolean>(false);

  const startAuthSubscription = useCallback((forceInit: boolean) => {
    if (authInitializedRef.current) return;
    if (!forceInit && !shouldEagerlyLoadAuthSdk()) {
      setIsLoading(false);
      return;
    }
    authInitializedRef.current = true;
    setIsLoading(true);
    authUnsubRef.current = subscribeToAuth((profile) => {
      setUser(profile);
      setIsLoading(false);
    }, true);
  }, []);

  useEffect(() => {
    startAuthSubscription(false);

    return () => {
      authUnsubRef.current?.();
      authUnsubRef.current = null;
      authInitializedRef.current = false;
    };
  }, [startAuthSubscription]);

  const ensureAuthSession = useCallback(() => {
    startAuthSubscription(true);
  }, [startAuthSubscription]);

  const signInAction = async (email: string, pass: string) => {
    setIsLoading(true);
    const result = await signIn(email, pass);
    if (result.success && result.user) {
      setUser(result.user);
      ensureAuthSession();
    }
    setIsLoading(false);
    return result;
  };

  const signInWithGoogleAction = async () => {
    setIsLoading(true);
    const result = await signInWithGoogle();
    if (result.success && result.user) {
      setUser(result.user);
      ensureAuthSession();
    }
    setIsLoading(false);
    return result;
  };

  const signOutUser = async () => {
    setIsLoading(true);
    await signOut();
    setUser(null);
    setIsLoading(false);
  };

  const sendResetEmail = async (email: string) => {
    return await sendPasswordReset(email);
  };

  const refreshProfile = async () => {
    ensureAuthSession();
    if (user?.uid) {
      const refreshed = await getUserProfile(user.uid);
      if (refreshed) {
        setUser(refreshed);
      }
    }
  };

  const auth = getFirebaseAuth();
  const hasActiveFirebaseAuth = Boolean(auth?.currentUser && user && auth.currentUser.uid === user.uid);

  const isAdmin = Boolean(
    hasActiveFirebaseAuth &&
      user &&
      user.role === 'admin' &&
      isAuthorizedAdminEmail(user.email) &&
      user.status === 'active'
  );

  return (
    <AuthContext.Provider
      value={{
        user,
        isAdmin,
        isLoading,
        signIn: signInAction,
        signInWithGoogle: signInWithGoogleAction,
        signOutUser,
        sendResetEmail,
        refreshProfile,
        ensureAuthSession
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
