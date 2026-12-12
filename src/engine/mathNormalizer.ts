const SUBSCRIPT_MAP: Record<string, string> = {
  '0': '₀',
  '1': '₁',
  '2': '₂',
  '3': '₃',
  '4': '₄',
  '5': '₅',
  '6': '₆',
  '7': '₇',
  '8': '₈',
  '9': '₉',
};

const REVERSE_SUBSCRIPT_MAP: Record<string, string> = {
  '₀': '0',
  '₁': '1',
  '₂': '2',
  '₃': '3',
  '₄': '4',
  '₅': '5',
  '₆': '6',
  '₇': '7',
  '₈': '8',
  '₉': '9',
};

export function toSubscript(digits: string): string {
  return digits
    .split('')
    .map((ch) => SUBSCRIPT_MAP[ch] ?? ch)
    .join('');
}

export function fromSubscript(str: string): string {
  return str
    .split('')
    .map((ch) => REVERSE_SUBSCRIPT_MAP[ch] ?? ch)
    .join('');
}

/**
 * Formats an angle name in authentic Vietnamese secondary-school hat notation:
 * - Single vertex: "A" -> "Â", "B" -> "B̂", "A1" / "A_1" -> "Â₁", "B₁" -> "B̂₁"
 * - Three-letter angle: "ABC" -> "AB̂C", "xOy" -> "xÔy", "BAC" -> "BÂC"
 */
export function formatAngleHat(rawAngle: string): string {
  const cleaned = rawAngle
    .normalize('NFD')
    .replace(/\u0302/g, '')
    .replace(/^∠\s*/, '')
    .replace(/_\{(\d+)\}/g, (_s, d) => toSubscript(d))
    .replace(/_(\d+)/g, (_s, d) => toSubscript(d))
    .replace(/[{}]/g, '')
    .replace(/\s+/g, '');

  // Single vertex + optional subscript digits: A, A₁, A1, B₂
  const singleMatch = cleaned.match(/^([A-Za-z])([₀₁₂₃₄₅₆₇₈₉0-9]*)$/);
  if (singleMatch) {
    const letter = singleMatch[1];
    const sub = singleMatch[2] ? toSubscript(fromSubscript(singleMatch[2])) : '';
    return `${letter}\u0302`.normalize('NFC') + sub;
  }

  // Three-letter angle: ABC -> AB̂C, xOy -> xÔy
  const triMatch = cleaned.match(/^([A-Za-z])([A-Za-z])([A-Za-z])$/);
  if (triMatch) {
    return `${triMatch[1]}${`${triMatch[2]}\u0302`.normalize('NFC')}${triMatch[3]}`;
  }

  return cleaned ? `${cleaned[0]}\u0302`.normalize('NFC') + cleaned.slice(1) : rawAngle;
}

/**
 * Strips combining circumflex from an angle token (e.g. "Â₁" -> "A₁", "AB̂C" -> "ABC")
 * for deterministic regex matching inside the geometry parser.
 */
export function stripHat(token: string): string {
  return token.normalize('NFD').replace(/\u0302/g, '').normalize('NFC');
}

/**
 * Strips combining circumflex ONLY from uppercase angle vertex letters (e.g. Â₁ -> A₁, xÔy -> xOy, AB̂C -> ABC)
 * while preserving Vietnamese lowercase diacritics like â, ê, ô in words ("phân giác", "vuông", "đến").
 */
export function stripAngleHats(sentence: string): string {
  return sentence.normalize('NFD').replace(/([A-Z])\u0302/g, '$1').normalize('NFC');
}

export interface PreprocessReplacement {
  label: string;
  symbol: string;
  count: number;
}

export interface PreprocessResult {
  original: string;
  normalized: string;
  changed: boolean;
  replacements: PreprocessReplacement[];
}

interface RegexRule {
  label: string;
  symbol: string;
  regex: RegExp;
  replace: string | ((match: string, ...groups: string[]) => string);
}

