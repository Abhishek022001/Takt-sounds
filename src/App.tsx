import { useCallback, useEffect, useRef, useState } from 'react';
import { Copy, Play, Repeat, Square, Trash2, Undo2 } from 'lucide-react';
import { AudioEngine } from './audio/AudioEngine';
import { generateEuclidean, getScaleMidiList } from './audio/musicTheory';
import { clonePatch, createEmptyPattern, FACTORY_PRESETS } from './audio/presets';
import { ChordsView } from './components/ChordsView';
import { DisplayScreen } from './components/DisplayScreen';
import { Knob } from './components/Knob';
import { MixerView } from './components/MixerView';
import { PresetDrawer } from './components/PresetDrawer';
import { SequencerView } from './components/SequencerView';
import { SynthView } from './components/SynthView';
import {
  BassStep,
  ChordSlot,
  ChordSynthParams,
  DrumTrackId,
  DrumVoiceParams,
  MasterFxParams,
  MixerChannel,
  PATTERN_SLOTS,
  PatternSlot,
  ScaleName,
  SynthParams,
  TaktPatch,
  TrackId,
  ViewTab,
} from './types/music';

const STORAGE_ACTIVE_KEY = 'takt_active_patch_v1';
const STORAGE_PRESETS_KEY = 'takt_user_presets_v1';

const NAV_TABS: { id: ViewTab; label: string }[] = [
  { id: 'sequencer', label: 'Sequencer' },
  { id: 'synth', label: 'Synth' },
  { id: 'chords', label: 'Chords' },
  { id: 'mixer', label: 'Mixer' },
];

const KEY_TO_SEMITONE: Record<string, number> = {
  a: 0,
  w: 1,
  s: 2,
  e: 3,
  d: 4,
  f: 5,
  t: 6,
  g: 7,
  y: 8,
  h: 9,
  u: 10,
  j: 11,
  k: 12,
};

function loadInitialPatch(): TaktPatch {
  try {
    const raw = localStorage.getItem(STORAGE_ACTIVE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as TaktPatch;
      if (parsed && parsed.patterns && parsed.drumParams && parsed.synthParams && parsed.chordSlots) {
        return parsed;
      }
    }
  } catch {
    // Ignore storage issues
  }
  return clonePatch(FACTORY_PRESETS[0]);
}

function loadUserPresets(): TaktPatch[] {
  try {
    const raw = localStorage.getItem(STORAGE_PRESETS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as TaktPatch[];
      if (Array.isArray(parsed)) return parsed;
    }
  } catch {
    // Ignore storage issues
  }
  return [];
}

