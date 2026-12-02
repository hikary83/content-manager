// v3.12.0: a small md reader for 말랑이 스토리 — the 소통 messages and the 소재 「보기」 (대본 · 스토리보드 · 필요이미지목록).
// Only what those files use: headings, paragraphs (a line break stays a line break), **bold**, `code`, ``` blocks, lists (one level
// inside another), tables, quotes, rules and links. The text is written by Lumi and by ChatGPT, so nothing is put in as HTML: parse()
// gives plain blocks (testable without a page) and render() makes each element and puts the text in as text. A link opens only for
// http(s) — anything else (javascript:, data:) stays as the words that were written. Pictures (![]()) stay links: no outside image loads.
(() => {
  'use strict';
  const INLINE = /`([^`\n]+)`|\*\*(.+?)\*\*|!?\[([^\]\n]+)\]\(([^)\s]+)\)|(https?:\/\/[^\s<>()]*[^\s<>().,;:!?'"」』)\]])/g;
  const safeHref = href => /^https?:\/\/[^\s]+$/i.test(href) ? href : '';
  function inline(text) {
    const out = []; let last = 0; let match;
    const re = new RegExp(INLINE.source, 'g'); // its own: bold and link words are read by a nested call
    while ((match = re.exec(text))) {
      if (match.index > last) out.push({ t: 'text', v: text.slice(last, match.index) });
      if (match[1] !== undefined) out.push({ t: 'code', v: match[1] });
      else if (match[2] !== undefined) out.push({ t: 'b', c: inline(match[2]) });
      else if (match[3] !== undefined) { const href = safeHref(match[4]); out.push(href ? { t: 'a', href, c: inline(match[3]) } : { t: 'text', v: match[0] }); }
      else out.push({ t: 'a', href: match[5], c: [{ t: 'text', v: match[5] }] });
      last = re.lastIndex;
    }
    if (last < text.length) out.push({ t: 'text', v: text.slice(last) });
    return out;
  }
  const cells = line => line.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map(cell => inline(cell.trim()));
  const isRule = line => /^\s*([-*_])(\s*\1){2,}\s*$/.test(line);
  const isSep = line => /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/.test(line);
  const LIST = /^(\s*)([-*•]|\d+[.)])\s+(.*)$/;
  function parse(text) {
    const lines = String(text || '').replace(/\r\n?/g, '\n').split('\n'); const blocks = []; let i = 0;
    while (i < lines.length) {
      const line = lines[i];
      if (!line.trim()) { i++; continue; }
      if (/^\s*```/.test(line)) { const body = []; i++; while (i < lines.length && !/^\s*```/.test(lines[i])) body.push(lines[i++]); i++; blocks.push({ t: 'code', v: body.join('\n') }); continue; }
      const heading = /^(#{1,6})\s+(.*?)\s*#*\s*$/.exec(line);
      if (heading) { blocks.push({ t: 'h', level: heading[1].length, c: inline(heading[2]) }); i++; continue; }
      if (isRule(line)) { blocks.push({ t: 'hr' }); i++; continue; }
      if (/^\s*\|/.test(line) && i + 1 < lines.length && isSep(lines[i + 1])) {
        const head = cells(line); const rows = []; i += 2;
        while (i < lines.length && /^\s*\|/.test(lines[i])) rows.push(cells(lines[i++]));
        blocks.push({ t: 'table', head, rows }); continue;
      }
      if (/^\s*>/.test(line)) { const body = []; while (i < lines.length && /^\s*>/.test(lines[i])) body.push(lines[i++].replace(/^\s*>\s?/, '')); blocks.push({ t: 'quote', blocks: parse(body.join('\n')) }); continue; }
      if (LIST.test(line)) {
        // Items at the first indent make the list; deeper ones go under the item above (one level is all these files use, more nest the same way).
        const base = LIST.exec(line)[1].length; const ordered = /\d/.test(LIST.exec(line)[2]); const start = ordered ? parseInt(LIST.exec(line)[2], 10) : 1; const items = [];
        while (i < lines.length) {
          const m = LIST.exec(lines[i]);
          if (m && m[1].length <= base + 1) { items.push({ c: inline(m[3]), sub: [] }); i++; continue; }
          if (m || (lines[i].trim() && /^\s{2,}/.test(lines[i]))) { // a deeper item or an indented line: under the last item
            const body = []; while (i < lines.length && lines[i].trim() && (/^\s{2,}/.test(lines[i]) && !(LIST.exec(lines[i]) && LIST.exec(lines[i])[1].length <= base + 1))) body.push(lines[i++].replace(/^\s{2,4}/, ''));
            if (items.length) items[items.length - 1].sub.push(...parse(body.join('\n'))); else blocks.push(...parse(body.join('\n')));
            continue;
          }
          break;
        }
        blocks.push(ordered ? { t: 'ol', start, items } : { t: 'ul', items }); continue;
      }
      const body = [];
      while (i < lines.length && lines[i].trim() && !/^(#{1,6})\s/.test(lines[i]) && !/^\s*```/.test(lines[i]) && !LIST.test(lines[i]) && !/^\s*>/.test(lines[i]) && !(/^\s*\|/.test(lines[i]) && isSep(lines[i + 1] || ''))) body.push(lines[i++].trim());
      blocks.push({ t: 'p', c: body.flatMap((part, n) => n ? [{ t: 'br' }, ...inline(part)] : inline(part)) });
    }
    return blocks;
  }
  // hooks.link(href, words) may return a node to stand for that link (the 소통 page turns a link to another message into a jump chip).
  function render(blocks, hooks = {}, doc = document) {
    const el = (tag, cls) => { const node = doc.createElement(tag); if (cls) node.className = cls; return node; };
    const words = list => list.map(item => item.t === 'b' ? words(item.c) : item.t === 'a' ? words(item.c) : item.v || '').join('');
    const fill = (node, list) => {
      for (const item of list) {
        if (item.t === 'text') node.append(item.v);
        else if (item.t === 'br') node.append(el('br'));
        else if (item.t === 'code') { const code = el('code'); code.textContent = item.v; node.append(code); }
        else if (item.t === 'b') { const b = el('strong'); fill(b, item.c); node.append(b); }
        else if (item.t === 'a') {
          const custom = hooks.link && hooks.link(item.href, words(item.c));
          if (custom) { node.append(custom); continue; }
          const a = el('a'); a.href = item.href; a.target = '_blank'; a.rel = 'noopener noreferrer'; fill(a, item.c); node.append(a);
        }
      }
      return node;
    };
    const out = doc.createDocumentFragment();
    for (const block of blocks) {
      if (block.t === 'h') out.append(fill(el(block.level === 1 ? 'h3' : block.level === 2 ? 'h4' : 'h5', 'md-h'), block.c));
      else if (block.t === 'p') out.append(fill(el('p'), block.c));
      else if (block.t === 'hr') out.append(el('hr'));
      else if (block.t === 'code') { const pre = el('pre'); const code = el('code'); code.textContent = block.v; pre.append(code); out.append(pre); }
      else if (block.t === 'quote') { const quote = el('blockquote'); quote.append(render(block.blocks, hooks, doc)); out.append(quote); }
      else if (block.t === 'ul' || block.t === 'ol') {
        const list = el(block.t); if (block.start > 1) list.start = block.start; // a list split by a blank line keeps counting
        for (const item of block.items) { const li = fill(el('li'), item.c); if (item.sub.length) li.append(render(item.sub, hooks, doc)); list.append(li); }
        out.append(list);
      } else if (block.t === 'table') {
        const wrap = el('div', 'md-table'); const table = el('table'); const head = el('tr');
        for (const cell of block.head) head.append(fill(el('th'), cell));
        const thead = el('thead'); thead.append(head); const tbody = el('tbody');
        for (const row of block.rows) { const tr = el('tr'); for (const cell of row) tr.append(fill(el('td'), cell)); tbody.append(tr); }
        table.append(thead, tbody); wrap.append(table); out.append(wrap);
      }
    }
    return out;
  }
  window.HIKARY_MD = { parse, render, inline };
})();
