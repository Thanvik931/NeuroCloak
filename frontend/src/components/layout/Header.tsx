import React, { useState } from 'react';
import { LogOut, Search, Menu } from 'lucide-react';
import { useAuthStore } from '../../store/authStore';
import { useThemeStore } from '../../store/themeStore';
import { useSocketStore } from '../../store/socketStore';
import { useNavigate } from 'react-router-dom';

interface HeaderProps {
  title: string;
}

export default function Header({ title }: HeaderProps) {
  const { logout } = useAuthStore();
  const { toggleSidebar } = useThemeStore();
  const socketStatus = useSocketStore((state) => state.status);
  const navigate = useNavigate();
  const [searchQuery, setSearchQuery] = useState('');

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    if (searchQuery.trim()) {
      navigate(`/decisions?search=${encodeURIComponent(searchQuery.trim())}`);
    }
  };

  return (
    <header className="h-14 bg-[#FFFFFF] border-b border-[#D5DAE1] px-4 md:px-6 flex items-center justify-between sticky top-0 z-30 w-full">
      <div className="flex items-center gap-3">
        <button
          onClick={toggleSidebar}
          className="p-1.5 rounded border border-[#D5DAE1] bg-[#FFFFFF] text-[#17202A] md:hidden"
          aria-label="Toggle Navigation Menu"
        >
          <Menu className="w-4 h-4" />
        </button>
        <h1 className="text-base font-semibold text-[#17202A]">{title}</h1>
      </div>

      <div className="flex items-center gap-3">
        <form onSubmit={handleSearch} className="hidden md:flex items-center bg-[#F3F5F7] border border-[#D5DAE1] rounded px-2.5 py-1 w-64 focus-within:border-[#2447B3]">
          <Search className="w-3.5 h-3.5 text-[#52606D] mr-2 shrink-0" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search decisions or IDs..."
            className="bg-transparent border-none p-0 text-sm text-[#17202A] placeholder:text-[#7B8794] focus:outline-none w-full"
          />
        </form>

        <span
          className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 rounded border border-[#D5DAE1] bg-[#F3F5F7] text-xs text-[#52606D]"
          title={`Live updates: ${socketStatus}`}
        >
          <span
            className={`w-2 h-2 rounded-full ${
              socketStatus === 'connected'
                ? 'bg-[#1F7A4D]'
                : socketStatus === 'reconnecting'
                ? 'bg-[#A66300]'
                : 'bg-[#9AA5B1]'
            }`}
          />
          <span>
            {socketStatus === 'connected'
              ? 'Connected'
              : socketStatus === 'reconnecting'
              ? 'Reconnecting'
              : 'Offline'}
          </span>
        </span>

        <button
          onClick={logout}
          className="btn-secondary text-xs py-1.5 px-2.5"
          title="Sign out"
          aria-label="Sign out"
        >
          <LogOut className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">Sign out</span>
        </button>
      </div>
    </header>
  );
}
