'use client';

import type { ReactNode } from 'react';

interface EmbedMarkdownContentProps {
  content: string;
}

type Block =
  | { type: 'paragraph'; lines: string[] }
  | { type: 'ul'; items: Array<{ text: string; nested: boolean }> }
  | { type: 'ol'; items: string[] };

const INLINE_TOKEN_REGEX = /(\*\*[^*]+\*\*|`[^`]+`|\*[^*\n]+\*)/g;
const UNORDERED_ITEM_REGEX = /^(\s*)[-*]\s+(.+)$/;
const ORDERED_ITEM_REGEX = /^\s*\d+\.\s+(.+)$/;

function renderInline(text: string): ReactNode[] {
  const parts = text.split(INLINE_TOKEN_REGEX);

  return parts.map((part, index) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return (
        <strong key={index} className="font-semibold">
          {part.slice(2, -2)}
        </strong>
      );
    }

    if (part.startsWith('`') && part.endsWith('`') && part.length > 2) {
      return (
        <code
          key={index}
          className="rounded bg-background/70 px-1 py-0.5 font-mono text-xs"
        >
          {part.slice(1, -1)}
        </code>
      );
    }

    if (part.startsWith('*') && part.endsWith('*') && part.length > 2) {
      return <em key={index}>{part.slice(1, -1)}</em>;
    }

    return part;
  });
}

function parseBlocks(content: string): Block[] {
  const lines = content.replace(/\r\n/g, '\n').split('\n');
  const blocks: Block[] = [];

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();

    if (trimmed.length === 0) {
      blocks.push({ type: 'paragraph', lines: [] });
      continue;
    }

    const ulMatch = rawLine.match(UNORDERED_ITEM_REGEX);
    if (ulMatch) {
      const nested = ulMatch[1].length >= 2;
      const itemText = ulMatch[2].trim();
      const last = blocks[blocks.length - 1];
      if (last && last.type === 'ul') {
        last.items.push({ text: itemText, nested });
      } else {
        blocks.push({ type: 'ul', items: [{ text: itemText, nested }] });
      }
      continue;
    }

    const olMatch = rawLine.match(ORDERED_ITEM_REGEX);
    if (olMatch) {
      const itemText = olMatch[1].trim();
      const last = blocks[blocks.length - 1];
      if (last && last.type === 'ol') {
        last.items.push(itemText);
      } else {
        blocks.push({ type: 'ol', items: [itemText] });
      }
      continue;
    }

    const last = blocks[blocks.length - 1];
    if (last && last.type === 'paragraph') {
      last.lines.push(trimmed);
    } else {
      blocks.push({ type: 'paragraph', lines: [trimmed] });
    }
  }

  return blocks.filter(
    (block) => block.type !== 'paragraph' || block.lines.length > 0,
  );
}

export function EmbedMarkdownContent({ content }: EmbedMarkdownContentProps) {
  const blocks = parseBlocks(content);

  return (
    <div className="space-y-2 leading-relaxed">
      {blocks.map((block, blockIndex) => {
        if (block.type === 'ul') {
          return (
            <ul
              key={blockIndex}
              className="list-disc space-y-1 pl-4 marker:text-muted-foreground"
            >
              {block.items.map((item, itemIndex) => (
                <li
                  key={itemIndex}
                  className={item.nested ? 'ml-4 list-[circle]' : undefined}
                >
                  {renderInline(item.text)}
                </li>
              ))}
            </ul>
          );
        }

        if (block.type === 'ol') {
          return (
            <ol
              key={blockIndex}
              className="list-decimal space-y-1 pl-4 marker:text-muted-foreground"
            >
              {block.items.map((item, itemIndex) => (
                <li key={itemIndex}>{renderInline(item)}</li>
              ))}
            </ol>
          );
        }

        return (
          <p key={blockIndex} className="whitespace-pre-line">
            {block.lines.map((line, lineIndex) => (
              <span key={lineIndex}>
                {lineIndex > 0 ? '\n' : null}
                {renderInline(line)}
              </span>
            ))}
          </p>
        );
      })}
    </div>
  );
}
