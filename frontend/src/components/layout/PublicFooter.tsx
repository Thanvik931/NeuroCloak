import React from 'react';
import { Link } from 'react-router-dom';

export const PublicFooter: React.FC = () => {
  return (
    <footer className="border-t border-[#D5DAE1] bg-[#F3F5F7] text-[#52606D] text-sm">
      <div className="max-w-6xl mx-auto px-6 py-8 flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div>
          <span className="font-semibold text-[#17202A]">NeuroCloak</span>
          <span className="mx-2">·</span>
          <span>AI decision audit ledger</span>
        </div>
        <div className="flex flex-wrap items-center gap-5">
          <Link to="/how-it-works" className="hover:text-[#17202A]">How it works</Link>
          <Link to="/about" className="hover:text-[#17202A]">About</Link>
          <Link to="/contact" className="hover:text-[#17202A]">Contact</Link>
          <Link to="/privacy" className="hover:text-[#17202A]">Privacy</Link>
          <Link to="/terms" className="hover:text-[#17202A]">Terms</Link>
        </div>
      </div>
    </footer>
  );
};

export default PublicFooter;
