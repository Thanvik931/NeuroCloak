import { useMemo } from 'react';
import { useLocation, Outlet } from 'react-router-dom';
import Sidebar from './Sidebar';
import Header from './Header';
import { useLiveFeed } from '../../hooks/useLiveFeed';

const ROUTE_TITLES: Record<string, string> = {
  dashboard: 'Audit Ledger',
  decisions: 'Decisions',
  simulate: 'Test a case',
  analytics: 'Fairness',
  systems: 'Models',
  rules: 'Rules',
  profile: 'Account',
};

export default function Layout() {
  const location = useLocation();
  useLiveFeed();

  const title = useMemo(() => {
    const path = location.pathname.split('/')[1];
    if (path === 'decisions' && location.pathname.split('/').length > 2) {
      return 'Why this result';
    }
    return ROUTE_TITLES[path] || 'Audit Ledger';
  }, [location.pathname]);

  return (
    <div className="bg-[#FFFFFF] min-h-screen text-[#17202A] w-full flex flex-col font-sans">
      <Sidebar />
      <div className="md:pl-56 flex flex-col min-h-screen w-full">
        <Header title={title} />
        <main className="flex-1 p-4 md:p-6 w-full max-w-[1280px] mx-auto">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
