/** Voice, language, hardware and speed controls. */

import type { Health, Device } from "../types";
import { Select } from "./ui";

interface Props {
  health: Health | null;
  language: string;
  languages: string[];
  voice: string;
  device: Device;
  speed: number;
  onLanguageChange: (language: string) => void;
  onVoiceChange: (voice: string) => void;
  onDeviceChange: (device: Device) => void;
  onSpeedChange: (speed: number) => void;
}

const DEVICE_LABELS: Record<string, string> = {
  cpu: "CPU",
  cuda: "NVIDIA GPU (CUDA)",
};

export default function SettingsPanel({
  health,
  language,
  languages,
  voice,
  device,
  speed,
  onLanguageChange,
  onVoiceChange,
  onDeviceChange,
  onSpeedChange,
}: Props) {
  const voices = health?.voices_for_language?.[language] ?? [];

  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
      <Select label="Language" value={language} onChange={(e) => onLanguageChange(e.target.value)}>
        {languages.map((name) => (
          <option key={name} value={name}>
            {name}
          </option>
        ))}
      </Select>

      <Select
        label="Voice"
        value={voice}
        onChange={(e) => onVoiceChange(e.target.value)}
        hint={voices.length ? `${voices.length} voices available for this language` : "No voices found"}
      >
        {voices.length === 0 && <option value="">—</option>}
        {voices.map((name) => (
          <option key={name} value={name}>
            {name}
          </option>
        ))}
      </Select>

      <Select
        label="Hardware"
        value={device}
        onChange={(e) => onDeviceChange(e.target.value as Device)}
        hint={
          health?.cuda_available
            ? "CUDA driver detected; GPU acceleration available"
            : "CPU inference (no CUDA detected)"
        }
      >
        {(health?.devices ?? ["cpu"]).map((d) => (
          <option key={d} value={d}>
            {DEVICE_LABELS[d] ?? d}
          </option>
        ))}
      </Select>

      <label className="block">
        <span className="mb-1.5 flex items-center justify-between text-xs font-medium text-zinc-400">
          <span>Speed</span>
          <span className="font-mono text-flame-400">{speed.toFixed(2)}x</span>
        </span>
        <input
          type="range"
          min="0.5"
          max="2"
          step="0.05"
          value={speed}
          onChange={(e) => onSpeedChange(Number(e.target.value))}
          className="w-full"
        />
        <span className="mt-1 flex justify-between text-[11px] text-zinc-600">
          <span>0.5x slow</span>
          <span>1.0x natural</span>
          <span>2.0x fast</span>
        </span>
      </label>
    </div>
  );
}
