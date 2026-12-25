import { describe, expect, it } from "vitest";
import {
  BACKUP_APP,
  BACKUP_SCHEMA_VERSION,
  backupFilename,
  createBackup,
  parseBackup,
  sanitizePackSlice,
  sanitizePacksMeta,
} from "../../src/domain/backup";
import { PACKS, getPackById } from "../../src/data/packs";
import { addDays } from "../../src/domain/date";
import { DEFAULT_SETTINGS } from "../../src/domain/types";

const TODAY = "2026-12-25";
const exam = getPackById("exam")!;

describe("팩 메타·기록 정리", () => {
  it("빈 값이면 첫 번째 팩을 활성 팩으로 둔다", () => {
    const meta = sanitizePacksMeta(null, PACKS, TODAY);
    expect(meta).toEqual({ active: "base", lastDraw: null, saved: {} });
  });

  it("모르는 활성 팩은 기본 팩으로, 모르는 팩 기록은 버린다", () => {
    const meta = sanitizePacksMeta(
      {
        active: "unknown",
        saved: {
          exam: { deck: null, draws: {}, collection: ["start-01"], intentions: {} },
          ghost: { deck: null, draws: {}, collection: ["start-01"], intentions: {} },
        },
      },
      PACKS,
      TODAY,
    );
    expect(meta.active).toBe("base");
    expect(Object.keys(meta.saved)).toEqual(["exam"]);
    expect(meta.saved.exam.collection).toEqual(["start-01"]);
  });

  it("활성 팩과 같은 ID가 saved에 있으면 무시한다", () => {
    const meta = sanitizePacksMeta(
      {
        active: "exam",
        saved: {
          exam: { deck: null, draws: {}, collection: ["start-01"], intentions: {} },
          base: { deck: null, draws: { [TODAY]: "start-01" }, collection: ["start-01"], intentions: {} },
        },
      },
      PACKS,
      TODAY,
    );
    expect(meta.active).toBe("exam");
    expect(meta.saved.exam).toBeUndefined();
    expect(meta.saved.base.collection).toEqual(["start-01"]);
  });

  it("마지막 뽑기 기록은 오늘·어제만 남기고 모르는 팩·오래된 날짜는 버린다", () => {
    const keep = sanitizePacksMeta({ lastDraw: { date: TODAY, packId: "exam" } }, PACKS, TODAY);
    expect(keep.lastDraw).toEqual({ date: TODAY, packId: "exam" });
    const yesterday = sanitizePacksMeta(
      { lastDraw: { date: addDays(TODAY, -1), packId: "exam" } },
      PACKS,
      TODAY,
    );
    expect(yesterday.lastDraw?.date).toBe(addDays(TODAY, -1));
    const old = sanitizePacksMeta(
      { lastDraw: { date: addDays(TODAY, -5), packId: "exam" } },
      PACKS,
      TODAY,
    );
    expect(old.lastDraw).toBeNull();
    const unknown = sanitizePacksMeta({ lastDraw: { date: TODAY, packId: "ghost" } }, PACKS, TODAY);
    expect(unknown.lastDraw).toBeNull();
  });

  it("팩 기록을 그 팩의 카드 기준으로 정리한다", () => {
    const slice = sanitizePackSlice(
      {
        deck: { cycle: 1, order: ["start-01"], nextIndex: 0 },
        draws: { [TODAY]: "focus-01", "2026-12-24": "start-01", "2026-12-23": "nope" },
        collection: ["focus-01", "focus-01", "start-01", "unknown"],
        intentions: { "2026-12-24": { cardId: "start-01", planned: true, answer: null, answeredAt: null } },
      },
      exam,
      TODAY,
    );
    // start-01은 exam 팩에 있지만 focus-01도 있으므로, exam에 없는 ID(예: rest-12)만 걸러진다.
    expect(slice.deck).toBeNull();
    expect(slice.draws[TODAY]).toBe("focus-01");
    expect(slice.draws["2026-12-24"]).toBe("start-01");
    expect(slice.draws["2026-12-23"]).toBeUndefined();
    expect(slice.collection).toEqual(["focus-01", "start-01"]);
    expect(slice.intentions["2026-12-24"]?.cardId).toBe("start-01");

    const filtered = sanitizePackSlice(
      { draws: { [TODAY]: "focus-09" }, collection: ["focus-09", "rest-01"] },
      exam,
      TODAY,
    );
    // exam 팩에는 focus-09가 없으므로 버려진다.
    expect(filtered.draws).toEqual({});
    expect(filtered.collection).toEqual(["rest-01"]);
  });
});

