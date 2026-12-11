import React, { useState } from 'react';
import { Loader2, ShieldCheck } from 'lucide-react';
import { apiRequest, setCustomerToken } from '../lib/api';
import type { User } from '../types';

interface CustomerAuthPanelProps {
  onSuccess: (user: User) => void;
}

type AuthMode = 'login' | 'register' | 'verify-otp' | 'forgot' | 'reset';

export function CustomerAuthPanel({ onSuccess }: CustomerAuthPanelProps) {
  const [mode, setMode] = useState<AuthMode>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [mobile, setMobile] = useState('');
  const [password, setPassword] = useState('');
  const [identifier, setIdentifier] = useState('');
  const [otp, setOtp] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [previewOtpNotice, setPreviewOtpNotice] = useState<string | null>(null);
  const [infoMessage, setInfoMessage] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await apiRequest<{ token: string; user: User }>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ identifier, password }),
      });
      setCustomerToken(res.token);
      onSuccess(res.user);
    } catch (err) {
      const customErr = err as Error & {
        payload?: { requiresOtp?: boolean; identifier?: string; previewOtp?: string };
      };
      if (customErr.payload?.requiresOtp && customErr.payload.identifier) {
        setIdentifier(customErr.payload.identifier);
        setPreviewOtpNotice(customErr.payload.previewOtp || null);
        setMode('verify-otp');
        setInfoMessage('Please verify your 6-digit OTP to activate your account.');
      } else {
        setError(customErr.message);
      }
    } finally {
      setLoading(false);
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await apiRequest<{ message: string; identifier: string; previewOtp?: string }>(
        '/api/auth/register',
        {
          method: 'POST',
          body: JSON.stringify({ name, email, mobile, password }),
        }
      );
      setIdentifier(res.identifier);
      setPreviewOtpNotice(res.previewOtp || null);
      setInfoMessage('Enter the 6-digit OTP sent to verify your mobile number & email.');
      setMode('verify-otp');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Registration failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await apiRequest<{ token: string; user: User }>('/api/auth/verify-otp', {
        method: 'POST',
        body: JSON.stringify({ identifier, otp }),
      });
      setCustomerToken(res.token);
      onSuccess(res.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'OTP verification failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleForgotPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await apiRequest<{ message: string; identifier: string; previewOtp?: string }>(
        '/api/auth/forgot-password',
        {
          method: 'POST',
          body: JSON.stringify({ identifier }),
        }
      );
      setIdentifier(res.identifier);
      setPreviewOtpNotice(res.previewOtp || null);
      setInfoMessage('Enter the 6-digit reset OTP and choose a new password.');
      setMode('reset');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to send reset OTP.');
    } finally {
      setLoading(false);
    }
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await apiRequest<{ message: string }>('/api/auth/reset-password', {
        method: 'POST',
        body: JSON.stringify({ identifier, otp, newPassword }),
      });
      setInfoMessage(res.message);
      setPreviewOtpNotice(null);
      setOtp('');
      setMode('login');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Password reset failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleResendOtp = async (purpose: 'register' | 'reset') => {
    setError('');
    try {
      const res = await apiRequest<{ message: string; previewOtp?: string }>('/api/auth/resend-otp', {
        method: 'POST',
        body: JSON.stringify({ identifier, purpose }),
      });
      setPreviewOtpNotice(res.previewOtp || null);
      setInfoMessage(res.message);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not resend OTP.');
    }
  };

  return (
    <div className="max-w-md mx-auto bg-white rounded-2xl border border-[#4C1D95]/15 shadow-lg overflow-hidden">
      <div className="px-6 py-5 bg-gradient-to-r from-[#3B0764] to-[#5B21B6] text-white">
        <div className="flex items-center gap-2 text-xs text-[#FCD34D] mb-1">
          <ShieldCheck className="w-4 h-4" />
          <span>Customer Portal</span>
        </div>
        <h2 className="font-display text-2xl font-bold">
          {mode === 'login' && 'Welcome Back'}
          {mode === 'register' && 'Create Customer Account'}
          {mode === 'verify-otp' && 'Verify OTP'}
          {mode === 'forgot' && 'Forgot Password'}
          {mode === 'reset' && 'Reset Your Password'}
        </h2>
      </div>

      <div className="p-6 space-y-4">
        {(mode === 'login' || mode === 'register') && (
          <div className="grid grid-cols-2 gap-1 p-1 bg-[#F5F0FF] rounded-lg">
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setError('');
              }}
              className={`py-2 text-xs font-semibold rounded-md transition-colors ${
                mode === 'login' ? 'bg-white text-[#3B0764] shadow-xs' : 'text-[#5E4B73]'
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('register');
                setError('');
              }}
              className={`py-2 text-xs font-semibold rounded-md transition-colors ${
                mode === 'register' ? 'bg-white text-[#3B0764] shadow-xs' : 'text-[#5E4B73]'
              }`}
            >
              Register
            </button>
          </div>
        )}

        {infoMessage && (
          <p className="text-xs bg-[#F5F0FF] text-[#3B0764] px-3 py-2 rounded-lg border border-[#4C1D95]/15">
            {infoMessage}
          </p>
        )}

        {previewOtpNotice && (
          <div className="text-xs bg-[#FFF5EB] text-[#9A3412] px-3 py-2.5 rounded-lg border border-[#F59E0B]/30">
            Preview Verification OTP: <span className="font-mono font-bold text-sm">{previewOtpNotice}</span>
          </div>
        )}

        {error && (
          <p className="text-xs bg-[#FFE4E6] text-[#9F1239] px-3 py-2 rounded-lg font-medium">{error}</p>
        )}

        {mode === 'login' && (
          <form onSubmit={handleLogin} className="space-y-3.5">
            <div>
              <label className="block text-xs font-medium text-[#4A3563] mb-1">
                Mobile Number or Email
              </label>
              <input
                required
                value={identifier}
                onChange={(e) => setIdentifier(e.target.value)}
                placeholder="9876543210 or you@example.com"
                className="w-full px-3.5 py-2.5 rounded-lg border border-[#4C1D95]/20 text-sm focus:outline-none focus:border-[#5B21B6]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#4A3563] mb-1">Password</label>
              <input
                required
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter your password"
                className="w-full px-3.5 py-2.5 rounded-lg border border-[#4C1D95]/20 text-sm focus:outline-none focus:border-[#5B21B6]"
              />
            </div>
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => {
                  setMode('forgot');
                  setError('');
                  setInfoMessage('');
                }}
                className="text-xs font-medium text-[#5B21B6] hover:underline"
              >
                Forgot password?
              </button>
            </div>
            <button
              type="submit"
              disabled={loading}
              className="w-full py-2.5 px-4 rounded-xl bg-gradient-to-r from-[#4C1D95] to-[#6D28D9] text-white text-sm font-semibold hover:from-[#3B0764] hover:to-[#5B21B6] inline-flex items-center justify-center gap-2"
            >
              {loading && <Loader2 className="w-4 h-4 animate-spin" />}
              Sign In
            </button>
          </form>
        )}

        {mode === 'register' && (
          <form onSubmit={handleRegister} className="space-y-3">
            <input
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Full Name *"
              className="w-full px-3.5 py-2.5 rounded-lg border border-[#4C1D95]/20 text-sm focus:outline-none focus:border-[#5B21B6]"
            />
            <input
              required
              value={mobile}
              onChange={(e) => setMobile(e.target.value)}
              placeholder="10-Digit Mobile Number *"
              className="w-full px-3.5 py-2.5 rounded-lg border border-[#4C1D95]/20 text-sm focus:outline-none focus:border-[#5B21B6]"
            />
            <input
              required
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="Email Address *"
              className="w-full px-3.5 py-2.5 rounded-lg border border-[#4C1D95]/20 text-sm focus:outline-none focus:border-[#5B21B6]"
            />
            <input
              required
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Create Password (min 6 characters) *"
              className="w-full px-3.5 py-2.5 rounded-lg border border-[#4C1D95]/20 text-sm focus:outline-none focus:border-[#5B21B6]"
            />
            <button
              type="submit"
              disabled={loading}
              className="w-full py-2.5 px-4 rounded-xl bg-gradient-to-r from-[#4C1D95] to-[#6D28D9] text-white text-sm font-semibold hover:from-[#3B0764] hover:to-[#5B21B6] inline-flex items-center justify-center gap-2"
            >
              {loading && <Loader2 className="w-4 h-4 animate-spin" />}
              Register &amp; Send OTP
            </button>
          </form>
        )}

        {mode === 'verify-otp' && (
          <form onSubmit={handleVerifyOtp} className="space-y-3.5">
            <input
              required
              value={otp}
              onChange={(e) => setOtp(e.target.value)}
              maxLength={6}
              placeholder="Enter 6-digit OTP"
              className="w-full px-3.5 py-2.5 rounded-lg border border-[#4C1D95]/20 text-center font-mono text-lg tracking-[0.25em] focus:outline-none focus:border-[#5B21B6]"
            />
            <button
              type="submit"
              disabled={loading}
              className="w-full py-2.5 px-4 rounded-xl bg-gradient-to-r from-[#4C1D95] to-[#6D28D9] text-white text-sm font-semibold inline-flex items-center justify-center gap-2"
            >
              {loading && <Loader2 className="w-4 h-4 animate-spin" />}
              Verify &amp; Continue
            </button>
            <div className="flex items-center justify-between text-xs">
              <button
                type="button"
                onClick={() => handleResendOtp('register')}
                className="text-[#5B21B6] font-medium hover:underline"
              >
                Resend OTP
              </button>
              <button
                type="button"
                onClick={() => setMode('login')}
                className="text-[#5E4B73] hover:underline"
              >
                Back to Sign In
              </button>
            </div>
          </form>
        )}

        {mode === 'forgot' && (
          <form onSubmit={handleForgotPassword} className="space-y-3.5">
            <input
              required
              value={identifier}
              onChange={(e) => setIdentifier(e.target.value)}
              placeholder="Registered Mobile Number or Email"
              className="w-full px-3.5 py-2.5 rounded-lg border border-[#4C1D95]/20 text-sm focus:outline-none focus:border-[#5B21B6]"
            />
            <button
              type="submit"
              disabled={loading}
              className="w-full py-2.5 px-4 rounded-xl bg-gradient-to-r from-[#4C1D95] to-[#6D28D9] text-white text-sm font-semibold inline-flex items-center justify-center gap-2"
            >
              {loading && <Loader2 className="w-4 h-4 animate-spin" />}
              Send Reset OTP
            </button>
            <button
              type="button"
              onClick={() => setMode('login')}
              className="w-full text-xs text-[#5E4B73] hover:underline"
            >
              Back to Sign In
            </button>
          </form>
        )}

        {mode === 'reset' && (
          <form onSubmit={handleResetPassword} className="space-y-3.5">
            <input
              required
              value={otp}
              onChange={(e) => setOtp(e.target.value)}
              maxLength={6}
              placeholder="6-digit Reset OTP"
              className="w-full px-3.5 py-2.5 rounded-lg border border-[#4C1D95]/20 font-mono text-sm focus:outline-none focus:border-[#5B21B6]"
            />
            <input
              required
              type="password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="New Password (min 6 characters)"
              className="w-full px-3.5 py-2.5 rounded-lg border border-[#4C1D95]/20 text-sm focus:outline-none focus:border-[#5B21B6]"
            />
            <button
              type="submit"
              disabled={loading}
              className="w-full py-2.5 px-4 rounded-xl bg-gradient-to-r from-[#4C1D95] to-[#6D28D9] text-white text-sm font-semibold inline-flex items-center justify-center gap-2"
            >
              {loading && <Loader2 className="w-4 h-4 animate-spin" />}
              Update Password
            </button>
            <button
              type="button"
              onClick={() => handleResendOtp('reset')}
              className="w-full text-xs text-[#5B21B6] hover:underline"
            >
              Resend Reset OTP
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
