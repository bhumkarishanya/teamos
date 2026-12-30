import { createContext, useCallback, useContext, useState } from 'react';
import { CircleCheck, CircleAlert, X } from 'lucide-react';

const Ctx = createContext(() => {});
let n = 0;
export function ToastProvider({ children }) {
  const [items, setItems] = useState([]);
  const drop = (id) => setItems((l) => l.filter((t) => t.id !== id));
  const toast = useCallback((message, kind = 'success') => {
    const id = ++n; setItems((l) => [...l.slice(-2), { id, message, kind }]);
    setTimeout(() => drop(id), kind === 'error' ? 7000 : 3500);
  }, []);
  return (
    <Ctx.Provider value={toast}>
      {children}
      <div role="status" aria-live="polite" className="fixed top-3 left-1/2 z-50 flex w-[calc(100%-24px)] max-w-sm -translate-x-1/2 flex-col gap-2 pointer-events-none">
        {items.map((t) => (
          <div key={t.id} className="pointer-events-auto flex items-start gap-3 rounded-xl border border-line2 bg-raised px-4 py-3 shadow-xl shadow-black/40">
            {t.kind === 'error' ? <CircleAlert size={18} className="mt-0.5 shrink-0 text-red" /> : <CircleCheck size={18} className="mt-0.5 shrink-0 text-mint" />}
            <p className="flex-1 text-sm">{t.message}</p>
            <button onClick={() => drop(t.id)} aria-label="Dismiss" className="text-dim hover:text-ink"><X size={16} /></button>
          </div>
        ))}
      </div>
    </Ctx.Provider>
  );
}
export const useToast = () => useContext(Ctx);
