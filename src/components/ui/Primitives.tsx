import { createPortal } from 'react-dom';
import React from 'react';
import { AlertCircle, CheckCircle2, Clock, Info, Loader2, WifiOff, X } from 'lucide-react';
import { useOnlineStatus } from '../../hooks/usePWA';

export interface ToastItem {
  id: string;
  tone: 'success' | 'error' | 'info' | 'warning';
  message: string;
}

export const Button: React.FC<
  React.ButtonHTMLAttributes<HTMLButtonElement> & {
    variant?: 'primary' | 'secondary' | 'ghost' | 'danger';
    size?: 'sm' | 'md';
    loading?: boolean;
  }
> = ({
  variant = 'secondary',
  size = 'md',
  loading = false,
  className = '',
  children,
  disabled,
  ...props
}) => {
  const base =
    'inline-flex items-center justify-center gap-2 font-medium rounded-xl transition-all duration-150 whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed active:scale-[0.99]';
  const sizes = {
    sm: 'px-3 py-1.5 text-xs min-h-[32px]',
    md: 'px-4 py-2 text-sm min-h-[38px]',
  };
  const variants = {
    primary:
      'bg-[#3767F5] text-white hover:bg-[#2955DB] active:bg-[#2147C2] shadow-[0_1px_2px_rgba(55,103,245,0.25),0_6px_16px_-6px_rgba(55,103,245,0.45)]',
    secondary:
      'bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 border border-[#E8EDF5] dark:border-slate-700/80 hover:bg-[#F8FAFF] hover:border-[#D0DBF0] dark:hover:bg-slate-800 shadow-[0_1px_2px_rgba(15,23,42,0.03)]',
    ghost:
      'text-slate-600 dark:text-slate-300 hover:bg-[#EEF5FF]/80 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white',
    danger: 'bg-red-600 text-white hover:bg-red-700 active:bg-red-800 shadow-xs',
  };
  return (
    <button
      disabled={disabled || loading}
      className={`${base} ${sizes[size]} ${variants[variant]} ${className}`}
      {...props}
    >
      {loading && <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />}
      {children}
    </button>
  );
};

export const Input: React.FC<React.InputHTMLAttributes<HTMLInputElement>> = ({
  className = '',
  ...props
}) => (
  <input
    className={`w-full rounded-xl border border-[#E8EDF5] dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:border-[#3767F5] focus:outline-none focus:ring-2 focus:ring-[#3767F5]/15 transition-all ${className}`}
    {...props}
  />
);

export const Textarea: React.FC<React.TextareaHTMLAttributes<HTMLTextAreaElement>> = ({
  className = '',
  ...props
}) => (
  <textarea
    className={`w-full rounded-xl border border-[#E8EDF5] dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:border-[#3767F5] focus:outline-none focus:ring-2 focus:ring-[#3767F5]/15 transition-all ${className}`}
    {...props}
  />
);

export const Select: React.FC<React.SelectHTMLAttributes<HTMLSelectElement>> = ({
  className = '',
  children,
  ...props
}) => (
  <select
    className={`w-full rounded-xl border border-[#E8EDF5] dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:border-[#3767F5] focus:outline-none focus:ring-2 focus:ring-[#3767F5]/15 transition-all ${className}`}
    {...props}
  >
    {children}
  </select>
);

