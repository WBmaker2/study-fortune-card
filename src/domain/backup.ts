import { sanitizeCollection } from "./collection";
import { daysBetween, isValidDateString } from "./date";
import { sanitizeDeck, sanitizeDraws } from "./deck";
import { sanitizeIntentions } from "./intention";
import { sanitizeSettings } from "./settings";
import type {
  CardPack,
  DeckState,
  DrawMap,
  IntentionsMap,
  Settings,
} from "./types";

/** 한 카드 팩의 기록 한 묶음 */
export interface PackSlice {
  deck: DeckState | null;
  draws: DrawMap;
  collection: string[];
  intentions: IntentionsMap;
}

export interface LastDraw {
  date: string;
  packId: string;
}

/** 지금 고른 팩 + 나머지 팩의 저장 상태 + 마지막으로 카드를 뽑은 날짜/팩 */
export interface PacksMeta {
  active: string;
  lastDraw: LastDraw | null;
  saved: Record<string, PackSlice>;
}

export function emptyPackSlice(): PackSlice {
  return { deck: null, draws: {}, collection: [], intentions: {} };
}

/** 저장된 팩 기록을 그 팩의 카드 목록 기준으로 검증·정리한다. */
export function sanitizePackSlice(raw: unknown, pack: CardPack, today: string): PackSlice {
  const data =
    raw && typeof raw === "object" && !Array.isArray(raw)
      ? (raw as Record<string, unknown>)
      : {};
  const validIds = new Set(pack.cards.map((card) => card.id));
  return {
    deck: sanitizeDeck(data.deck, pack.cards),
    draws: sanitizeDraws(data.draws, validIds, today),
    collection: sanitizeCollection(data.collection, validIds),
    intentions: sanitizeIntentions(data.intentions, today, validIds),
  };
}

function sanitizeLastDraw(raw: unknown, packIds: ReadonlySet<string>, today: string): LastDraw | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const value = raw as Record<string, unknown>;
  if (!isValidDateString(value.date)) return null;
  if (typeof value.packId !== "string" || !packIds.has(value.packId)) return null;
  // 오늘 또는 어제 뽑은 기록만 의미가 있다. (그보다 오래되면 하루 한 장 잠금과 무관)
  if (daysBetween(value.date, today) > 1) return null;
  return { date: value.date, packId: value.packId };
}

/** 저장된 팩 메타(활성 팩·마지막 뽑기·다른 팩 기록)를 검증한다. */
export function sanitizePacksMeta(
  raw: unknown,
  packs: readonly CardPack[],
  today: string,
): PacksMeta {
  const packMap = new Map(packs.map((pack) => [pack.id, pack] as const));
  const fallbackActive = packs[0]?.id ?? "base";
  const data =
    raw && typeof raw === "object" && !Array.isArray(raw)
      ? (raw as Record<string, unknown>)
      : {};
  const active =
    typeof data.active === "string" && packMap.has(data.active) ? data.active : fallbackActive;

  const saved: Record<string, PackSlice> = {};
  if (data.saved && typeof data.saved === "object" && !Array.isArray(data.saved)) {
    for (const [id, slice] of Object.entries(data.saved as Record<string, unknown>)) {
      if (id === active) continue;
      const pack = packMap.get(id);
      if (!pack) continue;
      saved[id] = sanitizePackSlice(slice, pack, today);
    }
  }

  return {
    active,
    lastDraw: sanitizeLastDraw(data.lastDraw, new Set(packMap.keys()), today),
    saved,
  };
}

/* ------------------------------- 백업 파일 ------------------------------- */

export const BACKUP_APP = "study-fortune-card";
export const BACKUP_SCHEMA_VERSION = 2;

export interface BackupFile {
  app: typeof BACKUP_APP;
  schemaVersion: typeof BACKUP_SCHEMA_VERSION;
  exportedOn: string;
  activePackId: string;
  packs: Record<string, PackSlice>;
  lastDraw: LastDraw | null;
  settings: Settings;
}

