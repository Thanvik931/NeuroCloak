import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '../api/client';
import { useAuthStore } from '../store/authStore';

interface SystemItem {
  id: string;
  name: string;
  domain: string;
}

interface RuleItem {
  id: string;
  aiSystemId: string;
  name: string;
  category: string;
  description: string;
  isActive: boolean;
}

export default function Rules() {
  const { user } = useAuthStore();
  const queryClient = useQueryClient();
  const [selectedSystemId, setSelectedSystemId] = useState('');
  const [newRule, setNewRule] = useState({ name: '', category: 'fairness', description: '' });

  const { data: systemsData } = useQuery<{ data: SystemItem[] }>({
    queryKey: ['systems'],
    queryFn: () => apiClient('/systems'),
  });
  const systems = systemsData?.data || [];
  const activeSystemId = selectedSystemId || systems[0]?.id || '';

  const { data: rules = [], isLoading } = useQuery<RuleItem[]>({
    queryKey: ['system-rules', activeSystemId],
    queryFn: () => apiClient(`/systems/${activeSystemId}/rules`),
    enabled: Boolean(activeSystemId),
  });

  const createRuleMutation = useMutation({
    mutationFn: (payload: typeof newRule) =>
      apiClient(`/systems/${activeSystemId}/rules`, {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['system-rules', activeSystemId] });
      setNewRule({ name: '', category: 'fairness', description: '' });
    },
  });

  return (
    <div className="space-y-6 pb-10">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-[#17202A]">Rules</h2>
          <p className="text-sm text-[#52606D]">
            Governance policy rules evaluated on every decision for the selected model.
          </p>
        </div>

        <select
          value={activeSystemId}
          onChange={(e) => setSelectedSystemId(e.target.value)}
          className="input-field w-auto min-w-[260px]"
        >
          {systems.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name} ({s.domain})
            </option>
          ))}
        </select>
      </div>

      <section className="ledger-card overflow-hidden">
        <table className="w-full text-left text-sm border-collapse">
          <thead>
            <tr className="border-b border-[#D5DAE1] bg-[#F3F5F7] text-xs font-medium text-[#52606D]">
              <th className="px-4 py-2.5">Rule</th>
              <th className="px-4 py-2.5">Category</th>
              <th className="px-4 py-2.5">Description</th>
              <th className="px-4 py-2.5">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#D5DAE1]">
            {isLoading ? (
              <tr>
                <td colSpan={4} className="px-4 py-8 text-center text-[#52606D]">
                  Loading rules...
                </td>
              </tr>
            ) : rules.length === 0 ? (
              <tr>
                <td colSpan={4} className="px-4 py-8 text-center text-[#52606D]">
                  No database rules configured for this model; default domain policy checks apply.
                </td>
              </tr>
            ) : (
              rules.map((r) => (
                <tr key={r.id}>
                  <td className="px-4 py-3 font-medium text-[#17202A]">{r.name}</td>
                  <td className="px-4 py-3 text-[#52606D]">{r.category}</td>
                  <td className="px-4 py-3 text-[#17202A]">{r.description || '—'}</td>
                  <td className="px-4 py-3 text-[#1F7A4D] font-medium">
                    {r.isActive ? 'Active' : 'Inactive'}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </section>

      {user?.role === 'ADMIN' && activeSystemId && (
        <section className="ledger-card p-5 space-y-4">
          <h3 className="text-sm font-semibold text-[#17202A]">Add governance rule</h3>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              createRuleMutation.mutate(newRule);
            }}
            className="grid grid-cols-1 md:grid-cols-3 gap-3"
          >
            <input
              type="text"
              required
              placeholder="Rule name"
              value={newRule.name}
              onChange={(e) => setNewRule({ ...newRule, name: e.target.value })}
              className="input-field"
            />
            <select
              value={newRule.category}
              onChange={(e) => setNewRule({ ...newRule, category: e.target.value })}
              className="input-field"
            >
              <option value="fairness">fairness</option>
              <option value="safety">safety</option>
              <option value="legal">legal</option>
              <option value="ethics">ethics</option>
            </select>
            <input
              type="text"
              placeholder="Description"
              value={newRule.description}
              onChange={(e) => setNewRule({ ...newRule, description: e.target.value })}
              className="input-field"
            />
            <div className="md:col-span-3">
              <button type="submit" disabled={createRuleMutation.isPending} className="btn-primary">
                {createRuleMutation.isPending ? 'Adding...' : 'Add rule'}
              </button>
            </div>
          </form>
        </section>
      )}
    </div>
  );
}
