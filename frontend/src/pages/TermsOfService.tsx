import PublicNavbar from '../components/layout/PublicNavbar';
import PublicFooter from '../components/layout/PublicFooter';

export default function TermsOfService() {
  return (
    <div className="min-h-screen bg-[#FFFFFF] text-[#17202A] flex flex-col justify-between font-sans">
      <div>
        <PublicNavbar />
        <main className="max-w-3xl mx-auto px-6 py-12 space-y-6">
          <div className="border-b border-[#D5DAE1] pb-4">
            <h1 className="text-2xl font-semibold text-[#17202A]">Terms of Service</h1>
            <p className="text-xs text-[#52606D] mt-1">NeuroCloak Audit Ledger</p>
          </div>
          <section className="space-y-2 text-sm text-[#52606D]">
            <h2 className="text-base font-semibold text-[#17202A]">1. Intended use</h2>
            <p>
              NeuroCloak is an audit and evaluation tool for inspecting model outputs, feature attributions, and fairness metrics. It does not constitute legal or regulatory certification.
            </p>
          </section>
          <section className="space-y-2 text-sm text-[#52606D]">
            <h2 className="text-base font-semibold text-[#17202A]">2. Synthetic demonstration domains</h2>
            <p>
              Healthcare triage and industrial telemetry models in this repository are trained on synthetic datasets and should not be used for clinical or industrial operations.
            </p>
          </section>
        </main>
      </div>
      <PublicFooter />
    </div>
  );
}
