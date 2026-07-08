/**
 * Button.jsx — Primary action button with variant support.
 */

import { motion } from "framer-motion";
import Spinner from "./Spinner";

const variants = {
  amber:
    "bg-amber text-white font-semibold hover:bg-amber-dim shadow-amber hover:shadow-amber-lg",
  outline:
    "border border-border-bright text-text hover:border-amber/50 hover:text-amber bg-surface/70",
  ghost: "text-text-dim hover:text-text hover:bg-raised/80 bg-transparent",
  danger:
    "bg-ember/10 text-ember border border-ember/35 hover:bg-ember hover:text-white",
  cyan: "bg-cyan/10 text-cyan border border-cyan/35 hover:bg-cyan hover:text-white font-semibold",
};

const sizes = {
  sm: "h-9 px-3.5 text-sm",
  md: "h-10.5 px-5 text-[0.95rem]",
  lg: "h-12 px-7 text-lg",
};

export default function Button({
  children,
  variant = "amber",
  size = "md",
  loading = false,
  disabled = false,
  className = "",
  type = "button",
  onClick,
  ...rest
}) {
  const isDisabled = disabled || loading;

  return (
    <motion.button
      type={type}
      onClick={onClick}
      disabled={isDisabled}
      whileTap={!isDisabled ? { scale: 0.98 } : {}}
      whileHover={!isDisabled ? { y: -1 } : {}}
      className={[
        "relative inline-flex items-center justify-center gap-2 rounded-xl font-body tracking-[0.01em]",
        "transition-all duration-200 focus-ring",
        "disabled:opacity-45 disabled:cursor-not-allowed disabled:shadow-none",
        variants[variant],
        sizes[size],
        className,
      ].join(" ")}
      {...rest}
    >
      {loading && <Spinner size="sm" />}
      {children}
    </motion.button>
  );
}
