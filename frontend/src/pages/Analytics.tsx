import { useQuery } from '@tanstack/react-query';
import { apiClient } from '../api/client';
import { ThresholdStrip, type TestPoint } from '../components/fairness/ThresholdStrip';
import { exportAnalyticsSummaryCSV } from '../lib/csvExport';
import { FileSpreadsheet, FileText } from 'lucide-react';

interface GroupStat {
  n: number;
  approval_rate_pct: number;
  approval_ci_95: [number, number];
  tpr_pct: number;
  tpr_ci_95: [number, number];
  fpr_pct: number;
  fpr_ci_95: [number, number];
}

interface ModelBenchmark {
  domain: string;
  model_name: string;
  algorithm: string;
  dataset_name: string;
  positive_class: string;
  is_synthetic: boolean;
  fairness_applicable: boolean;
  fairness_note?: string;
  sample_count: number;
  test_sample_count: number;
  accuracy: number;
  cost_threshold_accuracy?: number;
  roc_auc: number;
  brier_score?: number;
  cost_optimal_threshold?: number;
  total_cost_at_050?: number;
  total_cost_at_cost_threshold?: number;
  protected_attribute?: string | null;
  baseline_disparity_pct?: number | null;
  repaired_disparity_pct?: number | null;
  disparity_reduction_pct?: number | null;
  mcnemar_p_value?: number | null;
  is_statistically_significant?: boolean | null;
  group_fairness_at_cost_threshold?: Record<string, GroupStat>;
  test_points?: TestPoint[];
}

