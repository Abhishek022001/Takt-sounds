import {
  BassStep,
  ChordStep,
  DrumStep,
  DrumTrackId,
  DrumVoiceParams,
  MixerChannel,
  PatternData,
  TaktPatch,
  TrackId,
} from '../types/music';

function d(pattern: string): DrumStep[] {
  return pattern
    .replace(/\s+/g, '')
    .split('')
    .slice(0, 16)
    .map((ch) => ({
      active: ch === 'x' || ch === 'X' || ch === '1' || ch === '2',
      accent: ch === 'X' || ch === '2',
    }));
}

function emptyDrum(): DrumStep[] {
  return Array.from({ length: 16 }, () => ({ active: false, accent: false }));
}

function makeBass(entries: Array<[number, number, boolean?, boolean?]>): BassStep[] {
  const arr: BassStep[] = Array.from({ length: 16 }, () => ({
    active: false,
    midi: 36,
    accent: false,
    slide: false,
  }));
  for (const [step, midi, accent = false, slide = false] of entries) {
    if (step >= 0 && step < 16) {
      arr[step] = { active: true, midi, accent, slide };
    }
  }
  return arr;
}

function makeChords(entries: Array<[number, number, boolean?]>): ChordStep[] {
  const arr: ChordStep[] = Array.from({ length: 16 }, () => ({
    active: false,
    slot: 0,
    accent: false,
  }));
  for (const [step, slot, accent = false] of entries) {
    if (step >= 0 && step < 16) {
      arr[step] = { active: true, slot, accent };
    }
  }
  return arr;
}

export function createEmptyPattern(defaultMidi = 36): PatternData {
  return {
    drums: {
      kick: emptyDrum(),
      snare: emptyDrum(),
      clap: emptyDrum(),
      chh: emptyDrum(),
      ohh: emptyDrum(),
      perc: emptyDrum(),
    },
    bass: Array.from({ length: 16 }, () => ({ active: false, midi: defaultMidi, accent: false, slide: false })),
    chords: Array.from({ length: 16 }, () => ({ active: false, slot: 0, accent: false })),
  };
}

function baseDrumParams(): Record<DrumTrackId, DrumVoiceParams> {
  return {
    kick: { pitch: 0.34, decay: 0.56, tone: 0.42, drive: 0.25 },
    snare: { pitch: 0.48, decay: 0.44, tone: 0.55, drive: 0.1 },
    clap: { pitch: 0.52, decay: 0.48, tone: 0.58, drive: 0.08 },
    chh: { pitch: 0.56, decay: 0.28, tone: 0.62, drive: 0 },
    ohh: { pitch: 0.5, decay: 0.58, tone: 0.64, drive: 0 },
    perc: { pitch: 0.42, decay: 0.34, tone: 0.48, drive: 0.1 },
  };
}

function baseMixer(overrides?: Partial<Record<TrackId, Partial<MixerChannel>>>): Record<TrackId, MixerChannel> {
  const defaults: Record<TrackId, MixerChannel> = {
    kick: { volume: 0.88, pan: 0, reverbSend: 0.04, delaySend: 0, mute: false, solo: false },
    snare: { volume: 0.68, pan: -0.05, reverbSend: 0.22, delaySend: 0.06, mute: false, solo: false },
    clap: { volume: 0.64, pan: 0.06, reverbSend: 0.34, delaySend: 0.1, mute: false, solo: false },
    chh: { volume: 0.56, pan: 0.18, reverbSend: 0.08, delaySend: 0.08, mute: false, solo: false },
    ohh: { volume: 0.52, pan: -0.18, reverbSend: 0.22, delaySend: 0.12, mute: false, solo: false },
    perc: { volume: 0.58, pan: 0.26, reverbSend: 0.28, delaySend: 0.36, mute: false, solo: false },
    bass: { volume: 0.78, pan: 0, reverbSend: 0.06, delaySend: 0.14, mute: false, solo: false },
    chord: { volume: 0.66, pan: -0.04, reverbSend: 0.48, delaySend: 0.32, mute: false, solo: false },
  };
  if (!overrides) return defaults;
  for (const key of Object.keys(overrides) as TrackId[]) {
    defaults[key] = { ...defaults[key], ...overrides[key] };
  }
  return defaults;
}

