import type { CardPack, FortuneCard } from "./types";

/** 복사·공유용 카드 문장 (면책 문구 포함) */
export function cardShareText(card: FortuneCard, pack: CardPack): string {
  const meta = pack.categories[card.category];
  return [
    `[오늘의 공부 카드 · ${meta.label}] ${card.title}`,
    card.message,
    `오늘의 미션: ${card.action} (약 ${card.timeMin}분)`,
    `생각해 보기: ${card.question}`,
    pack.disclaimer,
  ].join("\n");
}

/** 카드 읽어주기(TTS)용 문장 (면책 문구 포함) */
export function cardSpeechText(card: FortuneCard, pack: CardPack): string {
  const meta = pack.categories[card.category];
  return `${meta.label} 분류. ${card.title}. ${card.message} 오늘의 미션. ${card.action}. 약 ${card.timeMin}분이면 할 수 있어요. 생각해 보기. ${card.question} ${pack.disclaimer}`;
}