export const StatusLabel: React.FC<{
  status: string;
  className?: string;
}> = ({ status, className = '' }) => {
  const map: Record<string, { label: string; color: string; icon: React.ReactNode }> = {
    connected: {
      label: 'Connected',
      color: 'text-emerald-700 dark:text-emerald-400',
      icon: <CheckCircle2 className="w-3.5 h-3.5" />,
    },
    passed: {
      label: 'Passed',
      color: 'text-emerald-700 dark:text-emerald-400',
      icon: <CheckCircle2 className="w-3.5 h-3.5" />,
    },
    completed: {
      label: 'Completed',
      color: 'text-emerald-700 dark:text-emerald-400',
      icon: <CheckCircle2 className="w-3.5 h-3.5" />,
    },
    active: {
      label: 'Active',
      color: 'text-emerald-700 dark:text-emerald-400',
      icon: <CheckCircle2 className="w-3.5 h-3.5" />,
    },
    indexed: {
      label: 'Indexed',
      color: 'text-emerald-700 dark:text-emerald-400',
      icon: <CheckCircle2 className="w-3.5 h-3.5" />,
    },
    error: {
      label: 'Failed',
      color: 'text-red-700 dark:text-red-400',
      icon: <AlertCircle className="w-3.5 h-3.5" />,
    },
    failed: {
      label: 'Failed',
      color: 'text-red-700 dark:text-red-400',
      icon: <AlertCircle className="w-3.5 h-3.5" />,
    },
    denied: {
      label: 'Denied',
      color: 'text-red-700 dark:text-red-400',
      icon: <AlertCircle className="w-3.5 h-3.5" />,
    },
    warning: {
      label: 'Warning',
      color: 'text-amber-700 dark:text-amber-400',
      icon: <AlertCircle className="w-3.5 h-3.5" />,
    },
    waiting_approval: {
      label: 'Approval required',
      color: 'text-amber-700 dark:text-amber-400',
      icon: <Clock className="w-3.5 h-3.5" />,
    },
    running: {
      label: 'Running',
      color: 'text-blue-700 dark:text-blue-400',
      icon: <Loader2 className="w-3.5 h-3.5 animate-spin" />,
    },
    executing_tool: {
      label: 'Executing tool',
      color: 'text-blue-700 dark:text-blue-400',
      icon: <Loader2 className="w-3.5 h-3.5 animate-spin" />,
    },
    queued: {
      label: 'Queued',
      color: 'text-blue-700 dark:text-blue-400',
      icon: <Clock className="w-3.5 h-3.5" />,
    },
    cancelled: {
      label: 'Cancelled',
      color: 'text-slate-600 dark:text-slate-400',
      icon: <X className="w-3.5 h-3.5" />,
    },
    untested: {
      label: 'Not tested',
      color: 'text-slate-500 dark:text-slate-400',
      icon: <Clock className="w-3.5 h-3.5" />,
    },
    not_tested: {
      label: 'Not tested',
      color: 'text-slate-500 dark:text-slate-400',
      icon: <Clock className="w-3.5 h-3.5" />,
    },
    not_configured: {
      label: 'Not configured',
      color: 'text-slate-500 dark:text-slate-400',
      icon: <Info className="w-3.5 h-3.5" />,
    },
    disabled: {
      label: 'Disabled',
      color: 'text-slate-500 dark:text-slate-400',
      icon: <Info className="w-3.5 h-3.5" />,
    },
    archived: {
      label: 'Archived',
      color: 'text-slate-500 dark:text-slate-400',
      icon: <Info className="w-3.5 h-3.5" />,
    },
  };
  const cfg = map[status] ?? {
    label: status,
    color: 'text-slate-600 dark:text-slate-400',
    icon: <Info className="w-3.5 h-3.5" />,
  };
  return (
    <span
      className={`inline-flex items-center gap-1.5 text-xs font-medium whitespace-nowrap ${cfg.color} ${className}`}
    >
      {cfg.icon}
      {cfg.label}
    </span>
  );
};

export const EmptyState: React.FC<{
  icon: React.ReactNode;
  title: string;
  description: string;
  action?: React.ReactNode;
}> = ({ icon, title, description, action }) => (
  <div className="flex flex-col items-center justify-center text-center py-12 px-6 border border-dashed border-[#D6E1F2] dark:border-slate-800 rounded-2xl bg-[#F8FAFF]/60 dark:bg-slate-900/50">
    <div className="w-11 h-11 rounded-xl bg-gradient-to-br from-[#EEF5FF] to-[#F1EDFF] dark:from-slate-800 dark:to-slate-800 flex items-center justify-center text-[#3767F5] dark:text-blue-400 mb-3 shadow-xs">
      {icon}
    </div>
    <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">{title}</h3>
    <p className="mt-1 text-sm text-slate-500 dark:text-slate-400 max-w-md">{description}</p>
    {action && <div className="mt-4">{action}</div>}
  </div>
);

