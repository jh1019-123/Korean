import { Component, ErrorInfo, ReactNode } from "react";

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error("Application error boundary caught:", error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex min-h-screen items-center justify-center bg-vellum px-6 text-ink">
          <div className="folio-frame max-w-md rounded-[4px] p-8 text-center">
            <h1 className="font-display text-2xl font-bold text-ink">화면을 불러오지 못했습니다</h1>
            <p className="mt-3 text-sm leading-relaxed text-ink-soft">
              일시적인 오류가 발생했습니다. 페이지를 새로 고침하여 다시 시도해 주세요.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-6 min-h-[40px] whitespace-nowrap rounded-[3px] bg-seal px-6 py-2 font-display text-sm font-bold text-white transition-colors hover:bg-seal-hover"
            >
              새로 고침
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
