import React, { useEffect, useRef, useState } from 'react';
import { Download, Save, Trash2, Upload, X } from 'lucide-react';
import { NOTE_NAMES, SCALE_LABELS } from '../audio/musicTheory';
import { TaktPatch } from '../types/music';

interface PresetDrawerProps {
  open: boolean;
  onClose: () => void;
  currentPatch: TaktPatch;
  factoryPresets: TaktPatch[];
  userPresets: TaktPatch[];
  onLoadPreset: (patch: TaktPatch) => void;
  onSaveUserPreset: (name: string) => void;
  onDeleteUserPreset: (id: string) => void;
  onImportPatch: (patch: TaktPatch) => void;
}

export const PresetDrawer: React.FC<PresetDrawerProps> = ({
  open,
  onClose,
  currentPatch,
  factoryPresets,
  userPresets,
  onLoadPreset,
  onSaveUserPreset,
  onDeleteUserPreset,
  onImportPatch,
}) => {
  const [saveName, setSaveName] = useState(currentPatch.name);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (open) {
      setSaveName(currentPatch.name);
      setErrorMsg(null);
    }
  }, [open, currentPatch.name]);

  if (!open) return null;

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = saveName.trim();
    if (!trimmed) {
      setErrorMsg('Enter a name before saving.');
      return;
    }
    setErrorMsg(null);
    onSaveUserPreset(trimmed);
  };

  const handleExport = () => {
    const json = JSON.stringify(currentPatch, null, 2);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${currentPatch.name.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'takt-patch'}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const handleImportFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result)) as TaktPatch;
        if (!parsed || !parsed.patterns || !parsed.drumParams || !parsed.synthParams || !parsed.chordSlots) {
          setErrorMsg('This file is not a valid Takt patch.');
          return;
        }
        setErrorMsg(null);
        onImportPatch(parsed);
        onClose();
      } catch {
        setErrorMsg('Could not read JSON file.');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div
        className="absolute inset-0 bg-[#121518]/35 transition-opacity"
        onClick={onClose}
        aria-hidden="true"
      />
      <aside
        role="dialog"
        aria-modal="true"
        aria-label="Presets and Patches"
        className="relative w-full max-w-md bg-[#F7F8F9] h-full border-l border-[#CFD5DC] flex flex-col justify-between overflow-hidden"
      >
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#DCE0E5]">
          <h2 className="font-display text-[19px] font-semibold text-[#15181C]">Presets</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close presets"
            className="p-1.5 rounded-md text-[#525A64] hover:bg-[#E6EAEE] hover:text-[#15181C] transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-5 flex flex-col gap-6">
          {/* Save Current Patch */}
          <form onSubmit={handleSave} className="flex flex-col gap-2">
            <label htmlFor="preset-name" className="text-[12px] font-semibold text-[#1A1E24]">
              Save Current Session
            </label>
            <div className="flex items-center gap-2">
              <input
                id="preset-name"
                type="text"
                value={saveName}
                onChange={(e) => setSaveName(e.target.value)}
                placeholder="Patch name"
                className="flex-1 bg-white border border-[#CFD5DC] rounded-md px-3 py-2 text-[13px] text-[#15181C] focus:border-[#E04F26] outline-none"
              />
              <button
                type="submit"
                className="flex items-center gap-1.5 px-3.5 py-2 rounded-md bg-[#E04F26] text-white text-[12px] font-medium hover:bg-[#C9411C] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Save className="w-3.5 h-3.5" />
                Save
              </button>
            </div>
            {errorMsg && <p className="text-[12px] text-[#B91C1C]">{errorMsg}</p>}
          </form>

          {/* Factory Kits */}
          <div className="flex flex-col gap-2.5">
            <span className="text-[12px] font-semibold text-[#1A1E24]">Factory Sessions</span>
            <div className="flex flex-col divide-y divide-[#E1E5EA] border border-[#DCE0E5] rounded-lg bg-white overflow-hidden">
              {factoryPresets.map((preset) => {
                const isActive = currentPatch.name === preset.name && currentPatch.id === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => {
                      onLoadPreset(preset);
                      onClose();
                    }}
                    className={`w-full px-4 py-3 text-left flex items-center justify-between gap-3 transition-colors cursor-pointer ${
                      isActive ? 'bg-[#ECEFF2]' : 'hover:bg-[#F4F6F8]'
                    }`}
                  >
                    <div className="flex flex-col min-w-0">
                      <span className="text-[13px] font-semibold text-[#15181C] truncate">
                        {preset.name}
                      </span>
                      <span className="font-mono text-[11px] tabular-nums text-[#6B737E]">
                        {preset.bpm} BPM · {NOTE_NAMES[preset.keyRoot]} {SCALE_LABELS[preset.scale]} · {preset.swing}% swing
                      </span>
                    </div>
                    {isActive && (
                      <span className="text-[11px] font-medium text-[#E04F26] shrink-0">Loaded</span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Saved User Presets */}
          <div className="flex flex-col gap-2.5">
            <span className="text-[12px] font-semibold text-[#1A1E24]">Saved Locally</span>
            {userPresets.length === 0 ? (
              <p className="text-[12px] text-[#6B737E] border border-dashed border-[#CFD5DC] rounded-lg px-4 py-5 text-center">
                No saved patches yet. Save your current groove above to keep it in this browser.
              </p>
            ) : (
              <div className="flex flex-col divide-y divide-[#E1E5EA] border border-[#DCE0E5] rounded-lg bg-white overflow-hidden">
                {userPresets.map((preset) => (
                  <div
                    key={preset.id}
                    className="flex items-center justify-between gap-2 px-4 py-3 hover:bg-[#F4F6F8] transition-colors"
                  >
                    <button
                      type="button"
                      onClick={() => {
                        onLoadPreset(preset);
                        onClose();
                      }}
                      className="flex-1 text-left min-w-0 cursor-pointer"
                    >
                      <div className="text-[13px] font-semibold text-[#15181C] truncate">
                        {preset.name}
                      </div>
                      <div className="font-mono text-[11px] tabular-nums text-[#6B737E]">
                        {preset.bpm} BPM · {NOTE_NAMES[preset.keyRoot]} {SCALE_LABELS[preset.scale]}
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteUserPreset(preset.id)}
                      aria-label={`Delete ${preset.name}`}
                      className="p-1.5 rounded text-[#7A838E] hover:text-[#B91C1C] hover:bg-[#FEE2E2]/50 transition-colors cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Export / Import footer */}
        <div className="px-6 py-4 border-t border-[#DCE0E5] bg-[#F0F2F5] flex items-center gap-2.5">
          <button
            type="button"
            onClick={handleExport}
            className="flex-1 flex items-center justify-center gap-1.5 px-3 py-2 rounded-md border border-[#CFD5DC] bg-white text-[12px] font-medium text-[#1A1E24] hover:bg-[#E6EAEE] transition-colors cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            Export JSON
          </button>
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            className="flex-1 flex items-center justify-center gap-1.5 px-3 py-2 rounded-md border border-[#CFD5DC] bg-white text-[12px] font-medium text-[#1A1E24] hover:bg-[#E6EAEE] transition-colors cursor-pointer"
          >
            <Upload className="w-3.5 h-3.5" />
            Import JSON
          </button>
          <input
            ref={fileRef}
            type="file"
            accept="application/json"
            className="hidden"
            onChange={handleImportFile}
          />
        </div>
      </aside>
    </div>
  );
};
