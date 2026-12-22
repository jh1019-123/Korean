import { FormEvent, useEffect, useRef, useState } from "react";
import { User, onAuthStateChanged, signInWithPopup, signOut } from "firebase/auth";
import { Search, X } from "lucide-react";
import { EntrySheet } from "./components/EntrySheet";
import { HistoryPanel } from "./components/HistoryPanel";
import { auth, googleProvider } from "./firebase";
import { DictionaryEntry, SearchHistoryItem } from "./types";
import {
  clearCloudHistory,
  deleteCloudHistoryItem,
  ensureUserAccount,
  fetchCloudHistory,
  isQuotaExceededError,
  saveCloudHistoryItem,
} from "./utils/cloudHistory";
import {
  clearHistoryStorage,
  loadHistory,
  removeHistoryItem,
  upsertHistoryItem,
} from "./utils/history";

const PARCHMENT_BACKDROP = "/src/assets/images/parchment_backdrop_1797684110797.jpg";

export default function App() {
  const [query, setQuery] = useState("");
  const [activeEntry, setActiveEntry] = useState<DictionaryEntry | null>(null);
  const [history, setHistory] = useState<SearchHistoryItem[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lastQuery, setLastQuery] = useState("");
  const [backdropFailed, setBackdropFailed] = useState(false);

  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [isAuthBusy, setIsAuthBusy] = useState(false);
  const [isSyncing, setIsSyncing] = useState(false);
  const [syncError, setSyncError] = useState<string | null>(null);

  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
    });
    return unsubscribe;
  }, []);

  useEffect(() => {
    if (!authReady) return;
    let cancelled = false;

    if (!user) {
      setSyncError(null);
      setIsSyncing(false);
      setHistory(loadHistory());
      return;
    }

    const loadCloud = async () => {
      setIsSyncing(true);
      setSyncError(null);
      try {
        await ensureUserAccount(user.uid);
        const cloudItems = await fetchCloudHistory(user.uid);
        if (!cancelled) {
          setHistory(cloudItems);
        }
      } catch (err) {
        if (!cancelled) {
          setSyncError(
            isQuotaExceededError(err)
              ? "오늘의 저장소 사용 한도를 초과했습니다. 내일 다시 시도해 주세요."
              : "계정 기록을 불러오지 못했습니다. 잠시 후 다시 로그인해 주세요."
          );
        }
      } finally {
        if (!cancelled) {
          setIsSyncing(false);
        }
      }
    };

    void loadCloud();

    return () => {
      cancelled = true;
    };
  }, [authReady, user]);

  const handleSignIn = async () => {
    if (isAuthBusy) return;
    setIsAuthBusy(true);
    setSyncError(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      const code = (err as { code?: string })?.code ?? "";
      if (code !== "auth/popup-closed-by-user" && code !== "auth/cancelled-popup-request") {
        setSyncError("Google 로그인에 실패했습니다. 팝업 차단 여부를 확인해 주세요.");
      }
    } finally {
      setIsAuthBusy(false);
    }
  };

  const handleSignOut = async () => {
    if (isAuthBusy) return;
    setIsAuthBusy(true);
    setSyncError(null);
    try {
      await signOut(auth);
    } catch {
      setSyncError("로그아웃 중 문제가 발생했습니다. 다시 시도해 주세요.");
    } finally {
      setIsAuthBusy(false);
    }
  };

  const performLookup = async (rawWord: string) => {
    const trimmed = rawWord.trim();
    if (!trimmed) {
      inputRef.current?.focus();
      return;
    }

    setLastQuery(trimmed);
    setError(null);
    setIsLoading(true);

    try {
      const response = await fetch("/api/lookup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ word: trimmed }),
      });

      const payload = (await response.json().catch(() => null)) as
        | (DictionaryEntry & { error?: string })
        | null;

      if (!response.ok || !payload || typeof payload.headword !== "string") {
        const message =
          payload?.error || "낱말을 찾는 중 문제가 발생했습니다. 잠시 후 다시 시도해 주세요.";
        setError(message);
        setActiveEntry(null);
        return;
      }

      setActiveEntry(payload);

      if (user) {
        setSyncError(null);
        try {
          await ensureUserAccount(user.uid);
          const savedItem = await saveCloudHistoryItem(user.uid, payload);
          setHistory((prev) => {
            const key = savedItem.query.trim().toLowerCase();
            const rest = prev.filter((item) => item.query.trim().toLowerCase() !== key);
            return [savedItem, ...rest].slice(0, 50);
          });
        } catch (err) {
          setSyncError(
            isQuotaExceededError(err)
              ? "오늘의 저장소 사용 한도를 초과하여 기록이 저장되지 않았습니다."
              : "검색 기록을 계정에 저장하지 못했습니다."
          );
        }
      } else {
        setHistory((prev) => upsertHistoryItem(prev, payload));
      }
    } catch {
      setError("네트워크 연결을 확인한 뒤 다시 시도해 주세요.");
      setActiveEntry(null);
    } finally {
      setIsLoading(false);
    }
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    void performLookup(query);
  };

  const handleSelectHistory = (item: SearchHistoryItem) => {
    setQuery(item.query);
    setLastQuery(item.query);
    setError(null);
    setIsLoading(false);
    setActiveEntry(item.entry);
  };

  const handleRemoveHistory = async (id: string) => {
    if (user) {
      const previous = history;
      setHistory((prev) => prev.filter((item) => item.id !== id));
      setSyncError(null);
      try {
        await deleteCloudHistoryItem(user.uid, id);
      } catch (err) {
        setHistory(previous);
        setSyncError(
          isQuotaExceededError(err)
            ? "오늘의 저장소 사용 한도를 초과하여 삭제하지 못했습니다."
            : "기록 삭제에 실패했습니다. 다시 시도해 주세요."
        );
      }
      return;
    }

    setHistory((prev) => removeHistoryItem(prev, id));
  };

  const handleClearAllHistory = async () => {
    if (user) {
      const previous = history;
      setHistory([]);
      setSyncError(null);
      try {
        await clearCloudHistory(user.uid);
      } catch (err) {
        setHistory(previous);
        setSyncError(
          isQuotaExceededError(err)
            ? "오늘의 저장소 사용 한도를 초과하여 삭제하지 못했습니다."
            : "전체 삭제에 실패했습니다. 다시 시도해 주세요."
        );
      }
      return;
    }

    setHistory(clearHistoryStorage());
  };

  const accountLabel = user?.displayName?.trim() || user?.email?.split("@")[0] || "내 계정";

  return (
    <div className="relative min-h-screen overflow-x-clip bg-vellum text-ink">
      {/* Subtle antique parchment texture backdrop */}
      {!backdropFailed && (
        <div
          className="pointer-events-none fixed inset-0 -z-10 overflow-hidden"
          aria-hidden="true"
        >
          <img
            src={PARCHMENT_BACKDROP}
            alt=""
            referrerPolicy="no-referrer"
            onError={() => setBackdropFailed(true)}
            className="h-full w-full scale-[1.18] object-cover opacity-40"
          />
          <div className="absolute inset-0 bg-gradient-to-b from-vellum/65 via-vellum/45 to-vellum/75" />
        </div>
      )}

      {/* Subtle double-line top ornament strip */}
      <div className="h-[3px] w-full bg-seal/85" aria-hidden="true" />

      {/* Minimal single-row header */}
      <header className="border-b border-rule/90">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-8 px-6 py-4">
          <a
            href="/"
            className="whitespace-nowrap shrink-0 font-display text-2xl font-bold tracking-tight text-ink focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-seal"
          >
            옛말 사전
          </a>

          {authReady && (
            <div className="flex items-center gap-3 shrink-0">
              {user ? (
                <>
                  <span className="hidden max-w-[140px] truncate text-xs text-ink-soft sm:inline">
                    {accountLabel}
                  </span>
                  <button
                    type="button"
                    onClick={() => void handleSignOut()}
                    disabled={isAuthBusy}
                    className="min-h-[40px] whitespace-nowrap shrink-0 rounded-[3px] border border-rule-strong bg-folio px-4 py-2 text-xs font-semibold text-ink transition-colors duration-150 hover:border-ink hover:bg-folio-tint disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-seal"
                  >
                    로그아웃
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={() => void handleSignIn()}
                  disabled={isAuthBusy}
                  className="min-h-[40px] whitespace-nowrap shrink-0 rounded-[3px] border border-rule-strong bg-folio px-4 py-2 text-xs font-semibold text-ink transition-colors duration-150 hover:border-ink hover:bg-folio-tint disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-seal"
                >
                  {isAuthBusy ? "연결 중" : "Google 로그인"}
                </button>
              )}
            </div>
          )}
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-6 pb-16 pt-10 md:pt-14">
        {/* Search Anchor */}
        <section aria-label="낱말 검색" className="mx-auto max-w-2xl text-center">
          <h1
            className="font-display text-[clamp(1.75rem,3.6vw,2.5rem)] font-bold leading-tight text-ink"
            style={{ textWrap: "balance" }}
          >
            중세국어 낱말의 뜻을 찾아보세요
          </h1>
          <p className="mt-2.5 text-sm leading-relaxed text-ink-muted">
            옛 한글(ㆍ, ㅸ, ㅿ 등)이나 현대 표기로 입력할 수 있습니다.
          </p>

          <form
            onSubmit={handleSubmit}
            className="mt-7 flex flex-col gap-3 sm:flex-row sm:items-stretch"
          >
            <div className="relative flex flex-1 items-center rounded-[3px] border border-rule-strong bg-folio transition-colors duration-150 focus-within:border-ink">
              <Search
                aria-hidden="true"
                className="pointer-events-none ml-4 h-4 w-4 shrink-0 text-ink-muted"
              />
              <input
                ref={inputRef}
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="예: 어엿브다, 사맛디, ᄂᆞᄅᆞᆺ"
                aria-label="검색할 중세국어 낱말"
                maxLength={60}
                autoComplete="off"
                spellCheck={false}
                className="min-h-[48px] w-full bg-transparent px-3 py-3 text-[16px] text-ink placeholder:text-ink-muted/75 focus:outline-none"
              />
              {query.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setQuery("");
                    inputRef.current?.focus();
                  }}
                  aria-label="입력어 지우기"
                  className="mr-2 flex h-8 w-8 shrink-0 items-center justify-center rounded-[2px] text-ink-muted transition-colors hover:bg-folio-tint hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-seal"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              )}
            </div>

            <button
              type="submit"
              disabled={isLoading || query.trim().length === 0}
              className="min-h-[48px] whitespace-nowrap shrink-0 rounded-[3px] bg-seal px-8 py-3 font-display text-[15px] font-bold tracking-wide text-white transition-colors duration-150 hover:bg-seal-hover disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-seal"
            >
              {isLoading ? "찾는 중" : "검색"}
            </button>
          </form>
        </section>

        {/* Quiet horizontal rule separating search from folio reading area */}
        <div className="my-10 h-px w-full bg-rule/80 md:my-12" aria-hidden="true" />

        {/* Two-column editorial workspace: Entry sheet + Search history */}
        <div className="grid grid-cols-1 gap-10 lg:grid-cols-12 lg:items-start lg:gap-10">
          <div className="lg:col-span-8">
            <EntrySheet
              entry={activeEntry}
              isLoading={isLoading}
              error={error}
              lastQuery={lastQuery}
              onRetry={() => void performLookup(lastQuery || query)}
            />
          </div>

          <div className="lg:col-span-4">
            <HistoryPanel
              items={history}
              activeQuery={activeEntry?.query ?? null}
              isSignedIn={Boolean(user)}
              isSyncing={isSyncing}
              syncError={syncError}
              onSelect={handleSelectHistory}
              onRemove={(id) => void handleRemoveHistory(id)}
              onClearAll={() => void handleClearAllHistory()}
            />
          </div>
        </div>
      </main>
    </div>
  );
}
