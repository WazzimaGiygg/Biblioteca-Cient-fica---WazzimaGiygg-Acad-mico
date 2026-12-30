import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import type { ErrorReportPrefill } from '../types/errorReport';
import { ErrorReportModal } from '../components/ErrorReportModal';

interface ErrorReportContextValue {
  openErrorReport: (prefill?: ErrorReportPrefill) => void;
  closeErrorReport: () => void;
}

const ErrorReportContext = createContext<ErrorReportContextValue | null>(null);

export const REPORT_ERROR_EVENT = 'wazzima:report-error';

export function dispatchOpenErrorReport(prefill?: ErrorReportPrefill): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent<ErrorReportPrefill>(REPORT_ERROR_EVENT, { detail: prefill || {} }));
}

export function ErrorReportProvider({ children }: { children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const [prefill, setPrefill] = useState<ErrorReportPrefill | undefined>(undefined);

  const openErrorReport = useCallback((nextPrefill?: ErrorReportPrefill) => {
    setPrefill(nextPrefill);
    setOpen(true);
  }, []);

  const closeErrorReport = useCallback(() => {
    setOpen(false);
  }, []);

  useEffect(() => {
    const handleEvent = (event: Event) => {
      const custom = event as CustomEvent<ErrorReportPrefill | undefined>;
      openErrorReport(custom.detail);
    };
    window.addEventListener(REPORT_ERROR_EVENT, handleEvent);
    return () => window.removeEventListener(REPORT_ERROR_EVENT, handleEvent);
  }, [openErrorReport]);

  return (
    <ErrorReportContext.Provider value={{ openErrorReport, closeErrorReport }}>
      {children}
      <ErrorReportModal open={open} prefill={prefill} onClose={closeErrorReport} />
    </ErrorReportContext.Provider>
  );
}

export function useErrorReport(): ErrorReportContextValue {
  const ctx = useContext(ErrorReportContext);
  if (!ctx) {
    throw new Error('useErrorReport must be used within an ErrorReportProvider');
  }
  return ctx;
}
