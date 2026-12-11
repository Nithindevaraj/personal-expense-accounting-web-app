import React, { createContext, useContext, useEffect, useState } from 'react';
import type { User, Session } from '@supabase/supabase-js';
import { supabase, isSupabaseConfigured } from '../lib/supabase';

interface AuthContextType {
  user: User | null;
  session: Session | null;
  isLoading: boolean;
  isConfigured: boolean;
  signInWithGoogle: () => Promise<void>;
  signOut: () => Promise<void>;
  offlineDemoMode: boolean;
  setOfflineDemoMode: (val: boolean) => void;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

function getCachedSupabaseSession(): Session | null {
  if (!isSupabaseConfigured || typeof window === 'undefined') return null;
  try {
    const supabaseUrl = import.meta.env.VITE_SUPABASE_URL || '';
    const host = new URL(supabaseUrl).hostname;
    const projectRef = host.split('.')[0];
    if (!projectRef) return null;
    const raw = window.localStorage.getItem(`sb-${projectRef}-auth-token`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Session | { currentSession?: Session } | null;
    const candidate = parsed && 'currentSession' in parsed ? parsed.currentSession : parsed;
    if (candidate && typeof candidate === 'object' && 'user' in candidate && candidate.user) {
      return candidate as Session;
    }
  } catch {
    // Ignore malformed cached auth state and fall back to async getSession()
  }
  return null;
}

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [initialCachedSession] = useState<Session | null>(() => getCachedSupabaseSession());
  const [user, setUser] = useState<User | null>(initialCachedSession?.user ?? null);
  const [session, setSession] = useState<Session | null>(initialCachedSession);
  const [isLoading, setIsLoading] = useState<boolean>(
    isSupabaseConfigured && !initialCachedSession?.user
  );
  const [offlineDemoMode, setOfflineDemoMode] = useState<boolean>(false);

  useEffect(() => {
    if (!isSupabaseConfigured) {
      return;
    }

    // 1. Fetch initial session
    supabase.auth.getSession().then(({ data: { session: initialSession } }) => {
      setSession(initialSession);
      setUser(initialSession?.user ?? null);
      setIsLoading(false);
    }).catch((err) => {
      console.error('Error fetching Supabase session:', err);
      setIsLoading(false);
    });

    // 2. Listen to authentication state changes (login, logout, token refresh)
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, currentSession) => {
      setSession(currentSession);
      setUser(currentSession?.user ?? null);
      setIsLoading(false);
    });

    return () => {
      subscription.unsubscribe();
    };
  }, []);

  const signInWithGoogle = async () => {
    if (!isSupabaseConfigured) {
      alert(
        'Supabase is not configured yet. Please add your VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY to .env.local'
      );
      return;
    }

    const redirectUrl = window.location.origin + window.location.pathname;

    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo: redirectUrl,
        queryParams: {
          access_type: 'offline',
          prompt: 'consent',
        },
      },
    });

    if (error) {
      console.error('Google Sign-in failed:', error.message);
      alert(`Google Sign-in failed: ${error.message}`);
    }
  };

  const signOut = async () => {
    if (isSupabaseConfigured) {
      await supabase.auth.signOut();
    }
    setUser(null);
    setSession(null);
    setOfflineDemoMode(false);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        session,
        isLoading,
        isConfigured: isSupabaseConfigured,
        signInWithGoogle,
        signOut,
        offlineDemoMode,
        setOfflineDemoMode,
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
