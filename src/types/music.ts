export type DrumTrackId = 'kick' | 'snare' | 'clap' | 'chh' | 'ohh' | 'perc';
export type TrackId = DrumTrackId | 'bass' | 'chord';
export type PatternSlot = 'A' | 'B' | 'C' | 'D';
export type ViewTab = 'sequencer' | 'synth' | 'chords' | 'mixer';
export type SynthWaveform = 'sawtooth' | 'triangle' | 'square' | 'sine';
export type ChordVoiceMode = 'epiano' | 'pad' | 'pluck';

export type ChordQuality =
  | 'maj'
  | 'min'
  | 'maj7'
  | 'min7'
  | 'dom7'
  | 'min9'
  | 'maj9'
  | 'sus4'
  | 'sus2'
  | 'add9'
  | 'dim7';

export interface DrumStep {
  active: boolean;
  accent: boolean; // true = high velocity (~1.0), false = normal (~0.72)
}

export interface BassStep {
  active: boolean;
  midi: number; // MIDI note number (e.g. 36 = C2)
  accent: boolean;
  slide: boolean; // portamento glide into this step
}

export interface ChordStep {
  active: boolean;
  slot: number; // 0..3 index into chordSlots
  accent: boolean;
}

export interface ChordSlot {
  root: number; // pitch class 0..11 (C=0..B=11)
  quality: ChordQuality;
  octave: number; // base octave 2..5
  inversion: number; // 0..2
}

export interface DrumVoiceParams {
  pitch: number; // 0..1 normalized
  decay: number; // 0..1 normalized
  tone: number; // 0..1 normalized
  drive: number; // 0..1 normalized
}

export interface SynthParams {
  waveform: SynthWaveform;
  subLevel: number; // 0..1
  detune: number; // 0..1 (0..25 cents)
  cutoff: number; // 0..1 (mapped log 80Hz..12000Hz)
  resonance: number; // 0..1
  envAmount: number; // 0..1
  decay: number; // 0..1
  attack: number; // 0..1
  sustain: number; // 0..1
  release: number; // 0..1
  glide: number; // 0..1
  drive: number; // 0..1
}

export interface ChordSynthParams {
  mode: ChordVoiceMode;
  cutoff: number; // 0..1
  resonance: number; // 0..1
  detune: number; // 0..1
  attack: number; // 0..1
  release: number; // 0..1
  strum: number; // 0..1 (0..80ms arpeggiated roll)
}

export interface MixerChannel {
  volume: number; // 0..1
  pan: number; // -1..1
  reverbSend: number; // 0..1
  delaySend: number; // 0..1
  mute: boolean;
  solo: boolean;
}

export interface MasterFxParams {
  delayDivision: '1/8' | '3/16' | '1/4' | '3/8';
  delayFeedback: number; // 0..0.85
  delayMix: number; // 0..1
  reverbDecay: number; // 0..1 (0.6s..5.5s)
  reverbDamping: number; // 0..1
  reverbMix: number; // 0..1
  filterTilt: number; // -1 (LPF) .. 0 (bypass) .. +1 (HPF)
  drive: number; // 0..1
  masterVolume: number; // 0..1
}

export interface PatternData {
  drums: Record<DrumTrackId, DrumStep[]>;
  bass: BassStep[];
  chords: ChordStep[];
}

export interface TaktPatch {
  id: string;
  name: string;
  keyRoot: number; // 0..11
  scale: ScaleName;
  bpm: number;
  swing: number; // 0..66 (% offset on even 16ths)
  activeSlot: PatternSlot;
  chainMode: boolean;
  patterns: Record<PatternSlot, PatternData>;
  drumParams: Record<DrumTrackId, DrumVoiceParams>;
  synthParams: SynthParams;
  chordParams: ChordSynthParams;
  chordSlots: [ChordSlot, ChordSlot, ChordSlot, ChordSlot];
  mixer: Record<TrackId, MixerChannel>;
  fx: MasterFxParams;
  isFactory?: boolean;
  updatedAt?: number;
}

export type ScaleName = 'minor' | 'major' | 'dorian' | 'phrygian' | 'pentatonic';

export const DRUM_TRACKS: { id: DrumTrackId; label: string; short: string }[] = [
  { id: 'kick', label: 'Kick', short: 'BD' },
  { id: 'snare', label: 'Snare', short: 'SD' },
  { id: 'clap', label: 'Clap', short: 'CP' },
  { id: 'chh', label: 'Closed Hat', short: 'CH' },
  { id: 'ohh', label: 'Open Hat', short: 'OH' },
  { id: 'perc', label: 'Rim / Tom', short: 'PC' },
];

export const ALL_TRACKS: { id: TrackId; label: string; short: string; group: 'drum' | 'synth' }[] = [
  ...DRUM_TRACKS.map((t) => ({ ...t, group: 'drum' as const })),
  { id: 'bass', label: 'Bass Synth', short: 'BS', group: 'synth' },
  { id: 'chord', label: 'Chords', short: 'CD', group: 'synth' },
];

export const PATTERN_SLOTS: PatternSlot[] = ['A', 'B', 'C', 'D'];