export default function Analytics() {
  const { data: liveBenchmarks, isLoading } = useQuery<{
    data?: {
      generated_at?: string;
      models?: Record<string, ModelBenchmark>;
    };
  }>({
    queryKey: ['analytics-benchmarks'],
    queryFn: () => apiClient('/analytics/benchmarks'),
  });

  const benchmarkData = liveBenchmarks?.data;
  const models = benchmarkData?.models || {};
  const fin = models.finance;

  const handlePdfExport = async () => {
    if (!benchmarkData) return;
    const { generateAnalyticsPDFReport } = await import('../lib/pdfExport');
    generateAnalyticsPDFReport(benchmarkData);
  };

  return (
    <div className="space-y-6 pb-10">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-[#17202A]">Fairness & benchmark evaluation</h2>
          <p className="text-sm text-[#52606D]">
            Held-out 20% test set evaluation with out-of-fold 5:1 cost-weighted threshold selection.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => benchmarkData && exportAnalyticsSummaryCSV(benchmarkData, [])}
            disabled={!benchmarkData}
            className="btn-secondary text-sm"
          >
            <FileSpreadsheet className="w-4 h-4" />
            <span>Export CSV</span>
          </button>
          <button
            type="button"
            onClick={handlePdfExport}
            disabled={!benchmarkData}
            className="btn-primary text-sm"
          >
            <FileText className="w-4 h-4" />
            <span>Export PDF</span>
          </button>
        </div>
      </div>

      {/* Threshold Strip */}
      <ThresholdStrip
        testPoints={fin?.test_points || []}
        initialThreshold={fin?.cost_optimal_threshold ?? 0.8}
        costOptimalThreshold={fin?.cost_optimal_threshold ?? 0.8}
      />

      {/* Per-Group Fairness Breakdown with 95% Wilson CIs */}
      {fin?.group_fairness_at_cost_threshold && (
        <section className="ledger-card overflow-hidden">
          <div className="px-5 py-3 border-b border-[#D5DAE1] bg-[#F3F5F7]">
            <h3 className="text-sm font-semibold text-[#17202A]">
              German credit subgroup audit at threshold {fin.cost_optimal_threshold?.toFixed(2)} (95% Wilson CIs)
            </h3>
            <p className="text-xs text-[#52606D]">
              Age, sex, and foreign-worker fields are excluded from model inputs and used only to audit outcomes. Small subgroups (e.g. under 25, n={fin.group_fairness_at_cost_threshold.age_lt_25?.n ?? '—'}) have wide intervals.
            </p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm border-collapse">
              <thead>
                <tr className="border-b border-[#D5DAE1] text-xs font-medium text-[#52606D]">
                  <th className="px-4 py-2.5">Subgroup</th>
                  <th className="px-4 py-2.5">n</th>
                  <th className="px-4 py-2.5">Approval rate (95% CI)</th>
                  <th className="px-4 py-2.5">True positive rate (95% CI)</th>
                  <th className="px-4 py-2.5">False positive rate (95% CI)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#D5DAE1]">
                {Object.entries(fin.group_fairness_at_cost_threshold).map(([key, g]) => (
                  <tr key={key}>
                    <td className="px-4 py-3 font-medium text-[#17202A]">
                      {key.replace('age_lt_', 'Under ').replace('age_ge_', 'Age ≥ ')}
                    </td>
                    <td className="px-4 py-3 text-[#17202A]">{g.n}</td>
                    <td className="px-4 py-3 text-[#17202A]">
                      {g.approval_rate_pct}% ({g.approval_ci_95[0]}%–{g.approval_ci_95[1]}%)
                    </td>
                    <td className="px-4 py-3 text-[#17202A]">
                      {g.tpr_pct}% ({g.tpr_ci_95[0]}%–{g.tpr_ci_95[1]}%)
                    </td>
                    <td className="px-4 py-3 text-[#17202A]">
                      {g.fpr_pct}% ({g.fpr_ci_95[0]}%–{g.fpr_ci_95[1]}%)
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Evaluated Models Summary Table */}
      <section className="ledger-card overflow-hidden">
        <div className="px-5 py-3 border-b border-[#D5DAE1] bg-[#F3F5F7]">
          <h3 className="text-sm font-semibold text-[#17202A]">Evaluated domain models</h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm border-collapse">
            <thead>
              <tr className="border-b border-[#D5DAE1] text-xs font-medium text-[#52606D]">
                <th className="px-4 py-2.5">Domain / Dataset</th>
                <th className="px-4 py-2.5">Algorithm</th>
                <th className="px-4 py-2.5">Positive class</th>
                <th className="px-4 py-2.5">Accuracy</th>
                <th className="px-4 py-2.5">ROC-AUC</th>
                <th className="px-4 py-2.5">Disparity</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#D5DAE1]">
              {isLoading ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-[#52606D]">
                    Loading benchmark results...
                  </td>
                </tr>
              ) : (
                Object.entries(models).map(([key, m]) => (
                  <tr key={key}>
                    <td className="px-4 py-3">
                      <div className="font-medium text-[#17202A]">
                        {m.dataset_name}{' '}
                        {m.is_synthetic && (
                          <span className="ml-1.5 text-xs px-1.5 py-0.5 rounded bg-[#A66300]/10 text-[#A66300] border border-[#A66300]/30">
                            Synthetic
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-[#52606D]">
                        N={m.sample_count} (test n={m.test_sample_count})
                      </div>
                    </td>
                    <td className="px-4 py-3 text-[#17202A]">{m.algorithm}</td>
                    <td className="px-4 py-3 text-xs text-[#52606D]">{m.positive_class}</td>
                    <td className="px-4 py-3 text-[#17202A]">
                      {m.cost_threshold_accuracy !== undefined
                        ? `${m.cost_threshold_accuracy}% (@${m.cost_optimal_threshold})`
                        : `${m.accuracy}%`}
                    </td>
                    <td className="px-4 py-3 text-[#17202A]">{m.roc_auc}</td>
                    <td className="px-4 py-3 text-[#17202A]">
                      {m.fairness_applicable
                        ? `${m.repaired_disparity_pct}%`
                        : 'N/A (no demographic field)'}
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
