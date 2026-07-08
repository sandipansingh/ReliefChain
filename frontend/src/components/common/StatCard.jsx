/**
 * StatCard.jsx — Metric card with animated number reveal.
 */

import { useEffect, useRef, useState } from "react";
import { motion } from "framer-motion";
import Card from "./Card";

function useCountUp(target, duration = 1200) {
  const [value, setValue] = useState(0);
  const rafRef = useRef(null);

  useEffect(() => {
    if (target == null || isNaN(target)) return;
    const start = performance.now();
    const from = 0;

    function tick(now) {
      const elapsed = now - start;
      const progress = Math.min(elapsed / duration, 1);
      const eased = 1 - Math.pow(1 - progress, 3);
      setValue(Math.floor(from + eased * target));
      if (progress < 1) {
        rafRef.current = requestAnimationFrame(tick);
      } else {
        setValue(target);
      }
    }
    rafRef.current = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafRef.current);
  }, [target, duration]);

  return value;
}

export default function StatCard({
  label,
  value,
  unit = "",
  prefix = "",
  icon: Icon,
  accent = "amber",
  animate = true,
  className = "",
}) {
  const numericValue =
    typeof value === "number" ? value : parseFloat(value) || 0;
  const displayed = animate ? useCountUp(numericValue) : numericValue;

  const accentClasses = {
    amber: {
      icon: "text-amber bg-amber/10 border-amber/20",
      chip: "bg-amber/10",
    },
    cyan: {
      icon: "text-cyan  bg-cyan/10  border-cyan/20",
      chip: "bg-cyan/10",
    },
    success: {
      icon: "text-success bg-success/10 border-success/20",
      chip: "bg-success/10",
    },
    ember: {
      icon: "text-ember bg-ember/10 border-ember/20",
      chip: "bg-ember/10",
    },
  };
  const ac = accentClasses[accent] ?? accentClasses.amber;

  return (
    <Card
      hover
      className={["p-5 sm:p-6 relative overflow-hidden", className].join(" ")}
    >
      <div
        className={[
          "absolute -right-6 -top-6 w-20 h-20 rounded-full blur-2xl",
          ac.chip,
        ].join(" ")}
        aria-hidden="true"
      />
      <div className="flex items-start justify-between">
        <div>
          <p className="text-text-muted text-[11px] font-mono uppercase tracking-[0.18em] mb-2">
            {label}
          </p>
          <motion.p
            className="text-3xl sm:text-[2rem] font-display font-bold counter-number text-text leading-none"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.4 }}
          >
            {prefix}
            {typeof value === "string" && isNaN(parseFloat(value))
              ? value
              : displayed.toLocaleString()}
            {unit && (
              <span className="text-lg text-text-muted ml-1">{unit}</span>
            )}
          </motion.p>
        </div>
        {Icon && (
          <div
            className={[
              "flex-shrink-0 w-10 h-10 rounded-xl border flex items-center justify-center",
              ac.icon,
            ].join(" ")}
          >
            <Icon className="w-5 h-5" />
          </div>
        )}
      </div>
    </Card>
  );
}
