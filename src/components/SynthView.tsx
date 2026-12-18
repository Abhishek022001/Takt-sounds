import React, { useState } from 'react';
import { Shuffle, Trash2 } from 'lucide-react';
import { AudioEngine } from '../audio/AudioEngine';
import {
  getScaleMidiList,
  isMidiInScale,
  mapLog,
  midiToName,
  NOTE_NAMES,
  SCALE_LABELS,
} from '../audio/musicTheory';
import { BassStep, PatternData, ScaleName, SynthParams, SynthWaveform, TaktPatch } from '../types/music';
import { Knob } from './Knob';

interface SynthViewProps {
  patch: TaktPatch;
  pattern: PatternData;
  currentStep: number;
  engine: AudioEngine;
  onUpdateSynthParam: <K extends keyof SynthParams>(key: K, value: SynthParams[K]) => void;
  onUpdateBassStep: (step: number, update: Partial<BassStep>) => void;
  onRandomizeBass: () => void;
  onClearBass: () => void;
  onUpdateKeyScale: (keyRoot: number, scale: ScaleName) => void;
}

const WAVEFORMS: { id: SynthWaveform; label: string }[] = [
  { id: 'sawtooth', label: 'Saw' },
  { id: 'square', label: 'Square' },
  { id: 'triangle', label: 'Tri' },
  { id: 'sine', label: 'Sine' },
];

