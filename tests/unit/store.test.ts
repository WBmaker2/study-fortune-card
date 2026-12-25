import { describe, expect, it } from "vitest";
import cardsJson from "../../src/data/cards.json";
import { PACKS } from "../../src/data/packs";
import { parseBackup } from "../../src/domain/backup";
import { createStore } from "../../src/app/store";
import { DEFAULT_SETTINGS } from "../../src/domain/types";
import type { CardPack } from "../../src/domain/types";
import { MemoryStorage, STORAGE_KEYS } from "../../src/storage/local";

const pack = cardsJson as unknown as CardPack;

function makeClock(date: Date) {
  let current = date;
  return {
    now: () => new Date(current.getTime()),
    set(day: Date) {
      current = day;
    },
  };
}

function makeRng(seed = 1) {
  let state = seed >>> 0;
  return (max: number) => {
    state = (Math.imul(state, 1_664_525) + 1_013_904_223) >>> 0;
    return state % max;
  };
}

const DAY1 = new Date(2026, 11, 25, 9, 0, 0);
const DAY2 = new Date(2026, 11, 26, 9, 0, 0);

describe("앱 상태 저장·복원", () => {
  it("뽑은 카드·도감·덱을 저장하고 다시 열어도 같은 카드를 보여 준다", () => {
    const storage = new MemoryStorage();
    const clock = makeClock(DAY1);
    const store = createStore({ pack, storage, now: clock.now, rng: makeRng(5) });
    const first = store.drawToday();
    expect(first.fresh).toBe(true);
    expect(store.todayCard()?.id).toBe(first.card!.id);
    expect(storage.getItem(STORAGE_KEYS.draws)).toContain("2026-12-25");

    const reopened = createStore({ pack, storage, now: clock.now, rng: makeRng(999) });
    expect(reopened.todayCard()?.id).toBe(first.card!.id);
    expect(reopened.getState().collection).toEqual([first.card!.id]);
    expect(reopened.getState().draws["2026-12-25"]).toBe(first.card!.id);
    expect(reopened.drawToday()).toMatchObject({ alreadyDrawn: true, fresh: false, card: { id: first.card!.id } });
  });

  it("처음 읽을 때 카드팩에 없는 ID와 오래된 기록을 정리해 저장한다", () => {
    const storage = new MemoryStorage();
    storage.setItem(STORAGE_KEYS.draws, JSON.stringify({ "2026-12-25": "start-99", "2025-01-01": "start-01" }));
    storage.setItem(STORAGE_KEYS.collection, JSON.stringify(["start-99", "start-01", "start-01", 7]));
    storage.setItem(STORAGE_KEYS.intentions, JSON.stringify({ "2026-12-24": { cardId: "start-99", planned: true, answer: null } }));
    storage.setItem(STORAGE_KEYS.classCounts, JSON.stringify({ date: "2026-12-24", count: 8 }));
    storage.setItem(STORAGE_KEYS.settings, JSON.stringify({ theme: "neon", fontSize: "lg", reducedMotion: "yes" }));
    storage.setItem(STORAGE_KEYS.deck, "{broken");
    const clock = makeClock(DAY1);
    const store = createStore({ pack, storage, now: clock.now, rng: makeRng(5) });
    const state = store.getState();
    expect(state.draws).toEqual({});
    expect(state.collection).toEqual(["start-01"]);
    expect(state.intentions).toEqual({});
    expect(state.classCounts).toEqual({ date: "2026-12-25", count: 0 });
    expect(state.settings).toEqual({ theme: "paper", fontSize: "lg", reducedMotion: false });
    expect(state.deck).toBeNull();
    expect(state.persistError).toBe(false);
    expect(JSON.parse(storage.getItem(STORAGE_KEYS.collection) ?? "[]")).toEqual(["start-01"]);
    expect(JSON.parse(storage.getItem(STORAGE_KEYS.draws) ?? "{}")).toEqual({});
  });

  it("저장소를 쓸 수 없어도 앱은 메모리에서 동작하고 persistError를 알린다", () => {
    const store = createStore({ pack, storage: null, now: makeClock(DAY1).now, rng: makeRng(2) });
    expect(store.getState().persistError).toBe(true);
    const outcome = store.drawToday();
    expect(store.todayCard()?.id).toBe(outcome.card!.id);
    expect(store.toggleIntentionToday()).toBe(true);
    expect(store.isTodayPlanned()).toBe(true);
  });

  it("저장이 실패하면(용량 초과) persistError를 true로 바꾸고 계속 동작한다", () => {
    const storage = new MemoryStorage();
    const store = createStore({ pack, storage, now: makeClock(DAY1).now, rng: makeRng(2) });
    expect(store.getState().persistError).toBe(false);
    storage.failWrites = true;
    const outcome = store.drawToday();
    expect(store.getState().persistError).toBe(true);
    expect(store.todayCard()?.id).toBe(outcome.card!.id);
  });
});

