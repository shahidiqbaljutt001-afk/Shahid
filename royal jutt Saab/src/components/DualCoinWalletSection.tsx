import React, { useMemo, useRef, useState } from 'react';
import {
  ArrowLeftRight,
  ArrowRight,
  CheckCircle2,
  Clock,
  Coins,
  History,
  Lock,
  Sparkles,
  Wallet,
} from 'lucide-react';
import { exchangeCoinsApi } from '../services/api';
import {
  calculateExchangeReceiveAmount,
  type CoinExchangeRecord,
  type CoinExchangeSettings,
  type UserProfile,
} from '../shared/types';

interface DualCoinWalletSectionProps {
  user: UserProfile;
  exchangeSettings: CoinExchangeSettings;
  exchangeHistory: CoinExchangeRecord[];
  onExchangeCompleted: (payload: {
    user: UserProfile;
    record: CoinExchangeRecord;
    exchangeSettings: CoinExchangeSettings;
    exchangeHistory: CoinExchangeRecord[];
  }) => void;
  onSettingsUpdated?: (settings: CoinExchangeSettings) => void;
  onNotify: (msg: string) => void;
}

const QUICK_AMOUNTS = [
  { label: '100K', value: 100_000 },
  { label: '500K', value: 500_000 },
  { label: '1M', value: 1_000_000 },
  { label: '5M', value: 5_000_000 },
];

function createIdempotencyKey(): string {
  const raw =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().replace(/-/g, '')
      : `${Date.now()}_${Math.random().toString(36).slice(2, 12)}`;
  return `exch_${raw}`.slice(0, 64);
}

