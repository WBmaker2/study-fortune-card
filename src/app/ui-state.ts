import type { BackupFile, BackupSummary } from "../domain/backup";
import type { CollectionFilter } from "../domain/collection";

/**
 * 화면 전환 없이 유지되는 가벼운 UI 상태.
 * 라우트가 바뀌면 일시적인 상태(모달·필터·회고 메시지)를 초기화한다.
 */
export interface UiState {
  collectionFilter: CollectionFilter;
  openCardId: string | null;
  classQuestionOnly: boolean;
  resetIncludeHistory: boolean;
  resetIncludeSettings: boolean;
  confirmReset: boolean;
  /** 회고에 답한 직후 홈에 보여 줄 부드러운 응답 */
  recallFeedback: string | null;
  /** 설정 화면에서 초기화·변경 뒤 보여 줄 상태 문장 */
  settingsStatus: string | null;
  /** 백업 파일을 읽어 확인을 기다리는 중 */
  pendingImport: { backup: BackupFile; summary: BackupSummary } | null;
  /** 백업 파일을 읽지 못했을 때 보여 줄 오류 */
  importError: string | null;
  /** 다음 렌더 뒤에 포커스를 줄 요소의 data-focus-key */
  focusRequest: string | null;
}

export function createUiState(): UiState {
  return {
    collectionFilter: "all",
    openCardId: null,
    classQuestionOnly: false,
    resetIncludeHistory: true,
    resetIncludeSettings: false,
    confirmReset: false,
    recallFeedback: null,
    settingsStatus: null,
    pendingImport: null,
    importError: null,
    focusRequest: null,
  };
}

export function resetTransientUi(ui: UiState, routeKey: string): void {
  const isSameSettings = routeKey === "settings";
  ui.openCardId = null;
  ui.classQuestionOnly = false;
  ui.confirmReset = false;
  ui.recallFeedback = null;
  ui.settingsStatus = null;
  ui.pendingImport = null;
  ui.importError = null;
  ui.focusRequest = null;
  if (routeKey !== "collection") ui.collectionFilter = "all";
  if (!isSameSettings) {
    ui.resetIncludeHistory = true;
    ui.resetIncludeSettings = false;
  }
}