describe("의향·회고·도전 카운트 흐름", () => {
  it("의향을 저장하고 다음 날 회고에 답하면 다시 묻지 않는다", () => {
    const storage = new MemoryStorage();
    const clock = makeClock(DAY1);
    const store = createStore({ pack, storage, now: clock.now, rng: makeRng(3) });
    const card = store.drawToday().card!;
    expect(store.toggleIntentionToday()).toBe(true);
    expect(store.isTodayPlanned()).toBe(true);
    expect(store.toggleIntentionToday()).toBe(false);
    expect(store.isTodayPlanned()).toBe(false);
    expect(store.toggleIntentionToday()).toBe(true);

    // 다음 날
    clock.set(DAY2);
    expect(store.refreshDate()).toBe(true);
    expect(store.getState().today).toBe("2026-12-26");
    expect(store.todayCard()).toBeUndefined();
    const recall = store.getRecall();
    expect(recall?.date).toBe("2026-12-25");
    expect(recall?.card.id).toBe(card.id);

    expect(store.answerRecall("2026-12-25", "done")).toBe(true);
    expect(store.getRecall()).toBeNull();
    expect(store.getState().intentions["2026-12-25"].answer).toBe("done");
    expect(store.answerRecall("2026-12-25", "skipped")).toBe(false);

    const reopened = createStore({ pack, storage, now: clock.now, rng: makeRng(4) });
    expect(reopened.getRecall()).toBeNull();
    expect(reopened.getState().intentions["2026-12-25"].answer).toBe("done");
  });

  it("어제 의향이 없으면 다음 날 회고가 뜨지 않는다", () => {
    const storage = new MemoryStorage();
    const clock = makeClock(DAY1);
    const store = createStore({ pack, storage, now: clock.now, rng: makeRng(3) });
    store.drawToday();
    clock.set(DAY2);
    store.refreshDate();
    expect(store.getRecall()).toBeNull();
  });

  it("도전 카운트는 날짜가 바뀌면 0으로 돌아간다", () => {
    const storage = new MemoryStorage();
    const clock = makeClock(DAY1);
    const store = createStore({ pack, storage, now: clock.now, rng: makeRng(3) });
    expect(store.stepClassCount(1)).toBe(1);
    expect(store.stepClassCount(1)).toBe(2);
    expect(store.stepClassCount(-1)).toBe(1);
    expect(store.stepClassCount(-5)).toBe(0);
    store.stepClassCount(1);
    store.stepClassCount(1);
    store.stepClassCount(1);
    expect(store.getState().classCounts).toEqual({ date: "2026-12-25", count: 3 });
    expect(JSON.parse(storage.getItem(STORAGE_KEYS.classCounts) ?? "{}")).toEqual({
      date: "2026-12-25",
      count: 3,
    });

    clock.set(DAY2);
    expect(store.refreshDate()).toBe(true);
    expect(store.getState().classCounts).toEqual({ date: "2026-12-26", count: 0 });
    expect(JSON.parse(storage.getItem(STORAGE_KEYS.classCounts) ?? "{}")).toEqual({
      date: "2026-12-26",
      count: 0,
    });
    expect(store.stepClassCount(-1)).toBe(0);
  });

  it("우리 반 카드는 개인 카드 뽑기와 무관하게 날짜로 정해진다", () => {
    const store = createStore({ pack, storage: new MemoryStorage(), now: makeClock(DAY1).now, rng: makeRng(3) });
    const before = store.getClassCard().id;
    expect(store.todayCard()).toBeUndefined();
    store.drawToday();
    expect(store.getClassCard().id).toBe(before);
  });
});

