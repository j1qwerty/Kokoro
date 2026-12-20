/** Shared API types, mirroring the FastAPI response models. */

export interface Health {
  status: string;
  version: string;
  model_dir: string;
  model_files_present: boolean;
  model_state: "uninitialized" | "loading" | "ready" | "error";
  model_message: string;
  cuda_available: boolean;
  devices: string[];
  sample_rate: number;
  voice_count: number;
  language_count: number;
  voices_for_language: Record<string, string[]>;
  server_time: string;
}

export interface Samples {
  quotes: string[];
  gatsby: string;
  frankenstein: string;
  emotional_prompts: Record<string, string>;
}

export interface TokenRow {
  text: string;
  phonemes: string;
}

export interface Run {
  id: number;
  prompt_key: string;
  prompt: string;
  voice: string;
  speed: number;
  device: string;
  file_path: string;
  filename: string;
  available: boolean;
  duration_s: number;
  size_bytes: number;
  created_at: string;
  audio_url: string;
  download_url: string;
  generation_time_s?: number;
  characters?: number;
}

export interface HistoryGroup {
  prompt_key: string;
  prompt: string;
  runs: number;
  voices: string[];
  first_at: string;
  last_at: string;
  files_available: boolean;
  files_missing: boolean;
  latest_id: number;
}

export interface HistoryStats {
  generations: number;
  unique_prompts: number;
  voices_used: number;
  total_duration_s: number;
  avg_duration_s: number;
}

export interface GenerateRequest {
  text: string;
  voice: string;
  speed: number;
  device: string;
}

export type Device = "cpu" | "cuda";

export interface Toast {
  id: number;
  kind: "success" | "error" | "info";
  message: string;
}
