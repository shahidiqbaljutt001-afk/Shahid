import { MUSIC_TRACKS, type MusicTrack, type RoomMusicState } from '../shared/types';

// Scales (frequencies in Hz) for rich ambient & lounge synth grooves
const PRESET_CONFIGS: Record<
  MusicTrack['synthPreset'],
  {
    chords: number[][];
    leadNotes: number[];
    waveform: OscillatorType;
    bassFreqs: number[];
    kickGain: number;
    hatGain: number;
  }
> = {
  velvet_lofi: {
    chords: [
      [220.0, 261.63, 329.63, 392.0], // Am7
      [174.61, 220.0, 261.63, 329.63], // Fmaj7
      [196.0, 246.94, 293.66, 349.23], // G6
      [164.81, 196.0, 246.94, 293.66], // Em7
    ],
    leadNotes: [523.25, 659.25, 587.33, 493.88, 440.0, 523.25, 659.25, 783.99],
    waveform: 'triangle',
    bassFreqs: [110, 87.31, 98, 82.41],
    kickGain: 0.28,
    hatGain: 0.05,
  },
  midnight_synth: {
    chords: [
      [146.83, 220.0, 261.63, 349.23], // Dm9
      [130.81, 196.0, 246.94, 329.63], // Cmaj7
      [116.54, 174.61, 220.0, 293.66], // Bbmaj7
      [110.0, 164.81, 220.0, 261.63], // Am
    ],
    leadNotes: [440, 523.25, 587.33, 698.46, 659.25, 523.25, 440, 392],
    waveform: 'sawtooth',
    bassFreqs: [73.42, 65.41, 58.27, 55.0],
    kickGain: 0.34,
    hatGain: 0.07,
  },
  gold_oasis: {
    chords: [
      [196.0, 233.08, 293.66, 349.23], // Gm7
      [155.56, 196.0, 233.08, 293.66], // Ebmaj7
      [174.61, 220.0, 261.63, 311.13], // F7
      [146.83, 185.0, 220.0, 261.63], // D7
    ],
    leadNotes: [587.33, 622.25, 739.99, 783.99, 698.46, 587.33, 466.16, 523.25],
    waveform: 'sine',
    bassFreqs: [98.0, 77.78, 87.31, 73.42],
    kickGain: 0.24,
    hatGain: 0.06,
  },
  crown_piano: {
    chords: [
      [261.63, 329.63, 392.0, 493.88], // Cmaj7
      [220.0, 261.63, 329.63, 392.0], // Am7
      [174.61, 220.0, 261.63, 349.23], // Fmaj7
      [196.0, 246.94, 293.66, 392.0], // G
    ],
    leadNotes: [659.25, 587.33, 523.25, 493.88, 523.25, 587.33, 659.25, 783.99],
    waveform: 'triangle',
    bassFreqs: [130.81, 110.0, 87.31, 98.0],
    kickGain: 0.14,
    hatGain: 0.02,
  },
  royal_pulse: {
    chords: [
      [164.81, 196.0, 246.94, 293.66], // Em7
      [130.81, 164.81, 196.0, 246.94], // Cmaj7
      [146.83, 174.61, 220.0, 261.63], // Dm7
      [123.47, 146.83, 185.0, 220.0], // Bm7
    ],
    leadNotes: [493.88, 587.33, 659.25, 783.99, 659.25, 587.33, 493.88, 440],
    waveform: 'sawtooth',
    bassFreqs: [82.41, 65.41, 73.42, 61.74],
    kickGain: 0.38,
    hatGain: 0.08,
  },
};

