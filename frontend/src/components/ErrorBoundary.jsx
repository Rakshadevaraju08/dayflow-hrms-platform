import React from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

export class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null, errorInfo: null };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }

  componentDidCatch(error, errorInfo) {
    this.setState({ error, errorInfo });
  }

  render() {
    if (this.state.hasError) {
      return (
        <div
          role="alert"
          className="min-h-screen flex items-center justify-center bg-surface-50 p-6"
        >
          <div className="max-w-lg w-full bg-white rounded-2xl shadow-soft-lg border border-red-100 p-8 space-y-4">
            <div className="flex items-center gap-3 text-red-700">
              <div className="w-11 h-11 rounded-full bg-red-50 flex items-center justify-center shrink-0">
                <AlertTriangle size={22} aria-hidden="true" />
              </div>
              <div>
                <h1 className="text-lg font-bold text-surface-900">Something went wrong</h1>
                <p className="text-xs text-surface-500">
                  An unexpected rendering error occurred.
                </p>
              </div>
            </div>

            {this.state.error && (
              <details className="text-xs text-red-800 bg-red-50/70 border border-red-100 rounded-xl p-3">
                <summary className="font-semibold cursor-pointer">Technical details</summary>
                <pre className="mt-2 whitespace-pre-wrap break-words font-mono text-[11px]">
                  {this.state.error.toString()}
                  {this.state.errorInfo?.componentStack}
                </pre>
              </details>
            )}

            <button
              type="button"
              onClick={() => window.location.reload()}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-brand-600 text-white text-sm font-medium hover:bg-brand-700 transition-colors"
            >
              <RotateCcw size={15} /> Reload Page
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
