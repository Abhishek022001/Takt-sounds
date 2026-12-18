import React, { useState } from 'react';
import { Volume2 } from 'lucide-react';
import { AudioEngine } from '../audio/AudioEngine';
import {
  CHORD_QUALITY_LABELS,
  formatChordName,
  getChordMidiNotes,
  mapLog,
  midiToName,
  NOTE_NAMES,
} from '../audio/musicTheory';
import {
  ChordQuality,
  ChordSlot,
  ChordSynthParams,
  ChordVoiceMode,
  PatternData,
  TaktPatch,
} from '../types/music';
import { Knob } from './Knob';

interface ChordsViewProps {
  patch: TaktPatch;
  pattern: PatternData;
  currentStep: number;
  engine: AudioEngine;
  onUpdateChordSlot: (index: number, update: Partial<ChordSlot>) => void;
  onUpdateChordParam: <K extends keyof ChordSynthParams>(key: K, value: ChordSynthParams[K]) => void;
  onSetChordStep: (step: number, slot: number | null) => void;
}

const VOICE_MODES: { id: ChordVoiceMode; label: string }[] = [
  { id: 'epiano', label: 'Electric Piano' },
  { id: 'pad', label: 'Warm Pad' },
  { id: 'pluck', label: 'Pluck' },
];

const QUALITIES: ChordQuality[] = [
  'min9',
  'maj9',
  'min7',
  'maj7',
  'dom7',
  'sus4',
  'sus2',
  'add9',
  'min',
  'maj',
  'dim7',
];

