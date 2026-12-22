import { CircleAlert, CircleCheck, X } from 'lucide-react'
import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from 'react'

interface Toast {
  id: number
  tone: 'success' | 'error'
  text: string
  action?: { label: string; run: () => void }
}

type Notify = (text: string, options?: { tone?: Toast['tone']; action?: Toast['action'] }) => void

const ToastContext = createContext<Notify>(() => {})

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([])
  const next = useRef(1)
  const dismiss = useCallback((id: number) => setToasts((list) => list.filter((toast) => toast.id !== id)), [])
  const notify = useCallback<Notify>(
    (text, options) => {
      const id = next.current++
      setToasts((list) => [...list.slice(-2), { id, text, tone: options?.tone ?? 'success', action: options?.action }])
      window.setTimeout(() => dismiss(id), options?.tone === 'error' || options?.action ? 8000 : 4000)
    },
    [dismiss],
  )
  return (
    <ToastContext value={useMemo(() => notify, [notify])}>
      {children}
      <div
        aria-live="polite"
        className="pointer-events-none fixed inset-x-4 bottom-[calc(5rem+env(safe-area-inset-bottom))] z-50 flex flex-col items-center gap-2 lg:bottom-6 lg:items-end"
      >
        {toasts.map((toast) => (
          <div
            key={toast.id}
            className="animate-rise pointer-events-auto flex w-full max-w-sm items-center gap-3 rounded-lg border border-line-strong bg-raised py-2 pr-2 pl-3 shadow-(--shadow)"
          >
            {toast.tone === 'success' ? (
              <CircleCheck size={18} className="shrink-0 text-best" aria-hidden />
            ) : (
              <CircleAlert size={18} className="shrink-0 text-blunder" aria-hidden />
            )}
            <span className="min-w-0 flex-1 text-sm wrap-anywhere">{toast.text}</span>
            {toast.action && (
              <button
                type="button"
                className="min-h-11 rounded px-2 py-1 text-sm font-semibold text-accent-text hover:bg-accent-soft"
                onClick={() => {
                  toast.action!.run()
                  dismiss(toast.id)
                }}
              >
                {toast.action.label}
              </button>
            )}
            <button type="button" aria-label="Dismiss" className="grid size-11 shrink-0 place-items-center rounded text-muted hover:text-text" onClick={() => dismiss(toast.id)}>
              <X size={16} aria-hidden />
            </button>
          </div>
        ))}
      </div>
    </ToastContext>
  )
}

export const useToast = () => useContext(ToastContext)
