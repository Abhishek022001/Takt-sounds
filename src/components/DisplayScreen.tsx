import React, { useEffect, useRef, useState } from 'react';
import { AudioEngine } from '../audio/AudioEngine';
import { formatChordName, NOTE_NAMES, SCALE_LABELS } from '../audio/musicTheory';
import { PatternSlot, TaktPatch } from '../types/music';

interface DisplayScreenProps {
  engine: AudioEngine;
  patch: TaktPatch;
  isPlaying: boolean;
  currentStep: number;
  playingSlot: PatternSlot;
}

export const DisplayScreen: React.FC<DisplayScreenProps> = ({
  engine,
  patch,
  isPlaying,
  currentStep,
  playingSlot,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [mode, setMode] = useState<'scope' | 'spectrum'>('scope');

  const activePattern = patch.patterns[playingSlot];
  const currentChordName = (() => {
    if (currentStep >= 0 && activePattern?.chords[currentStep]?.active) {
      return formatChordName(patch.chordSlots[activePattern.chords[currentStep].slot]);
    }
    // Show most recent chord hit
    if (currentStep >= 0 && activePattern) {
      for (let i = 1; i < 16; i++) {
        const idx = (currentStep - i + 16) % 16;
        if (activePattern.chords[idx]?.active) {
          return formatChordName(patch.chordSlots[activePattern.chords[idx].slot]);
        }
      }
    }
    return formatChordName(patch.chordSlots[0]);
  })();

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const waveData = new Uint8Array(new ArrayBuffer(1024));
    const freqData = new Uint8Array(new ArrayBuffer(512));
    let rafId = 0;
    let peakHold = 0;

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const rect = canvas.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) return;
      canvas.width = Math.floor(rect.width * dpr);
      canvas.height = Math.floor(rect.height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(canvas);

    const draw = () => {
      const width = canvas.clientWidth;
      const height = canvas.clientHeight;
      if (width > 0 && height > 0) {
        ctx.clearRect(0, 0, width, height);

        // Subtle OLED baseline grid
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.06)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        for (let i = 1; i < 4; i++) {
          const y = (height / 4) * i;
          ctx.moveTo(0, y);
          ctx.lineTo(width, y);
        }
        for (let i = 1; i < 8; i++) {
          const x = (width / 8) * i;
          ctx.moveTo(x, 0);
          ctx.lineTo(x, height);
        }
        ctx.stroke();

        const level = engine.getMasterLevel();
        peakHold = Math.max(level, peakHold * 0.94);

        const meterW = 6;
        const plotW = width - meterW - 10;

        if (mode === 'scope') {
          const hasData = engine.getWaveformData(waveData);
          ctx.strokeStyle = '#F2F4F7';
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          if (hasData) {
            // Find rising zero-crossing for stable trigger lock
            let offset = 0;
            for (let i = 1; i < 256; i++) {
              if (waveData[i - 1] < 128 && waveData[i] >= 128) {
                offset = i;
                break;
              }
            }
            const slice = 512;
            for (let i = 0; i < slice; i++) {
              const v = (waveData[offset + i] - 128) / 128;
              const x = (i / (slice - 1)) * plotW;
              const y = height / 2 + v * (height * 0.44);
              if (i === 0) ctx.moveTo(x, y);
              else ctx.lineTo(x, y);
            }
          } else {
            ctx.moveTo(0, height / 2);
            ctx.lineTo(plotW, height / 2);
          }
          ctx.stroke();
        } else {
          const hasFreq = engine.getFrequencyData(freqData);
          const bars = 36;
          const gap = 2;
          const barW = Math.max(2, (plotW - gap * (bars - 1)) / bars);
          for (let i = 0; i < bars; i++) {
            // Logarithmic bin grouping for natural musical spectrum
            const startBin = Math.floor(Math.pow(i / bars, 1.9) * 200);
            const endBin = Math.max(startBin + 1, Math.floor(Math.pow((i + 1) / bars, 1.9) * 200));
            let sum = 0;
            if (hasFreq) {
              for (let b = startBin; b < endBin; b++) {
                sum += freqData[b];
              }
              sum = sum / (endBin - startBin) / 255;
            }
            const barH = Math.max(2, sum * (height - 6));
            ctx.fillStyle = sum > 0.72 ? '#E04F26' : '#DCE2E8';
            ctx.fillRect(i * (barW + gap), height - barH - 2, barW, barH);
          }
        }

        // Right-edge live output meter bar
        const mx = width - meterW;
        ctx.fillStyle = 'rgba(255,255,255,0.08)';
        ctx.fillRect(mx, 2, meterW, height - 4);
        const fillH = Math.max(0, Math.min(1, level)) * (height - 4);
        ctx.fillStyle = level > 0.85 ? '#E04F26' : '#E6EBF0';
        ctx.fillRect(mx, height - 2 - fillH, meterW, fillH);
        if (peakHold > 0.04) {
          const py = height - 2 - Math.min(1, peakHold) * (height - 4);
          ctx.fillStyle = peakHold > 0.85 ? '#E04F26' : '#9AA3AE';
          ctx.fillRect(mx, Math.max(2, py - 1), meterW, 2);
        }
      }

      rafId = window.requestAnimationFrame(draw);
    };

    rafId = window.requestAnimationFrame(draw);
    return () => {
      window.cancelAnimationFrame(rafId);
      ro.disconnect();
    };
  }, [engine, mode]);

  const stepLabel = currentStep >= 0 ? String(currentStep + 1).padStart(2, '0') : '--';
  const barBeat = currentStep >= 0 ? `${Math.floor(currentStep / 4) + 1}.${(currentStep % 4) + 1}` : '1.1';

  return (
    <div
      className="bg-[#121518] text-[#F1F3F5] rounded-lg border border-[#242930] px-3.5 py-2.5 flex flex-col justify-between gap-2 min-w-0 cursor-pointer"
      onClick={() => setMode((m) => (m === 'scope' ? 'spectrum' : 'scope'))}
      title="Click to switch between oscilloscope and spectrum analyzer"
    >
      <div className="flex items-center justify-between gap-3 text-[11px] font-mono tabular-nums text-[#9AA4B0]">
        <div className="flex items-center gap-2 min-w-0">
          <span className="text-[#F1F3F5] font-medium truncate">{patch.name}</span>
          <span aria-hidden="true">·</span>
          <span className="whitespace-nowrap">
            {NOTE_NAMES[patch.keyRoot]} {SCALE_LABELS[patch.scale]}
          </span>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <span className="text-[#E04F26] font-medium whitespace-nowrap">{currentChordName}</span>
          <span aria-hidden="true">·</span>
          <span className="whitespace-nowrap">
            {playingSlot} {barBeat} ({stepLabel})
          </span>
        </div>
      </div>

      <div className="relative h-[52px] w-full">
        <canvas ref={canvasRef} className="w-full h-full block" />
      </div>

      <div className="flex items-center justify-between text-[10px] font-mono text-[#7C8692]">
        <span>{mode === 'scope' ? 'Oscilloscope' : 'Spectrum'}</span>
        <span>{isPlaying ? 'Running' : 'Stopped'}</span>
      </div>
    </div>
  );
};