export const DualCoinWalletSection: React.FC<DualCoinWalletSectionProps> = ({
  user,
  exchangeSettings,
  exchangeHistory,
  onExchangeCompleted,
  onSettingsUpdated,
  onNotify,
}) => {
  const [amountInput, setAmountInput] = useState<string>('1000000');
  const [submitting, setSubmitting] = useState(false);
  const [lastReceipt, setLastReceipt] = useState<CoinExchangeRecord | null>(null);
  const submitLockRef = useRef(false);
  const pendingKeyRef = useRef<string | null>(null);

  const ownCoins = Math.max(0, Math.floor(user.coins ?? 0));
  const exchangeCoins = Math.max(0, Math.floor(user.exchangeCoins ?? 0));

  const parsedAmount = useMemo(() => {
    const digits = amountInput.replace(/[^0-9]/g, '');
    if (!digits) return 0;
    const n = Number(digits);
    return Number.isSafeInteger(n) && n > 0 ? n : 0;
  }, [amountInput]);

  const calculatedReceive = useMemo(
    () => calculateExchangeReceiveAmount(
      parsedAmount,
      exchangeSettings.rateFromCoins,
      exchangeSettings.rateToExchangeCoins
    ),
    [parsedAmount, exchangeSettings.rateFromCoins, exchangeSettings.rateToExchangeCoins]
  );

  const validationError = useMemo(() => {
    if (!exchangeSettings.enabled) return 'Coin exchange is currently paused by the Admin.';
    if (parsedAmount <= 0) return 'Enter the amount of Exchange Coins to exchange.';
    if (parsedAmount < exchangeSettings.minExchangeAmount) {
      return `Minimum exchange is ${exchangeSettings.minExchangeAmount.toLocaleString()} Exchange Coins.`;
    }
    if (parsedAmount > exchangeCoins) {
      return `Insufficient Exchange Coins (Available: ${exchangeCoins.toLocaleString()}).`;
    }
    if (calculatedReceive <= 0) {
      return 'Amount is too small to yield at least 1 My Own Coin at the current exchange rate.';
    }
    return null;
  }, [exchangeSettings, parsedAmount, exchangeCoins, calculatedReceive]);

  const handleAmountChange = (val: string) => {
    const cleaned = val.replace(/[^0-9]/g, '').slice(0, 12);
    setAmountInput(cleaned);
    pendingKeyRef.current = null;
  };

  const handleExchangeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitLockRef.current || submitting || validationError) return;
    submitLockRef.current = true;
    setSubmitting(true);

    const idempotencyKey = pendingKeyRef.current || createIdempotencyKey();
    pendingKeyRef.current = idempotencyKey;

    try {
      const res = await exchangeCoinsApi(parsedAmount, idempotencyKey);
      pendingKeyRef.current = null;
      setLastReceipt(res.record);
      onExchangeCompleted({
        user: res.user,
        record: res.record,
        exchangeSettings: res.exchangeSettings,
        exchangeHistory: res.exchangeHistory,
      });
      if (res.duplicate) {
        onNotify('This exchange transaction was already processed safely.');
      } else {
        onNotify(
          `Exchanged ${res.record.sourceAmount.toLocaleString()} Exchange Coins → +${res.record.receivedAmount.toLocaleString()} My Own Coins!`
        );
      }
    } catch (err) {
      pendingKeyRef.current = null;
      onNotify(err instanceof Error ? err.message : 'Unable to complete coin exchange.');
    } finally {
      submitLockRef.current = false;
      setSubmitting(false);
    }
  };

  const remainingExchangeCoins = Math.max(0, exchangeCoins - parsedAmount);

  return (
    <section className="space-y-5">
      {/* Dual Coin Wallet Balance Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="relative overflow-hidden p-5 rounded-2xl bg-gradient-to-br from-[#23173A] via-[#150E26] to-[#0B0912] border border-[#D4AF37]/40 shadow-lg">
          <div className="flex items-start justify-between gap-3">
            <div className="space-y-1">
              <div className="text-xs font-semibold uppercase tracking-wider text-[#F3CF65] flex items-center gap-1.5">
                <Wallet className="w-3.5 h-3.5" />
                My Own Coins
              </div>
              <div className="text-2xl sm:text-3xl font-bold text-white font-mono-num tracking-tight">
                {ownCoins.toLocaleString()}
              </div>
            </div>
            <div className="w-11 h-11 rounded-xl bg-[#D4AF37]/15 border border-[#D4AF37]/40 flex items-center justify-center shrink-0">
              <Coins className="w-5 h-5 text-[#F3CF65]" />
            </div>
          </div>
          <p className="mt-3 text-xs text-[#B6ACC8]">
            Primary wallet balance used for sending gifts, room games &amp; wardrobe unlocks.
          </p>
        </div>

        <div className="relative overflow-hidden p-5 rounded-2xl bg-gradient-to-br from-[#0F2925] via-[#101C22] to-[#090D12] border border-emerald-400/35 shadow-lg">
          <div className="flex items-start justify-between gap-3">
            <div className="space-y-1">
              <div className="text-xs font-semibold uppercase tracking-wider text-emerald-300 flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5" />
                Exchange Coins
              </div>
              <div className="text-2xl sm:text-3xl font-bold text-white font-mono-num tracking-tight">
                {exchangeCoins.toLocaleString()}
              </div>
            </div>
            <div className="w-11 h-11 rounded-xl bg-emerald-500/15 border border-emerald-400/40 flex items-center justify-center shrink-0">
              <ArrowLeftRight className="w-5 h-5 text-emerald-300" />
            </div>
          </div>
          <p className="mt-3 text-xs text-[#B6D2CA]">
            100% of gift coins received from gifters land in Exchange Coins directly (not My Own Account). Exchange them at the active rate ({Math.round((exchangeSettings.rateToExchangeCoins / Math.max(1, exchangeSettings.rateFromCoins)) * 100)}%).
          </p>
        </div>
      </div>

      {/* Coin Exchange Converter + Transaction History */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Coin Exchange Panel */}
        <form
          onSubmit={handleExchangeSubmit}
          className="lg:col-span-6 p-5 rounded-2xl bg-[#130F1F] border border-[#D4AF37]/25 space-y-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-lg font-bold text-[#F3CF65] flex items-center gap-2">
                <ArrowLeftRight className="w-5 h-5" />
                Coin Exchange
              </h2>
              <p className="text-xs text-[#A89EC0]">
                Convert Exchange Coins into My Own Coins (e.g. 1,000,000 → {calculateExchangeReceiveAmount(1_000_000, exchangeSettings.rateFromCoins, exchangeSettings.rateToExchangeCoins).toLocaleString()}, 100,000 → {calculateExchangeReceiveAmount(100_000, exchangeSettings.rateFromCoins, exchangeSettings.rateToExchangeCoins).toLocaleString()}).
              </p>
            </div>
            <span
              className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border ${
                exchangeSettings.enabled
                  ? 'bg-emerald-500/15 border-emerald-400/40 text-emerald-300'
                  : 'bg-rose-500/15 border-rose-400/40 text-rose-300'
              }`}
            >
              {exchangeSettings.enabled ? 'Exchange Active' : 'Paused by Admin'}
            </span>
          </div>

          {/* Live Rate Banner */}
          <div className="p-3.5 rounded-xl bg-[#0B0912] border border-white/10 flex flex-wrap items-center justify-between gap-2">
            <div className="text-xs text-[#D6CEE8]">
              <span className="text-[#8E83A8]">Current Rate: </span>
              <span className="font-mono-num font-bold text-emerald-300">
              {exchangeSettings.rateFromCoins.toLocaleString()}
              </span>{' '}
              Exchange Coins{' '}
              <ArrowRight className="w-3.5 h-3.5 inline mx-0.5 text-[#A89EC0]" />{' '}
              <span className="font-mono-num font-bold text-[#F3CF65]">
                {exchangeSettings.rateToExchangeCoins.toLocaleString()}
              </span>{' '}
              My Own Coins
            </div>
            <span className="text-[11px] font-mono-num font-semibold text-[#C4B5FD]">
              Min {exchangeSettings.minExchangeAmount.toLocaleString()}
            </span>
          </div>

          {!exchangeSettings.enabled && (
            <div className="p-3.5 rounded-xl bg-rose-950/35 border border-rose-500/40 text-xs text-rose-200 flex items-center gap-2">
              <Lock className="w-4 h-4 text-rose-400 shrink-0" />
              Coin Exchange is currently disabled by the Admin. Your balances remain safe.
            </div>
          )}

          {/* Amount Input */}
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs">
              <label htmlFor="coin-exchange-amount" className="font-medium text-[#D6CEE8]">
                Amount to Exchange (Exchange Coins)
              </label>
              <span className="text-[#8E83A8] font-mono-num">
                Avail: {exchangeCoins.toLocaleString()}
              </span>
            </div>
            <div className="relative">
              <input
                id="coin-exchange-amount"
                type="text"
                inputMode="numeric"
                pattern="[0-9]*"
                value={amountInput}
                onChange={(e) => handleAmountChange(e.target.value)}
                disabled={!exchangeSettings.enabled || submitting}
                placeholder="Enter coin amount (e.g. 1000000)"
                className="w-full min-h-[48px] pl-4 pr-20 rounded-xl bg-[#09080D] border border-[#7C3AED]/40 text-base font-mono-num font-bold text-white placeholder-[#685F80] focus:outline-none focus:border-[#D4AF37] disabled:opacity-50"
              />
              <button
                type="button"
                disabled={!exchangeSettings.enabled || submitting || exchangeCoins <= 0}
                onClick={() => handleAmountChange(String(exchangeCoins))}
                className="absolute right-2 top-1/2 -translate-y-1/2 min-h-[34px] px-3 rounded-lg bg-[#D4AF37]/20 hover:bg-[#D4AF37]/35 text-[#F3CF65] text-xs font-bold disabled:opacity-40"
              >
                MAX
              </button>
            </div>

            {/* Quick Presets */}
            <div className="grid grid-cols-4 gap-2">
              {QUICK_AMOUNTS.map((preset) => (
                <button
                  key={preset.label}
                  type="button"
                  disabled={!exchangeSettings.enabled || submitting}
                  onClick={() => handleAmountChange(String(preset.value))}
                  className={`min-h-[40px] rounded-xl border text-xs font-mono-num font-bold transition-colors disabled:opacity-40 ${
                    parsedAmount === preset.value
                      ? 'bg-[#D4AF37]/20 border-[#D4AF37] text-[#F3CF65]'
                      : 'bg-[#0B0912] border-white/10 text-[#C4B5FD] hover:border-white/30'
                  }`}
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </div>

          {/* Automatic Calculation Box */}
          <div className="p-4 rounded-xl bg-gradient-to-r from-[#17112B] to-[#0D211E] border border-[#D4AF37]/35 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs text-[#F3CF65]">My Own Coins You Will Receive</span>
              <span className="text-xl font-bold text-[#F3CF65] font-mono-num">
                +{calculatedReceive.toLocaleString()}
              </span>
            </div>
            <div className="flex items-center justify-between gap-2 text-[11px] text-[#8E83A8] border-t border-white/10 pt-2 font-mono-num">
              <span>Exchange Coins After Exchange</span>
              <span className={parsedAmount > exchangeCoins ? 'text-rose-400 font-bold' : 'text-[#D6CEE8]'}>
                {parsedAmount > exchangeCoins ? 'Insufficient balance' : remainingExchangeCoins.toLocaleString()}
              </span>
            </div>
          </div>

          {validationError && parsedAmount > 0 && exchangeSettings.enabled && (
            <p className="text-xs text-rose-300 font-medium">{validationError}</p>
          )}

          {lastReceipt && (
            <div className="p-3 rounded-xl bg-emerald-950/35 border border-emerald-500/40 text-xs text-emerald-200 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
              <span>
                Completed: <strong className="font-mono-num">{lastReceipt.sourceAmount.toLocaleString()}</strong> Exchange Coins →{' '}
                <strong className="font-mono-num">+{lastReceipt.receivedAmount.toLocaleString()}</strong> My Own Coins
              </span>
            </div>
          )}

          <button
            type="submit"
            disabled={Boolean(validationError) || submitting}
            className="w-full min-h-[48px] rounded-xl bg-gradient-to-r from-[#D4AF37] to-[#F3CF65] hover:brightness-105 text-[#09080D] text-sm font-bold inline-flex items-center justify-center gap-2 shadow-lg disabled:opacity-45 disabled:cursor-not-allowed transition-all"
          >
            <ArrowLeftRight className="w-4 h-4" />
            {submitting
              ? 'Exchanging Securely...'
              : calculatedReceive > 0
                ? `Exchange ${parsedAmount.toLocaleString()} → +${calculatedReceive.toLocaleString()} Coins`
                : 'Exchange Coins'}
          </button>
        </form>

        {/* Exchange Transaction History */}
        <div className="lg:col-span-6 p-5 rounded-2xl bg-[#130F1F] border border-white/10 flex flex-col gap-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-lg font-bold text-white flex items-center gap-2">
                <History className="w-5 h-5 text-[#F3CF65]" />
                Exchange History
              </h2>
              <p className="text-xs text-[#A89EC0]">
                Permanent record of all coin exchanges with date, time &amp; amounts.
              </p>
            </div>
            <span className="text-xs font-mono-num text-[#8E83A8]">
              {exchangeHistory.length} {exchangeHistory.length === 1 ? 'record' : 'records'}
            </span>
          </div>

          <div className="divide-y divide-white/5 max-h-[380px] overflow-y-auto pr-1">
            {exchangeHistory.length === 0 ? (
              <div className="py-12 text-center space-y-1.5">
                <Clock className="w-7 h-7 text-[#685F80] mx-auto" />
                <p className="text-xs text-[#8E83A8]">No exchanges or gift receipts recorded yet.</p>
                <p className="text-[11px] text-[#685F80]">
                  Exchange coins or receive a room gift to see permanent history here.
                </p>
              </div>
            ) : (
              exchangeHistory.map((tx) => {
                const dt = new Date(tx.createdAt);
                const dateLabel = Number.isNaN(dt.getTime())
                  ? tx.createdAt
                  : dt.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
                const timeLabel = Number.isNaN(dt.getTime())
                  ? ''
                  : dt.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit', second: '2-digit' });

                return (
                  <div key={tx.id} className="py-3 flex items-center justify-between gap-3">
                    <div className="min-w-0 space-y-0.5">
                      {tx.type === 'gift_received' ? (
                        <div className="text-xs font-semibold text-white">
                          <span className="font-mono-num text-emerald-300">
                            +{tx.receivedAmount.toLocaleString()} Exchange Coins
                          </span>
                          <span className="text-[#8E83A8]"> · {tx.giftName || 'Room gift'}</span>
                          <span className="text-[#8E83A8]"> from {tx.sourceName || 'a member'}</span>
                        </div>
                      ) : (
                        <div className="text-xs font-semibold text-white flex flex-wrap items-center gap-1.5">
                          <span className="font-mono-num text-emerald-300">
                            -{tx.sourceAmount.toLocaleString()}
                          </span>
                          <span className="text-[#8E83A8]">Exchange</span>
                          <ArrowRight className="w-3 h-3 text-[#8E83A8]" />
                          <span className="font-mono-num text-[#F3CF65]">
                            +{tx.receivedAmount.toLocaleString()}
                          </span>
                          <span className="text-[#8E83A8]">My Own</span>
                        </div>
                      )}
                      <div className="text-[11px] text-[#8E83A8] font-mono-num">
                        {dateLabel}
                        {timeLabel ? ` · ${timeLabel}` : ''}
                        {tx.type === 'gift_received'
                          ? ' · Gift received'
                          : ` · Rate ${tx.rateFrom.toLocaleString()} → ${tx.rateTo.toLocaleString()}`}
                      </div>
                    </div>

                    <div className="text-right shrink-0 font-mono-num">
                      <div className="text-xs font-bold text-[#F3CF65]">
                        +{tx.receivedAmount.toLocaleString()}
                      </div>
                      <div className="text-[10px] text-[#685F80]">
                        {tx.type === 'gift_received'
                          ? `Exchange Bal: ${tx.exchangeCoinsAfter.toLocaleString()}`
                          : `Own Bal: ${tx.ownCoinsAfter.toLocaleString()}`}
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>
    </section>
  );
};
