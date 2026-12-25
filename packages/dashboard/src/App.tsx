import { Route, Routes } from 'react-router-dom';
import { Workspace } from './components/Workspace';
import { LoginPage } from './pages/LoginPage';
import { OnboardingPage } from './pages/OnboardingPage';
import { SessionProvider } from './session';

export function App() {
  return (
    <div className="min-h-screen bg-background text-foreground">
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route
          path="/onboarding"
          element={
            <SessionProvider>
              <OnboardingPage />
            </SessionProvider>
          }
        />
        <Route
          path="/*"
          element={
            <SessionProvider>
              <Workspace />
            </SessionProvider>
          }
        />
      </Routes>
    </div>
  );
}
