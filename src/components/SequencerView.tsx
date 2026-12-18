import React, { useState } from 'react';
import { RotateCcw, Shuffle, Trash2, Volume2 } from 'lucide-react';
import { AudioEngine } from '../audio/AudioEngine';
import { formatChordName, generateEuclidean, midiToName } from '../audio/musicTheory';
import {
  DRUM_TRACKS,
  DrumTrackId,
  DrumVoiceParams,
  PatternData,
  TaktPatch,
  TrackId,
} from '../types/music';
import { Knob } from './Knob';

interface SequencerViewProps {
  patch: TaktPatch;
  pattern: PatternData;
  currentStep: number;
  engine: AudioEngine;
  onToggleDrumStep: (track: DrumTrackId, step: number, accentOnly?: boolean) => void;
  onToggleBassStep: (step: number, accentOnly?: boolean) => void;
  onToggleChordStep: (step: number, cycleSlot?: boolean) => void;
  onToggleMute: (track: TrackId) => void;
  onToggleSolo: (track: TrackId) => void;
  onUpdateDrumParam: (track: DrumTrackId, key: keyof DrumVoiceParams, value: number) => void;
  onApplyEuclidean: (track: DrumTrackId, pulses: number, rotation: number) => void;
  onClearTrack: (track: TrackId) => void;
  onRandomizeTrack: (track: TrackId) => void;
}