export interface BackupSummary {
  activePackTitle: string;
  packCount: number;
  totalCards: number;
  totalDraws: number;
  totalIntentions: number;
}

export type ParseBackupResult =
  | { ok: true; backup: BackupFile; summary: BackupSummary }
  | { ok: false; errors: string[] };

export function backupFilename(date: string): string {
  return `study-fortune-backup_${date.replaceAll("-", "")}.json`;
}

export function createBackup(input: {
  activePackId: string;
  activeSlice: PackSlice;
  packsMeta: PacksMeta;
  settings: Settings;
  exportedOn: string;
}): BackupFile {
  return {
    app: BACKUP_APP,
    schemaVersion: BACKUP_SCHEMA_VERSION,
    exportedOn: input.exportedOn,
    activePackId: input.activePackId,
    packs: { ...input.packsMeta.saved, [input.activePackId]: input.activeSlice },
    lastDraw: input.packsMeta.lastDraw,
    settings: input.settings,
  };
}

/**
 * 백업 JSON을 검증한다. 모르는 팩·카드 ID는 버리고, 날짜·개수·설정을 다시 정리한다.
 * 어떤 값이 들어와도 예외를 던지지 않고 결과 객체로 돌려준다.
 */
export function parseBackup(
  raw: unknown,
  packs: readonly CardPack[],
  today: string,
): ParseBackupResult {
  const errors: string[] = [];
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return { ok: false, errors: ["백업 파일이 JSON 객체가 아니에요."] };
  }
  const data = raw as Record<string, unknown>;
  if (data.app !== BACKUP_APP) {
    errors.push("오늘의 공부 운세 카드 백업 파일이 아니에요.");
  }
  if (data.schemaVersion !== BACKUP_SCHEMA_VERSION) {
    errors.push(`지원하지 않는 백업 형식이에요 (schemaVersion ${String(data.schemaVersion)}).`);
  }
  if (errors.length > 0) return { ok: false, errors };

  const packMap = new Map(packs.map((pack) => [pack.id, pack] as const));
  const activePackId =
    typeof data.activePackId === "string" && packMap.has(data.activePackId)
      ? data.activePackId
      : packs[0].id;

  if (!data.packs || typeof data.packs !== "object" || Array.isArray(data.packs)) {
    return { ok: false, errors: ["백업 파일에 카드 기록(packs)이 없어요."] };
  }

  const rawPacks = data.packs as Record<string, unknown>;
  const sanitized: Record<string, PackSlice> = {};
  for (const pack of packs) {
    if (pack.id in rawPacks) {
      sanitized[pack.id] = sanitizePackSlice(rawPacks[pack.id], pack, today);
    }
  }
  if (Object.keys(sanitized).length === 0) {
    return { ok: false, errors: ["백업 파일에서 읽을 수 있는 카드 기록을 찾지 못했어요."] };
  }
  if (!sanitized[activePackId]) sanitized[activePackId] = emptyPackSlice();

  const lastDraw = sanitizeLastDraw(data.lastDraw, new Set(packMap.keys()), today);
  const settings = sanitizeSettings(data.settings);
  const exportedOn = isValidDateString(data.exportedOn) ? data.exportedOn : today;

  let totalCards = 0;
  let totalDraws = 0;
  let totalIntentions = 0;
  for (const slice of Object.values(sanitized)) {
    totalCards += slice.collection.length;
    totalDraws += Object.keys(slice.draws).length;
    totalIntentions += Object.keys(slice.intentions).length;
  }

  const backup: BackupFile = {
    app: BACKUP_APP,
    schemaVersion: BACKUP_SCHEMA_VERSION,
    exportedOn,
    activePackId,
    packs: sanitized,
    lastDraw,
    settings,
  };
  return {
    ok: true,
    backup,
    summary: {
      activePackTitle: packMap.get(activePackId)?.title ?? activePackId,
      packCount: Object.keys(sanitized).length,
      totalCards,
      totalDraws,
      totalIntentions,
    },
  };
}
