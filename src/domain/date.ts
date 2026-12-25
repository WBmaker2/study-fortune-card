const DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;
const DAY_MS = 86_400_000;

function pad2(value: number): string {
  return String(value).padStart(2, "0");
}

/** "YYYY-MM-DD" 형식이면서 실제 달력에 있는 날짜인지 검사한다. */
export function isValidDateString(value: unknown): value is string {
  if (typeof value !== "string") return false;
  const match = DATE_PATTERN.exec(value);
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
}

/** 기기의 로컬 날짜를 "YYYY-MM-DD"로 만든다. */
export function formatLocalDate(date: Date = new Date()): string {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}

function toUtcDate(date: string): Date {
  const [year, month, day] = date.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day));
}

function fromUtcDate(date: Date): string {
  return `${date.getUTCFullYear()}-${pad2(date.getUTCMonth() + 1)}-${pad2(date.getUTCDate())}`;
}

/** 달력 날짜 문자열에 일수를 더한다. (시간대·서머타임 영향 없음) */
export function addDays(date: string, days: number): string {
  const utc = toUtcDate(date);
  utc.setUTCDate(utc.getUTCDate() + days);
  return fromUtcDate(utc);
}

/** to - from (일). */
export function daysBetween(from: string, to: string): number {
  return Math.round((toUtcDate(to).getTime() - toUtcDate(from).getTime()) / DAY_MS);
}

/** "2026년 12월 25일 금요일" */
export function formatKoreanDate(date: string): string {
  return new Intl.DateTimeFormat("ko-KR", {
    timeZone: "UTC",
    year: "numeric",
    month: "long",
    day: "numeric",
    weekday: "long",
  }).format(toUtcDate(date));
}

/** "2026.12.25 FRI" */
export function formatFolioDate(date: string): string {
  const utc = toUtcDate(date);
  const weekday = ["SUN", "MON", "TUE", "WED", "THU", "FRI", "SAT"][utc.getUTCDay()];
  return `${utc.getUTCFullYear()}.${pad2(utc.getUTCMonth() + 1)}.${pad2(utc.getUTCDate())} ${weekday}`;
}

/** "12월 25일" */
export function formatShortKoreanDate(date: string): string {
  const utc = toUtcDate(date);
  return `${utc.getUTCMonth() + 1}월 ${utc.getUTCDate()}일`;
}
