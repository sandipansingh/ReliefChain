/**
 * App.jsx — Route tree and context providers.
 */

import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ReactQueryDevtools } from "@tanstack/react-query-devtools";
import { WalletProvider } from "./context/WalletContext";
import { AuthProvider } from "./context/AuthContext";
import AppLayout from "./components/layout/AppLayout";
import Landing from "./pages/Landing";
import Donate from "./pages/Donate";
import NGODashboard from "./pages/NGODashboard";
import DAOVoting from "./pages/DAOVoting";
import FundTracker from "./pages/FundTracker";
import SecurityDemo from "./pages/SecurityDemo";

// Configure React Query with sensible defaults for a blockchain app
const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 2,
      staleTime: 30_000,
      gcTime: 5 * 60_000,
      refetchOnWindowFocus: false,
    },
    mutations: {
      retry: 0,
    },
  },
});

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <WalletProvider>
        <AuthProvider>
          <BrowserRouter>
            <Routes>
              <Route element={<AppLayout />}>
                <Route index element={<Landing />} />
                <Route path="donate" element={<Donate />} />
                <Route path="ngo" element={<NGODashboard />} />
                <Route path="dao" element={<DAOVoting />} />
                <Route path="track" element={<FundTracker />} />
                <Route path="security" element={<SecurityDemo />} />
                <Route path="*" element={<Navigate to="/" replace />} />
              </Route>
            </Routes>
          </BrowserRouter>
        </AuthProvider>
      </WalletProvider>
      {import.meta.env.DEV && (
        <ReactQueryDevtools buttonPosition="bottom-left" />
      )}
    </QueryClientProvider>
  );
}
