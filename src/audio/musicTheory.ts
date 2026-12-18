import { ChordQuality, ChordSlot, ScaleName } from '../types/music';

export const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'] as const;

export const SCALE_INTERVALS: Record<ScaleName, number[]> = {
  minor: [0, 2, 3, 5, 7, 8, 10],
  major: [0, 2, 4, 5, 7, 9, 11],
  dorian: [0, 2, 3, 5, 7, 9, 10],
  phrygian: [0, 1, 3, 5, 7, 8, 10],
  pentatonic: [0, 3, 5, 7, 10],
};

export const SCALE_LABELS: Record<ScaleName, string> = {
  minor: 'Minor',
  major: 'Major',
  dorian: 'Dorian',
  phrygian: 'Phrygian',
  pentatonic: 'Min Pent',
};

export const CHORD_INTERVALS: Record<ChordQuality, number[]> = {
  maj: [0, 4, 7],
  min: [0, 3, 7],
  maj7: [0, 4, 7, 11],
  min7: [0, 3, 7, 10],
  dom7: [0, 4, 7, 10],
  min9: [0, 3, 7, 10, 14],
  maj9: [0, 4, 7, 11, 14],
  sus4: [0, 5, 7],
  sus2: [0, 2, 7],
  add9: [0, 4, 7, 14],
  dim7: [0, 3, 6, 9],
};

export const CHORD_QUALITY_LABELS: Record<ChordQuality, string> = {
  maj: 'Maj',
  min: 'Min',
  maj7: 'Maj7',
  min7: 'Min7',
  dom7: '7',
  min9: 'Min9',
  maj9: 'Maj9',
  sus4: 'Sus4',
  sus2: 'Sus2',
  add9: 'Add9',
  dim7: 'Dim7',
};

export function midiToFreq(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

export function midiToName(midi: number): string {
  const name = NOTE_NAMES[((midi % 12) + 12) % 12];
  const octave = Math.floor(midi / 12) - 1;
  return `${name}${octave}`;
}

export function isMidiInScale(midi: number, root: number, scale: ScaleName): boolean {
  const pc = ((midi - root) % 12 + 12) % 12;
  return SCALE_INTERVALS[scale].includes(pc);
}

export function snapMidiToScale(midi: number, root: number, scale: ScaleName): number {
  if (isMidiInScale(midi, root, scale)) return midi;
  for (let d = 1; d <= 6; d++) {
    if (isMidiInScale(midi - d, root, scale)) return midi - d;
    if (isMidiInScale(midi + d, root, scale)) return midi + d;
  }
  return midi;
}

export function getChordMidiNotes(slot: ChordSlot): number[] {
  const baseMidi = (slot.octave + 1) * 12 + slot.root;
  const notes = CHORD_INTERVALS[slot.quality].map((interval) => baseMidi + interval);
  const inv = Math.max(0, Math.min(slot.inversion, notes.length - 1));
  for (let i = 0; i < inv; i++) {
    notes[i] += 12;
  }
  return notes.sort((a, b) => a - b);
}

export function formatChordName(slot: ChordSlot): string {
  const root = NOTE_NAMES[slot.root % 12];
  const quality = CHORD_QUALITY_LABELS[slot.quality];
  return `${root} ${quality}`;
}

export function getScaleMidiList(root: number, scale: ScaleName, lowMidi: number, highMidi: number): number[] {
  const out: number[] = [];
  for (let m = lowMidi; m <= highMidi; m++) {
    if (isMidiInScale(m, root, scale)) {
      out.push(m);
    }
  }
  return out;
}

/**
 * Generates an evenly spaced Euclidean rhythm of `pulses` across `steps`
 * rotated by `rotation` positions.
 */
export function generateEuclidean(steps: number, pulses: number, rotation = 0): boolean[] {
  if (pulses <= 0) return Array(steps).fill(false);
  if (pulses >= steps) return Array(steps).fill(true);

  const pattern: boolean[] = [];
  for (let i = 0; i < steps; i++) {
    const val = Math.floor((i * pulses) / steps) !== Math.floor(((i - 1) * pulses) / steps);
    pattern.push(val);
  }
  // Ensure step 0 starts on a hit before rotating
  const firstIdx = pattern.indexOf(true);
  const normalized = firstIdx > 0
    ? [...pattern.slice(firstIdx), ...pattern.slice(0, firstIdx)]
    : pattern;

  const r = ((rotation % steps) + steps) % steps;
  return normalized.map((_, idx) => normalized[(idx - r + steps) % steps]);
}

export function mapLog(value01: number, min: number, max: number): number {
  const v = Math.max(0, Math.min(1, value01));
  return min * Math.pow(max / min, v);
}

export function delayDivisionToSeconds(division: '1/8' | '3/16' | '1/4' | '3/8', bpm: number): number {
  const quarter = 60 / Math.max(40, bpm);
  switch (division) {
    case '1/8':
      return quarter * 0.5;
    case '3/16':
      return quarter * 0.75;
    case '1/4':
      return quarter;
    case '3/8':
      return quarter * 1.5;
  }
}
