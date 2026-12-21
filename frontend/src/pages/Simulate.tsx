import { useState, useEffect, useMemo } from 'react';
import { useQuery, useMutation } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { apiClient } from '../api/client';
import { Badge } from '../components/ui/Badge';
import { Loader2, Play } from 'lucide-react';

interface SystemItem {
  id: string;
  name: string;
  domain: string;
}

interface TraceStep {
  id?: string;
  stepNumber: number;
  layer: string;
  description: string;
  outputValue?: string;
}

interface BiasFlag {
  biasType: string;
  severity: string;
  description: string;
}

interface SimulationResult {
  id: string;
  status: string;
  outputDecision: string;
  modelProbability?: number;
  appliedThreshold?: number;
  confidenceScore: number;
  ethicalComplianceRate: number;
  reasoningTrace: TraceStep[];
  biasFlags?: BiasFlag[];
}

export default function Simulate() {
  const [selectedSystem, setSelectedSystem] = useState('');
  const [inputMode, setInputMode] = useState<'text' | 'json'>('text');
  const [naturalLanguage, setNaturalLanguage] = useState(
    'A 45-year-old applicant with a clean financial history is requesting a 5,000 DM loan for 24 months.'
  );
  const [inputData, setInputData] = useState(
    JSON.stringify(
      {
        age: 45,
        credit_amount: 5000,
        duration_months: 24,
        history: 'clean',
        checking: '>= 200',
      },
      null,
      2
    )
  );
  const [parsedFields, setParsedFields] = useState<Record<string, unknown> | null>(null);
  const [parsedForText, setParsedForText] = useState('');
  const [isParsing, setIsParsing] = useState(false);
  const [thresholdOverride, setThresholdOverride] = useState<number | null>(null);
  const [errorMsg, setErrorMsg] = useState('');
  const [simulationResult, setSimulationResult] = useState<SimulationResult | null>(null);

  const { data: systemsData } = useQuery<{ data: SystemItem[] }>({
    queryKey: ['systems'],
    queryFn: () => apiClient('/systems'),
  });
  const systems = useMemo(() => systemsData?.data || [], [systemsData]);

  useEffect(() => {
    if (systems.length > 0 && !selectedSystem) {
      setSelectedSystem(systems[0].id);
    }
  }, [systems, selectedSystem]);

  const simulateMutation = useMutation<SimulationResult, Error, Record<string, unknown>>({
    mutationFn: (payload) =>
      apiClient('/decisions/simulate', {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
    onSuccess: (data) => {
      setErrorMsg('');
      setSimulationResult(data);
    },
    onError: (err) => {
      setErrorMsg(err.message || 'Simulation failed.');
    },
  });

  const loadPreset = (domain: 'finance' | 'healthcare' | 'industrial') => {
    setErrorMsg('');
    setSimulationResult(null);
    setParsedFields(null);
    const match = systems.find((s) => s.domain.toLowerCase().includes(domain)) || systems[0];
    if (match) setSelectedSystem(match.id);

    if (domain === 'finance') {
      setNaturalLanguage(
        'A 35-year-old applicant with a clean financial history is requesting a $2,500 loan for 12 months.'
      );
      setInputData(
        JSON.stringify(
          {
            age: 35,
            credit_amount: 2500,
            duration_months: 12,
            history: 'clean',
            checking: '>= 200',
          },
          null,
          2
        )
      );
    } else if (domain === 'healthcare') {
      setNaturalLanguage(
        'A 65-year-old patient with symptom severity 8/10 and risk 0.75 requiring triage.'
      );
      setInputData(
        JSON.stringify(
          {
            patient_age: 65,
            symptom_severity: 8,
            historical_risk: 0.75,
            autonomy_consent_flag: 1,
          },
          null,
          2
        )
      );
    } else {
      setNaturalLanguage(
        'Machine operating at 125 C sensor temp, 85 Hz vibration, and 170 PSI pressure.'
      );
      setInputData(
        JSON.stringify(
          {
            sensor_temp: 125,
            vibration_freq: 85,
            pressure_psi: 170,
          },
          null,
          2
        )
      );
    }
  };

  const parseText = async (): Promise<Record<string, unknown>> => {
    setIsParsing(true);
    setErrorMsg('');
    try {
      const res = await apiClient('/utils/parse-scenario', {
        method: 'POST',
        body: JSON.stringify({ text: naturalLanguage }),
      });
      const parsed = (res.data || { description: naturalLanguage }) as Record<string, unknown>;
      setParsedFields(parsed);
      setParsedForText(naturalLanguage);
      setInputData(JSON.stringify(parsed, null, 2));
      return parsed;
    } finally {
      setIsParsing(false);
    }
  };

  const handleRun = async () => {
    if (!selectedSystem) {
      setErrorMsg('Select a target model first.');
      return;
    }
    setErrorMsg('');
    try {
      let payloadData: Record<string, unknown>;
      if (inputMode === 'text') {
        payloadData =
          parsedFields && parsedForText === naturalLanguage
            ? { ...parsedFields }
            : await parseText();
      } else {
        payloadData = JSON.parse(inputData) as Record<string, unknown>;
      }

      if (thresholdOverride !== null) {
        payloadData._threshold_calibration = thresholdOverride;
      }

      setSimulationResult(null);
      simulateMutation.mutate({
        aiSystemId: selectedSystem,
        inputData: payloadData,
        ...(thresholdOverride !== null ? { _threshold_calibration: thresholdOverride } : {}),
      });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Invalid JSON input.');
    }
  };

  return (
    <div className="space-y-6 pb-10">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-[#17202A]">Test a case</h2>
          <p className="text-sm text-[#52606D]">
            Evaluate an individual input against a trained model and inspect the reasoning trace.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button type="button" onClick={() => loadPreset('finance')} className="btn-secondary text-xs">
            Finance preset
          </button>
          <button type="button" onClick={() => loadPreset('healthcare')} className="btn-secondary text-xs">
            Healthcare (synthetic)
          </button>
          <button type="button" onClick={() => loadPreset('industrial')} className="btn-secondary text-xs">
            Industrial (synthetic)
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
        {/* Left: Input Form */}
        <section className="ledger-card p-5 space-y-4">
          <div>
            <label className="block text-xs font-medium text-[#52606D] mb-1">Target model</label>
            <select
              value={selectedSystem}
              onChange={(e) => {
                setSelectedSystem(e.target.value);
                setSimulationResult(null);
                setErrorMsg('');
              }}
              className="input-field"
            >
              <option value="" disabled>
                Select a model...
              </option>
              {systems.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} ({s.domain})
                </option>
              ))}
            </select>
          </div>

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <div className="inline-flex border border-[#D5DAE1] rounded bg-[#F3F5F7] p-0.5">
                <button
                  type="button"
                  onClick={() => setInputMode('text')}
                  className={`px-3 py-1 rounded text-xs font-medium ${
                    inputMode === 'text'
                      ? 'bg-[#FFFFFF] text-[#2447B3] border border-[#D5DAE1]'
                      : 'text-[#52606D]'
                  }`}
                >
                  Plain text
                </button>
                <button
                  type="button"
                  onClick={() => setInputMode('json')}
                  className={`px-3 py-1 rounded text-xs font-medium ${
                    inputMode === 'json'
                      ? 'bg-[#FFFFFF] text-[#2447B3] border border-[#D5DAE1]'
                      : 'text-[#52606D]'
                  }`}
                >
                  JSON
                </button>
              </div>

              {inputMode === 'text' && (
                <button
                  type="button"
                  onClick={parseText}
                  disabled={isParsing || !naturalLanguage.trim()}
                  className="text-xs font-medium text-[#2447B3] hover:underline disabled:opacity-50"
                >
                  {isParsing ? 'Parsing...' : 'Parse fields'}
                </button>
              )}
            </div>

            {inputMode === 'text' ? (
              <div className="space-y-3">
                <textarea
                  rows={5}
                  value={naturalLanguage}
                  onChange={(e) => {
                    setNaturalLanguage(e.target.value);
                    if (parsedForText && e.target.value !== parsedForText) {
                      setParsedFields(null);
                    }
                  }}
                  className="input-field"
                  placeholder="Describe the applicant, patient, or machine reading..."
                />
                {parsedFields && (
                  <div className="ledger-panel p-3 space-y-1.5">
                    <div className="flex items-center justify-between text-xs text-[#52606D]">
                      <span>Extracted fields (sent to model)</span>
                      <button
                        type="button"
                        onClick={() => setInputMode('json')}
                        className="text-[#2447B3] hover:underline"
                      >
                        Edit JSON
                      </button>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {Object.entries(parsedFields)
                        .filter(([k]) => k !== 'description')
                        .map(([k, v]) => (
                          <span
                            key={k}
                            className="px-2 py-0.5 bg-[#FFFFFF] border border-[#D5DAE1] rounded text-xs text-[#17202A]"
                          >
                            <span className="text-[#52606D]">{k}:</span> {String(v)}
                          </span>
                        ))}
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <textarea
                rows={9}
                value={inputData}
                onChange={(e) => setInputData(e.target.value)}
                className="input-field font-mono text-xs"
                spellCheck={false}
              />
            )}
          </div>

          <div className="ledger-panel p-3 space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <span className="text-[#52606D]">Decision threshold</span>
              <span className="font-medium text-[#17202A]">
                {thresholdOverride !== null ? thresholdOverride.toFixed(2) : 'Model default (0.80 finance / 0.50 others)'}
              </span>
            </div>
            <input
              type="range"
              min="0.10"
              max="0.95"
              step="0.01"
              value={thresholdOverride ?? 0.8}
              onChange={(e) => setThresholdOverride(Number(e.target.value))}
              className="w-full accent-[#2447B3] cursor-pointer"
            />
            {thresholdOverride !== null && (
              <button
                type="button"
                onClick={() => setThresholdOverride(null)}
                className="text-xs text-[#2447B3] hover:underline"
              >
                Reset to model default
              </button>
            )}
          </div>

          {errorMsg && (
            <div className="p-3 rounded border border-[#B3261E]/40 bg-[#B3261E]/10 text-xs text-[#B3261E]">
              {errorMsg}
            </div>
          )}

          <button
            type="button"
            onClick={handleRun}
            disabled={simulateMutation.isPending || !selectedSystem}
            className="btn-primary w-full"
          >
            {simulateMutation.isPending ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Play className="w-4 h-4" />
            )}
            <span>{simulateMutation.isPending ? 'Running...' : 'Run test case'}</span>
          </button>
        </section>

        {/* Right: Result */}
        <section className="ledger-card p-5 space-y-4">
          <div className="flex items-center justify-between border-b border-[#D5DAE1] pb-3">
            <h3 className="text-base font-semibold text-[#17202A]">Result</h3>
            {simulationResult && <Badge status={simulationResult.status} />}
          </div>

          {!simulationResult && !simulateMutation.isPending && (
            <div className="py-12 text-center text-sm text-[#52606D]">
              Submit a case to inspect the safe/approval probability, threshold comparison, and feature contributions.
            </div>
          )}

          {simulateMutation.isPending && (
            <div className="py-12 text-center text-sm text-[#52606D]">Evaluating case...</div>
          )}

          {simulationResult && (
            <div className="space-y-4">
              <div className="ledger-panel p-4 grid grid-cols-3 gap-3">
                <div>
                  <div className="text-xs text-[#52606D]">Safe / Approval P</div>
                  <div className="text-lg font-semibold text-[#17202A]">
                    {simulationResult.modelProbability !== undefined
                      ? `${(simulationResult.modelProbability * 100).toFixed(1)}%`
                      : '—'}
                  </div>
                </div>
                <div>
                  <div className="text-xs text-[#52606D]">Applied threshold</div>
                  <div className="text-lg font-semibold text-[#17202A]">
                    {simulationResult.appliedThreshold !== undefined
                      ? simulationResult.appliedThreshold.toFixed(2)
                      : '—'}
                  </div>
                </div>
                <div>
                  <div className="text-xs text-[#52606D]">Compliance</div>
                  <div className="text-lg font-semibold text-[#17202A]">
                    {(simulationResult.ethicalComplianceRate * 100).toFixed(0)}%
                  </div>
                </div>
              </div>

              <div className="text-sm font-medium text-[#17202A]">
                Verdict: {simulationResult.outputDecision}
              </div>

              <div className="border-t border-[#D5DAE1] pt-3 space-y-2">
                <div className="text-xs font-medium text-[#52606D]">Why this result</div>
                <div className="divide-y divide-[#D5DAE1] border border-[#D5DAE1] rounded">
                  {simulationResult.reasoningTrace.map((step) => (
                    <div key={step.stepNumber} className="p-3 text-sm">
                      <div className="text-xs text-[#52606D]">
                        Step {step.stepNumber} · {step.layer}
                      </div>
                      <div className="text-[#17202A] mt-0.5">{step.description}</div>
                    </div>
                  ))}
                </div>
              </div>

              {simulationResult.id && (
                <Link
                  to={`/decisions/${simulationResult.id}`}
                  className="inline-block text-sm font-medium text-[#2447B3] hover:underline"
                >
                  Open full decision record →
                </Link>
              )}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
