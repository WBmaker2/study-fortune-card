import { isValidDateString } from "./date";
import type { ClassCounts } from "./types";

/** 날짜가 다르면 0으로 시작한다. */
export function normalizeClassCounts(
  counts: ClassCounts | null | undefined,
  today: string,
): ClassCounts {
  if (!counts || counts.date !== today) return { date: today, count: 0 };
  return { date: counts.date, count: counts.count };
}

/** 저장된 도전 카운트를 검증한다. 잘못되었으면 null. */
export function sanitizeClassCounts(raw: unknown): ClassCounts | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const value = raw as Record<string, unknown>;
  if (!isValidDateString(value.date)) return null;
  if (typeof value.count !== "number" || !Number.isInteger(value.count) || value.count < 0) {
    return null;
  }
  return { date: value.date, count: value.count };
}

/** 도전 인원을 delta만큼 바꾼다. 0 미만으로는 내려가지 않는다. */
export function stepClassCounts(
  counts: ClassCounts | null | undefined,
  delta: number,
  today: string,
): ClassCounts {
  const base = normalizeClassCounts(counts, today);
  const next = Math.max(0, Math.floor(base.count + delta));
  return { date: today, count: next };
}
