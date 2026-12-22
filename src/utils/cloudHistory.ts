import {
  Timestamp,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from "firebase/firestore";
import { OperationType, db, handleFirestoreError } from "../firebase";
import { DictionaryEntry, DictionaryExample, SearchHistoryItem } from "../types";

const MAX_CLOUD_HISTORY_ITEMS = 50;

function truncate(value: string, maxLen: number): string {
  return value.trim().slice(0, maxLen);
}

function sanitizeExample(example: DictionaryExample | null): DictionaryExample | null {
  if (!example) return null;
  const text = truncate(example.text || "", 300);
  const translation = truncate(example.translation || "", 300);
  const source = truncate(example.source || "", 100);
  if (!text || !translation) return null;
  return { text, translation, source };
}

function buildEntryPayload(entry: DictionaryEntry, uid: string) {
  const safeQuery = truncate(entry.query || entry.headword, 60);
  const safeHeadword = truncate(entry.headword || safeQuery, 80);
  const safeMeanings = (Array.isArray(entry.meanings) ? entry.meanings : [])
    .filter((m): m is string => typeof m === "string" && m.trim().length > 0)
    .slice(0, 5)
    .map((m) => truncate(m, 300));

  return {
    ownerId: uid,
    query: safeQuery,
    found: Boolean(entry.found),
    headword: safeHeadword,
    archaicForm: truncate(entry.archaicForm || "", 100),
    partOfSpeech: truncate(entry.partOfSpeech || "", 40),
    meanings: safeMeanings,
    note: truncate(entry.note || "", 600),
    example: sanitizeExample(entry.example),
    notFoundMessage: truncate(entry.notFoundMessage || "", 300),
  };
}

export async function toHistoryDocId(rawQuery: string): Promise<string> {
  const normalized = rawQuery.trim().toLowerCase();
  const bytes = new TextEncoder().encode(normalized);
  const hashBuffer = await crypto.subtle.digest("SHA-256", bytes);
  const hashHex = Array.from(new Uint8Array(hashBuffer))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
  return `w_${hashHex.slice(0, 32)}`;
}

export async function ensureUserAccount(uid: string): Promise<void> {
  const path = `users/${uid}`;
  const userRef = doc(db, "users", uid);
  try {
    const snapshot = await getDoc(userRef);
    if (!snapshot.exists()) {
      await setDoc(userRef, {
        ownerId: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function fetchCloudHistory(uid: string): Promise<SearchHistoryItem[]> {
  const path = `users/${uid}/searchHistory`;
  try {
    const q = query(
      collection(db, path),
      where("ownerId", "==", uid),
      limit(MAX_CLOUD_HISTORY_ITEMS)
    );
    const snapshot = await getDocs(q);
    const items: SearchHistoryItem[] = [];

    snapshot.forEach((docSnap) => {
      const data = docSnap.data();
      const updatedAt = data.updatedAt;
      const searchedAt =
        updatedAt instanceof Timestamp
          ? updatedAt.toMillis()
          : typeof updatedAt === "number"
            ? updatedAt
            : Date.now();

      const exampleRaw = data.example;
      const example: DictionaryExample | null =
        exampleRaw && typeof exampleRaw === "object"
          ? {
              text: typeof exampleRaw.text === "string" ? exampleRaw.text : "",
              translation: typeof exampleRaw.translation === "string" ? exampleRaw.translation : "",
              source: typeof exampleRaw.source === "string" ? exampleRaw.source : "",
            }
          : null;

      const entry: DictionaryEntry = {
        query: typeof data.query === "string" ? data.query : "",
        found: Boolean(data.found),
        headword: typeof data.headword === "string" ? data.headword : "",
        archaicForm: typeof data.archaicForm === "string" ? data.archaicForm : "",
        partOfSpeech: typeof data.partOfSpeech === "string" ? data.partOfSpeech : "",
        meanings: Array.isArray(data.meanings)
          ? data.meanings.filter((m): m is string => typeof m === "string")
          : [],
        note: typeof data.note === "string" ? data.note : "",
        example,
        notFoundMessage: typeof data.notFoundMessage === "string" ? data.notFoundMessage : "",
      };

      if (entry.query && entry.headword) {
        items.push({
          id: docSnap.id,
          query: entry.query,
          entry,
          searchedAt,
        });
      }
    });

    items.sort((a, b) => b.searchedAt - a.searchedAt);
    return items.slice(0, MAX_CLOUD_HISTORY_ITEMS);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveCloudHistoryItem(
  uid: string,
  entry: DictionaryEntry
): Promise<SearchHistoryItem> {
  const docId = await toHistoryDocId(entry.query);
  const path = `users/${uid}/searchHistory/${docId}`;
  const docRef = doc(db, "users", uid, "searchHistory", docId);
  const payload = buildEntryPayload(entry, uid);

  try {
    const existingSnap = await getDoc(docRef);
    if (existingSnap.exists()) {
      const { ownerId: _ownerId, ...mutableFields } = payload;
      await updateDoc(docRef, {
        ...mutableFields,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(docRef, {
        ...payload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }

  return {
    id: docId,
    query: payload.query,
    entry: {
      query: payload.query,
      found: payload.found,
      headword: payload.headword,
      archaicForm: payload.archaicForm,
      partOfSpeech: payload.partOfSpeech,
      meanings: payload.meanings,
      note: payload.note,
      example: payload.example,
      notFoundMessage: payload.notFoundMessage,
    },
    searchedAt: Date.now(),
  };
}

export async function deleteCloudHistoryItem(uid: string, historyId: string): Promise<void> {
  const path = `users/${uid}/searchHistory/${historyId}`;
  try {
    await deleteDoc(doc(db, "users", uid, "searchHistory", historyId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function clearCloudHistory(uid: string): Promise<void> {
  const path = `users/${uid}/searchHistory`;
  try {
    const q = query(
      collection(db, path),
      where("ownerId", "==", uid),
      limit(MAX_CLOUD_HISTORY_ITEMS)
    );
    const snapshot = await getDocs(q);
    if (snapshot.empty) return;
    const batch = writeBatch(db);
    snapshot.docs.forEach((docSnap) => {
      batch.delete(docSnap.ref);
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export function isQuotaExceededError(error: unknown): boolean {
  const text = error instanceof Error ? error.message : String(error);
  return text.toLowerCase().includes("quota exceeded");
}
