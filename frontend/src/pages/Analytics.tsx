import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { apiClient } from '../api/client';
import EmbeddedChart from '../components/dashboard/EmbeddedChart';
import {
  ShieldAlert,
  Zap,
  Globe,
  BarChart3,
  PieChart,
  Activity,
  Clock,
  Sparkles,
  FileSpreadsheet,
  FileText,
  CheckCircle2,
  Scale,
  Database
} from 'lucide-react';
import { exportAnalyticsSummaryCSV } from '../lib/csvExport';
import { generateAnalyticsPDFReport } from '../lib/pdfExport';

export default function Analytics() {
  const [timeframe, setTimeframe] = useState<'7d' | '30d' | '90d' | 'all'>('30d');

  const { data: summary } = useQuery({
    queryKey: ['analytics-summary'],
    queryFn: () => apiClient('/analytics/summary')
  });

  const { data: liveBenchmarks, isLoading: benchmarksLoading } = useQuery({
    queryKey: ['analytics-benchmarks'],
    queryFn: () => apiClient('/analytics/benchmarks')
  });

  const benchmarkData = liveBenchmarks?.data;
  const models = benchmarkData?.models || {};
  const fin = models.finance;
  const hc = models.healthcare;
  const ind = models.industrial;

  const fmtPct = (v: any) => (v !== null && v !== undefined ? `${v}%` : '—');
  const fmtDelta = (v: any) =>
    v !== null && v !== undefined ? `${Number(v) >= 0 ? '+' : ''}${Number(v).toFixed(2)}%` : 'N/A';

  return (
    <div className="space-y-8 animate-in slide-in-from-bottom-4 duration-500 pb-8 font-sans">

      {/* Header & Export Bar */}
      <div className="p-6 rounded-2xl bg-gradient-to-r from-slate-900 via-slate-900 to-slate-950/80 border border-slate-800 flex flex-col md:flex-row items-start md:items-center justify-between gap-4 shadow-xl">
        <div>
          <div className="flex items-center space-x-2 text-primary font-bold text-xs uppercase tracking-wider mb-1">
            <Sparkles className="w-4 h-4" />
            <span>Executive Analytics &amp; Empirical Metrics</span>
          </div>
          <h1 className="text-2xl font-black text-white tracking-tight">System Compliance &amp; Fairness Dashboard</h1>
          <p className="text-slate-400 text-xs mt-0.5 max-w-xl">
            Metrics loaded directly from the canonical held-out evaluation benchmark with validation-only threshold tuning.
          </p>
        </div>

        {/* Timeframe & Export Controls */}
        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <div className="flex bg-slate-950 p-1 rounded-xl border border-slate-800">
            {[
              { id: '7d', label: '7D' },
              { id: '30d', label: '30D' },
              { id: '90d', label: '90D' },
              { id: 'all', label: 'ALL' }
            ].map(t => (
              <button
                key={t.id}
                onClick={() => setTimeframe(t.id as any)}
                className={`px-3 py-1.5 rounded-lg text-[10px] font-bold uppercase tracking-wider transition-all ${timeframe === t.id ? 'bg-primary text-white shadow-md' : 'text-slate-400 hover:text-white'}`}
              >
                {t.label}
              </button>
            ))}
          </div>

          <button
            onClick={() => benchmarkData && exportAnalyticsSummaryCSV(benchmarkData, summary?.recentDecisions || [])}
            disabled={!benchmarkData}
            className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-xs font-bold transition-all shadow-lg flex items-center space-x-2"
          >
            <FileSpreadsheet className="w-4 h-4" />
            <span>Export CSV</span>
          </button>

          <button
            onClick={() => benchmarkData && generateAnalyticsPDFReport(benchmarkData)}
            disabled={!benchmarkData}
            className="px-4 py-2 rounded-xl bg-cyan-600 hover:bg-cyan-500 disabled:opacity-50 text-white text-xs font-bold transition-all shadow-lg flex items-center space-x-2"
          >
            <FileText className="w-4 h-4" />
            <span>Executive PDF</span>
          </button>
        </div>
      </div>

      {/* Verified Empirical Benchmark Metrics Banner */}
      <div className="p-6 rounded-2xl bg-slate-900 border border-slate-800 grid grid-cols-1 md:grid-cols-4 gap-6 shadow-lg">
        <div className="space-y-1">
          <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">UCI German Credit Disparity</span>
          <div className="text-2xl font-black text-white font-mono flex items-center gap-2">
            <span>{fin ? `${fin.baseline_disparity_pct}% → ${fin.repaired_disparity_pct}%` : '—'}</span>
          </div>
          <span className={`text-xs font-bold block ${fin && fin.disparity_reduction_pct > 0 ? 'text-emerald-400' : 'text-amber-400'}`}>
            {fin ? `${fmtDelta(fin.disparity_reduction_pct)} Test Disparity Change` : (benchmarksLoading ? 'Loading...' : 'Unavailable')}
          </span>
        </div>

        <div className="space-y-1">
          <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Credit Model Test Accuracy</span>
          <div className="text-2xl font-black text-white font-mono">
            {fmtPct(fin?.accuracy)} <span className="text-xs text-slate-400 font-normal">(F1 = {fin?.f1_score ?? '—'})</span>
          </div>
          <span className="text-xs text-slate-400 font-medium block">
            {fin ? `${fin.dataset_name} (N=${fin.sample_count})` : '—'}
          </span>
        </div>

        <div className="space-y-1">
          <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Clinical Triage Accuracy</span>
          <div className="text-2xl font-black text-white font-mono">
            {fmtPct(hc?.accuracy)} <span className="text-xs text-slate-400 font-normal">(AUC = {hc?.roc_auc ?? '—'})</span>
          </div>
          <span className="text-xs text-cyan-400 font-bold block">
            {hc ? `Synthetic Dataset (N=${hc.sample_count})` : '—'}
          </span>
        </div>

        <div className="space-y-1">
          <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Sensor Telemetry Accuracy</span>
          <div className="text-2xl font-black text-white font-mono">
            {fmtPct(ind?.accuracy)}
          </div>
          <span className="text-xs text-amber-400 font-bold block">
            {ind ? `Synthetic Rule-Generated (N=${ind.sample_count})` : '—'}
          </span>
        </div>
      </div>

      {/* Evaluated Models Table */}
      <div className="glass-panel p-6 rounded-2xl border border-slate-800 bg-slate-900/80 shadow-xl space-y-4">
        <div className="flex items-center justify-between border-b border-slate-800 pb-3">
          <div className="flex items-center gap-2">
            <Scale className="w-5 h-5 text-cyan-400" />
            <h2 className="text-sm font-bold text-white uppercase tracking-wider">
              Evaluated Domain Models (Held-Out 20% Test Splits)
            </h2>
          </div>
          <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-slate-800 text-slate-300 border border-slate-700 flex items-center gap-1">
            <CheckCircle2 className="w-3 h-3" /> {benchmarkData?.status || 'Loading'}
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="bg-slate-950/80 border-b border-slate-800 text-slate-400 uppercase font-mono text-[10px] tracking-wider">
                <th className="px-4 py-3">Dataset</th>
                <th className="px-4 py-3">Sample Count</th>
                <th className="px-4 py-3">Algorithm</th>
                <th className="px-4 py-3">Test Acc</th>
                <th className="px-4 py-3">Protected Attribute</th>
                <th className="px-4 py-3">Baseline → Repaired Gap</th>
                <th className="px-4 py-3">Disparity Change</th>
                <th className="px-4 py-3">McNemar p-Value</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60 font-sans text-slate-300">
              {Object.entries(models).map(([key, m]: [string, any]) => (
                <tr key={key} className="hover:bg-slate-800/30 transition-colors">
                  <td className="px-4 py-3 font-bold text-white flex items-center gap-2">
                    <Database className="w-3.5 h-3.5 text-cyan-400" />
                    <span>{m.dataset_name}</span>
                    {m.is_synthetic && (
                      <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-300 border border-amber-500/30">
                        SYNTHETIC
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-3 font-mono">{m.sample_count}</td>
                  <td className="px-4 py-3 font-mono text-cyan-400">{m.algorithm}</td>
                  <td className="px-4 py-3 font-mono font-bold text-emerald-400">{fmtPct(m.accuracy)}</td>
                  <td className="px-4 py-3 text-slate-400">{m.protected_attribute || 'None (Sensor telemetry)'}</td>
                  <td className="px-4 py-3 font-mono">
                    {m.fairness_applicable ? `${m.baseline_disparity_pct}% → ${m.repaired_disparity_pct}%` : 'N/A'}
                  </td>
                  <td className={`px-4 py-3 font-mono font-bold ${m.disparity_reduction_pct > 0 ? 'text-emerald-400' : 'text-amber-400'}`}>
                    {m.fairness_applicable ? fmtDelta(m.disparity_reduction_pct) : 'N/A'}
                  </td>
                  <td className="px-4 py-3 font-mono text-slate-400">
                    {m.mcnemar_p_value !== null && m.mcnemar_p_value !== undefined
                      ? `p = ${m.mcnemar_p_value} (${m.is_statistically_significant ? 'Sig.' : 'Not sig.'})`
                      : 'N/A'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Primary KPI Row */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <div className="glass-panel p-6 shadow-xl border-t-4 border-t-emerald-500 bg-slate-900/60">
          <div className="flex items-center gap-3 text-slate-400 mb-2">
            <ShieldAlert className="w-5 h-5 text-emerald-400" />
            <span className="text-xs uppercase tracking-wider font-bold">Safety Compliance Score</span>
          </div>
          <p className="text-3xl font-mono font-black text-white mt-4">
            {summary?.avgComplianceRate !== undefined ? (summary.avgComplianceRate * 100).toFixed(1) : '—'}
            <span className="text-lg text-slate-500">%</span>
          </p>
          <p className="text-xs text-slate-400 mt-2">Overall platform compliance matrix</p>
        </div>

        <div className="glass-panel p-6 shadow-xl border-t-4 border-t-primary bg-slate-900/60">
          <div className="flex items-center gap-3 text-slate-400 mb-2">
            <Zap className="w-5 h-5 text-primary" />
            <span className="text-xs uppercase tracking-wider font-bold">Interpretability Fidelity</span>
          </div>
          <p className="text-3xl font-mono font-black text-white mt-4">
            {summary?.avgTransparencyIndex !== undefined ? (summary.avgTransparencyIndex * 100).toFixed(1) : '—'}
            <span className="text-lg text-slate-500">%</span>
          </p>
          <p className="text-xs text-slate-400 mt-2">Mean reasoning trace interpretability</p>
        </div>

        <div className="glass-panel p-6 shadow-xl border-t-4 border-t-blue-500 bg-slate-900/60">
          <div className="flex items-center gap-3 text-slate-400 mb-2">
            <Clock className="w-5 h-5 text-blue-400" />
            <span className="text-xs uppercase tracking-wider font-bold">Total Audited Decisions</span>
          </div>
          <p className="text-3xl font-mono font-black text-white mt-4">
            {summary?.totalDecisions ?? '—'}
          </p>
          <p className="text-xs text-slate-400 mt-2">Logged decisions in active workspace</p>
        </div>
      </div>

      {/* Heatmap & Trends */}
      <div className="space-y-4">
        <div className="flex items-center gap-2 text-emerald-400">
          <Activity className="w-5 h-5" />
          <h2 className="text-lg font-bold text-white tracking-tight">Global Compliance Heatmap</h2>
        </div>
        <div className="grid grid-cols-1 gap-6">
          <EmbeddedChart
            baseUrl="https://charts.mongodb.com/charts-project-0-hdpyqif"
            chartId="5a410fc6-58e7-4d76-aa55-d84cc57c3d37"
            height="350px"
            title="System Health & Ethical Compliance Heatmap"
          />
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
        <div className="flex flex-col gap-4">
          <div className="flex items-center gap-2 text-primary">
            <BarChart3 className="w-5 h-5" />
            <h2 className="text-lg font-bold text-white tracking-tight">Compliance Timeseries ({timeframe.toUpperCase()})</h2>
          </div>
          <EmbeddedChart
            baseUrl="https://charts.mongodb.com/charts-project-0-hdpyqif"
            chartId="39f78fc4-994c-48d4-895f-cd300f276115"
            height="450px"
            title="Pass Rate Trends"
          />
        </div>

        <div className="flex flex-col gap-4">
          <div className="flex items-center gap-2 text-cyan-400">
            <PieChart className="w-5 h-5" />
            <h2 className="text-lg font-bold text-white tracking-tight">Bias Distribution</h2>
          </div>
          <EmbeddedChart
            baseUrl="https://charts.mongodb.com/charts-project-0-hdpyqif"
            chartId="b5c92381-0433-400a-a359-84017dfdb66c"
            height="450px"
            title="Statistical Bias Types (Donut Chart)"
          />
        </div>
      </div>

      <div className="p-4 bg-blue-500/5 rounded-xl border border-blue-500/20">
        <p className="text-xs text-slate-400 italic flex items-center gap-2">
          <Globe className="w-4 h-4 text-primary shrink-0" />
          <span>Visualizations reflect held-out test evaluations generated by train_and_seed_real_models.py.</span>
        </p>
      </div>

    </div>
  );
}
