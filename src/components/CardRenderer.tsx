"use client";

import ReactMarkdown from "react-markdown";
import rehypeHighlight from "rehype-highlight";
import rehypeKatex from "rehype-katex";
import remarkGfm from "remark-gfm";
import remarkMath from "remark-math";
import { clsx } from "clsx";

interface CardRendererProps {
  content: string;
  className?: string;
  compact?: boolean;
}

export function CardRenderer({
  content,
  className,
  compact = false,
}: CardRendererProps) {
  return (
    <div
      className={clsx(
        "card-markdown",
        compact && "text-sm leading-relaxed",
        className
      )}
    >
      <ReactMarkdown
        remarkPlugins={[remarkGfm, remarkMath]}
        rehypePlugins={[rehypeKatex, rehypeHighlight]}
      >
        {content}
      </ReactMarkdown>
    </div>
  );
}
