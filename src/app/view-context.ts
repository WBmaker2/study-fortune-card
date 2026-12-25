import type { Store } from "./store";
import type { UiState } from "./ui-state";

export interface ViewContext {
  store: Store;
  ui: UiState;
  /** 현재 경로를 다시 그린다. (포커스 위치는 자동으로 복원) */
  rerender(): void;
  /** 스크린리더용 안내를 잠시 뒤 읽어 준다. */
  announce(message: string): void;
}

export interface ViewResult {
  el: HTMLElement;
  /** main에 붙인 직후 실행할 작업 (예: <dialog> 열기) */
  afterMount?: () => void;
  /** 화면을 떠날 때 정리할 작업 (타이머 구독 해제 등) */
  destroy?: () => void;
}

export type View = (ctx: ViewContext) => ViewResult;
