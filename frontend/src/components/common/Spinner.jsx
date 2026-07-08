/**
 * Spinner.jsx — Loading indicator.
 */

const sizes = {
  sm: "w-4 h-4 border-[1.5px]",
  md: "w-6 h-6 border-2",
  lg: "w-10 h-10 border-[3px]",
};

export default function Spinner({
  size = "md",
  color = "amber",
  className = "",
}) {
  const colorClass =
    color === "amber"
      ? "border-amber/20 border-t-amber"
      : color === "cyan"
      ? "border-cyan/20 border-t-cyan"
      : "border-white/20 border-t-white";

  return (
    <span
      className={[
        "inline-block rounded-full animate-spin",
        sizes[size],
        colorClass,
        className,
      ].join(" ")}
      aria-label="Loading"
      role="status"
    />
  );
}
