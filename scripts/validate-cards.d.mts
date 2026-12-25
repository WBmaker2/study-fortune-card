export const LIMITS: Record<string, readonly [number, number] | number>;
export const CATEGORIES: readonly string[];
export const SYMBOLS: Record<string, string>;
export const DISCLAIMER: string;
export function charLength(text: string): number;
export function normalizeForBanned(text: string): string;
export function validateContent(pack: unknown, bannedWords: readonly string[]): string[];