export const FACTORY_PRESETS: TaktPatch[] = [
  // 1. Midnight House (122 BPM, A minor / dorian)
  {
    id: 'factory-midnight-house',
    name: 'Midnight House',
    keyRoot: 9, // A
    scale: 'dorian',
    bpm: 122,
    swing: 16,
    activeSlot: 'A',
    chainMode: false,
    isFactory: true,
    drumParams: {
      ...baseDrumParams(),
      kick: { pitch: 0.3, decay: 0.62, tone: 0.38, drive: 0.3 },
      clap: { pitch: 0.46, decay: 0.52, tone: 0.52, drive: 0.1 },
      chh: { pitch: 0.64, decay: 0.22, tone: 0.68, drive: 0 },
      ohh: { pitch: 0.54, decay: 0.56, tone: 0.66, drive: 0 },
      perc: { pitch: 0.38, decay: 0.32, tone: 0.62, drive: 0.05 },
    },
    synthParams: {
      waveform: 'sawtooth',
      subLevel: 0.58,
      detune: 0.24,
      cutoff: 0.28,
      resonance: 0.36,
      envAmount: 0.56,
      decay: 0.34,
      attack: 0.04,
      sustain: 0.24,
      release: 0.22,
      glide: 0.32,
      drive: 0.22,
    },
    chordParams: {
      mode: 'epiano',
      cutoff: 0.56,
      resonance: 0.14,
      detune: 0.32,
      attack: 0.08,
      release: 0.46,
      strum: 0.28,
    },
    chordSlots: [
      { root: 9, quality: 'min9', octave: 3, inversion: 0 }, // Am9
      { root: 5, quality: 'maj7', octave: 3, inversion: 1 }, // Fmaj7
      { root: 2, quality: 'min7', octave: 3, inversion: 0 }, // Dm7
      { root: 4, quality: 'sus4', octave: 3, inversion: 0 }, // Esus4
    ],
    patterns: {
      A: {
        drums: {
          kick: d('X... X... X... X...'),
          snare: d('.... .... .... ....'),
          clap: d('.... X... .... X...'),
          chh: d('..x. ..x. ..x. ..x.'),
          ohh: d('..X. ..x. ..X. ..x.'),
          perc: d('...x ..x. .... x..x'),
        },
        bass: makeBass([
          [0, 33, true],
          [3, 33, false],
          [6, 36, false, true],
          [8, 33, true],
          [11, 38, false],
          [14, 40, true, true],
        ]),
        chords: makeChords([
          [0, 0, true],
          [6, 0, false],
          [11, 1, false],
        ]),
      },
      B: {
        drums: {
          kick: d('X... X... X... X..x'),
          snare: d('.... ..x. .... ..x.'),
          clap: d('.... X... .... X..x'),
          chh: d('x.x. x.x. x.x. x.x.'),
          ohh: d('..X. ..X. ..X. ..X.'),
          perc: d('...x .x.. ..x. .x.x'),
        },
        bass: makeBass([
          [0, 29, true],
          [3, 29, false],
          [6, 33, false, true],
          [8, 29, true],
          [10, 31, false],
          [12, 33, true, true],
          [14, 36, false],
        ]),
        chords: makeChords([
          [0, 1, true],
          [6, 2, false],
          [12, 3, true],
        ]),
      },
      C: {
        drums: {
          kick: d('X... X... X... X...'),
          snare: d('.... x... .... x...'),
          clap: d('.... X... .... X...'),
          chh: d('x.xx x.xx x.xx x.xx'),
          ohh: d('..x. ..X. ..x. ..X.'),
          perc: d('.x.. ...x .x.. x...'),
        },
        bass: makeBass([
          [0, 38, true],
          [2, 38, false],
          [3, 41, false, true],
          [6, 40, true],
          [8, 33, true],
          [11, 36, false],
          [13, 38, false, true],
          [14, 40, true],
        ]),
        chords: makeChords([
          [0, 2, true],
          [8, 0, true],
          [14, 3, false],
        ]),
      },
      D: {
        drums: {
          kick: d('X... X... X..x ..X.'),
          snare: d('.... x..x ...x x.x.'),
          clap: d('.... X... .... X.XX'),
          chh: d('xxxx xxxx xxxx xxxx'),
          ohh: d('..X. ..X. ..X. ....'),
          perc: d('x..x ..x. x..x .x..'),
        },
        bass: makeBass([
          [0, 40, true],
          [3, 40, false],
          [6, 36, false, true],
          [8, 33, true],
          [10, 36, false],
          [12, 38, true],
          [14, 40, true, true],
        ]),
        chords: makeChords([
          [0, 3, true],
          [4, 2, false],
          [8, 1, true],
          [12, 0, false],
        ]),
      },
    },
    mixer: baseMixer({
      snare: { volume: 0.42 },
      chord: { volume: 0.72, reverbSend: 0.56, delaySend: 0.36 },
    }),
    fx: {
      delayDivision: '3/16',
      delayFeedback: 0.42,
      delayMix: 0.34,
      reverbDecay: 0.62,
      reverbDamping: 0.48,
      reverbMix: 0.4,
      filterTilt: 0,
      drive: 0.14,
      masterVolume: 0.82,
    },
  },

  // 2. Dusty Lo-Fi (86 BPM, D minor / pentatonic)
  {
    id: 'factory-dusty-lofi',
    name: 'Dusty Lo-Fi',
    keyRoot: 2, // D
    scale: 'minor',
    bpm: 86,
    swing: 38,
    activeSlot: 'A',
    chainMode: false,
    isFactory: true,
    drumParams: {
      kick: { pitch: 0.42, decay: 0.48, tone: 0.24, drive: 0.32 },
      snare: { pitch: 0.36, decay: 0.38, tone: 0.32, drive: 0.22 },
      clap: { pitch: 0.38, decay: 0.32, tone: 0.34, drive: 0.14 },
      chh: { pitch: 0.44, decay: 0.24, tone: 0.36, drive: 0.05 },
      ohh: { pitch: 0.42, decay: 0.42, tone: 0.4, drive: 0.04 },
      perc: { pitch: 0.3, decay: 0.28, tone: 0.32, drive: 0.08 },
    },
    synthParams: {
      waveform: 'triangle',
      subLevel: 0.65,
      detune: 0.18,
      cutoff: 0.24,
      resonance: 0.18,
      envAmount: 0.32,
      decay: 0.42,
      attack: 0.06,
      sustain: 0.42,
      release: 0.32,
      glide: 0.25,
      drive: 0.18,
    },
    chordParams: {
      mode: 'epiano',
      cutoff: 0.38,
      resonance: 0.12,
      detune: 0.52,
      attack: 0.14,
      release: 0.68,
      strum: 0.54,
    },
    chordSlots: [
      { root: 2, quality: 'min9', octave: 3, inversion: 0 }, // Dm9
      { root: 7, quality: 'dom7', octave: 3, inversion: 1 }, // G7
      { root: 0, quality: 'maj9', octave: 3, inversion: 0 }, // Cmaj9
      { root: 9, quality: 'min7', octave: 3, inversion: 0 }, // Am7
    ],
    patterns: {
      A: {
        drums: {
          kick: d('X... ..x. .x.. ..x.'),
          snare: d('.... X... .... X...'),
          clap: d('.... x... .... x...'),
          chh: d('x.x. x.x. x.x. x.x.'),
          ohh: d('.... ..x. .... ..x.'),
          perc: d('...x .... ..x. ....'),
        },
        bass: makeBass([
          [0, 38, true],
          [6, 38, false],
          [8, 43, true],
          [11, 41, false, true],
          [14, 38, false],
        ]),
        chords: makeChords([
          [0, 0, true],
          [8, 1, false],
        ]),
      },
      B: {
        drums: {
          kick: d('X... ..x. ..X. ....'),
          snare: d('.... X... .... X..x'),
          clap: d('.... .... .... x...'),
          chh: d('x.xx x.x. x.xx x.x.'),
          ohh: d('.... .... ..x. ....'),
          perc: d('..x. ...x .... .x..'),
        },
        bass: makeBass([
          [0, 36, true],
          [5, 36, false],
          [8, 33, true],
          [12, 36, false, true],
          [14, 38, false],
        ]),
        chords: makeChords([
          [0, 2, true],
          [8, 3, false],
        ]),
      },
      C: {
        drums: {
          kick: d('X..x ..x. .X.. ....'),
          snare: d('.... X..x .... X...'),
          clap: d('.... x... .... X...'),
          chh: d('x.x. x.xx x.x. x.xx'),
          ohh: d('.... ..x. .... ..x.'),
          perc: d('...x .... .x.x ....'),
        },
        bass: makeBass([
          [0, 38, true],
          [3, 41, false],
          [6, 43, false, true],
          [8, 36, true],
          [13, 33, false],
        ]),
        chords: makeChords([
          [0, 0, true],
          [6, 1, false],
          [10, 2, false],
        ]),
      },
      D: {
        drums: {
          kick: d('X... .... .x.x ..x.'),
          snare: d('.... X... .... X.x.'),
          clap: d('.... X... .... x...'),
          chh: d('x.x. x.x. x.x. ....'),
          ohh: d('.... .... .... ..X.'),
          perc: d('.x.. ..x. ...x x...'),
        },
        bass: makeBass([
          [0, 33, true],
          [4, 36, false],
          [8, 38, true, true],
          [12, 31, false],
        ]),
        chords: makeChords([
          [0, 3, true],
          [8, 1, false],
          [14, 0, true],
        ]),
      },
    },
    mixer: baseMixer({
      kick: { volume: 0.84 },
      snare: { volume: 0.72, reverbSend: 0.28 },
      clap: { volume: 0.44 },
      chord: { volume: 0.78, reverbSend: 0.56, delaySend: 0.26 },
      bass: { volume: 0.8 },
    }),
    fx: {
      delayDivision: '3/16',
      delayFeedback: 0.36,
      delayMix: 0.28,
      reverbDecay: 0.68,
      reverbDamping: 0.72,
      reverbMix: 0.46,
      filterTilt: -0.18,
      drive: 0.26,
      masterVolume: 0.84,
    },
  },

  // 3. Warehouse Acid (130 BPM, F phrygian)
  {
    id: 'factory-warehouse-acid',
    name: 'Warehouse Acid',
    keyRoot: 5, // F
    scale: 'phrygian',
    bpm: 130,
    swing: 8,
    activeSlot: 'A',
    chainMode: false,
    isFactory: true,
    drumParams: {
      kick: { pitch: 0.26, decay: 0.72, tone: 0.52, drive: 0.55 },
      snare: { pitch: 0.54, decay: 0.36, tone: 0.68, drive: 0.28 },
      clap: { pitch: 0.58, decay: 0.46, tone: 0.72, drive: 0.22 },
      chh: { pitch: 0.72, decay: 0.16, tone: 0.78, drive: 0.08 },
      ohh: { pitch: 0.62, decay: 0.58, tone: 0.75, drive: 0.06 },
      perc: { pitch: 0.58, decay: 0.28, tone: 0.72, drive: 0.18 },
    },
    synthParams: {
      waveform: 'sawtooth',
      subLevel: 0.35,
      detune: 0.12,
      cutoff: 0.22,
      resonance: 0.78,
      envAmount: 0.82,
      decay: 0.28,
      attack: 0.02,
      sustain: 0.16,
      release: 0.16,
      glide: 0.56,
      drive: 0.52,
    },
    chordParams: {
      mode: 'pluck',
      cutoff: 0.46,
      resonance: 0.42,
      detune: 0.36,
      attack: 0.03,
      release: 0.42,
      strum: 0.12,
    },
    chordSlots: [
      { root: 5, quality: 'min7', octave: 3, inversion: 0 }, // Fm7
      { root: 6, quality: 'maj7', octave: 3, inversion: 0 }, // F#maj7
      { root: 0, quality: 'sus4', octave: 3, inversion: 1 }, // Csus4
      { root: 3, quality: 'min', octave: 3, inversion: 0 }, // D#m
    ],
    patterns: {
      A: {
        drums: {
          kick: d('X... X... X... X...'),
          snare: d('.... .... .... ....'),
          clap: d('.... X... .... X...'),
          chh: d('xxxx xxxx xxxx xxxx'),
          ohh: d('..X. ..X. ..X. ..X.'),
          perc: d('...x ..x. ...x .x..'),
        },
        bass: makeBass([
          [0, 29, true],
          [2, 29, false],
          [3, 41, true, true],
          [5, 29, false],
          [6, 30, true, true],
          [8, 29, true],
          [10, 32, false],
          [11, 29, false, true],
          [12, 36, true],
          [14, 30, false, true],
          [15, 29, false],
        ]),
        chords: makeChords([
          [0, 0, true],
          [10, 1, false],
        ]),
      },
      B: {
        drums: {
          kick: d('X... X... X... X..x'),
          snare: d('.... ..x. .... ..x.'),
          clap: d('.... X... .... X...'),
          chh: d('x.xx xxxx x.xx xxxx'),
          ohh: d('..X. ..X. ..X. ..X.'),
          perc: d('x..x ..x. ..x. x.x.'),
        },
        bass: makeBass([
          [0, 29, true],
          [1, 30, false, true],
          [3, 32, true],
          [4, 29, false],
          [6, 41, true, true],
          [8, 29, true],
          [10, 36, false],
          [11, 37, true, true],
          [13, 36, false],
          [14, 30, true, true],
        ]),
        chords: makeChords([
          [0, 1, true],
          [6, 2, false],
          [12, 0, true],
        ]),
      },
      C: {
        drums: {
          kick: d('X... X... X.x. X...'),
          snare: d('.... x... .... x..x'),
          clap: d('.... X... .... X...'),
          chh: d('xxxx xxxx xxxx xxxx'),
          ohh: d('..x. ..X. ..x. ..X.'),
          perc: d('.x.x .x.x .x.x .x.x'),
        },
        bass: makeBass([
          [0, 41, true],
          [2, 29, false],
          [4, 30, true, true],
          [6, 29, false],
          [8, 36, true],
          [10, 37, false, true],
          [12, 32, true],
          [14, 30, false, true],
          [15, 29, true],
        ]),
        chords: makeChords([
          [3, 2, false],
          [11, 3, true],
        ]),
      },
      D: {
        drums: {
          kick: d('X..X ..X. X..X X.X.'),
          snare: d('.... x..x ..x. xxxx'),
          clap: d('.... X... .... X.XX'),
          chh: d('xxxx xxxx xxxx xxxx'),
          ohh: d('..X. .... ..X. ....'),
          perc: d('x.x. x.x. x.x. xxxx'),
        },
        bass: makeBass([
          [0, 29, true],
          [3, 41, true, true],
          [6, 42, true, true],
          [8, 41, false],
          [10, 36, true, true],
          [12, 30, true],
          [14, 29, true, true],
        ]),
        chords: makeChords([
          [0, 0, true],
          [8, 1, true],
          [12, 2, true],
        ]),
      },
    },
    mixer: baseMixer({
      kick: { volume: 0.92 },
      bass: { volume: 0.84, delaySend: 0.34, reverbSend: 0.14 },
      chord: { volume: 0.56, delaySend: 0.44, reverbSend: 0.48 },
      perc: { volume: 0.62, delaySend: 0.46 },
    }),
    fx: {
      delayDivision: '3/16',
      delayFeedback: 0.48,
      delayMix: 0.38,
      reverbDecay: 0.58,
      reverbDamping: 0.38,
      reverbMix: 0.34,
      filterTilt: 0,
      drive: 0.32,
      masterVolume: 0.8,
    },
  },

  // 4. Velvet Electro (114 BPM, E minor)
  {
    id: 'factory-velvet-electro',
    name: 'Velvet Electro',
    keyRoot: 4, // E
    scale: 'minor',
    bpm: 114,
    swing: 12,
    activeSlot: 'A',
    chainMode: false,
    isFactory: true,
    drumParams: {
      kick: { pitch: 0.36, decay: 0.54, tone: 0.46, drive: 0.24 },
      snare: { pitch: 0.56, decay: 0.46, tone: 0.66, drive: 0.12 },
      clap: { pitch: 0.54, decay: 0.42, tone: 0.64, drive: 0.08 },
      chh: { pitch: 0.68, decay: 0.18, tone: 0.72, drive: 0 },
      ohh: { pitch: 0.58, decay: 0.48, tone: 0.68, drive: 0 },
      perc: { pitch: 0.62, decay: 0.22, tone: 0.68, drive: 0.06 },
    },
    synthParams: {
      waveform: 'square',
      subLevel: 0.46,
      detune: 0.32,
      cutoff: 0.36,
      resonance: 0.28,
      envAmount: 0.48,
      decay: 0.32,
      attack: 0.02,
      sustain: 0.32,
      release: 0.22,
      glide: 0.22,
      drive: 0.16,
    },
    chordParams: {
      mode: 'pad',
      cutoff: 0.48,
      resonance: 0.22,
      detune: 0.48,
      attack: 0.24,
      release: 0.68,
      strum: 0.34,
    },
    chordSlots: [
      { root: 4, quality: 'min9', octave: 3, inversion: 0 }, // Em9
      { root: 0, quality: 'maj7', octave: 3, inversion: 0 }, // Cmaj7
      { root: 9, quality: 'min7', octave: 3, inversion: 1 }, // Am7
      { root: 11, quality: 'sus4', octave: 3, inversion: 0 }, // Bsus4
    ],
    patterns: {
      A: {
        drums: {
          kick: d('X..x ..X. ..x. ....'),
          snare: d('.... X... .... X...'),
          clap: d('.... x... .... X...'),
          chh: d('x.xx x.x. x.xx x.x.'),
          ohh: d('..x. ..X. .... ..x.'),
          perc: d('...x .x.. ..x. ...x'),
        },
        bass: makeBass([
          [0, 40, true],
          [3, 40, false],
          [6, 43, true],
          [8, 40, false],
          [10, 47, true],
          [12, 43, false, true],
          [14, 42, false],
        ]),
        chords: makeChords([
          [0, 0, true],
          [8, 1, false],
        ]),
      },
      B: {
        drums: {
          kick: d('X..x ..X. .x.. ..x.'),
          snare: d('.... X... .... X..x'),
          clap: d('.... X... .... X...'),
          chh: d('xxxx .x.x xxxx .x.x'),
          ohh: d('..X. ..X. ..X. ..X.'),
          perc: d('.x.. ..x. x..x .x..'),
        },
        bass: makeBass([
          [0, 36, true],
          [3, 40, false],
          [6, 43, true],
          [8, 33, true],
          [11, 36, false, true],
          [14, 38, false],
        ]),
        chords: makeChords([
          [0, 2, true],
          [8, 3, true],
        ]),
      },
      C: {
        drums: {
          kick: d('X... ..X. X..x ....'),
          snare: d('.... X..x .... X...'),
          clap: d('.... X... .... X...'),
          chh: d('x.x. x.xx x.x. x.xx'),
          ohh: d('.... ..X. .... ..X.'),
          perc: d('x..x ...x ..x. .x..'),
        },
        bass: makeBass([
          [0, 40, true],
          [2, 43, false],
          [4, 47, true],
          [6, 45, false, true],
          [8, 43, true],
          [11, 40, false],
          [14, 38, true],
        ]),
        chords: makeChords([
          [0, 0, true],
          [6, 2, false],
          [12, 1, true],
        ]),
      },
      D: {
        drums: {
          kick: d('X..x ..X. ..X. X...'),
          snare: d('.... X... ..x. X.XX'),
          clap: d('.... X... .... X...'),
          chh: d('xxxx xxxx xxxx xxxx'),
          ohh: d('..X. ..X. .... ..X.'),
          perc: d('.x.x .x.x x..x ..x.'),
        },
        bass: makeBass([
          [0, 35, true],
          [3, 38, false],
          [6, 40, true],
          [8, 43, true],
          [10, 42, false, true],
          [12, 40, true],
          [14, 35, false],
        ]),
        chords: makeChords([
          [0, 3, true],
          [8, 1, true],
        ]),
      },
    },
    mixer: baseMixer({
      snare: { volume: 0.72, reverbSend: 0.36 },
      bass: { volume: 0.74 },
      chord: { volume: 0.68, reverbSend: 0.58, delaySend: 0.38 },
    }),
    fx: {
      delayDivision: '1/4',
      delayFeedback: 0.44,
      delayMix: 0.32,
      reverbDecay: 0.74,
      reverbDamping: 0.44,
      reverbMix: 0.48,
      filterTilt: 0,
      drive: 0.14,
      masterVolume: 0.82,
    },
  },

  // 5. Glass Ambient (92 BPM, C major / add9)
  {
    id: 'factory-glass-ambient',
    name: 'Glass Ambient',
    keyRoot: 0, // C
    scale: 'major',
    bpm: 92,
    swing: 10,
    activeSlot: 'A',
    chainMode: false,
    isFactory: true,
    drumParams: {
      kick: { pitch: 0.38, decay: 0.68, tone: 0.22, drive: 0.08 },
      snare: { pitch: 0.42, decay: 0.36, tone: 0.44, drive: 0.02 },
      clap: { pitch: 0.48, decay: 0.58, tone: 0.48, drive: 0 },
      chh: { pitch: 0.58, decay: 0.2, tone: 0.48, drive: 0 },
      ohh: { pitch: 0.52, decay: 0.64, tone: 0.52, drive: 0 },
      perc: { pitch: 0.74, decay: 0.52, tone: 0.34, drive: 0 },
    },
    synthParams: {
      waveform: 'sine',
      subLevel: 0.3,
      detune: 0.36,
      cutoff: 0.44,
      resonance: 0.16,
      envAmount: 0.3,
      decay: 0.56,
      attack: 0.18,
      sustain: 0.48,
      release: 0.58,
      glide: 0.48,
      drive: 0.04,
    },
    chordParams: {
      mode: 'pad',
      cutoff: 0.52,
      resonance: 0.14,
      detune: 0.6,
      attack: 0.58,
      release: 0.86,
      strum: 0.72,
    },
    chordSlots: [
      { root: 0, quality: 'maj9', octave: 4, inversion: 0 }, // Cmaj9
      { root: 9, quality: 'min9', octave: 3, inversion: 1 }, // Am9
      { root: 5, quality: 'maj9', octave: 3, inversion: 0 }, // Fmaj9
      { root: 7, quality: 'add9', octave: 3, inversion: 0 }, // Gadd9
    ],
    patterns: {
      A: {
        drums: {
          kick: d('X... .... ..x. ....'),
          snare: d('.... .... .... ....'),
          clap: d('.... .... X... ....'),
          chh: d('..x. ..x. ..x. ..x.'),
          ohh: d('.... .... .... ..x.'),
          perc: d('x..x ..x. .x.. ..x.'),
        },
        bass: makeBass([
          [0, 36, true],
          [8, 43, false, true],
          [12, 40, false],
        ]),
        chords: makeChords([
          [0, 0, true],
          [8, 1, false],
        ]),
      },
      B: {
        drums: {
          kick: d('X... .... X... ....'),
          snare: d('.... .... .... x...'),
          clap: d('.... .... X... ....'),
          chh: d('x.x. x.x. x.x. x.x.'),
          ohh: d('.... ..x. .... ....'),
          perc: d('.x.. x..x ..x. .x..'),
        },
        bass: makeBass([
          [0, 41, true],
          [8, 43, false, true],
        ]),
        chords: makeChords([
          [0, 2, true],
          [8, 3, false],
        ]),
      },
      C: {
        drums: {
          kick: d('X... ..x. ..x. ....'),
          snare: d('.... x... .... x...'),
          clap: d('.... .... x... ....'),
          chh: d('..x. x.x. ..x. x.x.'),
          ohh: d('.... .... .... x...'),
          perc: d('x..x .x.. x..x ..x.'),
        },
        bass: makeBass([
          [0, 40, true],
          [6, 43, false],
          [10, 45, false, true],
        ]),
        chords: makeChords([
          [0, 0, true],
          [8, 2, true],
        ]),
      },
      D: {
        drums: {
          kick: d('X... .... .... ....'),
          snare: d('.... .... .... ....'),
          clap: d('.... .... X... ....'),
          chh: d('x... x... x... x...'),
          ohh: d('.... .... .... ..x.'),
          perc: d('x.x. ..x. .x.x ..x.'),
        },
        bass: makeBass([
          [0, 36, true],
          [8, 31, false, true],
        ]),
        chords: makeChords([
          [0, 3, true],
          [8, 0, false],
        ]),
      },
    },
    mixer: baseMixer({
      kick: { volume: 0.68, reverbSend: 0.24 },
      clap: { volume: 0.4, reverbSend: 0.72 },
      chh: { volume: 0.36, reverbSend: 0.32 },
      perc: { volume: 0.64, reverbSend: 0.68, delaySend: 0.62 },
      bass: { volume: 0.62, reverbSend: 0.36 },
      chord: { volume: 0.76, reverbSend: 0.76, delaySend: 0.48 },
    }),
    fx: {
      delayDivision: '3/8',
      delayFeedback: 0.56,
      delayMix: 0.48,
      reverbDecay: 0.9,
      reverbDamping: 0.34,
      reverbMix: 0.66,
      filterTilt: 0,
      drive: 0.04,
      masterVolume: 0.84,
    },
  },
];

export function clonePatch(patch: TaktPatch): TaktPatch {
  return JSON.parse(JSON.stringify(patch)) as TaktPatch;
}
