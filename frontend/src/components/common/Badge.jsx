/**
 * Badge.jsx — Status and label badge.
 */

const variants = {
  default: "bg-raised/80 text-text-muted border-border",
  amber: "bg-amber/10 text-amber border-amber/35",
  cyan: "bg-cyan/10 text-cyan border-cyan/35",
  success: "bg-success/10 text-success border-success/35",
  ember: "bg-ember/10 text-ember border-ember/35",
  violet: "bg-violet/10 text-violet border-violet/35",
  outline: "bg-transparent text-text-muted border-border-bright",
};

export default function Badge({
  children,
  variant = "default",
  className = "",
  dot = false,
}) {
  return (
    <span
      className={[
        "inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full font-mono text-[11px] border tracking-wide",
        variants[variant],
        className,
      ].join(" ")}
    >
      {dot && (
        <span
          className={[
            "w-1.5 h-1.5 rounded-full",
            variant === "success" ? "bg-success" : "",
            variant === "amber" ? "bg-amber" : "",
            variant === "cyan" ? "bg-cyan" : "",
            variant === "ember" ? "bg-ember" : "",
            variant === "violet" ? "bg-violet" : "",
            variant === "default" ? "bg-text-muted" : "",
          ].join(" ")}
        />
      )}
      {children}
    </span>
  );
}