describe("설정과 초기화", () => {
  it("설정을 바꾸면 저장되고 다시 열어도 유지된다", () => {
    const storage = new MemoryStorage();
    const clock = makeClock(DAY1);
    const store = createStore({ pack, storage, now: clock.now, rng: makeRng(3) });
    store.updateSettings({ theme: "night", fontSize: "lg", reducedMotion: true });
    expect(store.getState().settings).toEqual({ theme: "night", fontSize: "lg", reducedMotion: true });
    const reopened = createStore({ pack, storage, now: clock.now, rng: makeRng(3) });
    expect(reopened.getState().settings).toEqual({ theme: "night", fontSize: "lg", reducedMotion: true });
    reopened.updateSettings({ theme: "paper" });
    expect(reopened.getState().settings.fontSize).toBe("lg");
  });

  it("도감만 초기화하면 뽑은 기록·의향·설정은 남는다", () => {
    const storage = new MemoryStorage();
    const clock = makeClock(DAY1);
    const store = createStore({ pack, storage, now: clock.now, rng: makeRng(3) });
    const card = store.drawToday().card!;
    store.drawToday();
    store.toggleIntentionToday();
    store.updateSettings({ theme: "night" });

    store.resetRecords({ includeHistory: false, includeSettings: false });
    const state = store.getState();
    expect(state.collection).toEqual([]);
    expect(state.draws["2026-12-25"]).toBe(card.id);
    expect(store.todayCard()?.id).toBe(card.id);
    expect(store.isTodayPlanned()).toBe(true);
    expect(state.settings.theme).toBe("night");
    expect(store.drawToday()).toMatchObject({ alreadyDrawn: true });

    const reopened = createStore({ pack, storage, now: clock.now, rng: makeRng(99) });
    expect(reopened.getState().collection).toEqual([]);
    expect(reopened.todayCard()?.id).toBe(card.id);
    expect(reopened.isTodayPlanned()).toBe(true);
    expect(reopened.getState().settings.theme).toBe("night");
  });

  it("기록과 설정까지 초기화하면 처음 상태처럼 다시 뽑을 수 있다", () => {
    const storage = new MemoryStorage();
    const clock = makeClock(DAY1);
    const store = createStore({ pack, storage, now: clock.now, rng: makeRng(3) });
    store.drawToday();
    store.toggleIntentionToday();
    store.updateSettings({ theme: "night", fontSize: "lg", reducedMotion: true });

    store.resetRecords({ includeHistory: true, includeSettings: true });
    const state = store.getState();
    expect(state.collection).toEqual([]);
    expect(state.draws).toEqual({});
    expect(state.intentions).toEqual({});
    expect(state.deck).toBeNull();
    expect(state.settings).toEqual(DEFAULT_SETTINGS);
    expect(state.justDrawn).toBeNull();
    expect(storage.getItem(STORAGE_KEYS.deck)).toBeNull();
    expect(JSON.parse(storage.getItem(STORAGE_KEYS.intentions) ?? "{}")).toEqual({});

    const reopened = createStore({ pack, storage, now: clock.now, rng: makeRng(77) });
    expect(reopened.todayCard()).toBeUndefined();
    expect(reopened.getState().collection).toEqual([]);
    expect(reopened.getState().settings).toEqual(DEFAULT_SETTINGS);
    expect(reopened.drawToday().fresh).toBe(true);
  });

  it("의향을 취소하면 다음 날 회고가 뜨지 않는다", () => {
    const storage = new MemoryStorage();
    const clock = makeClock(DAY1);
    const store = createStore({ pack, storage, now: clock.now, rng: makeRng(3) });
    store.drawToday();
    store.toggleIntentionToday();
    store.toggleIntentionToday();
    clock.set(DAY2);
    store.refreshDate();
    expect(store.getRecall()).toBeNull();
  });
});


