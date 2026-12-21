/**
 * Dynamic CSV Export Engine for NeuroCloak
 * Generates RFC 4180 compliant CSV exports for live decision audits and analytics telemetry.
 */

export interface DecisionExportItem {
  id?: string;
  _id?: string;
  decisionId?: string;
  aiSystem?: {
    name?: string;
    domain?: string;
  };
  inputData?: Record<string, unknown>;
  prediction?: string | number | boolean;
  confidenceScore?: number;
  status?: string;
  ethicalComplianceRate?: number;
  biasFlags?: Array<{
    feature?: string;
    biasType?: string;
    severity?: string;
    description?: string;
  }>;
  createdAt?: string;
}

export interface BenchmarkModelExport {
  model_name?: string;
  dataset_name?: string;
  dataset?: string;
  test_sample_count?: number;
  accuracy?: number;
  precision?: number;
  recall?: number;
  f1_score?: number;
  roc_auc?: number;
  baseline_disparity_pct?: number | null;
  repaired_disparity_pct?: number | null;
  disparity_reduction_pct?: number | null;
  disparity_reduction_delta?: string;
  calibrated_threshold_theta?: number;
  calibrated_thresholds?: { protected?: number; privileged?: number } | null;
}

export interface BenchmarksExportPayload {
  models?: Record<string, BenchmarkModelExport>;
}

export function escapeCSV(val: unknown): string {
  if (val === null || val === undefined) return '""';
  let str = typeof val === 'object' ? JSON.stringify(val) : String(val);
  if (str.includes('"') || str.includes(',') || str.includes('\n') || str.includes('\r')) {
    str = str.replace(/"/g, '""');
    return `"${str}"`;
  }
  return `"${str}"`;
}

function triggerDownload(csvContent: string, filename: string): void {
  const blob = new Blob(['\uFEFF' + csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.setAttribute('href', url);
  link.setAttribute('download', filename);
  link.style.visibility = 'hidden';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function exportDecisionsToCSV(decisions: DecisionExportItem[], customFilename?: string): void {
  if (!decisions || decisions.length === 0) {
    alert('No decision records available to export.');
    return;
  }

  const headers = [
    'Decision ID',
    'AI System',
    'Domain',
    'Status',
    'Confidence Score',
    'Compliance Rate',
    'Bias Flags Count',
    'Flagged Features',
    'Input Payload',
    'Created At',
  ];

  const rows = decisions.map((d) => {
    const id = d.decisionId || d.id || d._id || 'N/A';
    const systemName = d.aiSystem?.name || 'N/A';
    const domain = d.aiSystem?.domain || 'N/A';
    const status = d.status || 'N/A';
    const confidence = d.confidenceScore !== undefined ? `${(d.confidenceScore * 100).toFixed(1)}%` : 'N/A';
    const compliance = d.ethicalComplianceRate !== undefined ? `${(d.ethicalComplianceRate * 100).toFixed(1)}%` : 'N/A';
    const biasCount = d.biasFlags ? d.biasFlags.length : 0;
    const flagged = d.biasFlags ? d.biasFlags.map((f) => f.feature || f.biasType).filter(Boolean).join('; ') : 'None';
    const inputPayload = d.inputData ? JSON.stringify(d.inputData) : '{}';
    const timestamp = d.createdAt ? new Date(d.createdAt).toISOString() : '';

    return [
      escapeCSV(id),
      escapeCSV(systemName),
      escapeCSV(domain),
      escapeCSV(status),
      escapeCSV(confidence),
      escapeCSV(compliance),
      escapeCSV(biasCount),
      escapeCSV(flagged),
      escapeCSV(inputPayload),
      escapeCSV(timestamp),
    ].join(',');
  });

  const csv = [headers.join(','), ...rows].join('\r\n');
  const filename = customFilename || `neurocloak-decisions-${new Date().toISOString().slice(0, 10)}.csv`;
  triggerDownload(csv, filename);
}

export function exportAnalyticsSummaryCSV(
  benchmarks: BenchmarksExportPayload,
  recentDecisions: DecisionExportItem[] = []
): void {
  const models = benchmarks?.models || {};
  const modelKeys = Object.keys(models);

  const headers = [
    'Model Domain',
    'Model Architecture',
    'Dataset Name',
    'Sample Count (N)',
    'Accuracy',
    'Precision',
    'Recall',
    'F1 Score',
    'ROC AUC',
    'Baseline Disparity',
    'Calibrated Disparity',
    'Disparity Delta',
    'Calibrated Threshold (Theta)',
  ];

  const rows: string[] = [];
  const fmtPct = (v: number | null | undefined) => (v !== null && v !== undefined ? `${v}%` : 'N/A');
  const fmtVal = (v: string | number | null | undefined) => (v !== null && v !== undefined ? v : 'N/A');

  modelKeys.forEach((key) => {
    const m = models[key];
    const thetaStr = m.calibrated_thresholds
      ? `prot=${m.calibrated_thresholds.protected}, priv=${m.calibrated_thresholds.privileged}`
      : fmtVal(m.calibrated_threshold_theta);
    const deltaStr =
      m.disparity_reduction_pct !== undefined && m.disparity_reduction_pct !== null
        ? `${m.disparity_reduction_pct >= 0 ? '+' : ''}${m.disparity_reduction_pct}%`
        : fmtVal(m.disparity_reduction_delta);
    rows.push(
      [
        escapeCSV(key.toUpperCase()),
        escapeCSV(m.model_name || 'N/A'),
        escapeCSV(m.dataset_name || m.dataset || 'N/A'),
        escapeCSV(fmtVal(m.test_sample_count)),
        escapeCSV(fmtPct(m.accuracy)),
        escapeCSV(fmtPct(m.precision)),
        escapeCSV(fmtPct(m.recall)),
        escapeCSV(fmtVal(m.f1_score)),
        escapeCSV(fmtVal(m.roc_auc)),
        escapeCSV(fmtPct(m.baseline_disparity_pct)),
        escapeCSV(fmtPct(m.repaired_disparity_pct)),
        escapeCSV(deltaStr),
        escapeCSV(thetaStr),
      ].join(',')
    );
  });

  const summaryHeader = '\r\n\r\n"--- RECENT TELEMETRY SAMPLE ---"\r\n';
  const decHeaders = ['ID', 'AI System', 'Status', 'Compliance', 'Date'].join(',');
  const decRows = recentDecisions.slice(0, 20).map((d) =>
    [
      escapeCSV(d.decisionId || d.id || d._id),
      escapeCSV(d.aiSystem?.name || 'N/A'),
      escapeCSV(d.status || 'N/A'),
      escapeCSV(d.ethicalComplianceRate !== undefined ? `${(d.ethicalComplianceRate * 100).toFixed(0)}%` : 'N/A'),
      escapeCSV(d.createdAt || ''),
    ].join(',')
  );

  const fullCsv = [headers.join(','), ...rows, summaryHeader, decHeaders, ...decRows].join('\r\n');
  triggerDownload(fullCsv, `neurocloak-compliance-analytics-${new Date().toISOString().slice(0, 10)}.csv`);
}
