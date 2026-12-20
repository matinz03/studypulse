import { Fragment, useState, type ReactNode } from 'react';
import { Check, Copy, Download, WrapText } from 'lucide-react';

function CodeBlock({ lang, code }: { lang: string; code: string }) {
  const [copied, setCopied] = useState(false);
  const [wrapped, setWrapped] = useState(false);
  async function copy() {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      // Clipboard API may be unavailable in restricted contexts.
    }
  }
  return (
    <div className="vault-md-code-wrap">
      <div className="vault-md-code-head">
        <span className="vault-md-code-lang">{lang || 'code'}</span>
        <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
          <button
            type="button"
            className="vault-md-code-copy"
            onClick={() => setWrapped((v) => !v)}
            aria-pressed={wrapped}
            aria-label="Toggle line wrap"
            title={wrapped ? 'Disable line wrap' : 'Wrap long lines'}
          >
            <WrapText size={13} aria-hidden="true" />
            <span>{wrapped ? 'Wrapped' : 'Wrap'}</span>
          </button>
          <button type="button" className="vault-md-code-copy" onClick={() => void copy()} aria-label="Copy code">
            {copied ? <Check size={13} aria-hidden="true" /> : <Copy size={13} aria-hidden="true" />}
            <span>{copied ? 'Copied' : 'Copy'}</span>
          </button>
        </div>
      </div>
      <pre style={wrapped ? { whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' } : undefined}>
        <code>{code}</code>
      </pre>
    </div>
  );
}

function MarkdownTable({
  headers,
  rows,
  baseUrl,
  keyPrefix,
}: {
  headers: string[];
  rows: string[][];
  baseUrl?: string;
  keyPrefix: string;
}) {
  const [copied, setCopied] = useState(false);
  function buildCsv() {
    const csvCell = (val: string) => {
      const safe = /^[=+\-@\t\r]/.test(val) ? `'${val}` : val;
      return `"${safe.replace(/"/g, '""')}"`;
    };
    return [headers, ...rows].map((row) => headers.map((_, col) => csvCell(row[col] ?? '')).join(',')).join('\n');
  }
  async function copyCsv() {
    try {
      await navigator.clipboard.writeText(buildCsv());
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch { /* ignore */ }
  }
  function downloadCsv() {
    const blob = new Blob([buildCsv()], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `studypulse-table-${rows.length}r.csv`;
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  return (
    <div className="vault-md-table-wrap">
      <div className="vault-md-code-head">
        <span className="vault-md-code-lang">table ({rows.length} rows)</span>
        <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
          <button type="button" className="vault-md-code-copy" onClick={downloadCsv} aria-label="Download table as CSV">
            <Download size={13} aria-hidden="true" />
            <span>Save</span>
          </button>
          <button type="button" className="vault-md-code-copy" onClick={() => void copyCsv()} aria-label="Copy table as CSV">
            {copied ? <Check size={13} aria-hidden="true" /> : <Copy size={13} aria-hidden="true" />}
            <span>{copied ? 'Copied' : 'CSV'}</span>
          </button>
        </div>
      </div>
      <table className="vault-md-table">
        <thead>
          <tr>
            {headers.map((header, col) => (
              <th key={col}>{renderInline(header, `th-${keyPrefix}-${col}`, baseUrl)}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, r) => (
            <tr key={r}>
              {headers.map((_, col) => (
                <td key={col}>{renderInline(row[col] ?? '', `td-${keyPrefix}-${r}-${col}`, baseUrl)}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function resolveHref(url: string, baseUrl?: string): string | null {
  const trimmed = url.trim();
  if (trimmed.startsWith('/') && !trimmed.startsWith('//') && !trimmed.includes('\\')) {
    return baseUrl ? baseUrl.replace(/\/$/, '') + trimmed : trimmed;
  }
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:' ? trimmed : null;
  } catch {
    return null;
  }
}

function renderInline(text: string, keyPrefix: string, baseUrl?: string): ReactNode[] {
  const nodes: ReactNode[] = [];
  const pattern =
    /(`[^`\n]+`|\*\*\*[^*\n]+\*\*\*|\*\*[^*\n]+\*\*|__[^_\n]+__|~~[^~\n]+~~|\*[^*\n]+\*|_[^_\n]+_|\[[^\]\n]+\]\([^)\s]+\))/g;
  let last = 0;
  let match: RegExpExecArray | null;
  let idx = 0;

  while ((match = pattern.exec(text)) !== null) {
    if (match.index > last) {
      nodes.push(text.slice(last, match.index));
    }
    const token = match[0];
    const key = `${keyPrefix}-${idx++}`;

    if (token.startsWith('`') && token.endsWith('`')) {
      nodes.push(
        <code key={key} className="vault-md-inline-code">
          {token.slice(1, -1)}
        </code>
      );
    } else if (token.startsWith('***') && token.endsWith('***')) {
      nodes.push(
        <strong key={key}>
          <em>{renderInline(token.slice(3, -3), key, baseUrl)}</em>
        </strong>
      );
    } else if ((token.startsWith('**') && token.endsWith('**')) || (token.startsWith('__') && token.endsWith('__'))) {
      nodes.push(<strong key={key}>{renderInline(token.slice(2, -2), key, baseUrl)}</strong>);
    } else if (token.startsWith('~~') && token.endsWith('~~')) {
      nodes.push(<del key={key}>{renderInline(token.slice(2, -2), key, baseUrl)}</del>);
    } else if ((token.startsWith('*') && token.endsWith('*')) || (token.startsWith('_') && token.endsWith('_'))) {
      nodes.push(<em key={key}>{renderInline(token.slice(1, -1), key, baseUrl)}</em>);
    } else if (token.startsWith('[')) {
      const sep = token.indexOf('](');
      const label = token.slice(1, sep);
      const href = resolveHref(token.slice(sep + 2, -1), baseUrl);
      if (href) {
        let hostTitle = href;
        try { hostTitle = new URL(href).hostname; } catch { /* keep href */ }
        nodes.push(
          <a key={key} href={href} target="_blank" rel="noopener noreferrer" title={`Opens ${hostTitle}`}>
            {renderInline(label, key, baseUrl)}
          </a>
        );
      } else {
        nodes.push(token);
      }
    } else {
      nodes.push(token);
    }
    last = match.index + token.length;
  }

  if (last < text.length) {
    nodes.push(text.slice(last));
  }
  return nodes;
}

function splitTableRow(line: string): string[] {
  const trimmed = line.trim().replace(/^\|/, '').replace(/(?<!\\)\|$/, '');
  return trimmed.split(/(?<!\\)\|/).map((cell) => cell.replace(/\\\|/g, '|').trim());
}

function isTableSeparator(line: string): boolean {
  const trimmed = line.trim();
  if (!trimmed.includes('-')) return false;
  const cells = splitTableRow(trimmed);
  return cells.length > 0 && cells.every((cell) => /^:?-{2,}:?$/.test(cell));
}

function isBlockStart(line: string, nextLine: string | undefined): boolean {
  const trimmed = line.trim();
  if (!trimmed) return true;
  if (/^```/.test(trimmed)) return true;
  if (/^#{1,6}\s+/.test(trimmed)) return true;
  if (/^(?:-{3,}|\*{3,}|_{3,})$/.test(trimmed)) return true;
  if (/^>\s?/.test(trimmed)) return true;
  if (/^[-*+]\s+/.test(trimmed)) return true;
  if (/^\d+\.\s+/.test(trimmed)) return true;
  if (trimmed.includes('|') && nextLine !== undefined && isTableSeparator(nextLine)) return true;
  return false;
}

export function MarkdownContent({ text, baseUrl }: { text: string; baseUrl?: string }) {
  const lines = text.replace(/\r\n?/g, '\n').split('\n');
  const blocks: ReactNode[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];
    const trimmed = line.trim();

    if (!trimmed) {
      i++;
      continue;
    }

    // Fenced code block (also gracefully renders unclosed blocks while streaming)
    const fenceMatch = /^```([^\s`]*)/.exec(trimmed);
    if (fenceMatch) {
      const lang = fenceMatch[1];
      const codeLines: string[] = [];
      i++;
      while (i < lines.length && !/^```\s*$/.test(lines[i].trim())) {
        codeLines.push(lines[i]);
        i++;
      }
      if (i < lines.length) i++;
      blocks.push(<CodeBlock key={`code-${i}`} lang={lang} code={codeLines.join('\n')} />);
      continue;
    }

    // Horizontal rule
    if (/^(?:-{3,}|\*{3,}|_{3,})$/.test(trimmed)) {
      blocks.push(<hr key={`hr-${i}`} className="vault-md-hr" />);
      i++;
      continue;
    }

    // Heading (# through ######)
    const headingMatch = /^(#{1,6})\s+(.+?)\s*#*$/.exec(trimmed);
    if (headingMatch) {
      const level = headingMatch[1].length;
      const content = renderInline(headingMatch[2], `h-${i}`, baseUrl);
      if (level <= 2) {
        blocks.push(<h4 key={`h-${i}`} className="vault-md-h1">{content}</h4>);
      } else if (level === 3) {
        blocks.push(<h5 key={`h-${i}`} className="vault-md-h2">{content}</h5>);
      } else {
        blocks.push(<h6 key={`h-${i}`} className="vault-md-h3">{content}</h6>);
      }
      i++;
      continue;
    }

    // GFM Table
    if (trimmed.includes('|') && i + 1 < lines.length && isTableSeparator(lines[i + 1])) {
      const headers = splitTableRow(line);
      const rows: string[][] = [];
      i += 2;
      while (i < lines.length && lines[i].trim() && lines[i].includes('|')) {
        rows.push(splitTableRow(lines[i]));
        i++;
      }
      blocks.push(
        <MarkdownTable key={`tbl-${i}`} keyPrefix={String(i)} headers={headers} rows={rows} baseUrl={baseUrl} />
      );
      continue;
    }

    // Blockquote
    if (/^>\s?/.test(trimmed)) {
      const quoteLines: string[] = [];
      while (i < lines.length && /^>\s?/.test(lines[i].trim())) {
        quoteLines.push(lines[i].trim().replace(/^>\s?/, ''));
        i++;
      }
      blocks.push(
        <blockquote key={`bq-${i}`} className="vault-md-quote">
          <MarkdownContent text={quoteLines.join('\n')} baseUrl={baseUrl} />
        </blockquote>
      );
      continue;
    }

    // Unordered list
    if (/^[-*+]\s+/.test(trimmed)) {
      const items: ReactNode[] = [];
      let itemIdx = 0;
      while (i < lines.length) {
        const ulMatch = /^(\s*)[-*+]\s+(.*)$/.exec(lines[i]);
        if (!ulMatch) break;
        const indent = ulMatch[1].length;
        const itemText = [ulMatch[2]];
        i++;
        while (
          i < lines.length &&
          lines[i].trim() &&
          !/^[-*+]\s+/.test(lines[i].trim()) &&
          !/^\d+\.\s+/.test(lines[i].trim()) &&
          !/^```/.test(lines[i].trim()) &&
          !/^#{1,6}\s+/.test(lines[i].trim())
        ) {
          itemText.push(lines[i].trim());
          i++;
        }
        items.push(
          <li key={itemIdx++} style={indent >= 2 ? { marginInlineStart: '1.1rem' } : undefined}>
            {renderInline(itemText.join(' '), `ul-${i}-${itemIdx}`, baseUrl)}
          </li>
        );
      }
      blocks.push(
        <ul key={`ul-${i}`} className="vault-md-list vault-md-ul">
          {items}
        </ul>
      );
      continue;
    }

    // Ordered list
    if (/^\d+\.\s+/.test(trimmed)) {
      const items: ReactNode[] = [];
      let itemIdx = 0;
      while (i < lines.length) {
        const olMatch = /^(\s*)\d+\.\s+(.*)$/.exec(lines[i]);
        if (!olMatch) break;
        const indent = olMatch[1].length;
        const itemText = [olMatch[2]];
        i++;
        while (
          i < lines.length &&
          lines[i].trim() &&
          !/^[-*+]\s+/.test(lines[i].trim()) &&
          !/^\d+\.\s+/.test(lines[i].trim()) &&
          !/^```/.test(lines[i].trim()) &&
          !/^#{1,6}\s+/.test(lines[i].trim())
        ) {
          itemText.push(lines[i].trim());
          i++;
        }
        items.push(
          <li key={itemIdx++} style={indent >= 2 ? { marginInlineStart: '1.1rem' } : undefined}>
            {renderInline(itemText.join(' '), `ol-${i}-${itemIdx}`, baseUrl)}
          </li>
        );
      }
      blocks.push(
        <ol key={`ol-${i}`} className="vault-md-list vault-md-ol">
          {items}
        </ol>
      );
      continue;
    }

    // Paragraph
    const paraLines: string[] = [];
    while (i < lines.length && !isBlockStart(lines[i], lines[i + 1])) {
      paraLines.push(lines[i]);
      i++;
    }
    if (!paraLines.length) {
      paraLines.push(line);
      i++;
    }
    blocks.push(
      <p key={`p-${i}`} className="vault-md-p">
        {paraLines.map((pLine, lineIdx) => (
          <Fragment key={lineIdx}>
            {lineIdx > 0 && <br />}
            {renderInline(pLine, `p-${i}-${lineIdx}`, baseUrl)}
          </Fragment>
        ))}
      </p>
    );
  }

  return <div className="vault-md">{blocks}</div>;
}
