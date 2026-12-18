import {
  ALL_TRACKS,
  ChordSlot,
  DrumTrackId,
  MasterFxParams,
  MixerChannel,
  PATTERN_SLOTS,
  PatternSlot,
  TaktPatch,
  TrackId,
} from '../types/music';
import { delayDivisionToSeconds, getChordMidiNotes, mapLog, midiToFreq } from './musicTheory';

interface ChannelBus {
  input: GainNode;
  gain: GainNode;
  pan: StereoPannerNode;
  reverbSend: GainNode;
  delaySend: GainNode;
  analyser: AnalyserNode;
}

function makeDriveCurve(amount01: number): Float32Array<ArrayBuffer> {
  const samples = 256;
  const curve = new Float32Array(new ArrayBuffer(samples * 4));
  const k = amount01 * 28;
  for (let i = 0; i < samples; i++) {
    const x = (i * 2) / samples - 1;
    if (k < 0.01) {
      curve[i] = x;
    } else {
      curve[i] = ((1 + k) * x) / (1 + k * Math.abs(x));
    }
  }
  return curve;
}

function createNoiseBuffer(ctx: BaseAudioContext, seconds = 2): AudioBuffer {
  const length = Math.floor(ctx.sampleRate * seconds);
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i++) {
    data[i] = Math.random() * 2 - 1;
  }
  return buffer;
}

function createImpulseBuffer(ctx: BaseAudioContext, decaySeconds: number, damping01: number): AudioBuffer {
  const duration = Math.max(0.4, Math.min(6, decaySeconds));
  const length = Math.floor(ctx.sampleRate * duration);
  const impulse = ctx.createBuffer(2, length, ctx.sampleRate);
  const lpCoeff = 0.08 + (1 - damping01) * 0.72;

  for (let ch = 0; ch < 2; ch++) {
    const data = impulse.getChannelData(ch);
    let prev = 0;
    for (let i = 0; i < length; i++) {
      const t = i / length;
      const env = Math.pow(1 - t, 2.6);
      // Slight pre-delay ramp for space
      const pre = i < ctx.sampleRate * 0.012 ? i / (ctx.sampleRate * 0.012) : 1;
      const white = (Math.random() * 2 - 1) * env * pre;
      prev = prev + lpCoeff * (white - prev);
      data[i] = prev * 0.9;
    }
  }
  return impulse;
}

export class AudioEngine {
  private ctx: AudioContext | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private buses: Partial<Record<TrackId, ChannelBus>> = {};

  private masterBus: GainNode | null = null;
  private masterDrive: WaveShaperNode | null = null;
  private masterLowPass: BiquadFilterNode | null = null;
  private masterHighPass: BiquadFilterNode | null = null;
  private compressor: DynamicsCompressorNode | null = null;
  private masterGain: GainNode | null = null;
  private masterAnalyserWave: AnalyserNode | null = null;
  private masterAnalyserFreq: AnalyserNode | null = null;

  private reverbInput: GainNode | null = null;
  private reverbConvolver: ConvolverNode | null = null;
  private reverbReturn: GainNode | null = null;

  private delayInput: GainNode | null = null;
  private delayNode: DelayNode | null = null;
  private delayFeedback: GainNode | null = null;
  private delayFilter: BiquadFilterNode | null = null;
  private delayReturn: GainNode | null = null;

  private openHatStoppers: Array<{ gain: GainNode; time: number }> = [];
  private lastBassMidi: number | null = null;
  private lastReverbSignature = '';

  // Scheduler state
  private patchRef: TaktPatch;
  private isPlaying = false;
  private timerId: number | null = null;
  private nextNoteTime = 0;
  private currentStep = 0;
  private currentSlot: PatternSlot = 'A';
  private stepListeners = new Set<(step: number, slot: PatternSlot) => void>();

  // Scratch buffers for metering
  private meterBuffer = new Float32Array(256);

  constructor(initialPatch: TaktPatch) {
    this.patchRef = initialPatch;
    this.currentSlot = initialPatch.activeSlot;
  }

