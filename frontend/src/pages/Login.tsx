import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuthStore } from '../store/authStore';
import PublicNavbar from '../components/layout/PublicNavbar';
import PublicFooter from '../components/layout/PublicFooter';
import { apiClient } from '../api/client';

export default function Login() {
  const [isRegistering, setIsRegistering] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const { setAuth } = useAuthStore();
  const navigate = useNavigate();

  const handleSubmit = async (e: React.FormEvent) => {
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

      setAuth(
        {
          id: verifiedUser.id || verifiedUser._id,
          email: verifiedUser.email,
          role: verifiedUser.role || 'VIEWER',
        },
        res.token
      );
      navigate('/dashboard');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sign in failed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#FFFFFF] flex flex-col justify-between font-sans">
      <PublicNavbar />

      <main className="flex-1 flex items-center justify-center p-6">
        <div className="ledger-card w-full max-w-md p-7 space-y-5">
          <div>
            <h1 className="text-xl font-semibold text-[#17202A]">
              {isRegistering ? 'Create account' : 'Sign in to NeuroCloak'}
            </h1>
            <p className="text-sm text-[#52606D] mt-1">
              {isRegistering
                ? 'New accounts are created with VIEWER permissions.'
                : 'Sign in to inspect decisions and test cases.'}
            </p>
          </div>

          {error && (
            <div className="p-3 rounded border border-[#B3261E]/40 bg-[#B3261E]/10 text-xs text-[#B3261E]">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-medium text-[#52606D] mb-1">Email</label>
              <input
                type="email"
                required
                placeholder="name@company.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="input-field"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#52606D] mb-1">Password</label>
              <input
                type="password"
                required
                placeholder="••••••••"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="input-field"
              />
            </div>

            <button type="submit" disabled={loading} className="btn-primary w-full">
              {loading ? 'Processing...' : isRegistering ? 'Create account' : 'Sign in'}
            </button>
          </form>

          <div className="pt-3 border-t border-[#D5DAE1] text-center">
            <button
              type="button"
              onClick={() => {
                setIsRegistering(!isRegistering);
                setError('');
              }}
              className="text-sm text-[#2447B3] hover:underline"
            >
              {isRegistering ? 'Already have an account? Sign in' : 'Need an account? Register'}
            </button>
          </div>
        </div>
      </main>

      <PublicFooter />
    </div>
  );
}
