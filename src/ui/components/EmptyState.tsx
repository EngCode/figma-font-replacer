import type { ReactNode } from 'react';

export interface EmptyStateProps {
  title: string;
  description?: string;
  icon?: string;
  action?: ReactNode;
  /** Loading states keep the same layout but announce progress instead of completion. */
  tone?: 'default' | 'busy';
}

/**
 * The single empty/loading treatment used by every tab. Keeping one shape makes
 * it obvious whether a view is genuinely empty, still working, or filtered out.
 */
export function EmptyState({
  title,
  description,
  icon,
  action,
  tone = 'default',
}: EmptyStateProps): JSX.Element {
  return (
    <div className={`emptyState${tone === 'busy' ? ' emptyState--busy' : ''}`}>
      {icon ? (
        <span className="emptyState__icon" aria-hidden="true">
          {icon}
        </span>
      ) : null}
      <p className="emptyState__title">{title}</p>
      {description ? <p className="emptyState__text">{description}</p> : null}
      {action ? <div className="emptyState__action">{action}</div> : null}
    </div>
  );
}
