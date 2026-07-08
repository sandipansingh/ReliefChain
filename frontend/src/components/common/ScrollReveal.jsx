/**
 * ScrollReveal.jsx — 21st-inspired on-scroll reveal wrapper.
 */

import { motion, useReducedMotion } from "framer-motion";

const BASE_OFFSET = {
  up: { x: 0, y: 28 },
  down: { x: 0, y: -28 },
  left: { x: 28, y: 0 },
  right: { x: -28, y: 0 },
};

export default function ScrollReveal({
  children,
  className = "",
  direction = "up",
  delay = 0,
  duration = 0.55,
  distance = 28,
  blur = 8,
  once = true,
  amount = 0.2,
  margin = "-80px",
  ...rest
}) {
  const prefersReducedMotion = useReducedMotion();
  const base = BASE_OFFSET[direction] ?? BASE_OFFSET.up;

  const x = (base.x / 28) * distance;
  const y = (base.y / 28) * distance;

  const initialState = prefersReducedMotion
    ? { opacity: 1, x: 0, y: 0, filter: "blur(0px)" }
    : { opacity: 0, x, y, filter: `blur(${blur}px)` };

  return (
    <motion.div
      initial={initialState}
      whileInView={{ opacity: 1, x: 0, y: 0, filter: "blur(0px)" }}
      viewport={{ once, amount, margin }}
      transition={{ duration, delay, ease: [0.22, 1, 0.36, 1] }}
      className={className}
      {...rest}
    >
      {children}
    </motion.div>
  );
}
