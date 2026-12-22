import { useState } from "react";
import { X } from "lucide-react";
import { SearchHistoryItem } from "../types";
import { formatShortDate } from "../utils/history";

interface HistoryPanelProps {
  items: SearchHistoryItem[];
  activeQuery: string | null;
  isSignedIn: boolean;
  isSyncing: boolean;
  syncError: string | null;
  onSelect: (item: SearchHistoryItem) => void;
  onRemove: (id: string) => void;
  onClearAll: () => void;
}

export function HistoryPanel({
  items,
  activeQuery,
  isSignedIn,
  isSyncing,
  syncError,
  onSelect,
  onRemove,
  onClearAll,
}: HistoryPanelProps) {
  const [confirmClear, setConfirmClear] = useState(false);

  const handleConfirmClear = () => {
    onClearAll();
    setConfirmClear(false);
  };

  return (
    <aside
      aria-label="이전 검색 기록"
      className="border-t border-rule pt-5 lg:border-t-0 lg:border-l lg:border-rule/85 lg:pl-8 lg:pt-1"
    >
      <div className="mb-1 flex items-center justify-between gap-3">
        <div className="flex items-baseline gap-2">
          <h2 className="font-display text-lg font-bold text-ink whitespace-nowrap">검색 기록</h2>
          <span className="text-xs text-ink-muted tabular-nums whitespace-nowrap">
            {items.length}건
          </span>
        </div>

        {items.length > 0 && (
          <div className="flex items-center gap-2 shrink-0">
            {confirmClear ? (
              <>
                <button
                  type="button"
                  onClick={handleConfirmClear}
                  className="min-h-[32px] whitespace-nowrap shrink-0 text-xs font-semibold text-seal transition-colors hover:text-seal-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-seal"
                >
                  삭제 확인
                </button>
                <span className="text-xs text-rule-strong" aria-hidden="true">
                  /
                </span>
                <button
                  type="button"
                  onClick={() => setConfirmClear(false)}
                  className="min-h-[32px] whitespace-nowrap shrink-0 text-xs text-ink-muted transition-colors hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-seal"
                >
                  취소
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmClear(true)}
                className="min-h-[32px] whitespace-nowrap shrink-0 text-xs text-ink-muted transition-colors hover:text-seal focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-seal"
              >
                전체 삭제
              </button>
            )}
          </div>
        )}
      </div>

      <p className="mb-4 text-xs text-ink-muted">
        {isSyncing
          ? "기록을 불러오는 중..."
          : isSignedIn
            ? "Google 계정에 자동 저장됨"
            : "로그인하면 기록이 계정에 저장됩니다"}
      </p>

      {syncError && (
        <p className="mb-3 border-t border-b border-seal/25 py-2 text-xs leading-relaxed text-seal">
          {syncError}
        </p>
      )}

      {items.length === 0 ? (
        <div className="border-t border-rule/80 py-8">
          <p className="text-sm leading-relaxed text-ink-muted">
            {isSyncing
              ? "저장된 낱말을 가져오고 있습니다."
              : "아직 검색한 낱말이 없습니다. 뜻을 찾으면 이곳에 차례대로 저장됩니다."}
          </p>
        </div>
      ) : (
        <ul className="history-scroll max-h-[460px] divide-y divide-rule/75 overflow-y-auto border-t border-b border-rule/80 pr-1">
          {items.map((item) => {
            const isActive =
              activeQuery !== null &&
              item.query.trim().toLowerCase() === activeQuery.trim().toLowerCase();
            const preview =
              item.entry.found && item.entry.meanings.length > 0
                ? item.entry.meanings[0]
                : "풀이 미확인";

            return (
              <li
                key={item.id}
                className={`group flex items-start justify-between gap-2 transition-colors duration-150 ${
                  isActive ? "bg-folio-tint/70" : "hover:bg-folio/70"
                }`}
              >
                <button
                  type="button"
                  onClick={() => onSelect(item)}
                  className="min-h-[44px] min-w-0 flex-1 py-3 pl-2 pr-1 text-left focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-seal"
                >
                  <div className="flex items-baseline justify-between gap-2">
                    <span
                      className={`truncate font-display text-[15px] font-bold ${
                        isActive ? "text-seal" : "text-ink"
                      }`}
                    >
                      {item.entry.found ? item.entry.headword : item.query}
                    </span>
                    <span className="shrink-0 text-[11px] text-ink-muted tabular-nums">
                      {formatShortDate(item.searchedAt)}
                    </span>
                  </div>
                  <p className="mt-0.5 truncate text-xs text-ink-soft">{preview}</p>
                </button>

                <button
                  type="button"
                  onClick={() => onRemove(item.id)}
                  aria-label={`${item.query} 기록 삭제`}
                  className="mt-2.5 mr-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-[2px] text-ink-muted transition-colors duration-150 hover:bg-folio-tint hover:text-seal focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-seal sm:opacity-60 sm:group-hover:opacity-100 sm:focus-visible:opacity-100"
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </aside>
  );
}
