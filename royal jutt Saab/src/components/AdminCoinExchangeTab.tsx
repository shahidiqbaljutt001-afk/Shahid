import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowLeftRight,
  ArrowRight,
  CheckCircle2,
  Coins,
  Power,
  RefreshCw,
  Save,
  ShieldCheck,
} from 'lucide-react';
import { fetchAdminCoinExchangeApi, updateAdminCoinExchangeApi } from '../services/api';
import {
  calculateExchangeReceiveAmount,
  DEFAULT_COIN_EXCHANGE_SETTINGS,
  type AdminCoinExchangeLedgerRecord,
  type CoinExchangeSettings,
} from '../shared/types';

interface AdminCoinExchangeTabProps {
  onNotify: (msg: string) => void;
}

const RATE_PRESETS = [
  { label: '1,000,000 = 500,000 (Default 50% Half)', from: 1_000_000, to: 500_000 },
  { label: '1,000,000 = 1,000,000 (1:1)', from: 1_000_000, to: 1_000_000 },
  { label: '1,000,000 = 250,000 (25%)', from: 1_000_000, to: 250_000 },
];

export const AdminCoinExchangeTab: React.FC<AdminCoinExchangeTabProps> = ({ onNotify }) => {
  const [settings, setSettings] = useState<CoinExchangeSettings>({ ...DEFAULT_COIN_EXCHANGE_SETTINGS });
  const [rateFromInput, setRateFromInput] = useState(String(DEFAULT_COIN_EXCHANGE_SETTINGS.rateFromCoins));
  const [rateToInput, setRateToInput] = useState(String(DEFAULT_COIN_EXCHANGE_SETTINGS.rateToExchangeCoins));
  const [minAmountInput, setMinAmountInput] = useState(String(DEFAULT_COIN_EXCHANGE_SETTINGS.minExchangeAmount));
  const [enabled, setEnabled] = useState<boolean>(DEFAULT_COIN_EXCHANGE_SETTINGS.enabled);

  const [stats, setStats] = useState({
    totalExchanges: 0,
    totalSourceCoins: 0,
    totalExchangeCoinsIssued: 0,
  });
  const [recentExchanges, setRecentExchanges] = useState<AdminCoinExchangeLedgerRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetchAdminCoinExchangeApi();
      setSettings(res.settings);
      setEnabled(res.settings.enabled);
      setRateFromInput(String(res.settings.rateFromCoins));
      setRateToInput(String(res.settings.rateToExchangeCoins));
      setMinAmountInput(String(res.settings.minExchangeAmount));
      setStats(res.stats);
      setRecentExchanges(res.recentExchanges);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to load Coin Exchange controls.');
    } finally {
      setLoading(false);
    }
  }, [onNotify]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const parsedFrom = Math.max(1, Math.floor(Number(rateFromInput) || 0));
  const parsedTo = Math.max(1, Math.floor(Number(rateToInput) || 0));
  const parsedMin = Math.max(1, Math.floor(Number(minAmountInput) || 0));

  const sampleOutFor1M = useMemo(
    () => calculateExchangeReceiveAmount(1_000_000, parsedFrom, parsedTo),
    [parsedFrom, parsedTo]
  );

  const handleSave = async (overrideEnabled?: boolean) => {
    const nextEnabled = typeof overrideEnabled === 'boolean' ? overrideEnabled : enabled;
    if (parsedFrom < 1 || parsedFrom > 1_000_000_000 || parsedTo < 1 || parsedTo > 1_000_000_000) {
      onNotify('Conversion rates must be between 1 and 1,000,000,000.');
      return;
    }
    if (parsedMin < 1 || parsedMin > 100_000_000) {
      onNotify('Minimum exchange amount must be between 1 and 100,000,000.');
      return;
    }

    setSaving(true);
    try {
      const res = await updateAdminCoinExchangeApi({
        enabled: nextEnabled,
        rateFromCoins: parsedFrom,
        rateToExchangeCoins: parsedTo,
        minExchangeAmount: parsedMin,
      });
      setSettings(res.settings);
      setEnabled(res.settings.enabled);
      setRateFromInput(String(res.settings.rateFromCoins));
      setRateToInput(String(res.settings.rateToExchangeCoins));
      setMinAmountInput(String(res.settings.minExchangeAmount));

      onNotify(
        `Coin Exchange ${res.settings.enabled ? 'Enabled' : 'Disabled'} (${res.settings.rateFromCoins.toLocaleString()} → ${res.settings.rateToExchangeCoins.toLocaleString()})`
      );
      void loadData();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to save Coin Exchange settings.');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="p-6 rounded-2xl bg-[#130F1F] border border-white/10 text-center text-sm text-[#B6ACC8]">
        Loading Coin Exchange Admin Controls...
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Header Control Bar */}
      <div className="p-5 rounded-2xl bg-gradient-to-r from-[#24133D] to-[#130F1F] border border-[#D4AF37]/35 flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <h3 className="font-display text-lg font-bold text-[#F3CF65] flex items-center gap-2">
            <ShieldCheck className="w-5 h-5" />
            Admin Coin Exchange Control
          </h3>
          <p className="text-xs text-[#CFC5E3]">
            Configure the live conversion rate between My Own Coins and Exchange Coins, or enable/disable exchanges globally.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={saving}
            onClick={() => void handleSave(!enabled)}
            className={`min-h-[44px] px-4 rounded-xl text-xs font-bold inline-flex items-center gap-2 border transition-colors ${
              enabled
                ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-300 hover:bg-emerald-500/30'
                : 'bg-rose-500/20 border-rose-400/50 text-rose-300 hover:bg-rose-500/30'
            }`}
          >
            <Power className="w-4 h-4" />
            {enabled ? 'Exchanges: ENABLED' : 'Exchanges: DISABLED'}
          </button>

          <button
            type="button"
            disabled={saving}
            onClick={() => void loadData()}
            className="min-h-[44px] px-3.5 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-semibold inline-flex items-center gap-1.5"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Refresh
          </button>
        </div>
      </div>

      {/* Global Stats */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="p-4 rounded-2xl bg-[#130F1F] border border-white/10">
          <div className="text-xs text-[#A89EC0]">Total Exchange Transactions</div>
          <div className="mt-1 text-2xl font-bold text-white font-mono-num">
            {stats.totalExchanges.toLocaleString()}
          </div>
        </div>
        <div className="p-4 rounded-2xl bg-[#130F1F] border border-[#D4AF37]/25">
          <div className="text-xs text-[#F3CF65]">Total Exchange Coins Converted</div>
          <div className="mt-1 text-2xl font-bold text-white font-mono-num">
            {stats.totalSourceCoins.toLocaleString()}
          </div>
        </div>
        <div className="p-4 rounded-2xl bg-[#130F1F] border border-emerald-400/25">
          <div className="text-xs text-emerald-300">Total My Own Coins Issued</div>
          <div className="mt-1 text-2xl font-bold text-emerald-300 font-mono-num">
            {stats.totalExchangeCoinsIssued.toLocaleString()}
          </div>
        </div>
      </div>

      {/* Rate Configuration Form */}
      <div className="p-5 rounded-2xl bg-[#130F1F] border border-white/10 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h4 className="font-display text-base font-bold text-white flex items-center gap-2">
            <ArrowLeftRight className="w-4 h-4 text-[#F3CF65]" />
            Conversion Rate Settings
          </h4>
          {settings.updatedAt && (
            <span className="text-[11px] text-[#8E83A8]">
              Last updated by {settings.updatedBy} · {new Date(settings.updatedAt).toLocaleString()}
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <label className="space-y-1.5 text-xs">
            <span className="text-[#D6CEE8] font-medium block">Exchange Coins (Input Basis)</span>
            <input
              type="number"
              min={1}
              max={1000000000}
              value={rateFromInput}
              onChange={(e) => setRateFromInput(e.target.value)}
              className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#09080D] border border-[#7C3AED]/35 text-sm font-mono-num text-white focus:outline-none focus:border-[#D4AF37]"
            />
          </label>

          <label className="space-y-1.5 text-xs">
            <span className="text-[#D6CEE8] font-medium block">My Own Coins (Output Reward)</span>
            <input
              type="number"
              min={1}
              max={1000000000}
              value={rateToInput}
              onChange={(e) => setRateToInput(e.target.value)}
              className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#09080D] border border-emerald-400/35 text-sm font-mono-num text-white focus:outline-none focus:border-emerald-400"
            />
          </label>

          <label className="space-y-1.5 text-xs">
            <span className="text-[#D6CEE8] font-medium block">Minimum Exchange Amount</span>
            <input
              type="number"
              min={1}
              max={100000000}
              value={minAmountInput}
              onChange={(e) => setMinAmountInput(e.target.value)}
              className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#09080D] border border-white/15 text-sm font-mono-num text-white focus:outline-none focus:border-[#D4AF37]"
            />
          </label>
        </div>

        {/* Presets */}
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs text-[#8E83A8]">Quick Presets:</span>
          {RATE_PRESETS.map((preset) => (
            <button
              key={preset.label}
              type="button"
              onClick={() => {
                setRateFromInput(String(preset.from));
                setRateToInput(String(preset.to));
              }}
              className="min-h-[36px] px-3 rounded-lg bg-[#0B0912] border border-white/10 hover:border-[#D4AF37]/50 text-xs font-mono-num text-[#E6DFF5]"
            >
              {preset.label}
            </button>
          ))}
        </div>

        <div className="p-3.5 rounded-xl bg-[#0B0912] border border-white/10 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="text-[#D6CEE8]">
            Live Preview:{' '}
            <span className="font-mono-num font-bold text-[#F3CF65]">1,000,000</span> Exchange Coins{' '}
            <ArrowRight className="w-3.5 h-3.5 inline mx-0.5 text-[#8E83A8]" />{' '}
            <span className="font-mono-num font-bold text-emerald-300">
              {sampleOutFor1M.toLocaleString()}
            </span>{' '}
            My Own Coins
          </div>

          <label className="inline-flex items-center gap-2 text-xs font-semibold text-white cursor-pointer">
            <input
              type="checkbox"
              checked={enabled}
              onChange={(e) => setEnabled(e.target.checked)}
              className="w-4 h-4 accent-[#D4AF37]"
            />
            Allow Users to Exchange
          </label>
        </div>

        <div className="flex justify-end">
          <button
            type="button"
            disabled={saving}
            onClick={() => void handleSave()}
            className="min-h-[44px] px-6 rounded-xl bg-[#D4AF37] hover:bg-[#F3CF65] text-[#09080D] text-xs font-bold inline-flex items-center gap-2 disabled:opacity-50"
          >
            <Save className="w-4 h-4" />
            {saving ? 'Saving...' : 'Save Coin Exchange Rules'}
          </button>
        </div>
      </div>

      {/* Global Exchange Ledger */}
      <div className="p-5 rounded-2xl bg-[#130F1F] border border-white/10 space-y-3">
        <div className="flex items-center justify-between">
          <h4 className="font-display text-base font-bold text-white flex items-center gap-2">
            <Coins className="w-4 h-4 text-[#F3CF65]" />
            Recent User Coin Exchanges
          </h4>
          <span className="text-xs font-mono-num text-[#8E83A8]">Latest {recentExchanges.length}</span>
        </div>

        <div className="divide-y divide-white/5 max-h-80 overflow-y-auto pr-1">
          {recentExchanges.length === 0 ? (
            <p className="py-8 text-center text-xs text-[#8E83A8]">No user coin exchanges yet.</p>
          ) : (
            recentExchanges.map((tx) => (
              <div key={tx.id} className="py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-white truncate">{tx.displayName}</span>
                    <span className="text-[#8E83A8]">@{tx.username}</span>
                  </div>
                  <div className="text-[11px] text-[#8E83A8] font-mono-num">
                    {new Date(tx.createdAt).toLocaleString()} · Rate {tx.rateFrom.toLocaleString()}→{tx.rateTo.toLocaleString()}
                  </div>
                </div>

                <div className="flex items-center gap-3 font-mono-num">
                  <span className="text-rose-300">-{tx.sourceAmount.toLocaleString()} Own</span>
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                  <span className="text-emerald-300 font-bold">+{tx.receivedAmount.toLocaleString()} Exch</span>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
