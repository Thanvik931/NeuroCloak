import PublicNavbar from '../components/layout/PublicNavbar';
import PublicFooter from '../components/layout/PublicFooter';

export default function PrivacyPolicy() {
  return (
    <div className="min-h-screen bg-[#FFFFFF] text-[#17202A] flex flex-col justify-between font-sans">
      <div>
        <PublicNavbar />
        <main className="max-w-3xl mx-auto px-6 py-12 space-y-6">
          <div className="border-b border-[#D5DAE1] pb-4">
            <h1 className="text-2xl font-semibold text-[#17202A]">Privacy Policy</h1>
            <p className="text-xs text-[#52606D] mt-1">NeuroCloak Audit Ledger</p>
          </div>
          <section className="space-y-2 text-sm text-[#52606D]">
            <h2 className="text-base font-semibold text-[#17202A]">1. Data stored</h2>
            <p>
              NeuroCloak stores account email addresses, hashed passwords (bcrypt), and decision audit payloads submitted by authenticated users.
            </p>
          </section>
          <section className="space-y-2 text-sm text-[#52606D]">
            <h2 className="text-base font-semibold text-[#17202A]">2. Access control</h2>
            <p>
              Viewer accounts can access only their own submitted decisions; auditor and administrator accounts can review all logged decisions.
            </p>
          </section>
        </main>
      </div>
      <PublicFooter />
    </div>
  );
}
