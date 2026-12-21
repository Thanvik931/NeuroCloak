import { useQuery } from '@tanstack/react-query';
import { apiClient } from '../api/client';
import { useAuthStore } from '../store/authStore';

interface MeResponse {
  user?: {
    id: string;
    email: string;
    role: string;
    createdAt?: string;
  };
}

export default function Profile() {
  const { user, logout } = useAuthStore();
  const { data } = useQuery<MeResponse>({
    queryKey: ['auth-me'],
    queryFn: () => apiClient('/auth/me'),
  });

  const account = data?.user || user;

  return (
    <div className="max-w-xl space-y-6">
      <div>
        <h2 className="text-lg font-semibold text-[#17202A]">Account</h2>
        <p className="text-sm text-[#52606D]">
          Authenticated session details retrieved from <code className="font-mono text-xs">/api/auth/me</code>.
        </p>
      </div>

      <section className="ledger-card divide-y divide-[#D5DAE1]">
        <div className="px-4 py-3 flex justify-between text-sm">
          <span className="text-[#52606D]">Email</span>
          <span className="font-medium text-[#17202A]">{account?.email || '—'}</span>
        </div>
        <div className="px-4 py-3 flex justify-between text-sm">
          <span className="text-[#52606D]">Role</span>
          <span className="font-medium text-[#17202A]">{account?.role || 'VIEWER'}</span>
        </div>
        <div className="px-4 py-3 flex justify-between text-sm">
          <span className="text-[#52606D]">User ID</span>
          <span className="font-mono text-xs text-[#17202A]">{account?.id || '—'}</span>
        </div>
      </section>

      <button type="button" onClick={logout} className="btn-secondary">
        Sign out
      </button>
    </div>
  );
}
