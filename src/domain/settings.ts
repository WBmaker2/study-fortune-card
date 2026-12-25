import { DEFAULT_SETTINGS } from "./types";
import type { Settings } from "./types";

/** 저장된 설정을 검증하고 기본값으로 채운다. */
export function sanitizeSettings(raw: unknown): Settings {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return { ...DEFAULT_SETTINGS };
  const value = raw as Record<string, unknown>;
  return {
    theme: value.theme === "night" ? "night" : "paper",
    fontSize: value.fontSize === "lg" ? "lg" : "md",
    reducedMotion: value.reducedMotion === true,
  };
}
