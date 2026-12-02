import { Routes, Route, useLocation } from 'react-router-dom';
import { IS_STAFF_DEMO } from './api.js';
import PreviewNotice from './pages/admin/PreviewNotice.jsx';
import { useEffect } from 'react';
import { SettingsProvider } from './SettingsContext.jsx';
import Header from './components/Header.jsx';
import Footer from './components/Footer.jsx';
import WhatsAppButton from './components/WhatsAppButton.jsx';
import Home from './pages/Home.jsx';
import Services from './pages/Services.jsx';
import ServiceDetail from './pages/ServiceDetail.jsx';
import Team from './pages/Team.jsx';
import PatientInfo from './pages/PatientInfo.jsx';
import Article from './pages/Article.jsx';
import Contact from './pages/Contact.jsx';
import Referral from './pages/Referral.jsx';
import NotFound from './pages/NotFound.jsx';
import Admin from './pages/Admin.jsx';

function ScrollToTop() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);
  return null;
}

export default function App() {
  // The staff side has its own header (logo and staff sections) and no
  // public footer or WhatsApp button.
  const staff = useLocation().pathname.startsWith('/admin');
  return (
    <SettingsProvider>
      <ScrollToTop />
      {IS_STAFF_DEMO && <PreviewNotice />}
      {!staff && <Header />}
      <main>
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/services" element={<Services />} />
          <Route path="/services/:slug" element={<ServiceDetail />} />
          <Route path="/team" element={<Team />} />
          <Route path="/patient-info" element={<PatientInfo />} />
          <Route path="/patient-info/:slug" element={<Article />} />
          <Route path="/contact" element={<Contact />} />
          <Route path="/referrals" element={<Referral />} />
          <Route path="/admin" element={<Admin />} />
          <Route path="*" element={<NotFound />} />
        </Routes>
      </main>
      {!staff && <Footer />}
      {!staff && <WhatsAppButton />}
    </SettingsProvider>
  );
}
