import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  ExternalLink,
  ListMusic,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  Power,
  RefreshCw,
  Volume2,
  VolumeX,
  X,
  Youtube,
} from 'lucide-react';
import type { RoomMusicState } from '../shared/types';

interface YTPlayerInstance {
  playVideo: () => void;
  pauseVideo: () => void;
  seekTo: (seconds: number, allowSeekAhead?: boolean) => void;
  loadVideoById: (videoId: string, startSeconds?: number) => void;
  setVolume: (volume: number) => void;
  mute: () => void;
  unMute: () => void;
  isMuted: () => boolean;
  getCurrentTime: () => number;
  getDuration: () => number;
  getPlayerState: () => number;
  destroy: () => void;
}

interface YTNamespace {
  Player: new (
    element: HTMLElement,
    options: {
      videoId: string;
      playerVars?: Record<string, string | number>;
      events?: {
        onReady?: (ev: { target: YTPlayerInstance }) => void;
        onStateChange?: (ev: { data: number; target: YTPlayerInstance }) => void;
        onError?: (ev: { data: number }) => void;
      };
    }
  ) => YTPlayerInstance;
}

declare global {
  interface Window {
    YT?: YTNamespace;
    onYouTubeIframeAPIReady?: () => void;
  }
}

let ytApiPromise: Promise<YTNamespace> | null = null;

function loadYouTubeIframeApi(): Promise<YTNamespace> {
  if (window.YT?.Player) {
    return Promise.resolve(window.YT);
  }
  if (ytApiPromise) return ytApiPromise;

  const pending = new Promise<YTNamespace>((resolve, reject) => {
    const timeout = window.setTimeout(
      () => reject(new Error('YouTube player did not load. Check your connection and try again.')),
      12000
    );
    const existingScript = document.querySelector('script[src="https://www.youtube.com/iframe_api"]');
    const prevReady = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      if (prevReady) prevReady();
      if (window.YT?.Player) {
        window.clearTimeout(timeout);
        resolve(window.YT);
      }
    };
    if (!existingScript) {
      const script = document.createElement('script');
      script.src = 'https://www.youtube.com/iframe_api';
      script.async = true;
      script.onerror = () => {
        window.clearTimeout(timeout);
        script.remove();
        reject(new Error('YouTube player could not be loaded.'));
      };
      document.head.appendChild(script);
    } else if (window.YT?.Player) {
      window.clearTimeout(timeout);
      resolve(window.YT);
    }
  });
  ytApiPromise = pending.catch((error: unknown) => {
    ytApiPromise = null;
    throw error;
  });
  return ytApiPromise;
}

function formatTime(sec: number, showHours = false): string {
  const s = Math.max(0, Math.floor(sec || 0));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const rem = s % 60;
  if (showHours || h > 0) {
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
  }
  return `${m}:${String(rem).padStart(2, '0')}`;
}

interface YouTubeRoomPlayerProps {
  music: RoomMusicState;
  volume: number; // 0..100
  compactStage?: boolean;
  cinemaMode?: boolean;
  speakerMuted?: boolean;
  onToggleSpeakerMute?: () => void;
  onSyncPlayState?: (isPlaying: boolean, positionSec?: number) => void;
  onSeek?: (positionSec: number) => void;
  onOpenStudio?: () => void;
  onCloseVideo?: () => void;
}