export const SequencerView: React.FC<SequencerViewProps> = ({
  patch,
  pattern,
  currentStep,
  engine,
  onToggleDrumStep,
  onToggleBassStep,
  onToggleChordStep,
  onToggleMute,
  onToggleSolo,
  onUpdateDrumParam,
  onApplyEuclidean,
  onClearTrack,
  onRandomizeTrack,
}) => {
  const [selectedDrum, setSelectedDrum] = useState<DrumTrackId>('kick');
  const [eucPulses, setEucPulses] = useState(4);
  const [eucRot, setEucRot] = useState(0);

  const selectedParams = patch.drumParams[selectedDrum];
  const selectedMeta = DRUM_TRACKS.find((t) => t.id === selectedDrum)!;

  return (
    <div className="flex flex-col gap-5">
      {/* Step Header Row */}
      <div className="overflow-x-auto pb-1">
        <div className="min-w-[820px] flex flex-col gap-1.5">
          <div className="grid grid-cols-[190px_repeat(16,minmax(0,1fr))] gap-1.5 items-center mb-1">
            <div className="text-[11px] font-medium text-[#6B737E] px-1 flex items-center justify-between">
              <span>Track</span>
              <span className="font-mono text-[10px]">M / S</span>
            </div>
            {Array.from({ length: 16 }, (_, i) => {
              const isBeatStart = i % 4 === 0;
              const isCurrent = currentStep === i;
              return (
                <div
                  key={i}
                  className={`text-center font-mono text-[10px] tabular-nums select-none transition-colors ${
                    isCurrent
                      ? 'text-[#E04F26] font-semibold'
                      : isBeatStart
                      ? 'text-[#20242A] font-semibold'
                      : 'text-[#89929D]'
                  }`}
                >
                  {String(i + 1).padStart(2, '0')}
                </div>
              );
            })}
          </div>

          {/* 6 Drum Rows */}
          {DRUM_TRACKS.map((track) => {
            const ch = patch.mixer[track.id];
            const isSelected = selectedDrum === track.id;
            const steps = pattern.drums[track.id];
            return (
              <div
                key={track.id}
                className={`grid grid-cols-[190px_repeat(16,minmax(0,1fr))] gap-1.5 items-center py-0.5 rounded-md transition-colors ${
                  isSelected ? 'bg-[#ECEFF2]' : ''
                }`}
              >
                <div className="flex items-center justify-between gap-2 pl-1.5 pr-1">
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedDrum(track.id);
                      engine.triggerDrum(track.id);
                    }}
                    className="flex items-center gap-2 text-left min-w-0 flex-1 py-1.5 rounded hover:bg-[#E1E5EA] px-1.5 transition-colors cursor-pointer"
                    title={`Select and audition ${track.label}`}
                  >
                    <span
                      className={`font-mono text-[10px] w-5 shrink-0 ${
                        isSelected ? 'text-[#E04F26] font-semibold' : 'text-[#7C8590]'
                      }`}
                    >
                      {track.short}
                    </span>
                    <span
                      className={`text-[13px] truncate ${
                        isSelected ? 'font-semibold text-[#15181C]' : 'font-medium text-[#323942]'
                      }`}
                    >
                      {track.label}
                    </span>
                  </button>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => onToggleMute(track.id)}
                      aria-label={`Mute ${track.label}`}
                      aria-pressed={ch.mute}
                      className={`w-6 h-6 rounded text-[10px] font-mono font-semibold transition-colors cursor-pointer ${
                        ch.mute
                          ? 'bg-[#E04F26] text-white'
                          : 'bg-[#E1E5EA] text-[#565E68] hover:bg-[#D4D9DF]'
                      }`}
                    >
                      M
                    </button>
                    <button
                      type="button"
                      onClick={() => onToggleSolo(track.id)}
                      aria-label={`Solo ${track.label}`}
                      aria-pressed={ch.solo}
                      className={`w-6 h-6 rounded text-[10px] font-mono font-semibold transition-colors cursor-pointer ${
                        ch.solo
                          ? 'bg-[#1A1E24] text-white'
                          : 'bg-[#E1E5EA] text-[#565E68] hover:bg-[#D4D9DF]'
                      }`}
                    >
                      S
                    </button>
                  </div>
                </div>

                {steps.map((step, idx) => {
                  const groupAlt = Math.floor(idx / 4) % 2 === 1;
                  const isPlayhead = currentStep === idx;
                  return (
                    <button
                      key={idx}
                      type="button"
                      onClick={(e) => onToggleDrumStep(track.id, idx, e.shiftKey)}
                      onContextMenu={(e) => {
                        e.preventDefault();
                        onToggleDrumStep(track.id, idx, true);
                      }}
                      aria-label={`${track.label} step ${idx + 1} ${step.active ? (step.accent ? 'accented' : 'active') : 'inactive'}`}
                      aria-pressed={step.active}
                      className={`relative h-10 rounded-md border transition-all duration-100 cursor-pointer flex items-end justify-center pb-1.5 ${
                        step.active
                          ? step.accent
                            ? 'bg-[#E04F26] border-[#C9411C] text-white'
                            : 'bg-[#1E2329] border-[#15181C] text-white'
                          : groupAlt
                          ? 'bg-[#E5E9ED] border-[#D7DCE2] hover:bg-[#DBE0E6]'
                          : 'bg-[#F0F2F5] border-[#DCE1E7] hover:bg-[#E4E8ED]'
                      } ${isPlayhead ? 'ring-2 ring-[#E04F26] ring-offset-1 ring-offset-[#F7F8F9]' : ''}`}
                    >
                      {step.active && (
                        <span
                          className={`block rounded-full ${
                            step.accent ? 'w-3 h-1 bg-white' : 'w-2 h-1 bg-white/75'
                          }`}
                        />
                      )}
                    </button>
                  );
                })}
              </div>
            );
          })}

          {/* Subtle Hairline Divider separating drums & melodic rows */}
          <div className="border-t border-[#DCE0E5] my-1.5" />

          {/* Bass Synth Summary Row */}
          <div className="grid grid-cols-[190px_repeat(16,minmax(0,1fr))] gap-1.5 items-center py-0.5">
            <div className="flex items-center justify-between gap-2 pl-1.5 pr-1">
              <button
                type="button"
                onClick={() => engine.triggerBass(patch.keyRoot + 36, undefined, 0.28, 0.85, false)}
                className="flex items-center gap-2 text-left min-w-0 flex-1 py-1.5 rounded hover:bg-[#E1E5EA] px-1.5 transition-colors cursor-pointer"
                title="Audition bass synth"
              >
                <span className="font-mono text-[10px] w-5 shrink-0 text-[#7C8590]">BS</span>
                <span className="text-[13px] font-medium text-[#323942] truncate">Bass Synth</span>
              </button>
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => onToggleMute('bass')}
                  aria-label="Mute Bass Synth"
                  aria-pressed={patch.mixer.bass.mute}
                  className={`w-6 h-6 rounded text-[10px] font-mono font-semibold transition-colors cursor-pointer ${
                    patch.mixer.bass.mute
                      ? 'bg-[#E04F26] text-white'
                      : 'bg-[#E1E5EA] text-[#565E68] hover:bg-[#D4D9DF]'
                  }`}
                >
                  M
                </button>
                <button
                  type="button"
                  onClick={() => onToggleSolo('bass')}
                  aria-label="Solo Bass Synth"
                  aria-pressed={patch.mixer.bass.solo}
                  className={`w-6 h-6 rounded text-[10px] font-mono font-semibold transition-colors cursor-pointer ${
                    patch.mixer.bass.solo
                      ? 'bg-[#1A1E24] text-white'
                      : 'bg-[#E1E5EA] text-[#565E68] hover:bg-[#D4D9DF]'
                  }`}
                >
                  S
                </button>
              </div>
            </div>

            {pattern.bass.map((step, idx) => {
              const groupAlt = Math.floor(idx / 4) % 2 === 1;
              const isPlayhead = currentStep === idx;
              return (
                <button
                  key={idx}
                  type="button"
                  onClick={(e) => onToggleBassStep(idx, e.shiftKey)}
                  onContextMenu={(e) => {
                    e.preventDefault();
                    onToggleBassStep(idx, true);
                  }}
                  aria-label={`Bass step ${idx + 1} ${step.active ? midiToName(step.midi) : 'inactive'}`}
                  aria-pressed={step.active}
                  className={`h-10 rounded-md border font-mono text-[10px] tabular-nums transition-all duration-100 cursor-pointer flex items-center justify-center ${
                    step.active
                      ? step.accent
                        ? 'bg-[#C9821E] border-[#B27014] text-white font-semibold'
                        : 'bg-[#2C3540] border-[#1F262E] text-[#F1F3F5] font-medium'
                      : groupAlt
                      ? 'bg-[#E5E9ED] border-[#D7DCE2] text-transparent hover:bg-[#DBE0E6]'
                      : 'bg-[#F0F2F5] border-[#DCE1E7] text-transparent hover:bg-[#E4E8ED]'
                  } ${isPlayhead ? 'ring-2 ring-[#E04F26] ring-offset-1 ring-offset-[#F7F8F9]' : ''}`}
                >
                  {step.active ? midiToName(step.midi).replace('#', '♯') : '·'}
                </button>
              );
            })}
          </div>

          {/* Chords Summary Row */}
          <div className="grid grid-cols-[190px_repeat(16,minmax(0,1fr))] gap-1.5 items-center py-0.5">
            <div className="flex items-center justify-between gap-2 pl-1.5 pr-1">
              <button
                type="button"
                onClick={() => engine.triggerChord(patch.chordSlots[0], undefined, 0.85, 0.78)}
                className="flex items-center gap-2 text-left min-w-0 flex-1 py-1.5 rounded hover:bg-[#E1E5EA] px-1.5 transition-colors cursor-pointer"
                title="Audition chord voice"
              >
                <span className="font-mono text-[10px] w-5 shrink-0 text-[#7C8590]">CD</span>
                <span className="text-[13px] font-medium text-[#323942] truncate">Chords</span>
              </button>
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => onToggleMute('chord')}
                  aria-label="Mute Chords"
                  aria-pressed={patch.mixer.chord.mute}
                  className={`w-6 h-6 rounded text-[10px] font-mono font-semibold transition-colors cursor-pointer ${
                    patch.mixer.chord.mute
                      ? 'bg-[#E04F26] text-white'
                      : 'bg-[#E1E5EA] text-[#565E68] hover:bg-[#D4D9DF]'
                  }`}
                >
                  M
                </button>
                <button
                  type="button"
                  onClick={() => onToggleSolo('chord')}
                  aria-label="Solo Chords"
                  aria-pressed={patch.mixer.chord.solo}
                  className={`w-6 h-6 rounded text-[10px] font-mono font-semibold transition-colors cursor-pointer ${
                    patch.mixer.chord.solo
                      ? 'bg-[#1A1E24] text-white'
                      : 'bg-[#E1E5EA] text-[#565E68] hover:bg-[#D4D9DF]'
                  }`}
                >
                  S
                </button>
              </div>
            </div>

            {pattern.chords.map((step, idx) => {
              const groupAlt = Math.floor(idx / 4) % 2 === 1;
              const isPlayhead = currentStep === idx;
              const slotLabel = formatChordName(patch.chordSlots[step.slot]).split(' ')[0];
              return (
                <button
                  key={idx}
                  type="button"
                  onClick={(e) => onToggleChordStep(idx, e.shiftKey)}
                  onContextMenu={(e) => {
                    e.preventDefault();
                    onToggleChordStep(idx, true);
                  }}
                  aria-label={`Chord step ${idx + 1} ${step.active ? formatChordName(patch.chordSlots[step.slot]) : 'inactive'}`}
                  aria-pressed={step.active}
                  className={`h-10 rounded-md border font-mono text-[10px] transition-all duration-100 cursor-pointer flex items-center justify-center ${
                    step.active
                      ? 'bg-[#3C4B5C] border-[#2C3745] text-white font-semibold'
                      : groupAlt
                      ? 'bg-[#E5E9ED] border-[#D7DCE2] text-transparent hover:bg-[#DBE0E6]'
                      : 'bg-[#F0F2F5] border-[#DCE1E7] text-transparent hover:bg-[#E4E8ED]'
                  } ${isPlayhead ? 'ring-2 ring-[#E04F26] ring-offset-1 ring-offset-[#F7F8F9]' : ''}`}
                  title={step.active ? `${formatChordName(patch.chordSlots[step.slot])} — Shift-click to cycle chord` : 'Click to trigger chord'}
                >
                  {step.active ? slotLabel : '·'}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Selected Drum Voice Strip (flat recessed band with hairline divider) */}
      <div className="border-t border-[#DCE0E5] pt-4 flex flex-wrap items-center justify-between gap-6">
        <div className="flex flex-wrap items-center gap-6">
          <div className="flex flex-col gap-0.5 min-w-[130px]">
            <span className="text-[11px] font-medium text-[#6B737E]">Selected Voice</span>
            <div className="flex items-center gap-2">
              <span className="font-display text-[17px] font-semibold text-[#15181C]">
                {selectedMeta.label}
              </span>
              <button
                type="button"
                onClick={() => engine.triggerDrum(selectedDrum)}
                className="p-1.5 rounded bg-[#E6EAEE] hover:bg-[#D7DCE2] text-[#2B3139] transition-colors cursor-pointer"
                aria-label={`Play ${selectedMeta.label}`}
                title="Audition sound"
              >
                <Volume2 className="w-3.5 h-3.5" />
              </button>
            </div>
            <span className="text-[11px] text-[#7A838E]">
              Shift-click any step for accent
            </span>
          </div>

          <div className="flex items-center gap-5">
            <Knob
              label="Pitch"
              value={selectedParams.pitch}
              defaultValue={0.45}
              onChange={(v) => onUpdateDrumParam(selectedDrum, 'pitch', v)}
            />
            <Knob
              label="Decay"
              value={selectedParams.decay}
              defaultValue={0.45}
              onChange={(v) => onUpdateDrumParam(selectedDrum, 'decay', v)}
            />
            <Knob
              label="Tone"
              value={selectedParams.tone}
              defaultValue={0.5}
              onChange={(v) => onUpdateDrumParam(selectedDrum, 'tone', v)}
            />
            <Knob
              label="Drive"
              value={selectedParams.drive}
              defaultValue={0.1}
              accent={selectedParams.drive > 0.45}
              onChange={(v) => onUpdateDrumParam(selectedDrum, 'drive', v)}
            />
          </div>
        </div>

        {/* Euclidean Rhythm Generator + Track Actions */}
        <div className="flex flex-wrap items-end gap-4">
          <div className="flex items-end gap-3 bg-[#ECEFF2] rounded-lg px-3.5 py-2.5 border border-[#DCE0E5]">
            <div className="flex flex-col gap-1">
              <div className="flex items-center justify-between gap-2 text-[11px] text-[#525A64]">
                <span className="font-medium">Euclidean Hits</span>
                <span className="font-mono tabular-nums text-[#15181C] font-semibold">{eucPulses}</span>
              </div>
              <input
                type="range"
                min={1}
                max={16}
                value={eucPulses}
                onChange={(e) => {
                  const p = Number(e.target.value);
                  setEucPulses(p);
                  onApplyEuclidean(selectedDrum, p, eucRot);
                }}
                className="takt-slider w-24"
                aria-label="Euclidean pulses"
              />
            </div>
            <div className="flex flex-col gap-1">
              <div className="flex items-center justify-between gap-2 text-[11px] text-[#525A64]">
                <span className="font-medium">Rotate</span>
                <span className="font-mono tabular-nums text-[#15181C] font-semibold">{eucRot}</span>
              </div>
              <input
                type="range"
                min={0}
                max={15}
                value={eucRot}
                onChange={(e) => {
                  const r = Number(e.target.value);
                  setEucRot(r);
                  onApplyEuclidean(selectedDrum, eucPulses, r);
                }}
                className="takt-slider w-20"
                aria-label="Euclidean rotation"
              />
            </div>
            <button
              type="button"
              onClick={() => onApplyEuclidean(selectedDrum, eucPulses, eucRot)}
              className="px-3 py-1.5 rounded-md bg-[#1A1E24] text-white text-[12px] font-medium hover:bg-[#2C333C] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              title={`Preview: ${generateEuclidean(16, eucPulses, eucRot).map((v) => (v ? 'x' : '.')).join('')}`}
            >
              Fill
            </button>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onRandomizeTrack(selectedDrum)}
              className="flex items-center gap-1.5 px-3 py-2 rounded-md border border-[#CFD5DC] bg-white text-[12px] font-medium text-[#2A3038] hover:bg-[#F0F2F5] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Shuffle className="w-3.5 h-3.5" />
              Vary
            </button>
            <button
              type="button"
              onClick={() => onClearTrack(selectedDrum)}
              className="flex items-center gap-1.5 px-3 py-2 rounded-md border border-[#CFD5DC] bg-white text-[12px] font-medium text-[#2A3038] hover:bg-[#F0F2F5] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Clear
            </button>
            <button
              type="button"
              onClick={() => {
                setEucPulses(4);
                setEucRot(0);
                onUpdateDrumParam(selectedDrum, 'pitch', 0.45);
                onUpdateDrumParam(selectedDrum, 'decay', 0.45);
                onUpdateDrumParam(selectedDrum, 'tone', 0.5);
                onUpdateDrumParam(selectedDrum, 'drive', 0.1);
              }}
              className="flex items-center gap-1.5 px-2.5 py-2 rounded-md border border-[#CFD5DC] bg-white text-[12px] font-medium text-[#565F6A] hover:bg-[#F0F2F5] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              title="Reset voice parameters"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
