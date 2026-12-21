import React from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuthStore } from '../store/authStore';
import PublicNavbar from '../components/layout/PublicNavbar';
import PublicFooter from '../components/layout/PublicFooter';
import { ArrowRight } from 'lucide-react';

export const Home: React.FC = () => {
  const navigate = useNavigate();
  const token = useAuthStore((state) => state.token);

  return (
    <div className="min-h-screen bg-[#FFFFFF] text-[#17202A] flex flex-col justify-between font-sans">
      <div>
        <PublicNavbar />

        <main className="max-w-6xl mx-auto px-6 py-16 space-y-16">
          {/* Hero */}
          <section className="max-w-3xl space-y-5">
            <h1 className="text-3xl md:text-4xl font-semibold text-[#17202A] tracking-tight leading-tight">
              An audit ledger for credit and risk decisions.
            </h1>
            <p className="text-base text-[#52606D] leading-relaxed">
              NeuroCloak records model outputs, checks policy rules, and lets auditors inspect why a decision was approved, flagged, or blocked—alongside real held-out test fairness and cost trade-offs.
            </p>
            <div className="flex flex-wrap items-center gap-3 pt-2">
              <button
                type="button"
                onClick={() => navigate(token ? '/dashboard' : '/login')}
                className="btn-primary"
              >
                <span>{token ? 'Open ledger' : 'Sign in to ledger'}</span>
                <ArrowRight className="w-4 h-4" />
              </button>
              <Link to="/how-it-works" className="btn-secondary">
                How it works
              </Link>
            </div>
          </section>

          {/* What the ledger provides */}
          <section className="grid grid-cols-1 md:grid-cols-3 gap-5">
            <div className="ledger-panel p-5 space-y-2">
              <h2 className="text-base font-semibold text-[#17202A]">Why this result</h2>
              <p className="text-sm text-[#52606D]">
                Logistic regression log-odds contributions, input payloads, and policy checks stored for every evaluated case.
              </p>
            </div>
            <div className="ledger-panel p-5 space-y-2">
              <h2 className="text-base font-semibold text-[#17202A]">Honest threshold trade-offs</h2>
              <p className="text-sm text-[#52606D]">
                Interactive threshold strip over held-out UCI German Credit test applicants showing approval gaps and 5:1 misclassification cost.
              </p>
            </div>
            <div className="ledger-panel p-5 space-y-2">
              <h2 className="text-base font-semibold text-[#17202A]">Out-of-model fairness audits</h2>
              <p className="text-sm text-[#52606D]">
                Protected demographic attributes are excluded from model inputs and used solely to audit subgroup approval, TPR, and FPR with 95% confidence intervals.
              </p>
            </div>
          </section>
        </main>
      </div>

      <PublicFooter />
    </div>
  );
};

export default Home;
