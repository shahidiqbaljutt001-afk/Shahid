import React, { useCallback, useEffect, useState } from 'react';
import { Ban, CheckCircle2, RefreshCw, ShieldAlert, Trash2, XCircle } from 'lucide-react';
import { fetchOwnerSafetyReportsApi, updateOwnerSafetyReportApi } from '../services/api';
import type { SafetyReportRecord } from '../shared/types';

interface AdminSafetyModerationTabProps {
  onNotify: (msg: string) => void;
}

export const AdminSafetyModerationTab: React.FC<AdminSafetyModerationTabProps> = ({ onNotify }) => {
  const [reports, setReports] = useState<SafetyReportRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<'all' | 'open' | 'resolved' | 'dismissed'>('open');
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetchOwnerSafetyReportsApi();
      setReports(res.reports);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to load safety reports.');
    } finally {
      setLoading(false);
    }
  }, [onNotify]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleAction = async (
    reportId: string,
    payload: {
      status: 'open' | 'reviewed' | 'resolved' | 'dismissed';
      resolutionNote?: string;
      deleteMessage?: boolean;
      banTarget?: boolean;
    }
  ) => {
    setBusyId(reportId);
    try {
      await updateOwnerSafetyReportApi(reportId, payload);
      onNotify(
        payload.banTarget === true
          ? 'Account banned & report resolved.'
          : payload.banTarget === false
            ? 'Account unbanned & report updated.'
            : payload.deleteMessage
              ? 'Abusive message deleted & report resolved.'
              : `Report marked as ${payload.status}.`
      );
      await load();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Action failed.');
    } finally {
      setBusyId(null);
    }
  };

  const visible = reports.filter((r) => (filter === 'all' ? true : r.status === filter));
  const openCount = reports.filter((r) => r.status === 'open').length;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <ShieldAlert className="w-5 h-5 text-rose-400" />
          <div>
            <h3 className="text-sm font-bold text-white">Safety Reports &amp; Abuse Moderation</h3>
            <p className="text-[11px] text-[#B6ACC8]">
              Owner-only queue for reported accounts and abusive private chat content.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => void load()}
          className="min-h-[36px] px-3 rounded-lg bg-white/10 hover:bg-white/15 text-xs font-semibold text-white flex items-center gap-1.5"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          Refresh
        </button>
      </div>

      <div className="flex items-center gap-2 flex-wrap">
        {[
          { id: 'open', label: `Open (${openCount})` },
          { id: 'resolved', label: 'Resolved' },
          { id: 'dismissed', label: 'Dismissed' },
          { id: 'all', label: `All (${reports.length})` },
        ].map((f) => (
          <button
            key={f.id}
            type="button"
            onClick={() => setFilter(f.id as typeof filter)}
            className={`min-h-[34px] px-3 rounded-full text-xs font-bold transition-colors ${
              filter === f.id ? 'bg-[#D4AF37] text-[#09080D]' : 'bg-white/10 text-[#D6CEE8]'
            }`}
          >
            {f.label}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="text-center text-xs text-[#B6ACC8] py-10">Loading safety queue...</div>
      ) : visible.length === 0 ? (
        <div className="rounded-2xl bg-[#120F1D] border border-[#7C3AED]/25 p-8 text-center text-xs text-[#B6ACC8]">
          No {filter === 'all' ? '' : filter} safety reports.
        </div>
      ) : (
        <div className="space-y-3">
          {visible.map((r) => (
            <div
              key={r.id}
              className="rounded-2xl bg-[#120F1D] border border-rose-500/25 p-4 space-y-3"
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-sm font-bold text-white">{r.targetName}</span>
                    {r.targetIsBanned && (
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-rose-500/25 text-rose-200">
                        BANNED
                      </span>
                    )}
                    <span
                      className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded-full ${
                        r.status === 'open'
                          ? 'bg-amber-500/25 text-amber-200'
                          : r.status === 'resolved'
                            ? 'bg-emerald-500/25 text-emerald-200'
                            : 'bg-white/10 text-[#C4B5FD]'
                      }`}
                    >
                      {r.status}
                    </span>
                  </div>
                  <div className="text-[11px] text-[#B6ACC8] mt-0.5">
                    Reported by <span className="text-white">{r.reporterName}</span> ·{' '}
                    {new Date(r.createdAt).toLocaleString()}
                  </div>
                </div>
              </div>

              <div className="rounded-xl bg-[#09080D] border border-white/10 p-3 text-xs text-[#F7F3EB]">
                <span className="text-rose-300 font-semibold">Reason: </span>
                {r.reason}
              </div>

              {r.messageId && (
                <div className="rounded-xl bg-[#1C122D] border border-[#A855F7]/25 p-3 space-y-2 text-xs">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-[#F3CF65]">
                    Reported Message ({r.messageType || 'text'})
                  </div>
                  {r.messageDeleted ? (
                    <div className="italic text-[#B6ACC8]">Message has been deleted.</div>
                  ) : (
                    <>
                      {r.messagePreview && <div className="text-white break-words">{r.messagePreview}</div>}
                      {r.messageType === 'image' && r.messageMediaUrl && (
                        <img
                          src={r.messageMediaUrl}
                          alt="Reported content"
                          className="max-w-[200px] max-h-[200px] rounded-lg object-cover border border-white/10"
                        />
                      )}
                      {r.messageType === 'video' && r.messageMediaUrl && (
                        <video
                          src={r.messageMediaUrl}
                          controls
                          playsInline
                          preload="metadata"
                          className="max-w-[240px] max-h-[240px] rounded-lg bg-black"
                        />
                      )}
                      {r.messageType === 'voice' && r.messageMediaUrl && (
                        <audio src={r.messageMediaUrl} controls preload="metadata" className="w-full h-8" />
                      )}
                    </>
                  )}
                </div>
              )}

              <div className="flex flex-wrap items-center gap-2 pt-1">
                {r.messageId && !r.messageDeleted && (
                  <button
                    type="button"
                    disabled={busyId === r.id}
                    onClick={() =>
                      void handleAction(r.id, {
                        status: 'resolved',
                        deleteMessage: true,
                        resolutionNote: 'Removed reported abusive message',
                      })
                    }
                    className="min-h-[34px] px-3 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-[11px] font-bold flex items-center gap-1"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Delete Message
                  </button>
                )}
                {r.targetUserId && !r.targetIsBanned && (
                  <button
                    type="button"
                    disabled={busyId === r.id}
                    onClick={() =>
                      void handleAction(r.id, {
                        status: 'resolved',
                        banTarget: true,
                        resolutionNote: 'Banned reported account',
                      })
                    }
                    className="min-h-[34px] px-3 rounded-lg bg-amber-600 hover:bg-amber-500 text-white text-[11px] font-bold flex items-center gap-1"
                  >
                    <Ban className="w-3.5 h-3.5" />
                    Ban Account
                  </button>
                )}
                {r.targetUserId && r.targetIsBanned && (
                  <button
                    type="button"
                    disabled={busyId === r.id}
                    onClick={() =>
                      void handleAction(r.id, {
                        status: 'reviewed',
                        banTarget: false,
                        resolutionNote: 'Unbanned account',
                      })
                    }
                    className="min-h-[34px] px-3 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-bold flex items-center gap-1"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    Unban Account
                  </button>
                )}
                {r.status !== 'resolved' && (
                  <button
                    type="button"
                    disabled={busyId === r.id}
                    onClick={() =>
                      void handleAction(r.id, {
                        status: 'resolved',
                        resolutionNote: 'Resolved by Owner',
                      })
                    }
                    className="min-h-[34px] px-3 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-200 text-[11px] font-bold flex items-center gap-1"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    Resolve
                  </button>
                )}
                {r.status !== 'dismissed' && (
                  <button
                    type="button"
                    disabled={busyId === r.id}
                    onClick={() =>
                      void handleAction(r.id, {
                        status: 'dismissed',
                        resolutionNote: 'Dismissed after review',
                      })
                    }
                    className="min-h-[34px] px-3 rounded-lg bg-white/10 hover:bg-white/15 text-[#D6CEE8] text-[11px] font-bold flex items-center gap-1"
                  >
                    <XCircle className="w-3.5 h-3.5" />
                    Dismiss
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
