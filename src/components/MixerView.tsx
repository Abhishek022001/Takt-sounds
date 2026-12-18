import React, { useEffect, useState } from 'react';
import { AudioEngine } from '../audio/AudioEngine';
import { ALL_TRACKS, MasterFxParams, MixerChannel, TaktPatch, TrackId } from '../types/music';
import { Knob } from './Knob';

interface MixerViewProps {
  patch: TaktPatch;
  engine: AudioEngine;
  onUpdateMixer: (track: TrackId, update: Partial<MixerChannel>) => void;
  onUpdateFx: <K extends keyof MasterFxParams>(key: K, value: MasterFxParams[K]) => void;
}

const DELAY_DIVS: MasterFxParams['delayDivision'][] = ['1/8', '3/16', '1/4', '3/8'];

export const MixerView: React.FC<MixerViewProps> = ({
  patch,
  engine,
  onUpdateMixer,
  onUpdateFx,
}) => {
  const [levels, setLevels] = useState<Record<string, number>>({});

  useEffect(() => {
    let rafId = 0;
    const tick = () => {
      const next: Record<string, number> = {};
      for (const t of ALL_TRACKS) {
        next[t.id] = engine.getTrackLevel(t.id);
      }
      setLevels(next);
      rafId = window.requestAnimationFrame(tick);
    };
    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [engine]);

  const fx = patch.fx;

  return (
    <div className="flex flex-col gap-6">
      {/* 8-Channel Studio Console */}
      <div className="overflow-x-auto pb-2">
        <div className="grid grid-cols-8 gap-2 min-w-[760px]">
          {ALL_TRACKS.map((track) => {
            const ch = patch.mixer[track.id];
            const lvl = levels[track.id] || 0;
            return (
              <div
                key={track.id}
                className="flex flex-col items-center gap-3 py-3 px-2 rounded-lg bg-[#F0F2F4] border border-[#DCE0E5]"
              >
                <div className="flex flex-col items-center leading-tight">
                  <span className="font-mono text-[10px] text-[#7A838E]">{track.short}</span>
                  <span className="text-[12px] font-semibold text-[#1A1E24] whitespace-nowrap">
                    {track.label.split(' ')[0]}
                  </span>
                </div>

                {/* Sends & Pan */}
                <div className="flex flex-col items-center gap-2.5">
                  <Knob
                    label="Reverb"
                    size={38}
                    value={ch.reverbSend}
                    defaultValue={0.2}
                    onChange={(v) => onUpdateMixer(track.id, { reverbSend: v })}
                  />
                  <Knob
                    label="Delay"
                    size={38}
                    value={ch.delaySend}
                    defaultValue={0.12}
                    onChange={(v) => onUpdateMixer(track.id, { delaySend: v })}
                  />
                  <Knob
                    label="Pan"
                    size={38}
                    value={ch.pan}
                    min={-1}
                    max={1}
                    bipolar
                    defaultValue={0}
                    format={(v) =>
                      Math.abs(v) < 0.05 ? 'C' : v < 0 ? `L${Math.round(-v * 100)}` : `R${Math.round(v * 100)}`
                    }
                    onChange={(v) => onUpdateMixer(track.id, { pan: v })}
                  />
                </div>

                {/* Fader + Live Output Meter */}
                <div className="flex items-center justify-center gap-2 py-1">
                  <div className="relative h-[148px] w-1.5 rounded-full bg-[#D5DAE0] overflow-hidden">
                    <div
                      className="absolute bottom-0 left-0 right-0 rounded-full transition-none"
                      style={{
                        height: `${Math.round(lvl * 100)}%`,
                        backgroundColor: lvl > 0.85 ? '#E04F26' : '#1E2329',
                      }}
                    />
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.01}
                    value={ch.volume}
                    onChange={(e) => onUpdateMixer(track.id, { volume: Number(e.target.value) })}
                    className="takt-fader-v"
                    aria-label={`${track.label} volume`}
                  />
                </div>

                <span className="font-mono text-[10px] tabular-nums text-[#525B65]">
                  {Math.round(ch.volume * 100)}
                </span>

                {/* Mute / Solo */}
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => onUpdateMixer(track.id, { mute: !ch.mute })}
                    aria-label={`Mute ${track.label}`}
                    aria-pressed={ch.mute}
                    className={`w-7 h-7 rounded text-[10px] font-mono font-semibold transition-colors cursor-pointer ${
                      ch.mute
                        ? 'bg-[#E04F26] text-white'
                        : 'bg-white border border-[#CFD5DC] text-[#525A64] hover:bg-[#E6EAEE]'
                    }`}
                  >
                    M
                  </button>
                  <button
                    type="button"
                    onClick={() => onUpdateMixer(track.id, { solo: !ch.solo })}
                    aria-label={`Solo ${track.label}`}
                    aria-pressed={ch.solo}
                    className={`w-7 h-7 rounded text-[10px] font-mono font-semibold transition-colors cursor-pointer ${
                      ch.solo
                        ? 'bg-[#1A1E24] text-white'
                        : 'bg-white border border-[#CFD5DC] text-[#525A64] hover:bg-[#E6EAEE]'
                    }`}
                  >
                    S
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Master Effects Rack */}
      <div className="border-t border-[#DCE0E5] pt-4 grid grid-cols-1 md:grid-cols-3 gap-6">
        {/* Tape Delay */}
        <div className="flex flex-col gap-3">
          <div className="flex items-center justify-between">
            <span className="text-[12px] font-semibold text-[#1A1E24]">Tape Delay</span>
            <div className="flex items-center gap-0.5 p-0.5 bg-[#E6EAEE] rounded">
              {DELAY_DIVS.map((div) => (
                <button
                  key={div}
                  type="button"
                  onClick={() => onUpdateFx('delayDivision', div)}
                  className={`px-2 py-0.5 font-mono text-[10px] rounded transition-colors cursor-pointer ${
                    fx.delayDivision === div
                      ? 'bg-white text-[#15181C] font-semibold shadow-xs'
                      : 'text-[#5C646E] hover:text-[#15181C]'
                  }`}
                >
                  {div}
                </button>
              ))}
            </div>
          </div>
          <div className="flex items-center justify-between gap-4">
            <Knob
              label="Feedback"
              value={fx.delayFeedback}
              max={0.85}
              defaultValue={0.4}
              onChange={(v) => onUpdateFx('delayFeedback', v)}
            />
            <Knob
              label="Return"
              value={fx.delayMix}
              defaultValue={0.32}
              onChange={(v) => onUpdateFx('delayMix', v)}
            />
            <div className="flex-1 text-[11px] text-[#6B737E] leading-relaxed">
              Tempo-synced analog feedback line with warm low-pass roll-off.
            </div>
          </div>
        </div>

        {/* Plate Reverb */}
        <div className="md:border-l md:border-[#DCE0E5] md:pl-6 flex flex-col gap-3">
          <span className="text-[12px] font-semibold text-[#1A1E24]">Space Reverb</span>
          <div className="flex items-center justify-between gap-4">
            <Knob
              label="Decay"
              value={fx.reverbDecay}
              defaultValue={0.62}
              format={(v) => `${(0.6 + v * 4.6).toFixed(1)}s`}
              onChange={(v) => onUpdateFx('reverbDecay', v)}
            />
            <Knob
              label="Damping"
              value={fx.reverbDamping}
              defaultValue={0.48}
              onChange={(v) => onUpdateFx('reverbDamping', v)}
            />
            <Knob
              label="Return"
              value={fx.reverbMix}
              defaultValue={0.4}
              onChange={(v) => onUpdateFx('reverbMix', v)}
            />
          </div>
        </div>

        {/* Master Bus */}
        <div className="md:border-l md:border-[#DCE0E5] md:pl-6 flex flex-col gap-3">
          <span className="text-[12px] font-semibold text-[#1A1E24]">Master Bus</span>
          <div className="flex items-center justify-between gap-4">
            <Knob
              label="Filter"
              value={fx.filterTilt}
              min={-1}
              max={1}
              bipolar
              defaultValue={0}
              accent={Math.abs(fx.filterTilt) > 0.08}
              format={(v) =>
                Math.abs(v) < 0.04 ? 'Flat' : v < 0 ? `LP ${Math.round(-v * 100)}` : `HP ${Math.round(v * 100)}`
              }
              onChange={(v) => onUpdateFx('filterTilt', v)}
            />
            <Knob
              label="Drive"
              value={fx.drive}
              defaultValue={0.14}
              accent={fx.drive > 0.4}
              onChange={(v) => onUpdateFx('drive', v)}
            />
            <Knob
              label="Output"
              value={fx.masterVolume}
              defaultValue={0.82}
              onChange={(v) => onUpdateFx('masterVolume', v)}
            />
          </div>
        </div>
      </div>
    </div>
  );
};
