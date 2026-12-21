import { useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { apiClient } from '../api/client';
import { useAuthStore } from '../store/authStore';
import { ArrowLeft, Download, Sparkles, RefreshCw } from 'lucide-react';
import { Badge } from '../components/ui/Badge';
import { MarkdownContent } from '../components/chat/MarkdownContent';

interface TraceStep {
  id?: string;
  stepNumber: number;
  layer: string;
  description: string;
  inputValue?: string;
  outputValue?: string;
  confidence: number;
}

interface EthicsCheck {
  id?: string;
  passed: boolean;
  reason?: string;
  rule?: { name?: string; category?: string };
}

interface BiasFlag {
  id?: string;
  biasType: string;
  severity: string;
  description: string;
  corrected?: boolean;
  correctionNote?: string | null;
}

interface DecisionRecord {
  id: string;
  status: string;
  outputDecision: string;
  confidenceScore: number;
  ethicalComplianceRate: number;
  transparencyIndex: number;
  disparityReduction?: number;
  inputData?: Record<string, unknown>;
  aiSystem?: { name?: string; domain?: string };
  reasoningTrace?: TraceStep[];
  ethicsChecks?: EthicsCheck[];
  biasFlags?: BiasFlag[];
  createdAt: string;
}

export default function DecisionDetail() {
  const { id } = useParams();
  const { user } = useAuthStore();
  const [isAuditing, setIsAuditing] = useState(false);
  const [auditReport, setAuditReport] = useState<string | null>(null);

  const { data: decision, isLoading } = useQuery<DecisionRecord>({
    queryKey: ['decision', id],
    queryFn: () => apiClient(`/decisions/${id}`),
  });

  const handleAuditWithAI = async () => {
    if (!id || isAuditing) return;
    setIsAuditing(true);
    try {
      const res = await apiClient(`/decisions/${id}/verify`, { method: 'POST' });
      setAuditReport(res.explanation || res.data?.commentary || 'Audit complete.');
    } catch {
      setAuditReport('Unable to reach the audit verification endpoint.');
    } finally {
      setIsAuditing(false);
    }
  };

  const handleExportPdf = async () => {
    if (!decision) return;
    const { generateAuditReport } = await import('../lib/pdfExport');
    const benchmarks = await apiClient('/analytics/benchmarks').catch(() => null);
    generateAuditReport(decision, user?.email || 'Auditor', benchmarks?.data);
  };

  if (isLoading) {
    return <div className="p-8 text-center text-sm text-[#52606D]">Loading decision record...</div>;
  }
  if (!decision) {
    return <div className="p-8 text-center text-sm text-[#52606D]">Decision record not found.</div>;
  }

  const steps = [...(decision.reasoningTrace || [])].sort((a, b) => a.stepNumber - b.stepNumber);

  return (
    <div className="space-y-6 pb-10">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <Link to="/decisions" className="inline-flex items-center gap-1.5 text-sm text-[#2447B3] hover:underline mb-2">
            <ArrowLeft className="w-4 h-4" />
            <span>Back to Decisions</span>
          </Link>
          <div className="flex flex-wrap items-center gap-3">
            <h2 className="text-xl font-semibold text-[#17202A]">Why this result</h2>
            <Badge status={decision.status} />
            <span className="font-mono text-xs text-[#52606D] bg-[#F3F5F7] border border-[#D5DAE1] px-2 py-0.5 rounded">
              {decision.id}
            </span>
          </div>
          <p className="text-sm text-[#52606D] mt-1">
            Model: <span className="text-[#17202A] font-medium">{decision.aiSystem?.name || 'Unknown'}</span> ({decision.aiSystem?.domain || '—'}) · Recorded {new Date(decision.createdAt).toLocaleString()}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button type="button" onClick={handleAuditWithAI} disabled={isAuditing} className="btn-secondary text-sm">
            {isAuditing ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
            <span>{isAuditing ? 'Generating...' : 'Narrative summary'}</span>
          </button>
          <button type="button" onClick={handleExportPdf} className="btn-primary text-sm">
            <Download className="w-4 h-4" />
            <span>Export PDF</span>
          </button>
        </div>
      </div>

      {/* Verdict Summary */}
      <div className="ledger-panel p-5 grid grid-cols-1 sm:grid-cols-4 gap-4">
        <div>
          <div className="text-xs text-[#52606D]">Outcome</div>
          <div className="text-base font-semibold text-[#17202A] mt-0.5">{decision.outputDecision}</div>
        </div>
        <div>
          <div className="text-xs text-[#52606D]">Confidence</div>
          <div className="text-base font-semibold text-[#17202A] mt-0.5">
            {(decision.confidenceScore * 100).toFixed(1)}%
          </div>
        </div>
        <div>
          <div className="text-xs text-[#52606D]">Rule compliance</div>
          <div className="text-base font-semibold text-[#17202A] mt-0.5">
            {(decision.ethicalComplianceRate * 100).toFixed(0)}%
          </div>
        </div>
        <div>
          <div className="text-xs text-[#52606D]">Held-out benchmark disparity (static)</div>
          <div className="text-base font-semibold text-[#17202A] mt-0.5">
            {decision.disparityReduction !== undefined && decision.disparityReduction !== null
              ? `${decision.disparityReduction >= 0 ? '+' : ''}${decision.disparityReduction.toFixed(2)}%`
              : '—'}
          </div>
        </div>
      </div>

      {auditReport && (
        <div className="ledger-card p-5 space-y-2">
          <div className="flex items-center justify-between border-b border-[#D5DAE1] pb-2">
            <h3 className="text-sm font-semibold text-[#17202A]">Governance narrative summary</h3>
            <button type="button" onClick={() => setAuditReport(null)} className="text-xs text-[#52606D] hover:text-[#17202A]">
              Dismiss
            </button>
          </div>
          <MarkdownContent content={auditReport} />
        </div>
      )}

      {/* Reasoning & Coefficient Attributions */}
      <section className="ledger-card overflow-hidden">
        <div className="px-5 py-3 border-b border-[#D5DAE1] bg-[#F3F5F7]">
          <h3 className="text-sm font-semibold text-[#17202A]">Decision trace and feature contributions</h3>
        </div>
        <div className="divide-y divide-[#D5DAE1]">
          {steps.length === 0 ? (
            <div className="p-5 text-sm text-[#52606D]">No trace steps recorded.</div>
          ) : (
            steps.map((step) => (
              <div key={step.id || step.stepNumber} className="px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <span className="text-xs font-medium text-[#52606D] mr-2">
                    Step {step.stepNumber} · {step.layer}
                  </span>
                  <p className="text-sm text-[#17202A] mt-0.5">{step.description}</p>
                </div>
                {step.outputValue && (
                  <span className="text-xs text-[#52606D] shrink-0">{step.outputValue}</span>
                )}
              </div>
            ))
          )}
        </div>
      </section>

      {/* Policy Rule Checks & Bias Flags */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="ledger-card overflow-hidden">
          <div className="px-5 py-3 border-b border-[#D5DAE1] bg-[#F3F5F7]">
            <h3 className="text-sm font-semibold text-[#17202A]">Policy rule checks</h3>
          </div>
          <div className="divide-y divide-[#D5DAE1]">
            {(decision.ethicsChecks || []).length === 0 ? (
              <div className="p-5 text-sm text-[#52606D]">No policy checks recorded.</div>
            ) : (
              decision.ethicsChecks?.map((chk, idx) => (
                <div key={chk.id || idx} className="p-4 space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-medium text-[#17202A]">
                      {chk.rule?.name || chk.rule?.category || 'Policy rule'}
                    </span>
                    <span
                      className={`text-xs font-semibold ${
                        chk.passed ? 'text-[#1F7A4D]' : 'text-[#B3261E]'
                      }`}
                    >
                      {chk.passed ? 'PASS' : 'FAIL'}
                    </span>
                  </div>
                  <p className="text-xs text-[#52606D]">{chk.reason}</p>
                </div>
              ))
            )}
          </div>
        </section>

        <section className="ledger-card overflow-hidden">
          <div className="px-5 py-3 border-b border-[#D5DAE1] bg-[#F3F5F7]">
            <h3 className="text-sm font-semibold text-[#17202A]">Fairness & cohort flags</h3>
          </div>
          <div className="divide-y divide-[#D5DAE1]">
            {(decision.biasFlags || []).length === 0 ? (
              <div className="p-5 text-sm text-[#52606D]">No cohort flags recorded for this decision.</div>
            ) : (
              decision.biasFlags?.map((flag, idx) => (
                <div key={flag.id || idx} className="p-4 space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-medium text-[#17202A]">{flag.description}</span>
                    <span className="text-xs font-medium text-[#A66300]">{flag.severity}</span>
                  </div>
                  {flag.correctionNote && (
                    <p className="text-xs text-[#52606D]">{flag.correctionNote}</p>
                  )}
                </div>
              ))
            )}
          </div>
        </section>
      </div>

      {/* Raw Input Payload */}
      <section className="ledger-card overflow-hidden">
        <div className="px-5 py-3 border-b border-[#D5DAE1] bg-[#F3F5F7]">
          <h3 className="text-sm font-semibold text-[#17202A]">Submitted input payload</h3>
        </div>
        <pre className="p-4 text-xs font-mono text-[#17202A] overflow-x-auto bg-[#FFFFFF]">
          {JSON.stringify(decision.inputData || {}, null, 2)}
        </pre>
      </section>
    </div>
  );
}
