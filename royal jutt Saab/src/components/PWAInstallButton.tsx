import React, { useState } from 'react';
import { Download, RefreshCw, Smartphone, WifiOff, X } from 'lucide-react';
import { useOnlineStatus, usePWAInstall } from '../hooks/usePWAInstall';

export const PWAInstallButton: React.FC = () => {
  const { isInstallable, isInstalled, isIOS, isAndroid, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState<'ios' | 'android' | null>(null);

  if (isInstalled) {
    return null;
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={install}
        className="min-h-[40px] px-3 py-1.5 rounded-xl bg-[#7C3AED] hover:bg-[#9333EA] border border-[#D4AF37]/40 text-white text-xs font-bold whitespace-nowrap shrink-0 flex items-center gap-1.5 shadow-lg transition-colors"
      >
        <Download className="w-3.5 h-3.5 text-[#F3CF65]" />
        <span>Install App</span>
      </button>
    );
  }

  if (isAndroid || isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowGuide(isIOS ? 'ios' : 'android')}
          className="min-h-[40px] px-3 py-1.5 rounded-xl bg-[#161224] hover:bg-[#1E1832] border border-[#D4AF37]/30 text-[#F3CF65] text-xs font-semibold whitespace-nowrap shrink-0 flex items-center gap-1.5 transition-colors"
        >
          <Smartphone className="w-3.5 h-3.5" />
          <span>Install App</span>
        </button>

        {showGuide && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4">
            <div className="w-full max-w-sm rounded-2xl bg-[#130F1F] border border-[#D4AF37]/40 p-6 shadow-2xl space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="font-display text-lg font-bold text-[#F3CF65]">
                  {showGuide === 'ios' ? 'Install on iPhone / iPad' : 'Install ROYAL JUTT on Android'}
                </h3>
                <button
                  type="button"
                  onClick={() => setShowGuide(null)}
                  className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-[#A89EC0] hover:text-white"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              {showGuide === 'ios' ? (
                <p className="text-xs text-[#D6CEE8] leading-relaxed">
                  1. Tap the <strong>Share</strong> button in the Safari toolbar.
                  <br />
                  2. Scroll down and tap <strong>Add to Home Screen</strong>.
                  <br />
                  3. Tap <strong>Add</strong> to launch ROYAL JUTT full-screen.
                </p>
              ) : (
                <p className="text-xs text-[#D6CEE8] leading-relaxed">
                  1. Tap the browser menu (<strong>⋮</strong>) at the top-right corner in Chrome.
                  <br />
                  2. Tap <strong>Add to Home screen</strong> or <strong>Install app</strong>.
                  <br />
                  3. Tap <strong>Install</strong> to add the ROYAL JUTT Android app icon.
                </p>
              )}
              <button
                type="button"
                onClick={() => setShowGuide(null)}
                className="w-full min-h-[44px] rounded-xl bg-[#D4AF37] hover:bg-[#F3CF65] text-[#09080D] text-xs font-bold"
              >
                Got It
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div className="fixed bottom-20 md:bottom-6 left-4 z-50 flex items-center gap-2.5 rounded-xl bg-amber-600/95 border border-amber-300/40 px-3.5 py-2 text-xs font-semibold text-white shadow-xl backdrop-blur-md">
      <WifiOff className="w-3.5 h-3.5 shrink-0" />
      <span>Offline Mode — Cached interface active</span>
      <button
        type="button"
        onClick={() => window.location.reload()}
        className="ml-1 inline-flex items-center gap-1 rounded-lg bg-black/25 px-2 py-1 text-[11px] font-bold hover:bg-black/40"
      >
        <RefreshCw className="w-3 h-3" />
        <span>Retry</span>
      </button>
    </div>
  );
};
