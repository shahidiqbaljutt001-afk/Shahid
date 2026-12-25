import React, { useState } from 'react';
import { X, Lock, Mail, User as UserIcon, ArrowLeft, CheckCircle2, Eye, EyeOff } from 'lucide-react';
import { AVATAR_OPTIONS, type UserProfile } from '../shared/types';
import {
  loginWithCredentialsApi,
  registerAccountApi,
  requestPasswordResetApi,
  resetPasswordApi,
} from '../services/api';

type AuthMode = 'login' | 'register' | 'forgot' | 'reset';

interface AuthModalProps {
  initialMode?: 'login' | 'register';
  onClose: () => void;
  onSuccess: (token: string, user: UserProfile) => void;
}

export const AuthModal: React.FC<AuthModalProps> = ({ initialMode = 'login', onClose, onSuccess }) => {
  const [mode, setMode] = useState<AuthMode>(initialMode);
  const [identifier, setIdentifier] = useState('');
  const [username, setUsername] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [resetCode, setResetCode] = useState('');
  const [avatarUrl, setAvatarUrl] = useState(AVATAR_OPTIONS[0].url);
  const [isOver18, setIsOver18] = useState(true);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [showPassword, setShowPassword] = useState(false);

  const switchMode = (next: AuthMode) => {
    setMode(next);
    setError(null);
    setNotice(null);
  };

  const handleOpenForgot = () => {
    const trimmed = identifier.trim();
    if (trimmed && !email) setEmail(trimmed);
    switchMode('forgot');
  };

  const handleSwitchToRegisterWithDraft = () => {
    const trimmed = identifier.trim();
    if (trimmed) {
      if (trimmed.includes('@')) {
        setEmail(trimmed.toLowerCase());
        const suggested = trimmed.split('@')[0].toLowerCase().replace(/[^a-z0-9_]/g, '').slice(0, 20);
        if (!username && suggested.length >= 3) setUsername(suggested);
        if (!displayName && suggested) setDisplayName(suggested);
      } else if (!username) {
        const clean = trimmed.toLowerCase().replace(/^@+/, '').replace(/[^a-z0-9_]/g, '').slice(0, 24);
        setUsername(clean);
        if (!displayName && clean) setDisplayName(clean);
      }
    }
    switchMode('register');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setLoading(true);

    try {
      if (mode === 'login') {
        const res = await loginWithCredentialsApi(identifier.trim(), password);
        onSuccess(res.token, res.user);
        return;
      }

      if (mode === 'register') {
        if (!isOver18) {
          setError('You must confirm you are 18+ years old to create an account.');
          setLoading(false);
          return;
        }
        const cleanUser = username.trim().toLowerCase().replace(/^@+/, '').replace(/[^a-z0-9_]/g, '');
        const res = await registerAccountApi({
          username: cleanUser,
          displayName: displayName.trim() || cleanUser,
          email: email.trim().toLowerCase(),
          password,
          avatarUrl,
          isOver18: true,
        });
        onSuccess(res.token, res.user);
        return;
      }

      if (mode === 'forgot') {
        const res = await requestPasswordResetApi(email.trim());
        setNotice(res.message || 'If that account exists, a 6-digit reset code has been sent to its email.');
        setMode('reset');
        return;
      }

      if (mode === 'reset') {
        const res = await resetPasswordApi({
          identifier: email.trim(),
          code: resetCode.trim(),
          newPassword: password,
        });
        onSuccess(res.token, res.user);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const headingTitle =
    mode === 'login'
      ? 'Sign In to Royal Jutt'
      : mode === 'register'
        ? 'Create Royal Account'
        : mode === 'forgot'
          ? 'Forgot Password'
          : 'Enter Reset Code';

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 backdrop-blur-sm p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full sm:max-w-md max-h-[92dvh] sm:max-h-[88dvh] flex flex-col overflow-hidden bg-[#120F1D] border border-[#D4AF37]/25 rounded-t-3xl sm:rounded-2xl shadow-2xl"
      >
        <div className="shrink-0 flex items-center justify-between px-5 py-3.5 border-b border-white/10 bg-[#120F1D]">
          <h2 className="font-display text-lg sm:text-xl font-bold text-[#F3CF65] tracking-wide">
            {headingTitle}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close authentication modal"
            className="min-h-[44px] min-w-[44px] -mr-2 flex items-center justify-center rounded-xl text-[#B6ACC8] hover:text-white hover:bg-white/5 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-5 py-4 pb-safe">
          {mode === 'login' || mode === 'register' ? (
            <div className="grid grid-cols-2 gap-1 p-1 bg-[#09080D] rounded-xl mb-4 border border-white/5">
              <button
                type="button"
                onClick={() => switchMode('login')}
                className={`min-h-[44px] rounded-lg text-sm font-semibold transition-colors whitespace-nowrap ${
                  mode === 'login' ? 'bg-[#7C3AED] text-white' : 'text-[#A89EC0] hover:text-white'
                }`}
              >
                Sign In
              </button>
              <button
                type="button"
                onClick={() => switchMode('register')}
                className={`min-h-[44px] rounded-lg text-sm font-semibold transition-colors whitespace-nowrap ${
                  mode === 'register' ? 'bg-[#7C3AED] text-white' : 'text-[#A89EC0] hover:text-white'
                }`}
              >
                Register
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => switchMode('login')}
              className="mb-4 inline-flex items-center gap-1.5 text-xs font-semibold text-[#C4B5FD] hover:text-[#F3CF65] transition-colors"
            >
              <ArrowLeft className="w-4 h-4" />
              Back to Sign In
            </button>
          )}

          {error && (
            <div className="mb-4 px-4 py-3 rounded-xl bg-rose-950/60 border border-rose-500/40 text-rose-200 text-sm space-y-2.5">
              <p>{error}</p>
              {mode === 'login' && /no account found/i.test(error) && (
                <button
                  type="button"
                  onClick={handleSwitchToRegisterWithDraft}
                  className="w-full min-h-[40px] px-3 rounded-lg bg-[#7C3AED] hover:bg-[#6D28D9] text-white text-xs font-semibold transition-colors"
                >
                  Create Account With This Email
                </button>
              )}
            </div>
          )}

          {notice && (
            <div className="mb-4 px-4 py-3 rounded-xl bg-emerald-950/50 border border-emerald-500/40 text-emerald-200 text-sm flex items-start gap-2.5">
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
              <span>{notice}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            {mode === 'login' && (
              <>
                <div>
                  <label className="block text-xs font-medium text-[#B6ACC8] mb-1.5">Username or Email</label>
                  <div className="relative">
                    <UserIcon className="w-4 h-4 text-[#8E83A8] absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      required
                      autoComplete="username"
                      value={identifier}
                      onChange={(e) => setIdentifier(e.target.value)}
                      placeholder="royal_player or email@domain.com"
                      className="w-full min-h-[44px] pl-10 pr-4 rounded-xl bg-[#09080D] border border-[#7C3AED]/30 text-sm text-white placeholder-[#685F80] focus:outline-none focus:border-[#D4AF37]"
                    />
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="block text-xs font-medium text-[#B6ACC8]">Password</label>
                    <button
                      type="button"
                      onClick={handleOpenForgot}
                      className="text-xs font-semibold text-[#C4B5FD] hover:text-[#F3CF65] transition-colors"
                    >
                      Forgot password?
                    </button>
                  </div>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-[#8E83A8] absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type={showPassword ? 'text' : 'password'}
                      required
                      minLength={6}
                      autoComplete="current-password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Enter your password"
                      className="w-full min-h-[44px] pl-10 pr-11 rounded-xl bg-[#09080D] border border-[#7C3AED]/30 text-sm text-white placeholder-[#685F80] focus:outline-none focus:border-[#D4AF37]"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      className="absolute right-1.5 top-1/2 -translate-y-1/2 w-9 h-9 rounded-lg flex items-center justify-center text-[#A89EC0] hover:text-[#F3CF65] transition-colors"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <p className="text-[11px] text-[#B6ACC8] bg-[#09080D]/80 border border-white/5 rounded-xl px-3 py-2 text-center">
                  One-time sign in: you stay signed in until you tap Sign Out.
                </p>
              </>
            )}

            {mode === 'register' && (
              <>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-[#B6ACC8] mb-1.5">Username</label>
                    <input
                      type="text"
                      required
                      minLength={3}
                      maxLength={24}
                      autoComplete="username"
                      value={username}
                      onChange={(e) => setUsername(e.target.value)}
                      placeholder="prince_jutt"
                      className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#09080D] border border-[#7C3AED]/30 text-sm text-white placeholder-[#685F80] focus:outline-none focus:border-[#D4AF37]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#B6ACC8] mb-1.5">Display Name</label>
                    <input
                      type="text"
                      required
                      minLength={2}
                      maxLength={32}
                      value={displayName}
                      onChange={(e) => setDisplayName(e.target.value)}
                      placeholder="Prince Jutt"
                      className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#09080D] border border-[#7C3AED]/30 text-sm text-white placeholder-[#685F80] focus:outline-none focus:border-[#D4AF37]"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#B6ACC8] mb-1.5">Email Address</label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-[#8E83A8] absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="email"
                      required
                      autoComplete="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@example.com"
                      className="w-full min-h-[44px] pl-10 pr-4 rounded-xl bg-[#09080D] border border-[#7C3AED]/30 text-sm text-white placeholder-[#685F80] focus:outline-none focus:border-[#D4AF37]"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#B6ACC8] mb-1.5">Choose Royal Avatar</label>
                  <div className="grid grid-cols-4 gap-2">
                    {AVATAR_OPTIONS.map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setAvatarUrl(opt.url)}
                        className={`p-1 rounded-xl border transition-all ${
                          avatarUrl === opt.url
                            ? 'border-[#D4AF37] bg-[#D4AF37]/15 scale-[1.03]'
                            : 'border-white/10 bg-[#09080D] opacity-75 hover:opacity-100'
                        }`}
                      >
                        <img
                          src={opt.url}
                          alt={opt.label}
                          referrerPolicy="no-referrer"
                          className="w-full aspect-square rounded-lg object-cover"
                        />
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#B6ACC8] mb-1.5">Password</label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-[#8E83A8] absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type={showPassword ? 'text' : 'password'}
                      required
                      minLength={6}
                      autoComplete="new-password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="At least 6 characters"
                      className="w-full min-h-[44px] pl-10 pr-11 rounded-xl bg-[#09080D] border border-[#7C3AED]/30 text-sm text-white placeholder-[#685F80] focus:outline-none focus:border-[#D4AF37]"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      className="absolute right-1.5 top-1/2 -translate-y-1/2 w-9 h-9 rounded-lg flex items-center justify-center text-[#A89EC0] hover:text-[#F3CF65] transition-colors"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <label className="flex items-start gap-2.5 p-3 rounded-xl bg-[#09080D] border border-[#D4AF37]/25 cursor-pointer text-xs text-[#D6CEE8]">
                  <input
                    type="checkbox"
                    checked={isOver18}
                    onChange={(e) => setIsOver18(e.target.checked)}
                    className="mt-0.5 w-4 h-4 accent-[#D4AF37] rounded shrink-0"
                  />
                  <span>
                    I confirm I am <strong className="text-[#F3CF65]">18+ years old</strong> and agree to the{' '}
                    <a
                      href="/privacy-policy"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-[#C4B5FD] underline"
                    >
                      Privacy Policy &amp; Virtual Coins Terms
                    </a>
                    .
                  </span>
                </label>
              </>
            )}

            {(mode === 'forgot' || mode === 'reset') && (
              <>
                <p className="text-xs text-[#B6ACC8] leading-relaxed">
                  {mode === 'forgot'
                    ? 'Enter your username or registered email address to receive a 6-digit password reset code.'
                    : 'Enter the 6-digit code sent to your email and choose a new password.'}
                </p>
                <div>
                  <label className="block text-xs font-medium text-[#B6ACC8] mb-1.5">Username or Email</label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-[#8E83A8] absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@example.com"
                      className="w-full min-h-[44px] pl-10 pr-4 rounded-xl bg-[#09080D] border border-[#7C3AED]/30 text-sm text-white placeholder-[#685F80] focus:outline-none focus:border-[#D4AF37]"
                    />
                  </div>
                </div>
                {mode === 'reset' && (
                  <>
                    <div>
                      <label className="block text-xs font-medium text-[#B6ACC8] mb-1.5">6-Digit Code</label>
                      <input
                        type="text"
                        required
                        minLength={6}
                        maxLength={6}
                        value={resetCode}
                        onChange={(e) => setResetCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                        placeholder="123456"
                        className="w-full min-h-[44px] px-4 rounded-xl bg-[#09080D] border border-[#7C3AED]/30 text-sm text-white placeholder-[#685F80] focus:outline-none focus:border-[#D4AF37]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-[#B6ACC8] mb-1.5">New Password</label>
                      <input
                        type={showPassword ? 'text' : 'password'}
                        required
                        minLength={6}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="At least 6 characters"
                        className="w-full min-h-[44px] px-4 rounded-xl bg-[#09080D] border border-[#7C3AED]/30 text-sm text-white placeholder-[#685F80] focus:outline-none focus:border-[#D4AF37]"
                      />
                    </div>
                  </>
                )}
              </>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full min-h-[48px] rounded-xl bg-[#D4AF37] hover:bg-[#F3CF65] text-[#09080D] font-bold text-sm transition-colors disabled:opacity-50"
            >
              {loading
                ? 'Please wait...'
                : mode === 'login'
                  ? 'Enter Royal Jutt'
                  : mode === 'register'
                    ? 'Create Account (+1,000,000 Coins)'
                    : mode === 'forgot'
                      ? 'Send Reset Code'
                      : 'Reset Password & Sign In'}
            </button>

            <p className="text-[11px] text-center text-[#8E83A8]">
              Virtual entertainment coins only (no real-money gambling).{' '}
              <a
                href="/privacy-policy"
                target="_blank"
                rel="noopener noreferrer"
                className="text-[#C4B5FD] hover:text-[#F3CF65] underline underline-offset-2"
              >
                Privacy Policy
              </a>
            </p>
          </form>
        </div>
      </div>
    </div>
  );
};
