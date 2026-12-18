import { AlertCircle, BookOpen, RefreshCw } from "lucide-react";

export function LoadingSkeleton({ rows = 6 }) {
  return (
    <div role="status" aria-label="Loading records">
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="skeleton-row" />
      ))}
    </div>
  );
}

export function EmptyState({ title, description, action }) {
  return (
    <div className="state-box">
      <BookOpen size={20} aria-hidden="true" />
      <h3>{title}</h3>
      <p className="muted">{description}</p>
      {action || null}
    </div>
  );
}

export function ErrorState({ message, onRetry }) {
  return (
    <div className="state-box" role="alert">
      <AlertCircle size={20} aria-hidden="true" />
      <h3>Could not load this view</h3>
      <p className="muted">{message}</p>
      {onRetry ? (
        <button type="button" className="btn btn--sm" onClick={onRetry}>
          <RefreshCw size={14} aria-hidden="true" />
          Retry
        </button>
      ) : null}
    </div>
  );
}