describe("백업 파일 만들기·읽기", () => {
  function sampleBackup() {
    const activeSlice = {
      deck: { cycle: 1, order: exam.cards.map((card) => card.id), nextIndex: 1 },
      draws: { [TODAY]: "start-01" },
      collection: ["start-01"],
      intentions: {
        [TODAY]: { cardId: "start-01", planned: true as const, answer: null, answeredAt: null },
      },
    };
    const baseSlice = {
      deck: null,
      draws: { "2026-12-20": "start-03" },
      collection: ["start-03", "focus-02"],
      intentions: {},
    };
    return createBackup({
      activePackId: "exam",
      activeSlice,
      packsMeta: { active: "exam", lastDraw: { date: TODAY, packId: "exam" }, saved: { base: baseSlice } },
      settings: { theme: "night", fontSize: "lg", reducedMotion: true },
      exportedOn: TODAY,
    });
  }

  it("파일 이름은 study-fortune-backup_YYYYMMDD.json", () => {
    expect(backupFilename("2026-12-25")).toBe("study-fortune-backup_20261225.json");
  });

  it("내보낸 백업을 그대로 다시 읽을 수 있다", () => {
    const backup = sampleBackup();
    expect(backup.app).toBe(BACKUP_APP);
    expect(backup.schemaVersion).toBe(BACKUP_SCHEMA_VERSION);
    expect(Object.keys(backup.packs).sort()).toEqual(["base", "exam"]);

    const parsed = parseBackup(backup, PACKS, TODAY);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.backup.activePackId).toBe("exam");
    expect(parsed.backup.packs.exam.collection).toEqual(["start-01"]);
    expect(parsed.backup.packs.base.collection).toEqual(["start-03", "focus-02"]);
    expect(parsed.backup.settings).toEqual({ theme: "night", fontSize: "lg", reducedMotion: true });
    expect(parsed.summary).toEqual({
      activePackTitle: "시험 기간",
      packCount: 2,
      totalCards: 3,
      totalDraws: 2,
      totalIntentions: 1,
    });
  });

  it("모르는 카드·팩·설정 값은 정리하고, 모르는 활성 팩은 기본 팩으로 바꾼다", () => {
    const backup = sampleBackup() as unknown as Record<string, unknown>;
    backup.activePackId = "ghost";
    backup.settings = { theme: "neon", fontSize: "huge", reducedMotion: "yes" };
    backup.lastDraw = { date: TODAY, packId: "ghost" };
    const packs = backup.packs as Record<string, unknown>;
    const examRaw = packs.exam as { collection: string[]; draws: Record<string, string> };
    examRaw.collection = ["start-01", "ghost-card", "start-01"];
    examRaw.draws = { [TODAY]: "ghost-card" };
    packs.unknown = { collection: ["start-01"], draws: {}, intentions: {}, deck: null };

    const parsed = parseBackup(backup, PACKS, TODAY);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.backup.activePackId).toBe("base");
    expect(parsed.backup.settings).toEqual(DEFAULT_SETTINGS);
    expect(parsed.backup.lastDraw).toBeNull();
    expect(parsed.backup.packs.exam.collection).toEqual(["start-01"]);
    expect(parsed.backup.packs.exam.draws).toEqual({});
    expect(parsed.backup.packs.unknown).toBeUndefined();
    expect(parsed.backup.packs.base.collection).toEqual(["start-03", "focus-02"]);
    expect(parsed.backup.packs.exam.intentions[TODAY]?.cardId).toBe("start-01");
  });

  it("백업 파일이 아니거나 형식이 다르면 오류를 돌려준다", () => {
    expect(parseBackup(null, PACKS, TODAY).ok).toBe(false);
    expect(parseBackup([], PACKS, TODAY).ok).toBe(false);
    const wrongApp = parseBackup({ app: "other", schemaVersion: 2, packs: {} }, PACKS, TODAY);
    expect(wrongApp.ok).toBe(false);
    if (!wrongApp.ok) expect(wrongApp.errors[0]).toContain("백업 파일이 아니에요");
    const wrongVersion = parseBackup({ app: BACKUP_APP, schemaVersion: 1, packs: {} }, PACKS, TODAY);
    expect(wrongVersion.ok).toBe(false);
    if (!wrongVersion.ok) expect(wrongVersion.errors[0]).toContain("지원하지 않는 백업 형식");
    const noPacks = parseBackup({ app: BACKUP_APP, schemaVersion: 2 }, PACKS, TODAY);
    expect(noPacks.ok).toBe(false);
    const emptyPacks = parseBackup({ app: BACKUP_APP, schemaVersion: 2, packs: { ghost: {} } }, PACKS, TODAY);
    expect(emptyPacks.ok).toBe(false);
    if (!emptyPacks.ok) expect(emptyPacks.errors[0]).toContain("읽을 수 있는 카드 기록");
  });
});
