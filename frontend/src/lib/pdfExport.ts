import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';

interface PdfDoc extends jsPDF {
  lastAutoTable?: { finalY?: number };
}

interface DecisionPayload {
  id?: string;
  _id?: string;
  status: string;
  outputDecision?: string;
  confidenceScore: number;
  cognitiveConsistency?: number;
  transparencyIndex: number;
  ethicalComplianceRate: number;
  adaptationSpeed?: number;
  selfRepairEfficiency?: number | null;
  disparityReduction?: number | null;
  createdAt?: string;
  aiSystem?: { name?: string; domain?: string };
  reasoningTrace?: Array<{
    stepNumber: number;
    layer: string;
    description: string;
    confidence: number;
    durationMs?: number;
    isInterpretable?: boolean;
  }>;
  ethicsChecks?: Array<{
    rule?: { name?: string; category?: string };
    ruleName?: string;
    passed: boolean;
    reason?: string;
    details?: string;
  }>;
  biasFlags?: Array<{
    biasType?: string;
    feature?: string;
    severity?: string;
    description?: string;
    corrected?: boolean;
  }>;
}

interface BenchmarksPayload {
  models?: Record<
    string,
    {
      dataset_name?: string;
      algorithm?: string;
      sample_count?: number;
      accuracy?: number;
      precision?: number;
      recall?: number;
      f1_score?: number;
      roc_auc?: number;
      baseline_disparity_pct?: number | null;
      repaired_disparity_pct?: number | null;
      calibrated_thresholds?: { protected?: number; privileged?: number } | null;
    }
  >;
}

