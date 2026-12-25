import {Component, type ErrorInfo, type ReactNode} from 'react';
import {createRoot} from 'react-dom/client';
import {registerSW} from 'virtual:pwa-register';
import App from './App.tsx';
import './index.css';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

class AppErrorBoundary extends Component<{children: ReactNode}, ErrorBoundaryState> {
  state: ErrorBoundaryState = {hasError: false, message: ''};

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error?.message || 'An unexpected error occurred while loading ROYAL JUTT.',
    };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('ROYAL JUTT render error:', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen w-full bg-[#09080D] text-[#F7F3EB] flex items-center justify-center p-6">
          <div className="w-full max-w-sm rounded-2xl border border-[#F3CF65]/30 bg-[#14111F] p-6 text-center shadow-2xl">
            <h1 className="text-lg font-bold tracking-wide text-[#F3CF65]">ROYAL JUTT</h1>
            <p className="mt-2 text-sm text-[#E5DFD3]/80">
              Something interrupted the screen. Tap reload to continue.
            </p>
            {this.state.message && (
              <p className="mt-3 rounded-lg bg-[#09080D]/80 px-3 py-2 text-xs font-mono text-[#FCA5A5] break-words">
                {this.state.message}
              </p>
            )}
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-5 w-full rounded-xl bg-[#F3CF65] px-4 py-2.5 text-sm font-semibold text-[#09080D] transition hover:bg-[#F7DC88]"
            >
              Reload App
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

function isTopLevelWindow(): boolean {
  try {
    return window.self === window.top;
  } catch {
    return false;
  }
}

if (import.meta.env.PROD && isTopLevelWindow()) {
  try {
    registerSW({immediate: true});
  } catch {
    // Ignore SW registration failures inside restricted WebViews.
  }
} else {
  try {
    if ('serviceWorker' in navigator && typeof navigator.serviceWorker.getRegistrations === 'function') {
      navigator.serviceWorker
        .getRegistrations()
        .then((registrations) => Promise.all(registrations.map((reg) => reg.unregister())))
        .catch(() => {});
    }
    if ('caches' in window && typeof window.caches.keys === 'function') {
      window.caches
        .keys()
        .then((keys) => Promise.all(keys.map((key) => window.caches.delete(key))))
        .catch(() => {});
    }
  } catch {
    // Ignore storage/SW access restrictions inside preview iframes.
  }
}

const rootEl = document.getElementById('root');
if (rootEl) {
  createRoot(rootEl).render(
    <AppErrorBoundary>
      <App />
    </AppErrorBoundary>
  );
}