export const Modal: React.FC<{
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  maxWidth?: string;
  children: React.ReactNode;
}> = ({ open, onClose, title, description, maxWidth = 'max-w-lg', children }) => {
  const box = React.useRef<HTMLDivElement>(null);
  const close = React.useRef(onClose);
  close.current = onClose;
  React.useEffect(() => {
    if (!open) return;
    const root = box.current;
    const last = document.activeElement as HTMLElement | null;
    const old = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    if (!root?.contains(last)) root?.focus();
    const keydown = (e: KeyboardEvent) => {
      if (Array.from(document.querySelectorAll('[role="dialog"]')).at(-1) !== root) return;
      if (e.key === 'Escape') {
        e.preventDefault();
        close.current();
        return;
      }
      if (e.key !== 'Tab' || !root) return;
      const items = Array.from(
        root.querySelectorAll<HTMLElement>('a[href],button,input,select,textarea,[tabindex="0"]'),
      ).filter((el) => el.offsetWidth && !el.matches(':disabled'));
      const first = items[0],
        end = items.at(-1);
      if (!first || !end) return;
      if (e.shiftKey && (document.activeElement === first || document.activeElement === root)) {
        e.preventDefault();
        end.focus();
      } else if (!e.shiftKey && document.activeElement === end) {
        e.preventDefault();
        first.focus();
      }
    };
    document.addEventListener('keydown', keydown);
    return () => {
      document.removeEventListener('keydown', keydown);
      document.body.style.overflow = old;
      if (last?.isConnected && !root?.contains(last)) last.focus({ preventScroll: true });
    };
  }, [open]);
  if (!open) return null;
  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/35 backdrop-blur-sm"
      ref={box}
      tabIndex={-1}
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onClick={onClose}
    >
      <div
        className={`min-w-0 w-full ${maxWidth} max-h-[90dvh] flex flex-col rounded-2xl bg-white dark:bg-slate-900 border border-[#E8EDF5] dark:border-slate-800 shadow-[0_24px_80px_-20px_rgba(15,23,42,0.28)]`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 px-5 py-4 border-b border-[#EEF2F8] dark:border-slate-800">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-50">{title}</h2>
            {description && (
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">{description}</p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close dialog"
            className="p-1.5 rounded-xl text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-[#F3F6FC] dark:hover:bg-slate-800 cursor-pointer transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="overflow-y-auto px-5 py-4 flex-1">{children}</div>
      </div>
    </div>,
    document.body,
  );
};

export const ConfirmModal: React.FC<{
  open: boolean;
  title: string;
  description: string;
  confirmLabel?: string;
  onConfirm: () => void;
  onClose: () => void;
}> = ({ open, title, description, confirmLabel = 'Delete', onConfirm, onClose }) => (
  <Modal open={open} onClose={onClose} title={title} maxWidth="max-w-sm">
    <p className="text-sm text-slate-600 dark:text-slate-300">{description}</p>
    <div className="mt-5 flex items-center justify-end gap-2">
      <Button variant="secondary" onClick={onClose}>
        Cancel
      </Button>
      <Button
        variant="danger"
        onClick={() => {
          onConfirm();
          onClose();
        }}
      >
        {confirmLabel}
      </Button>
    </div>
  </Modal>
);

export const ToastStack: React.FC<{
  toasts: ToastItem[];
  onDismiss: (id: string) => void;
}> = ({ toasts, onDismiss }) => {
  if (toasts.length === 0) return null;
  return (
    <div className="pointer-events-none fixed bottom-4 right-4 z-[60] flex flex-col gap-2 max-w-sm w-[calc(100vw-2rem)]">
      {toasts.map((t) => (
        <div
          key={t.id}
          role="status"
          className="max-sm:[&:not(:last-child)]:hidden flex items-start gap-2.5 px-3.5 py-3 rounded-xl bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border border-[#E8EDF5] dark:border-slate-700 shadow-[0_12px_32px_-10px_rgba(15,23,42,0.18)] text-sm"
        >
          {t.tone === 'success' && <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />}
          {t.tone === 'error' && <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />}
          {t.tone === 'warning' && <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />}
          {t.tone === 'info' && <Info className="w-4 h-4 text-[#3767F5] shrink-0 mt-0.5" />}
          <span className="flex-1 min-w-0 break-words text-slate-800 dark:text-slate-100 text-xs leading-relaxed">
            {t.message}
          </span>
          <button
            type="button"
            onClick={() => onDismiss(t.id)}
            aria-label="Dismiss notification"
            className="pointer-events-auto p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      ))}
    </div>
  );
};

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;
  return (
    <div className="fixed bottom-4 left-4 z-50 flex items-center gap-2 rounded-lg bg-amber-600 px-3 py-2 text-xs font-medium text-white shadow-lg">
      <WifiOff className="w-3.5 h-3.5" />
      Offline — reconnect to execute agents and tools.
    </div>
  );
};

export const FieldLabel: React.FC<{ htmlFor?: string; label: string; hint?: string }> = ({
  htmlFor,
  label,
  hint,
}) => (
  <div className="mb-1.5">
    <label htmlFor={htmlFor} className="block text-xs font-medium text-slate-700 dark:text-slate-200">
      {label}
    </label>
    {hint && <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">{hint}</p>}
  </div>
);
