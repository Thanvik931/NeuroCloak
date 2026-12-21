import React, { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuthStore } from '../../store/authStore';
import { Menu, X } from 'lucide-react';

export const PublicNavbar: React.FC = () => {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();
  const token = useAuthStore((state) => state.token);

  const navLinks = [
    { name: 'Decisions', path: '/decisions' },
    { name: 'Test a case', path: '/simulate' },
    { name: 'How it works', path: '/how-it-works' },
    { name: 'About', path: '/about' },
  ];

  const handleCTA = () => {
    navigate(token ? '/dashboard' : '/login');
  };

  const isActive = (path: string) => location.pathname.startsWith(path);

  return (
    <header className="sticky top-0 z-50 bg-[#FFFFFF] border-b border-[#D5DAE1]">
      <div className="max-w-6xl mx-auto px-6 h-14 flex items-center justify-between">
        <Link to="/" className="text-base font-semibold text-[#17202A] tracking-tight">
          NeuroCloak
        </Link>

        <nav className="hidden md:flex items-center gap-1">
          {navLinks.map((link) => (
            <Link
              key={link.path}
              to={link.path}
              className={`px-3 py-1.5 rounded text-sm font-medium transition-colors ${
                isActive(link.path)
                  ? 'bg-[#F3F5F7] text-[#2447B3]'
                  : 'text-[#52606D] hover:text-[#17202A]'
              }`}
            >
              {link.name}
            </Link>
          ))}
        </nav>

        <div className="hidden md:flex items-center gap-3">
          <a
            href="https://github.com/Thanvik931/NeuroCloak"
            target="_blank"
            rel="noreferrer"
            className="text-sm text-[#52606D] hover:text-[#17202A]"
          >
            GitHub
          </a>
          <button onClick={handleCTA} className="btn-primary text-sm py-1.5 px-3.5">
            {token ? 'Open ledger' : 'Sign in'}
          </button>
        </div>

        <button
          onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
          className="md:hidden p-1.5 rounded border border-[#D5DAE1] text-[#17202A]"
          aria-label="Toggle Menu"
        >
          {mobileMenuOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
        </button>
      </div>

      {mobileMenuOpen && (
        <div className="md:hidden border-t border-[#D5DAE1] bg-[#F3F5F7] px-6 py-3 space-y-2">
          {navLinks.map((link) => (
            <Link
              key={link.path}
              to={link.path}
              onClick={() => setMobileMenuOpen(false)}
              className="block py-1.5 text-sm font-medium text-[#17202A]"
            >
              {link.name}
            </Link>
          ))}
          <button
            onClick={() => {
              setMobileMenuOpen(false);
              handleCTA();
            }}
            className="btn-primary w-full text-sm mt-2"
          >
            {token ? 'Open ledger' : 'Sign in'}
          </button>
        </div>
      )}
    </header>
  );
};

export default PublicNavbar;
