'use client';

import { Fragment, type ReactNode } from 'react';

/**
 * 把助手回复里的 Markdown（**加粗**、# 标题、- 列表、1. 编号、[链接](url)）渲染成排版，
 * 不显示原始符号。只生成 React 元素，不插入 HTML，安全。
 */
export function stripMarkdown(text: string): string {
  return text
    .replace(/\*\*(.+?)\*\*/g, '$1')
    .replace(/__(.+?)__/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\[([^\]]+)\]\((https?:[^)]+)\)/g, '$1（$2）')
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/^\s*[-*•]\s+/gm, '· ')
    .replace(/^\s*>\s?/gm, '')
    .replace(/^\s*(-{3,}|\*{3,})\s*$/gm, '');
}

function inline(text: string, key: string): ReactNode[] {
  const out: ReactNode[] = [];
  const re = /\*\*(.+?)\*\*|__(.+?)__|`([^`]+)`|\[([^\]]+)\]\((https?:[^)\s]+)\)/g;
  let last = 0;
  let m: RegExpExecArray | null;
  let i = 0;
  while ((m = re.exec(text))) {
    if (m.index > last) out.push(text.slice(last, m.index));
    const k = `${key}-${i++}`;
    if (m[1] ?? m[2]) out.push(<strong key={k}>{inline(m[1] ?? m[2], k)}</strong>);
    else if (m[3]) out.push(<code key={k}>{m[3]}</code>);
    else if (m[4]) out.push(<a key={k} href={m[5]} target="_blank" rel="noreferrer">{m[4]}</a>);
    last = re.lastIndex;
  }
  if (last < text.length) out.push(text.slice(last));
  // 落单的 ** 也去掉
  return out.map((x) => (typeof x === 'string' ? x.replace(/\*\*/g, '') : x));
}

type Block = { kind: 'p' | 'h' | 'ul' | 'ol' | 'quote'; lines: string[] };

export default function Markdown({ text }: { text: string }) {
  const blocks: Block[] = [];
  const push = (kind: Block['kind'], line: string) => {
    const last = blocks[blocks.length - 1];
    if (last && last.kind === kind && kind !== 'h') last.lines.push(line);
    else blocks.push({ kind, lines: [line] });
  };
  for (const raw of text.replace(/\r/g, '').split('\n')) {
    const line = raw.trimEnd();
    if (!line.trim() || /^\s*(-{3,}|\*{3,}|_{3,})\s*$/.test(line)) {
      blocks.push({ kind: 'p', lines: [] });
      continue;
    }
    let m: RegExpMatchArray | null;
    if ((m = line.match(/^\s*#{1,6}\s+(.*)$/))) push('h', m[1]);
    else if ((m = line.match(/^\s*[-*•]\s+(.*)$/))) push('ul', m[1]);
    else if ((m = line.match(/^\s*\d+[.)、]\s+(.*)$/))) push('ol', m[1]);
    else if ((m = line.match(/^\s*>\s?(.*)$/))) push('quote', m[1]);
    else push('p', line);
  }
  return (
    <div className="md">
      {blocks
        .filter((b) => b.lines.length)
        .map((b, bi) => {
          const k = `b${bi}`;
          if (b.kind === 'h') return <p key={k} className="md-h">{inline(b.lines[0].replace(/\*\*/g, ''), k)}</p>;
          if (b.kind === 'ul')
            return (
              <ul key={k}>
                {b.lines.map((l, i) => <li key={i}>{inline(l, `${k}-${i}`)}</li>)}
              </ul>
            );
          if (b.kind === 'ol')
            return (
              <ol key={k}>
                {b.lines.map((l, i) => <li key={i}>{inline(l, `${k}-${i}`)}</li>)}
              </ol>
            );
          if (b.kind === 'quote') return <blockquote key={k}>{b.lines.map((l, i) => <Fragment key={i}>{i > 0 && <br />}{inline(l, `${k}-${i}`)}</Fragment>)}</blockquote>;
          return <p key={k}>{b.lines.map((l, i) => <Fragment key={i}>{i > 0 && <br />}{inline(l, `${k}-${i}`)}</Fragment>)}</p>;
        })}
    </div>
  );
}
