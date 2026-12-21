import { NavLink, Link } from 'react-router-dom';
import {
  FileText,
  FlaskConical,
  Scale,
  Cpu,
  BookOpen,
  X,
} from 'lucide-react';
import { useAuthStore } from '../../store/authStore';
import { useThemeStore } from '../../store/themeStore';

export default function Sidebar() {
  const { user } = useAuthStore();
  const { sidebarOpen, setSidebarOpen } = useThemeStore();

  const navItems = [
    { name: 'Decisions', path: '/decisions', icon: FileText },
    { name: 'Test a case', path: '/simulate', icon: FlaskConical },
    { name: 'Fairness', path: '/analytics', icon: Scale },
    { name: 'Models', path: '/systems', icon: Cpu },
    { name: 'Rules', path: '/rules', icon: BookOpen },
  ];

  return (
    <>
      {sidebarOpen && (
        <div
          onClick={() => setSidebarOpen(false)}
          className="fixed inset-0 bg-black/30 z-40 md:hidden"
        />
      )}

      <aside
        className={`fixed top-0 left-0 z-50 md:z-40 w-56 h-full bg-[#F3F5F7] border-r border-[#D5DAE1] flex flex-col justify-between transition-transform duration-200 ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full md:translate-x-0'
        }`}
      >
        <div>
          <div className="h-14 px-4 border-b border-[#D5DAE1] flex items-center justify-between">
            <Link
              to="/dashboard"
              onClick={() => setSidebarOpen(false)}
              className="text-base font-semibold text-[#17202A] tracking-tight"
            >
              NeuroCloak
            </Link>
            <button
              onClick={() => setSidebarOpen(false)}
              className="p-1 rounded text-[#52606D] hover:text-[#17202A] md:hidden"
              aria-label="Close Sidebar"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <nav className="p-3 space-y-1">
            {navItems.map((item) => (
              <NavLink
                key={item.path}
                to={item.path}
                onClick={() => setSidebarOpen(false)}
                className={({ isActive }) =>
                  `flex items-center gap-2.5 px-3 py-2 rounded text-sm font-medium transition-colors ${
                    isActive
                      ? 'bg-[#FFFFFF] text-[#2447B3] border border-[#D5DAE1]'
                      : 'text-[#17202A] hover:bg-[#FFFFFF]/70 border border-transparent'
                  }`
                }
              >
                <item.icon className="w-4 h-4 shrink-0" />
                <span>{item.name}</span>
              </NavLink>
            ))}
          </nav>
        </div>

        <div className="p-3 border-t border-[#D5DAE1]">
          <Link
            to="/profile"
            onClick={() => setSidebarOpen(false)}
            className="block px-3 py-2 rounded hover:bg-[#FFFFFF] transition-colors"
          >
            <p className="text-sm font-medium text-[#17202A] truncate">
              {user?.email || 'Account'}
            </p>
            <p className="text-xs text-[#52606D]">
              Role: {user?.role || 'VIEWER'}
            </p>
          </Link>
        </div>
      </aside>
    </>
  );
}
