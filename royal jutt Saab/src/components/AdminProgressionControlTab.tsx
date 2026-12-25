import React, { useEffect, useState } from 'react';
import { Crown, Flame, Gamepad2, Gift, RotateCcw, Save, ShieldCheck } from 'lucide-react';
import {
  DEFAULT_PROGRESSION_SETTINGS,
  sanitizeProgressionSettings,
  xpToReachLevel,
  type ProgressionSettings,
} from '../shared/levels';
import { fetchProgressionConfigApi, updateProgressionConfigApi } from '../services/api';

interface AdminProgressionControlTabProps {
  onNotify: (msg: string) => void;
}

const PREVIEW_LEVELS = [1, 5, 10, 25, 50, 75, 100];

export const AdminProgressionControlTab: React.FC<AdminProgressionControlTabProps> = ({
  onNotify,
}) => {
  const [config, setConfig] = useState<ProgressionSettings>({ ...DEFAULT_PROGRESSION_SETTINGS });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const res = await fetchProgressionConfigApi();
        if (active && res?.config) {
          setConfig(sanitizeProgressionSettings(res.config));
        }
      } catch {
        // Keep defaults
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  const setNum = (key: keyof ProgressionSettings, value: string, isFloat = false) => {
    const parsed = isFloat ? parseFloat(value) : parseInt(value, 10);
    setConfig((prev) => ({
      ...prev,
      [key]: Number.isFinite(parsed) ? parsed : 0,
    }));
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      const cleaned = sanitizeProgressionSettings(config);
      const res = await updateProgressionConfigApi(cleaned);
      setConfig(res.config);

      onNotify('Levels & Combo settings saved!');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to save settings.');
    } finally {
      setSaving(false);
    }
  };

  const handleReset = () => {
    setConfig({ ...DEFAULT_PROGRESSION_SETTINGS });
    onNotify('Defaults loaded — tap Save Settings to apply.');
  };

  if (loading) {
    return (
      <div className="p-6 rounded-2xl bg-[#161024] border border-white/10 text-center text-sm text-[#B6ACC8]">
        Loading progression &amp; combo settings...
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="p-4 rounded-2xl bg-gradient-to-r from-[#24133D] to-[#1A0E2D] border border-[#D4AF37]/40 flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-1">
          <h3 className="font-display text-base font-bold text-[#F3CF65] flex items-center gap-2">
            <ShieldCheck className="w-5 h-5" />
            Owner Control: 3 Levels &amp; Gift Combo
          </h3>
          <p className="text-xs text-[#CFC5E3]">
            Configure XP rewards, Level 1–100 curves, and TikTok-style Combo settings. Normal users cannot edit these values.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleReset}
            className="min-h-[40px] px-3 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-bold inline-flex items-center gap-1.5"
          >
            <RotateCcw className="w-3.5 h-3.5" /> Defaults
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={() => void handleSave()}
            className="min-h-[40px] px-4 rounded-xl bg-[#D4AF37] hover:bg-[#F3CF65] text-[#09080D] text-xs font-bold inline-flex items-center gap-1.5 disabled:opacity-50"
          >
            <Save className="w-3.5 h-3.5" />
            {saving ? 'Saving...' : 'Save Settings'}
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* 1. Combo Gift Settings */}
        <section className="p-4 rounded-2xl bg-[#1A102B] border border-[#F59E0B]/35 space-y-3">
          <div className="flex items-center justify-between">
            <h4 className="text-sm font-bold text-[#FDE68A] flex items-center gap-2">
              <Flame className="w-4 h-4 text-[#F97316]" /> Gift Combo Settings
            </h4>
            <label className="inline-flex items-center gap-2 text-xs font-bold text-white cursor-pointer">
              <input
                type="checkbox"
                checked={config.comboEnabled}
                onChange={(e) => setConfig((p) => ({ ...p, comboEnabled: e.target.checked }))}
                className="accent-[#D4AF37] w-4 h-4"
              />
              {config.comboEnabled ? 'Enabled' : 'Disabled'}
            </label>
          </div>
          <div className="grid grid-cols-2 gap-2.5 text-xs">
            <label className="space-y-1">
              <span className="text-[#C4B5FD]">Combo Window (ms)</span>
              <input
                type="number"
                min={1500}
                max={12000}
                value={config.comboWindowMs}
                onChange={(e) => setNum('comboWindowMs', e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-[#0D061A] border border-white/15 text-white font-mono-num"
              />
            </label>
            <label className="space-y-1">
              <span className="text-[#C4B5FD]">Max Combo Burst</span>
              <input
                type="number"
                min={2}
                max={999}
                value={config.comboMaxBurst}
                onChange={(e) => setNum('comboMaxBurst', e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-[#0D061A] border border-white/15 text-white font-mono-num"
              />
            </label>
            <label className="space-y-1">
              <span className="text-[#C4B5FD]">Bonus XP Threshold (×)</span>
              <input
                type="number"
                min={2}
                max={100}
                value={config.comboBonusThreshold}
                onChange={(e) => setNum('comboBonusThreshold', e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-[#0D061A] border border-white/15 text-white font-mono-num"
              />
            </label>
            <label className="space-y-1">
              <span className="text-[#C4B5FD]">Combo Bonus Gifting XP %</span>
              <input
                type="number"
                min={0}
                max={200}
                value={config.comboBonusXpPct}
                onChange={(e) => setNum('comboBonusXpPct', e.target.value, true)}
                className="w-full px-3 py-2 rounded-xl bg-[#0D061A] border border-white/15 text-white font-mono-num"
              />
            </label>
          </div>
          <div className="text-[10px] text-white/60">
            Active milestones: {config.comboMilestones.map((m) => `x${m}`).join(', ')}
          </div>
        </section>

        {/* 2. User ID Level (1-100) */}
        <section className="p-4 rounded-2xl bg-[#1A102B] border border-[#A855F7]/35 space-y-3">
          <h4 className="text-sm font-bold text-[#D8B4FE] flex items-center gap-2">
            <Crown className="w-4 h-4 text-[#F3CF65]" /> User ID Level (Lv.1–100)
          </h4>
          <div className="grid grid-cols-2 gap-2.5 text-xs">
            <label className="space-y-1">
              <span className="text-[#C4B5FD]">Base XP (Lv.1→2)</span>
              <input
                type="number"
                value={config.idBaseXp}
                onChange={(e) => setNum('idBaseXp', e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-[#0D061A] border border-white/15 text-white font-mono-num"
              />
            </label>
            <label className="space-y-1">
              <span className="text-[#C4B5FD]">Growth per Level</span>
              <input
                type="number"
                value={config.idGrowthPerLevel}
                onChange={(e) => setNum('idGrowthPerLevel', e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-[#0D061A] border border-white/15 text-white font-mono-num"
              />
            </label>
            <label className="space-y-1">
              <span className="text-[#C4B5FD]">Daily Bonus XP</span>
              <input
                type="number"
                value={config.idDailyBonusXp}
                onChange={(e) => setNum('idDailyBonusXp', e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-[#0D061A] border border-white/15 text-white font-mono-num"
              />
            </label>
            <label className="space-y-1">
              <span className="text-[#C4B5FD]">Chat XP (cooldown {config.idChatCooldownSec}s)</span>
              <input
                type="number"
                value={config.idChatXp}
                onChange={(e) => setNum('idChatXp', e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-[#0D061A] border border-white/15 text-white font-mono-num"
              />
            </label>
            <label className="space-y-1">
              <span className="text-[#C4B5FD]">Gift Sent → ID XP %</span>
              <input
                type="number"
                value={config.idGiftSentXpPct}
                onChange={(e) => setNum('idGiftSentXpPct', e.target.value, true)}
                className="w-full px-3 py-2 rounded-xl bg-[#0D061A] border border-white/15 text-white font-mono-num"
              />
            </label>
            <label className="space-y-1">
              <span className="text-[#C4B5FD]">Game Win → ID XP</span>
              <input
                type="number"
                value={config.idGameWinXp}
                onChange={(e) => setNum('idGameWinXp', e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-[#0D061A] border border-white/15 text-white font-mono-num"
              />
            </label>
          </div>
        </section>

        {/* 3. Gifting Level (1-100) */}
        <section className="p-4 rounded-2xl bg-[#24102A] border border-[#EC4899]/35 space-y-3">
          <h4 className="text-sm font-bold text-[#F9A8D4] flex items-center gap-2">
            <Gift className="w-4 h-4 text-[#EC4899]" /> Gifting Level (Lv.1–100)
          </h4>
          <div className="grid grid-cols-2 gap-2.5 text-xs">
            <label className="space-y-1">
              <span className="text-[#FBCFE8]">Base XP (Lv.1→2)</span>
              <input
                type="number"
                value={config.giftBaseXp}
                onChange={(e) => setNum('giftBaseXp', e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-[#0D061A] border border-white/15 text-white font-mono-num"
              />
            </label>
            <label className="space-y-1">
              <span className="text-[#FBCFE8]">Growth per Level</span>
              <input
                type="number"
                value={config.giftGrowthPerLevel}
                onChange={(e) => setNum('giftGrowthPerLevel', e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-[#0D061A] border border-white/15 text-white font-mono-num"
              />
            </label>
            <label className="space-y-1">
              <span className="text-[#FBCFE8]">Gifting XP per Coin</span>
              <input
                type="number"
                step="0.1"
                value={config.giftXpPerCoin}
                onChange={(e) => setNum('giftXpPerCoin', e.target.value, true)}
                className="w-full px-3 py-2 rounded-xl bg-[#0D061A] border border-white/15 text-white font-mono-num"
              />
            </label>
            <label className="space-y-1">
              <span className="text-[#FBCFE8]">CP Gift Multiplier</span>
              <input
                type="number"
                step="0.1"
                value={config.cpGiftMultiplier}
                onChange={(e) => setNum('cpGiftMultiplier', e.target.value, true)}
                className="w-full px-3 py-2 rounded-xl bg-[#0D061A] border border-white/15 text-white font-mono-num"
              />
            </label>
            <label className="space-y-1 col-span-2">
              <span className="text-[#FBCFE8]">Lucky Gift Multiplier</span>
              <input
                type="number"
                step="0.1"
                value={config.luckyGiftMultiplier}
                onChange={(e) => setNum('luckyGiftMultiplier', e.target.value, true)}
                className="w-full px-3 py-2 rounded-xl bg-[#0D061A] border border-white/15 text-white font-mono-num"
              />
            </label>
          </div>
        </section>

        {/* 4. Game Level (1-100) */}
        <section className="p-4 rounded-2xl bg-[#0D1E26] border border-[#10B981]/35 space-y-3">
          <h4 className="text-sm font-bold text-[#6EE7B7] flex items-center gap-2">
            <Gamepad2 className="w-4 h-4 text-[#22D3EE]" /> Game Level (Lv.1–100)
          </h4>
          <div className="grid grid-cols-2 gap-2.5 text-xs">
            <label className="space-y-1">
              <span className="text-[#A7F3D0]">Base XP (Lv.1→2)</span>
              <input
                type="number"
                value={config.gameBaseXp}
                onChange={(e) => setNum('gameBaseXp', e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-[#0D061A] border border-white/15 text-white font-mono-num"
              />
            </label>
            <label className="space-y-1">
              <span className="text-[#A7F3D0]">Growth per Level</span>
              <input
                type="number"
                value={config.gameGrowthPerLevel}
                onChange={(e) => setNum('gameGrowthPerLevel', e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-[#0D061A] border border-white/15 text-white font-mono-num"
              />
            </label>
            <label className="space-y-1">
              <span className="text-[#A7F3D0]">Play Round XP</span>
              <input
                type="number"
                value={config.gamePlayXp}
                onChange={(e) => setNum('gamePlayXp', e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-[#0D061A] border border-white/15 text-white font-mono-num"
              />
            </label>
            <label className="space-y-1">
              <span className="text-[#A7F3D0]">Win Round XP</span>
              <input
                type="number"
                value={config.gameWinXp}
                onChange={(e) => setNum('gameWinXp', e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-[#0D061A] border border-white/15 text-white font-mono-num"
              />
            </label>
            <label className="space-y-1">
              <span className="text-[#A7F3D0]">Win Coins → Bonus XP %</span>
              <input
                type="number"
                step="0.05"
                value={config.gameWinCoinXpPct}
                onChange={(e) => setNum('gameWinCoinXpPct', e.target.value, true)}
                className="w-full px-3 py-2 rounded-xl bg-[#0D061A] border border-white/15 text-white font-mono-num"
              />
            </label>
            <label className="space-y-1">
              <span className="text-[#A7F3D0]">Max Bonus XP / Round</span>
              <input
                type="number"
                value={config.gameMaxBonusXp}
                onChange={(e) => setNum('gameMaxBonusXp', e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-[#0D061A] border border-white/15 text-white font-mono-num"
              />
            </label>
          </div>
        </section>
      </div>

      {/* Live Level 1-100 Requirements Preview Table */}
      <div className="p-4 rounded-2xl bg-[#140B24] border border-white/10 space-y-2">
        <div className="text-xs font-bold text-[#F3CF65]">
          Level 1–100 Total XP Requirements Preview
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs font-mono-num text-left">
            <thead className="text-white/55 border-b border-white/10">
              <tr>
                <th className="py-1.5 pr-3">Level</th>
                <th className="py-1.5 pr-3 text-[#D8B4FE]">ID XP</th>
                <th className="py-1.5 pr-3 text-[#F9A8D4]">Gifting XP</th>
                <th className="py-1.5 text-[#6EE7B7]">Game XP</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5 text-white/85">
              {PREVIEW_LEVELS.map((lv) => (
                <tr key={lv}>
                  <td className="py-1.5 pr-3 font-bold text-[#F3CF65]">Lv.{lv}</td>
                  <td className="py-1.5 pr-3">
                    {xpToReachLevel(lv, config.idBaseXp, config.idGrowthPerLevel).toLocaleString()}
                  </td>
                  <td className="py-1.5 pr-3">
                    {xpToReachLevel(lv, config.giftBaseXp, config.giftGrowthPerLevel).toLocaleString()}
                  </td>
                  <td className="py-1.5">
                    {xpToReachLevel(lv, config.gameBaseXp, config.gameGrowthPerLevel).toLocaleString()}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
