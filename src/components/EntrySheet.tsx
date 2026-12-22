import { DictionaryEntry } from "../types";

interface EntrySheetProps {
  entry: DictionaryEntry | null;
  isLoading: boolean;
  error: string | null;
  lastQuery: string;
  onRetry: () => void;
}

function CornerFiligree({ className }: { className: string }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      className={`pointer-events-none absolute h-5 w-5 text-rule-strong/75 ${className}`}
    >
      <path d="M1 23V6a5 5 0 0 1 5-5h17" stroke="currentColor" strokeWidth="1" />
      <path d="M5 23V9a4 4 0 0 1 4-4h14" stroke="currentColor" strokeWidth="0.75" opacity="0.6" />
    </svg>
  );
}

function FolioDivider() {
  return (
    <div className="my-6 flex items-center gap-3" aria-hidden="true">
      <div className="h-px flex-1 bg-rule" />
      <svg viewBox="0 0 16 16" className="h-3 w-3 shrink-0 text-seal/70" fill="currentColor">
        <path d="M8 1.5 14.5 8 8 14.5 1.5 8 8 1.5Z" />
      </svg>
      <div className="h-px flex-1 bg-rule" />
    </div>
  );
}

export function EntrySheet({ entry, isLoading, error, lastQuery, onRetry }: EntrySheetProps) {
  return (
    <section
      aria-label="단어 풀이"
      aria-live="polite"
      className="folio-frame min-h-[320px] rounded-[4px] p-7 sm:p-10"
    >
      <CornerFiligree className="left-2.5 top-2.5" />
      <CornerFiligree className="right-2.5 top-2.5 rotate-90" />
      <CornerFiligree className="bottom-2.5 left-2.5 -rotate-90" />
      <CornerFiligree className="bottom-2.5 right-2.5 rotate-180" />

      {isLoading ? (
        <div className="flex min-h-[240px] flex-col justify-center gap-5" role="status">
          <div className="space-y-3">
            <div className="h-9 w-40 rounded-[2px] bg-folio-tint animate-pulse" />
            <div className="h-4 w-28 rounded-[2px] bg-folio-tint animate-pulse" />
          </div>
          <div className="h-px w-full bg-rule/80" />
          <div className="space-y-2.5">
            <div className="h-5 w-full max-w-md rounded-[2px] bg-folio-tint animate-pulse" />
            <div className="h-5 w-4/5 max-w-sm rounded-[2px] bg-folio-tint animate-pulse" />
          </div>
          <p className="pt-2 text-sm text-ink-muted">
            ‘{lastQuery}’의 옛 뜻을 찾고 있습니다...
          </p>
        </div>
      ) : error ? (
        <div className="folio-enter flex min-h-[240px] flex-col items-start justify-center gap-4">
          <p className="font-display text-xl text-seal">조회하지 못했습니다</p>
          <p className="max-w-lg text-[15px] leading-relaxed text-ink-soft">{error}</p>
          <button
            type="button"
            onClick={onRetry}
            className="mt-1 min-h-[40px] whitespace-nowrap shrink-0 rounded-[3px] border border-rule-strong bg-folio px-4 py-2 text-sm font-semibold text-ink transition-colors duration-150 hover:border-ink hover:bg-folio-tint focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-seal"
          >
            다시 검색
          </button>
        </div>
      ) : !entry ? (
        <div className="flex min-h-[240px] flex-col items-center justify-center text-center">
          <svg
            aria-hidden="true"
            viewBox="0 0 36 36"
            className="mb-5 h-8 w-8 text-rule-strong"
            fill="none"
          >
            <path
              d="M6 8.5C9.5 6.8 14 7 18 9.2c4-2.2 8.5-2.4 12-.7v19.2c-3.5-1.7-8-1.5-12 .7-4-2.2-8.5-2.4-12-.7V8.5Z"
              stroke="currentColor"
              strokeWidth="1.25"
              strokeLinejoin="round"
            />
            <path d="M18 9.2v19.2" stroke="currentColor" strokeWidth="1.25" />
          </svg>
          <p className="font-display text-xl text-ink" style={{ textWrap: "balance" }}>
            찾으신 낱말의 풀이가 이곳에 펼쳐집니다
          </p>
          <p className="mt-2.5 max-w-md text-sm leading-relaxed text-ink-muted">
            위 검색란에 중세국어 낱말을 입력하면 뜻과 참고 풀이를 보여 드리고, 검색한 기록은
            오른쪽 목록에 자동으로 보관됩니다.
          </p>
        </div>
      ) : !entry.found ? (
        <div className="folio-enter flex min-h-[240px] flex-col justify-center">
          <p className="text-xs tracking-wide text-ink-muted">검색어 · {entry.query}</p>
          <h2 className="mt-2 font-display text-3xl font-bold text-ink">
            풀이를 찾지 못했습니다
          </h2>
          <FolioDivider />
          <p className="max-w-xl text-[15px] leading-relaxed text-ink-soft">
            {entry.notFoundMessage}
          </p>
        </div>
      ) : (
        <article className="folio-enter" key={`${entry.query}-${entry.headword}`}>
          <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <h2 className="font-display text-[clamp(2rem,4vw,2.75rem)] font-bold leading-tight tracking-tight text-ink">
              {entry.headword}
            </h2>
            {entry.archaicForm && entry.archaicForm !== entry.headword && (
              <span className="font-body text-lg text-ink-muted">[{entry.archaicForm}]</span>
            )}
          </div>

          <div className="mt-2.5 flex flex-wrap items-center gap-2 text-xs text-ink-muted">
            {entry.partOfSpeech && <span>{entry.partOfSpeech}</span>}
            {entry.partOfSpeech && <span aria-hidden="true">·</span>}
            <span>중세국어</span>
            {entry.query !== entry.headword && (
              <>
                <span aria-hidden="true">·</span>
                <span>입력어 {entry.query}</span>
              </>
            )}
          </div>

          <FolioDivider />

          <div className="space-y-6">
            <div>
              <h3 className="mb-3 text-xs font-semibold tracking-wider text-seal">뜻풀이</h3>
              <ol className="space-y-3">
                {entry.meanings.map((meaning, index) => (
                  <li
                    key={index}
                    className="flex items-baseline gap-3 text-[17px] leading-relaxed text-ink"
                  >
                    <span className="shrink-0 font-display text-sm font-bold text-ink-muted tabular-nums">
                      {index + 1}.
                    </span>
                    <span className="max-w-[65ch]">{meaning}</span>
                  </li>
                ))}
              </ol>
            </div>

            {entry.note && (
              <div className="pt-1">
                <h3 className="mb-2 text-xs font-semibold tracking-wider text-ink-muted">참고</h3>
                <p className="max-w-[65ch] text-[15px] leading-[1.75] text-ink-soft">{entry.note}</p>
              </div>
            )}

            {entry.example && (
              <div className="border-t border-b border-rule/80 py-4">
                <h3 className="mb-2 text-xs font-semibold tracking-wider text-ink-muted">용례</h3>
                <p className="font-display text-[17px] leading-relaxed text-ink">
                  {entry.example.text}
                </p>
                <p className="mt-1.5 text-[14px] leading-relaxed text-ink-soft">
                  {entry.example.translation}
                </p>
                {entry.example.source && (
                  <p className="mt-2 text-xs text-ink-muted">『{entry.example.source}』</p>
                )}
              </div>
            )}
          </div>
        </article>
      )}
    </section>
  );
}
