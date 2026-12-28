"use client";

import type { VoiceQueueItem } from "@/lib/engine/types";

type AudioStateListener = (state: {
  speaking: VoiceQueueItem | null;
  queueLength: number;
  muted: boolean;
  sfxEnabled: boolean;
  rate: number;
  voiceName: string;
  availableVoices: string[];
  level: number;
}) => void;

const PRIORITY_RANK: Record<VoiceQueueItem["priority"], number> = {
  ALERT: 3,
  DEBATE: 2,
  SUMMARY: 1,
};

class TerminalAudioEngine {
  private queue: VoiceQueueItem[] = [];
  private speaking: VoiceQueueItem | null = null;
  private muted = false;
  private sfxEnabled = true;
  private rate = 1.08;
  private selectedVoiceName = "";
  private availableVoices: SpeechSynthesisVoice[] = [];
  private listeners = new Set<AudioStateListener>();
  private audioCtx: AudioContext | null = null;
  private waveTimer: number | null = null;
  private currentLevel = 0;

  constructor() {
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      this.refreshVoices();
      window.speechSynthesis.onvoiceschanged = () => {
        this.refreshVoices();
      };
    }
  }

  private refreshVoices() {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
    const voices = window.speechSynthesis.getVoices();
    if (!voices.length) return;
    this.availableVoices = voices;
    if (!this.selectedVoiceName) {
      const trVoice =
        voices.find((v) => v.lang.toLowerCase().startsWith("tr")) ??
        voices.find((v) => v.lang.toLowerCase().startsWith("en")) ??
        voices[0];
      if (trVoice) this.selectedVoiceName = trVoice.name;
    }
    this.emit();
  }

  private ensureAudioContext(): AudioContext | null {
    if (typeof window === "undefined") return null;
    if (!this.audioCtx) {
      const Ctx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext;
      if (Ctx) this.audioCtx = new Ctx();
    }
    if (this.audioCtx?.state === "suspended") {
      this.audioCtx.resume().catch(() => {});
    }
    return this.audioCtx;
  }

  subscribe(listener: AudioStateListener): () => void {
    this.listeners.add(listener);
    this.emit();
    return () => {
      this.listeners.delete(listener);
    };
  }

  private emit() {
    const snapshot = {
      speaking: this.speaking,
      queueLength: this.queue.length,
      muted: this.muted,
      sfxEnabled: this.sfxEnabled,
      rate: this.rate,
      voiceName: this.selectedVoiceName || "Sistem Varsayılan (TR)",
      availableVoices: this.availableVoices
        .filter(
          (v) =>
            v.lang.toLowerCase().startsWith("tr") ||
            v.lang.toLowerCase().startsWith("en")
        )
        .slice(0, 12)
        .map((v) => v.name),
      level: this.currentLevel,
    };
    this.listeners.forEach((fn) => fn(snapshot));
  }

  setMuted(muted: boolean) {
    this.muted = muted;
    if (muted) {
      this.stopSpeechOnly();
    } else if (!this.speaking && this.queue.length > 0) {
      this.processNext();
    }
    this.emit();
  }

  setSfxEnabled(enabled: boolean) {
    this.sfxEnabled = enabled;
    this.emit();
  }

  setRate(rate: number) {
    this.rate = Math.min(1.6, Math.max(0.75, rate));
    this.emit();
  }

  setVoice(voiceName: string) {
    this.selectedVoiceName = voiceName;
    this.emit();
  }

  enqueue(item: VoiceQueueItem) {
    // Deduplicate identical trailing utterance
    if (
      this.speaking?.text === item.text ||
      this.queue.some((q) => q.text === item.text)
    ) {
      return;
    }
    this.queue.push(item);
    this.queue.sort(
      (a, b) => PRIORITY_RANK[b.priority] - PRIORITY_RANK[a.priority]
    );
    if (this.queue.length > 8) {
      this.queue = this.queue.slice(0, 8);
    }
    if (!this.muted && !this.speaking) {
      this.processNext();
    } else {
      this.emit();
    }
  }

  skip() {
    this.stopSpeechOnly();
    this.processNext();
  }

  clearAll() {
    this.queue = [];
    this.stopSpeechOnly();
    this.emit();
  }

  private stopSpeechOnly() {
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
    this.stopWaveTicker();
    this.speaking = null;
    this.currentLevel = 0;
  }

  private startWaveTicker() {
    this.stopWaveTicker();
    if (typeof window === "undefined") return;
    this.waveTimer = window.setInterval(() => {
      this.currentLevel = 0.25 + Math.random() * 0.75;
      this.emit();
    }, 110);
  }

  private stopWaveTicker() {
    if (this.waveTimer !== null && typeof window !== "undefined") {
      window.clearInterval(this.waveTimer);
      this.waveTimer = null;
    }
  }

  private processNext() {
    if (this.muted) {
      this.speaking = null;
      this.emit();
      return;
    }
    const next = this.queue.shift() ?? null;
    this.speaking = next;
    if (!next) {
      this.stopWaveTicker();
      this.currentLevel = 0;
      this.emit();
      return;
    }

    if (typeof window === "undefined" || !("speechSynthesis" in window)) {
      this.speaking = null;
      this.emit();
      return;
    }

    try {
      const utterance = new SpeechSynthesisUtterance(next.text);
      utterance.lang = "tr-TR";
      utterance.rate = this.rate;
      utterance.pitch = 1.0;

      const voice = this.availableVoices.find(
        (v) => v.name === this.selectedVoiceName
      );
      if (voice) {
        utterance.voice = voice;
        utterance.lang = voice.lang;
      }

      utterance.onstart = () => {
        this.startWaveTicker();
        this.emit();
      };
      utterance.onboundary = () => {
        this.currentLevel = 0.45 + Math.random() * 0.55;
        this.emit();
      };
      utterance.onend = () => {
        this.stopWaveTicker();
        this.speaking = null;
        this.currentLevel = 0;
        this.emit();
        this.processNext();
      };
      utterance.onerror = () => {
        this.stopWaveTicker();
        this.speaking = null;
        this.currentLevel = 0;
        this.emit();
        this.processNext();
      };

      this.startWaveTicker();
      this.emit();
      window.speechSynthesis.speak(utterance);
    } catch {
      this.stopWaveTicker();
      this.speaking = null;
      this.emit();
    }
  }

  playTone(freq: number, durationSec: number, gainPeak = 0.045, type: OscillatorType = "triangle") {
    if (this.muted || !this.sfxEnabled) return;
    const ctx = this.ensureAudioContext();
    if (!ctx) return;
    try {
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(gainPeak, now + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + durationSec + 0.02);
    } catch {
      // Audio context blocked before gesture — ignore quietly
    }
  }

  playPipeSnap() {
    this.playTone(540, 0.055, 0.04, "triangle");
    setTimeout(() => this.playTone(810, 0.065, 0.035, "sine"), 45);
  }

  playBootTick() {
    this.playTone(320, 0.05, 0.035, "square");
  }

  playDoneChime() {
    this.playTone(440, 0.08, 0.035, "sine");
    setTimeout(() => this.playTone(659.25, 0.12, 0.035, "sine"), 75);
  }

  playAlertPulse() {
    this.playTone(210, 0.12, 0.045, "sawtooth");
  }
}

let singleton: TerminalAudioEngine | null = null;

export function getAudioEngine(): TerminalAudioEngine {
  if (!singleton) {
    singleton = new TerminalAudioEngine();
  }
  return singleton;
}
