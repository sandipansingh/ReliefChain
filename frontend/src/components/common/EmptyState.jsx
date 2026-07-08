/**
 * EmptyState.jsx — Shown when a list has no items.
 */

export default function EmptyState({
  icon: Icon,
  title,
  description,
  action,
  className = "",
}) {
  return (
    <div
      className={[
        "flex flex-col items-center justify-center py-16 px-6 text-center rounded-2xl border border-dashed border-border bg-surface/65",
        className,
      ].join(" ")}
    >
      {Icon && (
        <div className="w-14 h-14 rounded-2xl bg-raised border border-border flex items-center justify-center mb-5 shadow-surface">
          <Icon className="w-7 h-7 text-text-muted" />
        </div>
      )}
      {title && (
        <h3 className="text-lg font-display font-semibold text-text mb-1">
          {title}
        </h3>
      )}
      {description && (
        <p className="text-text-muted text-sm max-w-xs">{description}</p>
      )}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}
