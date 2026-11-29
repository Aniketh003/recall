"use client";

import { clsx } from "clsx";
import {
  forwardRef,
  type InputHTMLAttributes,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes,
} from "react";

const BASE_CONTROL_CLASSES =
  "w-full rounded-lg border border-border bg-bg text-ink outline-hidden transition-colors placeholder:text-ink-tertiary focus:border-accent disabled:opacity-50";

export const Input = forwardRef<
  HTMLInputElement,
  InputHTMLAttributes<HTMLInputElement>
>(function Input({ className, ...props }, ref) {
  return (
    <input
      ref={ref}
      className={clsx(BASE_CONTROL_CLASSES, "px-3.5 py-2 text-sm", className)}
      {...props}
    />
  );
});

export const Textarea = forwardRef<
  HTMLTextAreaElement,
  TextareaHTMLAttributes<HTMLTextAreaElement>
>(function Textarea({ className, ...props }, ref) {
  return (
    <textarea
      ref={ref}
      className={clsx(BASE_CONTROL_CLASSES, "p-3 text-sm", className)}
      {...props}
    />
  );
});

export const Select = forwardRef<
  HTMLSelectElement,
  SelectHTMLAttributes<HTMLSelectElement>
>(function Select({ className, children, ...props }, ref) {
  return (
    <select
      ref={ref}
      className={clsx(
        "rounded-lg border border-border bg-surface px-3 py-2 text-xs font-medium text-ink outline-hidden transition-colors focus:border-accent disabled:opacity-50",
        className
      )}
      {...props}
    >
      {children}
    </select>
  );
});
