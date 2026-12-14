import { useCallback, useEffect, useState } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import { auth } from './lib/firebase.ts';
import { apiFetch, clearAllAuthSessions, getPortalToken } from './lib/api.ts';
import type { AuthMeResponse, BootstrapStatus } from './types/portal.ts';
import { LoginPortal } from './components/LoginPortal.tsx';
import { StudentDashboard } from './components/StudentDashboard.tsx';
import { OfficerDashboard } from './components/OfficerDashboard.tsx';
import { CaretakerDashboard } from './components/CaretakerDashboard.tsx';

export default function App() {
  const [bootstrap, setBootstrap] = useState<BootstrapStatus | null>(null);
  const [profile, setProfile] = useState<AuthMeResponse | null>(null);
  const [initializing, setInitializing] = useState(true);
  const [authError, setAuthError] = useState<string | null>(null);

  const loadBootstrap = useCallback(async () => {
    try {
      const b = await apiFetch<BootstrapStatus>('/api/bootstrap-status');
      setBootstrap(b);
    } catch (err) {
      console.error('Bootstrap fetch error:', err);
    }
  }, []);

  const loadProfile = useCallback(async (clearOnFailure = false) => {
    setAuthError(null);
    try {
      const me = await apiFetch<AuthMeResponse>('/api/auth/me');
      setProfile(me);
    } catch (err) {
      setProfile(null);
      if (clearOnFailure) {
        await clearAllAuthSessions();
      } else if (getPortalToken() || auth.currentUser) {
        setAuthError(err instanceof Error ? err.message : 'Unable to verify session.');
      }
    }
  }, []);

  useEffect(() => {
    let active = true;
    let bootCompleted = false;
    void (async () => {
      await loadBootstrap();
      try {
        await auth.authStateReady();
      } catch {
        // Ignore Firebase readiness failures
      }
      if (!active) return;
      if (auth.currentUser || getPortalToken()) {
        await loadProfile(true);
      }
      bootCompleted = true;
      if (active) setInitializing(false);
    })();

    const unsub = onAuthStateChanged(auth, async (fbUser) => {
      if (!active || !bootCompleted) return;
      if (fbUser && !getPortalToken()) {
        await loadProfile();
      } else if (!fbUser && !getPortalToken()) {
        setProfile(null);
      }
    });

    return () => {
      active = false;
      unsub();
    };
  }, [loadBootstrap, loadProfile]);

  const handleSignOut = async () => {
    await clearAllAuthSessions();
    setProfile(null);
    await loadBootstrap();
  };

  if (initializing) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50">
        <div className="text-center">
          <div className="mx-auto h-10 w-10 animate-spin rounded-full border-2 border-slate-200 border-t-[#0B1F3A]" />
          <p className="mt-3 font-display text-sm font-semibold text-slate-700">
            Loading Kisii University Hostel Portal...
          </p>
        </div>
      </div>
    );
  }

  if (!profile) {
    return (
      <>
        {authError && (
          <div className="bg-red-50 border-b border-red-200 px-4 py-2 text-center text-xs font-medium text-red-800">
            {authError}
          </div>
        )}
        <LoginPortal
          bootstrap={bootstrap}
          onAuthenticated={async () => {
            await loadProfile();
            await loadBootstrap();
          }}
        />
      </>
    );
  }

  if (profile.user.role === 'student') {
    return (
      <StudentDashboard
        profile={profile}
        onRefreshProfile={loadProfile}
        onSignOut={handleSignOut}
      />
    );
  }

  if (profile.user.role === 'caretaker') {
    return (
      <CaretakerDashboard
        profile={profile}
        onRefreshProfile={loadProfile}
        onSignOut={handleSignOut}
      />
    );
  }

  return (
    <OfficerDashboard
      profile={profile}
      onRefreshProfile={loadProfile}
      onSignOut={handleSignOut}
    />
  );
}
