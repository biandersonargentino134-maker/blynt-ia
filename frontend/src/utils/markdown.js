// Markdown mínimo e seguro (sem HTML): parágrafos, listas com "-" ou "*" ou "1.", **negrito**, `código`.
// Devolve estruturas que o React renderiza como elementos (nunca como HTML cru).
export function parseInline(text) {
  const parts = [];
  const re = /(\*\*[^*]+\*\*|`[^`]+`)/g;
  let last = 0;
  let m;
  while ((m = re.exec(text)) !== null) {
    if (m.index > last) parts.push({ type: 'text', text: text.slice(last, m.index) });
    const tok = m[0];
    if (tok.startsWith('**')) parts.push({ type: 'bold', text: tok.slice(2, -2) });
    else parts.push({ type: 'code', text: tok.slice(1, -1) });
    last = m.index + tok.length;
  }
  if (last < text.length) parts.push({ type: 'text', text: text.slice(last) });
  return parts;
}

export function parseMarkdown(source) {
  const blocks = [];
  let current = null;
  const flush = () => {
    if (current) blocks.push(current);
    current = null;
  };
  for (const raw of String(source ?? '').replace(/\r\n/g, '\n').split('\n')) {
    const line = raw.trimEnd();
    if (!line.trim()) {
      flush();
      continue;
    }
    const bullet = /^\s*[-*]\s+(.*)$/.exec(line);
    const numbered = /^\s*\d+[.)]\s+(.*)$/.exec(line);
    if (bullet || numbered) {
      const kind = bullet ? 'ul' : 'ol';
      if (!current || current.type !== kind) {
        flush();
        current = { type: kind, items: [] };
      }
      current.items.push(parseInline((bullet ?? numbered)[1]));
    } else {
      if (!current || current.type !== 'p') {
        flush();
        current = { type: 'p', lines: [] };
      }
      current.lines.push(parseInline(line.trim()));
    }
  }
  flush();
  return blocks;
}