  public setPatch(patch: TaktPatch) {
    this.patchRef = patch;
    if (!this.isPlaying) {
      this.currentSlot = patch.activeSlot;
    } else if (!patch.chainMode) {
      this.currentSlot = patch.activeSlot;
    }
    this.applyMixerAndFx();
  }

  public subscribeStep(listener: (step: number, slot: PatternSlot) => void): () => void {
    this.stepListeners.add(listener);
    return () => {
      this.stepListeners.delete(listener);
    };
  }

  public ensureContext(): AudioContext {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AudioCtx();
      this.setupGraph(this.ctx);
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  private setupGraph(ctx: AudioContext) {
    this.noiseBuffer = createNoiseBuffer(ctx, 2.5);

    this.masterBus = ctx.createGain();
    this.masterDrive = ctx.createWaveShaper();
    this.masterDrive.oversample = '2x';
    this.masterDrive.curve = makeDriveCurve(0);

    this.masterLowPass = ctx.createBiquadFilter();
    this.masterLowPass.type = 'lowpass';
    this.masterLowPass.frequency.value = 20000;
    this.masterLowPass.Q.value = 0.85;

    this.masterHighPass = ctx.createBiquadFilter();
    this.masterHighPass.type = 'highpass';
    this.masterHighPass.frequency.value = 20;
    this.masterHighPass.Q.value = 0.85;

    this.compressor = ctx.createDynamicsCompressor();
    this.compressor.threshold.value = -14;
    this.compressor.knee.value = 18;
    this.compressor.ratio.value = 3.5;
    this.compressor.attack.value = 0.008;
    this.compressor.release.value = 0.18;

    this.masterGain = ctx.createGain();
    this.masterGain.gain.value = 0.82;

    this.masterAnalyserWave = ctx.createAnalyser();
    this.masterAnalyserWave.fftSize = 1024;
    this.masterAnalyserWave.smoothingTimeConstant = 0.72;

    this.masterAnalyserFreq = ctx.createAnalyser();
    this.masterAnalyserFreq.fftSize = 1024;
    this.masterAnalyserFreq.smoothingTimeConstant = 0.82;

    // Master chain
    this.masterBus.connect(this.masterDrive);
    this.masterDrive.connect(this.masterLowPass);
    this.masterLowPass.connect(this.masterHighPass);
    this.masterHighPass.connect(this.compressor);
    this.compressor.connect(this.masterGain);
    this.masterGain.connect(this.masterAnalyserWave);
    this.masterAnalyserWave.connect(this.masterAnalyserFreq);
    this.masterAnalyserFreq.connect(ctx.destination);

    // Reverb send bus
    this.reverbInput = ctx.createGain();
    this.reverbConvolver = ctx.createConvolver();
    this.reverbReturn = ctx.createGain();
    this.reverbInput.connect(this.reverbConvolver);
    this.reverbConvolver.connect(this.reverbReturn);
    this.reverbReturn.connect(this.masterBus);

    // Delay send bus (warm analog tape style)
    this.delayInput = ctx.createGain();
    this.delayNode = ctx.createDelay(2.0);
    this.delayFilter = ctx.createBiquadFilter();
    this.delayFilter.type = 'lowpass';
    this.delayFilter.frequency.value = 2600;
    this.delayFeedback = ctx.createGain();
    this.delayReturn = ctx.createGain();

    this.delayInput.connect(this.delayNode);
    this.delayNode.connect(this.delayFilter);
    this.delayFilter.connect(this.delayFeedback);
    this.delayFeedback.connect(this.delayNode);
    this.delayFilter.connect(this.delayReturn);
    this.delayReturn.connect(this.masterBus);

    // Track buses
    for (const track of ALL_TRACKS) {
      const input = ctx.createGain();
      const gain = ctx.createGain();
      const pan = ctx.createStereoPanner();
      const reverbSend = ctx.createGain();
      const delaySend = ctx.createGain();
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;

      input.connect(gain);
      gain.connect(pan);
      pan.connect(analyser);
      analyser.connect(this.masterBus);

      gain.connect(reverbSend);
      reverbSend.connect(this.reverbInput);

      gain.connect(delaySend);
      delaySend.connect(this.delayInput);

      this.buses[track.id] = { input, gain, pan, reverbSend, delaySend, analyser };
    }

    this.applyMixerAndFx();
  }

  public applyMixerAndFx() {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const { mixer, fx, bpm } = this.patchRef;
    const anySolo = ALL_TRACKS.some((t) => mixer[t.id].solo);

    for (const track of ALL_TRACKS) {
      const bus = this.buses[track.id];
      const ch: MixerChannel = mixer[track.id];
      if (!bus) continue;
      const audible = anySolo ? ch.solo : !ch.mute;
      const targetVol = audible ? Math.pow(ch.volume, 1.35) * 1.15 : 0;
      bus.gain.gain.setTargetAtTime(targetVol, now, 0.015);
      bus.pan.pan.setTargetAtTime(ch.pan, now, 0.015);
      bus.reverbSend.gain.setTargetAtTime(ch.reverbSend * 0.9, now, 0.02);
      bus.delaySend.gain.setTargetAtTime(ch.delaySend * 0.85, now, 0.02);
    }

    this.applyFx(fx, bpm, now);
  }

  private applyFx(fx: MasterFxParams, bpm: number, now: number) {
    if (!this.ctx) return;
    if (this.delayNode && this.delayFeedback && this.delayReturn) {
      const sec = Math.min(1.8, delayDivisionToSeconds(fx.delayDivision, bpm));
      this.delayNode.delayTime.setTargetAtTime(sec, now, 0.06);
      this.delayFeedback.gain.setTargetAtTime(fx.delayFeedback, now, 0.03);
      this.delayReturn.gain.setTargetAtTime(fx.delayMix * 0.85, now, 0.02);
    }

    if (this.reverbConvolver && this.reverbReturn) {
      const decaySec = 0.6 + fx.reverbDecay * 4.6;
      const sig = `${decaySec.toFixed(1)}-${fx.reverbDamping.toFixed(1)}`;
      if (sig !== this.lastReverbSignature) {
        this.lastReverbSignature = sig;
        this.reverbConvolver.buffer = createImpulseBuffer(this.ctx, decaySec, fx.reverbDamping);
      }
      this.reverbReturn.gain.setTargetAtTime(fx.reverbMix * 0.9, now, 0.03);
    }

    if (this.masterLowPass && this.masterHighPass) {
      if (fx.filterTilt < -0.02) {
        const lpf = mapLog(1 + fx.filterTilt, 180, 18000);
        this.masterLowPass.frequency.setTargetAtTime(lpf, now, 0.025);
        this.masterLowPass.Q.setTargetAtTime(1.6, now, 0.03);
        this.masterHighPass.frequency.setTargetAtTime(20, now, 0.025);
      } else if (fx.filterTilt > 0.02) {
        const hpf = mapLog(fx.filterTilt, 35, 5500);
        this.masterHighPass.frequency.setTargetAtTime(hpf, now, 0.025);
        this.masterHighPass.Q.setTargetAtTime(1.6, now, 0.03);
        this.masterLowPass.frequency.setTargetAtTime(20000, now, 0.025);
      } else {
        this.masterLowPass.frequency.setTargetAtTime(20000, now, 0.025);
        this.masterLowPass.Q.setTargetAtTime(0.7, now, 0.03);
        this.masterHighPass.frequency.setTargetAtTime(20, now, 0.025);
        this.masterHighPass.Q.setTargetAtTime(0.7, now, 0.03);
      }
    }

    if (this.masterDrive) {
      this.masterDrive.curve = makeDriveCurve(fx.drive);
    }

    if (this.masterGain) {
      this.masterGain.gain.setTargetAtTime(Math.pow(fx.masterVolume, 1.2) * 0.95, now, 0.015);
    }
  }

  public start() {
    const ctx = this.ensureContext();
    if (this.isPlaying) return;
    this.isPlaying = true;
    this.currentStep = 0;
    this.currentSlot = this.patchRef.activeSlot;
    this.lastBassMidi = null;
    this.nextNoteTime = ctx.currentTime + 0.04;

    this.timerId = window.setInterval(() => this.scheduler(), 22);
  }

  public stop() {
    this.isPlaying = false;
    if (this.timerId !== null) {
      window.clearInterval(this.timerId);
      this.timerId = null;
    }
    this.stepListeners.forEach((fn) => fn(-1, this.patchRef.activeSlot));
  }

  public getIsPlaying(): boolean {
    return this.isPlaying;
  }

  public setCurrentSlotImmediate(slot: PatternSlot) {
    this.currentSlot = slot;
  }

  private scheduler() {
    if (!this.ctx || !this.isPlaying) return;
    const lookahead = 0.11;
    while (this.nextNoteTime < this.ctx.currentTime + lookahead) {
      const step = this.currentStep;
      const slot = this.currentSlot;
      const time = this.nextNoteTime;

      this.scheduleStep(step, slot, time);

      // Schedule UI update synced closely to audio playhead
      const delayMs = Math.max(0, (time - this.ctx.currentTime) * 1000);
      window.setTimeout(() => {
        if (this.isPlaying) {
          this.stepListeners.forEach((fn) => fn(step, slot));
        }
      }, delayMs);

      this.advanceStep();
    }
  }

  private advanceStep() {
    const { bpm, swing, chainMode, activeSlot } = this.patchRef;
    const base16th = 60 / bpm / 4;
    // Swing shifts odd 16th steps (1, 3, 5...) later by a percentage of a 16th
    const swingAmount = (swing / 100) * base16th * 0.65;
    const isEvenStep = this.currentStep % 2 === 0;
    this.nextNoteTime += isEvenStep ? base16th + swingAmount : base16th - swingAmount;

    this.currentStep = (this.currentStep + 1) % 16;
    if (this.currentStep === 0) {
      if (chainMode) {
        const idx = PATTERN_SLOTS.indexOf(this.currentSlot);
        this.currentSlot = PATTERN_SLOTS[(idx + 1) % PATTERN_SLOTS.length];
      } else {
        this.currentSlot = activeSlot;
      }
    }
  }

  private scheduleStep(step: number, slot: PatternSlot, time: number) {
    const pattern = this.patchRef.patterns[slot];
    if (!pattern) return;

    // Drums
    const drumIds: DrumTrackId[] = ['kick', 'snare', 'clap', 'chh', 'ohh', 'perc'];
    for (const id of drumIds) {
      const st = pattern.drums[id][step];
      if (st?.active) {
        this.triggerDrum(id, time, st.accent ? 1.0 : 0.72);
      }
    }

    // Bass synth
    const bassStep = pattern.bass[step];
    if (bassStep?.active) {
      const stepDur = 60 / this.patchRef.bpm / 4;
      this.triggerBass(bassStep.midi, time, stepDur * 1.12, bassStep.accent ? 1.0 : 0.76, bassStep.slide);
    }

    // Chords
    const chordStep = pattern.chords[step];
    if (chordStep?.active) {
      const chordSlot = this.patchRef.chordSlots[chordStep.slot];
      if (chordSlot) {
        // Let chord breathe until next chord hit or 3.5 steps
        let durSteps = 4;
        for (let k = 1; k <= 8; k++) {
          if (pattern.chords[(step + k) % 16]?.active) {
            durSteps = k;
            break;
          }
        }
        const durSec = durSteps * (60 / this.patchRef.bpm / 4);
        this.triggerChord(chordSlot, time, durSec, chordStep.accent ? 0.96 : 0.72);
      }
    }
  }

  public triggerDrum(id: DrumTrackId, time?: number, velocity = 0.85) {
    const ctx = this.ensureContext();
    const t = time ?? ctx.currentTime;
    const bus = this.buses[id];
    const params = this.patchRef.drumParams[id];
    if (!bus) return;

    switch (id) {
      case 'kick':
        this.synthKick(ctx, bus.input, t, velocity, params.pitch, params.decay, params.tone, params.drive);
        break;
      case 'snare':
        this.synthSnare(ctx, bus.input, t, velocity, params.pitch, params.decay, params.tone);
        break;
      case 'clap':
        this.synthClap(ctx, bus.input, t, velocity, params.pitch, params.decay, params.tone);
        break;
      case 'chh':
        // Choke open hi-hat cleanly
        for (const oh of this.openHatStoppers) {
          if (oh.time <= t + 0.3) {
            oh.gain.gain.cancelScheduledValues(t);
            oh.gain.gain.setTargetAtTime(0.0001, t, 0.008);
          }
        }
        this.openHatStoppers = this.openHatStoppers.filter((o) => t - o.time < 0.8);
        this.synthHat(ctx, bus.input, t, velocity, params.pitch, params.decay * 0.22 + 0.03, params.tone, false);
        break;
      case 'ohh':
        this.synthHat(ctx, bus.input, t, velocity, params.pitch, params.decay * 0.52 + 0.14, params.tone, true);
        break;
      case 'perc':
        this.synthPerc(ctx, bus.input, t, velocity, params.pitch, params.decay, params.tone);
        break;
    }
  }

  private synthKick(
    ctx: AudioContext,
    dest: AudioNode,
    t: number,
    vel: number,
    pitch: number,
    decay: number,
    tone: number,
    drive: number
  ) {
    const baseFreq = 38 + pitch * 36;
    const peakFreq = baseFreq + 95 + tone * 140;
    const dur = 0.16 + decay * 0.52;

    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(peakFreq, t);
    osc.frequency.exponentialRampToValueAtTime(baseFreq * 1.45, t + 0.042);
    osc.frequency.exponentialRampToValueAtTime(baseFreq, t + dur * 0.68);

    const amp = ctx.createGain();
    amp.gain.setValueAtTime(0.0001, t);
    amp.gain.linearRampToValueAtTime(vel * 1.05, t + 0.004);
    amp.gain.exponentialRampToValueAtTime(0.0001, t + dur);

    const shaper = ctx.createWaveShaper();
    shaper.curve = makeDriveCurve(drive * 0.75 + 0.08);

    // Subtle beater click
    const click = ctx.createOscillator();
    click.type = 'triangle';
    click.frequency.setValueAtTime(320 + tone * 650, t);
    click.frequency.exponentialRampToValueAtTime(90, t + 0.022);
    const clickGain = ctx.createGain();
    clickGain.gain.setValueAtTime(vel * (0.14 + tone * 0.25), t);
    clickGain.gain.exponentialRampToValueAtTime(0.0001, t + 0.024);

    osc.connect(shaper);
    shaper.connect(amp);
    click.connect(clickGain);
    clickGain.connect(amp);
    amp.connect(dest);

    osc.start(t);
    click.start(t);
    osc.stop(t + dur + 0.05);
    click.stop(t + 0.04);
  }

  private synthSnare(
    ctx: AudioContext,
    dest: AudioNode,
    t: number,
    vel: number,
    pitch: number,
    decay: number,
    tone: number
  ) {
    const dur = 0.1 + decay * 0.28;
    const bodyFreq = 135 + pitch * 115;

    // Pitched drum body
    const body = ctx.createOscillator();
    body.type = 'triangle';
    body.frequency.setValueAtTime(bodyFreq * 1.4, t);
    body.frequency.exponentialRampToValueAtTime(bodyFreq, t + 0.055);
    const bodyGain = ctx.createGain();
    bodyGain.gain.setValueAtTime(vel * 0.58, t);
    bodyGain.gain.exponentialRampToValueAtTime(0.0001, t + 0.11 + decay * 0.08);

    body.connect(bodyGain);
    bodyGain.connect(dest);
    body.start(t);
    body.stop(t + 0.25);

    // Noise snare wires
    if (!this.noiseBuffer) return;
    const noise = ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 1100 + tone * 2600;
    filter.Q.value = 0.9;

    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 420;

    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(vel * 0.65, t);
    nGain.gain.exponentialRampToValueAtTime(0.0001, t + dur);

    noise.connect(hp);
    hp.connect(filter);
    filter.connect(nGain);
    nGain.connect(dest);
    noise.start(t, Math.random() * 0.8);
    noise.stop(t + dur + 0.05);
  }

  private synthClap(
    ctx: AudioContext,
    dest: AudioNode,
    t: number,
    vel: number,
    pitch: number,
    decay: number,
    tone: number
  ) {
    if (!this.noiseBuffer) return;
    const tail = 0.11 + decay * 0.28;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 850 + pitch * 1100 + tone * 600;
    filter.Q.value = 1.65;
    filter.connect(dest);

    // 4 staggered micro-bursts for realistic hand-clap texture
    const offsets = [0, 0.011, 0.023, 0.036];
    offsets.forEach((off, idx) => {
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer!;
      const g = ctx.createGain();
      const peak = idx === 3 ? vel * 0.72 : vel * 0.52;
      const d = idx === 3 ? tail : 0.022;
      g.gain.setValueAtTime(0.0001, t + off);
      g.gain.linearRampToValueAtTime(peak, t + off + 0.002);
      g.gain.exponentialRampToValueAtTime(0.0001, t + off + d);
      src.connect(g);
      g.connect(filter);
      src.start(t + off, Math.random() * 1.1);
      src.stop(t + off + d + 0.04);
    });
  }

  private synthHat(
    ctx: AudioContext,
    dest: AudioNode,
    t: number,
    vel: number,
    pitch: number,
    dur: number,
    tone: number,
    isOpen: boolean
  ) {
    if (!this.noiseBuffer) return;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    // Slight metallic ring oscillator pair
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 4600 + pitch * 3800;

    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 7200 + tone * 4500;
    bp.Q.value = 0.8;

    const amp = ctx.createGain();
    amp.gain.setValueAtTime(0.0001, t);
    amp.gain.linearRampToValueAtTime(vel * (isOpen ? 0.36 : 0.42), t + 0.002);
    amp.gain.exponentialRampToValueAtTime(0.0001, t + dur);

    // Classic subtle metallic square shimmer
    const ratios = [1, 1.342, 1.618];
    const metalBase = 310 + pitch * 260;
    const metalGain = ctx.createGain();
    metalGain.gain.value = 0.14;
    for (const r of ratios) {
      const o = ctx.createOscillator();
      o.type = 'square';
      o.frequency.value = metalBase * r;
      o.connect(metalGain);
      o.start(t);
      o.stop(t + dur + 0.03);
    }

    src.connect(hp);
    metalGain.connect(hp);
    hp.connect(bp);
    bp.connect(amp);
    amp.connect(dest);

    if (isOpen) {
      this.openHatStoppers.push({ gain: amp, time: t });
    }

    src.start(t, Math.random() * 0.9);
    src.stop(t + dur + 0.04);
  }

  private synthPerc(
    ctx: AudioContext,
    dest: AudioNode,
    t: number,
    vel: number,
    pitch: number,
    decay: number,
    tone: number
  ) {
    const baseFreq = 160 + pitch * 580;
    const dur = 0.06 + decay * 0.28;

    const osc = ctx.createOscillator();
    osc.type = tone > 0.55 ? 'triangle' : 'sine';
    osc.frequency.setValueAtTime(baseFreq * (1.25 + tone * 0.8), t);
    osc.frequency.exponentialRampToValueAtTime(baseFreq, t + 0.035);

    const osc2 = ctx.createOscillator();
    osc2.type = 'sine';
    osc2.frequency.setValueAtTime(baseFreq * 1.52, t);

    const mix2 = ctx.createGain();
    mix2.gain.value = tone * 0.45;

    const amp = ctx.createGain();
    amp.gain.setValueAtTime(0.0001, t);
    amp.gain.linearRampToValueAtTime(vel * 0.62, t + 0.003);
    amp.gain.exponentialRampToValueAtTime(0.0001, t + dur);

    osc.connect(amp);
    osc2.connect(mix2);
    mix2.connect(amp);
    amp.connect(dest);

    osc.start(t);
    osc2.start(t);
    osc.stop(t + dur + 0.04);
    osc2.stop(t + dur + 0.04);
  }

  public triggerBass(midi: number, time?: number, duration = 0.22, vel = 0.8, slide = false) {
    const ctx = this.ensureContext();
    const t = time ?? ctx.currentTime;
    const bus = this.buses.bass;
    const p = this.patchRef.synthParams;
    if (!bus) return;

    const freq = midiToFreq(midi);
    const startFreq = slide && this.lastBassMidi !== null ? midiToFreq(this.lastBassMidi) : freq;
    const glideTime = slide ? 0.03 + p.glide * 0.14 : 0.001;
    this.lastBassMidi = midi;

    const osc1 = ctx.createOscillator();
    osc1.type = p.waveform;
    osc1.frequency.setValueAtTime(startFreq, t);
    if (slide) {
      osc1.frequency.exponentialRampToValueAtTime(freq, t + glideTime);
    }

    const osc2 = ctx.createOscillator();
    osc2.type = p.waveform === 'square' ? 'sawtooth' : p.waveform;
    osc2.detune.value = p.detune * 22;
    osc2.frequency.setValueAtTime(startFreq, t);
    if (slide) {
      osc2.frequency.exponentialRampToValueAtTime(freq, t + glideTime);
    }

    const sub = ctx.createOscillator();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(startFreq * 0.5, t);
    if (slide) {
      sub.frequency.exponentialRampToValueAtTime(freq * 0.5, t + glideTime);
    }

    const oscMix = ctx.createGain();
    oscMix.gain.value = 0.5;
    const subGain = ctx.createGain();
    subGain.gain.value = p.subLevel * 0.65;

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    const baseCut = mapLog(p.cutoff, 70, 9500);
    const peakCut = Math.min(16000, baseCut * (1 + p.envAmount * (vel > 0.9 ? 8.5 : 5.2)));
    const fDecay = 0.06 + p.decay * 0.55;
    filter.Q.value = 0.8 + p.resonance * (vel > 0.9 ? 16 : 12);
    filter.frequency.setValueAtTime(baseCut, t);
    filter.frequency.linearRampToValueAtTime(peakCut, t + 0.008);
    filter.frequency.exponentialRampToValueAtTime(Math.max(60, baseCut), t + fDecay);

    const driveNode = ctx.createWaveShaper();
    driveNode.curve = makeDriveCurve(p.drive * 0.85);

    const amp = ctx.createGain();
    const atk = 0.003 + p.attack * 0.14;
    const rel = 0.04 + p.release * 0.36;
    const sustainLvl = Math.max(0.08, p.sustain) * vel * 0.62;
    const holdEnd = t + Math.max(atk + 0.02, duration);

    amp.gain.setValueAtTime(0.0001, t);
    amp.gain.linearRampToValueAtTime(vel * 0.66, t + atk);
    amp.gain.exponentialRampToValueAtTime(sustainLvl, t + atk + Math.max(0.04, p.decay * 0.25));
    amp.gain.setValueAtTime(sustainLvl, holdEnd);
    amp.gain.exponentialRampToValueAtTime(0.0001, holdEnd + rel);

    osc1.connect(oscMix);
    osc2.connect(oscMix);
    sub.connect(subGain);
    oscMix.connect(filter);
    subGain.connect(filter);
    filter.connect(driveNode);
    driveNode.connect(amp);
    amp.connect(bus.input);

    const stopAt = holdEnd + rel + 0.06;
    osc1.start(t);
    osc2.start(t);
    sub.start(t);
    osc1.stop(stopAt);
    osc2.stop(stopAt);
    sub.stop(stopAt);
  }

  public triggerChord(slot: ChordSlot, time?: number, duration = 0.9, vel = 0.75) {
    const ctx = this.ensureContext();
    const t = time ?? ctx.currentTime;
    const bus = this.buses.chord;
    const p = this.patchRef.chordParams;
    if (!bus) return;

    const notes = getChordMidiNotes(slot);
    const strumGap = p.strum * 0.06;
    const atk = p.mode === 'pad' ? 0.08 + p.attack * 0.5 : 0.004 + p.attack * 0.08;
    const rel = p.mode === 'pluck' ? 0.14 + p.release * 0.4 : 0.25 + p.release * 1.4;
    const baseCut = mapLog(p.cutoff, 180, 9000);

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.Q.value = 0.7 + p.resonance * 6;
    filter.frequency.setValueAtTime(p.mode === 'pluck' ? Math.min(12000, baseCut * 2.8) : baseCut, t);
    if (p.mode !== 'pad') {
      filter.frequency.exponentialRampToValueAtTime(Math.max(180, baseCut * 0.65), t + Math.min(duration, 0.75));
    }
    filter.connect(bus.input);

    const voiceGain = (vel * 0.44) / Math.sqrt(notes.length);

    notes.forEach((midi, i) => {
      const freq = midiToFreq(midi);
      const start = t + i * strumGap;
      const stop = start + duration + rel + 0.06;

      const amp = ctx.createGain();
      amp.gain.setValueAtTime(0.0001, start);
      amp.gain.linearRampToValueAtTime(voiceGain, start + atk);
      if (p.mode === 'pluck') {
        amp.gain.exponentialRampToValueAtTime(0.0001, start + atk + 0.18 + p.release * 0.55);
      } else if (p.mode === 'epiano') {
        amp.gain.exponentialRampToValueAtTime(voiceGain * 0.42, start + atk + 0.35);
        amp.gain.setValueAtTime(voiceGain * 0.42, start + duration);
        amp.gain.exponentialRampToValueAtTime(0.0001, start + duration + rel);
      } else {
        amp.gain.setValueAtTime(voiceGain, start + Math.max(atk, duration * 0.85));
        amp.gain.exponentialRampToValueAtTime(0.0001, start + duration + rel);
      }

      const spread = (i / Math.max(1, notes.length - 1) - 0.5) * 0.65;
      const panner = ctx.createStereoPanner();
      panner.pan.value = spread;

      const oscA = ctx.createOscillator();
      const oscB = ctx.createOscillator();
      oscA.type = p.mode === 'pad' ? 'sawtooth' : p.mode === 'pluck' ? 'triangle' : 'sine';
      oscB.type = p.mode === 'pad' ? 'triangle' : 'triangle';
      oscA.frequency.value = freq;
      oscB.frequency.value = p.mode === 'epiano' ? freq * 2 : freq;
      oscA.detune.value = -p.detune * 12;
      oscB.detune.value = p.detune * 12;

      const gainB = ctx.createGain();
      gainB.gain.value = p.mode === 'epiano' ? 0.18 : 0.42;

      oscA.connect(amp);
      oscB.connect(gainB);
      gainB.connect(amp);
      amp.connect(panner);
      panner.connect(filter);

      oscA.start(start);
      oscB.start(start);
      oscA.stop(stop);
      oscB.stop(stop);
    });
  }

  public getWaveformData(target: Uint8Array<ArrayBuffer>): boolean {
    if (!this.masterAnalyserWave) return false;
    this.masterAnalyserWave.getByteTimeDomainData(target);
    return true;
  }

  public getFrequencyData(target: Uint8Array<ArrayBuffer>): boolean {
    if (!this.masterAnalyserFreq) return false;
    this.masterAnalyserFreq.getByteFrequencyData(target);
    return true;
  }

  public getMasterLevel(): number {
    if (!this.masterAnalyserWave) return 0;
    this.masterAnalyserWave.getFloatTimeDomainData(this.meterBuffer);
    let sum = 0;
    for (let i = 0; i < this.meterBuffer.length; i++) {
      sum += this.meterBuffer[i] * this.meterBuffer[i];
    }
    return Math.min(1, Math.sqrt(sum / this.meterBuffer.length) * 2.4);
  }

  public getTrackLevel(id: TrackId): number {
    const bus = this.buses[id];
    if (!bus) return 0;
    bus.analyser.getFloatTimeDomainData(this.meterBuffer);
    let peak = 0;
    for (let i = 0; i < this.meterBuffer.length; i++) {
      const a = Math.abs(this.meterBuffer[i]);
      if (a > peak) peak = a;
    }
    return Math.min(1, peak * 1.45);
  }

  public dispose() {
    this.stop();
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
  }
}