const PREPROCESSOR_RULES: RegexRule[] = [
  // Strip LaTeX math mode delimiters \( ... \), \[ ... \], $$ ... $$, $ ... $
  { label: '\\(...\\)', symbol: 'tách công thức', regex: /\\\(([\s\S]*?)\\\)/g, replace: '$1' },
  { label: '\\[...\\]', symbol: 'tách công thức', regex: /\\\[([\s\S]*?)\\\]/g, replace: '$1' },
  { label: '$$...$$', symbol: 'tách công thức', regex: /\$\$([\s\S]*?)\$\$/g, replace: '$1' },
  { label: '$...$', symbol: 'tách công thức', regex: /\$([^$]+?)\$/g, replace: '$1' },

  // Sizing & text wrappers
  { label: '\\left / \\right', symbol: '', regex: /\\(?:left|right)\b/g, replace: '' },
  { label: '\\text{}', symbol: '', regex: /\\(?:text|mathrm|textbf|mathbf)\{([^{}]*)\}/g, replace: '$1' },
  { label: '\\quad', symbol: ' ', regex: /\\(?:qquad|quad|,|;|:)/g, replace: ' ' },

  // Angles with braces e.g. \widehat{A_{1}} -> Â₁, \widehat{ABC} -> AB̂C, \hat{B} -> B̂
  {
    label: '\\widehat{}',
    symbol: 'Â / AB̂C',
    regex: /\\(?:widehat|hat|angle|measuredangle)\s*\{((?:[^{}]|\{[^{}]*\})+)\}/g,
    replace: (_m, inner) => formatAngleHat(inner),
  },
  // Angles without braces e.g. \widehat A, \angle ABC, \angle A_1
  {
    label: '\\angle',
    symbol: 'Â / AB̂C',
    regex: /\\(?:widehat|hat|angle|measuredangle)\s+([A-Za-z][A-Za-z0-9_{}]*)/g,
    replace: (_m, inner) => formatAngleHat(inner),
  },
  // Convert ∠A₁, ∠ABC, ∠xOy to Vietnamese hat notation Â₁, AB̂C, xÔy
  {
    label: '∠',
    symbol: 'Â / AB̂C',
    regex: /∠\s*([A-Za-z](?:[A-Za-z]{2}|_?\{?\d+\}?|[₀₁₂₃₄₅₆₇₈₉]+)?)/g,
    replace: (_m, inner) => formatAngleHat(inner),
  },

  // Rays, segments, fractions
  { label: '\\overrightarrow{}', symbol: 'tia', regex: /\\overrightarrow\s*\{([^{}]+)\}/g, replace: 'tia $1' },
  { label: '\\overline{}', symbol: 'đoạn', regex: /\\overline\s*\{([^{}]+)\}/g, replace: '$1' },
  { label: '\\frac{}{}', symbol: '/', regex: /\\frac\s*\{([^{}]+)\}\s*\{([^{}]+)\}/g, replace: '$1/$2' },

  // Degree notations: ^\circ, ^{\circ}, \degree, 65^0
  { label: '^\\circ', symbol: '°', regex: /\^\s*\{\s*\\circ\s*\}/g, replace: '°' },
  { label: '^\\circ', symbol: '°', regex: /\^\s*\\circ\b/g, replace: '°' },
  { label: '\\degree', symbol: '°', regex: /\\(?:degree|circ)\b/g, replace: '°' },
  { label: '^0', symbol: '°', regex: /(\d)\s*\^\s*\{?0\}?(?!\d)/g, replace: '$1°' },

  // Core geometry symbols
  { label: '\\triangle', symbol: '△', regex: /\\(?:triangle|Delta)\b\s*/g, replace: '△' },
  { label: '\\perp', symbol: '⊥', regex: /\\(?:perp|bot)\b/g, replace: '⊥' },
  { label: '\\parallel', symbol: '//', regex: /\\parallel\b/g, replace: '//' },
  { label: '\\notin', symbol: '∉', regex: /\\notin\b/g, replace: '∉' },
  { label: '\\in', symbol: '∈', regex: /\\in\b/g, replace: '∈' },
  { label: '\\cap', symbol: '∩', regex: /\\cap\b/g, replace: '∩' },
  { label: '\\cup', symbol: '∪', regex: /\\cup\b/g, replace: '∪' },
  { label: '\\subset', symbol: '⊂', regex: /\\subset\b/g, replace: '⊂' },
  { label: '\\neq', symbol: '≠', regex: /\\(?:neq|ne)\b/g, replace: '≠' },
  { label: '\\leq', symbol: '≤', regex: /\\(?:leq|le)\b/g, replace: '≤' },
  { label: '\\geq', symbol: '≥', regex: /\\(?:geq|ge)\b/g, replace: '≥' },
  { label: '\\Rightarrow', symbol: '⇒', regex: /\\(?:Rightarrow|implies)\b/g, replace: '⇒' },
  { label: '\\Leftrightarrow', symbol: '⇔', regex: /\\(?:Leftrightarrow|iff)\b/g, replace: '⇔' },
  { label: '\\cong', symbol: '≅', regex: /\\cong\b/g, replace: '≅' },
  { label: '\\sim', symbol: '∽', regex: /\\sim\b/g, replace: '∽' },
  { label: '\\approx', symbol: '≈', regex: /\\approx\b/g, replace: '≈' },
  { label: '\\therefore', symbol: '∴', regex: /\\therefore\b/g, replace: '∴' },
  { label: '\\because', symbol: '∵', regex: /\\because\b/g, replace: '∵' },
  { label: '\\cdot', symbol: '·', regex: /\\cdot\b/g, replace: '·' },
  { label: '\\times', symbol: '×', regex: /\\times\b/g, replace: '×' },

  // Remaining subscripts on letters (including letters that already carry a circumflex): Â_1 -> Â₁
  {
    label: 'A_1',
    symbol: 'A₁',
    regex: /([A-Za-zÂÊÔÎÛâêôîû]\u0302?)_\{(\d+)\}/g,
    replace: (_m, letter, digits) => `${letter}${toSubscript(digits)}`,
  },
  {
    label: 'A_1',
    symbol: 'A₁',
    regex: /([A-Za-zÂÊÔÎÛâêôîû]\u0302?)_(\d+)/g,
    replace: (_m, letter, digits) => `${letter}${toSubscript(digits)}`,
  },
];

