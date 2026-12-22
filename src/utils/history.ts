import { DictionaryEntry, SearchHistoryItem } from "../types";

const STORAGE_KEY = "middle-korean-lexicon-history-v1";
const MAX_HISTORY_ITEMS = 50;

export function loadHistory(): SearchHistoryItem[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (item): item is SearchHistoryItem =>
          Boolean(item) &&
          typeof item.id === "string" &&
          typeof item.query === "string" &&
          typeof item.searchedAt === "number" &&
          Boolean(item.entry) &&
          typeof item.entry.headword === "string" &&
          Array.isArray(item.entry.meanings)
      )
      .slice(0, MAX_HISTORY_ITEMS);
  } catch {
    return [];
  }
}

export function persistHistory(items: SearchHistoryItem[]): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(items.slice(0, MAX_HISTORY_ITEMS)));
  } catch {
    // Ignore storage quota or private browsing errors gracefully.
  }
}

export function upsertHistoryItem(
  current: SearchHistoryItem[],
  entry: DictionaryEntry
): SearchHistoryItem[] {
  const normalizedKey = entry.query.trim().toLowerCase();
  const nextItem: SearchHistoryItem = {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    query: entry.query.trim(),
    entry,
    searchedAt: Date.now(),
  };
  const filtered = current.filter(
    (item) => item.query.trim().toLowerCase() !== normalizedKey
  );
  const updated = [nextItem, ...filtered].slice(0, MAX_HISTORY_ITEMS);
  persistHistory(updated);
  return updated;
}

export function removeHistoryItem(
  current: SearchHistoryItem[],
  id: string
): SearchHistoryItem[] {
  const updated = current.filter((item) => item.id !== id);
  persistHistory(updated);
  return updated;
}

export function clearHistoryStorage(): SearchHistoryItem[] {
  try {
    window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Ignore storage errors.
  }
  return [];
}

export function formatShortDate(timestamp: number): string {
  const date = new Date(timestamp);
  const now = new Date();
  const sameDay =
    date.getFullYear() === now.getFullYear() &&
    date.getMonth() === now.getMonth() &&
    date.getDate() === now.getDate();

  if (sameDay) {
    const hours = String(date.getHours()).padStart(2, "0");
    const minutes = String(date.getMinutes()).padStart(2, "0");
    return `${hours}:${minutes}`;
  }

  const month = date.getMonth() + 1;
  const day = date.getDate();
  return `${month}.${day}`;
}
