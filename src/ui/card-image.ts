import type { CardPack, FortuneCard } from "../domain/types";
import { createCardFace } from "./card-face";

export type CardImageKind = "card" | "class";

/** "study-fortune-card_20261225.png" / "study-fortune-class_20261225.png" */
export function cardImageFilename(kind: CardImageKind, date: string): string {
  const compact = date.replaceAll("-", "");
  return kind === "class"
    ? `study-fortune-class_${compact}.png`
    : `study-fortune-card_${compact}.png`;
}

function triggerDownload(dataUrl: string, filename: string): void {
  const link = document.createElement("a");
  link.href = dataUrl;
  link.download = filename;
  link.rel = "noopener";
  link.style.display = "none";
  document.body.append(link);
  link.click();
  link.remove();
}

export interface SaveCardImageOptions {
  card: FortuneCard;
  pack: CardPack;
  /** 파일 이름에 들어갈 뽑은 날짜 "YYYY-MM-DD" */
  date: string;
  kind: CardImageKind;
}

/**
 * 카드 앞면을 PNG로 저장한다.
 * 화면 테마와 무관하게 종이(밝은) 테마의 고정 크기 카드로 내보내며,
 * html-to-image는 저장을 누를 때만 불러온다. (초기 로드 가볍게)
 */
export async function saveCardAsPng(options: SaveCardImageOptions): Promise<string> {
  const { card, pack, date, kind } = options;
  const filename = cardImageFilename(kind, date);

  const stage = document.createElement("div");
  stage.className = "export-stage";
  stage.setAttribute("data-theme", "paper");
  stage.setAttribute("aria-hidden", "true");

  const face = createCardFace(card, pack, {
    variant: "export",
    headingLevel: 3,
    idPrefix: "export",
  });
  stage.append(face);
  document.body.append(stage);

  try {
    const { toPng } = await import("html-to-image");
    const rect = face.getBoundingClientRect();
    const width = Math.round(rect.width) || 720;
    const height = Math.round(rect.height) || 900;
    const dataUrl = await toPng(face, {
      width,
      height,
      pixelRatio: 2,
      backgroundColor: "#E8E0C0",
      cacheBust: false,
    });
    if (!dataUrl || !dataUrl.startsWith("data:image/png")) {
      throw new Error("PNG 데이터를 만들지 못했습니다.");
    }
    triggerDownload(dataUrl, filename);
    return filename;
  } finally {
    stage.remove();
  }
}
