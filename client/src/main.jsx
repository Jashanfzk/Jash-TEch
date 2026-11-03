import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { ToastProvider } from './components/Toast';
import AdminApp from './admin/AdminApp';
import StoreApp from './store/StoreApp';
import './styles.css';
import './store/store.css';

// Two apps share one bundle: the staff dashboard under /admin, the customer shop everywhere else
createRoot(document.getElementById('root')).render(
  <StrictMode>
    <BrowserRouter>
      <ToastProvider>
        <Routes>
          <Route path="/admin/*" element={<AdminApp />} />
          <Route path="/*" element={<StoreApp />} />
        </Routes>
      </ToastProvider>
    </BrowserRouter>
  </StrictMode>,
);