/**
 * Regex-based LaTeX Pre-Processor that converts LaTeX math symbols
 * (\widehat{}, \triangle, \perp, \parallel, \in, \cap, ^\circ, subscripts...)
 * into clean Vietnamese Unicode geometry notation (Â₁, AB̂C, △, ⊥, //, ∈, ∩, °).
 */
export function preprocessMathText(raw: string): PreprocessResult {
  if (!raw) {
    return { original: '', normalized: '', changed: false, replacements: [] };
  }

  const CYRILLIC_LOOKALIKES: Record<string, string> = {
    А: 'A',
    В: 'B',
    Е: 'E',
    К: 'K',
    М: 'M',
    Н: 'H',
    О: 'O',
    Р: 'P',
    С: 'C',
    Т: 'T',
    Х: 'X',
    а: 'a',
    е: 'e',
    о: 'o',
    р: 'p',
    с: 'c',
    х: 'x',
  };

  let text = raw
    // Strip invisible zero-width / bidi / soft-hyphen / BOM characters common in PDF/Word/web copy-paste
    .replace(/[\u200B-\u200F\u202A-\u202E\u2060\uFEFF\u00AD]/g, '')
    // Normalize non-breaking & Unicode spaces to regular space
    .replace(/[\u00A0\u1680\u2000-\u200A\u202F\u205F\u3000]/g, ' ')
    // Normalize typographic punctuation, Greek Delta, Unicode math symbols & Icelandic eth lookalikes
    .replace(/[，‚]/g, ',')
    .replace(/；/g, ';')
    .replace(/：/g, ':')
    .replace(/．/g, '.')
    .replace(/[−–—]/g, '-')
    .replace(/Δ/g, '△')
    .replace(/[∥⫽]/g, '//')
    .replace(/\|\|/g, '//')
    .replace(/[⟂丄]/g, '⊥')
    .replace(/[’‘′`]/g, "'")
    .replace(/ð/g, 'đ')
    .replace(/Ð/g, 'Đ')
    .replace(/[АВЕКМНОРСТХаеорсх]/g, (ch) => CYRILLIC_LOOKALIKES[ch] ?? ch)
    // Normalize decimal commas between digits (e.g. "3,5 cm", "45,5°") -> "3.5 cm", "45.5°"
    .replace(/(\d),(\d)/g, '$1.$2')
    // Normalize degrees & centimeters written in words or ordinal superscripts ("60 độ", "60º", "3 xăng-ti-mét")
    .replace(/(\d+(?:\.\d+)?)\s*(?:[°º˚]|độ(?![A-Za-zÀ-ỹ]))/gi, '$1°')
    .replace(/(\d+(?:\.\d+)?)\s*(?:xăng[\s-]*ti[\s-]*mét|xen[\s-]*ti[\s-]*mét|centimet)\b/gi, '$1cm')
    // Normalize OCR membership "∈" mistyped as "e" or "є" inside parentheses e.g. (Ae Ox), (Be Oy) -> (A ∈ Ox)
    .replace(
      /\(\s*([A-Z])\s*[eє]\s*((?:(?:tia|cạnh|đoạn(?:\s+thẳng)?|đường(?:\s+thẳng)?)\s+)?[A-Z][A-Za-z]'?)\s*\)/g,
      '($1 ∈ $2)'
    )
    // Normalize common Vietnamese OCR tone-mark typos on geometry terms
    .replace(/(?<![A-Za-zÀ-ỹ])([Đđd])ường\s+th[ăằắẳẵặaàáảãạ]ng(?![A-Za-zÀ-ỹ])/gi, (_m, d: string) =>
      `${d === 'Đ' || d === 'D' ? 'Đ' : 'đ'}ường thẳng`
    )
    .replace(/(?<![A-Za-zÀ-ỹ])([Đđ])oạn\s+th[ăằắẳẵặaàáảãạ]ng(?![A-Za-zÀ-ỹ])/gi, (_m, d: string) => `${d}oạn thẳng`)
    .replace(/(?<![A-Za-zÀ-ỹ])(giao|trung)\s+đi[eêềếểễệ]m(?![A-Za-zÀ-ỹ])/gi, (_m, w: string) => `${w} điểm`)
    .replace(/(?<![A-Za-zÀ-ỹ])th[ăằắẳẵặaàáảãạ]ng\s+hàng(?![A-Za-zÀ-ỹ])/gi, 'thẳng hàng')
    .replace(
      /(?<![A-Za-zÀ-ỹ])([A-Z][A-Za-z]'?)\s+c[ăằắẳẵặâầấẩẫậ]t\s+((?:(?:đường(?:\s+thẳng)?|đoạn(?:\s+thẳng)?|tia|cạnh)\s+)?[A-Z][A-Za-z]'?)\s+t[aàáảãạ]i\s+([A-Z])(?![A-Za-zÀ-ỹ])/g,
      '$1 cắt $2 tại $3'
    );

  // Restore unaccented Vietnamese geometry keywords when typed quickly without tone marks (preserving uppercase segment names)
  const UNACCENTED_PHRASES: [RegExp, string][] = [
    [/(?<![A-Za-zÀ-ỹ])([Tt])am\s+giac(?![A-Za-zÀ-ỹ])/g, '$1am giác'],
    [/(?<![A-Za-zÀ-ỹ])([Vv])uong\s+can(?![A-Za-zÀ-ỹ])/g, '$1uông cân'],
    [/(?<![A-Za-zÀ-ỹ])([Vv])uong\s+goc(?![A-Za-zÀ-ỹ])/g, '$1uông góc'],
    [/(?<![A-Za-zÀ-ỹ])([Vv])uong\s+tai(?![A-Za-zÀ-ỹ])/g, '$1uông tại'],
    [/(?<![A-Za-zÀ-ỹ])([Cc])an\s+tai(?![A-Za-zÀ-ỹ])/g, '$1ân tại'],
    [/(?<![A-Za-zÀ-ỹ])([Tt])rung\s+diem(?![A-Za-zÀ-ỹ])/g, '$1rung điểm'],
    [/(?<![A-Za-zÀ-ỹ])([Tt])rung\s+tuyen(?![A-Za-zÀ-ỹ])/g, '$1rung tuyến'],
    [/(?<![A-Za-zÀ-ỹ])([Tt])rung\s+truc(?![A-Za-zÀ-ỹ])/g, '$1rung trực'],
    [/(?<![A-Za-zÀ-ỹ])([Pp])han\s+giac(?![A-Za-zÀ-ỹ])/g, '$1hân giác'],
    [/(?<![A-Za-zÀ-ỹ])([Dd])uong\s+cao(?![A-Za-zÀ-ỹ])/g, '$1ường cao'],
    [/(?<![A-Za-zÀ-ỹ])([Dd])uong\s+thang(?![A-Za-zÀ-ỹ])/g, '$1ường thẳng'],
    [/(?<![A-Za-zÀ-ỹ])([Dd])oan\s+thang(?![A-Za-zÀ-ỹ])/g, '$1oạn thẳng'],
    [/(?<![A-Za-zÀ-ỹ])([Dd])uong\s+tron(?![A-Za-zÀ-ỹ])/g, '$1ường tròn'],
    [/(?<![A-Za-zÀ-ỹ])([Hh])inh\s+chieu(?![A-Za-zÀ-ỹ])/g, '$1ình chiếu'],
    [/(?<![A-Za-zÀ-ỹ])([Gg])iao\s+diem(?![A-Za-zÀ-ỹ])/g, '$1iao điểm'],
    [/(?<![A-Za-zÀ-ỹ])([Cc])hung\s+minh(?![A-Za-zÀ-ỹ])/g, '$1hứng minh'],
    [/(?<![A-Za-zÀ-ỹ])([Cc])hung\s+to(?![A-Za-zÀ-ỹ])/g, '$1hứng tỏ'],
    [/(?<![A-Za-zÀ-ỹ])([Tt])rong\s+tam(?![A-Za-zÀ-ỹ])/g, '$1rọng tâm'],
    [/(?<![A-Za-zÀ-ỹ])([Tt])ruc\s+tam(?![A-Za-zÀ-ỹ])/g, '$1rực tâm'],
    [/(?<![A-Za-zÀ-ỹ])([Nn])goai\s+tiep(?![A-Za-zÀ-ỹ])/g, '$1goại tiếp'],
    [/(?<![A-Za-zÀ-ỹ])([Nn])oi\s+tiep(?![A-Za-zÀ-ỹ])/g, '$1ội tiếp'],
    [/(?<![A-Za-zÀ-ỹ])([Tt])ia\s+doi(?![A-Za-zÀ-ỹ])/g, '$1ia đối'],
    [/(?<![A-Za-zÀ-ỹ])([Dd])oi\s+xung(?![A-Za-zÀ-ỹ])/g, '$1ối xứng'],
    [/(?<![A-Za-zÀ-ỹ])([Kk])eo\s+dai(?![A-Za-zÀ-ỹ])/g, '$1éo dài'],
    [/(?<![A-Za-zÀ-ỹ])([Cc])at\s+nhau(?![A-Za-zÀ-ỹ])/g, '$1ắt nhau'],
    [/(?<![A-Za-zÀ-ỹ])([Hh])inh\s+ve(?![A-Za-zÀ-ỹ])/g, '$1ình vẽ'],
    [/(?<![A-Za-zÀ-ỹ])([Bb])an\s+kinh(?![A-Za-zÀ-ỹ])/g, '$1án kính'],
    [/(?<![A-Za-zÀ-ỹ])([Nn])ua\s+mat\s+phang(?![A-Za-zÀ-ỹ])/g, '$1ửa mặt phẳng'],
    [/(?<![A-Za-zÀ-ỹ])([Cc])ung\s+phia(?![A-Za-zÀ-ỹ])/g, '$1ùng phía'],
    [/(?<![A-Za-zÀ-ỹ])([Ll])ay(?![A-Za-zÀ-ỹ])/g, '$1ấy'],
    [/(?<![A-Za-zÀ-ỹ])([Kk])e(?![A-Za-zÀ-ỹ])/g, '$1ẻ'],
    [/(?<![A-Za-zÀ-ỹ])([Vv])e(?![A-Za-zÀ-ỹ])/g, '$1ẽ'],
    [/(?<![A-Za-zÀ-ỹ])([Tt])ai(?![A-Za-zÀ-ỹ])/g, '$1ại'],
    [/(?<![A-Za-zÀ-ỹ])([Cc])ua(?![A-Za-zÀ-ỹ])/g, '$1ủa'],
    [/(?<![A-Za-zÀ-ỹ])([Tt])huoc(?![A-Za-zÀ-ỹ])/g, '$1huộc'],
    [/(?<![A-Za-zÀ-ỹ])([Nn])hon(?![A-Za-zÀ-ỹ])/g, '$1họn'],
    [/(?<![A-Za-zÀ-ỹ])([Dd])eu(?![A-Za-zÀ-ỹ])/g, '$1ều'],
    [/(?<![A-Za-zÀ-ỹ])([Cc])at(?![A-Za-zÀ-ỹ])/g, '$1ắt'],
    [/(?<![A-Za-zÀ-ỹ])([Vv])oi(?![A-Za-zÀ-ỹ])/g, '$1ới'],
    [/(?<![A-Za-zÀ-ỹ])([Dd])iem(?![A-Za-zÀ-ỹ])/g, '$1iểm'],
    [/(?<![A-Za-zÀ-ỹ])([Cc])anh(?![A-Za-zÀ-ỹ])/g, '$1ạnh'],
    [/(?<![A-Za-zÀ-ỹ])([Gg])oc(?![A-Za-zÀ-ỹ])/g, '$1óc'],
    [/(?<![A-Za-zÀ-ỹ])([Cc])ho(?![A-Za-zÀ-ỹ])/g, '$1ho'],
    [/(?<![A-Za-zÀ-ỹ])([Vv])uong(?![A-Za-zÀ-ỹ])/g, '$1uông'],
    [/(?<![A-Za-zÀ-ỹ])([Ss])o\s+sanh(?![A-Za-zÀ-ỹ])/g, '$1o sánh'],
    [/(?<![A-Za-zÀ-ỹ])la(?=\s+[A-Z]{2,3}(?![A-Za-zÀ-ỹ])|\s+(?:trung|đường|tia|tam|góc|phân))/g, 'là'],
  ];
  for (const [rx, rep] of UNACCENTED_PHRASES) {
    text = text.replace(rx, rep);
  }

  // Normalize unambiguous lowercase geometry names when typed hastily without Shift
  text = text
    .replace(
      /(?<![A-Za-zÀ-ỹ])(tam\s+giác(?:\s+(?:nhọn|vuông(?:\s+cân)?|cân|đều|tù))?\s+(?:(?:tại|ở)\s+[A-Z]\s+(?:là\s+)?)?)([a-z]{3})(?![A-Za-zÀ-ỹ])/gi,
      (_m, pre: string, tri: string) => `${pre}${tri.toUpperCase()}`
    )
    .replace(/△\s*([a-z]{3})(?![A-Za-zÀ-ỹ])/g, (_m, tri: string) => `△${tri.toUpperCase()}`)
    .replace(
      /(?<![A-Za-zÀ-ỹ])(vuông(?:\s+cân)?|cân)\s+(tại|ở)\s+([a-z])(?![A-Za-zÀ-ỹ])/gi,
      (_m, kind: string, prep: string, v: string) => `${kind} ${prep} ${v.toUpperCase()}`
    )
    .replace(
      /(?<![A-Za-zÀ-ỹ])tia\s+([oabcdemnihk])([xyzt]'?)(?![A-Za-zÀ-ỹ])/gi,
      (_m, o: string, r: string) => `tia ${o.toUpperCase()}${r.toLowerCase()}`
    )
    .replace(
      /(?<![A-Za-zÀ-ỹ])(trung\s+điểm(?:\s+của)?(?:\s+(?:cạnh|đoạn(?:\s+thẳng)?))?\s+)([a-z]{2})(?![A-Za-zÀ-ỹ])/gi,
      (_m, pre: string, seg: string) => `${pre}${seg.toUpperCase()}`
    )
    .replace(
      /(?<![A-Za-zÀ-ỹ])(góc\s+(?:(?:nhọn|tù|vuông|bẹt)\s+)?)(xoy|xoz|yoz|xot|yot|aob|boc|aoc|abc|bac|acb|cab|bca|cba)(?![A-Za-zÀ-ỹ])/gi,
      (_m, pre: string, ang: string) => {
        const formatted = /^x|^y|^z|^t/i.test(ang) && ang[1].toLowerCase() === 'o'
          ? `${ang[0].toLowerCase()}O${ang[2].toLowerCase()}`
          : ang.toUpperCase();
        return `${pre}${formatAngleHat(formatted)}`;
      }
    );

  const counts = new Map<string, PreprocessReplacement>();

  for (const rule of PREPROCESSOR_RULES) {
    let matchCount = 0;
    const hasDollarTemplate = typeof rule.replace === 'string' && rule.replace.includes('$');
    text = text.replace(rule.regex, (...args: unknown[]) => {
      matchCount += 1;
      if (typeof rule.replace === 'function') {
        return rule.replace(...(args as [string, ...string[]]));
      }
      if (!hasDollarTemplate) {
        return rule.replace as string;
      }
      const matchStr = String(args[0] ?? '');
      return (rule.replace as string).replace(/\$([1-9]|&|\$)/g, (_tok, ref: string) =>
        ref === '$' ? '$' : ref === '&' ? matchStr : String(args[Number(ref)] ?? '')
      );
    });

    if (matchCount > 0 && rule.symbol && rule.symbol !== ' ' && rule.symbol !== 'tách công thức') {
      const key = `${rule.label}->${rule.symbol}`;
      const existing = counts.get(key);
      if (existing) {
        existing.count += matchCount;
      } else {
        counts.set(key, { label: rule.label, symbol: rule.symbol, count: matchCount });
      }
    }
  }

  // Clean stray braces around simple tokens (e.g. {A} -> A)
  text = text.replace(/\{([A-Za-z0-9°₁₂₃₄₅₆₇₈₉△⊥/ÂÊÔÎÛ\u0302]+)\}/g, '$1');

  // Convert standalone modifier circumflex \u02C6 (e.g. Aˆ -> Â, xOˆy -> xÔy)
  text = text
    .replace(/([A-Za-z])([A-Z])\s*\u02C6([A-Za-z])/g, (_m, r1: string, v: string, r2: string) =>
      formatAngleHat(`${r1}${v}${r2}`)
    )
    .replace(/([A-Z])\s*\u02C6([₀₁₂₃₄₅₆₇₈₉0-9]*)/g, (_m, v: string, sub: string) =>
      formatAngleHat(`${v}${sub}`)
    );

  // Convert "góc A1" / "góc A₁" -> "Â₁" and "góc xOy" / "góc ABC" -> "xÔy" / "AB̂C" when written without hat
  text = text.replace(
    /\bgóc\s+([A-Z])(\d+|[₀₁₂₃₄₅₆₇₈₉]+)(?![A-Za-z])/gi,
    (_m, letter: string, digits: string) => `góc ${formatAngleHat(`${letter.toUpperCase()}${digits}`)}`
  );
  text = text.replace(
    /\bgóc\s+([a-zA-Z])([A-Z])([a-zA-Z]'?)(?![A-Za-zÀ-ỹ0-9'])/g,
    (_m, r1: string, v: string, r2: string) => {
      if (r2.endsWith("'")) {
        return `góc ${r1}${formatAngleHat(v)}${r2}`;
      }
      return `góc ${formatAngleHat(`${r1}${v}${r2}`)}`;
    }
  );

  // Normalize spacing around symbols for deterministic rule-based regex matching
  text = text.replace(/△\s+([A-Z]{3})/g, '△$1');
  text = text.replace(/\s*°/g, '°');
  text = text.replace(/(\d)\s+cm\b/gi, '$1cm');
  text = text.replace(/\s*⊥\s*/g, ' ⊥ ');
  text = text.replace(/\s*\/\/\s*/g, ' // ');
  text = text.replace(/\s*∈\s*/g, ' ∈ ');
  text = text.replace(/\s*∩\s*/g, ' ∩ ');
  text = text.replace(/[ \t]{2,}/g, ' ');
  text = text.replace(/\s+([.,;:])/g, '$1');

  const normalized = text.normalize('NFC').trim();
  return {
    original: raw,
    normalized,
    changed: normalized !== raw.trim(),
    replacements: Array.from(counts.values()),
  };
}

export function normalizeMathText(raw: string): string {
  return preprocessMathText(raw).normalized;
}

export function hasLatexSyntax(text: string): boolean {
  return /\\(widehat|hat|angle|measuredangle|triangle|Delta|perp|bot|parallel|in|notin|cap|cup|circ|degree|frac|overrightarrow|overline|cong|sim|\(|\[)|\$[^$]+\$|[A-Za-z]_\{?\d+\}?|\d\s*\^\s*\{?0\}?(?!\d)|∠/.test(
    text
  );
}
