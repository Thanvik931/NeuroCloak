import React from 'react';
import { Link } from 'react-router-dom';
import PublicNavbar from '../components/layout/PublicNavbar';
import PublicFooter from '../components/layout/PublicFooter';

export const About: React.FC = () => {
  return (
    <div className="min-h-screen bg-[#FFFFFF] text-[#17202A] flex flex-col justify-between font-sans">
      <div>
        <PublicNavbar />

        <main className="max-w-4xl mx-auto px-6 py-12 space-y-10">
          <section className="space-y-3 border-b border-[#D5DAE1] pb-8">
            <h1 className="text-2xl font-semibold text-[#17202A]">About NeuroCloak</h1>
            <p className="text-base text-[#52606D] leading-relaxed">
              NeuroCloak is an audit ledger for reviewing automated decisions, testing individual cases, and measuring subgroup disparities on held-out evaluation splits.
            </p>
          </section>

          <section className="grid md:grid-cols-2 gap-6">
            <div className="ledger-panel p-5 space-y-2">
              <h2 className="text-base font-semibold text-[#17202A]">Why it exists</h2>
              <p className="text-sm text-[#52606D] leading-relaxed">
                Automated scoring systems often obscure how individual inputs moved a decision or how a threshold shifts approval rates across age cohorts. NeuroCloak surfaces both without hiding behind synthetic scores.
              </p>
            </div>
            <div className="ledger-panel p-5 space-y-2">
              <h2 className="text-base font-semibold text-[#17202A]">Model scope</h2>
              <p className="text-sm text-[#52606D] leading-relaxed">
                Credit risk uses LogisticRegression trained on UCI Statlog German Credit (n=1,000) excluding age, sex, and foreign-worker fields. Healthcare and industrial models use synthetic datasets and are labeled as synthetic throughout.
              </p>
            </div>
          </section>

          <div>
            <Link to="/contact" className="btn-primary">
              Contact
            </Link>
          </div>
        </main>
      </div>

      <PublicFooter />
    </div>
  );
};

export default About;
