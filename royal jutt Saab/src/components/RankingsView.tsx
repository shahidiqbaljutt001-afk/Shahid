import React, { useEffect, useState } from 'react';
import { Coins, Crown, Flame, Gift, Trophy, Users } from 'lucide-react';
import { fetchFamiliesApi, fetchRankings, fetchTopGiftersApi } from '../services/api';
import {
  AVATAR_OPTIONS,
  type FamilySummary,
  type GiftTransactionRecord,
  type PeriodType,
  type PublicUser,
  type TopGifterEntry,
} from '../shared/types';
import { FamilyEmblemBadge, formatCompactCoins } from './FamilyHubView';

interface RankingsViewProps {
  onOpenFamilies?: () => void;
}

export const RankingsView: React.FC<RankingsViewProps> = ({ onOpenFamilies }) => {
  const [tab, setTab] = useState<'gifters' | 'families' | 'coins' | 'gifts' | 'wins'>('gifters');
  const [period, setPeriod] = useState<PeriodType>('day');
  const [byCoins, setByCoins] = useState<PublicUser[]>([]);
  const [byGifts, setByGifts] = useState<PublicUser[]>([]);
  const [byWins, setByWins] = useState<PublicUser[]>([]);
  const [recentGifts, setRecentGifts] = useState<GiftTransactionRecord[]>([]);
  const [topGifters, setTopGifters] = useState<TopGifterEntry[]>([]);
  const [families, setFamilies] = useState<FamilySummary[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    fetchRankings()
      .then((res) => {
        if (!active) return;
        setByCoins(res.byCoins);
        setByGifts(res.byGifts);
        setByWins(res.byWins);
        setRecentGifts(res.recentGifts);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;
    Promise.all([fetchTopGiftersApi(period), fetchFamiliesApi(period)])
      .then(([gRes, fRes]) => {
        if (!active) return;
        setTopGifters(gRes.gifters);
        setFamilies(fRes.families);
      })
      .catch(() => {
        // ignore transient errors
      });
    return () => {
      active = false;
    };
  }, [period]);

  const userList = tab === 'coins' ? byCoins : tab === 'gifts' ? byGifts : byWins;
  const isPeriodTab = tab === 'gifters' || tab === 'families';

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 pb-24 md:pb-12 pt-4 space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#F3CF65]">Royal Rankings</h1>
          <p className="text-sm text-[#A89EC0] mt-1">
            Daily, weekly, and monthly gifting leaders across players and families.
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 bg-[#141021] rounded-xl border border-white/10 overflow-x-auto">
          {[
            { id: 'gifters', label: 'Top Gifters', icon: Flame },
            { id: 'families', label: 'Families', icon: Users },
            { id: 'coins', label: 'Wealth', icon: Coins },
            { id: 'gifts', label: 'Received', icon: Gift },
            { id: 'wins', label: 'Champions', icon: Trophy },
          ].map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id as typeof tab)}
                className={`min-h-[40px] px-3 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 transition-colors ${
                  tab === item.id ? 'bg-[#D4AF37] text-[#09080D]' : 'text-[#B6ACC8] hover:text-white'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {isPeriodTab && (
        <div className="flex items-center justify-between gap-3">
          <div className="grid grid-cols-3 gap-1 p-1 bg-[#160B2E] border border-[#A855F7]/30 rounded-xl w-full sm:w-80">
            {(
              [
                { id: 'day', label: 'Day' },
                { id: 'week', label: 'Week' },
                { id: 'month', label: 'Month' },
              ] as const
            ).map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => setPeriod(p.id)}
                className={`min-h-[36px] rounded-lg text-xs font-bold transition-colors ${
                  period === p.id
                    ? 'bg-gradient-to-r from-[#9333EA] to-[#C026D3] text-white'
                    : 'text-[#CBB6EB] hover:text-white'
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>
          {tab === 'families' && onOpenFamilies && (
            <button
              type="button"
              onClick={onOpenFamilies}
              className="min-h-[38px] px-4 rounded-xl bg-[#D4AF37] text-[#09080D] text-xs font-bold whitespace-nowrap shrink-0"
            >
              Create / Join Family
            </button>
          )}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-8 bg-[#130F1F] border border-[#D4AF37]/20 rounded-2xl overflow-hidden">
          {tab === 'gifters' ? (
            topGifters.length === 0 ? (
              <div className="p-8 text-center text-sm text-[#9C92B6]">
                No gifts sent in this {period} yet. Send a gift in any Voice Room to top the board!
              </div>
            ) : (
              <div className="divide-y divide-white/5">
                {topGifters.map((g) => (
                  <div
                    key={g.userId}
                    className="flex items-center justify-between gap-4 px-4 sm:px-5 py-3.5 hover:bg-white/[0.02]"
                  >
                    <div className="flex items-center gap-3.5 min-w-0">
                      <span
                        className={`w-8 text-center font-mono-num text-sm font-bold shrink-0 ${
                          g.rank === 1
                            ? 'text-[#F3CF65]'
                            : g.rank === 2
                              ? 'text-[#E2D9F3]'
                              : g.rank === 3
                                ? 'text-[#CD7F32]'
                                : 'text-[#685F80]'
                        }`}
                      >
                        {g.rank === 1 ? <Crown className="w-5 h-5 mx-auto text-[#F3CF65]" /> : `#${g.rank}`}
                      </span>
                      <img
                        src={g.avatarUrl || AVATAR_OPTIONS[0].url}
                        alt={g.displayName}
                        referrerPolicy="no-referrer"
                        className="w-11 h-11 rounded-full object-cover border border-[#D4AF37]/30 shrink-0"
                      />
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span className="text-sm font-semibold text-white truncate">{g.displayName}</span>
                          {g.familyName && (
                            <span className="text-[10px] font-bold text-[#E9D5FF] bg-[#7C3AED]/30 px-1.5 py-0.5 rounded truncate max-w-[96px]">
                              {g.familyTag || g.familyName}
                            </span>
                          )}
                        </div>
                        <div className="text-xs text-[#8E83A8] truncate">
                          @{g.username} · {g.giftCount} gift{g.giftCount === 1 ? '' : 's'}
                        </div>
                      </div>
                    </div>
                    <div className="text-right font-mono-num text-sm font-bold text-[#F3CF65] whitespace-nowrap">
                      {g.totalCoins.toLocaleString()} coins
                    </div>
                  </div>
                ))}
              </div>
            )
          ) : tab === 'families' ? (
            families.length === 0 ? (
              <div className="p-8 text-center space-y-3 text-sm text-[#9C92B6]">
                <p>No families created yet. Start the first family and compete daily!</p>
                {onOpenFamilies && (
                  <button
                    type="button"
                    onClick={onOpenFamilies}
                    className="min-h-[40px] px-4 rounded-xl bg-[#D4AF37] text-[#09080D] text-xs font-bold"
                  >
                    Create Family
                  </button>
                )}
              </div>
            ) : (
              <div className="divide-y divide-white/5">
                {families.map((fam) => (
                  <div
                    key={fam.id}
                    className="flex items-center justify-between gap-4 px-4 sm:px-5 py-3.5 hover:bg-white/[0.02]"
                  >
                    <div className="flex items-center gap-3.5 min-w-0">
                      <span
                        className={`w-8 text-center font-mono-num text-sm font-bold shrink-0 ${
                          fam.rank === 1
                            ? 'text-[#F3CF65]'
                            : fam.rank === 2
                              ? 'text-[#E2D9F3]'
                              : fam.rank === 3
                                ? 'text-[#CD7F32]'
                                : 'text-[#685F80]'
                        }`}
                      >
                        {fam.rank === 1 ? <Crown className="w-5 h-5 mx-auto text-[#F3CF65]" /> : `#${fam.rank}`}
                      </span>
                      <FamilyEmblemBadge emblem={fam.emblem} size="sm" />
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span className="text-sm font-semibold text-white truncate">{fam.name}</span>
                          {fam.tag && (
                            <span className="text-[10px] font-bold text-[#F3CF65] bg-[#D4AF37]/15 px-1.5 py-0.5 rounded shrink-0">
                              {fam.tag}
                            </span>
                          )}
                        </div>
                        <div className="text-xs text-[#8E83A8] truncate">
                          {fam.memberCount} member{fam.memberCount === 1 ? '' : 's'} · by {fam.ownerName}
                        </div>
                      </div>
                    </div>
                    <div className="text-right font-mono-num text-sm font-bold text-[#F3CF65] whitespace-nowrap">
                      {formatCompactCoins(fam.giftCoins)} coins
                    </div>
                  </div>
                ))}
              </div>
            )
          ) : loading ? (
            <div className="p-8 text-center text-sm text-[#9C92B6]">Loading royal standings...</div>
          ) : userList.length === 0 ? (
            <div className="p-8 text-center text-sm text-[#9C92B6]">
              No registered players yet. Create an account to claim the first throne!
            </div>
          ) : (
            <div className="divide-y divide-white/5">
              {userList.map((player, index) => {
                const metric =
                  tab === 'coins'
                    ? `${player.coins.toLocaleString()} coins`
                    : tab === 'gifts'
                      ? `${player.giftsReceivedValue.toLocaleString()} received`
                      : `${player.wins} wins`;

                return (
                  <div
                    key={player.id}
                    className="flex items-center justify-between gap-4 px-4 sm:px-5 py-3.5 hover:bg-white/[0.02]"
                  >
                    <div className="flex items-center gap-3.5 min-w-0">
                      <span
                        className={`w-8 text-center font-mono-num text-sm font-bold ${
                          index === 0
                            ? 'text-[#F3CF65]'
                            : index === 1
                              ? 'text-[#E2D9F3]'
                              : index === 2
                                ? 'text-[#CD7F32]'
                                : 'text-[#685F80]'
                        }`}
                      >
                        {index === 0 ? <Crown className="w-5 h-5 mx-auto text-[#F3CF65]" /> : `#${index + 1}`}
                      </span>
                      <img
                        src={player.avatarUrl || AVATAR_OPTIONS[0].url}
                        alt={player.displayName}
                        referrerPolicy="no-referrer"
                        className="w-11 h-11 rounded-full object-cover border border-[#D4AF37]/30 shrink-0"
                      />
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-white truncate">{player.displayName}</div>
                        <div className="text-xs text-[#8E83A8] truncate">
                          @{player.username} · {player.xp} XP
                        </div>
                      </div>
                    </div>

                    <div className="text-right font-mono-num text-sm font-bold text-[#F3CF65] whitespace-nowrap">
                      {metric}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="lg:col-span-4 bg-[#130F1F] border border-[#7C3AED]/25 rounded-2xl p-5 space-y-4">
          <h2 className="font-display text-base font-bold text-white">Recent Gift Tributes</h2>
          {recentGifts.length === 0 ? (
            <p className="text-xs text-[#8E83A8]">
              Gifts sent inside voice rooms will appear here in real time.
            </p>
          ) : (
            <div className="space-y-3">
              {recentGifts.map((g) => (
                <div key={g.id} className="pb-3 border-b border-white/5 last:border-b-0 last:pb-0 text-xs">
                  <div className="text-white font-medium">
                    <span className="text-[#F3CF65]">{g.senderName}</span> gifted{' '}
                    <span className="text-[#C4B5FD]">{g.giftName}</span> to{' '}
                    <span className="text-white">{g.receiverName}</span>
                  </div>
                  <div className="text-[#8E83A8] font-mono-num mt-0.5">{g.coinCost.toLocaleString()} coins</div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
