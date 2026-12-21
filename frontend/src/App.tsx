import { lazy, Suspense } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useAuthStore } from './store/authStore';
import Layout from './components/layout/Layout';
import ErrorBoundary from './components/layout/ErrorBoundary';
import { Loader2 } from 'lucide-react';

const Home = lazy(() => import('./pages/Home'));
const About = lazy(() => import('./pages/About'));
const Contact = lazy(() => import('./pages/Contact'));
const Login = lazy(() => import('./pages/Login'));
const Dashboard = lazy(() => import('./pages/Dashboard'));
const Simulate = lazy(() => import('./pages/Simulate'));
const Decisions = lazy(() => import('./pages/Decisions'));
const DecisionDetail = lazy(() => import('./pages/DecisionDetail'));
const Systems = lazy(() => import('./pages/Systems'));
const Rules = lazy(() => import('./pages/Rules'));
const Analytics = lazy(() => import('./pages/Analytics'));
const HowItWorks = lazy(() => import('./pages/HowItWorks'));
const Profile = lazy(() => import('./pages/Profile'));
const PrivacyPolicy = lazy(() => import('./pages/PrivacyPolicy'));
const TermsOfService = lazy(() => import('./pages/TermsOfService'));
const AssistantBot = lazy(() => import('./components/chat/AssistantBot'));

const queryClient = new QueryClient();

const GlobalLoader = () => (
  <div className="min-h-screen bg-[#FFFFFF] flex items-center justify-center text-[#17202A]">
    <div className="flex items-center gap-2 text-sm text-[#52606D]">
      <Loader2 className="w-4 h-4 text-[#2447B3] animate-spin" />
      <span>Loading...</span>
    </div>
  </div>
);

const ProtectedRoute = () => {
  const token = useAuthStore((state) => state.token);
  if (!token) return <Navigate to="/login" replace />;
  return <Layout />;
};

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <ErrorBoundary>
        <BrowserRouter>
          <Suspense fallback={<GlobalLoader />}>
            <Routes>
              {/* Public Routes */}
              <Route path="/" element={<Home />} />
              <Route path="/about" element={<About />} />
              <Route path="/contact" element={<Contact />} />
              <Route path="/how-it-works" element={<HowItWorks />} />
              <Route path="/login" element={<Login />} />
              <Route path="/privacy" element={<PrivacyPolicy />} />
              <Route path="/terms" element={<TermsOfService />} />

              {/* Protected Audit Ledger Routes */}
              <Route element={<ProtectedRoute />}>
                <Route path="dashboard" element={<Dashboard />} />
                <Route path="decisions" element={<Decisions />} />
                <Route path="decisions/:id" element={<DecisionDetail />} />
                <Route path="simulate" element={<Simulate />} />
                <Route path="analytics" element={<Analytics />} />
                <Route path="systems" element={<Systems />} />
                <Route path="rules" element={<Rules />} />
                <Route path="profile" element={<Profile />} />
              </Route>

              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
            <AssistantBot />
          </Suspense>
        </BrowserRouter>
      </ErrorBoundary>
    </QueryClientProvider>
  );
}

export default App;
