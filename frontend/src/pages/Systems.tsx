import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '../api/client';
import { useAuthStore } from '../store/authStore';
import { Plus, X } from 'lucide-react';

interface SystemItem {
  id: string;
  name: string;
  domain: string;
  description: string;
  accuracy?: number;
  fairnessScore?: number;
  trainingDatasetSize?: number;
}

interface ModelBenchmark {
  model_name: string;
  dataset_name: string;
  algorithm: string;
  is_synthetic: boolean;
  fairness_applicable: boolean;
  fairness_note?: string;
  sample_count: number;
  test_sample_count: number;
  accuracy: number;
  cost_threshold_accuracy?: number;
  cost_optimal_threshold?: number;
  precision: number;
  recall: number;
  f1_score: number;
  roc_auc: number;
  brier_score?: number;
  confusion_matrix: number[][];
  protected_attribute?: string | null;
  baseline_disparity_pct?: number | null;
  repaired_disparity_pct?: number | null;
}

export default function Systems() {
  const { user } = useAuthStore();
  const queryClient = useQueryClient();
  const [showModal, setShowModal] = useState(false);
  const [inspectedDomain, setInspectedDomain] = useState<string | null>(null);
  const [newSystem, setNewSystem] = useState({ name: '', domain: 'finance', description: '' });

  const { data: systemsData, isLoading } = useQuery<{ data: SystemItem[] }>({
    queryKey: ['systems'],
    queryFn: () => apiClient('/systems'),
  });

  const { data: benchmarksData } = useQuery<{ data?: { models?: Record<string, ModelBenchmark> } }>({
    queryKey: ['analytics-benchmarks'],
    queryFn: () => apiClient('/analytics/benchmarks').catch(() => ({})),
  });

  const addMutation = useMutation({
    mutationFn: (payload: typeof newSystem) =>
      apiClient('/systems', { method: 'POST', body: JSON.stringify(payload) }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['systems'] });
      setShowModal(false);
      setNewSystem({ name: '', domain: 'finance', description: '' });
    },
  });

  const systems = systemsData?.data || [];
  const benchmarkModels = benchmarksData?.data?.models || {};
  const activeBenchmark = inspectedDomain ? benchmarkModels[inspectedDomain] : null;

  return (
    <div className="space-y-6 pb-10">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-[#17202A]">Models</h2>
          <p className="text-sm text-[#52606D]">
            Registered scikit-learn models and their held-out evaluation benchmarks.
          </p>
        </div>

        {user?.role === 'ADMIN' && (
          <button type="button" onClick={() => setShowModal(true)} className="btn-primary text-sm">
            <Plus className="w-4 h-4" />
            <span>Register model</span>
          </button>
        )}
      </div>

      <div className="ledger-card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm border-collapse">
            <thead>
              <tr className="border-b border-[#D5DAE1] bg-[#F3F5F7] text-xs font-medium text-[#52606D]">
                <th className="px-4 py-2.5">Model</th>
                <th className="px-4 py-2.5">Domain</th>
                <th className="px-4 py-2.5">Algorithm</th>
                <th className="px-4 py-2.5">Test accuracy</th>
                <th className="px-4 py-2.5">Dataset rows</th>
                <th className="px-4 py-2.5 text-right">Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#D5DAE1]">
              {isLoading ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-[#52606D]">
                    Loading models...
                  </td>
                </tr>
              ) : systems.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-[#52606D]">
                    No models registered.
                  </td>
                </tr>
              ) : (
                systems.map((sys) => {
                  const dom = sys.domain.toLowerCase();
                  const bench = benchmarkModels[dom];
                  return (
                    <tr key={sys.id} className="hover:bg-[#F3F5F7]">
                      <td className="px-4 py-3">
                        <div className="font-medium text-[#17202A]">{sys.name}</div>
                        <div className="text-xs text-[#52606D] max-w-md truncate">{sys.description}</div>
                      </td>
                      <td className="px-4 py-3 text-[#17202A]">
                        {dom}
                        {bench?.is_synthetic && (
                          <span className="ml-1.5 text-xs px-1.5 py-0.5 rounded bg-[#A66300]/10 text-[#A66300] border border-[#A66300]/30">
                            Synthetic
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-[#52606D]">{bench?.algorithm || '—'}</td>
                      <td className="px-4 py-3 text-[#17202A]">
                        {bench ? `${bench.accuracy}%` : sys.accuracy ? `${sys.accuracy}%` : '—'}
                      </td>
                      <td className="px-4 py-3 text-[#17202A]">
                        {bench?.sample_count ?? sys.trainingDatasetSize ?? '—'}
                      </td>
                      <td className="px-4 py-3 text-right">
                        {bench && (
                          <button
                            type="button"
                            onClick={() => setInspectedDomain(dom)}
                            className="text-sm font-medium text-[#2447B3] hover:underline"
                          >
                            Test bench
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Benchmark Modal */}
      {activeBenchmark && (
        <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4">
          <div className="ledger-card w-full max-w-xl p-6 space-y-4">
            <div className="flex items-start justify-between border-b border-[#D5DAE1] pb-3">
              <div>
                <h3 className="text-base font-semibold text-[#17202A]">{activeBenchmark.model_name}</h3>
                <p className="text-xs text-[#52606D]">
                  {activeBenchmark.dataset_name} · Test n={activeBenchmark.test_sample_count}
                </p>
              </div>
              <button type="button" onClick={() => setInspectedDomain(null)} className="text-[#52606D] hover:text-[#17202A]">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="ledger-panel p-3">
                <div className="text-xs text-[#52606D]">ROC-AUC</div>
                <div className="text-base font-semibold text-[#17202A]">{activeBenchmark.roc_auc}</div>
              </div>
              <div className="ledger-panel p-3">
                <div className="text-xs text-[#52606D]">Precision</div>
                <div className="text-base font-semibold text-[#17202A]">{activeBenchmark.precision}%</div>
              </div>
              <div className="ledger-panel p-3">
                <div className="text-xs text-[#52606D]">Recall</div>
                <div className="text-base font-semibold text-[#17202A]">{activeBenchmark.recall}%</div>
              </div>
              <div className="ledger-panel p-3">
                <div className="text-xs text-[#52606D]">F1</div>
                <div className="text-base font-semibold text-[#17202A]">{activeBenchmark.f1_score}</div>
              </div>
            </div>

            <div>
              <div className="text-xs font-medium text-[#52606D] mb-2">Confusion matrix (test set)</div>
              <div className="grid grid-cols-2 gap-2 text-center text-sm">
                <div className="ledger-panel p-3">
                  <div className="text-xs text-[#52606D]">True Negative</div>
                  <div className="font-semibold text-[#17202A]">{activeBenchmark.confusion_matrix[0][0]}</div>
                </div>
                <div className="ledger-panel p-3">
                  <div className="text-xs text-[#52606D]">False Positive</div>
                  <div className="font-semibold text-[#B3261E]">{activeBenchmark.confusion_matrix[0][1]}</div>
                </div>
                <div className="ledger-panel p-3">
                  <div className="text-xs text-[#52606D]">False Negative</div>
                  <div className="font-semibold text-[#A66300]">{activeBenchmark.confusion_matrix[1][0]}</div>
                </div>
                <div className="ledger-panel p-3">
                  <div className="text-xs text-[#52606D]">True Positive</div>
                  <div className="font-semibold text-[#1F7A4D]">{activeBenchmark.confusion_matrix[1][1]}</div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Register Modal */}
      {showModal && (
        <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4">
          <div className="ledger-card w-full max-w-md p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-[#D5DAE1] pb-3">
              <h3 className="text-base font-semibold text-[#17202A]">Register model</h3>
              <button type="button" onClick={() => setShowModal(false)} className="text-[#52606D]">
                <X className="w-4 h-4" />
              </button>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                addMutation.mutate(newSystem);
              }}
              className="space-y-3"
            >
              <div>
                <label className="block text-xs font-medium text-[#52606D] mb-1">Name</label>
                <input
                  type="text"
                  required
                  value={newSystem.name}
                  onChange={(e) => setNewSystem({ ...newSystem, name: e.target.value })}
                  className="input-field"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#52606D] mb-1">Domain</label>
                <select
                  value={newSystem.domain}
                  onChange={(e) => setNewSystem({ ...newSystem, domain: e.target.value })}
                  className="input-field"
                >
                  <option value="finance">finance</option>
                  <option value="healthcare">healthcare</option>
                  <option value="industrial">industrial</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-[#52606D] mb-1">Description</label>
                <textarea
                  rows={3}
                  required
                  value={newSystem.description}
                  onChange={(e) => setNewSystem({ ...newSystem, description: e.target.value })}
                  className="input-field"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setShowModal(false)} className="btn-secondary">
                  Cancel
                </button>
                <button type="submit" disabled={addMutation.isPending} className="btn-primary">
                  {addMutation.isPending ? 'Saving...' : 'Save'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
