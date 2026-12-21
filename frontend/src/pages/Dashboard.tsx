import { useQuery } from '@tanstack/react-query';
import { Link, useNavigate } from 'react-router-dom';
import { apiClient } from '../api/client';
import { ThresholdStrip, type TestPoint } from '../components/fairness/ThresholdStrip';
import { Badge } from '../components/ui/Badge';

interface DecisionRow {
  id: string;
  aiSystem?: { name?: string; domain?: string };
  outputDecision: string;
  modelProbability?: number;
  confidenceScore?: number;
  ethicalComplianceRate?: number;
  status: string;
  createdAt: string;
}

interface BenchmarksResponse {
  data?: {
    models?: {
      finance?: {
        cost_optimal_threshold?: number;
        test_points?: TestPoint[];
      };
    };
  };
}

export default function Dashboard() {
  const navigate = useNavigate();

  const { data: benchmarksData } = useQuery<BenchmarksResponse>({
    queryKey: ['analytics-benchmarks'],
    queryFn: () => apiClient('/analytics/benchmarks'),
  });

  const { data: decisionsData, isLoading: decisionsLoading } = useQuery<{
    data: DecisionRow[];
    meta: { total: number };
  }>({
    queryKey: ['recent-decisions'],
    queryFn: () => apiClient('/decisions?limit=10'),
  });

  const { data: summary } = useQuery<{
    totalDecisions: number;
    avgComplianceRate: number;
    activeFlags: number;
  }>({
    queryKey: ['analytics-summary'],
    queryFn: () => apiClient('/analytics/summary'),
  });

  const financeBench = benchmarksData?.data?.models?.finance;
  const testPoints = financeBench?.test_points || [];
  const costThresh = financeBench?.cost_optimal_threshold ?? 0.8;
  const recentDecisions = decisionsData?.data || [];

  return (
    <div className="space-y-6">
      {/* Top concise summary strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="ledger-panel p-4">
          <div className="text-xs text-[#52606D]">Audited decisions</div>
          <div className="text-xl font-semibold text-[#17202A] mt-1">
            {summary?.totalDecisions ?? '—'}
          </div>
        </div>
        <div className="ledger-panel p-4">
          <div className="text-xs text-[#52606D]">Rule compliance rate</div>
          <div className="text-xl font-semibold text-[#17202A] mt-1">
            {summary?.avgComplianceRate !== undefined
              ? `${(summary.avgComplianceRate * 100).toFixed(1)}%`
              : '—'}
          </div>
        </div>
        <div className="ledger-panel p-4 flex items-center justify-between">
          <div>
            <div className="text-xs text-[#52606D]">Flagged or blocked</div>
            <div className="text-xl font-semibold text-[#17202A] mt-1">
              {summary?.activeFlags ?? '—'}
            </div>
          </div>
          <Link to="/simulate" className="btn-primary text-sm">
            Test a case
          </Link>
        </div>
      </div>

      {/* Interactive Threshold Strip */}
      <ThresholdStrip
        testPoints={testPoints}
        initialThreshold={costThresh}
        costOptimalThreshold={costThresh}
      />

      {/* Plain Decisions Ledger Table */}
      <section className="ledger-card overflow-hidden">
        <div className="px-5 py-3.5 border-b border-[#D5DAE1] bg-[#F3F5F7] flex items-center justify-between">
          <div>
            <h2 className="text-base font-semibold text-[#17202A]">Recent decisions</h2>
            <p className="text-xs text-[#52606D]">Click any row to inspect why the result was produced.</p>
          </div>
          <Link to="/decisions" className="text-sm font-medium text-[#2447B3] hover:underline">
            All decisions
          </Link>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm border-collapse">
            <thead>
              <tr className="border-b border-[#D5DAE1] text-xs font-medium text-[#52606D] bg-[#FFFFFF]">
                <th className="px-4 py-2.5">ID</th>
                <th className="px-4 py-2.5">Model</th>
                <th className="px-4 py-2.5">Result</th>
                <th className="px-4 py-2.5">Compliance</th>
                <th className="px-4 py-2.5">Status</th>
                <th className="px-4 py-2.5">Recorded</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#D5DAE1]">
              {decisionsLoading ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-[#52606D]">
                    Loading decisions...
                  </td>
                </tr>
              ) : recentDecisions.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-[#52606D]">
                    No decisions recorded yet. Run <Link to="/simulate" className="text-[#2447B3] hover:underline">Test a case</Link> to log one.
                  </td>
                </tr>
              ) : (
                recentDecisions.map((dec) => (
                  <tr
                    key={dec.id}
                    onClick={() => navigate(`/decisions/${dec.id}`)}
                    className="hover:bg-[#F3F5F7] cursor-pointer transition-colors"
                  >
                    <td className="px-4 py-3 font-mono text-xs text-[#52606D]">
                      {dec.id.slice(0, 8)}
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-medium text-[#17202A]">{dec.aiSystem?.name || 'Model'}</div>
                      <div className="text-xs text-[#52606D]">{dec.aiSystem?.domain || '—'}</div>
                    </td>
                    <td className="px-4 py-3 text-[#17202A]">{dec.outputDecision}</td>
                    <td className="px-4 py-3 text-[#17202A]">
                      {dec.ethicalComplianceRate !== undefined
                        ? `${(dec.ethicalComplianceRate * 100).toFixed(0)}%`
                        : '—'}
                    </td>
                    <td className="px-4 py-3">
                      <Badge status={dec.status} />
                    </td>
                    <td className="px-4 py-3 text-xs text-[#52606D] whitespace-nowrap">
                      {new Date(dec.createdAt).toLocaleString()}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
