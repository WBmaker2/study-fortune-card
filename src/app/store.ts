import { classCardForDate } from "../domain/class-card";
import {
  createBackup,
  emptyPackSlice,
  sanitizePackSlice,
  sanitizePacksMeta,
} from "../domain/backup";
import type { BackupFile, PackSlice, PacksMeta } from "../domain/backup";
import { createCardMap, validatePack } from "../domain/cards";
import { collectionCount, sanitizeCollection } from "../domain/collection";
import { normalizeClassCounts, sanitizeClassCounts, stepClassCounts } from "../domain/class-counts";
import { formatLocalDate } from "../domain/date";
import { drawForDate, newDeck, sanitizeDeck, sanitizeDraws, secureRandomInt } from "../domain/deck";
import type { Rng } from "../domain/deck";
import {
  answerRecall as applyRecallAnswer,
  getRecallCandidate,
  isPlanned,
  pruneIntentions,
  sanitizeIntentions,
  setIntention,
} from "../domain/intention";
import type { RecallCandidate } from "../domain/intention";
import { sanitizeSettings } from "../domain/settings";
import { DEFAULT_SETTINGS } from "../domain/types";
import type {
  CardPack,
  ClassCounts,
  DeckState,
  DrawMap,
  FortuneCard,
  IntentionsMap,
  PackKind,
  RecallAnswer,
  Settings,
} from "../domain/types";
import {
  getDefaultStorage,
  readJson,
  removeKey,
  STORAGE_KEYS,
  writeJson,
} from "../storage/local";
import type { StorageLike } from "../storage/local";

export interface AppState {
  /** 앱에 들어 있는 모든 카드 팩 */
  packs: CardPack[];
  /** 지금 고른 카드 팩 */
  pack: CardPack;
  /** 활성 팩·다른 팩 저장 상태·마지막 뽑기 */
  packsMeta: PacksMeta;
  /** 기기 로컬 날짜 "YYYY-MM-DD" */
  today: string;
  deck: DeckState | null;
  draws: DrawMap;
  collection: string[];
  intentions: IntentionsMap;
  classCounts: ClassCounts;
  settings: Settings;
  /** 방금 뽑아 카드 화면에서 한 번만 뒤집기 효과를 보여 주기 위한 표시 */
  justDrawn: { date: string; cardId: string } | null;
  /** 이번에 뽑은 카드로 팩의 모든 카드를 모았는지 (한 번만 축하 표시) */
  justCompleted: boolean;
  /** localStorage를 쓸 수 없거나 저장에 실패했는지 */
  persistError: boolean;
}

export type DrawOutcome =
  | { status: "drawn"; card: FortuneCard; alreadyDrawn: false; fresh: true; completed: boolean }
  | { status: "already"; card: FortuneCard; alreadyDrawn: true; fresh: false; completed: false }
  | {
      status: "blocked";
      card: null;
      alreadyDrawn: false;
      fresh: false;
      completed: false;
      blockedByPackId: string;
      blockedByPackTitle: string;
    };

export interface ResetOptions {
  /** 덱 순서·뽑은 기록·의향도 함께 지운다 */
  includeHistory: boolean;
  /** 설정도 기본값으로 되돌린다 */
  includeSettings: boolean;
}

export interface TodayBlock {
  packId: string;
  packTitle: string;
}

export interface PackSummary {
  id: string;
  title: string;
  description: string;
  kind: PackKind;
  total: number;
  owned: number;
  cycle: number;
  active: boolean;
  drawnToday: boolean;
}

export interface StoreDeps {
  /** 팩 하나만 쓰는 테스트·도구용 (기본 팩) */
  pack?: CardPack;
  /** 여러 카드 팩 (앱 본체) */
  packs?: CardPack[];
  /** undefined면 브라우저 localStorage, null이면 저장하지 않음 */
  storage?: StorageLike | null;
  now?: () => Date;
  rng?: Rng;
}

