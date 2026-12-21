import React, { useMemo, useState } from 'react';

export interface TestPoint {
  prob: number;
  age: number;
  y: number;
}

interface ThresholdStripProps {
  testPoints: TestPoint[];
  initialThreshold?: number;
  costOptimalThreshold?: number;
}

export const ThresholdStrip: React.FC<ThresholdStripProps> = ({
  testPoints,
  initialThreshold = 0.8,
  costOptimalThreshold = 0.8,
}) => {
  const [threshold, setThreshold] = useState<number>(initialThreshold);

  const stats = useMemo(() => {
    const under30 = testPoints.filter((p) => p.age < 30);
    const thirtyUp = testPoints.filter((p) => p.age >= 30);

    const rate = (pts: TestPoint[]) => {
      if (pts.length === 0) return 0;
      const approved = pts.filter((p) => p.prob >= threshold).length;
      return (approved / pts.length) * 100;
    };

    const rateUnder30 = rate(under30);
    const rateThirtyUp = rate(thirtyUp);
    const approvalGap = Math.abs(rateThirtyUp - rateUnder30);

    let correct = 0;
    let fp = 0;
    let fn = 0;
    for (const p of testPoints) {
      const pred = p.prob >= threshold ? 1 : 0;
      if (pred === p.y) correct += 1;
      else if (pred === 1 && p.y === 0) fp += 1;
      else if (pred === 0 && p.y === 1) fn += 1;
    }

    const accuracy = testPoints.length > 0 ? (correct / testPoints.length) * 100 : 0;
    const totalCost = 5 * fp + fn;

    return {
      under30,
      thirtyUp,
      rateUnder30,
      rateThirtyUp,
      approvalGap,
      accuracy,
      fp,
      fn,
      totalCost,
    };
  }, [testPoints, threshold]);

  if (!testPoints || testPoints.length === 0) {
    return (
      <div className="ledger-card p-5 text-sm text-[#52606D]">
        Test-set probabilities are not available yet. Run the evaluation script to populate this strip.
      </div>
    );
  }

  const renderTrack = (label: string, pts: TestPoint[]) => (
    <div className="grid grid-cols-1 sm:grid-cols-[120px_1fr_72px] items-center gap-3">
      <div className="text-sm font-medium text-[#17202A]">
        {label} <span className="text-xs text-[#52606D]">(n={pts.length})</span>
      </div>

      <div className="relative h-10 bg-[#F3F5F7] border border-[#D5DAE1] rounded overflow-hidden">
        {/* Reference ticks */}
        {[0.25, 0.5, 0.75].map((tick) => (
          <div
            key={tick}
            className="absolute top-0 bottom-0 w-px bg-[#D5DAE1]"
            style={{ left: `${tick * 100}%` }}
          />
        ))}

        {/* Active threshold marker */}
        <div
          className="absolute top-0 bottom-0 w-0.5 bg-[#2447B3] z-10"
          style={{ left: `${threshold * 100}%` }}
        />

        {/* Applicant dots */}
        {pts.map((pt, idx) => {
          const isApproved = pt.prob >= threshold;
          const yOffset = ((idx % 5) - 2) * 5;
          const dotColor = isApproved
            ? pt.y === 1
              ? 'bg-[#1F7A4D]'
              : 'bg-[#B3261E]'
            : 'bg-[#9AA5B1]';

          return (
            <span
              key={`${label}-${idx}`}
              title={`Age ${pt.age} · P(good)=${pt.prob.toFixed(3)} · Actual=${pt.y === 1 ? 'Good' : 'Bad'} · ${
                isApproved ? 'Approved' : 'Rejected'
              }`}
              className={`absolute w-2 h-2 rounded-full -translate-x-1 -translate-y-1 transition-colors ${dotColor}`}
              style={{
                left: `${Math.min(98.5, Math.max(1.5, pt.prob * 100))}%`,
                top: `calc(50% + ${yOffset}px)`,
              }}
            />
          );
        })}
      </div>

      <div className="text-right text-sm font-medium text-[#17202A]">
        {pts.length > 0
          ? `${((pts.filter((p) => p.prob >= threshold).length / pts.length) * 100).toFixed(1)}%`
          : '0.0%'}
      </div>
    </div>
  );

  return (
    <section className="ledger-card p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#D5DAE1] pb-3">
        <div>
          <h2 className="text-base font-semibold text-[#17202A]">
            Fairness: German credit, test set (n={testPoints.length})
          </h2>
          <p className="text-xs text-[#52606D] mt-0.5">
            Each dot is a held-out applicant plotted by predicted repayment probability P(good). Protected features (age, sex, foreign worker) are excluded from model inputs.
          </p>
        </div>

        <div className="flex items-center gap-2 text-xs">
          <button
            type="button"
            onClick={() => setThreshold(0.5)}
            className={`px-2.5 py-1 rounded border ${
              Math.abs(threshold - 0.5) < 0.005
                ? 'bg-[#2447B3] text-[#FFFFFF] border-[#2447B3]'
                : 'bg-[#FFFFFF] text-[#17202A] border-[#D5DAE1] hover:bg-[#F3F5F7]'
            }`}
          >
            0.50 standard
          </button>
          <button
            type="button"
            onClick={() => setThreshold(costOptimalThreshold)}
            className={`px-2.5 py-1 rounded border ${
              Math.abs(threshold - costOptimalThreshold) < 0.005
                ? 'bg-[#2447B3] text-[#FFFFFF] border-[#2447B3]'
                : 'bg-[#FFFFFF] text-[#17202A] border-[#D5DAE1] hover:bg-[#F3F5F7]'
            }`}
          >
            {costOptimalThreshold.toFixed(2)} (5:1 cost)
          </button>
        </div>
      </div>

      <div className="space-y-3">
        {renderTrack('Under 30', stats.under30)}
        {renderTrack('30 and up', stats.thirtyUp)}

        <div className="grid grid-cols-1 sm:grid-cols-[120px_1fr_72px] items-center gap-3 pt-1">
          <span className="text-xs font-medium text-[#52606D]">Threshold</span>
          <div>
            <input
              type="range"
              aria-label="Decision threshold"
              min="0.05"
              max="0.95"
              step="0.01"
              value={threshold}
              onChange={(e) => setThreshold(Number(e.target.value))}
              className="w-full accent-[#2447B3] cursor-pointer"
            />
            <div className="flex justify-between text-[11px] text-[#52606D]">
              <span>0.05</span>
              <span className="font-medium text-[#2447B3]">threshold = {threshold.toFixed(2)}</span>
              <span>0.95</span>
            </div>
          </div>
          <div />
        </div>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pt-3 border-t border-[#D5DAE1]">
        <div>
          <div className="text-xs text-[#52606D]">Approval gap</div>
          <div className="text-lg font-semibold text-[#17202A]">{stats.approvalGap.toFixed(1)}%</div>
        </div>
        <div>
          <div className="text-xs text-[#52606D]">Accuracy</div>
          <div className="text-lg font-semibold text-[#17202A]">{stats.accuracy.toFixed(1)}%</div>
        </div>
        <div>
          <div className="text-xs text-[#52606D]">5:1 Misclassification cost</div>
          <div className="text-lg font-semibold text-[#17202A]">{stats.totalCost}</div>
        </div>
        <div className="text-xs text-[#52606D] flex flex-col justify-center">
          <div className="flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-[#1F7A4D]" />
            <span>Approved, good</span>
          </div>
          <div className="flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-[#B3261E]" />
            <span>Approved, default (FP={stats.fp})</span>
          </div>
        </div>
      </div>
    </section>
  );
};

export default ThresholdStrip;
