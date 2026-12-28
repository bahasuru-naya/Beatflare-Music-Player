import React from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';
import { logger } from '../utils/logger';

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, errorMessage: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      errorMessage: error.message || 'An unexpected interface error occurred.',
    };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    logger.error('ErrorBoundary', `Uncaught render error: ${info.componentStack}`, error);
  }

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <div
        className="flex min-h-screen w-full items-center justify-center p-6"
        style={{ background: 'var(--bf-shell, #0b111c)', color: 'var(--bf-text, #f8fafc)' }}
      >
        <div
          className="bf-panel max-w-md rounded-3xl p-6 text-center shadow-2xl"
          role="alert"
        >
          <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-red-600 text-white shadow-lg">
            <AlertTriangle size={28} />
          </div>
          <h1 className="text-xl font-extrabold">Something went wrong</h1>
          <p className="mt-2 text-sm font-medium opacity-80">
            Beatflare encountered an unexpected runtime error. Your saved playlists and settings remain intact.
          </p>
          <p className="mt-3 rounded-xl bg-black/15 px-3 py-2 text-xs font-semibold break-words">
            {this.state.errorMessage}
          </p>
          <div className="mt-5 flex flex-wrap justify-center gap-2.5">
            <button
              type="button"
              onClick={() => this.setState({ hasError: false, errorMessage: '' })}
              className="inline-flex cursor-pointer items-center gap-2 rounded-full px-5 py-2.5 text-sm font-extrabold shadow-md"
              style={{
                background: 'var(--bf-accent, #0077b6)',
                color: 'var(--bf-accent-text, #ffffff)',
              }}
            >
              <RotateCcw size={15} />
              Recover View
            </button>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="bf-subcard cursor-pointer rounded-full px-5 py-2.5 text-sm font-bold"
            >
              Reload App
            </button>
          </div>
        </div>
      </div>
    );
  }
}
