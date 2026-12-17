import * as AuthSession from 'expo-auth-session';
import * as Linking from 'expo-linking';
import * as WebBrowser from 'expo-web-browser';
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import { Session, User } from '@supabase/supabase-js';
import { supabase } from './supabase';

WebBrowser.maybeCompleteAuthSession();

interface AuthContextValue {
  session: Session | null;
  user: User | null;
  loading: boolean;
  signInWithEmail: (email: string, password: string) => Promise<void>;
  signUpWithEmail: (email: string, password: string) => Promise<string | null>;
  signInWithGoogle: () => Promise<void>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue>({
  session: null,
  user: null,
  loading: true,
  signInWithEmail: async () => {},
  signUpWithEmail: async () => null,
  signInWithGoogle: async () => {},
  signOut: async () => {},
});

function parseAuthParamsFromUrl(url: string): {
  code?: string;
  accessToken?: string;
  refreshToken?: string;
  errorDescription?: string;
} {
  const result: {
    code?: string;
    accessToken?: string;
    refreshToken?: string;
    errorDescription?: string;
  } = {};

  const queryPart = url.split('?')[1]?.split('#')[0] ?? '';
  const hashPart = url.split('#')[1] ?? '';

  const parseSegment = (segment: string) => {
    if (!segment) return;
    const params = new URLSearchParams(segment);
    const code = params.get('code');
    const accessToken = params.get('access_token');
    const refreshToken = params.get('refresh_token');
    const errorDesc =
      params.get('error_description') ?? params.get('error');

    if (code) result.code = code;
    if (accessToken) result.accessToken = accessToken;
    if (refreshToken) result.refreshToken = refreshToken;
    if (errorDesc) result.errorDescription = errorDesc;
  };

  parseSegment(queryPart);
  parseSegment(hashPart);
  return result;
}

async function applySessionFromRedirectUrl(url: string): Promise<boolean> {
  const { code, accessToken, refreshToken, errorDescription } =
    parseAuthParamsFromUrl(url);

  if (errorDescription) {
    throw new Error(errorDescription);
  }

  if (code) {
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (error) throw error;
    return true;
  }

  if (accessToken && refreshToken) {
    const { error } = await supabase.auth.setSession({
      access_token: accessToken,
      refresh_token: refreshToken,
    });
    if (error) throw error;
    return true;
  }

  return false;
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let mounted = true;

    supabase.auth
      .getSession()
      .then(({ data }) => {
        if (mounted) {
          setSession(data.session ?? null);
          setLoading(false);
        }
      })
      .catch(() => {
        if (mounted) setLoading(false);
      });

    const { data: sub } = supabase.auth.onAuthStateChange(
      (_event, nextSession) => {
        setSession(nextSession ?? null);
        setLoading(false);
      }
    );

    const linkSub = Linking.addEventListener('url', ({ url }) => {
      if (url.includes('auth-callback') || url.includes('access_token=') || url.includes('code=')) {
        applySessionFromRedirectUrl(url).catch((err) => {
          console.warn('Deep link OAuth error:', err);
        });
      }
    });

    return () => {
      mounted = false;
      sub.subscription.unsubscribe();
      linkSub.remove();
    };
  }, []);

  const signInWithEmail = useCallback(
    async (email: string, password: string) => {
      const { error } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });
      if (error) throw error;
    },
    []
  );

  const signUpWithEmail = useCallback(
    async (email: string, password: string): Promise<string | null> => {
      const redirectTo = AuthSession.makeRedirectUri({
        scheme: 'playliststudy',
        path: 'auth-callback',
      });
      const { data, error } = await supabase.auth.signUp({
        email: email.trim(),
        password,
        options: { emailRedirectTo: redirectTo },
      });
      if (error) throw error;
      if (!data.session) {
        return 'Check your email to confirm your account, then sign in.';
      }
      return null;
    },
    []
  );

  const signInWithGoogle = useCallback(async () => {
    const redirectTo = AuthSession.makeRedirectUri({
      scheme: 'playliststudy',
      path: 'auth-callback',
    });

    const { data, error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo,
        skipBrowserRedirect: true,
        queryParams: {
          access_type: 'offline',
          prompt: 'select_account',
        },
      },
    });

    if (error) throw error;
    if (!data?.url) {
      throw new Error('Could not start Google OAuth session.');
    }

    const res = await WebBrowser.openAuthSessionAsync(data.url, redirectTo);
    if (res.type === 'success' && res.url) {
      await applySessionFromRedirectUrl(res.url);
    } else if (res.type !== 'cancel' && res.type !== 'dismiss') {
      throw new Error('Google sign-in did not complete.');
    }
  }, []);

  const signOut = useCallback(async () => {
    const { error } = await supabase.auth.signOut();
    if (error) throw error;
  }, []);

  const value = useMemo(
    () => ({
      session,
      user: session?.user ?? null,
      loading,
      signInWithEmail,
      signUpWithEmail,
      signInWithGoogle,
      signOut,
    }),
    [session, loading, signInWithEmail, signUpWithEmail, signInWithGoogle, signOut]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  return useContext(AuthContext);
}