export const SynthView: React.FC<SynthViewProps> = ({
  patch,
  pattern,
  currentStep,
  engine,
  onUpdateSynthParam,
  onUpdateBassStep,
  onRandomizeBass,
  onClearBass,
  onUpdateKeyScale,
}) => {
  const [selectedStep, setSelectedStep] = useState<number>(0);
  const [kbOctave, setKbOctave] = useState<number>(2);
  const [lastPlayedMidi, setLastPlayedMidi] = useState<number | null>(null);

  const s = patch.synthParams;
  const activeStep = pattern.bass[selectedStep];
  const scaleNotes = getScaleMidiList(patch.keyRoot, patch.scale, 28, 60);

  // Build 2-octave keyboard starting at kbOctave (C2 = 36)
  const kbStart = (kbOctave + 1) * 12;
  const kbKeys = Array.from({ length: 24 }, (_, i) => kbStart + i);
  const whiteKeys = kbKeys.filter((m) => ![1, 3, 6, 8, 10].includes(m % 12));

  const playKey = (midi: number) => {
    setLastPlayedMidi(midi);
    engine.triggerBass(midi, undefined, 0.36, 0.88, false);
    window.setTimeout(() => setLastPlayedMidi((prev) => (prev === midi ? null : prev)), 180);
  };

  return (
    <div className="flex flex-col gap-5">
      {/* Upper Sound Design Deck */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Oscillator */}
        <div className="lg:col-span-4 flex flex-col gap-3">
          <div className="flex items-center justify-between">
            <span className="text-[12px] font-semibold text-[#1A1E24]">Oscillator</span>
            <div className="flex items-center gap-0.5 p-0.5 bg-[#E6EAEE] rounded-md">
              {WAVEFORMS.map((wf) => (
                <button
                  key={wf.id}
                  type="button"
                  onClick={() => onUpdateSynthParam('waveform', wf.id)}
                  className={`px-2.5 py-1 text-[11px] font-medium rounded transition-colors cursor-pointer whitespace-nowrap ${
                    s.waveform === wf.id
                      ? 'bg-white text-[#15181C] shadow-xs'
                      : 'text-[#5A636E] hover:text-[#15181C]'
                  }`}
                >
                  {wf.label}
                </button>
              ))}
            </div>
          </div>
          <div className="flex items-center justify-between gap-3 pt-1">
            <Knob
              label="Sub"
              value={s.subLevel}
              defaultValue={0.5}
              onChange={(v) => onUpdateSynthParam('subLevel', v)}
            />
            <Knob
              label="Detune"
              value={s.detune}
              defaultValue={0.2}
              format={(v) => `${Math.round(v * 22)}¢`}
              onChange={(v) => onUpdateSynthParam('detune', v)}
            />
            <Knob
              label="Glide"
              value={s.glide}
              defaultValue={0.25}
              format={(v) => `${Math.round(30 + v * 140)}ms`}
              onChange={(v) => onUpdateSynthParam('glide', v)}
            />
            <Knob
              label="Drive"
              value={s.drive}
              defaultValue={0.2}
              accent={s.drive > 0.45}
              onChange={(v) => onUpdateSynthParam('drive', v)}
            />
          </div>
        </div>

        {/* Filter */}
        <div className="lg:col-span-4 lg:border-l lg:border-[#DCE0E5] lg:pl-6 flex flex-col gap-3">
          <span className="text-[12px] font-semibold text-[#1A1E24]">Low-Pass Filter</span>
          <div className="flex items-center justify-between gap-3 pt-1">
            <Knob
              label="Cutoff"
              value={s.cutoff}
              defaultValue={0.32}
              accent
              format={(v) => {
                const hz = Math.round(mapLog(v, 70, 9500));
                return hz >= 1000 ? `${(hz / 1000).toFixed(1)}k` : `${hz}Hz`;
              }}
              onChange={(v) => onUpdateSynthParam('cutoff', v)}
            />
            <Knob
              label="Resonance"
              value={s.resonance}
              defaultValue={0.3}
              onChange={(v) => onUpdateSynthParam('resonance', v)}
            />
            <Knob
              label="Env Amt"
              value={s.envAmount}
              defaultValue={0.5}
              onChange={(v) => onUpdateSynthParam('envAmount', v)}
            />
            <Knob
              label="F. Decay"
              value={s.decay}
              defaultValue={0.34}
              format={(v) => `${Math.round(60 + v * 550)}ms`}
              onChange={(v) => onUpdateSynthParam('decay', v)}
            />
          </div>
        </div>

        {/* Envelope */}
        <div className="lg:col-span-4 lg:border-l lg:border-[#DCE0E5] lg:pl-6 flex flex-col gap-3">
          <span className="text-[12px] font-semibold text-[#1A1E24]">Amplitude Envelope</span>
          <div className="flex items-center justify-between gap-3 pt-1">
            <Knob
              label="Attack"
              value={s.attack}
              defaultValue={0.04}
              format={(v) => `${Math.round(3 + v * 140)}ms`}
              onChange={(v) => onUpdateSynthParam('attack', v)}
            />
            <Knob
              label="Decay"
              value={s.decay}
              defaultValue={0.34}
              format={(v) => `${Math.round(40 + v * 250)}ms`}
              onChange={(v) => onUpdateSynthParam('decay', v)}
            />
            <Knob
              label="Sustain"
              value={s.sustain}
              defaultValue={0.3}
              onChange={(v) => onUpdateSynthParam('sustain', v)}
            />
            <Knob
              label="Release"
              value={s.release}
              defaultValue={0.25}
              format={(v) => `${Math.round(40 + v * 360)}ms`}
              onChange={(v) => onUpdateSynthParam('release', v)}
            />
          </div>
        </div>
      </div>

      {/* 16-Step Melodic Sequencer */}
      <div className="border-t border-[#DCE0E5] pt-4 flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3">
            <span className="text-[12px] font-semibold text-[#1A1E24]">Bass Sequence</span>
            <div className="flex items-center gap-1.5 text-[12px]">
              <select
                aria-label="Musical key"
                value={patch.keyRoot}
                onChange={(e) => onUpdateKeyScale(Number(e.target.value), patch.scale)}
                className="bg-[#ECEFF2] border border-[#CFD5DC] rounded px-2 py-1 font-mono text-[11px] text-[#15181C] cursor-pointer"
              >
                {NOTE_NAMES.map((n, i) => (
                  <option key={n} value={i}>
                    {n}
                  </option>
                ))}
              </select>
              <select
                aria-label="Musical scale"
                value={patch.scale}
                onChange={(e) => onUpdateKeyScale(patch.keyRoot, e.target.value as ScaleName)}
                className="bg-[#ECEFF2] border border-[#CFD5DC] rounded px-2 py-1 text-[11px] text-[#15181C] cursor-pointer"
              >
                {(Object.keys(SCALE_LABELS) as ScaleName[]).map((sc) => (
                  <option key={sc} value={sc}>
                    {SCALE_LABELS[sc]}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onRandomizeBass}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-[#CFD5DC] bg-white text-[12px] font-medium text-[#2A3038] hover:bg-[#F0F2F5] transition-colors cursor-pointer whitespace-nowrap"
            >
              <Shuffle className="w-3.5 h-3.5" />
              Generate Line
            </button>
            <button
              type="button"
              onClick={onClearBass}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-[#CFD5DC] bg-white text-[12px] font-medium text-[#2A3038] hover:bg-[#F0F2F5] transition-colors cursor-pointer whitespace-nowrap"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Clear
            </button>
          </div>
        </div>

        <div className="overflow-x-auto pb-1">
          <div className="grid grid-cols-[repeat(16,minmax(0,1fr))] gap-1.5 min-w-[740px]">
            {pattern.bass.map((step, idx) => {
              const isSelected = selectedStep === idx;
              const isPlayhead = currentStep === idx;
              return (
                <div key={idx} className="flex flex-col gap-1">
                  <span
                    className={`text-center font-mono text-[10px] tabular-nums ${
                      isPlayhead ? 'text-[#E04F26] font-semibold' : 'text-[#7C8590]'
                    }`}
                  >
                    {String(idx + 1).padStart(2, '0')}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedStep(idx);
                      if (!step.active) {
                        onUpdateBassStep(idx, { active: true });
                        engine.triggerBass(step.midi, undefined, 0.25, step.accent ? 1 : 0.78, step.slide);
                      } else if (isSelected) {
                        onUpdateBassStep(idx, { active: false });
                      }
                    }}
                    className={`h-14 rounded-md border flex flex-col items-center justify-center gap-0.5 transition-all cursor-pointer ${
                      step.active
                        ? step.accent
                          ? 'bg-[#E04F26] border-[#C53F1B] text-white'
                          : 'bg-[#1E2329] border-[#15181C] text-white'
                        : 'bg-[#ECEFF2] border-[#D5DAE0] text-[#7A838E] hover:bg-[#E1E5EA]'
                    } ${
                      isSelected ? 'ring-2 ring-[#15181C] ring-offset-1 ring-offset-[#F7F8F9]' : ''
                    } ${isPlayhead && !isSelected ? 'ring-2 ring-[#E04F26] ring-offset-1 ring-offset-[#F7F8F9]' : ''}`}
                  >
                    <span className="font-mono text-[11px] font-semibold tabular-nums">
                      {step.active ? midiToName(step.midi).replace('#', '♯') : '—'}
                    </span>
                    <span className="font-mono text-[9px] opacity-80">
                      {step.active ? (step.slide ? 'SLD' : step.accent ? 'ACC' : 'ON') : ''}
                    </span>
                  </button>
                </div>
              );
            })}
          </div>
        </div>

        {/* Step Editor Strip */}
        <div className="flex flex-wrap items-center gap-4 bg-[#ECEFF2] rounded-lg px-3.5 py-2.5 border border-[#DCE0E5]">
          <span className="font-mono text-[11px] font-semibold text-[#15181C] whitespace-nowrap">
            Step {String(selectedStep + 1).padStart(2, '0')}
          </span>
          <label className="flex items-center gap-2 text-[12px] text-[#414953]">
            <span>Note</span>
            <select
              value={activeStep.midi}
              onChange={(e) => {
                const midi = Number(e.target.value);
                onUpdateBassStep(selectedStep, { midi, active: true });
                engine.triggerBass(midi, undefined, 0.28, 0.85, activeStep.slide);
              }}
              className="bg-white border border-[#CFD5DC] rounded px-2 py-1 font-mono text-[11px] text-[#15181C] cursor-pointer"
            >
              {scaleNotes.map((m) => (
                <option key={m} value={m}>
                  {midiToName(m)}
                </option>
              ))}
            </select>
          </label>
          <button
            type="button"
            onClick={() => onUpdateBassStep(selectedStep, { active: !activeStep.active })}
            className={`px-3 py-1 rounded text-[11px] font-medium transition-colors cursor-pointer ${
              activeStep.active ? 'bg-[#1A1E24] text-white' : 'bg-white border border-[#CFD5DC] text-[#3A424C]'
            }`}
          >
            {activeStep.active ? 'Active' : 'Muted'}
          </button>
          <button
            type="button"
            onClick={() => onUpdateBassStep(selectedStep, { accent: !activeStep.accent })}
            className={`px-3 py-1 rounded text-[11px] font-medium transition-colors cursor-pointer ${
              activeStep.accent ? 'bg-[#E04F26] text-white' : 'bg-white border border-[#CFD5DC] text-[#3A424C]'
            }`}
          >
            Accent
          </button>
          <button
            type="button"
            onClick={() => onUpdateBassStep(selectedStep, { slide: !activeStep.slide })}
            className={`px-3 py-1 rounded text-[11px] font-medium transition-colors cursor-pointer ${
              activeStep.slide ? 'bg-[#3C4B5C] text-white' : 'bg-white border border-[#CFD5DC] text-[#3A424C]'
            }`}
          >
            Slide
          </button>
        </div>
      </div>

      {/* Playable 2-Octave Keyboard */}
      <div className="border-t border-[#DCE0E5] pt-4 flex flex-col gap-2.5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 text-[12px]">
            <span className="font-semibold text-[#1A1E24]">Keyboard</span>
            <span aria-hidden="true" className="text-[#9AA3AE]">·</span>
            <span className="text-[#6B737E]">Keys A–K play live · in-scale notes marked</span>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setKbOctave((o) => Math.max(1, o - 1))}
              className="px-2.5 py-1 rounded border border-[#CFD5DC] bg-white font-mono text-[11px] hover:bg-[#F0F2F5] cursor-pointer"
            >
              Oct −
            </button>
            <span className="font-mono text-[11px] text-[#3A424C] w-10 text-center tabular-nums">
              C{kbOctave}
            </span>
            <button
              type="button"
              onClick={() => setKbOctave((o) => Math.min(4, o + 1))}
              className="px-2.5 py-1 rounded border border-[#CFD5DC] bg-white font-mono text-[11px] hover:bg-[#F0F2F5] cursor-pointer"
            >
              Oct +
            </button>
          </div>
        </div>

        <div className="relative h-28 select-none flex gap-1 overflow-x-auto">
          {whiteKeys.map((midi, i) => {
            const nextMidi = midi + 1;
            const hasBlack = [0, 2, 5, 7, 9].includes(midi % 12) && i < whiteKeys.length - 1;
            const inScale = isMidiInScale(midi, patch.keyRoot, patch.scale);
            const active = lastPlayedMidi === midi;
            const blackInScale = hasBlack && isMidiInScale(nextMidi, patch.keyRoot, patch.scale);
            const blackActive = lastPlayedMidi === nextMidi;
            return (
              <div key={midi} className="relative flex-1 min-w-[38px] h-full">
                <button
                  type="button"
                  onPointerDown={() => playKey(midi)}
                  aria-label={`Play ${midiToName(midi)}`}
                  className={`w-full h-full rounded-b-md border flex flex-col justify-end items-center pb-2 transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#E04F26] border-[#C4401B] text-white'
                      : 'bg-white border-[#CBD1D8] hover:bg-[#F2F4F7] text-[#5B6470]'
                  }`}
                >
                  {inScale && !active && (
                    <span className="w-1.5 h-1.5 rounded-full bg-[#1E2329]/55 mb-1" />
                  )}
                  <span className="font-mono text-[10px]">
                    {midi % 12 === 0 ? `C${Math.floor(midi / 12) - 1}` : NOTE_NAMES[midi % 12]}
                  </span>
                </button>
                {hasBlack && (
                  <button
                    type="button"
                    onPointerDown={(e) => {
                      e.stopPropagation();
                      playKey(nextMidi);
                    }}
                    aria-label={`Play ${midiToName(nextMidi)}`}
                    className={`absolute top-0 -right-[30%] z-10 w-[56%] h-[60%] rounded-b-md border flex flex-col justify-end items-center pb-1.5 transition-colors cursor-pointer ${
                      blackActive
                        ? 'bg-[#E04F26] border-[#B93A16]'
                        : 'bg-[#1B1F25] border-[#0E1013] hover:bg-[#2A303A]'
                    }`}
                  >
                    {blackInScale && !blackActive && (
                      <span className="w-1 h-1 rounded-full bg-white/60" />
                    )}
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
