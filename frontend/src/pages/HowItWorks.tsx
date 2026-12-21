import React from 'react';
import { Link } from 'react-router-dom';
import PublicNavbar from '../components/layout/PublicNavbar';
import PublicFooter from '../components/layout/PublicFooter';

const HowItWorks: React.FC = () => {
  return (
    <div className="min-h-screen bg-[#FFFFFF] text-[#17202A] flex flex-col justify-between font-sans">
      <div>
        <PublicNavbar />

        <main className="max-w-4xl mx-auto px-6 py-12 space-y-10">
          <section className="space-y-3 border-b border-[#D5DAE1] pb-8">
            <h1 className="text-2xl font-semibold text-[#17202A]">How it works</h1>
            <p className="text-base text-[#52606D]">
              Every simulated or logged case passes through four explicit stages before being stored in MongoDB.
            </p>
          </section>

          <section className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="ledger-card p-5 space-y-1.5">
              <div className="text-xs font-medium text-[#52606D]">1. Input validation</div>
              <h2 className="text-base font-semibold text-[#17202A]">Schema normalization</h2>
              <p className="text-sm text-[#52606D]">
                Plain-text scenarios are parsed into typed fields and validated against dataset codes. Invalid categorical values are rejected with HTTP 400.
              </p>
            </div>
            <div className="ledger-card p-5 space-y-1.5">
              <div className="text-xs font-medium text-[#52606D]">2. Scoring & attribution</div>
              <h2 className="text-base font-semibold text-[#17202A]">Exact coefficient contributions</h2>
              <p className="text-sm text-[#52606D]">
                The finance logistic regression excludes age, sex, and foreign-worker inputs and reports exact log-odds contributions per feature.
              </p>
            </div>
            <div className="ledger-card p-5 space-y-1.5">
              <div className="text-xs font-medium text-[#52606D]">3. Policy checks</div>
              <h2 className="text-base font-semibold text-[#17202A]">Rule evaluation</h2>
              <p className="text-sm text-[#52606D]">
                Safety, legal, ethics, and fairness checks are evaluated against active governance rules and recorded with pass/fail reasons.
              </p>
            </div>
            <div className="ledger-card p-5 space-y-1.5">
              <div className="text-xs font-medium text-[#52606D]">4. Cost & fairness audit</div>
              <h2 className="text-base font-semibold text-[#17202A]">Validation-tuned threshold</h2>
              <p className="text-sm text-[#52606D]">
                Thresholds are selected on out-of-fold validation data under the 5:1 German Credit cost matrix and audited across subgroups with 95% confidence intervals.
              </p>
            </div>
          </section>

          <div className="flex gap-3">
            <Link to="/simulate" className="btn-primary">
              Test a case
            </Link>
            <Link to="/decisions" className="btn-secondary">
              View decisions
            </Link>
          </div>
        </main>
      </div>

      <PublicFooter />
    </div>
  );
};

export default HowItWorks;