type PersistKey =
  | "packs"
  | "deck"
  | "draws"
  | "collection"
  | "intentions"
  | "classCounts"
  | "settings";

export interface Store {
  getState(): AppState;
  subscribe(listener: (state: AppState) => void): () => void;
  todayCard(): FortuneCard | undefined;
  isTodayPlanned(): boolean;
  getRecall(): RecallCandidate | null;
  getClassCard(): FortuneCard;
  getCard(cardId: string): FortuneCard | undefined;
  getPack(packId: string): CardPack | undefined;
  /** 오늘 카드를 다른 팩에서 이미 뽑아 이 팩에서는 뽑을 수 없을 때 */
  getTodayBlock(): TodayBlock | null;
  getPackSummaries(): PackSummary[];
  consumeJustDrawn(): { date: string; cardId: string } | null;
  consumeJustCompleted(): boolean;
  refreshDate(): boolean;
  drawToday(): DrawOutcome;
  toggleIntentionToday(): boolean | null;
  answerRecall(date: string, answer: RecallAnswer): boolean;
  stepClassCount(delta: number): number;
  resetClassCount(): number;
  updateSettings(patch: Partial<Settings>): void;
  switchPack(packId: string): boolean;
  resetRecords(options: ResetOptions): void;
  exportBackup(): BackupFile;
  importBackup(backup: BackupFile): void;
  reloadFromStorage(): void;
}

