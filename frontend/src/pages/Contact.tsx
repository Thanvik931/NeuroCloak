import React, { useState } from 'react';
import PublicNavbar from '../components/layout/PublicNavbar';
import PublicFooter from '../components/layout/PublicFooter';

export const Contact: React.FC = () => {
  const [formData, setFormData] = useState({
    name: '',
    email: '',
    organization: '',
    message: '',
  });
  const [submitted, setSubmitted] = useState(false);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.name || !formData.email || !formData.message) return;

    fetch('/api/contact', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(formData),
    }).catch(() => {});

    setSubmitted(true);
  };

  return (
    <div className="min-h-screen bg-[#FFFFFF] text-[#17202A] flex flex-col justify-between font-sans">
      <div>
        <PublicNavbar />

        <main className="max-w-xl mx-auto px-6 py-12 space-y-6">
          <div>
            <h1 className="text-2xl font-semibold text-[#17202A]">Contact</h1>
            <p className="text-sm text-[#52606D] mt-1">
              Questions about the NeuroCloak audit ledger or benchmark methodology.
            </p>
          </div>

          {submitted ? (
            <div className="ledger-panel p-6 space-y-2">
              <h2 className="text-base font-semibold text-[#1F7A4D]">Message submitted</h2>
              <p className="text-sm text-[#52606D]">
                Thank you. Your inquiry has been logged.
              </p>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="ledger-card p-6 space-y-4">
              <div>
                <label className="block text-xs font-medium text-[#52606D] mb-1">Name</label>
                <input
                  type="text"
                  required
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  className="input-field"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#52606D] mb-1">Email</label>
                <input
                  type="email"
                  required
                  value={formData.email}
                  onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                  className="input-field"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#52606D] mb-1">Organization (optional)</label>
                <input
                  type="text"
                  value={formData.organization}
                  onChange={(e) => setFormData({ ...formData, organization: e.target.value })}
                  className="input-field"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#52606D] mb-1">Message</label>
                <textarea
                  rows={4}
                  required
                  value={formData.message}
                  onChange={(e) => setFormData({ ...formData, message: e.target.value })}
                  className="input-field"
                />
              </div>
              <button type="submit" className="btn-primary">
                Send message
              </button>
            </form>
          )}
        </main>
      </div>

      <PublicFooter />
    </div>
  );
};

export default Contact;
