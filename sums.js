/*
  Headspace: finds sums in a text, such as "150 plus 75 plus 10" or "2 × 45 + 30", and works them out.
  Plus and times always count. Minus and divided by count only as words or with a space on both sides,
  because 11-19, 1/2 and 090-12 34 are not sums. Nothing is run as code: a small reader does the counting.
*/
(() => {
  const NUM = /(?:[$€£] ?)?(\d{1,3}(?:[ \u00a0\u202f]\d{3})+(?!\d)(?:[.,]\d{1,2}(?!\d))?|\d+(?:[.,]\d+)?)(?!\d|[:]\d|[.,]\d)(?:\s?(kr|kronor|sek|:-|€|\$|£|euro|eur|usd|gbp|baht|thb|dollar|dollars)(?![\p{L}\d]))?/iuy;
  const OPS = [
    ['+', /\s*\+\s*|\s+plus\s+/iuy],
    ['×', /\s*[×*]\s*|\s*(?<=[\d)]\s?)x(?=\s?[\d(])\s*|\s+(?:gånger|times|multiplicerat med|multiplied by)\s+/iuy],
    ['÷', /\s*÷\s*|\s+\/\s+|(?<=\))\s*\/\s*|\s+(?:delat med|delat på|delat i|dividerat med|divided by)\s+/iuy],
    ['−', /\s+[-−–]\s+|(?<=\))\s*[-−]\s*|\s+minus\s+/iuy]
  ];
  // What is counted in these is not money or plain numbers: "2 x 400 g", "10 plus 5 min".
  const UNIT = /\s?(?:kg|hg|mg|g|gram|ml|cl|dl|l|liter|cm|mm|m|km|st|min|minuter|minutes|h|tim|timmar|hours|tabletter|tablets|ggr|°|%)(?![\p{L}\d])/iuy;
  const hit = (re, s, i) => { re.lastIndex = i; return re.exec(s); };

  function number(raw) {
    let s = raw.replace(/[ \u00a0\u202f]/g, '');
    // 1.500 and 1,500 are fifteen hundred.
    if (/^[1-9]\d{0,2}[.,]\d{3}$/.test(s)) s = s.replace(/[.,]/, '');
    return Number(s.replace(',', '.'));
  }
  // Reads one sum from i: { end, value, ops, show, unit } or null. A sign with nothing after it is left out.
  function read(s, i) {
    const ops = []; let unit = '', dot = false;
    function atom(p, deep) {
      if (s[p] === '(' && deep < 8) {
        const open = p + 1 + /^\s*/.exec(s.slice(p + 1))[0].length, a = level(open, 0, deep + 1); if (!a) return null;
        const end = a.end + /^\s*/.exec(s.slice(a.end))[0].length;
        return s[end] === ')' ? { end: end + 1, value: a.value, show: '(' + a.show + ')' } : null;
      }
      const m = hit(NUM, s, p); if (!m) return null;
      if (m[2]) unit = m[2];
      if (/\.\d{1,2}$/.test(m[1])) dot = true;
      return { end: p + m[0].length, value: number(m[1]), show: m[1].replace(/\s/g, ' ') };
    }
    function level(p, low, deep) {
      let a = atom(p, deep); if (!a) return null;
      for (;;) {
        let found = null;
        for (const [op, re] of OPS) { const m = hit(re, s, a.end); if (m) { found = [op, a.end + m[0].length]; break; } }
        if (!found) return a;
        const [op, next] = found, strong = op === '×' || op === '÷';
        if (!strong && low) return a;
        const b = strong ? atom(next, deep) : level(next, 1, deep); if (!b) return a;
        ops.push(op);
        a = { end: b.end, value: op === '+' ? a.value + b.value : op === '−' ? a.value - b.value : op === '×' ? a.value * b.value : a.value / b.value, show: a.show + ' ' + op + ' ' + b.show };
      }
    }
    const a = level(i, 0, 0);
    return a && ops.length ? Object.assign(a, { ops, unit, dot }) : null;
  }
  function write(value, { dot, unit } = {}) {
    const n = Math.round((Math.abs(value) + 1e-9) * 100) / 100, [whole, part] = n.toFixed(2).split('.');
    const text = (value < 0 && n ? '-' : '') + (whole.length > 4 ? whole.replace(/\B(?=(\d{3})+$)/g, ' ') : whole) + (part === '00' ? '' : (dot ? '.' : ',') + part.replace(/0$/, dot || unit ? '0' : ''));
    return text + (!unit ? '' : unit === ':-' ? unit : ' ' + unit);
  }

  // Every sum in the text: { index, end, show, value, answer, now }. now: the answer that is written after it
  // ({ index, end, right }), or null. skip: [index, end] pairs that are something else, such as a phone number.
  function find(text, skip = []) {
    let s = String(text || ''); const out = [];
    for (const [a, b] of skip) s = s.slice(0, a) + '\u0001'.repeat(b - a) + s.slice(b);
    let start = 0;
    for (const line of s.split('\n')) {
      for (let i = 0; i < line.length; i++) {
        if (!/[\d($€£]/.test(line[i]) || /[\p{L}\d]|[\d][.,:/-]$/u.test(line.slice(Math.max(0, i - 2), i).slice(-1)) || /\d[.,:/-]$/.test(line.slice(0, i)) || /\+$/.test(line.slice(0, i))) continue;
        const r = read(line, i);
        if (!r) { const m = hit(NUM, line, i); if (m) i += m[0].length - 1; continue; }
        const rest = line.slice(r.end), eq = /^\s*(?:=|är|blir|is)\s*(-?)/.exec(rest), from = i; i = r.end - 1;
        if (!Number.isFinite(r.value) || Math.abs(r.value) > 1e12 || hit(UNIT, line, r.end) || /^(?:\p{L}|[:/-]\d)/u.test(rest)) continue;
        // "90 - 100 kr" and "11 - 19" are from and to.
        if (r.ops.length === 1 && r.ops[0] === '−' && r.value < 0) continue;
        let now = null;
        const m = eq && hit(NUM, rest, eq[0].length);
        if (m) {
          const end = r.end + eq[0].length + m[0].length, was = number(m[1]) * (eq[1] ? -1 : 1);
          now = { index: start + r.end + eq[0].length - eq[1].length, end: start + end, right: Math.abs(was - r.value) < 0.0051 };
          i = r.end + eq[0].length - 1;
        }
        out.push({ index: start + from, end: start + r.end, show: r.show, value: r.value, answer: write(r.value, r), now });
      }
      start += line.length + 1;
    }
    return out;
  }

  // Amounts in ordinary text: "Glass 50kr, öl 10kr blir". Numbers with a currency count; without one only when the text is about
  // money, and only last in a part ("Köpte glass 50 och öl 10"). Ranges, prices each and changes of price do not count.
  const MONEY = /utgift|kostn|kosta(?:de|r|t)|köpt|betala|(?<!\p{L})(?:summa|expenses?|costs?|spent|paid|bought)(?!\p{L})/iu;
  const CHANGED = /tillbaka|rabatt|istället för|i stället för|sänkt|höjt|refund|discount|instead of/i;
  const SAME = { kronor: 'kr', sek: 'kr', ':-': 'kr', euro: '€', eur: '€', usd: '$', dollar: '$', dollars: '$', gbp: '£', thb: 'baht' };
  const TOTAL = /(?:=|(?<!\p{L})(?:totalt|sammanlagt|summa|total|sum|allt som allt|in total)(?: det)?(?: blir| blev| är| is)?:?)\s*$/iu;
  const BECOMES = /^[\s,.;]*(?:(?:så|vilket|allt|det|och|tillsammans) )*(?:blir|blev|är|makes|is)(?: det| totalt| tillsammans)?:?\s*$/iu;
  const OPEN = /(?:=|(?<!\p{L})(?:blir|blev|är|totalt|sammanlagt|summa|total|sum|makes)(?: det)?:?)[\s.…?]*$/iu;

  // { show, value, unit, answer, right, from, to, put }: put goes in the line from from to to. right: the answer is there already.
  function prose(line, skip = [], money = false) {
    let s = String(line || ''); if (CHANGED.test(s) || find(s, skip).length) return null;
    for (const [a, b] of skip) s = s.slice(0, a) + '\u0001'.repeat(b - a) + s.slice(b);
    const about = money || MONEY.test(s), all = [];
    for (let i = 0; i < s.length; i++) {
      if (!/[\d$€£]/.test(s[i])) continue;
      const m = hit(NUM, s, i); if (!m) { while (/\d/.test(s[i + 1] || '')) i++; continue; }
      const end = i + m[0].length, before = s.slice(0, i), after = s.slice(end), raw = m[2] || (/^[$€£]/.exec(m[0]) || [''])[0], unit = raw && (SAME[raw.toLowerCase()] || raw.toLowerCase()), at = i; i = end - 1;
      if (/[\p{L}\d]$|\d[.,:/]$/u.test(before) || /\d\s*[-–]\s*$/.test(before) || /^\s*[-–]\s*\d|^\s*(?:\/|per(?!\p{L})|styck|st(?!\p{L}))|^[:/]\d/iu.test(after) || !unit && (/^\p{L}/u.test(after) || hit(UNIT, s, end))) continue;
      if (!unit && !(about && /\p{L}[\s:]*$/u.test(before) && !/(?<!\p{L})(?:kl\.?|klockan|nr|nummer|rum|room|den|vid|at|var|är|were|dag|sida)\s*$/iu.test(before) && /^\s*(?:$|[,.;!?]|(?:och|and|samt|blir|blev|är|totalt|sammanlagt|summa|=)(?!\p{L}))/iu.test(after))) continue;
      all.push({ at, end, unit, raw, value: number(m[1]), text: m[1].replace(/\s/g, ' '), dot: /\.\d{1,2}$/.test(m[1]) });
    }
    if (all.some((x, i) => i && /^\s*(?:till|to)\s*$/i.test(s.slice(all[i - 1].end, x.at)))) return null;
    const done = all.filter((x, i) => i > 1 && (TOTAL.test(s.slice(all[i - 1].end, x.at)) || BECOMES.test(s.slice(all[i - 1].end, x.at)))), parts = all.filter((x) => !done.includes(x));
    if (parts.length < 2 || done.length > 1 || new Set(all.map((x) => x.unit).filter(Boolean)).size > 1) return null;
    const value = parts.reduce((t, x) => t + x.value, 0), unit = (all.find((x) => x.raw) || { raw: '' }).raw, answer = write(value, { unit, dot: parts.some((x) => x.dot) }), base = { show: parts.map((x) => x.text).join(' + '), value, unit, answer };
    if (done.length) return Object.assign(base, { right: Math.abs(done[0].value - value) < 0.0051, now: true, from: done[0].at, to: done[0].end, put: answer });
    const open = OPEN.exec(s), tail = /[\s.,;…?]*$/.exec(s).index;
    return Object.assign(base, { right: false, now: false, from: tail, to: s.length, put: (open && open.index >= parts[parts.length - 1].end ? ' ' : ' = ') + answer });
  }

  // The number a line ends with, for lists such as "Mat 150" and "Buss 75 kr". null when there is none, or more than one.
  function amount(line, skip) {
    const sums = find(line, skip);
    if (sums.length) return sums.length === 1 ? { value: sums[0].value, unit: '' } : null;
    const p = prose(line, skip); if (p) return { value: p.value, unit: p.unit };
    let s = String(line || ''); for (const [a, b] of skip || []) s = s.slice(0, a) + '\u0001'.repeat(b - a) + s.slice(b);
    const m = /^(\D*\p{L}[^\d]*?)[\s:]+(\S.*)$/u.exec(s); if (!m) return null;
    const n = hit(NUM, m[2], 0);
    return n && !m[2].slice(n[0].length).trim() && !/(?:^|\s)(?:kl\.?|at|klockan|nr|rum|room)$/i.test(m[1].trim()) ? { value: number(n[1]), unit: n[2] || '', dot: /\.\d{1,2}$/.test(n[1]) } : null;
  }
  globalThis.HeadspaceSums = { find, prose, amount, write };
})();