export function createStore(deps: StoreDeps): Store {
  const packs = deps.packs ?? (deps.pack ? [deps.pack] : []);
  if (packs.length === 0) throw new Error("createStore에는 pack 또는 packs가 필요합니다.");
  const packMap = new Map(packs.map((pack) => [pack.id, pack] as const));
  const storage = deps.storage === undefined ? getDefaultStorage() : deps.storage;
  const now = deps.now ?? (() => new Date());
  const rng = deps.rng ?? secureRandomInt;

  function sliceOf(state: AppState): PackSlice {
    return {
      deck: state.deck,
      draws: state.draws,
      collection: state.collection,
      intentions: state.intentions,
    };
  }

  function readStoredState(today: string) {
    const packsMeta = sanitizePacksMeta(readJson(storage, STORAGE_KEYS.packs), packs, today);
    const pack = packMap.get(packsMeta.active) ?? packs[0];
    const validIds = new Set(pack.cards.map((card) => card.id));
    const classCounts = normalizeClassCounts(
      sanitizeClassCounts(readJson(storage, STORAGE_KEYS.classCounts)),
      today,
    );
    return {
      pack,
      packsMeta: { ...packsMeta, active: pack.id },
      deck: sanitizeDeck(readJson(storage, STORAGE_KEYS.deck), pack.cards),
      draws: sanitizeDraws(readJson(storage, STORAGE_KEYS.draws), validIds, today),
      collection: sanitizeCollection(readJson(storage, STORAGE_KEYS.collection), validIds),
      intentions: sanitizeIntentions(readJson(storage, STORAGE_KEYS.intentions), today, validIds),
      classCounts,
      settings: sanitizeSettings(readJson(storage, STORAGE_KEYS.settings)),
    };
  }

  const initialToday = formatLocalDate(now());
  let state: AppState = {
    packs,
    ...readStoredState(initialToday),
    today: initialToday,
    justDrawn: null,
    justCompleted: false,
    persistError: false,
  };

  const listeners = new Set<(state: AppState) => void>();

  function emit(): void {
    for (const listener of [...listeners]) listener(state);
  }

  function persist(keys: readonly PersistKey[]): void {
    let ok = true;
    for (const key of keys) {
      if (key === "deck") {
        ok =
          (state.deck
            ? writeJson(storage, STORAGE_KEYS.deck, state.deck)
            : removeKey(storage, STORAGE_KEYS.deck)) && ok;
      } else if (key === "packs") {
        ok = writeJson(storage, STORAGE_KEYS.packs, state.packsMeta) && ok;
      } else {
        ok = writeJson(storage, STORAGE_KEYS[key], state[key]) && ok;
      }
    }
    if (!ok && !state.persistError) {
      state = { ...state, persistError: true };
    }
  }

  // 처음 읽을 때 검증·정리한 값과 기본값을 저장해 둔다. (카드팩에서 사라진 ID 정리 포함)
  persist(["packs", "deck", "draws", "collection", "intentions", "classCounts", "settings"]);
  if (storage === null) state = { ...state, persistError: true };

  function refreshDate(): boolean {
    const nextToday = formatLocalDate(now());
    if (nextToday === state.today) return false;
    const classCounts = normalizeClassCounts(state.classCounts, nextToday);
    state = { ...state, today: nextToday, classCounts };
    persist(["classCounts"]);
    emit();
    return true;
  }

  function todayCard(): FortuneCard | undefined {
    const id = state.draws[state.today];
    if (!id) return undefined;
    return state.pack.cards.find((card) => card.id === id);
  }

  function getTodayBlock(): TodayBlock | null {
    if (todayCard()) return null;
    const last = state.packsMeta.lastDraw;
    if (!last || last.date !== state.today || last.packId === state.pack.id) return null;
    const pack = packMap.get(last.packId);
    if (!pack) return null;
    const slice = state.packsMeta.saved[last.packId];
    const drawnId = slice?.draws[last.date];
    if (!drawnId || !pack.cards.some((card) => card.id === drawnId)) return null;
    return { packId: pack.id, packTitle: pack.title };
  }

  function drawToday(): DrawOutcome {
    refreshDate();
    const existing = todayCard();
    if (existing) {
      return { status: "already", card: existing, alreadyDrawn: true, fresh: false, completed: false };
    }
    const block = getTodayBlock();
    if (block) {
      return {
        status: "blocked",
        card: null,
        alreadyDrawn: false,
        fresh: false,
        completed: false,
        blockedByPackId: block.packId,
        blockedByPackTitle: block.packTitle,
      };
    }

    const deck = state.deck ?? newDeck(state.pack.cards, rng);
    const beforeCount = collectionCount(state.collection, state.pack.cards);
    const result = drawForDate(
      { deck, draws: state.draws, collection: state.collection },
      state.pack.cards,
      state.today,
      rng,
    );

    if (result.alreadyDrawn) {
      state = { ...state, deck: result.deck, draws: result.draws, collection: result.collection };
      persist(["deck", "draws", "collection"]);
      emit();
      return { status: "already", card: result.card, alreadyDrawn: true, fresh: false, completed: false };
    }

    const completed =
      beforeCount < state.pack.cards.length && result.collection.length >= state.pack.cards.length;
    const packsMeta: PacksMeta = {
      ...state.packsMeta,
      lastDraw: { date: state.today, packId: state.pack.id },
    };
    state = {
      ...state,
      deck: result.deck,
      draws: result.draws,
      collection: result.collection,
      packsMeta,
      justDrawn: { date: state.today, cardId: result.card.id },
      justCompleted: completed,
    };
    persist(["packs", "deck", "draws", "collection"]);
    emit();
    return { status: "drawn", card: result.card, alreadyDrawn: false, fresh: true, completed };
  }

  function isTodayPlanned(): boolean {
    const card = todayCard();
    return isPlanned(state.intentions, state.today, card?.id);
  }

  function toggleIntentionToday(): boolean | null {
    refreshDate();
    const card = todayCard();
    if (!card) return null;
    const planned = !isPlanned(state.intentions, state.today, card.id);
    const next = pruneIntentions(
      setIntention(state.intentions, state.today, card.id, planned),
      state.today,
    );
    state = { ...state, intentions: next };
    persist(["intentions"]);
    emit();
    return planned;
  }

  function getRecall(): RecallCandidate | null {
    const cardMap = createCardMap(state.pack.cards);
    return getRecallCandidate(state.intentions, state.today, (id) => cardMap.get(id));
  }

  function answerRecall(date: string, answer: RecallAnswer): boolean {
    refreshDate();
    const answered = applyRecallAnswer(state.intentions, date, answer, now().getTime());
    if (answered === state.intentions) return false;
    state = { ...state, intentions: pruneIntentions(answered, state.today) };
    persist(["intentions"]);
    emit();
    return true;
  }

  function getClassCard(): FortuneCard {
    return classCardForDate(state.pack.cards, state.today);
  }

  function stepClassCount(delta: number): number {
    refreshDate();
    const before = normalizeClassCounts(state.classCounts, state.today);
    const next = stepClassCounts(state.classCounts, delta, state.today);
    if (next.count === before.count && state.classCounts.date === next.date) {
      return next.count;
    }
    state = { ...state, classCounts: next };
    persist(["classCounts"]);
    emit();
    return next.count;
  }

  function resetClassCount(): number {
    refreshDate();
    if (state.classCounts.count === 0 && state.classCounts.date === state.today) return 0;
    state = { ...state, classCounts: { date: state.today, count: 0 } };
    persist(["classCounts"]);
    emit();
    return 0;
  }

  function updateSettings(patch: Partial<Settings>): void {
    const next = sanitizeSettings({ ...state.settings, ...patch });
    const current = state.settings;
    if (
      next.theme === current.theme &&
      next.fontSize === current.fontSize &&
      next.reducedMotion === current.reducedMotion
    ) {
      return;
    }
    state = { ...state, settings: next };
    persist(["settings"]);
    emit();
  }

  function switchPack(packId: string): boolean {
    if (packId === state.pack.id) return false;
    const target = packMap.get(packId);
    if (!target) return false;
    refreshDate();
    const rawTarget = state.packsMeta.saved[packId];
    const targetSlice = rawTarget ? sanitizePackSlice(rawTarget, target, state.today) : emptyPackSlice();
    const saved: Record<string, PackSlice> = {
      ...state.packsMeta.saved,
      [state.pack.id]: sliceOf(state),
    };
    delete saved[packId];
    const packsMeta: PacksMeta = { active: packId, lastDraw: state.packsMeta.lastDraw, saved };
    state = {
      ...state,
      pack: target,
      packsMeta,
      deck: targetSlice.deck,
      draws: targetSlice.draws,
      collection: targetSlice.collection,
      intentions: targetSlice.intentions,
      justDrawn: null,
      justCompleted: false,
    };
    persist(["packs", "deck", "draws", "collection", "intentions"]);
    emit();
    return true;
  }

  function resetRecords(options: ResetOptions): void {
    const saved: Record<string, PackSlice> = {};
    if (!options.includeHistory) {
      for (const [id, slice] of Object.entries(state.packsMeta.saved)) {
        saved[id] = { ...slice, collection: [], intentions: { ...slice.intentions } };
      }
    }
    const patch: Partial<AppState> = {
      collection: [],
      justDrawn: null,
      justCompleted: false,
      packsMeta: {
        active: state.pack.id,
        lastDraw: options.includeHistory ? null : state.packsMeta.lastDraw,
        saved,
      },
    };
    const keys: PersistKey[] = ["collection", "packs"];
    if (options.includeHistory) {
      // 모든 팩의 덱·기록·의향과 하루 한 장 잠금을 함께 지운다.
      patch.draws = {};
      patch.intentions = {};
      patch.deck = null;
      keys.push("deck", "draws", "intentions");
    }
    if (options.includeSettings) {
      patch.settings = { ...DEFAULT_SETTINGS };
      keys.push("settings");
    }
    state = { ...state, ...patch };
    persist(keys);
    emit();
  }

  function getPackSummaries(): PackSummary[] {
    return packs.map((pack) => {
      const slice = pack.id === state.pack.id ? sliceOf(state) : state.packsMeta.saved[pack.id];
      const safeSlice = slice ?? emptyPackSlice();
      return {
        id: pack.id,
        title: pack.title,
        description: pack.description,
        kind: pack.kind,
        total: pack.cards.length,
        owned: collectionCount(safeSlice.collection, pack.cards),
        cycle: safeSlice.deck?.cycle ?? 1,
        active: pack.id === state.pack.id,
        drawnToday: pack.cards.some((card) => card.id === safeSlice.draws[state.today]),
      };
    });
  }

  function exportBackup(): BackupFile {
    return createBackup({
      activePackId: state.pack.id,
      activeSlice: sliceOf(state),
      packsMeta: state.packsMeta,
      settings: state.settings,
      exportedOn: state.today,
    });
  }

  function importBackup(backup: BackupFile): void {
    const today = formatLocalDate(now());
    const activePack = packMap.get(backup.activePackId) ?? packs[0];
    const activeSlice = backup.packs[activePack.id]
      ? sanitizePackSlice(backup.packs[activePack.id], activePack, today)
      : emptyPackSlice();
    const saved: Record<string, PackSlice> = {};
    for (const [id, slice] of Object.entries(backup.packs)) {
      if (id === activePack.id) continue;
      const pack = packMap.get(id);
      if (!pack) continue;
      saved[id] = sanitizePackSlice(slice, pack, today);
    }
    const lastDraw =
      backup.lastDraw && packMap.has(backup.lastDraw.packId) ? backup.lastDraw : null;
    state = {
      ...state,
      today,
      pack: activePack,
      packsMeta: { active: activePack.id, lastDraw, saved },
      deck: activeSlice.deck,
      draws: activeSlice.draws,
      collection: activeSlice.collection,
      intentions: activeSlice.intentions,
      settings: sanitizeSettings(backup.settings),
      classCounts: normalizeClassCounts(state.classCounts, today),
      justDrawn: null,
      justCompleted: false,
    };
    persist(["packs", "deck", "draws", "collection", "intentions", "settings", "classCounts"]);
    emit();
  }

  function reloadFromStorage(): void {
    if (!storage) return;
    const today = formatLocalDate(now());
    state = {
      ...state,
      ...readStoredState(today),
      today,
      justDrawn: null,
      justCompleted: false,
    };
    emit();
  }

  function consumeJustDrawn(): { date: string; cardId: string } | null {
    const value = state.justDrawn;
    if (value) state = { ...state, justDrawn: null };
    return value;
  }

  function consumeJustCompleted(): boolean {
    const value = state.justCompleted;
    if (value) state = { ...state, justCompleted: false };
    return value;
  }

  return {
    getState: () => state,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    todayCard,
    isTodayPlanned,
    getRecall,
    getClassCard,
    getCard: (cardId) => state.pack.cards.find((card) => card.id === cardId),
    getPack: (packId) => packMap.get(packId),
    getTodayBlock,
    getPackSummaries,
    consumeJustDrawn,
    consumeJustCompleted,
    refreshDate,
    drawToday,
    toggleIntentionToday,
    answerRecall,
    stepClassCount,
    resetClassCount,
    updateSettings,
    switchPack,
    resetRecords,
    exportBackup,
    importBackup,
    reloadFromStorage,
  };
}

/** 모든 카드팩이 기본 형식 규칙을 통과하는지 앱 시작 시 확인한다. (금지어 검사는 테스트·스크립트에서) */
export function assertPackShape(packs: CardPack | CardPack[]): void {
  const list = Array.isArray(packs) ? packs : [packs];
  const ids = new Set<string>();
  for (const pack of list) {
    const errors = validatePack(pack, []);
    if (errors.length > 0) {
      throw new Error(`카드팩 "${pack?.id ?? "?"}" 형식이 올바르지 않습니다: ${errors[0]}`);
    }
    if (ids.has(pack.id)) throw new Error(`카드팩 id가 중복됩니다: ${pack.id}`);
    ids.add(pack.id);
  }
}
