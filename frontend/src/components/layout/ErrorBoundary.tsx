import { Component } from 'react';
import type { ErrorInfo, ReactNode } from 'react';

interface Props {
  children?: ReactNode;
}

interface State {
  hasError: boolean;
  error?: Error;
}

class ErrorBoundary extends Component<Props, State> {
  public state: State = {
    hasError: false,
  };

  public static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error };
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('Uncaught UI error:', error, errorInfo);
  }

  public render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#FFFFFF] flex items-center justify-center p-6">
          <div className="ledger-card p-6 max-w-md w-full space-y-4">
            <h1 className="text-lg font-semibold text-[#B3261E]">Unexpected UI error</h1>
            <p className="text-sm text-[#52606D]">
              NeuroCloak encountered a rendering error. Reload the page to continue.
            </p>
            {this.state.error && (
              <pre className="p-3 bg-[#F3F5F7] border border-[#D5DAE1] rounded text-xs font-mono text-[#17202A] overflow-x-auto">
                {this.state.error.message}
              </pre>
            )}
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="btn-primary w-full"
            >
              Reload
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}

export default ErrorBoundary;
