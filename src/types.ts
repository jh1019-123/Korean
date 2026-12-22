export interface DictionaryExample {
  text: string;
  translation: string;
  source: string;
}

export interface DictionaryEntry {
  query: string;
  found: boolean;
  headword: string;
  archaicForm: string;
  partOfSpeech: string;
  meanings: string[];
  note: string;
  example: DictionaryExample | null;
  notFoundMessage: string;
}

export interface SearchHistoryItem {
  id: string;
  query: string;
  entry: DictionaryEntry;
  searchedAt: number;
}