export default function App() {
  const [patch, setPatch] = useState<TaktPatch>(() => loadInitialPatch());
  const [userPresets, setUserPresets] = useState<TaktPatch[]>(() => loadUserPresets());
  const [activeTab, setActiveTab] = useState<ViewTab>('sequencer');
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentStep, setCurrentStep] = useState(-1);
  const [playingSlot, setPlayingSlot] = useState<PatternSlot>(() => patch.activeSlot);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [history, setHistory] = useState<TaktPatch[]>([]);
  const [notice, setNotice] = useState<string | null>(null);

  const engineRef = useRef<AudioEngine | null>(null);
  if (!engineRef.current) {
    engineRef.current = new AudioEngine(patch);
  }
  const engine = engineRef.current;

  const tapTimesRef = useRef<number[]>([]);
  const prevMasterVolRef = useRef<number>(patch.fx.masterVolume || 0.82);

  // Sync patch to audio engine & localStorage
  useEffect(() => {
    engine.setPatch(patch);
    try {
      localStorage.setItem(STORAGE_ACTIVE_KEY, JSON.stringify(patch));
    } catch {
      // Ignore quota errors
    }
  }, [patch, engine]);

  useEffect(() => {
    const unsub = engine.subscribeStep((step, slot) => {
      setCurrentStep(step);
      setPlayingSlot(slot);
    });
    return () => {
      unsub();
    };
  }, [engine]);

  useEffect(() => {
    return () => {
      engine.dispose();
    };
  }, [engine]);

  const showNotice = useCallback((msg: string) => {
    setNotice(msg);
    window.setTimeout(() => {
      setNotice((prev) => (prev === msg ? null : prev));
    }, 1800);
  }, []);

  const mutatePatch = useCallback((updater: (draft: TaktPatch) => void, recordUndo = true) => {
    setPatch((prev) => {
      if (recordUndo) {
        setHistory((h) => [...h.slice(-24), clonePatch(prev)]);
      }
      const next = clonePatch(prev);
      updater(next);
      return next;
    });
  }, []);

  const handleUndo = useCallback(() => {
    setHistory((prev) => {
      if (prev.length === 0) return prev;
      const last = prev[prev.length - 1];
      setPatch(last);
      return prev.slice(0, -1);
    });
  }, []);

  const togglePlay = useCallback(() => {
    if (engine.getIsPlaying()) {
      engine.stop();
      setIsPlaying(false);
    } else {
      engine.start();
      setIsPlaying(true);
    }
  }, [engine]);

  const handleSelectSlot = useCallback(
    (slot: PatternSlot) => {
      mutatePatch((d) => {
        d.activeSlot = slot;
      }, false);
      setPlayingSlot(slot);
      if (isPlaying && !patch.chainMode) {
        engine.setCurrentSlotImmediate(slot);
      }
    },
    [mutatePatch, isPlaying, patch.chainMode, engine]
  );

  // Global keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

      if (e.code === 'Space') {
        e.preventDefault();
        togglePlay();
        return;
      }

      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        handleUndo();
        return;
      }

      if (e.key === '1' || e.key === '2' || e.key === '3' || e.key === '4') {
        const slot = PATTERN_SLOTS[Number(e.key) - 1];
        handleSelectSlot(slot);
        return;
      }

      if (e.key.toLowerCase() === 'm') {
        setPatch((prev) => {
          const next = clonePatch(prev);
          if (next.fx.masterVolume > 0.01) {
            prevMasterVolRef.current = next.fx.masterVolume;
            next.fx.masterVolume = 0;
          } else {
            next.fx.masterVolume = prevMasterVolRef.current || 0.82;
          }
          return next;
        });
        return;
      }

      const semi = KEY_TO_SEMITONE[e.key.toLowerCase()];
      if (semi !== undefined && !e.repeat && !e.metaKey && !e.ctrlKey) {
        const midi = 36 + patch.keyRoot + semi;
        engine.triggerBass(midi, undefined, 0.34, 0.86, false);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [togglePlay, handleUndo, handleSelectSlot, engine, patch.keyRoot]);

  const handleTapTempo = () => {
    const now = performance.now();
    const recent = tapTimesRef.current.filter((t) => now - t < 2400);
    recent.push(now);
    tapTimesRef.current = recent;
    if (recent.length >= 2) {
      const intervals = [];
      for (let i = 1; i < recent.length; i++) {
        intervals.push(recent[i] - recent[i - 1]);
      }
      const avg = intervals.reduce((a, b) => a + b, 0) / intervals.length;
      const nextBpm = Math.max(60, Math.min(180, Math.round(60000 / avg)));
      mutatePatch((d) => {
        d.bpm = nextBpm;
      }, false);
    }
  };

  const handleCopyPattern = () => {
    const idx = PATTERN_SLOTS.indexOf(patch.activeSlot);
    const target = PATTERN_SLOTS[(idx + 1) % PATTERN_SLOTS.length];
    mutatePatch((d) => {
      d.patterns[target] = JSON.parse(JSON.stringify(d.patterns[d.activeSlot]));
      d.activeSlot = target;
    });
    setPlayingSlot(target);
    showNotice(`Copied ${patch.activeSlot} to ${target}`);
  };

  const handleClearPattern = () => {
    mutatePatch((d) => {
      d.patterns[d.activeSlot] = createEmptyPattern(36 + d.keyRoot);
    });
    showNotice(`Cleared pattern ${patch.activeSlot}`);
  };

  const handleSaveUserPreset = (name: string) => {
    const saved: TaktPatch = {
      ...clonePatch(patch),
      id: `user-${Date.now()}`,
      name,
      isFactory: false,
      updatedAt: Date.now(),
    };
    const nextList = [saved, ...userPresets];
    setUserPresets(nextList);
    setPatch(saved);
    try {
      localStorage.setItem(STORAGE_PRESETS_KEY, JSON.stringify(nextList));
    } catch {
      // Ignore storage error
    }
    showNotice(`Saved "${name}"`);
  };

  const handleDeleteUserPreset = (id: string) => {
    const nextList = userPresets.filter((p) => p.id !== id);
    setUserPresets(nextList);
    try {
      localStorage.setItem(STORAGE_PRESETS_KEY, JSON.stringify(nextList));
    } catch {
      // Ignore storage error
    }
  };

  const handleLoadPreset = (preset: TaktPatch) => {
    setHistory((h) => [...h.slice(-24), clonePatch(patch)]);
    const cloned = clonePatch(preset);
    setPatch(cloned);
    setPlayingSlot(cloned.activeSlot);
    if (isPlaying) {
      engine.setCurrentSlotImmediate(cloned.activeSlot);
    }
    showNotice(`Loaded "${cloned.name}"`);
  };

  const activePattern = patch.patterns[patch.activeSlot];

  return (
    <div className="min-h-screen bg-[#E8EBEF] text-[#15181C] flex flex-col">
      {/* Top Bar — Strict 3-Zone Contract */}
      <header className="w-full border-b border-[#D2D7DE] bg-[#F4F6F8]/95 backdrop-blur-xs sticky top-0 z-30">
        <div className="max-w-[1280px] mx-auto px-5 h-14 flex items-center justify-between gap-8">
          {/* Zone 1: Brand Wordmark */}
          <a
            href="#top"
            onClick={(e) => {
              e.preventDefault();
              setActiveTab('sequencer');
            }}
            className="font-display text-[21px] font-bold tracking-tight text-[#15181C] whitespace-nowrap shrink-0"
          >
            Takt
          </a>

          {/* Zone 2: Clean text navigation links */}
          <nav className="flex items-center gap-6 overflow-x-auto" aria-label="Instrument views">
            {NAV_TABS.map((tab) => {
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`relative py-1 text-[14px] font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    active ? 'text-[#15181C]' : 'text-[#646D78] hover:text-[#15181C]'
                  }`}
                >
                  {tab.label}
                  {active && (
                    <span className="absolute left-0 right-0 -bottom-[17px] h-[2px] bg-[#E04F26]" />
                  )}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: Single Primary Action */}
          <button
            type="button"
            onClick={() => setDrawerOpen(true)}
            className="px-4 py-1.5 rounded-md bg-[#1A1E24] text-white text-[13px] font-medium hover:bg-[#2C333C] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Presets
          </button>
        </div>
      </header>

      {/* Main Hardware Chassis */}
      <main id="top" className="flex-1 w-full max-w-[1280px] mx-auto px-4 sm:px-5 py-6 flex flex-col gap-4">
        <section
          aria-label="Takt Instrument Console"
          className="bg-[#F7F8F9] border border-[#CFD5DC] rounded-xl p-4 sm:p-6 flex flex-col gap-5 shadow-[0_1px_2px_rgba(0,0,0,0.04),0_8px_28px_rgba(21,24,28,0.05)]"
        >
          {/* Upper Deck: Transport + OLED Display + Pattern Bank */}
          <div className="grid grid-cols-1 lg:grid-cols-[auto_1fr_auto] gap-5 items-stretch pb-5 border-b border-[#DCE0E5]">
            {/* Transport & Tempo */}
            <div className="flex flex-wrap sm:flex-nowrap items-center gap-4">
              <button
                type="button"
                onClick={togglePlay}
                aria-label={isPlaying ? 'Stop playback' : 'Start playback'}
                className={`h-[76px] w-[76px] rounded-lg flex flex-col items-center justify-center gap-1 transition-all duration-100 cursor-pointer shrink-0 border ${
                  isPlaying
                    ? 'bg-[#E04F26] border-[#C4401B] text-white'
                    : 'bg-[#181C21] border-[#111316] text-white hover:bg-[#262C34]'
                }`}
              >
                {isPlaying ? (
                  <Square className="w-5 h-5 fill-current" />
                ) : (
                  <Play className="w-5 h-5 fill-current translate-x-[1px]" />
                )}
                <span className="font-mono text-[10px] font-semibold">
                  {isPlaying ? 'Stop' : 'Play'}
                </span>
              </button>

              <div className="flex flex-col justify-between gap-2 min-w-[152px]">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-medium text-[#6B737E]">Tempo</span>
                  <button
                    type="button"
                    onClick={handleTapTempo}
                    className="px-2 py-0.5 rounded bg-[#E6EAEE] hover:bg-[#D7DCE2] text-[10px] font-mono font-medium text-[#2A3038] transition-colors cursor-pointer"
                  >
                    Tap
                  </button>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      mutatePatch((d) => {
                        d.bpm = Math.max(60, d.bpm - 1);
                      }, false)
                    }
                    className="w-7 h-7 rounded border border-[#CFD5DC] bg-white hover:bg-[#ECEFF2] font-mono text-[14px] leading-none cursor-pointer"
                    aria-label="Decrease BPM"
                  >
                    −
                  </button>
                  <div className="flex-1 text-center font-mono text-[22px] font-semibold tabular-nums leading-none text-[#15181C]">
                    {patch.bpm}
                    <span className="text-[10px] font-normal text-[#7A838E] ml-1">BPM</span>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      mutatePatch((d) => {
                        d.bpm = Math.min(180, d.bpm + 1);
                      }, false)
                    }
                    className="w-7 h-7 rounded border border-[#CFD5DC] bg-white hover:bg-[#ECEFF2] font-mono text-[14px] leading-none cursor-pointer"
                    aria-label="Increase BPM"
                  >
                    +
                  </button>
                </div>

                <div className="flex items-center gap-2">
                  <span className="text-[11px] text-[#6B737E] w-10">Swing</span>
                  <input
                    type="range"
                    min={0}
                    max={60}
                    value={patch.swing}
                    onChange={(e) =>
                      mutatePatch((d) => {
                        d.swing = Number(e.target.value);
                      }, false)
                    }
                    className="takt-slider flex-1"
                    aria-label="Swing percentage"
                  />
                  <span className="font-mono text-[10px] tabular-nums text-[#525A64] w-7 text-right">
                    {patch.swing}%
                  </span>
                </div>
              </div>
            </div>

            {/* Integrated OLED Display */}
            <DisplayScreen
              engine={engine}
              patch={patch}
              isPlaying={isPlaying}
              currentStep={currentStep}
              playingSlot={playingSlot}
            />

            {/* Pattern Bank + Master Volume */}
            <div className="flex items-center justify-between lg:justify-end gap-5">
              <div className="flex flex-col justify-between gap-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-medium text-[#6B737E]">Pattern</span>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() =>
                        mutatePatch((d) => {
                          d.chainMode = !d.chainMode;
                        }, false)
                      }
                      title="Auto-chain patterns A → B → C → D"
                      aria-pressed={patch.chainMode}
                      className={`flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                        patch.chainMode
                          ? 'bg-[#E04F26] text-white'
                          : 'bg-[#E6EAEE] text-[#525A64] hover:bg-[#D7DCE2]'
                      }`}
                    >
                      <Repeat className="w-3 h-3" />
                      Chain
                    </button>
                  </div>
                </div>

                <div className="flex items-center gap-1">
                  {PATTERN_SLOTS.map((slot) => {
                    const isEditing = patch.activeSlot === slot;
                    const isSounding = isPlaying && playingSlot === slot;
                    return (
                      <button
                        key={slot}
                        type="button"
                        onClick={() => handleSelectSlot(slot)}
                        className={`relative w-10 h-10 rounded-md font-mono text-[13px] font-semibold transition-all cursor-pointer border ${
                          isEditing
                            ? 'bg-[#1A1E24] border-[#111418] text-white'
                            : 'bg-white border-[#CFD5DC] text-[#3B434E] hover:bg-[#ECEFF2]'
                        } ${isSounding && !isEditing ? 'ring-2 ring-[#E04F26]' : ''}`}
                      >
                        {slot}
                        {isSounding && (
                          <span className="absolute bottom-1 left-1/2 -translate-x-1/2 w-3 h-0.5 rounded-full bg-[#E04F26]" />
                        )}
                      </button>
                    );
                  })}
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={handleCopyPattern}
                    className="flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-medium text-[#4D555F] hover:bg-[#E6EAEE] transition-colors cursor-pointer whitespace-nowrap"
                    title="Duplicate current pattern to next slot"
                  >
                    <Copy className="w-3 h-3" />
                    Copy
                  </button>
                  <button
                    type="button"
                    onClick={handleClearPattern}
                    className="flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-medium text-[#4D555F] hover:bg-[#E6EAEE] transition-colors cursor-pointer whitespace-nowrap"
                    title="Clear current pattern"
                  >
                    <Trash2 className="w-3 h-3" />
                    Clear
                  </button>
                  <button
                    type="button"
                    onClick={handleUndo}
                    disabled={history.length === 0}
                    className="flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-medium text-[#4D555F] hover:bg-[#E6EAEE] disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer whitespace-nowrap"
                    title="Undo last edit"
                  >
                    <Undo2 className="w-3 h-3" />
                    Undo
                  </button>
                </div>
              </div>

              <div className="border-l border-[#DCE0E5] pl-4 flex items-center">
                <Knob
                  label="Master"
                  size={50}
                  value={patch.fx.masterVolume}
                  defaultValue={0.82}
                  accent={patch.fx.masterVolume > 0.01}
                  format={(v) => (v < 0.01 ? 'Mute' : `${Math.round(v * 100)}%`)}
                  onChange={(v) =>
                    mutatePatch((d) => {
                      d.fx.masterVolume = v;
                    }, false)
                  }
                />
              </div>
            </div>
          </div>

          {/* Active Workspace View */}
          {activeTab === 'sequencer' && (
            <SequencerView
              patch={patch}
              pattern={activePattern}
              currentStep={isPlaying && playingSlot === patch.activeSlot ? currentStep : -1}
              engine={engine}
              onToggleDrumStep={(track: DrumTrackId, step: number, accentOnly?: boolean) => {
                const current = patch.patterns[patch.activeSlot].drums[track][step];
                const willBeActive = accentOnly ? true : !current.active;
                const willBeAccent = accentOnly ? (current.active ? !current.accent : true) : false;
                if (willBeActive && !isPlaying) {
                  engine.triggerDrum(track, undefined, willBeAccent ? 1.0 : 0.72);
                }
                mutatePatch((d) => {
                  const s = d.patterns[d.activeSlot].drums[track][step];
                  s.active = willBeActive;
                  s.accent = willBeAccent;
                });
              }}
              onToggleBassStep={(step: number, accentOnly?: boolean) => {
                const current = patch.patterns[patch.activeSlot].bass[step];
                const willBeActive = accentOnly ? true : !current.active;
                const willBeAccent = accentOnly ? (current.active ? !current.accent : true) : current.accent;
                if (willBeActive && !isPlaying) {
                  engine.triggerBass(current.midi, undefined, 0.24, willBeAccent ? 1.0 : 0.75, current.slide);
                }
                mutatePatch((d) => {
                  const s = d.patterns[d.activeSlot].bass[step];
                  s.active = willBeActive;
                  s.accent = willBeAccent;
                });
              }}
              onToggleChordStep={(step: number, cycleSlot?: boolean) => {
                const current = patch.patterns[patch.activeSlot].chords[step];
                const willBeActive = cycleSlot ? true : !current.active;
                const nextSlot = cycleSlot ? (current.active ? (current.slot + 1) % 4 : 0) : current.slot;
                if (willBeActive && !isPlaying) {
                  engine.triggerChord(patch.chordSlots[nextSlot], undefined, 0.85, 0.75);
                }
                mutatePatch((d) => {
                  const s = d.patterns[d.activeSlot].chords[step];
                  s.active = willBeActive;
                  s.slot = nextSlot;
                });
              }}
              onToggleMute={(track: TrackId) =>
                mutatePatch((d) => {
                  d.mixer[track].mute = !d.mixer[track].mute;
                }, false)
              }
              onToggleSolo={(track: TrackId) =>
                mutatePatch((d) => {
                  d.mixer[track].solo = !d.mixer[track].solo;
                }, false)
              }
              onUpdateDrumParam={(track: DrumTrackId, key: keyof DrumVoiceParams, value: number) =>
                mutatePatch((d) => {
                  d.drumParams[track][key] = value;
                }, false)
              }
              onApplyEuclidean={(track: DrumTrackId, pulses: number, rotation: number) => {
                const hits = generateEuclidean(16, pulses, rotation);
                mutatePatch((d) => {
                  d.patterns[d.activeSlot].drums[track] = hits.map((active, i) => ({
                    active,
                    accent: active && i % 4 === 0,
                  }));
                });
              }}
              onClearTrack={(track: TrackId) => {
                mutatePatch((d) => {
                  const pat = d.patterns[d.activeSlot];
                  if (track === 'bass') {
                    pat.bass.forEach((s) => (s.active = false));
                  } else if (track === 'chord') {
                    pat.chords.forEach((s) => (s.active = false));
                  } else {
                    pat.drums[track].forEach((s) => {
                      s.active = false;
                      s.accent = false;
                    });
                  }
                });
              }}
              onRandomizeTrack={(track: TrackId) => {
                mutatePatch((d) => {
                  if (track === 'bass' || track === 'chord') return;
                  const density = track === 'kick' ? 0.28 : track === 'chh' ? 0.65 : track === 'perc' ? 0.3 : 0.2;
                  d.patterns[d.activeSlot].drums[track] = Array.from({ length: 16 }, (_, i) => {
                    const active = track === 'kick' && i % 4 === 0 ? Math.random() > 0.2 : Math.random() < density;
                    return { active, accent: active && Math.random() < 0.3 };
                  });
                });
              }}
            />
          )}

          {activeTab === 'synth' && (
            <SynthView
              patch={patch}
              pattern={activePattern}
              currentStep={isPlaying && playingSlot === patch.activeSlot ? currentStep : -1}
              engine={engine}
              onUpdateSynthParam={<K extends keyof SynthParams>(key: K, value: SynthParams[K]) =>
                mutatePatch((d) => {
                  d.synthParams[key] = value;
                }, false)
              }
              onUpdateBassStep={(step: number, update: Partial<BassStep>) =>
                mutatePatch((d) => {
                  d.patterns[d.activeSlot].bass[step] = {
                    ...d.patterns[d.activeSlot].bass[step],
                    ...update,
                  };
                })
              }
              onRandomizeBass={() => {
                const pool = getScaleMidiList(patch.keyRoot, patch.scale, 28, 48);
                mutatePatch((d) => {
                  d.patterns[d.activeSlot].bass = Array.from({ length: 16 }, (_, i) => {
                    const active = i % 4 === 0 ? Math.random() > 0.2 : Math.random() < 0.42;
                    const midi = pool[Math.floor(Math.random() * pool.length)] ?? 36;
                    return {
                      active,
                      midi,
                      accent: active && Math.random() < 0.35,
                      slide: active && Math.random() < 0.25,
                    };
                  });
                });
              }}
              onClearBass={() =>
                mutatePatch((d) => {
                  d.patterns[d.activeSlot].bass.forEach((s) => {
                    s.active = false;
                    s.accent = false;
                    s.slide = false;
                  });
                })
              }
              onUpdateKeyScale={(keyRoot: number, scale: ScaleName) =>
                mutatePatch((d) => {
                  d.keyRoot = keyRoot;
                  d.scale = scale;
                })
              }
            />
          )}

          {activeTab === 'chords' && (
            <ChordsView
              patch={patch}
              pattern={activePattern}
              currentStep={isPlaying && playingSlot === patch.activeSlot ? currentStep : -1}
              engine={engine}
              onUpdateChordSlot={(index: number, update: Partial<ChordSlot>) =>
                mutatePatch((d) => {
                  d.chordSlots[index] = { ...d.chordSlots[index], ...update };
                })
              }
              onUpdateChordParam={<K extends keyof ChordSynthParams>(key: K, value: ChordSynthParams[K]) =>
                mutatePatch((d) => {
                  d.chordParams[key] = value;
                }, false)
              }
              onSetChordStep={(step: number, slot: number | null) =>
                mutatePatch((d) => {
                  if (slot === null) {
                    d.patterns[d.activeSlot].chords[step].active = false;
                  } else {
                    d.patterns[d.activeSlot].chords[step] = {
                      active: true,
                      slot,
                      accent: step === 0,
                    };
                    if (!isPlaying) {
                      engine.triggerChord(d.chordSlots[slot], undefined, 0.9, 0.8);
                    }
                  }
                })
              }
            />
          )}

          {activeTab === 'mixer' && (
            <MixerView
              patch={patch}
              engine={engine}
              onUpdateMixer={(track: TrackId, update: Partial<MixerChannel>) =>
                mutatePatch((d) => {
                  d.mixer[track] = { ...d.mixer[track], ...update };
                }, false)
              }
              onUpdateFx={<K extends keyof MasterFxParams>(key: K, value: MasterFxParams[K]) =>
                mutatePatch((d) => {
                  d.fx[key] = value;
                }, false)
              }
            />
          )}
        </section>

        {/* Quiet Footer Legend */}
        <footer className="flex flex-wrap items-center justify-between gap-3 px-1 text-[12px] text-[#69727D]">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-[11px]">
            <span>Space Play/Stop</span>
            <span aria-hidden="true">·</span>
            <span>1–4 Pattern A–D</span>
            <span aria-hidden="true">·</span>
            <span>A–K Play Synth</span>
            <span aria-hidden="true">·</span>
            <span>M Mute</span>
            <span aria-hidden="true">·</span>
            <span>Ctrl+Z Undo</span>
          </div>
          <div className="text-[12px] min-h-[18px]">
            {notice ? (
              <span className="text-[#E04F26] font-medium">{notice}</span>
            ) : (
              <span>Synthesized locally via Web Audio · Auto-saved</span>
            )}
          </div>
        </footer>
      </main>

      <PresetDrawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        currentPatch={patch}
        factoryPresets={FACTORY_PRESETS}
        userPresets={userPresets}
        onLoadPreset={handleLoadPreset}
        onSaveUserPreset={handleSaveUserPreset}
        onDeleteUserPreset={handleDeleteUserPreset}
        onImportPatch={(p) => handleLoadPreset(p)}
      />
    </div>
  );
}
