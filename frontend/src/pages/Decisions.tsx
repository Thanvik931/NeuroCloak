import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { apiClient } from '../api/client';
import { Badge } from '../components/ui/Badge';
import { exportDecisionsToCSV } from '../lib/csvExport';
import { useAuthStore } from '../store/authStore';
import { ChevronLeft, ChevronRight, Download } from 'lucide-react';

interface SystemItem {
  id: string;
  name: string;
  domain: string;
}

interface DecisionItem {
  id: string;
  aiSystem?: SystemItem;
  outputDecision: string;
  ethicalComplianceRate: number;
  confidenceScore?: number;
  inputData?: Record<string, unknown>;
  biasFlags?: Array<{ feature?: string; biasType?: string; severity?: string; description?: string }>;
  status: string;
  createdAt: string;
}

export default function Decisions() {
  const [searchParams] = useSearchParams();
  const [page, setPage] = useState(1);
  const [systemFilter, setSystemFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>(searchParams.get('status') || 'ALL');
  const [searchQuery, setSearchQuery] = useState(searchParams.get('search') || '');

  const { user } = useAuthStore();
  const queryClient = useQueryClient();
  const navigate = useNavigate();

  const { data: systemsData } = useQuery<{ data: SystemItem[] }>({
    queryKey: ['systems'],
    queryFn: () => apiClient('/systems'),
  });
  const systems = systemsData?.data || [];

  const { data: decData, isLoading } = useQuery<{
    data: DecisionItem[];
    meta: { totalPages: number; total: number };
  }>({
    queryKey: ['decisions', page, systemFilter, statusFilter],
    queryFn: () => {
      let url = `/decisions?page=${page}&limit=15`;
      if (systemFilter) url += `&aiSystemId=${systemFilter}`;
      if (statusFilter !== 'ALL') url += `&status=${statusFilter}`;
      return apiClient(url);
    },
  });

  const flagMutation = useMutation({
    mutationFn: (id: string) => apiClient(`/decisions/${id}/flag`, { method: 'PATCH' }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['decisions'] });
      queryClient.invalidateQueries({ queryKey: ['recent-decisions'] });
      queryClient.invalidateQueries({ queryKey: ['analytics-summary'] });
    },
  });

  const rawDecisions = decData?.data || [];
  const meta = decData?.meta || { totalPages: 1, total: 0 };

  const decisions = rawDecisions.filter((d) => {
    if (!searchQuery) return true;
    const q = searchQuery.toLowerCase();
    return (
      d.id.toLowerCase().includes(q) ||
      d.outputDecision.toLowerCase().includes(q) ||
      (d.aiSystem?.name || '').toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-[#17202A]">Decisions</h2>
          <p className="text-sm text-[#52606D]">
            {meta.total} recorded audit entries. Click any row to open Why this result.
          </p>
        </div>

        <button
          type="button"
          onClick={() => exportDecisionsToCSV(decisions)}
          disabled={decisions.length === 0}
          className="btn-secondary text-sm"
        >
          <Download className="w-4 h-4" />
          <span>Export CSV</span>
        </button>
      </div>

      {/* Filters */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
        <div className="md:col-span-5">
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Filter by ID, model, or verdict..."
            className="input-field"
          />
        </div>
        <div className="md:col-span-4">
          <select
            value={systemFilter}
            onChange={(e) => {
              setSystemFilter(e.target.value);
              setPage(1);
            }}
            className="input-field"
          >
            <option value="">All models</option>
            {systems.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name} ({s.domain})
              </option>
            ))}
          </select>
        </div>
        <div className="md:col-span-3 flex border border-[#D5DAE1] rounded bg-[#F3F5F7] p-0.5">
          {['ALL', 'APPROVED', 'FLAGGED', 'BLOCKED'].map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => {
                setStatusFilter(st);
                setPage(1);
              }}
              className={`flex-1 py-1.5 rounded text-xs font-medium transition-colors ${
                statusFilter === st
                  ? 'bg-[#FFFFFF] text-[#2447B3] border border-[#D5DAE1]'
                  : 'text-[#52606D] hover:text-[#17202A]'
              }`}
            >
              {st === 'ALL' ? 'All' : st.charAt(0) + st.slice(1).toLowerCase()}
            </button>
          ))}
        </div>
      </div>

      {/* Table */}
      <div className="ledger-card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm border-collapse">
            <thead>
              <tr className="border-b border-[#D5DAE1] bg-[#F3F5F7] text-xs font-medium text-[#52606D]">
                <th className="px-4 py-2.5">ID</th>
                <th className="px-4 py-2.5">Model</th>
                <th className="px-4 py-2.5">Result</th>
                <th className="px-4 py-2.5">Compliance</th>
                <th className="px-4 py-2.5">Status</th>
                <th className="px-4 py-2.5">Recorded</th>
                <th className="px-4 py-2.5 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#D5DAE1]">
              {isLoading ? (
                <tr>
                  <td colSpan={7} className="px-4 py-10 text-center text-[#52606D]">
                    Loading decisions...
                  </td>
                </tr>
              ) : decisions.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-10 text-center text-[#52606D]">
                    No decisions match the current filter.
                  </td>
                </tr>
              ) : (
                decisions.map((d) => (
                  <tr
                    key={d.id}
                    onClick={() => navigate(`/decisions/${d.id}`)}
                    className="hover:bg-[#F3F5F7] cursor-pointer transition-colors"
                  >
                    <td className="px-4 py-3 font-mono text-xs text-[#52606D]">
                      {d.id.slice(0, 8)}
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-medium text-[#17202A]">{d.aiSystem?.name || 'Model'}</div>
                      <div className="text-xs text-[#52606D]">{d.aiSystem?.domain || '—'}</div>
                    </td>
                    <td className="px-4 py-3 text-[#17202A] max-w-xs truncate">
                      {d.outputDecision}
                    </td>
                    <td className="px-4 py-3 text-[#17202A]">
                      {(d.ethicalComplianceRate * 100).toFixed(0)}%
                    </td>
                    <td className="px-4 py-3">
                      <Badge status={d.status} />
                    </td>
                    <td className="px-4 py-3 text-xs text-[#52606D] whitespace-nowrap">
                      {new Date(d.createdAt).toLocaleString()}
                    </td>
                    <td className="px-4 py-3 text-right" onClick={(e) => e.stopPropagation()}>
                      <div className="inline-flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => navigate(`/decisions/${d.id}`)}
                          className="text-xs font-medium text-[#2447B3] hover:underline"
                        >
                          Why this result
                        </button>
                        {(user?.role === 'ADMIN' || user?.role === 'AUDITOR') && d.status !== 'FLAGGED' && (
                          <button
                            type="button"
                            onClick={() => {
                              if (confirm('Flag this decision for auditor review?')) {
                                flagMutation.mutate(d.id);
                              }
                            }}
                            className="text-xs font-medium text-[#A66300] hover:underline"
                          >
                            Flag
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <div className="px-4 py-3 border-t border-[#D5DAE1] bg-[#F3F5F7] flex items-center justify-between text-xs text-[#52606D]">
          <span>
            Page {page} of {Math.max(1, meta.totalPages)} ({meta.total} total)
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              disabled={page === 1}
              className="btn-secondary py-1 px-2.5 text-xs"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
              <span>Previous</span>
            </button>
            <button
              type="button"
              onClick={() => setPage((p) => Math.min(meta.totalPages, p + 1))}
              disabled={page >= meta.totalPages}
              className="btn-secondary py-1 px-2.5 text-xs"
            >
              <span>Next</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
