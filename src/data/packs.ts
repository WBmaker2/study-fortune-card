import baseJson from "./cards.json";
import examJson from "./packs/exam.json";
import newTermJson from "./packs/new-term.json";
import rechargeJson from "./packs/recharge.json";
import vacationJson from "./packs/vacation.json";
import type { CardPack } from "../domain/types";

/** 앱에 들어 있는 모든 카드 팩. 기본 팩이 항상 첫 번째다. */
export const PACKS: CardPack[] = [
  baseJson,
  examJson,
  vacationJson,
  newTermJson,
  rechargeJson,
] as unknown as CardPack[];

export const DEFAULT_PACK_ID = "base";

export function getPackById(id: string): CardPack | undefined {
  return PACKS.find((pack) => pack.id === id);
}
