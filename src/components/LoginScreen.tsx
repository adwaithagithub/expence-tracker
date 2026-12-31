import {
  AlertCircle,
  Cookie,
  Cpu,
  Database,
  Eye,
  EyeOff,
  Lock,
  Moon,
  Sun,
  UserPlus,
  Wallet,
} from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import {
  ApiError,
  loginWithPassword,
  registerAccount,
} from '../lib/apiClient.ts';
import type { AuthSessionResponse } from '../types/ledger.ts';

interface LoginScreenProps {
  isDark: boolean;
  onToggleTheme: () => void;
  onAuthenticated: (session: AuthSessionResponse) => void;
}

interface HandshakeStep {
  icon: 'database' | 'memory' | 'cookie';
  text: string;
  monoDetail: string;
}

interface AuthErrorState {
  title: string;
  message: string;
  code?: string;
  field?: 'name' | 'email' | 'password' | 'confirmPassword';
}

function renderHandshakeIcon(icon: HandshakeStep['icon']) {
  const cls = 'w-[15px] h-[15px] text-light-primary dark:text-dark-primary shrink-0';
  if (icon === 'database') return <Database className={cls} aria-hidden="true" />;
  if (icon === 'memory') return <Cpu className={cls} aria-hidden="true" />;
  return <Cookie className={cls} aria-hidden="true" />;
}

function isValidEmailFormat(value: string): boolean {
  const trimmed = value.trim();
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed);
}

function mapApiAuthError(err: unknown, mode: 'login' | 'register'): AuthErrorState {
  if (err instanceof ApiError) {
    switch (err.code) {
      case 'ACCOUNT_NOT_FOUND':
        return {
          title: 'No account found',
          message: err.message,
          code: err.code,
          field: 'email',
        };
      case 'WRONG_PASSWORD':
        return {
          title: 'Wrong password',
          message: err.message,
          code: err.code,
          field: 'password',
        };
      case 'ACCOUNT_LOCKED':
        return {
          title: 'Temporarily locked',
          message: err.message,
          code: err.code,
        };
      case 'EMAIL_EXISTS':
        return {
          title: 'Account already exists',
          message: err.message,
          code: err.code,
          field: 'email',
        };
      case 'INVALID_EMAIL':
        return {
          title: 'Invalid email',
          message: err.message,
          code: err.code,
          field: 'email',
        };
      case 'PASSWORD_REQUIRED':
      case 'WEAK_PASSWORD':
        return {
          title: err.code === 'WEAK_PASSWORD' ? 'Password too short' : 'Password required',
          message: err.message,
          code: err.code,
          field: 'password',
        };
      case 'NAME_REQUIRED':
        return {
          title: 'Name required',
          message: err.message,
          code: err.code,
          field: 'name',
        };
      default:
        return {
          title: mode === 'register' ? 'Could not create account' : 'Sign-in failed',
          message: err.message,
          code: err.code,
        };
    }
  }
  return {
    title: 'Connection error',
    message:
      err instanceof Error && err.message && err.message !== 'Failed to fetch'
        ? err.message
        : 'Could not reach the server. Please check your connection and try again.',
  };
}

