import React, { useEffect, useRef, useState } from 'react';
import { CheckCircle2, Coins, LoaderCircle, ShieldCheck, Sparkles } from 'lucide-react';
import {
  capturePayPalCoinPayment,
  createPayPalCoinOrder,
  PAYPAL_COIN_PACKAGES,
} from '../services/api';
import type { UserProfile } from '../shared/types';

const COIN_PACKAGES = PAYPAL_COIN_PACKAGES;

interface PayPalCoinStoreProps {
  user: UserProfile;
  onUserUpdated: (user: UserProfile) => void;
  onNotify: (message: string) => void;
}

export const PayPalCoinStore: React.FC<PayPalCoinStoreProps> = ({
  user,
  onUserUpdated,
  onNotify,
}) => {
  const [selectedId, setSelectedId] = useState(COIN_PACKAGES[1].id);
  const [starting, setStarting] = useState(false);
  const [capturing, setCapturing] = useState(false);
  const captureLock = useRef(false);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const orderId = params.get('paypal_order') || params.get('token');
    if (!orderId || params.get('paypal_cancel') === '1' || captureLock.current) return;
    captureLock.current = true;
    setCapturing(true);
    void capturePayPalCoinPayment(orderId)
      .then((result) => {
        onUserUpdated({
          ...user,
          coins: result.ownCoins,
        });
        onNotify(
          result.duplicate
            ? 'This PayPal purchase was already credited.'
            : `PayPal purchase complete! +${result.coinsCredited.toLocaleString()} Royal Coins`
        );
      })
      .catch((error) => {
        onNotify(error instanceof Error ? error.message : 'Unable to verify this PayPal payment.');
      })
      .finally(() => {
        setCapturing(false);
        const url = new URL(window.location.href);
        url.searchParams.delete('paypal_order');
        url.searchParams.delete('token');
        url.searchParams.delete('PayerID');
        window.history.replaceState({}, '', `${url.pathname}${url.search}${url.hash}`);
      });
  }, [onNotify, onUserUpdated, user]);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('paypal_cancel') === '1') {
      onNotify('PayPal checkout cancelled. No coins were added.');
      const url = new URL(window.location.href);
      url.searchParams.delete('paypal_cancel');
      window.history.replaceState({}, '', `${url.pathname}${url.search}${url.hash}`);
    }
  }, [onNotify]);

  const handlePurchase = async () => {
    if (starting) return;
    setStarting(true);
    try {
      const url = new URL(window.location.href);
      url.searchParams.set('tab', 'wallet');
      url.searchParams.delete('paypal_cancel');
      url.searchParams.delete('paypal_order');
      url.searchParams.delete('token');
      const baseUrl = `${url.origin}${url.pathname}`;
      const returnUrl = `${baseUrl}?tab=wallet`;
      const cancelUrl = `${baseUrl}?tab=wallet&paypal_cancel=1`;
      const packageId = selectedId;
      const order = await createPayPalCoinOrder(packageId, returnUrl, cancelUrl);
      window.location.assign(order.approvalUrl);
    } catch (error) {
      onNotify(error instanceof Error ? error.message : 'Unable to start PayPal checkout.');
      setStarting(false);
    }
  };

  return (
    <section className="p-5 rounded-2xl bg-gradient-to-br from-[#17112B] via-[#100B1D] to-[#0B0912] border border-[#D4AF37]/35 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-lg font-bold text-[#F3CF65] flex items-center gap-2">
            <Coins className="w-5 h-5" />
            Royal Coin Store
          </h2>
          <p className="text-xs text-[#A89EC0]">Secure PayPal checkout · coins credited after verified capture</p>
        </div>
        <div className="px-3 py-2 rounded-xl bg-[#09080D] border border-emerald-400/30 text-right">
          <div className="text-[10px] text-[#A89EC0] flex items-center justify-end gap-1">
            <ShieldCheck className="w-3 h-3 text-emerald-400" /> Your balance
          </div>
          <div className="text-sm font-mono-num font-bold text-[#F3CF65]">{user.coins.toLocaleString()} coins</div>
        </div>
      </div>

      {capturing && (
        <div className="p-3 rounded-xl bg-blue-950/40 border border-blue-400/30 text-xs text-blue-100 flex items-center gap-2">
          <LoaderCircle className="w-4 h-4 animate-spin" />
          Verifying your PayPal payment and crediting coins...
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        {COIN_PACKAGES.map((pkg) => {
          const selected = selectedId === pkg.id;
          const total = pkg.coins + pkg.bonusCoins;
          return (
            <button
              key={pkg.id}
              type="button"
              disabled={starting || capturing}
              onClick={() => setSelectedId(pkg.id)}
              className={`relative p-4 rounded-2xl border text-left space-y-3 transition-all disabled:opacity-60 ${
                selected
                  ? 'bg-gradient-to-b from-[#2A1A4C] to-[#150C2A] border-[#D4AF37] shadow-[0_0_22px_rgba(212,175,55,0.20)]'
                  : 'bg-[#0B0912] border-white/10 hover:border-white/25'
              }`}
            >
              {pkg.popular && (
                <span className="absolute -top-2 right-3 px-2 py-0.5 rounded-full bg-[#D4AF37] text-[#09080D] text-[9px] font-black uppercase">
                  Most Popular
                </span>
              )}
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-white">{pkg.name}</span>
                {selected && <CheckCircle2 className="w-4 h-4 text-emerald-400" />}
              </div>
              <div>
                <div className="text-xl font-mono-num font-black text-[#F3CF65]">
                  {total.toLocaleString()}
                </div>
                <div className="text-[10px] text-emerald-300">
                  {pkg.coins.toLocaleString()} + {pkg.bonusCoins.toLocaleString()} bonus
                </div>
              </div>
              <div className="pt-2 border-t border-white/10 flex items-center justify-between">
                <span className="text-[11px] text-[#A89EC0]">PayPal</span>
                <span className="text-sm font-bold text-white">${pkg.priceUsd.toFixed(2)}</span>
              </div>
            </button>
          );
        })}
      </div>

      <button
        type="button"
        disabled={starting || capturing}
        onClick={handlePurchase}
        className="w-full min-h-[50px] rounded-xl bg-[#FFC439] hover:bg-[#FFD160] text-[#111827] text-sm font-extrabold inline-flex items-center justify-center gap-2 disabled:opacity-60"
      >
        {starting ? (
          <>
            <LoaderCircle className="w-4 h-4 animate-spin" /> Opening PayPal...
          </>
        ) : (
          <>
            <Sparkles className="w-4 h-4" /> Buy with PayPal
          </>
        )}
      </button>
    </section>
  );
};