export const YouTubeRoomPlayer: React.FC<YouTubeRoomPlayerProps> = ({
  music,
  volume,
  compactStage = true,
  cinemaMode = false,
  speakerMuted = false,
  onToggleSpeakerMute,
  onSyncPlayState,
  onSeek,
  onOpenStudio,
  onCloseVideo,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const playerRef = useRef<YTPlayerInstance | null>(null);
  const readyRef = useRef(false);
  const loadedVideoIdRef = useRef<string | null>(null);
  const seekingRef = useRef(false);
  const overlayHideTimerRef = useRef<number | null>(null);
  const volumeRef = useRef(volume);
  volumeRef.current = volume;

  const musicRef = useRef(music);
  musicRef.current = music;

  const [expanded, setExpanded] = useState(true);
  const [needsTapToPlay, setNeedsTapToPlay] = useState(false);
  const [embedErrorCode, setEmbedErrorCode] = useState<number | null>(null);
  const [currentSec, setCurrentSec] = useState(music.positionSec || 0);
  const [durationSec, setDurationSec] = useState(0);
  const [showOverlay, setShowOverlay] = useState(true);

  const videoId = music.youtubeVideoId;

  useEffect(() => {
    setEmbedErrorCode(null);
    if (!videoId) {
      if (playerRef.current) {
        try {
          playerRef.current.destroy();
        } catch {
          // ignore
        }
        playerRef.current = null;
      }
      readyRef.current = false;
      loadedVideoIdRef.current = null;
      setNeedsTapToPlay(false);
      setCurrentSec(0);
      setDurationSec(0);
      return;
    }

    let cancelled = false;

    const applyState = (player: YTPlayerInstance, state: RoomMusicState) => {
      try {
        player.setVolume(volumeRef.current);
        const targetSec = state.isPlaying
          ? state.positionSec + Math.max(0, (Date.now() - state.updatedAt) / 1000)
          : state.positionSec;

        if (loadedVideoIdRef.current !== state.youtubeVideoId && state.youtubeVideoId) {
          loadedVideoIdRef.current = state.youtubeVideoId;
          setEmbedErrorCode(null);
          player.loadVideoById(state.youtubeVideoId, targetSec);
        } else {
          const cur = player.getCurrentTime?.() ?? 0;
          if (Math.abs(cur - targetSec) > 3) {
            player.seekTo(targetSec, true);
          }
        }

        if (state.isPlaying) {
          player.playVideo();
        } else {
          player.pauseVideo();
        }
      } catch {
        // ignore transient iframe readiness issues
      }
    };

    if (playerRef.current && readyRef.current) {
      applyState(playerRef.current, music);
      return;
    }

    loadYouTubeIframeApi().then((YT) => {
      if (cancelled || !containerRef.current || !musicRef.current.youtubeVideoId) return;
      if (playerRef.current) return;

      const mountEl = document.createElement('div');
      containerRef.current.innerHTML = '';
      containerRef.current.appendChild(mountEl);

      const initialVideoId = musicRef.current.youtubeVideoId;
      loadedVideoIdRef.current = initialVideoId;

      playerRef.current = new YT.Player(mountEl, {
        videoId: initialVideoId,
        playerVars: {
          autoplay: musicRef.current.isPlaying ? 1 : 0,
          playsinline: 1,
          controls: cinemaMode ? 0 : 1,
          rel: 0,
          modestbranding: 1,
          origin: window.location.origin,
        },
        events: {
          onReady: (ev) => {
            if (cancelled) return;
            readyRef.current = true;
            ev.target.setVolume(volumeRef.current);
            const dur = ev.target.getDuration?.() ?? 0;
            if (dur > 0) setDurationSec(dur);
            applyState(ev.target, musicRef.current);
            window.setTimeout(() => {
              if (cancelled || !musicRef.current.isPlaying) return;
              const st = ev.target.getPlayerState?.();
              if (st !== 1 && st !== 3) {
                try {
                  ev.target.mute();
                  ev.target.playVideo();
                } catch {
                  // ignore
                }
                setNeedsTapToPlay(true);
              }
            }, 850);
          },
          onStateChange: (ev) => {
            if (ev.data === 1 && !ev.target.isMuted?.()) {
              setNeedsTapToPlay(false);
            } else if (ev.data === 0 && onSyncPlayState) {
              onSyncPlayState(false, 0);
            }
            const dur = ev.target.getDuration?.() ?? 0;
            if (dur > 0) setDurationSec(dur);
          },
          onError: (ev) => {
            setNeedsTapToPlay(false);
            setEmbedErrorCode(ev.data || 150);
          },
        },
      });
    }).catch(() => {
      if (!cancelled) setEmbedErrorCode(-1);
    });

    return () => {
      cancelled = true;
    };
  }, [videoId, music.isPlaying, music.positionSec, music.updatedAt, onSyncPlayState, cinemaMode]);

  useEffect(() => {
    if (!videoId) return;
    const timer = window.setInterval(() => {
      if (seekingRef.current) return;
      if (playerRef.current && readyRef.current) {
        try {
          const t = playerRef.current.getCurrentTime?.();
          const d = playerRef.current.getDuration?.();
          if (typeof t === 'number' && Number.isFinite(t)) setCurrentSec(t);
          if (typeof d === 'number' && Number.isFinite(d) && d > 0) setDurationSec(d);
        } catch {
          // ignore
        }
      }
    }, 400);
    return () => window.clearInterval(timer);
  }, [videoId]);

  useEffect(() => {
    if (playerRef.current && readyRef.current) {
      try {
        playerRef.current.setVolume(volume);
      } catch {
        // ignore
      }
    }
  }, [volume]);

  useEffect(() => {
    return () => {
      if (overlayHideTimerRef.current) window.clearTimeout(overlayHideTimerRef.current);
      if (playerRef.current) {
        try {
          playerRef.current.destroy();
        } catch {
          // ignore
        }
        playerRef.current = null;
      }
    };
  }, []);

  if (!videoId) return null;

  const safeWatchUrl = `https://www.youtube.com/watch?v=${encodeURIComponent(videoId)}`;
  const progressMax = Math.max(1, Math.floor(durationSec));
  const progressVal = Math.min(Math.max(0, Math.floor(currentSec)), progressMax);
  const progressPct = Math.round((progressVal / progressMax) * 100);

  const revealControlsBriefly = () => {
    setShowOverlay(true);
    if (overlayHideTimerRef.current) window.clearTimeout(overlayHideTimerRef.current);
    if (music.isPlaying) {
      overlayHideTimerRef.current = window.setTimeout(() => setShowOverlay(false), 3800);
    }
  };

  const handleTogglePlay = () => {
    const nextPlaying = !music.isPlaying;
    const pos = playerRef.current?.getCurrentTime?.() ?? currentSec;
    onSyncPlayState?.(nextPlaying, Math.max(0, Math.floor(pos)));
    revealControlsBriefly();
  };

  const handleSeekCommit = (rawVal: string) => {
    seekingRef.current = false;
    const sec = Math.max(0, Math.floor(Number(rawVal) || 0));
    playerRef.current?.seekTo(sec, true);
    if (onSeek) onSeek(sec);
    else onSyncPlayState?.(music.isPlaying, sec);
  };

  if (cinemaMode) {
    return (
      <div className="-mx-3 sm:-mx-5">
        {/* Compact 4-button cinema control strip matching screenshot */}
        <div className="px-2.5 pb-1 flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            {onOpenStudio && (
              <button
                type="button"
                onClick={onOpenStudio}
                title="Switch YouTube video"
                aria-label="Switch YouTube video"
                className="w-8 h-6 sm:w-9 sm:h-7 rounded-md bg-black/45 hover:bg-black/65 border border-white/15 flex items-center justify-center text-white/90"
              >
                <RefreshCw className="w-3.5 h-3.5" />
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                if (needsTapToPlay) {
                  try {
                    playerRef.current?.unMute();
                    playerRef.current?.setVolume(volume || 50);
                    playerRef.current?.playVideo();
                    setNeedsTapToPlay(false);
                  } catch {
                    // ignore
                  }
                }
                onToggleSpeakerMute?.();
              }}
              title={speakerMuted ? 'Unmute video audio' : 'Mute video audio'}
              aria-label={speakerMuted ? 'Unmute video audio' : 'Mute video audio'}
              className={`w-8 h-6 sm:w-9 sm:h-7 rounded-md border flex items-center justify-center transition-colors ${
                speakerMuted
                  ? 'bg-[#6B1218]/80 border-rose-400/50 text-rose-200'
                  : 'bg-[#7A1D24]/85 border-rose-300/35 text-white'
              }`}
            >
              {speakerMuted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
            </button>

            {onOpenStudio && (
              <button
                type="button"
                onClick={onOpenStudio}
                title="YouTube Studio playlist"
                aria-label="Open YouTube playlist"
                className="w-8 h-6 sm:w-9 sm:h-7 rounded-md bg-black/45 hover:bg-black/65 border border-white/15 flex items-center justify-center text-white/90"
              >
                <ListMusic className="w-3.5 h-3.5" />
              </button>
            )}

            {onCloseVideo && (
              <button
                type="button"
                onClick={onCloseVideo}
                title="Exit video mode"
                aria-label="Exit video mode"
                className="w-8 h-6 sm:w-9 sm:h-7 rounded-md bg-black/45 hover:bg-rose-600/70 border border-white/15 flex items-center justify-center text-white/90"
              >
                <Power className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <div className="min-w-0 flex items-center gap-1.5 text-[10px] text-white/80">
            <Youtube className="w-3.5 h-3.5 text-rose-400 shrink-0" />
            <span className="truncate max-w-[140px] sm:max-w-[200px]">
              {music.customTitle || 'Live Cinema'}
            </span>
          </div>
        </div>

        {/* Full-bleed black cinema screen (height-capped on short mobile screens so seats & chat never overflow) */}
        <div className="relative w-full aspect-video max-h-[24dvh] sm:max-h-[32dvh] bg-black overflow-hidden [&_iframe]:w-full [&_iframe]:h-full">
          <div ref={containerRef} className="w-full h-full pointer-events-none" />

          {/* Full-area tap layer to show/hide synced overlay controls reliably on Android */}
          <button
            type="button"
            onClick={() => {
              if (showOverlay && music.isPlaying) {
                setShowOverlay(false);
                if (overlayHideTimerRef.current) window.clearTimeout(overlayHideTimerRef.current);
              } else {
                revealControlsBriefly();
              }
            }}
            aria-label="Toggle video controls"
            className="absolute inset-0 w-full h-full bg-transparent cursor-pointer"
          />

          {/* Overlay Controls (Play/Pause center + hh:mm:ss red scrubber bar) */}
          <div
            className={`absolute inset-0 flex flex-col justify-between transition-opacity duration-200 pointer-events-none ${
              showOverlay || !music.isPlaying ? 'opacity-100' : 'opacity-0'
            }`}
          >
            {/* Top gradient & Audio unlock prompt */}
            <div className="px-3 pt-2 flex justify-end bg-gradient-to-b from-black/55 to-transparent">
              {needsTapToPlay && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    try {
                      playerRef.current?.unMute();
                      playerRef.current?.setVolume(volume || 50);
                      playerRef.current?.playVideo();
                      setNeedsTapToPlay(false);
                    } catch {
                      // ignore
                    }
                  }}
                  className="pointer-events-auto min-h-[28px] px-2.5 rounded-full bg-[#E11D48] text-white text-[10px] font-bold inline-flex items-center gap-1 shadow"
                >
                  <Volume2 className="w-3 h-3" />
                  Tap for Audio
                </button>
              )}
            </div>

            {/* Centered large white Pause / Play icon */}
            <div className="flex items-center justify-center">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  handleTogglePlay();
                }}
                aria-label={music.isPlaying ? 'Pause for room' : 'Play for room'}
                className={`${
                  showOverlay || !music.isPlaying ? 'pointer-events-auto' : 'pointer-events-none'
                } w-16 h-16 rounded-full flex items-center justify-center text-white drop-shadow-[0_3px_16px_rgba(0,0,0,0.85)] active:scale-95 transition-transform`}
              >
                {music.isPlaying ? (
                  <Pause className="w-12 h-12 fill-white stroke-white" />
                ) : (
                  <Play className="w-12 h-12 fill-white stroke-white ml-1" />
                )}
              </button>
            </div>

            {/* Bottom hh:mm:ss | red progress bar | hh:mm:ss */}
            <div
              className={`${
                showOverlay || !music.isPlaying ? 'pointer-events-auto' : 'pointer-events-none'
              } px-3 pb-2.5 pt-4 flex items-center gap-2.5 bg-gradient-to-t from-black/80 via-black/40 to-transparent`}
              onClick={(e) => e.stopPropagation()}
            >
              <span className="text-[11px] font-mono-num font-semibold text-white shrink-0 tabular-nums">
                {formatTime(currentSec, true)}
              </span>

              <div className="relative flex-1 flex items-center h-5">
                <div className="w-full h-[3px] rounded-full bg-white/40 overflow-hidden">
                  <div className="h-full bg-[#EF2B1B]" style={{ width: `${progressPct}%` }} />
                </div>
                <span
                  className="pointer-events-none absolute w-3.5 h-3.5 rounded-full bg-[#EF2B1B] shadow-[0_0_8px_rgba(239,43,27,0.75)] -translate-x-1/2"
                  style={{ left: `${progressPct}%` }}
                />
                <input
                  type="range"
                  min={0}
                  max={progressMax}
                  value={progressVal}
                  onPointerDown={() => {
                    seekingRef.current = true;
                  }}
                  onChange={(e) => setCurrentSec(Number(e.target.value))}
                  onPointerUp={(e) => handleSeekCommit((e.target as HTMLInputElement).value)}
                  onTouchEnd={(e) => handleSeekCommit((e.target as HTMLInputElement).value)}
                  disabled={durationSec <= 0}
                  aria-label="Video progress"
                  className="absolute inset-0 w-full h-full opacity-0 cursor-pointer disabled:cursor-default"
                />
              </div>

              <span className="text-[11px] font-mono-num font-semibold text-white shrink-0 tabular-nums">
                {durationSec > 0 ? formatTime(durationSec, true) : '00:00:00'}
              </span>
            </div>
          </div>

          {/* Embed-disabled compliance banner */}
          {embedErrorCode !== null && (
            <div className="absolute inset-x-2 bottom-2 z-20 rounded-xl bg-black/90 border border-amber-400/60 px-3 py-2 flex items-center justify-between gap-2 text-[11px] text-amber-100">
              <span className="inline-flex items-center gap-1.5 min-w-0">
                <AlertCircle className="w-4 h-4 text-amber-300 shrink-0" />
                <span className="truncate">
                  {embedErrorCode === 101 || embedErrorCode === 150
                    ? 'Owner disabled embedding for this YouTube video.'
                    : 'Unable to play this video in-room.'}
                </span>
              </span>
              <a
                href={safeWatchUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 font-bold text-[#FDE047] shrink-0 underline"
              >
                YouTube
                <ExternalLink className="w-3 h-3" />
              </a>
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="rounded-2xl bg-[#0D071B]/95 border border-[#D4AF37]/45 shadow-[0_8px_28px_rgba(0,0,0,0.55)] overflow-hidden">
      <div className="px-2.5 py-1.5 bg-gradient-to-r from-[#220F45] via-[#170933] to-[#2B104B] border-b border-white/10 flex items-center justify-between gap-2">
        <div className="min-w-0 flex items-center gap-1.5">
          <Youtube className="w-3.5 h-3.5 text-rose-400 shrink-0" />
          <span className="text-[11px] font-bold text-[#F3CF65] truncate">
            {music.customTitle || 'YouTube Video / Music'}
          </span>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {needsTapToPlay && (
            <button
              type="button"
              onClick={() => {
                try {
                  playerRef.current?.unMute();
                  playerRef.current?.setVolume(volume);
                  playerRef.current?.playVideo();
                  setNeedsTapToPlay(false);
                } catch {
                  // ignore
                }
              }}
              className="min-h-[28px] px-2 rounded-lg bg-[#D4AF37] hover:bg-[#F3CF65] text-[#09080D] text-[10px] font-bold inline-flex items-center gap-1 whitespace-nowrap"
            >
              <Volume2 className="w-3 h-3" />
              Audio
            </button>
          )}

          {onOpenStudio && (
            <button
              type="button"
              onClick={onOpenStudio}
              className="min-h-[28px] px-2 rounded-lg bg-[#7C3AED]/45 hover:bg-[#7C3AED]/65 text-white text-[10px] font-semibold whitespace-nowrap"
            >
              Switch
            </button>
          )}

          <button
            type="button"
            onClick={() => setExpanded((prev) => !prev)}
            className="min-h-[28px] px-2 rounded-lg bg-white/10 hover:bg-white/15 text-[10px] font-semibold text-[#E6DFF5] inline-flex items-center gap-1 whitespace-nowrap"
          >
            {expanded ? <Minimize2 className="w-3 h-3" /> : <Maximize2 className="w-3 h-3" />}
            {expanded ? 'Mini' : 'Video'}
          </button>

          {onCloseVideo && (
            <button
              type="button"
              onClick={onCloseVideo}
              title="Stop YouTube video"
              aria-label="Stop YouTube video"
              className="w-7 h-7 rounded-lg bg-white/10 hover:bg-rose-500/40 text-white flex items-center justify-center"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      <div className={expanded ? 'p-1.5 space-y-1.5' : 'px-2.5 py-1.5 flex items-center justify-between gap-2.5'}>
        <div
          className={
            expanded
              ? compactStage
                ? 'w-full h-36 sm:h-44 rounded-xl overflow-hidden bg-black [&_iframe]:w-full [&_iframe]:h-full'
                : 'w-full aspect-video rounded-xl overflow-hidden bg-black [&_iframe]:w-full [&_iframe]:h-full'
              : 'w-20 h-11 rounded-lg overflow-hidden bg-black shrink-0 [&_iframe]:w-full [&_iframe]:h-full'
          }
          ref={containerRef}
        />

        {embedErrorCode !== null && (
          <div className="rounded-xl bg-amber-500/15 border border-amber-400/40 px-2.5 py-2 flex items-center justify-between gap-2 text-[10px] text-amber-100">
            <span className="inline-flex items-center gap-1.5 min-w-0">
              <AlertCircle className="w-3.5 h-3.5 text-amber-300 shrink-0" />
              <span className="truncate">
                {embedErrorCode === 101 || embedErrorCode === 150
                  ? 'Owner disabled embedding for this YouTube video.'
                  : 'Unable to play this video in-room.'}
              </span>
            </span>
            <a
              href={safeWatchUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 font-bold text-[#FDE047] shrink-0 underline"
            >
              YouTube
              <ExternalLink className="w-3 h-3" />
            </a>
          </div>
        )}

        <div className={expanded ? 'px-1 pb-0.5 flex items-center gap-2' : 'flex-1 min-w-0 flex items-center gap-2'}>
          <button
            type="button"
            onClick={handleTogglePlay}
            aria-label={music.isPlaying ? 'Pause for room' : 'Play for room'}
            className="w-8 h-8 rounded-full bg-[#D4AF37] hover:bg-[#F3CF65] text-[#09080D] flex items-center justify-center shrink-0"
          >
            {music.isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5 ml-0.5" />}
          </button>

          <div className="flex-1 min-w-0 space-y-0.5">
            <input
              type="range"
              min={0}
              max={progressMax}
              value={progressVal}
              onPointerDown={() => {
                seekingRef.current = true;
              }}
              onChange={(e) => setCurrentSec(Number(e.target.value))}
              onPointerUp={(e) => handleSeekCommit((e.target as HTMLInputElement).value)}
              onTouchEnd={(e) => handleSeekCommit((e.target as HTMLInputElement).value)}
              disabled={durationSec <= 0}
              aria-label="Video progress"
              className="w-full h-1.5 accent-[#EF2B1B] bg-white/15 rounded-lg cursor-pointer disabled:opacity-50"
            />
            <div className="flex items-center justify-between text-[9px] text-[#C4B5FD] font-mono-num">
              <span>{formatTime(currentSec)}</span>
              <span className="truncate px-2">
                {music.isPlaying ? `Synced · DJ ${music.controllerName}` : 'Paused'}
              </span>
              <span>{durationSec > 0 ? formatTime(durationSec) : '--:--'}</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