export function LoginScreen({
  isDark,
  onToggleTheme,
  onAuthenticated,
}: LoginScreenProps) {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [authError, setAuthError] = useState<AuthErrorState | null>(null);
  const [lockSecondsLeft, setLockSecondsLeft] = useState(0);
  const [forgotOpen, setForgotOpen] = useState(false);
  const [handshakeEndpoint, setHandshakeEndpoint] = useState('POST /api/auth/login');
  const [handshakeSteps, setHandshakeSteps] = useState<HandshakeStep[]>([]);
  const [completedSession, setCompletedSession] = useState<AuthSessionResponse | null>(null);

  useEffect(() => {
    if (lockSecondsLeft <= 0) return;
    const timer = window.setInterval(() => {
      setLockSecondsLeft((prev) => {
        if (prev <= 1) {
          setAuthError((curr) => (curr?.code === 'ACCOUNT_LOCKED' ? null : curr));
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [lockSecondsLeft]);

  function switchMode(nextMode: 'login' | 'register') {
    setMode(nextMode);
    setAuthError(null);
    setForgotOpen(false);
    setConfirmPassword('');
    setPassword('');
    setHandshakeSteps([]);
    setCompletedSession(null);
    setHandshakeEndpoint(nextMode === 'register' ? 'POST /api/auth/register' : 'POST /api/auth/login');
  }

  function clearFieldError(field: AuthErrorState['field']) {
    setAuthError((curr) => (curr && curr.field === field ? null : curr));
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (lockSecondsLeft > 0) return;

    setAuthError(null);
    setForgotOpen(false);

    const cleanedName = name.trim();
    const cleanedEmail = email.trim();

    if (mode === 'register' && !cleanedName) {
      setAuthError({
        title: 'Name required',
        message: 'Please enter your display name.',
        code: 'NAME_REQUIRED',
        field: 'name',
      });
      return;
    }

    if (!cleanedEmail) {
      setAuthError({
        title: 'Email required',
        message: 'Please enter your email address.',
        code: 'INVALID_EMAIL',
        field: 'email',
      });
      return;
    }

    if (!isValidEmailFormat(cleanedEmail)) {
      setAuthError({
        title: 'Invalid email',
        message: 'Please enter a valid email address (for example, name@example.com).',
        code: 'INVALID_EMAIL',
        field: 'email',
      });
      return;
    }

    if (!password) {
      setAuthError({
        title: 'Password required',
        message: 'Please enter your password.',
        code: 'PASSWORD_REQUIRED',
        field: 'password',
      });
      return;
    }

    if (mode === 'register') {
      if (password.length < 6) {
        setAuthError({
          title: 'Password too short',
          message: 'Choose a password with at least 6 characters.',
          code: 'WEAK_PASSWORD',
          field: 'password',
        });
        return;
      }
      if (password !== confirmPassword) {
        setAuthError({
          title: 'Passwords do not match',
          message: 'Make sure both password fields match exactly.',
          code: 'PASSWORD_MISMATCH',
          field: 'confirmPassword',
        });
        return;
      }
    }

    setSubmitting(true);
    setHandshakeSteps([]);
    setCompletedSession(null);
    const endpoint = mode === 'register' ? 'POST /api/auth/register' : 'POST /api/auth/login';
    setHandshakeEndpoint(endpoint);

    try {
      const session =
        mode === 'register'
          ? await registerAccount(cleanedName, cleanedEmail, password)
          : await loginWithPassword(cleanedEmail, password);

      setHandshakeEndpoint(session.handshake.endpoint);
      setHandshakeSteps([
        {
          icon: 'database',
          text:
            session.authMode === 'registered'
              ? 'Stored salted scrypt password hash'
              : 'Verified password hash on server',
          monoDetail: session.handshake.passwordCheckDetail,
        },
      ]);

      window.setTimeout(() => {
        setHandshakeSteps((prev) => [
          ...prev,
          {
            icon: 'memory',
            text: 'Stored 15m Access Token in memory',
            monoDetail: session.handshake.accessTokenDetail,
          },
        ]);
      }, 300);

      window.setTimeout(() => {
        setHandshakeSteps((prev) => [
          ...prev,
          {
            icon: 'cookie',
            text: 'Locked 7d Refresh Token in cookie',
            monoDetail: session.handshake.refreshCookieDetail,
          },
        ]);
        setHandshakeEndpoint('Interceptor armed');
        setCompletedSession(session);
        setSubmitting(false);
      }, 640);

      window.setTimeout(() => {
        onAuthenticated(session);
      }, 1150);
    } catch (err) {
      const mapped = mapApiAuthError(err, mode);
      setAuthError(mapped);
      if (mapped.code === 'ACCOUNT_LOCKED') {
        const match = mapped.message.match(/(\d+)s/);
        setLockSecondsLeft(match ? Number(match[1]) : 60);
      }
      setSubmitting(false);
      setHandshakeSteps([]);
    }
  }

  function handleReplay() {
    setCompletedSession(null);
    setHandshakeSteps([]);
    setHandshakeEndpoint(mode === 'register' ? 'POST /api/auth/register' : 'POST /api/auth/login');
  }

  const baseInputCls =
    'w-full rounded-md border bg-white/65 dark:bg-black/25 backdrop-blur-sm py-gutter-sm font-body text-body-md text-light-on-surface dark:text-dark-on-surface transition-colors focus:outline-none focus:bg-white/85 dark:focus:bg-black/35 focus:ring-1';
  const normalInputCls =
    'border-light-outline-variant/80 dark:border-white/15 focus:border-light-primary dark:focus:border-dark-primary focus:ring-light-primary dark:focus:ring-dark-primary';
  const errorInputCls =
    'border-light-error dark:border-dark-error focus:border-light-error dark:focus:border-dark-error focus:ring-light-error dark:focus:ring-dark-error';

  return (
    <div className="relative min-h-screen overflow-hidden flex flex-col items-center justify-center px-gutter-md py-gutter-xl bg-gradient-to-br from-[#EDF5F3] via-light-surface to-[#DCEEE9] dark:from-[#0C1414] dark:via-dark-surface dark:to-[#10211F]">
      {/* Animated Ambient Refraction Orbs */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
        <div className="animate-orb-a absolute -top-28 -left-24 w-[28rem] h-[28rem] rounded-full bg-[#0F766E]/22 dark:bg-[#0F766E]/28 blur-3xl" />
        <div className="animate-orb-b absolute -bottom-32 -right-24 w-[32rem] h-[32rem] rounded-full bg-[#80D5CB]/32 dark:bg-[#80D5CB]/18 blur-3xl" />
        <div className="animate-orb-a absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[22rem] h-[22rem] rounded-full bg-[#C5E6E1]/40 dark:bg-[#173532]/35 blur-3xl" />
      </div>

      <div className="fixed top-gutter-md right-gutter-md z-30">
        <button
          type="button"
          onClick={onToggleTheme}
          aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
          className="inline-flex items-center justify-center w-9 h-9 rounded-lg border border-white/65 dark:border-white/15 bg-white/60 dark:bg-dark-surface-container-low/60 backdrop-blur-md text-light-on-surface-variant dark:text-dark-on-surface-variant shadow-sm transition-all duration-200 hover:bg-white/80 dark:hover:bg-dark-surface-container-high/75 hover:text-light-on-surface dark:hover:text-dark-on-surface"
        >
          {isDark ? (
            <Sun className="w-[18px] h-[18px]" aria-hidden="true" />
          ) : (
            <Moon className="w-[18px] h-[18px]" aria-hidden="true" />
          )}
        </button>
      </div>

      <main className="relative z-10 w-full max-w-md flex flex-col gap-gutter-lg">
        {/* Brand Mark */}
        <div className="animate-enter-1 flex flex-col items-center text-center gap-gutter-sm">
          <div className="w-11 h-11 rounded-lg bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary flex items-center justify-center shadow-[0_10px_24px_-8px_rgba(0,92,85,0.45)] dark:shadow-[0_10px_24px_-8px_rgba(128,213,203,0.3)]">
            <Wallet className="w-[22px] h-[22px]" aria-hidden="true" />
          </div>
          <div className="flex flex-col gap-gutter-xs">
            <h1 className="font-headline text-headline-lg text-light-on-surface dark:text-dark-on-surface text-balance">
              {mode === 'register' ? 'Create your account' : 'Sign in to SettleFlow'}
            </h1>
            <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant text-pretty">
              Access your group balances, personal expenses, and complete history.
            </p>
          </div>
        </div>

        {/* Frosted Glass Auth Card */}
        <section className="group relative overflow-hidden animate-glass-enter rounded-xl border border-white/75 dark:border-white/15 bg-white/62 dark:bg-[#161D1D]/62 backdrop-blur-2xl backdrop-saturate-150 p-gutter-lg flex flex-col gap-gutter-lg shadow-[0_24px_60px_-20px_rgba(0,92,85,0.22),inset_0_1px_0_rgba(255,255,255,0.85)] dark:shadow-[0_28px_70px_-20px_rgba(0,0,0,0.68),inset_0_1px_0_rgba(255,255,255,0.14)] transition-transform duration-300 ease-out hover:-translate-y-0.5">
          {/* Subtle sweeping glass highlight */}
          <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
            <div className="animate-glass-sheen absolute inset-y-0 -left-1/3 w-1/3 bg-gradient-to-r from-transparent via-white/30 dark:via-white/10 to-transparent" />
          </div>

          <div
            className="relative z-10 grid grid-cols-2 gap-gutter-xs p-gutter-xs rounded-lg bg-white/45 dark:bg-black/20 border border-white/55 dark:border-white/10 backdrop-blur-sm"
            role="tablist"
            aria-label="Authentication mode"
          >
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'login'}
              onClick={() => switchMode('login')}
              className={`py-gutter-xs px-gutter-sm rounded-md font-label text-label-sm whitespace-nowrap transition-all duration-150 ${
                mode === 'login'
                  ? 'bg-white/90 dark:bg-dark-surface-container-high/90 text-light-on-surface dark:text-dark-on-surface shadow-sm'
                  : 'text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface'
              }`}
            >
              Sign in
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'register'}
              onClick={() => switchMode('register')}
              className={`py-gutter-xs px-gutter-sm rounded-md font-label text-label-sm whitespace-nowrap transition-all duration-150 ${
                mode === 'register'
                  ? 'bg-white/90 dark:bg-dark-surface-container-high/90 text-light-on-surface dark:text-dark-on-surface shadow-sm'
                  : 'text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface'
              }`}
            >
              Create account
            </button>
          </div>

          <form
            noValidate
            onSubmit={handleSubmit}
            className="relative z-10 flex flex-col gap-gutter-md"
          >
            {mode === 'register' && (
              <div className="flex flex-col gap-gutter-xs">
                <label
                  htmlFor="register-name"
                  className="font-label text-label-lg text-light-on-surface dark:text-dark-on-surface"
                >
                  Display name
                </label>
                <input
                  id="register-name"
                  type="text"
                  maxLength={40}
                  placeholder="Your name"
                  value={name}
                  aria-invalid={authError?.field === 'name'}
                  onChange={(e) => {
                    setName(e.target.value);
                    clearFieldError('name');
                  }}
                  className={`${baseInputCls} px-gutter-md ${
                    authError?.field === 'name' ? errorInputCls : normalInputCls
                  }`}
                />
              </div>
            )}

            <div className="flex flex-col gap-gutter-xs">
              <label
                htmlFor="login-email"
                className="font-label text-label-lg text-light-on-surface dark:text-dark-on-surface"
              >
                Email address
              </label>
              <input
                id="login-email"
                type="email"
                autoComplete="email"
                placeholder="name@example.com"
                value={email}
                aria-invalid={authError?.field === 'email'}
                onChange={(e) => {
                  setEmail(e.target.value);
                  clearFieldError('email');
                }}
                className={`${baseInputCls} px-gutter-md ${
                  authError?.field === 'email' ? errorInputCls : normalInputCls
                }`}
              />
            </div>

            <div className="flex flex-col gap-gutter-xs">
              <div className="flex items-center justify-between gap-gutter-sm">
                <label
                  htmlFor="login-password"
                  className="font-label text-label-lg text-light-on-surface dark:text-dark-on-surface"
                >
                  Password
                </label>
                {mode === 'login' && (
                  <button
                    type="button"
                    onClick={() => setForgotOpen((v) => !v)}
                    className="font-label text-label-sm text-light-primary dark:text-dark-primary hover:underline"
                  >
                    Forgot password?
                  </button>
                )}
              </div>
              <div className="relative flex items-center">
                <input
                  id="login-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
                  placeholder={
                    mode === 'register' ? 'At least 6 characters' : 'Enter your password'
                  }
                  value={password}
                  aria-invalid={authError?.field === 'password'}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    clearFieldError('password');
                  }}
                  className={`${baseInputCls} pl-gutter-md pr-11 ${
                    authError?.field === 'password' ? errorInputCls : normalInputCls
                  }`}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute right-gutter-sm inline-flex items-center justify-center w-8 h-8 rounded text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface transition-colors duration-state-change"
                >
                  {showPassword ? (
                    <EyeOff className="w-[18px] h-[18px]" aria-hidden="true" />
                  ) : (
                    <Eye className="w-[18px] h-[18px]" aria-hidden="true" />
                  )}
                </button>
              </div>
            </div>

            {mode === 'register' && (
              <div className="flex flex-col gap-gutter-xs">
                <label
                  htmlFor="register-confirm-password"
                  className="font-label text-label-lg text-light-on-surface dark:text-dark-on-surface"
                >
                  Confirm password
                </label>
                <div className="relative flex items-center">
                  <input
                    id="register-confirm-password"
                    type={showConfirmPassword ? 'text' : 'password'}
                    autoComplete="new-password"
                    placeholder="Re-enter your password"
                    value={confirmPassword}
                    aria-invalid={authError?.field === 'confirmPassword'}
                    onChange={(e) => {
                      setConfirmPassword(e.target.value);
                      clearFieldError('confirmPassword');
                    }}
                    className={`${baseInputCls} pl-gutter-md pr-11 ${
                      authError?.field === 'confirmPassword' ? errorInputCls : normalInputCls
                    }`}
                  />
                  <button
                    type="button"
                    onClick={() => setShowConfirmPassword((v) => !v)}
                    aria-label={showConfirmPassword ? 'Hide confirm password' : 'Show confirm password'}
                    className="absolute right-gutter-sm inline-flex items-center justify-center w-8 h-8 rounded text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface transition-colors duration-state-change"
                  >
                    {showConfirmPassword ? (
                      <EyeOff className="w-[18px] h-[18px]" aria-hidden="true" />
                    ) : (
                      <Eye className="w-[18px] h-[18px]" aria-hidden="true" />
                    )}
                  </button>
                </div>
              </div>
            )}

            {forgotOpen && (
              <div className="rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container-low px-gutter-md py-gutter-sm font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Passwords are stored securely as one-way salted hashes and cannot be recovered.
                Switch to <strong>Create account</strong> to register with a different email.
              </div>
            )}

            {authError && (
              <div
                role="alert"
                className="rounded-md border border-light-error/45 bg-light-error-container dark:bg-dark-error-container px-gutter-md py-gutter-sm font-body text-body-md text-light-on-error-container dark:text-dark-on-error-container flex flex-col gap-gutter-xs"
              >
                <div className="flex items-start gap-gutter-xs">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                  <div className="flex flex-col gap-0.5 min-w-0">
                    <span className="font-label text-label-sm">{authError.title}</span>
                    <span>
                      {authError.code === 'ACCOUNT_LOCKED' && lockSecondsLeft > 0
                        ? `Too many failed attempts. Please wait ${lockSecondsLeft}s before trying again.`
                        : authError.message}
                    </span>
                  </div>
                </div>

                {authError.code === 'ACCOUNT_NOT_FOUND' && (
                  <button
                    type="button"
                    onClick={() => switchMode('register')}
                    className="self-start mt-gutter-xs inline-flex items-center gap-gutter-xs font-label text-label-sm underline underline-offset-2 hover:opacity-80"
                  >
                    <UserPlus className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Create account with this email</span>
                  </button>
                )}

                {authError.code === 'EMAIL_EXISTS' && (
                  <button
                    type="button"
                    onClick={() => switchMode('login')}
                    className="self-start mt-gutter-xs inline-flex items-center gap-gutter-xs font-label text-label-sm underline underline-offset-2 hover:opacity-80"
                  >
                    <Lock className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Sign in with this email</span>
                  </button>
                )}
              </div>
            )}

            <button
              type="submit"
              disabled={submitting || Boolean(completedSession) || lockSecondsLeft > 0}
              className="w-full inline-flex items-center justify-center gap-gutter-sm px-gutter-md py-gutter-sm rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-lg transition-transform duration-state-change ease-state-change hover:bg-light-primary-container dark:hover:bg-dark-primary-container active:scale-[0.98] disabled:opacity-75 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-light-primary dark:focus-visible:outline-dark-primary"
            >
              {mode === 'register' ? (
                <UserPlus className="w-[18px] h-[18px]" aria-hidden="true" />
              ) : (
                <Lock className="w-[18px] h-[18px]" aria-hidden="true" />
              )}
              <span>
                {completedSession
                  ? 'Signed in'
                  : lockSecondsLeft > 0
                  ? `Wait ${lockSecondsLeft}s to retry`
                  : submitting
                  ? mode === 'register'
                    ? 'Creating account…'
                    : 'Authenticating…'
                  : mode === 'register'
                  ? 'Create account'
                  : 'Sign in'}
              </span>
            </button>
          </form>

          {handshakeSteps.length > 0 && (
            <div className="relative z-10 pt-gutter-md border-t border-white/50 dark:border-white/10 flex flex-col gap-gutter-sm">
              <div className="flex items-center justify-between gap-gutter-sm">
                <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Authentication flow
                </span>
                <span className="font-mono text-mono-sm text-light-primary dark:text-dark-primary">
                  {handshakeEndpoint}
                </span>
              </div>

              <div className="flex flex-col gap-gutter-xs">
                {handshakeSteps.map((step, index) => (
                  <div
                    key={index}
                    className="animate-step rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container-low px-gutter-sm py-gutter-xs flex items-center justify-between gap-gutter-sm"
                  >
                    <div className="flex items-center gap-gutter-xs min-w-0">
                      {renderHandshakeIcon(step.icon)}
                      <span className="font-body text-body-md text-light-on-surface dark:text-dark-on-surface truncate">
                        {step.text}
                      </span>
                    </div>
                    <span className="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant whitespace-nowrap shrink-0">
                      {step.monoDetail}
                    </span>
                  </div>
                ))}
              </div>

              {completedSession && (
                <div className="flex items-center gap-gutter-sm mt-gutter-xs">
                  <button
                    type="button"
                    onClick={() => onAuthenticated(completedSession)}
                    className="flex-1 inline-flex items-center justify-center px-gutter-md py-gutter-sm rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-sm hover:bg-light-primary-container dark:hover:bg-dark-primary-container transition-colors duration-state-change"
                  >
                    Open balances
                  </button>
                  <button
                    type="button"
                    onClick={handleReplay}
                    className="inline-flex items-center justify-center px-gutter-md py-gutter-sm rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container-low text-light-on-surface dark:text-dark-on-surface font-label text-label-sm hover:bg-light-surface-container dark:hover:bg-dark-surface-container transition-colors duration-state-change"
                  >
                    Replay
                  </button>
                </div>
              )}
            </div>
          )}
        </section>
      </main>
    </div>
  );
}
