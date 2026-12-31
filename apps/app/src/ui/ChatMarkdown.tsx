import type { ReactNode } from 'react';
import { Code, CodeBlock } from './Code';
import styles from './ChatMarkdown.module.css';

function renderInline(text: string, keyPrefix: string): ReactNode[] {
  const nodes: ReactNode[] = [];
  const pattern = /(`[^`]+`|\*\*[^*]+\*\*)/g;
  let last = 0;
  let match: RegExpExecArray | null;
  let index = 0;
  while ((match = pattern.exec(text))) {
    if (match.index > last) nodes.push(text.slice(last, match.index));
    const token = match[0];
    if (token.startsWith('`')) {
      nodes.push(<Code key={`${keyPrefix}-c-${index}`}>{token.slice(1, -1)}</Code>);
    } else {
      nodes.push(<strong key={`${keyPrefix}-b-${index}`}>{token.slice(2, -2)}</strong>);
    }
    last = match.index + token.length;
    index += 1;
  }
  if (last < text.length) nodes.push(text.slice(last));
  return nodes;
}

export function ChatMarkdown({ text }: { text: string }) {
  const blocks = text.split(/```/);
  return (
    <div className={styles.markdown}>
      {blocks.map((block, index) => {
        if (index % 2 === 1) {
          const newline = block.indexOf('\n');
          const code = newline >= 0 ? block.slice(newline + 1) : block;
          return <CodeBlock key={`code-${index}`}>{code.replace(/\n$/, '')}</CodeBlock>;
        }
        return block.split(/\n{2,}/).map((paragraph, paragraphIndex) => {
          const lines = paragraph.split('\n');
          const list = lines.every((line) => /^[-*]\s+/.test(line) || line.trim() === '');
          if (list && lines.some((line) => line.trim())) {
            return (
              <ul key={`p-${index}-${paragraphIndex}`} className={styles.list}>
                {lines
                  .filter((line) => line.trim())
                  .map((line, lineIndex) => (
                    <li key={`li-${lineIndex}`}>
                      {renderInline(
                        line.replace(/^[-*]\s+/, ''),
                        `${index}-${paragraphIndex}-${lineIndex}`,
                      )}
                    </li>
                  ))}
              </ul>
            );
          }
          const heading = /^(#{1,3})\s+(.+)$/.exec(lines[0] ?? '');
          const headingMarks = heading?.[1];
          const headingText = heading?.[2];
          if (headingMarks && headingText && lines.length === 1) {
            const Tag = headingMarks.length === 1 ? 'h2' : headingMarks.length === 2 ? 'h3' : 'h4';
            return (
              <Tag key={`p-${index}-${paragraphIndex}`} className={styles.heading}>
                {renderInline(headingText, `${index}-${paragraphIndex}-h`)}
              </Tag>
            );
          }
          return (
            <p key={`p-${index}-${paragraphIndex}`} className={styles.paragraph}>
              {lines.map((line, lineIndex) => (
                <span key={`l-${lineIndex}`}>
                  {lineIndex > 0 ? <br /> : null}
                  {renderInline(line, `${index}-${paragraphIndex}-${lineIndex}`)}
                </span>
              ))}
            </p>
          );
        });
      })}
    </div>
  );
}
