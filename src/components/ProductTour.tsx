"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, X } from "lucide-react";

export interface TourStep {
  target: string;
  title: string;
  description: string;
}

interface ProductTourProps {
  open: boolean;
  steps: TourStep[];
  onStepChange?: (step: TourStep) => void;
  onClose: () => void;
}

export function ProductTour({ open, steps, onStepChange, onClose }: ProductTourProps) {
  const [index, setIndex] = useState(0);
  const [rect, setRect] = useState<DOMRect | null>(null);
  const onStepChangeRef = useRef(onStepChange);
  onStepChangeRef.current = onStepChange;

  useEffect(() => {
    if (open) setIndex(0);
  }, [open]);

  const step = steps[index];

  useEffect(() => {
    if (!open || !step) return;
    onStepChangeRef.current?.(step);

    const measure = () => {
      const el = document.querySelector(`[data-tour="${step.target}"]`);
      setRect(el ? el.getBoundingClientRect() : null);
    };

    const el = document.querySelector(`[data-tour="${step.target}"]`);
    el?.scrollIntoView({ behavior: "smooth", block: "center" });

    const t1 = setTimeout(measure, 120);
    const t2 = setTimeout(measure, 320);
    window.addEventListener("resize", measure);
    window.addEventListener("scroll", measure, true);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
      window.removeEventListener("resize", measure);
      window.removeEventListener("scroll", measure, true);
    };
  }, [open, index, step]);

  if (!open || !step) return null;

  const pad = 6;
  const vw = typeof window !== "undefined" ? window.innerWidth : 1200;
  const vh = typeof window !== "undefined" ? window.innerHeight : 800;

  const cardWidth = Math.min(340, vw - 24);
  let cardTop = rect ? rect.bottom + 14 : vh / 2 - 95;
  if (rect && cardTop + 190 > vh) {
    cardTop = Math.max(12, rect.top - 190);
  }
  const rawLeft = rect ? rect.left : vw / 2 - cardWidth / 2;
  const cardLeft = Math.min(Math.max(12, rawLeft), vw - cardWidth - 12);

  return (
    <div className="fixed inset-0 z-50">
      <div className="fixed inset-0" onClick={onClose} />

      {rect ? (
        <div
          className="pointer-events-none fixed rounded-xl border-2 border-blue-500 transition-all duration-200"
          style={{
            top: rect.top - pad,
            left: rect.left - pad,
            width: rect.width + pad * 2,
            height: rect.height + pad * 2,
            boxShadow: "0 0 0 9999px rgba(15, 23, 42, 0.52), 0 0 24px rgba(37, 99, 235, 0.35)",
          }}
        />
      ) : (
        <div className="pointer-events-none fixed inset-0 bg-slate-900/50" />
      )}

      <div
        className="fixed z-50 rounded-2xl border border-blue-200 bg-white p-4 shadow-2xl transition-all duration-200 dark:border-blue-500/40 dark:bg-slate-900"
        style={{ top: cardTop, left: cardLeft, width: cardWidth }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between text-[11px]">
          <span className="font-semibold text-blue-600 dark:text-blue-400">
            Step {index + 1} of {steps.length}
          </span>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-400 hover:text-slate-700 dark:hover:text-white"
            title="Close tour"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <h3 className="mt-1.5 text-sm font-bold text-slate-900 dark:text-white">{step.title}</h3>
        <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
          {step.description}
        </p>

        <div className="mt-4 flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => setIndex((i) => Math.max(0, i - 1))}
            disabled={index === 0}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50 disabled:opacity-40 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Back
          </button>

          {index < steps.length - 1 ? (
            <button
              type="button"
              onClick={() => setIndex((i) => i + 1)}
              className="inline-flex items-center gap-1 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-500"
            >
              Next <ArrowRight className="h-3.5 w-3.5" />
            </button>
          ) : (
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-500"
            >
              Finish
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