export class MusicEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private customAudio: HTMLAudioElement | null = null;
  private stepTimer: number | null = null;

  private isPlaying = false;
  private volume = 0.45;
  private currentTrackId = MUSIC_TRACKS[0].id;
  private currentCustomUrl: string | null = null;
  private stepIndex = 0;

  private onTick?: (positionSec: number, bars: number[]) => void;
  private startTimestamp = Date.now();
  private basePositionSec = 0;

  constructor(onTick?: (positionSec: number, bars: number[]) => void) {
    this.onTick = onTick;
  }

  public setVolume(vol: number) {
    this.volume = Math.max(0, Math.min(1, vol));
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this.volume * 0.35, this.ctx.currentTime, 0.05);
    }
    if (this.customAudio) {
      this.customAudio.volume = this.volume;
    }
  }

  public unlock() {
    if (!this.ctx) {
      const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new Ctx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.volume * 0.35;
      this.masterGain.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  public syncState(state: RoomMusicState) {
    const elapsedSinceUpdate = state.isPlaying ? Math.max(0, (Date.now() - state.updatedAt) / 1000) : 0;
    const effectivePos = state.positionSec + elapsedSinceUpdate;

    if (state.youtubeVideoId) {
      this.stopPlayback();
      if (state.isPlaying) {
        this.stepTimer = window.setInterval(() => {
          const bars = Array.from({ length: 6 }, (_, i) => 26 + Math.round(Math.abs(Math.sin(Date.now() / 200 + i * 0.9)) * 66));
          this.onTick?.(effectivePos, bars);
        }, 180);
      } else {
        this.onTick?.(effectivePos, [8, 8, 8, 8, 8, 8]);
      }
      return;
    }

    const trackChanged = state.trackId !== this.currentTrackId || state.customUrl !== this.currentCustomUrl;
    this.currentTrackId = state.trackId;
    this.currentCustomUrl = state.customUrl;
    this.basePositionSec = effectivePos;
    this.startTimestamp = Date.now();

    if (state.isPlaying) {
      if (!this.isPlaying || trackChanged) {
        this.startPlayback(effectivePos);
      }
    } else {
      this.stopPlayback();
      this.onTick?.(effectivePos, [8, 8, 8, 8, 8, 8]);
    }
  }

  private startPlayback(offsetSec: number) {
    this.stopPlayback();
    this.isPlaying = true;
    this.startTimestamp = Date.now();
    this.basePositionSec = offsetSec;

    if (this.currentCustomUrl) {
      const audio = new Audio(this.currentCustomUrl);
      if (this.currentCustomUrl.startsWith('http://') || this.currentCustomUrl.startsWith('https://')) {
        audio.crossOrigin = 'anonymous';
      }
      audio.loop = true;
      audio.volume = this.volume;
      if (offsetSec > 0) {
        const applyOffset = () => {
          try {
            const dur = Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration : 180;
            audio.currentTime = offsetSec % dur;
          } catch {
            // ignore seek error before metadata
          }
        };
        if (audio.readyState >= 1) {
          applyOffset();
        } else {
          audio.addEventListener('loadedmetadata', applyOffset, { once: true });
        }
      }
      this.customAudio = audio;
      audio.play().catch((err: unknown) => {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        // Fallback to synth if custom stream is blocked by browser/CORS
        if (this.customAudio === audio) {
          this.currentCustomUrl = null;
          this.startSynthLoop();
        }
      });
      this.stepTimer = window.setInterval(() => {
        const pos = this.customAudio ? this.customAudio.currentTime : this.getCurrentPosition();
        const bars = Array.from({ length: 6 }, (_, i) => 22 + Math.round(Math.abs(Math.sin(Date.now() / 220 + i)) * 68));
        this.onTick?.(pos, bars);
      }, 150);
      return;
    }

    this.startSynthLoop();
  }

  private startSynthLoop() {
    this.unlock();
    const track = MUSIC_TRACKS.find((t) => t.id === this.currentTrackId) || MUSIC_TRACKS[0];
    const preset = PRESET_CONFIGS[track.synthPreset];
    const stepMs = (60 / track.bpm / 2) * 1000; // eighth-note steps
    this.stepIndex = Math.floor((this.basePositionSec * 1000) / stepMs);

    const runStep = () => {
      if (!this.isPlaying || !this.ctx || !this.masterGain) return;
      if (this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }

      const now = this.ctx.currentTime;
      const barStep = this.stepIndex % 8;
      const chordIdx = Math.floor(this.stepIndex / 8) % preset.chords.length;

      // Chord pad on beat 0 of every bar
      if (barStep === 0) {
        const chord = preset.chords[chordIdx];
        chord.forEach((freq) => {
          this.playTone(freq, preset.waveform, now, stepMs * 7.5 / 1000, 0.14, 950);
        });
        this.playTone(preset.bassFreqs[chordIdx], 'sine', now, stepMs * 3.5 / 1000, 0.34, 400);
      }

      // Soft bass pulse on beat 4
      if (barStep === 4) {
        this.playTone(preset.bassFreqs[chordIdx] * 1.5, 'sine', now, stepMs * 2 / 1000, 0.22, 420);
      }

      // Soft kick on 0 and 4
      if (barStep === 0 || barStep === 4) {
        this.playKick(now, preset.kickGain);
      }

      // Soft hi-hat on odd eighth notes
      if (barStep % 2 === 1) {
        this.playHat(now, preset.hatGain);
      }

      // Melodic arpeggio note on select steps
      if (barStep === 1 || barStep === 3 || barStep === 5 || barStep === 6) {
        const noteFreq = preset.leadNotes[(this.stepIndex + chordIdx) % preset.leadNotes.length];
        this.playTone(noteFreq, 'triangle', now, stepMs * 1.4 / 1000, 0.11, 1800);
      }

      const bars = Array.from({ length: 6 }, (_, i) => {
        const pulse = barStep === 0 || barStep === 4 ? 85 : 42;
        return Math.min(100, Math.max(14, Math.round(pulse - i * 6 + Math.sin(this.stepIndex + i) * 24)));
      });
      this.onTick?.(this.getCurrentPosition(), bars);
      this.stepIndex++;
    };

    runStep();
    this.stepTimer = window.setInterval(runStep, stepMs);
  }

  private playTone(
    freq: number,
    type: OscillatorType,
    startTime: number,
    duration: number,
    peakGain: number,
    cutoffHz: number
  ) {
    if (!this.ctx || !this.masterGain) return;
    const osc = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, startTime);

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(cutoffHz, startTime);

    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.linearRampToValueAtTime(peakGain, startTime + 0.04);
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);

    osc.start(startTime);
    osc.stop(startTime + duration + 0.05);
  }

  private playKick(startTime: number, peakGain: number) {
    if (!this.ctx || !this.masterGain) return;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(115, startTime);
    osc.frequency.exponentialRampToValueAtTime(38, startTime + 0.12);

    gain.gain.setValueAtTime(peakGain, startTime);
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + 0.16);

    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(startTime);
    osc.stop(startTime + 0.18);
  }

  private playHat(startTime: number, peakGain: number) {
    if (!this.ctx || !this.masterGain) return;
    const bufferSize = this.ctx.sampleRate * 0.04;
    const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    const noise = this.ctx.createBufferSource();
    noise.buffer = buffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.setValueAtTime(6000, startTime);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(peakGain, startTime);
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + 0.04);

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    noise.start(startTime);
  }

  private getCurrentPosition(): number {
    const track = MUSIC_TRACKS.find((t) => t.id === this.currentTrackId) || MUSIC_TRACKS[0];
    const elapsed = (Date.now() - this.startTimestamp) / 1000;
    return (this.basePositionSec + elapsed) % track.durationSec;
  }

  public stopPlayback() {
    this.isPlaying = false;
    if (this.stepTimer !== null) {
      clearInterval(this.stepTimer);
      this.stepTimer = null;
    }
    if (this.customAudio) {
      this.customAudio.pause();
      this.customAudio.src = '';
      this.customAudio = null;
    }
  }

  public destroy() {
    this.stopPlayback();
    if (this.ctx) {
      this.ctx.close().catch(() => {});
      this.ctx = null;
    }
  }
}