describe("카드 팩·하루 한 장 잠금·백업·탭 동기화", () => {
  function newStore(storage: MemoryStorage, clock: ReturnType<typeof makeClock>, seed = 5) {
    return createStore({ packs: PACKS, storage, now: clock.now, rng: makeRng(seed) });
  }

  it("팩을 바꾸면 덱·도감·의향을 따로 관리하고 다시 돌아오면 이어서 쓴다", () => {
    const storage = new MemoryStorage();
    const clock = makeClock(DAY1);
    const store = newStore(storage, clock);
    const baseCard = store.drawToday().card!;
    expect(store.getState().pack.id).toBe("base");

    expect(store.switchPack("ghost")).toBe(false);
    expect(store.switchPack("base")).toBe(false);
    expect(store.switchPack("exam")).toBe(true);
    expect(store.getState().pack.id).toBe("exam");
    expect(store.getState().collection).toEqual([]);
    expect(store.todayCard()).toBeUndefined();
    expect(store.getPackSummaries().find((item) => item.id === "base")).toMatchObject({
      owned: 1,
      active: false,
      drawnToday: true,
    });
    expect(store.getPackSummaries().find((item) => item.id === "exam")).toMatchObject({
      owned: 0,
      active: true,
      total: 12,
    });

    expect(store.switchPack("base")).toBe(true);
    expect(store.todayCard()?.id).toBe(baseCard.id);
    expect(store.getState().collection).toEqual([baseCard.id]);

    const reopened = newStore(storage, clock, 99);
    expect(reopened.getState().pack.id).toBe("base");
    expect(reopened.todayCard()?.id).toBe(baseCard.id);
    reopened.switchPack("exam");
    expect(reopened.getState().collection).toEqual([]);
    reopened.switchPack("base");
    expect(reopened.todayCard()?.id).toBe(baseCard.id);
  });

  it("하루 한 장은 모든 팩을 합쳐서 지킨다", () => {
    const storage = new MemoryStorage();
    const clock = makeClock(DAY1);
    const store = newStore(storage, clock);
    const baseCard = store.drawToday().card!;
    store.switchPack("exam");
    expect(store.getTodayBlock()).toEqual({ packId: "base", packTitle: "기본 48장" });

    const blocked = store.drawToday();
    expect(blocked.status).toBe("blocked");
    expect(blocked.card).toBeNull();
    if (blocked.status === "blocked") expect(blocked.blockedByPackId).toBe("base");
    expect(store.getState().deck).toBeNull();
    expect(store.getState().collection).toEqual([]);
    expect(store.getState().packsMeta.lastDraw).toEqual({ date: "2026-12-25", packId: "base" });

    store.switchPack("base");
    expect(store.getTodayBlock()).toBeNull();
    expect(store.todayCard()?.id).toBe(baseCard.id);
  });

  it("다음 날 다른 팩에서 뽑으면 그 팩 카드가 저장되고 이전 팩은 잠긴다", () => {
    const storage = new MemoryStorage();
    const clock = makeClock(DAY1);
    const store = newStore(storage, clock);
    store.drawToday();
    store.switchPack("exam");
    clock.set(DAY2);
    expect(store.refreshDate()).toBe(true);
    expect(store.getTodayBlock()).toBeNull();

    const examOutcome = store.drawToday();
    expect(examOutcome.status).toBe("drawn");
    const examCard = examOutcome.card!;
    expect(store.getState().collection).toEqual([examCard.id]);

    store.switchPack("base");
    expect(store.getTodayBlock()).toEqual({ packId: "exam", packTitle: "시험 기간" });
    expect(store.drawToday().status).toBe("blocked");

    const reopened = newStore(storage, clock, 7);
    expect(reopened.getState().pack.id).toBe("base");
    expect(reopened.getTodayBlock()).toEqual({ packId: "exam", packTitle: "시험 기간" });
    reopened.switchPack("exam");
    expect(reopened.todayCard()?.id).toBe(examCard.id);
  });

  it("계절 팩 12장을 모두 모으면 완성 표시가 한 번만 선다", () => {
    const storage = new MemoryStorage();
    const clock = makeClock(DAY1);
    const store = newStore(storage, clock);
    store.switchPack("exam");

    const ids = new Set<string>();
    let completedOn = -1;
    for (let day = 0; day < 12; day += 1) {
      clock.set(new Date(2027, 0, 1 + day, 9, 0, 0));
      store.refreshDate();
      const outcome = store.drawToday();
      expect(outcome.status).toBe("drawn");
      ids.add(outcome.card!.id);
      const completed = store.consumeJustCompleted();
      expect(completed).toBe(outcome.completed);
      if (outcome.completed) completedOn = day;
    }
    expect(ids.size).toBe(12);
    expect(completedOn).toBe(11);
    expect(store.getState().collection).toHaveLength(12);
    expect(store.getState().deck?.nextIndex).toBe(12);

    clock.set(new Date(2027, 0, 13, 9, 0, 0));
    store.refreshDate();
    const next = store.drawToday();
    expect(next.status).toBe("drawn");
    expect(next.completed).toBe(false);
    expect(store.consumeJustCompleted()).toBe(false);
    expect(store.getState().deck?.cycle).toBe(2);
    expect(store.getState().deck?.nextIndex).toBe(1);
    expect(store.getState().collection).toHaveLength(12);
  });

  it("회고는 의향을 남긴 팩에서만 묻는다", () => {
    const storage = new MemoryStorage();
    const clock = makeClock(DAY1);
    const store = newStore(storage, clock);
    store.drawToday();
    store.toggleIntentionToday();
    store.switchPack("exam");

    clock.set(DAY2);
    store.refreshDate();
    expect(store.getRecall()).toBeNull();

    store.switchPack("base");
    const recall = store.getRecall();
    expect(recall?.date).toBe("2026-12-25");
    expect(store.getState().pack.id).toBe("base");
  });

  it("초기화는 모든 팩의 도감을 비우고, 기록까지 지우면 하루 한 장 잠금도 풀린다", () => {
    const storage = new MemoryStorage();
    const clock = makeClock(DAY1);
    const store = newStore(storage, clock);
    store.drawToday();
    clock.set(DAY2);
    store.refreshDate();
    store.switchPack("exam");
    const examCard = store.drawToday().card!;
    store.toggleIntentionToday();
    store.switchPack("base");
    expect(store.getTodayBlock()?.packId).toBe("exam");

    store.resetRecords({ includeHistory: false, includeSettings: false });
    expect(store.getState().collection).toEqual([]);
    expect(store.getTodayBlock()?.packId).toBe("exam");
    store.switchPack("exam");
    expect(store.getState().collection).toEqual([]);
    expect(store.todayCard()?.id).toBe(examCard.id);
    expect(store.isTodayPlanned()).toBe(true);

    store.resetRecords({ includeHistory: true, includeSettings: false });
    expect(store.getState().draws).toEqual({});
    expect(store.getState().intentions).toEqual({});
    expect(store.getState().deck).toBeNull();
    expect(store.getTodayBlock()).toBeNull();
    expect(store.getState().packsMeta.lastDraw).toBeNull();
    expect(store.getState().packsMeta.saved).toEqual({});

    const reopened = newStore(storage, clock, 3);
    expect(reopened.getState().pack.id).toBe("exam");
    expect(reopened.todayCard()).toBeUndefined();
    expect(reopened.drawToday().status).toBe("drawn");
  });

  it("백업을 내보내고 다른 저장소에서 불러오면 기록과 설정이 되살아난다", () => {
    const storageA = new MemoryStorage();
    const clock = makeClock(DAY1);
    const storeA = newStore(storageA, clock);
    storeA.drawToday();
    storeA.toggleIntentionToday();
    clock.set(DAY2);
    storeA.refreshDate();
    storeA.switchPack("exam");
    const examCard = storeA.drawToday().card!;
    storeA.toggleIntentionToday();
    storeA.updateSettings({ theme: "night", fontSize: "lg" });

    const backup = storeA.exportBackup();
    const json = JSON.parse(JSON.stringify(backup)) as unknown;
    const parsed = parseBackup(json, PACKS, "2026-12-26");
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.summary.activePackTitle).toBe("시험 기간");
    expect(parsed.summary.totalCards).toBe(2);

    const storageB = new MemoryStorage();
    const storeB = newStore(storageB, clock, 42);
    storeB.importBackup(parsed.backup);
    expect(storeB.getState().pack.id).toBe("exam");
    expect(storeB.todayCard()?.id).toBe(examCard.id);
    expect(storeB.isTodayPlanned()).toBe(true);
    expect(storeB.getState().settings).toEqual({ theme: "night", fontSize: "lg", reducedMotion: false });
    expect(JSON.parse(storageB.getItem(STORAGE_KEYS.settings) ?? "{}")).toMatchObject({ theme: "night" });

    storeB.switchPack("base");
    expect(storeB.getState().collection).toHaveLength(1);
    expect(storeB.getTodayBlock()?.packId).toBe("exam");

    const reopenedB = newStore(storageB, clock, 1);
    expect(reopenedB.getState().pack.id).toBe("base");
    expect(reopenedB.getState().collection).toHaveLength(1);
    expect(reopenedB.getState().settings.theme).toBe("night");
  });

  it("reloadFromStorage는 다른 탭이 저장한 내용을 그대로 읽어 온다", () => {
    const storage = new MemoryStorage();
    const clock = makeClock(DAY1);
    const tabA = newStore(storage, clock, 3);
    const tabB = newStore(storage, clock, 4);
    tabA.drawToday();
    tabB.reloadFromStorage();
    expect(tabB.todayCard()?.id).toBe(tabA.todayCard()?.id);
    expect(tabB.getState().collection).toEqual([tabA.todayCard()?.id]);

    tabA.toggleIntentionToday();
    tabB.reloadFromStorage();
    expect(tabB.isTodayPlanned()).toBe(true);

    tabA.updateSettings({ theme: "night" });
    tabB.reloadFromStorage();
    expect(tabB.getState().settings.theme).toBe("night");

    tabA.switchPack("exam");
    tabB.reloadFromStorage();
    expect(tabB.getState().pack.id).toBe("exam");
    expect(tabB.todayCard()).toBeUndefined();
  });

  it("도전 카운트를 0으로 되돌릴 수 있다", () => {
    const store = newStore(new MemoryStorage(), makeClock(DAY1));
    expect(store.resetClassCount()).toBe(0);
    store.stepClassCount(1);
    store.stepClassCount(1);
    store.stepClassCount(1);
    expect(store.getState().classCounts.count).toBe(3);
    expect(store.resetClassCount()).toBe(0);
    expect(store.getState().classCounts).toEqual({ date: "2026-12-25", count: 0 });
  });
});
