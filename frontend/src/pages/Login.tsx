import React, { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { useAuthStore } from '../store/authStore';
import PublicNavbar from '../components/layout/PublicNavbar';
import PublicFooter from '../components/layout/PublicFooter';
import { BrainCircuit, Mail, Lock, LogIn, UserPlus, ArrowLeft, AlertCircle } from 'lucide-react';
import { apiClient } from '../api/client';

export default function Login() {
  const [isRegistering, setIsRegistering] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const { setAuth } = useAuthStore();
  const navigate = useNavigate();

  const handleEmailAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const endpoint = isRegistering ? '/auth/register' : '/auth/login';
      const res = await apiClient(endpoint, {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      });

      const meRes = await apiClient('/auth/me', {
        headers: { Authorization: `Bearer ${res.token}` },
      });
      const verifiedUser = meRes.user || res.user;

      setAuth({
        id: verifiedUser.id || verifiedUser._id,
        email: verifiedUser.email,
        role: verifiedUser.role || 'VIEWER'
      }, res.token);
      navigate('/dashboard');
    } catch (err: any) {
      setError(err.message || 'Sign in failed. Please check your details.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-dark-bg selection:bg-primary/30 flex flex-col justify-between font-sans">
      <PublicNavbar />

      <div className="flex-1 flex items-center justify-center p-6 relative my-6">
        <div className="w-full max-w-md p-8 relative z-10 bg-slate-900 border border-slate-800 shadow-2xl rounded-3xl">
          {/* Back Link */}
          <Link
            to="/"
            className="inline-flex items-center space-x-2 text-xs font-semibold text-slate-400 hover:text-white transition-colors mb-6"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back to Home</span>
          </Link>

          <div className="flex flex-col items-center mb-6 text-center">
            <div className="w-14 h-14 bg-primary rounded-2xl flex items-center justify-center mb-3 text-white shadow-md">
              <BrainCircuit className="w-8 h-8" />
            </div>
            <h1 className="text-2xl font-bold tracking-tight text-white mb-1">
              Welcome to NeuroCloak
            </h1>
            <p className="text-slate-400 text-xs font-normal">
              Sign in to view your AI checks and reports
            </p>
          </div>

          <form onSubmit={handleEmailAuth} className="space-y-4">
            {error && (
              <div className="p-3.5 rounded-xl bg-red-500/10 border border-red-500/20 text-red-400 text-xs flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            <div className="space-y-1.5">
              <label className="text-xs font-bold text-slate-300 flex items-center gap-1.5">
                <Mail className="w-3.5 h-3.5" /> Email Address
              </label>
              <input
                type="email"
                required
                placeholder="name@company.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full bg-slate-950 border border-slate-800 focus:border-primary text-white rounded-xl px-3.5 py-2.5 text-xs outline-none placeholder:text-slate-600"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-bold text-slate-300 flex items-center gap-1.5">
                <Lock className="w-3.5 h-3.5" /> Password
              </label>
              <input
                type="password"
                required
                placeholder="••••••••"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full bg-slate-950 border border-slate-800 focus:border-primary text-white rounded-xl px-3.5 py-2.5 text-xs outline-none placeholder:text-slate-600"
              />
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full flex items-center justify-center py-3 px-4 bg-primary hover:bg-primary-hover text-white text-xs font-bold rounded-xl transition-all shadow active:scale-[0.98] disabled:opacity-50"
            >
              {loading ? (
                <span className="flex items-center gap-2">Processing...</span>
              ) : (
                <span className="flex items-center gap-2">
                  {isRegistering ? <UserPlus className="w-4 h-4" /> : <LogIn className="w-4 h-4" />}
                  {isRegistering ? 'Create Account' : 'Sign In'}
                </span>
              )}
            </button>
          </form>

          <div className="mt-6 text-center pt-3 border-t border-slate-800">
            <button
              onClick={() => {
                setIsRegistering(!isRegistering);
                setError('');
              }}
              className="text-slate-400 hover:text-white text-xs font-medium transition-colors"
            >
              {isRegistering ? 'Already have an account? Sign In' : "Don't have an account? Create one"}
            </button>
          </div>
        </div>
      </div>

      <PublicFooter />
    </div>
  );
}
