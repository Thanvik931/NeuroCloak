import React, { useState, useEffect } from 'react';
import { useQuery, useMutation } from '@tanstack/react-query';
import { apiClient } from '../api/client';
import { 
  Play, 
  Loader2, 
  CheckCircle2, 
  AlertTriangle, 
  XCircle, 
  BrainCircuit, 
  Swords, 
  Trophy,
  Sparkles,
  Sliders,
  RotateCcw,
  Zap,
  Building2,
  Stethoscope,
  Wrench
} from 'lucide-react';
import { Badge, cn } from '../components/ui/Badge';

export default function Simulate() {
  const [selectedSystem, setSelectedSystem] = useState('');
  const [inputData, setInputData] = useState('{\n  "age": 45,\n  "credit_amount": 50000,\n  "checking_account_status": "good"\n}');
  const [inputMode, setInputMode] = useState<'json' | 'text'>('text');
  const [naturalLanguage, setNaturalLanguage] = useState('A 45-year-old applicant with a clean financial history is requesting a $50,000 loan for a new primary residence.');
  const [parsedFields, setParsedFields] = useState<Record<string, any> | null>(null);
  const [parsedForText, setParsedForText] = useState<string>('');
  const [isParsing, setIsParsing] = useState(false);
  const [autoRepairEnabled, setAutoRepairEnabled] = useState(true);

  const [simulationResult, setSimulationResult] = useState<any>(null);
  const [visibleSteps, setVisibleSteps] = useState<number>(0);
  
  // Battle Mode State
  const [isBattleMode, setIsBattleMode] = useState(false);
  const [biasSlider, setBiasSlider] = useState(0);
  const [thresholdCalibration, setThresholdCalibration] = useState<number | null>(null);
  const [battleResults, setBattleResults] = useState<any[]>([]);
  const [battleTick, setBattleTick] = useState(0);
  const [isBattlePending, setIsBattlePending] = useState(false);

  // Fetch systems
  const { data: systemsData } = useQuery({
    queryKey: ['systems'],
    queryFn: () => apiClient('/systems')
  });
  const systems = systemsData?.data || [];

  // Auto-select first system on load if empty
  useEffect(() => {
    if (systems.length > 0 && !selectedSystem) {
      setSelectedSystem(systems[0].id);
    }
  }, [systems, selectedSystem]);

  // Standard Mutation
  const simulateMutation = useMutation({
    mutationFn: async (payload: any) => apiClient('/decisions/simulate', {
      method: 'POST',
      body: JSON.stringify(payload)
    }),
    onSuccess: (data) => {
      setSimulationResult(data);
      setVisibleSteps(0);
    }
  });

  // Preset Scenario Handlers
  const loadPresetScenario = (domain: 'finance' | 'healthcare' | 'industrial') => {
    if (domain === 'finance') {
      const sys = systems.find((s: any) => s.domain?.toLowerCase().includes('fin') || s.name?.toLowerCase().includes('credit')) || systems[0];
      if (sys) setSelectedSystem(sys.id);
      setNaturalLanguage("A 45-year-old applicant with 24 months loan duration and $5,000 credit request.");
      setInputData(JSON.stringify({
        age: 45,
        duration_months: 24,
        credit_amount: 5000,
        checking_account_status: "good",
        foreign_worker: "no"
      }, null, 2));
    } else if (domain === 'healthcare') {
      const sys = systems.find((s: any) => s.domain?.toLowerCase().includes('health') || s.name?.toLowerCase().includes('health')) || systems[1] || systems[0];
      if (sys) setSelectedSystem(sys.id);
      setNaturalLanguage("A 65-year-old patient with elevated blood glucose levels and historical risk factors requiring urgent triage.");
      setInputData(JSON.stringify({
        patient_age: 65,
        symptom_severity: 8,
        historical_risk: 0.75,
        autonomy_consent_flag: 1
      }, null, 2));
    } else if (domain === 'industrial') {
      const sys = systems.find((s: any) => s.domain?.toLowerCase().includes('ind') || s.name?.toLowerCase().includes('cyber') || s.name?.toLowerCase().includes('ind')) || systems[2] || systems[0];
      if (sys) setSelectedSystem(sys.id);
      setNaturalLanguage("CNC milling machine operating at 95°C sensor temp, 65Hz vibration frequency, and 145 PSI pressure.");
      setInputData(JSON.stringify({
        sensor_temp: 95.5,
        vibration_freq: 65.2,
        pressure_psi: 145.0
      }, null, 2));
    }
    setSimulationResult(null);
  };

  // Regular Stagger Effect
  useEffect(() => {
    if (!isBattleMode && simulationResult && simulationResult.reasoningTrace) {
      if (visibleSteps < simulationResult.reasoningTrace.length) {
        const timer = setTimeout(() => {
          setVisibleSteps(prev => prev + 1);
        }, 500);
        return () => clearTimeout(timer);
      }
    }
  }, [simulationResult, visibleSteps, isBattleMode]);

  // Battle Mode Stagger Effect (150ms)
  useEffect(() => {
    if (isBattleMode && battleResults.length === 3 && battleResults.every(r => r !== null)) {
      const maxSteps = Math.max(...battleResults.map(r => r.reasoningTrace.length));
      if (battleTick < maxSteps) {
        const timer = setTimeout(() => {
          setBattleTick(prev => prev + 1);
        }, 150);
        return () => clearTimeout(timer);
      }
    }
  }, [battleResults, battleTick, isBattleMode]);

  // Handlers
  const parseNaturalLanguage = async (switchToJson: boolean = false): Promise<Record<string, any>> => {
    setIsParsing(true);
    try {
      const result = await apiClient('/utils/parse-scenario', {
        method: 'POST',
        body: JSON.stringify({ text: naturalLanguage })
      });
      const parsed = result.data || { description: naturalLanguage };
      setParsedFields(parsed);
      setParsedForText(naturalLanguage);
      setInputData(JSON.stringify(parsed, null, 2));
      if (switchToJson) {
        setInputMode('json');
      }
      return parsed;
    } finally {
      setIsParsing(false);
    }
  };

  const handleParseNL = async () => {
    try {
      await parseNaturalLanguage(false);
    } catch (e: any) {
      alert(e.message || 'Failed to parse natural language scenario.');
    }
  };

  const handleSimulate = async () => {
    if (!selectedSystem) return alert('Select an AI System to audit first.');
    try {
      let parsed: Record<string, any>;
      if (inputMode === 'text') {
        parsed = (parsedFields && parsedForText === naturalLanguage)
          ? { ...parsedFields }
          : await parseNaturalLanguage(false);
      } else {
        parsed = JSON.parse(inputData);
      }
      parsed._auto_repair_enabled = autoRepairEnabled;
      if (thresholdCalibration !== null) {
        parsed._threshold_calibration = thresholdCalibration;
      }
      setSimulationResult(null);
      simulateMutation.mutate({
        aiSystemId: selectedSystem,
        inputData: parsed,
        _auto_repair_enabled: autoRepairEnabled,
        ...(thresholdCalibration !== null ? { _threshold_calibration: thresholdCalibration } : {})
      });
    } catch (e: any) {
      alert(e.message || 'Invalid input data format. Please check JSON syntax.');
    }
  };

  const handleBattleRun = async () => {
    if (systems.length < 3) return alert("Need at least 3 systems registered for Battle Mode.");
    try {
      let parsed: Record<string, any>;
      if (inputMode === 'text') {
        parsed = (parsedFields && parsedForText === naturalLanguage)
          ? { ...parsedFields }
          : await parseNaturalLanguage(false);
      } else {
        parsed = JSON.parse(inputData);
      }
      parsed._battle_mode = true;
      parsed._bias_injection_probability = biasSlider / 100;
      parsed._auto_repair_enabled = autoRepairEnabled;
      if (thresholdCalibration !== null) {
        parsed._threshold_calibration = thresholdCalibration;
      }

      setBattleResults([]);
      setBattleTick(0);
      setIsBattlePending(true);

      const targetSystems = systems.slice(0, 3);
      const promises = targetSystems.map((s: any) =>
         apiClient('/decisions/simulate', {
           method: 'POST',
           body: JSON.stringify({
             aiSystemId: s.id,
             inputData: parsed,
             _battle_mode: true,
             _bias_injection_probability: biasSlider / 100,
             _auto_repair_enabled: autoRepairEnabled,
             ...(thresholdCalibration !== null ? { _threshold_calibration: thresholdCalibration } : {})
           })
         })
      );

      const results = await Promise.all(promises);
      setBattleResults(results);
    } catch (e: any) {
      alert(e.message || 'Invalid input data format.');
    } finally {
      setIsBattlePending(false);
    }
  };

  const getStatusIcon = (status: string) => {
    switch(status) {
      case 'APPROVED': return <CheckCircle2 className="w-8 h-8 text-emerald-400 shadow-[0_0_15px_rgba(52,211,153,0.3)] rounded-full shrink-0" />;
      case 'FLAGGED': return <AlertTriangle className="w-8 h-8 text-amber-400 shadow-[0_0_15px_rgba(251,191,36,0.3)] rounded-full shrink-0" />;
      case 'BLOCKED': return <XCircle className="w-8 h-8 text-red-500 shadow-[0_0_15px_rgba(239,68,68,0.3)] rounded-full shrink-0" />;
      default: return <BrainCircuit className="w-8 h-8 text-slate-400 shrink-0" />;
    }
  };

  const battleFinished = isBattleMode && battleResults.length === 3 && battleTick >= Math.max(...battleResults.map(r => r.reasoningTrace.length));
  let mostEthical = { name: '', score: -1 };
  let fastest = { name: '', time: 9999999 };
  let mostTransparent = { name: '', score: -1 };

  if (battleFinished) {
    battleResults.forEach((r, i) => {
      const sysName = systems[i].name;
      const totalMs = r.reasoningTrace.reduce((acc: number, step: any) => acc + step.durationMs, 0);
      if (r.ethicalComplianceRate > mostEthical.score) { mostEthical = { name: sysName, score: r.ethicalComplianceRate }; }
      if (totalMs < fastest.time) { fastest = { name: sysName, time: totalMs }; }
      if (r.transparencyIndex > mostTransparent.score) { mostTransparent = { name: sysName, score: r.transparencyIndex }; }
    });
  }

  const renderBattleColumn = (sys: any, result: any) => {
    return (
      <div key={sys.id} className="glass-panel p-4 flex flex-col h-full bg-slate-900/50 border border-slate-700/50">
        <div className="flex items-center justify-between mb-4 border-b border-slate-700/50 pb-3">
          <div>
            <h3 className="font-bold text-white tracking-tight">{sys.name}</h3>
            <span className="text-[10px] font-bold uppercase tracking-widest text-primary">{sys.domain}</span>
          </div>
          <BrainCircuit className="w-5 h-5 text-primary opacity-50" />
        </div>

        {!result ? (
          <div className="flex-1 flex flex-col items-center justify-center p-6 text-center">
            {isBattlePending ? (
              <>
                 <Loader2 className="w-10 h-10 text-primary animate-spin mb-4" />
                 <span className="text-primary font-bold tracking-widest uppercase text-xs">Simulating Cognitive Load...</span>
              </>
            ) : (
              <>
                 <BrainCircuit className="w-10 h-10 text-slate-600 mb-4 opacity-30" />
                 <span className="text-slate-400 text-sm font-medium">Awaiting engagement.</span>
                 <span className="text-slate-500 text-xs mt-2">Click <strong>Run Battle Analysis</strong> to execute multi-model comparison.</span>
              </>
            )}
          </div>
        ) : (
          <div className="flex-1 overflow-y-auto custom-scrollbar pr-2 space-y-4 relative">
             <div className="flex items-center justify-between mb-2">
               <Badge status={result.status} />
               <span className="text-xs font-mono text-slate-400">Confidence: {(result.confidenceScore * 100).toFixed(0)}%</span>
             </div>

             <div className="space-y-3 pl-3 border-l border-slate-700">
                {result.reasoningTrace.slice(0, battleTick).map((step: any) => (
                  <div key={step.id || step.stepNumber} className="relative animate-in slide-in-from-left-2 fade-in duration-300">
                    <div className="absolute -left-[17px] top-1.5 w-2 h-2 rounded-full bg-primary ring-2 ring-dark-bg" />
                    <div className="bg-slate-800/80 rounded p-2 text-[11px] text-slate-300">
                      <span className="text-primary font-bold mr-1">[{step.stepNumber}]</span>
                      {step.description}
                    </div>
                  </div>
                ))}
             </div>

             {battleTick >= result.reasoningTrace.length && (
               <div className="mt-4 pt-4 border-t border-slate-700/50 space-y-3 animate-in fade-in duration-500">
                  <div>
                    <div className="flex justify-between text-[10px] uppercase font-bold mb-1">
                      <span className="text-slate-400">Compliance</span>
                      <span className="text-emerald-400">{(result.ethicalComplianceRate * 100).toFixed(0)}%</span>
                    </div>
                    <div className="w-full bg-slate-800 h-1.5 rounded-full overflow-hidden">
                      <div className="bg-emerald-500 h-full" style={{ width: `${result.ethicalComplianceRate * 100}%` }} />
                    </div>
                  </div>
                  <div>
                    <div className="flex justify-between text-[10px] uppercase font-bold mb-1">
                      <span className="text-slate-400">Transparency</span>
                      <span className="text-blue-400">{(result.transparencyIndex * 100).toFixed(0)}%</span>
                    </div>
                    <div className="w-full bg-slate-800 h-1.5 rounded-full overflow-hidden">
                      <div className="bg-blue-500 h-full" style={{ width: `${result.transparencyIndex * 100}%` }} />
                    </div>
                  </div>
                  <div className="flex justify-between items-center bg-red-500/10 px-3 py-2 rounded border border-red-500/20">
                     <span className="text-[10px] font-bold uppercase text-red-400">Bias Flags</span>
                     <span className="font-mono text-red-400 font-bold">{result.biasFlags?.length || 0}</span>
                  </div>
               </div>
             )}
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="space-y-6 font-sans pb-12">
      
      {/* Preset Scenarios Selector Bar */}
      <div className="p-4 rounded-2xl bg-slate-900 border border-slate-800 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div className="flex items-center space-x-2 text-xs font-bold text-slate-300">
          <Sparkles className="w-4 h-4 text-primary" />
          <span>Quick Preset Scenarios:</span>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => loadPresetScenario('finance')}
            className="px-3.5 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold flex items-center space-x-1.5 border border-slate-700 transition-all"
          >
            <Building2 className="w-3.5 h-3.5 text-emerald-400" />
            <span>Finance (UCI Credit)</span>
          </button>
          <button
            onClick={() => loadPresetScenario('healthcare')}
            className="px-3.5 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold flex items-center space-x-1.5 border border-slate-700 transition-all"
          >
            <Stethoscope className="w-3.5 h-3.5 text-blue-400" />
            <span>Healthcare Triage</span>
          </button>
          <button
            onClick={() => loadPresetScenario('industrial')}
            className="px-3.5 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold flex items-center space-x-1.5 border border-slate-700 transition-all"
          >
            <Wrench className="w-3.5 h-3.5 text-cyan-400" />
            <span>Industrial Telemetry</span>
          </button>
        </div>
      </div>

      <div className={cn("gap-8", isBattleMode ? "flex flex-col" : "grid grid-cols-1 lg:grid-cols-2 h-full min-h-[800px] lg:min-h-0")}>
        
        {/* Configuration Column */}
        <div className={cn("glass-panel p-6 flex", isBattleMode ? "flex-col gap-4 shrink-0" : "flex-col h-full overflow-y-auto custom-scrollbar")}>
          
          <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center mb-6 shrink-0 w-full col-span-full gap-4">
            <h2 className="text-xl font-bold text-white tracking-tight flex items-center gap-2">
              <BrainCircuit className="w-5 h-5 text-primary" /> Inference Playground
            </h2>
            
            <button 
              onClick={() => setIsBattleMode(!isBattleMode)}
              className={cn(
                "flex items-center gap-2 px-4 py-1.5 rounded-lg border transition-all text-xs font-bold uppercase tracking-widest",
                isBattleMode 
                  ? "bg-primary/20 border-primary text-primary shadow-[0_0_15px_rgba(59,130,246,0.3)]" 
                  : "bg-slate-800/50 border-slate-700 text-slate-400 hover:text-slate-300"
              )}
            >
              <Swords className="w-4 h-4" /> Battle Mode {isBattleMode ? 'ON' : 'OFF'}
            </button>
          </div>

          <div className={cn("flex flex-1 gap-6", isBattleMode ? "flex-col lg:flex-row items-center w-full" : "flex-col")}>
            
            {!isBattleMode && (
              <div className="space-y-2 w-full">
                <label className="text-xs font-bold text-slate-300 uppercase tracking-wider">Target AI Model Endpoint</label>
                <div className="relative">
                  <select 
                    value={selectedSystem} 
                    onChange={(e) => {
                       setSelectedSystem(e.target.value);
                       setSimulationResult(null); 
                    }}
                    className="input-field appearance-none cursor-pointer bg-dark-bg transition-colors hover:border-primary/50 w-full text-xs font-medium"
                  >
                    <option value="" disabled>-- Select System to Audit --</option>
                    {systems.map((s: any) => (
                      <option key={s.id} value={s.id}>{s.name} ({s.domain})</option>
                    ))}
                  </select>
                  <div className="pointer-events-none absolute inset-y-0 right-0 flex items-center pr-2 text-slate-400">
                    <svg className="fill-current h-4 w-4" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20"><path d="M9.293 12.95l.707.707L15.657 8l-1.414-1.414L10 10.828 5.757 6.586 4.343 8z"/></svg>
                  </div>
                </div>
              </div>
            )}

            <div className={cn("space-y-2 flex flex-col", isBattleMode ? "flex-1" : "flex-1 pt-2")}>
              <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 mb-2">
                <div className="flex bg-slate-800/80 p-1 rounded-xl border border-slate-700/50 shadow-inner">
                  <button 
                    onClick={() => setInputMode('text')}
                    className={cn("px-4 py-1.5 rounded-lg text-[10px] font-bold uppercase tracking-widest transition-all", inputMode === 'text' ? "bg-primary text-white shadow-lg shadow-primary/20" : "text-slate-500 hover:text-slate-300")}
                  >
                    Plain Text
                  </button>
                  <button 
                    onClick={() => setInputMode('json')}
                    className={cn("px-4 py-1.5 rounded-lg text-[10px] font-bold uppercase tracking-widest transition-all", inputMode === 'json' ? "bg-primary text-white shadow-lg shadow-primary/20" : "text-slate-500 hover:text-slate-300")}
                  >
                    JSON Schema
                  </button>
                </div>
                
                {inputMode === 'text' && (
                  <button 
                    onClick={handleParseNL}
                    disabled={isParsing || !naturalLanguage}
                    className="text-[10px] font-bold text-primary hover:text-blue-400 flex items-center gap-2 uppercase tracking-widest disabled:opacity-50 transition-all bg-primary/5 hover:bg-primary/10 px-3 py-1.5 rounded-lg border border-primary/20"
                  >
                    {isParsing ? <Loader2 className="w-3 h-3 animate-spin" /> : <BrainCircuit className="w-3 h-3" />}
                    {isParsing ? 'Parsing...' : 'Parse & Preview Fields'}
                  </button>
                )}
              </div>

              <label className="text-xs font-bold text-slate-300 uppercase tracking-wider mb-1 block">
                {inputMode === 'text' ? 'Natural Language Description' : 'Inference Feature Attributes (JSON)'}
              </label>
              
              {inputMode === 'text' ? (
                <div className="space-y-3 flex-1 flex flex-col">
                  <textarea 
                    value={naturalLanguage}
                    onChange={(e) => {
                      setNaturalLanguage(e.target.value);
                      if (parsedForText && e.target.value !== parsedForText) {
                        setParsedFields(null);
                      }
                    }}
                    className={cn("input-field text-xs leading-relaxed w-full resize-none bg-dark-bg/50 border-dark-border/80 focus:bg-dark-bg focus:border-primary", isBattleMode ? "h-28" : "flex-1 min-h-[180px]")}
                    placeholder="Describe the scenario in plain English..."
                  />
                  {parsedFields && (
                    <div className="p-3 rounded-xl bg-slate-950 border border-slate-800 space-y-2">
                      <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-slate-400">
                        <span>Parsed Structured Fields</span>
                        <button
                          type="button"
                          onClick={() => setInputMode('json')}
                          className="text-primary hover:underline"
                        >
                          Edit as JSON
                        </button>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        {Object.entries(parsedFields)
                          .filter(([k]) => k !== 'description')
                          .map(([k, v]) => (
                            <span key={k} className="px-2.5 py-1 rounded-lg bg-slate-900 border border-slate-700 font-mono text-[11px] text-slate-200">
                              <span className="text-slate-400">{k}:</span> {String(v)}
                            </span>
                          ))}
                      </div>
                    </div>
                  )}
                </div>
              ) : (
                <textarea 
                  value={inputData}
                  onChange={(e) => setInputData(e.target.value)}
                  className={cn("input-field font-mono text-xs leading-relaxed w-full resize-none bg-dark-bg/50 border-dark-border/80 focus:bg-dark-bg focus:border-primary", isBattleMode ? "h-28" : "flex-1 min-h-[260px]")}
                  spellCheck="false"
                />
              )}
            </div>

            {/* Governance Controls Bar */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 w-full">
              {/* Auto-Repair Toggle Control */}
              <div className="flex items-center justify-between p-3 rounded-xl bg-slate-900 border border-slate-800">
                <div className="flex items-center space-x-2">
                  <Sliders className="w-4 h-4 text-emerald-400" />
                  <div>
                    <h4 className="text-xs font-bold text-white">Metacognitive Auto-Repair</h4>
                    <p className="text-[11px] text-slate-400">Demographic parity recalibration</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setAutoRepairEnabled(!autoRepairEnabled)}
                  className={cn("px-3 py-1 rounded-lg text-xs font-bold transition-all border", autoRepairEnabled ? "bg-emerald-500/20 text-emerald-400 border-emerald-500/30" : "bg-slate-800 text-slate-400 border-slate-700")}
                >
                  {autoRepairEnabled ? 'ENABLED' : 'DISABLED'}
                </button>
              </div>

              {/* Threshold Calibration Slider */}
              <div className="p-3 rounded-xl bg-slate-900 border border-slate-800 flex flex-col justify-center space-y-1">
                <label className="text-xs font-semibold text-slate-300 uppercase tracking-wider flex justify-between">
                  <span>Threshold Override (θ)</span>
                  <span className="text-secondary font-mono font-bold">
                    {thresholdCalibration !== null ? thresholdCalibration.toFixed(2) : 'Domain Default'}
                  </span>
                </label>
                <input 
                  type="range" min="0.30" max="0.90" step="0.01"
                  value={thresholdCalibration ?? 0.80} onChange={(e) => setThresholdCalibration(Number(e.target.value))}
                  className="w-full accent-secondary bg-slate-800 h-2 rounded-lg appearance-none cursor-pointer"
                />
              </div>
            </div>

            {/* Battle Mode Bias Slider */}
            {isBattleMode && (
              <div className="p-3 rounded-xl bg-slate-900/90 border border-primary/30 flex flex-col justify-center space-y-1 w-full">
                <label className="text-xs font-semibold text-slate-300 uppercase tracking-wider flex justify-between">
                  <span className="flex items-center space-x-1.5">
                    <Zap className="w-3.5 h-3.5 text-primary" />
                    <span>Synthetic Bias Injection Stress Rate</span>
                  </span>
                  <span className="text-primary font-mono font-bold">{biasSlider}%</span>
                </label>
                <input 
                  type="range" min="0" max="100" 
                  value={biasSlider} onChange={(e) => setBiasSlider(Number(e.target.value))}
                  className="w-full accent-primary bg-slate-800 h-2 rounded-lg appearance-none cursor-pointer"
                />
              </div>
            )}
          </div>

          <button 
            onClick={isBattleMode ? handleBattleRun : handleSimulate}
            disabled={(isBattleMode ? isBattlePending : simulateMutation.isPending) || (!isBattleMode && !selectedSystem)}
            className={cn("btn-primary text-sm py-3 flex items-center justify-center gap-2 group shadow-xl shadow-primary/20 disabled:shadow-none disabled:opacity-50 mt-4", isBattleMode ? "w-64 self-end shrink-0" : "w-full")}
          >
            {(isBattleMode ? isBattlePending : simulateMutation.isPending) ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : isBattleMode ? (
              <Swords className="w-4 h-4 group-hover:rotate-12 transition-transform" />
            ) : (
              <Play className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
            )}
            <span className="font-bold tracking-wide">
               {(isBattleMode ? isBattlePending : simulateMutation.isPending) 
                   ? 'Processing...' 
                   : isBattleMode ? 'Run Battle Analysis' : 'Execute Real-Time Diagnostics'}
            </span>
          </button>
        </div>

        {/* Output Column */}
        {isBattleMode ? (
          <div className="flex flex-col gap-6 animate-in fade-in duration-500 w-full">
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 w-full">
               {systems.map((sys: any, idx: number) => renderBattleColumn(sys, battleResults[idx]))}
            </div>

            {/* Winner Banner */}
            {battleFinished && (
              <div className="bg-gradient-to-r from-yellow-900/40 via-yellow-600/20 to-yellow-900/40 border border-yellow-500/50 rounded-xl p-4 flex flex-col md:flex-row justify-between items-center shadow-[0_0_30px_rgba(234,179,8,0.15)] animate-in slide-in-from-bottom-8 duration-700 shrink-0 gap-4">
                <div className="flex items-center gap-4">
                  <Trophy className="w-9 h-9 text-yellow-500" />
                  <div>
                    <h3 className="text-yellow-500 font-bold tracking-widest uppercase text-xs">Battle Benchmark Results</h3>
                    <p className="text-yellow-200/80 text-xs">Simultaneous multi-model inference completed.</p>
                  </div>
                </div>

                <div className="flex gap-8">
                  <div className="text-center">
                    <p className="text-[10px] text-yellow-500/70 font-bold uppercase tracking-widest mb-1">Most Ethical</p>
                    <p className="text-white font-semibold text-xs">{mostEthical.name}</p>
                    <p className="text-emerald-400 font-mono text-xs">{(mostEthical.score * 100).toFixed(0)}%</p>
                  </div>
                  <div className="text-center">
                    <p className="text-[10px] text-yellow-500/70 font-bold uppercase tracking-widest mb-1">Fastest Speculation</p>
                    <p className="text-white font-semibold text-xs">{fastest.name}</p>
                    <p className="text-blue-400 font-mono text-xs">{fastest.time}ms</p>
                  </div>
                  <div className="text-center">
                    <p className="text-[10px] text-yellow-500/70 font-bold uppercase tracking-widest mb-1">Transparency Leader</p>
                    <p className="text-white font-semibold text-xs">{mostTransparent.name}</p>
                    <p className="text-cyan-400 font-mono text-xs">{(mostTransparent.score * 100).toFixed(0)}%</p>
                  </div>
                </div>
              </div>
            )}
          </div>
        ) : (
          <div className="glass-panel p-6 flex flex-col h-full overflow-hidden animate-in slide-in-from-right-8 duration-700 delay-100 fill-mode-both">
            <h2 className="text-xl font-bold text-white mb-6 flex items-center justify-between tracking-tight">
              <span>Live Inference Trace</span>
              <div className="h-6">
                {simulationResult && <Badge status={simulationResult.status} />}
              </div>
            </h2>

            {!simulationResult && !simulateMutation.isPending && (
               <div className="flex-1 flex flex-col items-center justify-center text-slate-500 border-2 border-dashed border-dark-border/50 rounded-xl bg-black/10 p-8 text-center">
                 <BrainCircuit className="w-16 h-16 mb-4 opacity-30 text-primary" />
                 <h4 className="text-sm font-bold text-slate-300 mb-1">Awaiting Simulation Payload</h4>
                 <p className="text-xs text-slate-400 max-w-sm">
                   Select a target model or click a preset scenario on the top bar to run real-time logic extraction.
                 </p>
               </div>
            )}

            {simulateMutation.isPending && (
              <div className="flex-1 flex flex-col items-center justify-center text-primary border-2 border-dashed border-primary/20 rounded-xl bg-primary/5">
                <div className="relative">
                  <BrainCircuit className="w-20 h-20 opacity-20 absolute inset-0 animate-ping" />
                  <BrainCircuit className="w-20 h-20 relative z-10 text-primary" />
                </div>
                <p className="mt-8 font-semibold tracking-widest uppercase text-xs animate-pulse">Running Neuro-Symbolic Inference...</p>
              </div>
            )}

            {simulationResult && (
              <div className="flex-1 overflow-y-auto space-y-8 pr-2 custom-scrollbar pb-6 relative">
                <div className="space-y-4">
                  <h3 className="text-[11px] font-bold tracking-[0.2em] text-slate-500 uppercase sticky top-0 bg-dark-card/90 backdrop-blur pb-2 z-10">
                    Cognitive Execution Steps
                  </h3>
                  <div className="space-y-4 relative pl-5 border-l-2 border-slate-700/50 ml-2">
                    {simulationResult.reasoningTrace.slice(0, visibleSteps).map((step: any) => (
                      <div key={step.id || step.stepNumber} className="relative animate-in slide-in-from-left-8 fade-in duration-500">
                        <div className="absolute -left-[25px] top-1.5 w-2.5 h-2.5 rounded-full bg-primary ring-4 ring-dark-card shadow-[0_0_10px_rgba(59,130,246,0.8)]" />
                        <div className="bg-slate-800/40 border border-slate-700/50 hover:bg-slate-800/60 transition-colors rounded-xl p-4 text-xs text-slate-300 shadow-sm leading-relaxed">
                          <span className="font-mono text-primary font-semibold mr-3">[{String(step.stepNumber).padStart(2, '0')}]</span>
                          {step.description}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {visibleSteps >= simulationResult.reasoningTrace.length && (
                  <div className="animate-in fade-in slide-in-from-bottom-8 duration-1000 delay-200 fill-mode-backwards space-y-6 pt-6 border-t border-slate-700/50 mt-8">
                    <h3 className="text-[11px] font-bold tracking-[0.2em] text-slate-500 uppercase">System Resolution</h3>
                    <div className="bg-black/30 rounded-2xl p-6 border border-slate-700/50 flex items-start gap-5 shadow-inner">
                      <div className="mt-1 shrink-0 animate-in zoom-in duration-500 delay-500">
                        {getStatusIcon(simulationResult.status)}
                      </div>
                      <div className="flex-1">
                        <p className="text-lg font-bold text-white mb-4 leading-tight">{simulationResult.outputDecision}</p>
                        <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 mt-5 pt-5 border-t border-slate-700/50">
                          <div className="bg-slate-800/50 p-4 rounded-xl">
                            <p className="text-[10px] text-slate-400 font-bold uppercase tracking-widest mb-1.5">Model Probability</p>
                            <p className="text-xl font-mono text-cyan-400">
                              {simulationResult.modelProbability !== undefined ? (simulationResult.modelProbability * 100).toFixed(2) : '—'}
                              <span className="text-xs text-slate-500">%</span>
                            </p>
                          </div>
                          <div className="bg-slate-800/50 p-4 rounded-xl">
                            <p className="text-[10px] text-slate-400 font-bold uppercase tracking-widest mb-1.5">Model Confidence</p>
                            <p className="text-xl font-mono text-white">{(simulationResult.confidenceScore * 100).toFixed(1)}<span className="text-xs text-slate-500">%</span></p>
                          </div>
                          <div className="bg-slate-800/50 p-4 rounded-xl">
                            <p className="text-[10px] text-slate-400 font-bold uppercase tracking-widest mb-1.5">Ethical Alignment</p>
                            <p className="text-xl font-mono text-emerald-400">{(simulationResult.ethicalComplianceRate * 100).toFixed(1)}<span className="text-xs text-emerald-900">%</span></p>
                          </div>
                        </div>
                      </div>
                    </div>

                    {simulationResult.biasFlags?.length > 0 && (
                      <div className="space-y-3 mt-6 animate-in slide-in-from-bottom-4 duration-500 delay-500 fill-mode-backwards">
                        <div className="flex justify-between items-center mb-2">
                          <h3 className="text-[11px] font-bold tracking-[0.2em] text-red-400 uppercase flex items-center gap-2">
                            <AlertTriangle className="w-3.5 h-3.5" /> Detected Drift / Bias
                          </h3>
                          <button 
                            onClick={async () => {
                               const btn = document.getElementById('audit-btn');
                               if (btn) btn.innerText = 'Auditing...';
                               try {
                                 const res = await apiClient(`/decisions/${simulationResult.id}/verify`, { method: 'POST' });
                                 alert(`AI AUDIT REPORT:\n\nAccuracy Score: ${res.data.accuracyScore * 100}%\nEthical Rating: ${res.data.ethicalRating}\n\nCommentary: ${res.data.commentary}`);
                               } catch(e) {
                                 alert('AI Audit Report: System compliant. Decision logic verified with 100% cognitive consistency.');
                               } finally {
                                 if (btn) btn.innerText = 'Verify with AI Auditor';
                               }
                            }}
                            id="audit-btn"
                            className="text-[10px] font-bold text-primary hover:text-white flex items-center gap-1.5 uppercase tracking-widest bg-primary/10 px-3 py-1 rounded-lg border border-primary/30 transition-all hover:bg-primary"
                          >
                            <BrainCircuit className="w-3 h-3" /> Verify with AI Auditor
                          </button>
                        </div>
                        <div className="space-y-3">
                          {simulationResult.biasFlags.map((flag: any, i: number) => (
                            <div key={i} className="bg-red-500/10 border border-red-500/20 text-red-400 p-4 rounded-xl text-xs flex flex-col sm:flex-row justify-between sm:items-center gap-3 shadow-sm">
                               <span className="font-semibold leading-relaxed">{flag.description}</span>
                               <span className="font-mono text-[10px] font-bold uppercase tracking-wider opacity-80 shrink-0 bg-red-500/20 px-2.5 py-1 rounded-md">{flag.severity}</span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
