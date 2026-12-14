import React, { useEffect, useState } from 'react';
import { Building2, KeyRound, ShieldCheck, UserCheck, ChevronDown, ChevronUp } from 'lucide-react';
import { signInWithGoogle } from '../lib/firebase.ts';
import { apiFetch, setPortalToken } from '../lib/api.ts';
import type { BootstrapStatus } from '../types/portal.ts';

interface LoginPortalProps {
  bootstrap: BootstrapStatus | null;
  onAuthenticated: () => Promise<void>;
}

type AuthMode = 'signin' | 'activate' | 'claim_officer';

export const LoginPortal: React.FC<LoginPortalProps> = ({ bootstrap, onAuthenticated }) => {
  const [mode, setMode] = useState<AuthMode>(
    bootstrap && !bootstrap.officerClaimed ? 'claim_officer' : 'signin',
  );
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [officerEmail, setOfficerEmail] = useState(
    bootstrap?.adminEmail || 'felyxhidi@gmail.com',
  );
  const [bootstrapPasscode, setBootstrapPasscode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [showDirectory, setShowDirectory] = useState(false);
  const [heroImgError, setHeroImgError] = useState(false);
  const [logoImgError, setLogoImgError] = useState(false);

  useEffect(() => {
    if (bootstrap?.officerClaimed && mode === 'claim_officer') {
      setMode('signin');
    }
  }, [bootstrap?.officerClaimed, mode]);

  const handlePortalSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfo(null);
    setLoading(true);
    try {
      if (mode === 'claim_officer') {
        const res = await apiFetch<{ token: string }>('/api/auth/claim-officer', {
          method: 'POST',
          body: JSON.stringify({
            email: officerEmail,
            password,
            bootstrapPasscode: bootstrapPasscode || undefined,
          }),
        });
        setPortalToken(res.token);
        await onAuthenticated();
        return;
      }

      if (mode === 'activate') {
        const res = await apiFetch<{ token: string }>('/api/auth/activate-account', {
          method: 'POST',
          body: JSON.stringify({ identifierOrEmail: identifier, password }),
        });
        setPortalToken(res.token);
        await onAuthenticated();
        return;
      }

      const res = await apiFetch<{ token: string }>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ identifierOrEmail: identifier, password }),
      });
      setPortalToken(res.token);
      await onAuthenticated();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleLogin = async () => {
    setError(null);
    setInfo(null);
    setLoading(true);
    try {
      setPortalToken(null);
      await signInWithGoogle();
      await onAuthenticated();
    } catch (err) {
      const rawMsg = err instanceof Error ? err.message : 'Google University SSO could not complete.';
      if (
        rawMsg.includes('unauthorized-domain') ||
        rawMsg.includes('popup-blocked') ||
        rawMsg.includes('operation-not-supported') ||
        rawMsg.includes('cancelled-popup-request')
      ) {
        setError(
          'Google SSO popup is unavailable on this preview domain. You can sign in directly using the form above with any email address and password.',
        );
      } else {
        setError(rawMsg);
      }
    } finally {
      setLoading(false);
    }
  };

  const handleQuickAdminLogin = async () => {
    setError(null);
    setInfo(null);
    setLoading(true);
    try {
      const res = await apiFetch<{ token: string }>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({
          identifierOrEmail: bootstrap?.adminEmail || 'felyxhidi@gmail.com',
          password: 'Admin@123',
        }),
      });
      setPortalToken(res.token);
      await onAuthenticated();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Admin sign-in failed.');
    } finally {
      setLoading(false);
    }
  };

  const pickDirectoryEntry = (email: string, role: string, activated: boolean) => {
    setError(null);
    if (role === 'accommodation_officer') {
      setMode('signin');
      setIdentifier(email);
      setPassword('Admin@123');
      setInfo(`Selected Administrator (${email}). Click "Sign In as Admin" or "Sign In to Portal".`);
    } else if (!activated) {
      setMode('signin');
      setIdentifier(email);
      setPassword('');
      setInfo(`Selected ${email}. Enter any password to activate and sign in.`);
    } else {
      setMode('signin');
      setIdentifier(email);
      setPassword('');
      setInfo(`Selected ${email}. Enter your password to sign in.`);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 lg:grid lg:grid-cols-12">
      {/* Left Campus Showcase Aside */}
      <aside className="relative flex flex-col justify-between bg-[#0B1F3A] text-white lg:col-span-7 p-6 sm:p-10 lg:p-12 overflow-hidden">
        {!heroImgError && (
          <img
            src="/assets/aistudio/image_566b262a.png"
            alt="Kisii University Hostel Residence Building"
            referrerPolicy="no-referrer"
            onError={() => setHeroImgError(true)}
            className="absolute inset-0 h-full w-full object-cover opacity-55"
          />
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-[#071529]/90 via-[#0B1F3A]/65 to-[#0B1F3A]/45" />

        <div className="relative z-10 flex items-center gap-3.5">
          {!logoImgError ? (
            <img
              src="/src/assets/images/kisii_logo_3d_1797080234089.jpg"
              alt="Kisii University 3D Crest"
              referrerPolicy="no-referrer"
              onError={() => setLogoImgError(true)}
              className="h-14 w-14 shrink-0 rounded-xl object-cover border border-white/25 shadow-lg"
            />
          ) : (
            <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl bg-blue-700 font-display text-base font-bold">
              KU
            </div>
          )}
          <div>
            <div className="font-display text-base font-bold tracking-tight heading-3d-light">
              Kisii University
            </div>
            <div className="text-xs text-slate-300">
              Directorate of Student Accommodation Services
            </div>
          </div>
        </div>

        <div className="relative z-10 my-10 max-w-xl">
          <p className="text-xs font-medium tracking-wide text-blue-300">
            Student · Caretaker · Accommodation Officer Portal
          </p>
          <h1 className="mt-2 font-display text-3xl sm:text-4xl font-extrabold leading-tight text-white heading-3d-light">
            Campus Hostel Booking &amp; Fair Allocation System
          </h1>
          <p className="mt-4 text-sm sm:text-base leading-relaxed text-slate-200">
            Submit semester accommodation applications, review transparent weighted allocation
            scoring, confirm bed reservations within 72 hours, manage room transfers and early
            vacancies, and record hall inspections.
          </p>

          {bootstrap?.activeSemester && (
            <div className="mt-6 rounded-xl border border-white/20 bg-white/10 backdrop-blur-md p-4 shadow-[inset_0_1px_0_rgba(255,255,255,0.28),0_14px_28px_-10px_rgba(0,0,0,0.55)]">
              <div className="text-xs text-blue-200">Active Semester Window</div>
              <div className="mt-1 font-display text-base font-semibold text-white heading-3d-light">
                {bootstrap.activeSemester.name}
              </div>
              <div className="mt-1 font-mono-tabular text-xs text-slate-200">
                Closes:{' '}
                {new Date(bootstrap.activeSemester.applicationCloseAt).toLocaleDateString()} ·
                Confirmation window: {bootstrap.activeSemester.confirmationWindowHours}h
              </div>
            </div>
          )}
        </div>

        <div className="relative z-10 grid grid-cols-3 gap-4 border-t border-white/15 pt-6 text-xs text-slate-200">
          <div>
            <div className="font-semibold text-white">40 / 30 / 20 / 10</div>
            <div className="mt-0.5 text-slate-300">Weighted allocation scoring</div>
          </div>
          <div>
            <div className="font-semibold text-white">72-Hour Hold</div>
            <div className="mt-0.5 text-slate-300">Automated waitlist cascade</div>
          </div>
          <div>
            <div className="font-semibold text-white">Full Audit Trail</div>
            <div className="mt-0.5 text-slate-300">5-year academic retention</div>
          </div>
        </div>
      </aside>

      {/* Right Authentication Panel */}
      <div className="flex flex-col justify-center px-6 py-10 sm:px-10 lg:col-span-5 lg:px-12">
        <div className="mx-auto w-full max-w-md surface-3d rounded-2xl border border-slate-200 bg-white p-6 sm:p-8">
          <h2 className="font-display text-2xl font-extrabold text-slate-900 heading-3d-hero">
            Kisii University Hostel Booking
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            Sign in with any email or university ID — new accounts are provisioned automatically.
          </p>

          {/* Quick Admin Access Card */}
          <div className="mt-5 rounded-xl border border-blue-200 bg-gradient-to-r from-blue-50/90 to-indigo-50/70 p-3.5 shadow-xs">
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 text-xs font-bold text-slate-900">
                  <ShieldCheck className="h-4 w-4 text-blue-700 shrink-0" />
                  <span>System Admin (Accommodation Officer)</span>
                </div>
                <div className="mt-0.5 truncate text-[11px] text-slate-600">
                  {bootstrap?.adminEmail || 'felyxhidi@gmail.com'} · Pass:{' '}
                  <span className="font-mono font-semibold text-slate-800">Admin@123</span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => void handleQuickAdminLogin()}
                disabled={loading}
                className="btn-3d shrink-0 rounded-lg bg-blue-700 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-blue-800 disabled:opacity-50"
              >
                {loading ? 'Signing in...' : 'Sign In as Admin'}
              </button>
            </div>
          </div>

          {/* Segmented Mode Tabs */}
          <div className="mt-5 flex items-center gap-1 rounded-lg bg-slate-200/70 p-1">
            <button
              type="button"
              onClick={() => {
                setMode('signin');
                setError(null);
              }}
              className={`flex-1 rounded-md px-3 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
                mode === 'signin'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('activate');
                setError(null);
              }}
              className={`flex-1 rounded-md px-3 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
                mode === 'activate'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Activate Account
            </button>
            {bootstrap && !bootstrap.officerClaimed && (
              <button
                type="button"
                onClick={() => {
                  setMode('claim_officer');
                  setError(null);
                }}
                className={`flex-1 rounded-md px-3 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
                  mode === 'claim_officer'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Officer Setup
              </button>
            )}
          </div>

          {error && (
            <div
              role="alert"
              className="mt-4 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-800"
            >
              {error}
            </div>
          )}

          {info && (
            <div className="mt-4 rounded-lg border border-blue-200 bg-blue-50 px-3.5 py-2.5 text-xs font-medium text-blue-800">
              {info}
            </div>
          )}

          <form onSubmit={handlePortalSubmit} className="mt-5 space-y-4">
            {mode === 'claim_officer' ? (
              <>
                <div className="rounded-lg border border-slate-200 bg-white p-3 text-xs text-slate-600">
                  System Admin setup for{' '}
                  <span className="font-semibold text-slate-900">
                    {bootstrap?.adminEmail || 'felyxhidi@gmail.com'}
                  </span>{' '}
                  (System Account:{' '}
                  <span className="font-mono-tabular font-semibold text-slate-900">
                    {bootstrap?.adminAccountId || '0705305808'}
                  </span>
                  ). Set a password below or sign in directly via Google SSO.
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    System Admin Email or Account ID
                  </label>
                  <input
                    type="text"
                    required
                    value={officerEmail}
                    onChange={(e) => setOfficerEmail(e.target.value)}
                    placeholder="felyxhidi@gmail.com or 0705305808"
                    className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 focus:border-blue-700 focus:outline-hidden"
                  />
                </div>
                {bootstrap?.envBootstrapConfigured && (
                  <div>
                    <label className="block text-xs font-semibold text-slate-700">
                      Bootstrap Passcode
                    </label>
                    <input
                      type="password"
                      required
                      value={bootstrapPasscode}
                      onChange={(e) => setBootstrapPasscode(e.target.value)}
                      className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 focus:border-blue-700 focus:outline-hidden"
                    />
                  </div>
                )}
              </>
            ) : (
              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  University Email or Registration / Staff Number
                </label>
                <input
                  type="text"
                  required
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  placeholder="e.g. amina.omondi@kisiiuniversity.ac.ke or KSU/CIT/0042/2023"
                  className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 focus:border-blue-700 focus:outline-hidden"
                />
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-slate-700">
                {mode === 'signin' ? 'Password' : 'Create Password (min. 8 characters)'}
              </label>
              <input
                type="password"
                required
                minLength={mode === 'signin' ? 1 : 8}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter password"
                className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 focus:border-blue-700 focus:outline-hidden"
              />
            </div>

            <button
              type="submit"
              disabled={loading}
              className="btn-3d flex w-full items-center justify-center gap-2 rounded-lg bg-gradient-to-b from-[#13325C] to-[#0B1F3A] px-4 py-2.5 text-sm font-semibold text-white hover:from-[#183E73] hover:to-[#10294D] disabled:opacity-60"
            >
              {mode === 'claim_officer' ? (
                <>
                  <ShieldCheck className="h-4 w-4" />
                  <span>{loading ? 'Provisioning...' : 'Claim Officer Console'}</span>
                </>
              ) : mode === 'activate' ? (
                <>
                  <UserCheck className="h-4 w-4" />
                  <span>{loading ? 'Activating...' : 'Activate & Sign In'}</span>
                </>
              ) : (
                <>
                  <KeyRound className="h-4 w-4" />
                  <span>{loading ? 'Signing in...' : 'Sign In to Portal'}</span>
                </>
              )}
            </button>
          </form>

          <div className="my-5 flex items-center gap-3 text-xs text-slate-400">
            <div className="h-px flex-1 bg-slate-200" />
            <span>or</span>
            <div className="h-px flex-1 bg-slate-200" />
          </div>

          <button
            type="button"
            disabled={loading}
            onClick={() => void handleGoogleLogin()}
            className="btn-3d-secondary flex w-full items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-800 hover:bg-slate-50"
          >
            <Building2 className="h-4 w-4 text-blue-700" />
            <span>Sign in with University Google SSO</span>
          </button>

          {/* Expandable Directory of Seeded Test Accounts */}
          {bootstrap && bootstrap.directory.length > 0 && (
            <div className="mt-6 rounded-xl border border-slate-200 bg-slate-50/70">
              <button
                type="button"
                onClick={() => setShowDirectory((s) => !s)}
                className="flex w-full items-center justify-between px-4 py-3 text-left text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                <span>University Test Directory ({bootstrap.directory.length} accounts)</span>
                {showDirectory ? (
                  <ChevronUp className="h-4 w-4 text-slate-400" />
                ) : (
                  <ChevronDown className="h-4 w-4 text-slate-400" />
                )}
              </button>
              {showDirectory && (
                <div className="border-t border-slate-200 max-h-60 overflow-y-auto divide-y divide-slate-100">
                  {bootstrap.directory.map((entry) => (
                    <button
                      key={entry.email}
                      type="button"
                      onClick={() =>
                        pickDirectoryEntry(entry.email, entry.role, entry.activated)
                      }
                      className="flex w-full items-center justify-between px-4 py-2.5 text-left text-xs hover:bg-blue-50/60 transition-colors"
                    >
                      <div className="min-w-0 pr-2">
                        <div className="truncate font-semibold text-slate-900">
                          {entry.fullName}
                        </div>
                        <div className="truncate font-mono-tabular text-[11px] text-slate-500">
                          {entry.email} · {entry.identifier}
                        </div>
                      </div>
                      <div className="shrink-0 text-right">
                        <div className="font-medium text-blue-700">
                          {entry.role === 'accommodation_officer'
                            ? 'Officer'
                            : entry.role === 'caretaker'
                              ? 'Caretaker'
                              : 'Student'}
                        </div>
                        <div className="text-[11px] text-slate-500">
                          {entry.activated ? 'Activated' : 'Unclaimed'}
                        </div>
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
