"use client";

/* eslint-disable @next/next/no-img-element */
import { clsx } from "clsx";
import { X, ZoomIn } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import ReactMarkdown from "react-markdown";
import rehypeHighlight from "rehype-highlight";
import rehypeKatex from "rehype-katex";
import remarkGfm from "remark-gfm";
import remarkMath from "remark-math";

export type CardTextSize = "sm" | "md" | "lg";

interface CardRendererProps {
  content: string;
  className?: string;
  compact?: boolean;
  side?: "front" | "back";
  size?: CardTextSize;
}

const DATA_IMAGE_RE =
  /^data:image\/(png|jpeg|jpg|webp|gif);base64,[a-z0-9+/=]+$/i;

function safeUrlTransform(url: string): string {
  const trimmed = url.trim();
  if (
    trimmed.startsWith("http://") ||
    trimmed.startsWith("https://") ||
    trimmed.startsWith("mailto:") ||
    trimmed.startsWith("#cloze-") ||
    DATA_IMAGE_RE.test(trimmed)
  ) {
    return trimmed;
  }
  return "";
}

function preprocessCloze(raw: string, side?: "front" | "back"): string {
  const segments = raw.split(/(```[\s\S]*?```|`[^`]*`)/g);
  return segments
    .map((segment, index) => {
      if (index % 2 === 1) return segment;
      return segment.replace(
        /\{\{(?:c\d+::)?([\s\S]+?)(?:::([\s\S]+?))?\}\}/g,
        (_match, answer: string, hint?: string) => {
          const cleanAnswer = answer.trim();
          const cleanHint = hint?.trim();
          if (side === "front") {
            return `[${cleanHint || "···"}](#cloze-blank)`;
          }
          return `[${cleanAnswer}](#cloze-answer)`;
        }
      );
    })
    .join("");
}

export function CardRenderer({
  content,
  className,
  compact = false,
  side,
  size = "md",
}: CardRendererProps) {
  const [zoomedSrc, setZoomedSrc] = useState<string | null>(null);
  const [zoomedAlt, setZoomedAlt] = useState<string>("");

  const processed = useMemo(
    () => preprocessCloze(content, side),
    [content, side]
  );

  useEffect(() => {
    if (!zoomedSrc) return;
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") {
        e.stopPropagation();
        setZoomedSrc(null);
      }
    }
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [zoomedSrc]);

  const sizeClass = compact
    ? "text-sm leading-relaxed"
    : size === "sm"
      ? "text-sm sm:text-[15px]"
      : size === "lg"
        ? "text-lg sm:text-xl"
        : "text-[15px] sm:text-base";

  return (
    <>
      <div className={clsx("card-markdown", sizeClass, className)}>
        <ReactMarkdown
          remarkPlugins={[remarkGfm, remarkMath]}
          rehypePlugins={[rehypeKatex, rehypeHighlight]}
          urlTransform={safeUrlTransform}
          components={{
            a: ({ href, children }) => {
              if (href === "#cloze-blank") {
                return <span className="cloze-blank">[ {children} ]</span>;
              }
              if (href === "#cloze-answer") {
                return <span className="cloze-answer">{children}</span>;
              }
              return (
                <a
                  href={href}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={(e) => e.stopPropagation()}
                  className="text-accent underline underline-offset-2"
                >
                  {children}
                </a>
              );
            },
            img: ({ src, alt }) => {
              const imgSrc = typeof src === "string" ? src : "";
              if (!imgSrc) return null;
              return (
                <span className="group/img relative my-3 flex justify-center">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setZoomedSrc(imgSrc);
                      setZoomedAlt(alt || "Card diagram");
                    }}
                    className="relative overflow-hidden rounded-xl border border-border bg-bg p-1 transition-colors hover:border-accent"
                    title="Inspect diagram"
                  >
                    <img
                      src={imgSrc}
                      alt={alt || "Flashcard diagram"}
                      className={clsx(
                        "w-auto max-w-full rounded-lg object-contain",
                        compact ? "max-h-36" : "max-h-56 sm:max-h-72"
                      )}
                    />
                    <span className="pointer-events-none absolute right-2.5 bottom-2.5 inline-flex items-center gap-1 rounded-md bg-black/75 px-1.5 py-0.5 font-mono text-[10px] text-white opacity-80 backdrop-blur-xs transition-opacity group-hover/img:opacity-100">
                      <ZoomIn className="h-3 w-3" />
                      Zoom
                    </span>
                  </button>
                </span>
              );
            },
          }}
        >
          {processed}
        </ReactMarkdown>
      </div>

      {zoomedSrc && (
        <div
          className="fixed inset-0 z-[70] flex items-center justify-center bg-black/85 p-4 backdrop-blur-xs"
          onClick={(e) => {
            e.stopPropagation();
            setZoomedSrc(null);
          }}
          role="dialog"
          aria-modal="true"
          aria-label="Zoomed diagram"
        >
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setZoomedSrc(null);
            }}
            className="absolute top-4 right-4 flex h-10 w-10 items-center justify-center rounded-full border border-white/20 bg-black/60 text-white transition-colors hover:bg-black/80"
            aria-label="Close zoomed diagram"
          >
            <X className="h-5 w-5" />
          </button>

          <img
            src={zoomedSrc}
            alt={zoomedAlt}
            onClick={(e) => e.stopPropagation()}
            className="max-h-[88dvh] max-w-[94vw] rounded-xl border border-white/15 bg-surface object-contain shadow-2xl"
          />
        </div>
      )}
    </>
  );
}
