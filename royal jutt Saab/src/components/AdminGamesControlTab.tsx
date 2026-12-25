import React, { useCallback, useEffect, useState } from 'react';
import { Bot, Clock, Flame, Gamepad2, Infinity as InfinityIcon, Save } from 'lucide-react';
import { fetchGamesConfigApi, updateGamesConfigApi } from '../services/api';
import { GAME_CATALOG } from '../shared/gameCatalog';
import type { GameControlConfig, PerGameControlSetting } from '../shared/types';
import { GameArtworkThumb } from './games/GameArtworkThumb';

interface AdminGamesControlTabProps {
  onNotify: (msg: string) => void;
}

const DEFAULT_CONFIG: GameControlConfig = {
  globalBettingDurationSec: 10,
  unlimitedBets: true,
  computerBotsEnabled: true,
  botsPerRoundMax: 6,
  games: {},
};

const DEFAULT_DRAGON_TIGER: PerGameControlSetting = {
  enabled: true,
  minBet: 50000,
  maxBet: 10000000,
  sideMultiplier: 2,
  tieMultiplier: 45,
};

export const AdminGamesControlTab: React.FC<AdminGamesControlTabProps> = ({ onNotify }) => {
  const [config, setConfig] = useState<GameControlConfig>(DEFAULT_CONFIG);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const loadConfig = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetchGamesConfigApi();
      setConfig(res.config);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to load games control config.');
    } finally {
      setLoading(false);
    }
  }, [onNotify]);

  useEffect(() => {
    loadConfig();
  }, [loadConfig]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await updateGamesConfigApi(config);
      setConfig(res.config);
      onNotify('All Games & Dragon/Tiger control settings saved!');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to save games configuration.');
    } finally {
      setSaving(false);
    }
  };

  const dtSettings: PerGameControlSetting = {
    ...DEFAULT_DRAGON_TIGER,
    ...(config.games?.dragontiger ?? {}),
  };

  const updateDragonTiger = (patch: Partial<PerGameControlSetting>) => {
    setConfig((prev) => ({
      ...prev,
      games: {
        ...prev.games,
        dragontiger: {
          ...DEFAULT_DRAGON_TIGER,
          ...(prev.games?.dragontiger ?? {}),
          ...patch,
        },
      },
    }));
  };

  const toggleGameEnabled = (gameId: string) => {
    setConfig((prev) => {
      const current = prev.games?.[gameId];
      const currentlyEnabled = current?.enabled !== false;
      return {
        ...prev,
        games: {
          ...prev.games,
          [gameId]: {
            ...(current ?? {}),
            enabled: !currentlyEnabled,
          },
        },
      };
    });
  };

  if (loading) {
    return (
      <div className="p-8 rounded-2xl bg-[#130F1F] border border-white/10 text-center text-xs text-[#A89EC0]">
        Loading Games Control Center...
      </div>
    );
  }

  return (
    <form onSubmit={handleSave} className="space-y-6">
      {/* Global Betting Timer, Unlimited Bets & Live Computer AI */}
      <section className="p-5 rounded-2xl bg-[#130F1F] border border-[#D4AF37]/30 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Gamepad2 className="w-5 h-5 text-[#F3CF65]" />
            <div>
              <h2 className="font-display text-lg font-bold text-[#F3CF65]">
                Global Betting, 10s Timer &amp; Computer AI Control
              </h2>
              <p className="text-xs text-[#A89EC0]">
                Controls live countdown speed, unlimited stacked betting, and automatic Computer AI players across all betting games.
              </p>
            </div>
          </div>
          <button
            type="submit"
            disabled={saving}
            className="min-h-[44px] px-5 rounded-xl bg-[#D4AF37] hover:bg-[#F3CF65] text-[#09080D] text-xs font-bold inline-flex items-center justify-center gap-1.5 disabled:opacity-50 shrink-0"
          >
            <Save className="w-4 h-4" />
            {saving ? 'Saving...' : 'Save All Controls'}
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {/* Countdown Timer */}
          <div className="p-4 rounded-xl bg-[#0B0912] border border-white/10 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-white flex items-center gap-1.5">
                <Clock className="w-4 h-4 text-[#F3CF65]" />
                Round Betting Timer
              </span>
              <span className="font-mono-num text-sm font-black text-[#F3CF65]">
                {config.globalBettingDurationSec}s
              </span>
            </div>
            <div className="grid grid-cols-4 gap-1.5">
              {[8, 10, 12, 15].map((sec) => (
                <button
                  key={sec}
                  type="button"
                  onClick={() => setConfig((c) => ({ ...c, globalBettingDurationSec: sec }))}
                  className={`min-h-[36px] rounded-lg text-xs font-mono-num font-bold border ${
                    config.globalBettingDurationSec === sec
                      ? 'bg-[#D4AF37] border-[#F3CF65] text-[#09080D]'
                      : 'bg-[#130F1F] border-white/10 text-[#C4B5FD]'
                  }`}
                >
                  {sec}s
                </button>
              ))}
            </div>
          </div>

          {/* Unlimited Bets Toggle */}
          <div className="p-4 rounded-xl bg-[#0B0912] border border-white/10 space-y-3 flex flex-col justify-between">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-white flex items-center gap-1.5">
                <InfinityIcon className="w-4 h-4 text-emerald-400" />
                Unlimited Multi-Bets
              </span>
              <span
                className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                  config.unlimitedBets ? 'bg-emerald-500/20 text-emerald-300' : 'bg-white/10 text-[#A89EC0]'
                }`}
              >
                {config.unlimitedBets ? 'ON' : 'OFF'}
              </span>
            </div>
            <label className="inline-flex items-center gap-2 text-xs text-[#D6CEE8] cursor-pointer">
              <input
                type="checkbox"
                checked={config.unlimitedBets}
                onChange={(e) => setConfig((c) => ({ ...c, unlimitedBets: e.target.checked }))}
                className="w-4 h-4 accent-[#D4AF37]"
              />
              Allow players to stack unlimited bets &amp; Double 2×
            </label>
          </div>

          {/* Computer AI Bots */}
          <div className="p-4 rounded-xl bg-[#0B0912] border border-white/10 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-white flex items-center gap-1.5">
                <Bot className="w-4 h-4 text-[#C4B5FD]" />
                Computer AI Players
              </span>
              <label className="inline-flex items-center gap-1.5 text-xs font-bold text-[#F3CF65] cursor-pointer">
                <input
                  type="checkbox"
                  checked={config.computerBotsEnabled}
                  onChange={(e) => setConfig((c) => ({ ...c, computerBotsEnabled: e.target.checked }))}
                  className="w-4 h-4 accent-[#7C3AED]"
                />
                {config.computerBotsEnabled ? 'Active' : 'Paused'}
              </label>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-[11px] text-[#A89EC0]">Bots / Round:</span>
              <input
                type="range"
                min={1}
                max={8}
                value={config.botsPerRoundMax}
                onChange={(e) => setConfig((c) => ({ ...c, botsPerRoundMax: Number(e.target.value) }))}
                className="flex-1 accent-[#7C3AED]"
              />
              <span className="font-mono-num text-xs font-bold text-white w-5 text-right">
                {config.botsPerRoundMax}
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* Dragon and Tiger Slot Controls */}
      <section className="p-5 rounded-2xl bg-[#130F1F] border border-[#F59E0B]/30 space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Flame className="w-5 h-5 text-amber-400" />
            <h3 className="font-display text-lg font-bold text-white">Dragon and Tiger Slot Settings</h3>
          </div>
          <label className="inline-flex items-center gap-2 text-xs font-semibold text-white cursor-pointer">
            <input
              type="checkbox"
              checked={dtSettings.enabled !== false}
              onChange={(e) => updateDragonTiger({ enabled: e.target.checked })}
              className="w-4 h-4 accent-[#D4AF37]"
            />
            Game Enabled
          </label>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div>
            <label className="block text-[11px] text-[#B6ACC8] mb-1">Dragon &amp; Tiger Mult (×)</label>
            <input
              type="number"
              min={1.5}
              max={10}
              step={0.1}
              value={dtSettings.sideMultiplier ?? 2}
              onChange={(e) => updateDragonTiger({ sideMultiplier: Number(e.target.value) })}
              className="w-full min-h-[40px] px-3 rounded-xl bg-[#09080D] border border-white/15 text-xs font-mono-num text-white"
            />
          </div>
          <div>
            <label className="block text-[11px] text-[#B6ACC8] mb-1">Tie Mult (×)</label>
            <input
              type="number"
              min={2}
              max={100}
              step={1}
              value={dtSettings.tieMultiplier ?? 45}
              onChange={(e) => updateDragonTiger({ tieMultiplier: Number(e.target.value) })}
              className="w-full min-h-[40px] px-3 rounded-xl bg-[#09080D] border border-white/15 text-xs font-mono-num text-[#F3CF65]"
            />
          </div>
          <div>
            <label className="block text-[11px] text-[#B6ACC8] mb-1">Min Chip</label>
            <input
              type="number"
              min={1000}
              step={10000}
              value={dtSettings.minBet ?? 50000}
              onChange={(e) => updateDragonTiger({ minBet: Number(e.target.value) })}
              className="w-full min-h-[40px] px-3 rounded-xl bg-[#09080D] border border-white/15 text-xs font-mono-num text-white"
            />
          </div>
          <div>
            <label className="block text-[11px] text-[#B6ACC8] mb-1">Max Bet / Round</label>
            <input
              type="number"
              min={50000}
              step={100000}
              value={dtSettings.maxBet ?? 10000000}
              onChange={(e) => updateDragonTiger({ maxBet: Number(e.target.value) })}
              className="w-full min-h-[40px] px-3 rounded-xl bg-[#09080D] border border-white/15 text-xs font-mono-num text-white"
            />
          </div>
        </div>
      </section>

      {/* Enable / Disable Every Game */}
      <section className="p-5 rounded-2xl bg-[#130F1F] border border-white/10 space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="font-display text-lg font-bold text-white">
              Individual Games Control ({GAME_CATALOG.length} Games)
            </h3>
            <p className="text-xs text-[#A89EC0]">
              Toggle any game ON or OFF, then click Save All Controls above.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 max-h-[420px] overflow-y-auto pr-1">
          {GAME_CATALOG.map((g) => {
            const enabled = config.games?.[g.id]?.enabled !== false;
            return (
              <div
                key={g.id}
                className={`p-2.5 rounded-xl border flex items-center justify-between gap-2.5 ${
                  enabled ? 'bg-[#0B0912] border-white/10' : 'bg-rose-950/15 border-rose-500/35 opacity-75'
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <GameArtworkThumb gameId={g.id} name={g.name} size="sm" />
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-white truncate">{g.name}</div>
                    <div className="text-[10px] text-[#A89EC0] truncate">{g.category}</div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => toggleGameEnabled(g.id)}
                  className={`min-h-[32px] px-2.5 rounded-lg text-[11px] font-bold shrink-0 ${
                    enabled
                      ? 'bg-emerald-500/20 border border-emerald-400/50 text-emerald-300'
                      : 'bg-rose-600/30 border border-rose-400/50 text-rose-200'
                  }`}
                >
                  {enabled ? 'Enabled' : 'Disabled'}
                </button>
              </div>
            );
          })}
        </div>
      </section>
    </form>
  );
};
