import { createContext, ReactNode, useCallback, useContext, useState } from 'react';

type ShowToast = (message: string, type?: string) => void;
const ToastContext = createContext<ShowToast>(() => {});
let nextId = 0;

// Short success/error messages in the corner, e.g. "Product added"
export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState([]);

  const show = useCallback((message, type = 'success') => {
    const id = nextId++;
    setToasts((current) => [...current, { id, message, type }]);
    setTimeout(() => setToasts((current) => current.filter((t) => t.id !== id)), 3500);
  }, []);

  return (
    <ToastContext.Provider value={show}>
      {children}
      <div className="toasts" role="status" aria-live="polite">
        {toasts.map((t) => <div key={t.id} className={`toast ${t.type}`}>{t.message}</div>)}
      </div>
    </ToastContext.Provider>
  );
}

export const useToast = () => useContext(ToastContext);