export const generateAuditReport = (
  decision: DecisionPayload,
  userEmail: string = 'Auditor',
  benchmarks?: BenchmarksPayload
) => {
  const doc = new jsPDF() as PdfDoc;
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const primaryColor: [number, number, number] = [23, 32, 42];
  const accentColor: [number, number, number] = [36, 71, 179];

  const formatReportDate = () => new Date().toLocaleString();
  const formatDecisionDate = (dateString?: string) =>
    dateString ? new Date(dateString).toLocaleString() : 'N/A';

  const addHeaderFooter = (pageNum: number, title: string) => {
    doc.setFillColor(primaryColor[0], primaryColor[1], primaryColor[2]);
    doc.rect(0, 0, pageWidth, 24, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFontSize(14);
    doc.setFont('helvetica', 'bold');
    doc.text('NEUROCLOAK', 14, 15);
    doc.setFontSize(10);
    doc.setFont('helvetica', 'normal');
    doc.text('Decision Audit Ledger', pageWidth - 14, 15, { align: 'right' });

    doc.setTextColor(primaryColor[0], primaryColor[1], primaryColor[2]);
    doc.setFontSize(18);
    doc.setFont('helvetica', 'bold');
    doc.text(title, 14, 42);

    doc.setDrawColor(213, 218, 225);
    doc.line(14, pageHeight - 15, pageWidth - 14, pageHeight - 15);
    doc.setFontSize(9);
    doc.setTextColor(120);
    doc.text(formatReportDate(), 14, pageHeight - 8);
    doc.text(`Page ${pageNum} of 5`, pageWidth - 14, pageHeight - 8, { align: 'right' });
  };

  // Page 1: Cover
  doc.setFillColor(primaryColor[0], primaryColor[1], primaryColor[2]);
  doc.rect(0, 0, pageWidth, pageHeight, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(28);
  doc.setFont('helvetica', 'bold');
  doc.text('NEUROCLOAK AUDIT REPORT', pageWidth / 2, 70, { align: 'center' });

  doc.setFillColor(255, 255, 255);
  doc.roundedRect(pageWidth / 2 - 85, 95, 170, 130, 3, 3, 'F');

  const disparityText =
    decision.disparityReduction !== null && decision.disparityReduction !== undefined
      ? `${Number(decision.disparityReduction) >= 0 ? '+' : ''}${Number(decision.disparityReduction).toFixed(2)}%`
      : 'N/A';

  const fields = [
    { label: 'DECISION ID', value: decision.id || decision._id || 'N/A' },
    { label: 'MODEL', value: decision.aiSystem?.name || 'N/A' },
    { label: 'DOMAIN', value: decision.aiSystem?.domain || 'N/A' },
    { label: 'STATUS', value: decision.status },
    { label: 'RECORDED AT', value: formatDecisionDate(decision.createdAt) },
    { label: 'CONFIDENCE', value: `${(decision.confidenceScore * 100).toFixed(1)}%` },
    { label: 'DISPARITY CHANGE', value: disparityText },
    { label: 'EXPORTED BY', value: userEmail },
  ];

  let y = 110;
  const leftX = pageWidth / 2 - 75;
  fields.forEach((f) => {
    doc.setTextColor(90);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.text(f.label, leftX, y);
    doc.setTextColor(primaryColor[0], primaryColor[1], primaryColor[2]);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.text(String(f.value), leftX, y + 5);
    y += 14;
  });

  // Page 2: Metrics
  doc.addPage();
  addHeaderFooter(2, 'Decision Metrics');

  const selfRepairValue =
    decision.selfRepairEfficiency !== null && decision.selfRepairEfficiency !== undefined
      ? `${(decision.selfRepairEfficiency * 100).toFixed(1)}%`
      : 'N/A';

  autoTable(doc, {
    startY: 52,
    head: [['Metric', 'Value', 'Meaning']],
    body: [
      [
        'Cognitive Consistency',
        decision.cognitiveConsistency !== undefined ? `${(decision.cognitiveConsistency * 100).toFixed(1)}%` : 'N/A',
        'Alignment between model output and rule checks',
      ],
      ['Transparency Index', `${(decision.transparencyIndex * 100).toFixed(1)}%`, 'Share of trace steps with recorded explanations'],
      ['Rule Compliance', `${(decision.ethicalComplianceRate * 100).toFixed(1)}%`, 'Share of evaluated policy rules passed'],
      ['Latency', decision.adaptationSpeed !== undefined ? `${Math.round(decision.adaptationSpeed)}ms` : 'N/A', 'Evaluation duration'],
      ['Calibration Status', selfRepairValue, 'Whether validation-tuned thresholds reduced held-out test disparity'],
    ],
    theme: 'grid',
    headStyles: { fillColor: primaryColor, textColor: 255, fontStyle: 'bold' },
    columnStyles: { 1: { fontStyle: 'bold', textColor: accentColor } },
  });

  const domainKey = (decision.aiSystem?.domain || '').toLowerCase();
  const benchmark = benchmarks?.models?.[domainKey];
  if (benchmark) {
    const benchY = (doc.lastAutoTable?.finalY || 120) + 12;
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(primaryColor[0], primaryColor[1], primaryColor[2]);
    doc.setFontSize(12);
    doc.text('Held-Out Test Benchmark', 14, benchY);

    autoTable(doc, {
      startY: benchY + 6,
      head: [['Dataset', 'Samples', 'Test Acc', 'Precision', 'Recall', 'F1', 'ROC-AUC']],
      body: [
        [
          benchmark.dataset_name || 'N/A',
          benchmark.sample_count ?? 'N/A',
          benchmark.accuracy !== undefined ? `${benchmark.accuracy}%` : 'N/A',
          benchmark.precision !== undefined ? `${benchmark.precision}%` : 'N/A',
          benchmark.recall !== undefined ? `${benchmark.recall}%` : 'N/A',
          benchmark.f1_score ?? 'N/A',
          benchmark.roc_auc ?? 'N/A',
        ],
      ],
      theme: 'grid',
      headStyles: { fillColor: primaryColor, textColor: 255, fontStyle: 'bold' },
    });
  }

  // Page 3: Reasoning Trace
  doc.addPage();
  addHeaderFooter(3, 'Reasoning Trace');
  const stepsList = [...(decision.reasoningTrace || [])].sort((a, b) => a.stepNumber - b.stepNumber);
  const traceBody = stepsList.map((s) => [
    s.stepNumber,
    s.layer,
    s.description,
    `${(s.confidence * 100).toFixed(1)}%`,
    s.isInterpretable ? 'Yes' : 'No',
  ]);

  autoTable(doc, {
    startY: 52,
    head: [['Step', 'Layer', 'Description', 'Confidence', 'Interpretable']],
    body: traceBody.length > 0 ? traceBody : [['-', '-', 'No reasoning steps recorded.', '-', '-']],
    theme: 'grid',
    headStyles: { fillColor: primaryColor, textColor: 255, fontStyle: 'bold' },
  });

  // Page 4: Policy Checks
  doc.addPage();
  addHeaderFooter(4, 'Policy Rule Checks');
  const checksBody =
    decision.ethicsChecks?.map((c) => [
      c.rule?.name || c.ruleName || 'Policy rule',
      c.rule?.category || 'general',
      c.passed ? 'PASS' : 'FAIL',
      c.reason || c.details || '—',
    ]) || [];

  autoTable(doc, {
    startY: 52,
    head: [['Rule', 'Category', 'Result', 'Reason']],
    body: checksBody.length > 0 ? checksBody : [['-', '-', '-', 'No policy checks recorded.']],
    theme: 'grid',
    headStyles: { fillColor: primaryColor, textColor: 255, fontStyle: 'bold' },
  });

  // Page 5: Cohort Flags
  doc.addPage();
  addHeaderFooter(5, 'Cohort & Bias Flags');
  const biasBody =
    decision.biasFlags?.map((b) => [
      b.biasType || b.feature || 'flag',
      b.severity || 'medium',
      b.description || '—',
      b.corrected ? 'Adjusted' : 'Unadjusted',
    ]) || [];

  autoTable(doc, {
    startY: 52,
    head: [['Type', 'Severity', 'Description', 'State']],
    body: biasBody.length > 0 ? biasBody : [['-', '-', 'No flags recorded for this decision.', '-']],
    theme: 'grid',
    headStyles: { fillColor: primaryColor, textColor: 255, fontStyle: 'bold' },
  });

  const filenameId = (decision.id || decision._id || 'audit').toString().slice(0, 8);
  doc.save(`neurocloak-audit-${filenameId}.pdf`);
};

export const generateAnalyticsPDFReport = (
  benchmarks: BenchmarksPayload,
  userEmail: string = 'Auditor'
) => {
  const doc = new jsPDF() as PdfDoc;
  const pageWidth = doc.internal.pageSize.getWidth();
  const primaryColor: [number, number, number] = [23, 32, 42];

  doc.setFillColor(primaryColor[0], primaryColor[1], primaryColor[2]);
  doc.rect(0, 0, pageWidth, 24, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(14);
  doc.setFont('helvetica', 'bold');
  doc.text('NEUROCLOAK', 14, 15);
  doc.setFontSize(10);
  doc.setFont('helvetica', 'normal');
  doc.text('Fairness & Benchmark Summary', pageWidth - 14, 15, { align: 'right' });

  doc.setTextColor(primaryColor[0], primaryColor[1], primaryColor[2]);
  doc.setFontSize(16);
  doc.setFont('helvetica', 'bold');
  doc.text('Model Evaluation Summary', 14, 40);

  doc.setFontSize(9);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(90);
  doc.text(`Generated by ${userEmail} on ${new Date().toLocaleDateString()}`, 14, 47);

  const models = benchmarks?.models || {};
  const tableData = Object.entries(models).map(([domainKey, m]) => {
    const thetaStr = m.calibrated_thresholds
      ? `prot=${m.calibrated_thresholds.protected}, priv=${m.calibrated_thresholds.privileged}`
      : 'N/A';
    return [
      domainKey,
      m.dataset_name || 'N/A',
      m.algorithm || 'N/A',
      m.accuracy !== undefined ? `${m.accuracy}%` : 'N/A',
      m.f1_score !== undefined ? `${m.f1_score}` : 'N/A',
      m.baseline_disparity_pct !== null && m.baseline_disparity_pct !== undefined
        ? `${m.baseline_disparity_pct}%`
        : 'N/A',
      m.repaired_disparity_pct !== null && m.repaired_disparity_pct !== undefined
        ? `${m.repaired_disparity_pct}%`
        : 'N/A',
      thetaStr,
    ];
  });

  autoTable(doc, {
    startY: 55,
    head: [['Domain', 'Dataset', 'Algorithm', 'Accuracy', 'F1', 'Baseline Disp.', 'Calibrated Disp.', 'Thresholds']],
    body: tableData.length > 0 ? tableData : [['N/A', 'No benchmark data loaded', '-', '-', '-', '-', '-', '-']],
    theme: 'grid',
    headStyles: { fillColor: primaryColor, textColor: 255, fontStyle: 'bold', fontSize: 8 },
    bodyStyles: { fontSize: 8 },
  });

  doc.save(`neurocloak-benchmarks-${new Date().toISOString().slice(0, 10)}.pdf`);
};
