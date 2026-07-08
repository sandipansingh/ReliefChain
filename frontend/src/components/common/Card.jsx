/**
 * Card.jsx — Surface container with optional glow accent.
 */

import { motion } from "framer-motion";

export default function Card({
  children,
  className = "",
  glow = null, // kept for API compat but no longer renders side glow
  hover = false,
  as: Tag = "div",
  ...rest
}) {
  const glowClass =
    glow === "amber" ? "shadow-amber" : glow === "cyan" ? "shadow-cyan" : "";

  const Component = hover ? motion.div : Tag;
  const motionProps = hover
    ? { whileHover: { y: -3 }, transition: { duration: 0.18 } }
    : {};

  return (
    <Component
      className={[
        "bg-surface/90 border border-border rounded-2xl shadow-surface backdrop-blur-sm",
        glowClass,
        hover && "cursor-pointer transition-all hover:border-border-bright",
        className,
      ]
        .filter(Boolean)
        .join(" ")}
      {...motionProps}
      {...rest}
    >
      {children}
    </Component>
  );
}
