import { useEffect } from "react";
import { supabase } from "./lib/supabase";
import { initializePresence } from "./hooks/usePresence";
import { StudentDashboard } from "./pages/StudentDashboard";
import { UniversityDashboard } from "./pages/UniversityDashboard";
import { UniversityRegistrationPage } from "./pages/UniversityRegistrationPage";
import { BrowserRouter as Router, Routes, Route } from "react-router-dom";
import { AllEvents } from "./components/AllEvents";
import { AIAssistant } from "./components/AIAssistant";
import { ExpoPage } from "./expo/ExpoPage";

function App() {
  useEffect(() => {
    // Initialize presence if already logged in
    supabase.auth.getSession().then(({ data: { session } }) => {
      if (session?.user?.id) {
        initializePresence(session.user.id);
      }
    });

    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      if (session?.user?.id) {
        initializePresence(session.user.id);
      }
    });

    return () => {
      subscription.unsubscribe();
    };
  }, []);

  return (
    <Router>
      <Routes>
        <Route path="/" element={<ExpoPage />} />
        <Route path="/all-events" element={<AllEvents />} />
        <Route path="/student-dashboard" element={<StudentDashboard />} />
        <Route path="/university-dashboard" element={<UniversityDashboard />} />
        <Route path="/register-university" element={<UniversityRegistrationPage />} />
        <Route path="/register/university" element={<UniversityRegistrationPage />} />
      </Routes>
      <AIAssistant />
    </Router>
  );
}

export default App;
