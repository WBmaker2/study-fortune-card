export type TimerPhase = "idle" | "running" | "paused" | "finished";

export interface TimerSnapshot {
  phase: TimerPhase;
  durationSec: number;
  remainingMs: number;
  display: string;
  finished: boolean;
}

export function formatCountdown(remainingMs: number): string {
  const totalSeconds = Math.max(0, Math.ceil(remainingMs / 1000));
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
}

/**
 * 우리 반 카드 질문 이야기용 로컬 카운트다운 타이머.
 * Date.now() 기준으로 남은 시간을 계산해 탭이 잠깐 멈춰도 시간이 어긋나지 않는다.
 */
export class CountdownTimer {
  private durationSec: number;
  private remainingMs: number;
  private deadline: number | null = null;
  private phase: TimerPhase = "idle";
  private intervalId: ReturnType<typeof setInterval> | null = null;
  private readonly listeners = new Set<(snapshot: TimerSnapshot) => void>();
  private readonly now: () => number;

  constructor(options: { seconds?: number; now?: () => number } = {}) {
    this.durationSec = options.seconds ?? 180;
    this.remainingMs = this.durationSec * 1000;
    this.now = options.now ?? (() => Date.now());
  }

  snapshot(): TimerSnapshot {
    const remainingMs =
      this.phase === "running" && this.deadline !== null
        ? Math.max(0, this.deadline - this.now())
        : this.remainingMs;
    return {
      phase: this.phase,
      durationSec: this.durationSec,
      remainingMs,
      display: formatCountdown(remainingMs),
      finished: this.phase === "finished" || remainingMs <= 0,
    };
  }

  subscribe(listener: (snapshot: TimerSnapshot) => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private notify(): void {
    const snap = this.snapshot();
    for (const listener of [...this.listeners]) listener(snap);
  }

  private clearTick(): void {
    if (this.intervalId !== null) {
      clearInterval(this.intervalId);
      this.intervalId = null;
    }
  }

  private tick(): void {
    if (this.phase !== "running" || this.deadline === null) return;
    const remaining = Math.max(0, this.deadline - this.now());
    this.remainingMs = remaining;
    if (remaining <= 0) {
      this.clearTick();
      this.deadline = null;
      this.remainingMs = 0;
      this.phase = "finished";
    }
    this.notify();
  }

  /** 분 단위로 시간을 정하고 멈춘 상태로 둔다. */
  set(seconds: number): void {
    this.clearTick();
    this.durationSec = Math.max(1, Math.floor(seconds));
    this.remainingMs = this.durationSec * 1000;
    this.deadline = null;
    this.phase = "idle";
    this.notify();
  }

  /** 시작 ↔ 일시정지 */
  toggle(): void {
    if (this.phase === "running") {
      this.remainingMs =
        this.deadline !== null ? Math.max(0, this.deadline - this.now()) : this.remainingMs;
      this.deadline = null;
      this.clearTick();
      this.phase = this.remainingMs <= 0 ? "finished" : "paused";
      this.notify();
      return;
    }
    if (this.remainingMs <= 0) this.remainingMs = this.durationSec * 1000;
    this.deadline = this.now() + this.remainingMs;
    this.phase = "running";
    this.clearTick();
    this.intervalId = setInterval(() => this.tick(), 200);
    this.notify();
  }

  /** 처음 정한 시간으로 되돌린다. */
  reset(): void {
    this.clearTick();
    this.remainingMs = this.durationSec * 1000;
    this.deadline = null;
    this.phase = "idle";
    this.notify();
  }

  /** 화면을 떠날 때 타이머를 멈추고 초기 상태로 되돌린다. */
  dispose(): void {
    this.clearTick();
    this.deadline = null;
    this.durationSec = 180;
    this.remainingMs = this.durationSec * 1000;
    this.phase = "idle";
    this.notify();
  }
}

/** 우리 반 카드 화면에서 함께 쓰는 타이머 하나 */
export const classTimer = new CountdownTimer();