export const ChordsView: React.FC<ChordsViewProps> = ({
  patch,
  pattern,
  currentStep,
  engine,
  onUpdateChordSlot,
  onUpdateChordParam,
  onSetChordStep,
}) => {
  const [selectedSlot, setSelectedSlot] = useState(0);
  const [activePad, setActivePad] = useState<number | null>(null);

  const p = patch.chordParams;

  const auditionSlot = (idx: number) => {
    setSelectedSlot(idx);
    setActivePad(idx);
    engine.triggerChord(patch.chordSlots[idx], undefined, 1.15, 0.86);
    window.setTimeout(() => setActivePad((prev) => (prev === idx ? null : prev)), 260);
  };

  return (
    <div className="flex flex-col gap-5">
      {/* 4 Chord Audition & Progression Pads */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        {patch.chordSlots.map((slot, idx) => {
          const isSelected = selectedSlot === idx;
          const isPlayingNow =
            currentStep >= 0 &&
            pattern.chords[currentStep]?.active &&
            pattern.chords[currentStep]?.slot === idx;
          const noteList = getChordMidiNotes(slot).map((m) => midiToName(m).replace('#', '♯'));

          return (
            <div
              key={idx}
              className={`rounded-lg border p-3.5 flex flex-col gap-3 transition-colors ${
                isSelected
                  ? 'bg-[#ECEFF2] border-[#1A1E24]'
                  : 'bg-[#F2F4F6] border-[#D8DDE3]'
              }`}
            >
              <button
                type="button"
                onClick={() => auditionSlot(idx)}
                className={`w-full rounded-md px-3 py-3 text-left flex items-center justify-between transition-all cursor-pointer ${
                  activePad === idx || isPlayingNow
                    ? 'bg-[#E04F26] text-white'
                    : 'bg-[#181C21] text-white hover:bg-[#272D35]'
                }`}
              >
                <div className="flex flex-col">
                  <span className="font-mono text-[10px] opacity-70">Chord {idx + 1}</span>
                  <span className="font-display text-[20px] font-semibold leading-tight">
                    {formatChordName(slot)}
                  </span>
                </div>
                <Volume2 className="w-4 h-4 opacity-75 shrink-0" />
              </button>

              <div className="text-[11px] font-mono text-[#5B6470] tabular-nums truncate">
                {noteList.join(' · ')}
              </div>

              <div className="grid grid-cols-2 gap-2">
                <label className="flex flex-col gap-1 text-[10px] text-[#646D78]">
                  Root
                  <select
                    value={slot.root}
                    onChange={(e) => {
                      onUpdateChordSlot(idx, { root: Number(e.target.value) });
                      engine.triggerChord({ ...slot, root: Number(e.target.value) }, undefined, 0.85, 0.8);
                    }}
                    className="bg-white border border-[#CFD5DC] rounded px-2 py-1 text-[11px] font-mono text-[#15181C] cursor-pointer"
                  >
                    {NOTE_NAMES.map((n, i) => (
                      <option key={n} value={i}>
                        {n}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="flex flex-col gap-1 text-[10px] text-[#646D78]">
                  Quality
                  <select
                    value={slot.quality}
                    onChange={(e) => {
                      const q = e.target.value as ChordQuality;
                      onUpdateChordSlot(idx, { quality: q });
                      engine.triggerChord({ ...slot, quality: q }, undefined, 0.85, 0.8);
                    }}
                    className="bg-white border border-[#CFD5DC] rounded px-2 py-1 text-[11px] font-mono text-[#15181C] cursor-pointer"
                  >
                    {QUALITIES.map((q) => (
                      <option key={q} value={q}>
                        {CHORD_QUALITY_LABELS[q]}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="flex flex-col gap-1 text-[10px] text-[#646D78]">
                  Octave
                  <select
                    value={slot.octave}
                    onChange={(e) => onUpdateChordSlot(idx, { octave: Number(e.target.value) })}
                    className="bg-white border border-[#CFD5DC] rounded px-2 py-1 text-[11px] font-mono text-[#15181C] cursor-pointer"
                  >
                    {[2, 3, 4, 5].map((o) => (
                      <option key={o} value={o}>
                        Oct {o}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="flex flex-col gap-1 text-[10px] text-[#646D78]">
                  Inversion
                  <select
                    value={slot.inversion}
                    onChange={(e) => onUpdateChordSlot(idx, { inversion: Number(e.target.value) })}
                    className="bg-white border border-[#CFD5DC] rounded px-2 py-1 text-[11px] font-mono text-[#15181C] cursor-pointer"
                  >
                    <option value={0}>Root</option>
                    <option value={1}>1st Inv</option>
                    <option value={2}>2nd Inv</option>
                  </select>
                </label>
              </div>
            </div>
          );
        })}
      </div>

      {/* 16-Step Chord Trigger Matrix (4 lanes) */}
      <div className="border-t border-[#DCE0E5] pt-4 flex flex-col gap-2">
        <div className="flex items-center justify-between text-[12px]">
          <span className="font-semibold text-[#1A1E24]">Progression Timeline</span>
          <span className="text-[#6B737E]">Click any slot to trigger chord on that step</span>
        </div>

        <div className="overflow-x-auto pb-1">
          <div className="min-w-[780px] flex flex-col gap-1.5">
            {patch.chordSlots.map((slot, slotIdx) => (
              <div
                key={slotIdx}
                className="grid grid-cols-[120px_repeat(16,minmax(0,1fr))] gap-1.5 items-center"
              >
                <button
                  type="button"
                  onClick={() => auditionSlot(slotIdx)}
                  className="text-left px-2 py-1.5 rounded text-[12px] font-medium text-[#2A3038] hover:bg-[#E5E9ED] truncate cursor-pointer"
                >
                  {formatChordName(slot)}
                </button>
                {pattern.chords.map((step, stepIdx) => {
                  const isActive = step.active && step.slot === slotIdx;
                  const groupAlt = Math.floor(stepIdx / 4) % 2 === 1;
                  const isPlayhead = currentStep === stepIdx;
                  return (
                    <button
                      key={stepIdx}
                      type="button"
                      onClick={() => onSetChordStep(stepIdx, isActive ? null : slotIdx)}
                      aria-label={`${formatChordName(slot)} on step ${stepIdx + 1}`}
                      aria-pressed={isActive}
                      className={`h-8 rounded border transition-all cursor-pointer ${
                        isActive
                          ? 'bg-[#3C4B5C] border-[#2C3745]'
                          : groupAlt
                          ? 'bg-[#E5E9ED] border-[#D7DCE2] hover:bg-[#DBE0E6]'
                          : 'bg-[#F0F2F5] border-[#DCE1E7] hover:bg-[#E4E8ED]'
                      } ${isPlayhead ? 'ring-2 ring-[#E04F26] ring-offset-1 ring-offset-[#F7F8F9]' : ''}`}
                    />
                  );
                })}
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Poly Voice Controls */}
      <div className="border-t border-[#DCE0E5] pt-4 flex flex-wrap items-center justify-between gap-6">
        <div className="flex flex-col gap-2">
          <span className="text-[12px] font-semibold text-[#1A1E24]">Voicing Engine</span>
          <div className="flex items-center gap-1 p-0.5 bg-[#E6EAEE] rounded-md w-fit">
            {VOICE_MODES.map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => onUpdateChordParam('mode', m.id)}
                className={`px-3 py-1.5 text-[12px] font-medium rounded transition-colors cursor-pointer whitespace-nowrap ${
                  p.mode === m.id
                    ? 'bg-white text-[#15181C] shadow-xs'
                    : 'text-[#5A636E] hover:text-[#15181C]'
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-6">
          <Knob
            label="Filter"
            value={p.cutoff}
            defaultValue={0.5}
            accent
            format={(v) => {
              const hz = Math.round(mapLog(v, 180, 9000));
              return hz >= 1000 ? `${(hz / 1000).toFixed(1)}k` : `${hz}Hz`;
            }}
            onChange={(v) => onUpdateChordParam('cutoff', v)}
          />
          <Knob
            label="Reso"
            value={p.resonance}
            defaultValue={0.18}
            onChange={(v) => onUpdateChordParam('resonance', v)}
          />
          <Knob
            label="Warmth"
            value={p.detune}
            defaultValue={0.4}
            onChange={(v) => onUpdateChordParam('detune', v)}
          />
          <Knob
            label="Attack"
            value={p.attack}
            defaultValue={0.16}
            onChange={(v) => onUpdateChordParam('attack', v)}
          />
          <Knob
            label="Release"
            value={p.release}
            defaultValue={0.55}
            onChange={(v) => onUpdateChordParam('release', v)}
          />
          <Knob
            label="Strum"
            value={p.strum}
            defaultValue={0.32}
            format={(v) => `${Math.round(v * 60)}ms`}
            onChange={(v) => onUpdateChordParam('strum', v)}
          />
        </div>
      </div>
    </div>
  );
};
