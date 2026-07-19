/**
 * Top-level error boundary so an unexpected render error (e.g. a malformed meta
 * API payload) degrades to an error panel instead of a blank white screen.
 */
import { Component, type ErrorInfo, type ReactNode } from 'react';

interface State {
  error: Error | null;
}

export class ErrorBoundary extends Component<{ children: ReactNode }, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('Unhandled UI error:', error, info.componentStack);
  }

  render(): ReactNode {
    if (this.state.error) {
      return (
        <div className="flex h-full items-center justify-center p-8">
          <div
            role="alert"
            className="max-w-md rounded-xl border border-danger/40 bg-danger/10 px-6 py-6 text-sm text-slate-200"
          >
            <p className="mb-3 font-medium">Something went wrong rendering this view.</p>
            <button
              type="button"
              onClick={() => this.setState({ error: null })}
              className="rounded-md border border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-300 transition hover:border-slate-500 hover:text-slate-100"
            >
              Try again
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
