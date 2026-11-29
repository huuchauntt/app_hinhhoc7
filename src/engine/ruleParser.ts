import { GeometryStep, ParseResult, QuizQuestion } from '../types/geometry';
import { formatAngleHat, normalizeMathText, stripAngleHats, stripHat } from './mathNormalizer';

/**
 * Matches angle measurements written with Vietnamese hat notation
 * (Â = 90°, Â₁ = 65°, B̂ = 55°, AB̂C = 60°, xÔy = 60°), ∠ notation, "góc A = 90°", or "M1 = 110°".
 */
function extractAngleMeasurements(clause: string): { raw: string; vertex: string; label: string; degrees: number }[] {
  const results: { raw: string; vertex: string; label: string; degrees: number }[] = [];
  const nfd = clause.normalize('NFD');
  const regex =
    /(?:(?<![A-Za-z])(?:[Gg]o\u0301c\s+|∠\s*)?([A-Z]\u0302(?:[₀₁₂₃₄₅₆₇₈₉0-9]+)?|[A-Za-z][A-Z]\u0302[A-Za-z]|[A-Z](?:[₀₁₂₃₄₅₆₇₈₉]+|[1-4]))(?![A-Za-z\u0300-\u036f])|(?:[Gg]o\u0301c\s+|∠\s*)([A-Z]\u0302?(?:[₀₁₂₃₄₅₆₇₈₉0-9]+)?|[A-Za-z][A-Z]\u0302?[A-Za-z]))\s*=\s*(\d+(?:\.\d+)?)\s*°/g;

  for (const m of nfd.matchAll(regex)) {
    const token = (m[1] || m[2] || '').normalize('NFC');
    const deg = parseFloat(m[3]);
    if (!token || Number.isNaN(deg)) continue;
    const stripped = stripHat(token);
    const vertex = stripped.length === 3 ? stripped[1] : stripped[0];
    results.push({
      raw: token,
      vertex,
      label: formatAngleHat(token),
      degrees: deg,
    });
  }
  return results;
}

/**
 * Extracts all angle tokens (with hat on uppercase vertex, ∠, or after "góc") in order.
 */
function extractAngleTokens(clause: string): string[] {
  const tokens: string[] = [];
  const nfd = clause.normalize('NFD');
  const regex =
    /(?:(?<![A-Za-z])([A-Z]\u0302(?:[₀₁₂₃₄₅₆₇₈₉0-9]+)?|[A-Za-z][A-Z]\u0302[A-Za-z])(?![A-Za-z\u0300-\u036f])|(?:∠\s*|[Gg]o\u0301c\s+)([A-Z]\u0302?(?:[₀₁₂₃₄₅₆₇₈₉0-9]+)?|[A-Za-z][A-Z]\u0302?[A-Za-z]))/g;
  for (const m of nfd.matchAll(regex)) {
    const tok = (m[1] || m[2] || '').normalize('NFC');
    if (tok) tokens.push(formatAngleHat(tok));
  }
  return tokens;
}

/**
 * Temporarily shields paired multi-part constructions (like dual points on rays/segments,
 * dual opposite rays, transversal cutting two lines, parallel cutting two sides, or
 * intersecting pair definitions) so a long compound sentence can be split cleanly on
 * commas and conjunctions ("và", "rồi", "sau đó", "đồng thời") without tearing paired halves apart.
 */
function protectPairedSpans(sentence: string): { masked: string; spans: string[] } {
  const spans: string[] = [];
  const mask = (m: string) => {
    const id = `__PAIRED_${spans.length}__`;
    spans.push(m);
    return id;
  };

  let masked = sentence;
  const pairedPatterns: RegExp[] = [
    // Dual opposite rays: "trên tia đối của tia BC lấy Q và trên tia đối của tia CB lấy R sao cho BQ = CR"
    /trên\s+tia đối\s+(?:của\s+)?(?:tia\s+)?[A-Z][A-Z]\s+lấy\s+(?:điểm\s+)?[A-Z](?:\s+bất\s+k[ìỳ])?\s*(?:,|và)\s*(?:trên\s+)?tia đối\s+(?:của\s+)?(?:tia\s+)?[A-Z][A-Z]\s+lấy\s+(?:điểm\s+)?[A-Z](?:\s*,?\s*sao cho\s+[A-Z]{2}\s*=\s*(?:[A-Z]{2}|\d+(?:\.\d+)?\s*cm)(?:\s*=\s*(?:[A-Z]{2}|\d+(?:\.\d+)?\s*cm))?)?/gi,
    // Dual opposite rays condensed: "trên (hai) tia đối của (hai) tia BC và CB lấy theo thứ tự hai điểm Q và R sao cho BQ = CR"
    /trên\s+(?:hai\s+|2\s+)?tia đối\s+(?:của\s+)?(?:hai\s+|2\s+)?(?:tia\s+)?[A-Z][A-Z]\s*(?:,|và)\s*(?:(?:tia đối\s+(?:của\s+)?)?(?:tia\s+)?)?[A-Z][A-Z]\s+(?:(?:lần lượt|theo thứ tự)\s+)?lấy\s+(?:(?:lần lượt|theo thứ tự)\s+)?(?:hai\s+|2\s+)?(?:điểm\s+)?[A-Z]\s*(?:,|và)\s*(?:điểm\s+)?[A-Z](?:\s*,?\s*sao cho\s+[A-Z]{2}\s*=\s*(?:[A-Z]{2}|\d+(?:\.\d+)?\s*cm)(?:\s*=\s*(?:[A-Z]{2}|\d+(?:\.\d+)?\s*cm))?)?/gi,
    // Point-first dual opposite rays: "lấy Q trên tia đối của tia BC và R trên tia đối của tia CB sao cho BQ = CR"
    /(?:lấy|cho)\s+(?:điểm\s+)?[A-Z]\s+(?:trên|thuộc|nằm trên|∈)\s+tia đối\s+(?:của\s+)?(?:tia\s+)?[A-Z][A-Z]\s*(?:,|và)\s*(?:lấy\s+)?(?:điểm\s+)?[A-Z]\s+(?:trên|thuộc|nằm trên|∈)\s+tia đối\s+(?:của\s+)?(?:tia\s+)?[A-Z][A-Z](?:\s*,?\s*sao cho\s+[A-Z]{2}\s*=\s*(?:[A-Z]{2}|\d+(?:\.\d+)?\s*cm)(?:\s*=\s*(?:[A-Z]{2}|\d+(?:\.\d+)?\s*cm))?)?/gi,
    // Dual points on segments/rays: "trên cạnh/tia Ox lấy điểm A, trên cạnh/tia Oy lấy điểm B sao cho OA = OB"
    /trên\s+(?:(?:cạnh|đoạn thẳng|đoạn|tia)\s+)?[A-Z][A-Za-z]\s+lấy\s+(?:điểm\s+)?[A-Z]\s*(?:,|và)\s*trên\s+(?:(?:cạnh|đoạn thẳng|đoạn|tia)\s+)?[A-Z][A-Za-z]\s+lấy\s+(?:điểm\s+)?[A-Z](?:\s*,?\s*sao cho\s+[A-Z]{2}\s*=\s*(?:[A-Z]{2}|\d+(?:\.\d+)?\s*cm)(?:\s*=\s*\d+(?:\.\d+)?\s*cm)?)?/gi,
    // Dual points condensed: "trên hai cạnh/tia AB và AC lần lượt lấy hai điểm E và F sao cho AE = AF"
    /trên\s+(?:hai\s+|2\s+)?(?:cạnh|đoạn thẳng|đoạn|tia)\s+[A-Z][A-Za-z]\s*(?:,|và)\s*(?:(?:cạnh|đoạn thẳng|đoạn|tia)\s+)?[A-Z][A-Za-z]\s+(?:(?:lần lượt|theo thứ tự)\s+)?lấy\s+(?:(?:lần lượt|theo thứ tự)\s+)?(?:hai\s+|2\s+)?(?:điểm\s+)?[A-Z]\s*(?:,|và)\s*(?:điểm\s+)?[A-Z](?:\s*,?\s*sao cho\s+[A-Z]{2}\s*=\s*(?:[A-Z]{2}|\d+(?:\.\d+)?\s*cm)(?:\s*=\s*\d+(?:\.\d+)?\s*cm)?)?/gi,
    // Point-first dual points: "lấy điểm E thuộc AB và điểm F thuộc AC sao cho AE = AF"
    /(?:lấy|cho)\s+(?:điểm\s+)?[A-Z]\s+(?:trên|thuộc|nằm trên|∈)\s+(?:(?:cạnh|đoạn thẳng|đoạn|tia|đường thẳng)\s+)?[A-Z][A-Za-z]\s*(?:,|và)\s*(?:lấy\s+)?(?:điểm\s+)?[A-Z]\s+(?:trên|thuộc|nằm trên|∈)\s+(?:(?:cạnh|đoạn thẳng|đoạn|tia|đường thẳng)\s+)?[A-Z][A-Za-z](?:\s*,?\s*sao cho\s+[A-Z]{2}\s*=\s*(?:[A-Z]{2}|\d+(?:\.\d+)?\s*cm)(?:\s*=\s*\d+(?:\.\d+)?\s*cm)?)?/gi,
    // Parallel through point cutting two sides: "qua M kẻ đường thẳng song song BC cắt AB tại D và cắt AC tại E"
    /(?:qua|từ)\s+[A-Z]\s+(?:kẻ|vẽ)\s+(?:đường(?:\s+thẳng)?\s+)?(?:song song\s+(?:với\s+)?|\/\/\s*)(?:(?:cạnh|đoạn thẳng|đường thẳng)\s+)?[A-Z]{2}[^.;?!]*?cắt\s+(?:hai\s+cạnh\s+)?[A-Z]{2}\s+(?:tại\s+[A-Z]\s*(?:,|và)\s*(?:cắt\s+)?[A-Z]{2}\s+tại\s+[A-Z]|(?:,|và)\s*[A-Z]{2}\s+(?:lần lượt\s+)?tại\s+[A-Z]\s*(?:,|và)\s*[A-Z])/gi,
    // Two intersecting bisectors in one clause: "tia phân giác của góc B và tia phân giác của góc C cắt nhau tại I"
    /(?:tia\s+|đường\s+)?phân giác(?:\s+trong)?(?:\s+của)?(?:\s+hai|\s+2)?(?:\s+góc|\s*∠)?\s+[A-Za-zÂÊÔÎÛ\u0302]{1,4}\s*(?:,|và)\s*(?:(?:tia|đường)\s+phân giác(?:\s+trong)?\s+)?(?:của\s+)?(?:góc\s+|∠\s*)?[A-Za-zÂÊÔÎÛ\u0302]{1,4}\s+(?:cắt nhau|giao nhau)\s+tại\s+[A-Z]/gi,
    // Transversal cutting two lines: "cắt a tại A và cắt b tại B"
    /cắt\s+[a-z](?:[a-z]?'?|[₀₁₂₃₄₅₆₇₈₉0-9])\s+tại\s+[A-Z]\s*(?:,|và)\s*(?:cắt\s+)?[a-z](?:[a-z]?'?|[₀₁₂₃₄₅₆₇₈₉0-9])\s+tại\s+[A-Z]/gi,
  ];

  for (const re of pairedPatterns) {
    masked = masked.replace(re, mask);
  }
  return { masked, spans };
}

function restorePairedSpans(piece: string, spans: string[]): string {
  return piece.replace(/__PAIRED_(\d+)__/g, (_m, idxStr: string) => spans[Number(idxStr)] ?? _m);
}

/**
 * Splits a long compound Vietnamese geometry sentence into atomic clauses on commas and
 * clause-joining conjunctions ("và", "rồi", "sau đó", "đồng thời", "còn") outside parentheses,
 * while preserving paired constructions.
 */
function splitByConstructionCommas(sentence: string): string[] {
  const { masked, spans } = protectPairedSpans(sentence);
  const result: string[] = [];
  let depth = 0;
  let start = 0;

  const triggerAfterComma =
    /^\s*(?:__PAIRED_\d+__|(?:cho|gọi|kẻ|vẽ|hạ|dựng|lấy|kéo\s+dài|nối|biết|cho\s+biết|chứng\s+minh|cm|tính|so\s+sánh|tìm|hỏi)(?![A-Za-zÀ-ỹ])|trên\s+(?:cạnh|đoạn|tia|đường|hai|2)|(?:qua|từ)\s+(?:điểm\s+)?[A-Z]|tại\s+(?:điểm\s+)?[A-Z]\s+(?:kẻ|vẽ|hạ|dựng)|tia\s+đối(?![A-Za-zÀ-ỹ])|(?:đường(?:\s+th[ăằắẳẵặaàáảãạ]ng)?|dường\s+th[ăằắẳẵặaàáảãạ]ng|đoạn(?:\s+th[ăằắẳẵặaàáảãạ]ng)?|tia|cạnh)\s+(?:(?:đi\s+)?qua\s+(?:điểm\s+)?[A-Z]|(?:vuông\s+góc|song\s+song|⊥|\/\/)|[A-Za-z0-9']+\s*(?:(?:kéo\s+dài\s+)?(?:⊥|\/\/|cắt|∩|vuông\s+góc|song\s+song)|đi\s+qua|qua\s+[A-Z]|là(?![A-Za-zÀ-ỹ])))|đường\s+trung\s+trực|trung\s+trực|(?:tia|đường)\s+phân\s+giác|phân\s+giác|đường\s+cao|(?:đường\s+)?trung\s+tuyến|(?:hai|các|2)\s+(?:đường|tia|đoạn)|chúng\s+(?:cắt|giao)|điểm\s+[A-Z]\s+(?:là|thuộc|nằm|∈)|[A-Z]\s+(?:là\s+(?:trung\s+điểm|giao\s+điểm|hình\s+chiếu|một\s+điểm|điểm)|thuộc(?![A-Za-zÀ-ỹ])|nằm\s+(?:trên|trong)|∈)|[A-Z][A-Za-z]\s*(?:kéo\s+dài\s+)?(?:⊥|\/\/|cắt|∩|vuông\s+góc|song\s+song)|[a-z]\s*(?:⊥|\/\/|cắt|∩|vuông\s+góc|song\s+song))/i;

  const conjMatchAt = (str: string, pos: number): { len: number; rest: string } | null => {
    const slice = str.slice(pos);
    const m = slice.match(/^\s+(?:và|rồi|sau\s+đó|đồng\s+thời|còn)\s+/i);
    if (!m) return null;
    return { len: m[0].length, rest: slice.slice(m[0].length) };
  };

  // Stricter trigger after conjunctions ("và", "rồi", ...) so noun pairs like "EH và FK" or "AB và AC" are NEVER split
  const triggerAfterConj =
    /^(?:__PAIRED_\d+__|(?:cho|gọi|kẻ|vẽ|hạ|dựng|lấy|kéo\s+dài|nối|biết|cho\s+biết|chứng\s+minh|cm|tính|so\s+sánh|tìm)(?![A-Za-zÀ-ỹ])|trên\s+(?:cạnh|đoạn|tia|đường|hai|2)|(?:qua|từ)\s+(?:điểm\s+)?[A-Z]|tại\s+(?:điểm\s+)?[A-Z]\s+(?:kẻ|vẽ|hạ|dựng)|tia\s+đối(?![A-Za-zÀ-ỹ])|(?:đường(?:\s+th[ăằắẳẵặaàáảãạ]ng)?|dường\s+th[ăằắẳẵặaàáảãạ]ng|đoạn(?:\s+th[ăằắẳẵặaàáảãạ]ng)?|tia|cạnh)\s+(?:(?:đi\s+)?qua\s+(?:điểm\s+)?[A-Z]|(?:vuông\s+góc|song\s+song|⊥|\/\/)|[A-Za-z0-9']+\s*(?:(?:kéo\s+dài\s+)?(?:⊥|\/\/|cắt|∩|vuông\s+góc|song\s+song)|đi\s+qua|qua\s+[A-Z]))|(?:tia|đường)\s+phân\s+giác(?:\s+trong)?\s+(?:[A-Z][A-Za-z]|của)[^,.;]*?(?:cắt|là|tại)|đường\s+trung\s+trực[^,.;]*?(?:cắt|tại)|(?:hai|các|2)\s+(?:đường|tia|đoạn)[^,.;]*?(?:cắt|giao)|chúng\s+(?:cắt|giao)|điểm\s+[A-Z]\s+(?:là|thuộc|nằm|∈)|[A-Z]\s+(?:là\s+(?:trung\s+điểm|giao\s+điểm|hình\s+chiếu|một\s+điểm|điểm)|thuộc(?![A-Za-zÀ-ỹ])|nằm\s+(?:trên|trong)|∈)|[A-Z][A-Za-z]\s*(?:kéo\s+dài\s+)?(?:⊥|\/\/|cắt|∩|vuông\s+góc|song\s+song))/i;

  for (let i = 0; i < masked.length; i++) {
    const ch = masked[i];
    if (ch === '(') depth++;
    else if (ch === ')' && depth > 0) depth--;
    else if (depth === 0) {
      if (ch === ',') {
        const rest = masked.slice(i + 1);
        // Do NOT split "sao cho" if it belongs to preceding "lấy điểm..." or "cắt..."
        if (/^\s*sao\s+cho/i.test(rest)) continue;
        // Do NOT split "cắt a tại A, cắt b tại B"
        if (/^\s*cắt\s+[a-z]\s+tại/i.test(rest)) continue;
        if (triggerAfterComma.test(rest)) {
          const piece = masked.slice(start, i).trim();
          if (piece) result.push(restorePairedSpans(piece, spans));
          start = i + 1;
        }
      } else if (ch === ' ' && i > start) {
        const conj = conjMatchAt(masked, i);
        if (conj && triggerAfterConj.test(conj.rest)) {
          // Guard: do NOT split "nối A với B và C với D" or "hai đường thẳng a và b"
          const left = masked.slice(start, i).trim();
          if (
            left.length > 0 &&
            !/\b(?:hai|2|các)\s+(?:đường thẳng|đoạn thẳng|cạnh|tia|góc|điểm|đường cao|trung tuyến)\s+\S+$/i.test(left) &&
            !/\bsao\s+cho\b[^,]*$/i.test(left)
          ) {
            result.push(restorePairedSpans(left, spans));
            start = i + conj.len;
            i = start - 1;
          }
        }
      }
    }
  }

  const tail = masked.slice(start).trim();
  if (tail) result.push(restorePairedSpans(tail, spans));
  return result;
}

const CONCLUSION_START_RE =
  /^(?:(?:hãy\s+)?(?:chứng\s+minh|cm\b|tính\b|so\s+sánh\b|tìm\b|hỏi\b|xác\s+định\b|chỉ\s+ra\b|giải\s+thích\b|vì\s+sao\b|tại\s+sao\b|suy\s+ra\b))/i;

const CONCLUSION_QUESTION_RE =
  /(?:là\s+(?:tam\s+giác|hình|góc|đường(?:\s+\S+)?)\s+gì(?![A-Za-zÀ-ỹ])|có\s+phải\s+là(?![A-Za-zÀ-ỹ])|có\s+(?:bằng\s+nhau|song\s+song|vuông\s+góc|thẳng\s+hàng|cân|đều|vuông|là)\b[^.!?]*không(?![A-Za-zÀ-ỹ])|bằng\s+bao\s+nhiêu(?![A-Za-zÀ-ỹ])|bao\s+nhiêu\s+độ(?![A-Za-zÀ-ỹ]))/i;

const isConclusionClause = (text: string): boolean =>
  CONCLUSION_START_RE.test(text) || CONCLUSION_QUESTION_RE.test(text);

const PART_MARKER_RE = /^(?:(?:câu|ý)\s+)?([a-e])\s*[).:]\s*(.+)$/i;

interface ParsedClause {
  text: string;
  partLabel?: string;
}

/**
 * Splits a Vietnamese geometry problem into atomic construction clauses
 * while preserving decimal numbers (e.g., 2.5cm), parenthetical annotations,
 * soft line breaks inside sentences, and properly separating hypotheses inside multi-part questions a), b), c), d).
 */
function splitIntoClauses(normalizedText: string): ParsedClause[] {
  // Strip leading exercise numbering like "Bài 1:" or "Câu 2."
  const cleanedTop = normalizedText.replace(/^(?:bài|câu)\s*\d+\s*[:.)]\s*/i, '');

  // Merge soft line breaks inside a sentence (e.g. "Kẻ NA vuông góc với\nOx (A ∈ Ox), NB vuông góc với Oy\n(B ∈ Oy)")
  // while preserving genuine sentence/sub-question line breaks.
  const rawLines = cleanedTop
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l.length > 0);
  const mergedLines: string[] = [];
  const trailingIncompleteRe =
    /(?:với|của|tại|thuộc|trên|trong|ngoài|là|và|hoặc|từ|qua|kẻ|vẽ|hạ|lấy|nối|cho|gọi|góc|tia|đoạn(?:\s+thẳng)?|cạnh|đường(?:\s+thẳng)?|sao\s+cho|cắt|bằng|song\s+song|vuông\s+góc|phân\s+giác|trung\s+điểm|trung\s+trực|trung\s+tuyến|[,=⊥<>+\-]|\/\/)$/i;
  const subQuestionStartRe = /^(?:(?:câu|ý|bài)\s+[a-e0-9]|[a-e]\s*[).:]|\d+\s*[).:])\s*/i;
  const newSentenceStartRe =
    /^(?:(?:cho|gọi|kẻ|vẽ|hạ|lấy|trên|qua|từ|nối|biết|chứng\s+minh|cm|tính|so\s+sánh|tìm|hỏi|vì\s+sao|tại\s+sao|tia\s+phân\s+giác)(?![A-Za-zÀ-ỹ])|đường\s+)/i;

  for (const line of rawLines) {
    if (mergedLines.length === 0) {
      mergedLines.push(line);
      continue;
    }
    const prev = mergedLines[mergedLines.length - 1];
    const prevEnded = /[.!?;:]$/.test(prev);
    const nextIsSubQ = subQuestionStartRe.test(line);
    const nextIsContinuation =
      /^(?:\(|∈|=|⊥|\/\/|[a-zà-ỹ])/.test(line) ||
      (!newSentenceStartRe.test(line) && trailingIncompleteRe.test(prev));
    if (!prevEnded && !nextIsSubQ && (trailingIncompleteRe.test(prev) || nextIsContinuation)) {
      mergedLines[mergedLines.length - 1] = `${prev} ${line}`;
    } else {
      mergedLines.push(line);
    }
  }

  const protectedText = mergedLines
    .join('\n')
    // Protect decimal numbers (2.5cm)
    .replace(/(\d)\.(\d)/g, '$1__DEC__$2')
    // Protect semicolons inside parentheses like (O; OA)
    .replace(/\([^()]*\)/g, (m) => m.replace(/;/g, '__SEMI__'))
    // Put inline sub-question markers a) b) c) d) onto new lines
    .replace(/(^|\s)((?:(?:câu|ý)\s+)?[a-e]\))\s+/gi, '\n$2 ')
    // Protect line-start sub-question dots like "a. Chứng minh..." so "." doesn't split "a" alone
    .replace(/(^|\n)\s*((?:(?:câu|ý)\s+)?[a-e])\.\s+(?=[A-ZÀ-Ỹ△])/gi, '$1$2__PARTDOT__ ');

  const rawSentences = protectedText
    .split(/(?:[.!?\n;])+/g)
    .map((s) =>
      s
        .replace(/__DEC__/g, '.')
        .replace(/__SEMI__/g, ';')
        .replace(/__PARTDOT__/g, ')')
        .trim()
    )
    .filter((s) => s.length > 0);

  const clauses: ParsedClause[] = [];

  const splitDualPointsOnSegments = (text: string): string[] | null => {
    // Pattern A: "Lấy điểm E thuộc AB và điểm F thuộc AC sao cho AE = AF"
    // Also supports "Lấy E ∈ AB, F ∈ AC sao cho BE = CF"
    const mA = text.match(
      /^(?:lấy|cho)\s+(?:điểm\s+)?([A-Z])\s+(?:trên|thuộc|nằm trên|∈)\s+(?:(?:cạnh|đoạn thẳng|đoạn|tia|đường thẳng)\s+)?([A-Z])([A-Z])\s*(?:,|và)\s*(?:lấy\s+)?(?:điểm\s+)?([A-Z])\s+(?:trên|thuộc|nằm trên|∈)\s+(?:(?:cạnh|đoạn thẳng|đoạn|tia|đường thẳng)\s+)?([A-Z])([A-Z])(?:\s*,?\s*sao cho\s+([A-Z]{2})\s*=\s*([A-Z]{2}|\d+(?:\.\d+)?\s*cm)(?:\s*=\s*(\d+(?:\.\d+)?\s*cm))?)?$/i
    );
    // Pattern B: "Trên hai cạnh AB và AC lần lượt lấy hai điểm E và F sao cho AE = AF"
    const mB = !mA
      ? text.match(
          /^trên\s+(?:hai\s+|2\s+)?(?:cạnh|đoạn thẳng|đoạn|tia)\s+([A-Z])([A-Z])\s*(?:,|và)\s*(?:(?:cạnh|đoạn thẳng|đoạn|tia)\s+)?([A-Z])([A-Z])\s+(?:lần lượt\s+)?lấy\s+(?:hai\s+|2\s+)?(?:điểm\s+)?([A-Z])\s*(?:,|và)\s*(?:điểm\s+)?([A-Z])(?:\s*,?\s*sao cho\s+([A-Z]{2})\s*=\s*([A-Z]{2}|\d+(?:\.\d+)?\s*cm)(?:\s*=\s*(\d+(?:\.\d+)?\s*cm))?)?$/i
        )
      : null;
    // Pattern C: "Trên cạnh AB lấy điểm E, trên cạnh AC lấy điểm F sao cho AE = AF"
    const mC =
      !mA && !mB
        ? text.match(
            /^trên\s+(?:(?:cạnh|đoạn thẳng|đoạn|tia)\s+)?([A-Z])([A-Z])\s+lấy\s+(?:điểm\s+)?([A-Z])\s*(?:,|và)\s*trên\s+(?:(?:cạnh|đoạn thẳng|đoạn|tia)\s+)?([A-Z])([A-Z])\s+lấy\s+(?:điểm\s+)?([A-Z])(?:\s*,?\s*sao cho\s+([A-Z]{2})\s*=\s*([A-Z]{2}|\d+(?:\.\d+)?\s*cm)(?:\s*=\s*(\d+(?:\.\d+)?\s*cm))?)?$/i
          )
        : null;

    if (!mA && !mB && !mC) return null;

    const p1 = mA ? mA[1] : mB ? mB[5] : mC![3];
    const s1a = mA ? mA[2] : mB ? mB[1] : mC![1];
    const s1b = mA ? mA[3] : mB ? mB[2] : mC![2];
    const p2 = mA ? mA[4] : mB ? mB[6] : mC![6];
    const s2a = mA ? mA[5] : mB ? mB[3] : mC![4];
    const s2b = mA ? mA[6] : mB ? mB[4] : mC![5];
    const lhs = mA ? mA[7] : mB ? mB[7] : mC![7];
    const rhs = mA ? mA[8] : mB ? mB[8] : mC![8];
    const eqCm = mA ? mA[9] : mB ? mB[9] : mC![9];

    if (lhs && rhs) {
      // Handle "AE = AF = 2cm"
      if (eqCm) {
        return [
          `Lấy điểm ${p1} thuộc cạnh ${s1a}${s1b} sao cho ${lhs} = ${eqCm}`,
          `Lấy điểm ${p2} thuộc cạnh ${s2a}${s2b} sao cho ${rhs} = ${lhs}`,
        ];
      }
      // Handle "AE = 2cm" (single cm constraint)
      if (/cm/i.test(rhs)) {
        if (lhs.includes(p2) && !lhs.includes(p1)) {
          return [
            `Lấy điểm ${p1} thuộc cạnh ${s1a}${s1b}`,
            `Lấy điểm ${p2} thuộc cạnh ${s2a}${s2b} sao cho ${lhs} = ${rhs}`,
          ];
        }
        return [
          `Lấy điểm ${p1} thuộc cạnh ${s1a}${s1b} sao cho ${lhs} = ${rhs}`,
          `Lấy điểm ${p2} thuộc cạnh ${s2a}${s2b}`,
        ];
      }
      // Standard equal pair like "AE = AF" or "BE = CF": place p1 freely on first segment, then p2 equal on second!
      return [
        `Lấy điểm ${p1} thuộc cạnh ${s1a}${s1b}`,
        `Lấy điểm ${p2} thuộc cạnh ${s2a}${s2b} sao cho ${lhs} = ${rhs}`,
      ];
    }

    return [
      `Lấy điểm ${p1} thuộc cạnh ${s1a}${s1b}`,
      `Lấy điểm ${p2} thuộc cạnh ${s2a}${s2b}`,
    ];
  };

  const splitDualOppositeRays = (text: string): string[] | null => {
    // Pattern 1: "Trên tia đối của tia BC lấy điểm Q và trên tia đối của tia CB lấy điểm R sao cho BQ = CR"
    const m1 = text.match(
      /^trên\s+tia đối\s+(?:của\s+)?(?:tia\s+)?([A-Z])([A-Z])\s+lấy\s+(?:điểm\s+)?([A-Z])(?:\s+bất\s+k[ìỳ])?\s*(?:,|và)\s*(?:trên\s+)?tia đối\s+(?:của\s+)?(?:tia\s+)?([A-Z])([A-Z])\s+lấy\s+(?:điểm\s+)?([A-Z])(?:\s*,?\s*sao cho\s+([A-Z]{2})\s*=\s*([A-Z]{2}|\d+(?:\.\d+)?\s*cm)(?:\s*=\s*([A-Z]{2}|\d+(?:\.\d+)?\s*cm))?)?$/i
    );
    // Pattern 2: "Trên (hai) tia đối của (hai) tia BC và (tia) CB lấy theo thứ tự / lần lượt (hai) điểm Q và R sao cho BQ = CR"
    const m2 = !m1
      ? text.match(
          /^trên\s+(?:hai\s+|2\s+)?tia đối\s+(?:của\s+)?(?:hai\s+|2\s+)?(?:tia\s+)?([A-Z])([A-Z])\s*(?:,|và)\s*(?:(?:tia đối\s+(?:của\s+)?)?(?:tia\s+)?)?([A-Z])([A-Z])\s+(?:(?:lần lượt|theo thứ tự)\s+)?lấy\s+(?:(?:lần lượt|theo thứ tự)\s+)?(?:hai\s+|2\s+)?(?:điểm\s+)?([A-Z])\s*(?:,|và)\s*(?:điểm\s+)?([A-Z])(?:\s*,?\s*sao cho\s+([A-Z]{2})\s*=\s*([A-Z]{2}|\d+(?:\.\d+)?\s*cm)(?:\s*=\s*([A-Z]{2}|\d+(?:\.\d+)?\s*cm))?)?$/i
        )
      : null;
    // Pattern 3: "Lấy điểm Q trên tia đối của tia BC và điểm R trên tia đối của tia CB sao cho BQ = CR"
    const m3 =
      !m1 && !m2
        ? text.match(
            /^(?:lấy|cho)\s+(?:điểm\s+)?([A-Z])\s+(?:trên|thuộc|nằm trên|∈)\s+tia đối\s+(?:của\s+)?(?:tia\s+)?([A-Z])([A-Z])\s*(?:,|và)\s*(?:lấy\s+)?(?:điểm\s+)?([A-Z])\s+(?:trên|thuộc|nằm trên|∈)\s+tia đối\s+(?:của\s+)?(?:tia\s+)?([A-Z])([A-Z])(?:\s*,?\s*sao cho\s+([A-Z]{2})\s*=\s*([A-Z]{2}|\d+(?:\.\d+)?\s*cm)(?:\s*=\s*([A-Z]{2}|\d+(?:\.\d+)?\s*cm))?)?$/i
          )
        : null;

    if (!m1 && !m2 && !m3) return null;

    const r1a = m1 ? m1[1] : m2 ? m2[1] : m3![2];
    const r1b = m1 ? m1[2] : m2 ? m2[2] : m3![3];
    const p1 = m1 ? m1[3] : m2 ? m2[5] : m3![1];
    const r2a = m1 ? m1[4] : m2 ? m2[3] : m3![5];
    const r2b = m1 ? m1[5] : m2 ? m2[4] : m3![6];
    const p2 = m1 ? m1[6] : m2 ? m2[6] : m3![4];
    const lhs = m1 ? m1[7] : m2 ? m2[7] : m3![7];
    const rhs = m1 ? m1[8] : m2 ? m2[8] : m3![8];
    const eq3 = m1 ? m1[9] : m2 ? m2[9] : m3![9];

    if (lhs && rhs) {
      if (eq3) {
        // e.g. "BQ = CR = 2cm" or "BQ = CR = AB"
        const segForP1 = lhs.includes(p1) ? lhs : rhs;
        const segForP2 = lhs.includes(p2) ? lhs : rhs;
        return [
          `Trên tia đối của tia ${r1a}${r1b} lấy điểm ${p1} sao cho ${segForP1} = ${eq3}`,
          `Trên tia đối của tia ${r2a}${r2b} lấy điểm ${p2} sao cho ${segForP2} = ${segForP1}`,
        ];
      }
      if (/cm/i.test(rhs)) {
        if (lhs.includes(p2) && !lhs.includes(p1)) {
          return [
            `Trên tia đối của tia ${r1a}${r1b} lấy điểm ${p1}`,
            `Trên tia đối của tia ${r2a}${r2b} lấy điểm ${p2} sao cho ${lhs} = ${rhs}`,
          ];
        }
        return [
          `Trên tia đối của tia ${r1a}${r1b} lấy điểm ${p1} sao cho ${lhs} = ${rhs}`,
          `Trên tia đối của tia ${r2a}${r2b} lấy điểm ${p2}`,
        ];
      }
      // Equal pair like "BQ = CR" or "CR = BQ": place p1 freely on ray 1, then p2 equal on ray 2!
      const orderedEq = lhs.includes(p2) ? `${lhs} = ${rhs}` : `${rhs} = ${lhs}`;
      return [
        `Trên tia đối của tia ${r1a}${r1b} lấy điểm ${p1}`,
        `Trên tia đối của tia ${r2a}${r2b} lấy điểm ${p2} sao cho ${orderedEq}`,
      ];
    }

    return [
      `Trên tia đối của tia ${r1a}${r1b} lấy điểm ${p1}`,
      `Trên tia đối của tia ${r2a}${r2b} lấy điểm ${p2}`,
    ];
  };

  const splitStandaloneAngleCompound = (text: string): string[] | null => {
    const plain = stripAngleHats(text);
    const m = plain.match(
      /^((?:[Cc]ho|[Vv]ẽ|[Dd]ựng)\s+(?:góc\s+(?:(?:nhọn|tù|vuông|bẹt)\s+)?|(?:∠\s*)?)[a-zA-Z][A-Z][a-zA-Z](?:\s+(?:nhọn|tù|vuông|bẹt|khác\s+góc\s+bẹt))?(?:\s*(?:=|có\s+số\s+đo(?:\s+bằng)?|bằng)\s*\d+(?:\.\d+)?\s*°)?)\s*(?:,\s*|\s+và\s+|\s+có\s+)((?:[A-Z]\s+(?:là|thuộc|nằm|∈)|(?:lấy|gọi|kẻ|vẽ|hạ|trên|điểm\s+[A-Z]|(?:tia|đường)\s+phân\s+giác|phân\s+giác|chứng\s+minh|cm\b|tính\b|so\s+sánh|tìm\b)).+)$/
    );
    if (!m) return null;
    if (/tam\s+giác|△/i.test(m[1])) return null;
    const restoreHat = (s: string) =>
      s.replace(/((?:góc|∠)\s+(?:(?:nhọn|tù|vuông|bẹt)\s+)?)([a-zA-Z][A-Z][a-zA-Z])\b/gi, (_f, pre: string, ang: string) =>
        `${pre}${formatAngleHat(ang)}`
      );
    return [restoreHat(m[1].trim()), restoreHat(m[2].trim())];
  };

  let activePartLabel: string | undefined;

  for (const rawSentence of rawSentences) {
    // Detect sub-question marker a), b), c), d) WITHOUT assuming it's a conclusion!
    const partMatch = rawSentence.match(PART_MARKER_RE);
    let body = rawSentence;
    if (partMatch) {
      activePartLabel = partMatch[1].toLowerCase();
      body = partMatch[2].trim();
    }

    // If the body itself starts with a conclusion verb OR is a standalone question (without a leading construction clause), keep it intact
    const hasLeadingConstructionBeforeComma =
      /^(?:cho|gọi|kẻ|vẽ|hạ|dựng|lấy|kéo\s+dài|nối|trên|qua|từ)(?![A-Za-zÀ-ỹ])/i.test(body) &&
      /,/.test(body);
    if (CONCLUSION_START_RE.test(body) || (CONCLUSION_QUESTION_RE.test(body) && !hasLeadingConstructionBeforeComma)) {
      clauses.push({ text: body, partLabel: activePartLabel });
      continue;
    }

    // Split off trailing inline conclusion (verb or question-form) if present
    // e.g. "Lấy E ∈ AB, F ∈ AC sao cho AE = AF, chứng minh △IEF cân" or "Nối A với B, tam giác OAB là tam giác gì?"
    const inlineConclMatch =
      body.match(
        /^(.+?)(?:,\s*|\s+rồi\s+|\s+và\s+)((?:hãy\s+)?(?:chứng\s+minh|cm\b|tính\b|so\s+sánh\b|tìm\b|xác\s+định\b).+)$/i
      ) ||
      body.match(
        /^(.+?)(?:,\s*|\s+rồi\s+|\s+hỏi\s+)([^,]+?(?:là\s+(?:tam\s+giác|hình|góc|đường(?:\s+\S+)?)\s+gì(?![A-Za-zÀ-ỹ])|có\s+phải\s+là(?![A-Za-zÀ-ỹ])|bằng\s+bao\s+nhiêu(?![A-Za-zÀ-ỹ])|bao\s+nhiêu\s+độ(?![A-Za-zÀ-ỹ]))[^]*)$/i
      );
    const hypPart = inlineConclMatch ? inlineConclMatch[1].trim() : body;
    const trailingConcl = inlineConclMatch ? inlineConclMatch[2].trim() : null;

    // Preserve shared origin for "Từ N kẻ đường thẳng vuông góc với Ox tại A, đường thẳng vuông góc với Oy tại B"
    const sharedOriginPerpWhole = hypPart.match(
      /^((?:qua|từ)\s+(?:điểm\s+)?([A-Z])\s+(?:kẻ|vẽ|hạ)\s+(?:đường(?:\s+thẳng)?\s+)?(?:⊥|vuông\s+góc)\s+(?:với\s+)?(?:(?:cạnh|đoạn thẳng|đường thẳng|tia)\s+)?[A-Z][A-Za-z]\s+(?:tại|ở)\s+[A-Z](?:\s*\([^)]*\))?)\s*(?:,|và)\s*((?:đường(?:\s+thẳng)?\s+)?(?:⊥|vuông\s+góc)\s+(?:với\s+)?(?:(?:cạnh|đoạn thẳng|đường thẳng|tia)\s+)?[A-Z][A-Za-z]\s+(?:tại|ở)\s+[A-Z](?:\s*\([^)]*\))?)$/i
    );

    // Check compound standalone angle ("Cho góc nhọn xÔy và N là điểm thuộc tia phân giác...")
    // and dual opposite-ray / dual point-on-segment constructions BEFORE comma splitting
    const angleCompound = splitStandaloneAngleCompound(hypPart);
    const dualWhole = !angleCompound
      ? splitDualOppositeRays(hypPart) ||
        splitDualPointsOnSegments(hypPart) ||
        (sharedOriginPerpWhole
          ? [sharedOriginPerpWhole[1].trim(), `Từ ${sharedOriginPerpWhole[2]} kẻ ${sharedOriginPerpWhole[3].trim()}`]
          : null)
      : null;
    const commaParts = angleCompound
      ? [angleCompound[0], ...splitByConstructionCommas(angleCompound[1])]
      : dualWhole
      ? dualWhole
      : splitByConstructionCommas(hypPart);

    for (const sentence of commaParts) {
      if (isConclusionClause(sentence)) {
        clauses.push({ text: sentence, partLabel: activePartLabel });
        continue;
      }

      const dualInner = splitDualOppositeRays(sentence) || splitDualPointsOnSegments(sentence);
      if (dualInner) {
        dualInner.forEach((p) => clauses.push({ text: p, partLabel: activePartLabel }));
        continue;
      }

      // Split "Gọi M, N lần lượt là trung điểm của AB và AC"
      const multiMid = sentence.match(
        /(?:gọi|lấy)?\s*([A-Z])\s*(?:,|và)\s*([A-Z])\s+(?:lần lượt\s+)?là\s+trung điểm\s+(?:của\s+)?(?:hai\s+)?(?:cạnh|đoạn thẳng|đoạn)?\s*([A-Z]{2})\s*(?:,|và)\s*(?:cạnh|đoạn thẳng|đoạn)?\s*([A-Z]{2})/i
      );
      if (multiMid) {
        clauses.push({ text: `Gọi ${multiMid[1]} là trung điểm của ${multiMid[3]}`, partLabel: activePartLabel });
        clauses.push({ text: `Gọi ${multiMid[2]} là trung điểm của ${multiMid[4]}`, partLabel: activePartLabel });
        continue;
      }

      // Split "Kẻ MH ⊥ AB tại H và MK ⊥ AC tại K" or "MH vuông góc với AB, MK vuông góc với AC"
      if (
        /(?:⊥|vuông\s+góc)/i.test(sentence) &&
        /(?:,|và)\s*(?:kẻ|vẽ|hạ)?\s*[A-Z]{2}\s*(?:⊥|vuông\s+góc)/i.test(sentence)
      ) {
        const parts = sentence.split(/(?:,|và)\s*(?=(?:kẻ|vẽ|hạ)?\s*[A-Z]{2}\s*(?:⊥|vuông\s+góc))/i);
        parts.forEach((p, idx) => {
          const t = p.trim();
          clauses.push({
            text: idx === 0 || /^(?:kẻ|vẽ|hạ)/i.test(t) ? t : `Kẻ ${t}`,
            partLabel: activePartLabel,
          });
        });
        continue;
      }

      // Safety-net splitter for multiple intersections in one clause
      // e.g. "Đường thẳng BN cắt Ox tại D, đường thẳng AN cắt Oy tại E" or "BN cắt Ox tại D và AN cắt Oy tại E"
      if (
        !/song\s+song|\/\//i.test(sentence) &&
        !/phân\s+giác/i.test(sentence) &&
        !/trung\s+trực/i.test(sentence)
      ) {
        const interHits = Array.from(
          sentence.matchAll(/\b[A-Z][A-Za-z]\b\s*(?:kéo\s+dài\s+)?(?:cắt|∩)\s*(?:(?:đoạn(?:\s+th[ăằắẳẵặaàáảãạ]ng)?|đường(?:\s+th[ăằắẳẵặaàáảãạ]ng)?|tia|cạnh)\s+)?\b[A-Z][A-Za-z]\b\s*(?:tại|ở|=)\s*\{?[A-Z]\}?\b/gi)
        );
        if (interHits.length >= 2) {
          const splitParts = sentence.split(
            /(?:,|và|rồi|đồng\s+thời)\s*(?=(?:[^\s,;.]+\s+){0,4}[A-Z][A-Za-z]\s*(?:kéo\s+dài\s+)?(?:cắt|∩))/i
          );
          if (splitParts.length >= 2) {
            splitParts.forEach((p) => {
              const t = p.trim();
              if (t) clauses.push({ text: t, partLabel: activePartLabel });
            });
            continue;
          }
        }
      }

      // Split "Kẻ hai đường cao BD và CE (cắt nhau tại H)" / "vẽ các đường cao BD, CE cắt nhau tại H"
      const multiAlt = sentence.match(
        /(?:kẻ|vẽ|hạ)\s+(?:hai|các|2)?\s*đường cao\s+([A-Z]{2})\s*(?:,|và)\s*([A-Z]{2})(?:.*?(?:cắt nhau|giao nhau)\s+tại\s+([A-Z]))?/i
      );
      if (multiAlt) {
        clauses.push({ text: `Kẻ đường cao ${multiAlt[1]}`, partLabel: activePartLabel });
        clauses.push({ text: `Kẻ đường cao ${multiAlt[2]}`, partLabel: activePartLabel });
        if (multiAlt[3]) {
          clauses.push({ text: `${multiAlt[1]} cắt ${multiAlt[2]} tại ${multiAlt[3]}`, partLabel: activePartLabel });
        }
        continue;
      }

      // Split "Vẽ hai đường trung tuyến BM và CN (cắt nhau tại G)"
      const multiMed = sentence.match(
        /(?:kẻ|vẽ)\s+(?:hai|các|2)?\s*(?:đường\s+)?trung tuyến\s+([A-Z]{2})\s*(?:,|và)\s*([A-Z]{2})(?:.*?(?:cắt nhau|giao nhau)\s+tại\s+([A-Z]))?/i
      );
      if (multiMed) {
        clauses.push({ text: `Vẽ đường trung tuyến ${multiMed[1]}`, partLabel: activePartLabel });
        clauses.push({ text: `Vẽ đường trung tuyến ${multiMed[2]}`, partLabel: activePartLabel });
        if (multiMed[3]) {
          clauses.push({ text: `${multiMed[1]} cắt ${multiMed[2]} tại ${multiMed[3]}`, partLabel: activePartLabel });
        }
        continue;
      }

      // Split "Tia phân giác của B̂ cắt AC tại D và tia phân giác của Ĉ cắt AB tại E"
      if (
        /phân giác/i.test(sentence) &&
        /(?:,|và)\s*(?:kẻ\s+|vẽ\s+)?(?:tia\s+|đường\s+)?phân giác/i.test(sentence) &&
        /cắt\s+(?:cạnh\s+|đoạn thẳng\s+|đường thẳng\s+)?[A-Z]{2}\s+tại\s+[A-Z]/i.test(sentence)
      ) {
        const parts = sentence.split(/(?:,|và)\s*(?=(?:kẻ\s+|vẽ\s+)?(?:tia\s+|đường\s+)?phân giác)/i);
        parts.forEach((p) => {
          const t = p.trim();
          if (t) clauses.push({ text: t, partLabel: activePartLabel });
        });
        continue;
      }

      // Split "Vẽ ra phía ngoài △ABC các tam giác đều ABD và ACE"
      const multiExtTri = sentence.match(
        /(?:vẽ|dựng|kẻ)\s+(?:về\s+|ra\s+)?phía\s+(ngoài|trong)\s+(?:△|tam giác)\s*([A-Z]{3})\s+(?:hai\s+|các\s+|2\s+)?(?:△|tam giác)\s+(đều|vuông cân)(?:\s+(?:vuông\s+)?(?:tại|đỉnh)\s+([A-Z]))?(?:\s+là)?\s+(?:(?:△|tam giác)\s*)?([A-Z]{3})\s*(?:,|và)\s*(?:(?:△|tam giác)\s*)?([A-Z]{3})/i
      );
      if (multiExtTri) {
        const sideDir = multiExtTri[1];
        const baseTri = multiExtTri[2];
        const triKind = multiExtTri[3];
        const rightHint = multiExtTri[4] ? ` tại ${multiExtTri[4]}` : '';
        clauses.push({
          text: `Vẽ ra phía ${sideDir} △${baseTri} tam giác ${triKind}${rightHint} ${multiExtTri[5]}`,
          partLabel: activePartLabel,
        });
        clauses.push({
          text: `Vẽ ra phía ${sideDir} △${baseTri} tam giác ${triKind}${rightHint} ${multiExtTri[6]}`,
          partLabel: activePartLabel,
        });
        continue;
      }

      // Split compound connections: "Nối B với D và C với D"
      const multiConnect = sentence.match(
        /^(?:nối|vẽ đoạn thẳng|kẻ đoạn thẳng)\s+([A-Z])\s*(?:với|và)\s*([A-Z])\s*(?:,|và)\s*([A-Z])\s*(?:với|và)\s*([A-Z])$/i
      );
      if (multiConnect) {
        clauses.push({
          text: `Nối ${multiConnect[1].toUpperCase()} với ${multiConnect[2].toUpperCase()}`,
          partLabel: activePartLabel,
        });
        clauses.push({
          text: `Nối ${multiConnect[3].toUpperCase()} với ${multiConnect[4].toUpperCase()}`,
          partLabel: activePartLabel,
        });
        continue;
      }

      const multiConnectSeg = sentence.match(
        /^(?:nối|vẽ|kẻ)\s+(?:hai\s+)?(?:đoạn thẳng\s+)?([A-Z]{2})\s*(?:,|và)\s*([A-Z]{2})$/i
      );
      if (multiConnectSeg && !sentence.includes('⊥') && !sentence.includes('//')) {
        clauses.push({
          text: `Nối ${multiConnectSeg[1][0]} với ${multiConnectSeg[1][1]}`,
          partLabel: activePartLabel,
        });
        clauses.push({
          text: `Nối ${multiConnectSeg[2][0]} với ${multiConnectSeg[2][1]}`,
          partLabel: activePartLabel,
        });
        continue;
      }

      clauses.push({ text: sentence, partLabel: activePartLabel });
    }

    if (trailingConcl) {
      clauses.push({ text: trailingConcl, partLabel: activePartLabel });
    }
  }

  return clauses;
}

function getOtherVertices(tri: string[], exclude: string): [string, string] {
  const others = tri.filter((v) => v !== exclude);
  return [others[0] || 'B', others[1] || 'C'];
}

export function buildQuizzesFromSteps(steps: GeometryStep[]): QuizQuestion[] {
  const quizzes: QuizQuestion[] = [];

  for (const step of steps) {
    const p = step.params;
    switch (step.commandType) {
      case 'ISOSCELES_TRIANGLE': {
        const apex = p.apex as string;
        const [b, c] = getOtherVertices(p.vertices || ['A', 'B', 'C'], apex);
        quizzes.push({
          id: `q-${step.index}`,
          stepIndex: step.index,
          question: `Vì △${(p.vertices || ['A', 'B', 'C']).join('')} cân tại ${apex}, đẳng thức nào sau đây đúng theo định nghĩa?`,
          options: [
            `${apex}${b} = ${apex}${c} và ${formatAngleHat(b)} = ${formatAngleHat(c)}`,
            `${b}${c} = ${apex}${b}`,
            `${formatAngleHat(apex)} = 90°`,
            `${apex}${b} ⊥ ${apex}${c}`,
          ],
          correctIndex: 0,
          explanation: `Trong tam giác cân tại ${apex}, hai cạnh bên ${apex}${b} = ${apex}${c} và hai góc ở đáy ${formatAngleHat(b)} = ${formatAngleHat(c)}.`,
        });
        break;
      }
      case 'RIGHT_TRIANGLE': {
        const rightAt = p.rightAt as string;
        const [b, c] = getOtherVertices(p.vertices || ['A', 'B', 'C'], rightAt);
        quizzes.push({
          id: `q-${step.index}`,
          stepIndex: step.index,
          question: `Trong △${(p.vertices || ['A', 'B', 'C']).join('')} vuông tại ${rightAt}, cạnh huyền là cạnh nào và tổng hai góc nhọn bằng bao nhiêu?`,
          options: [
            `Cạnh huyền ${b}${c}; ${formatAngleHat(b)} + ${formatAngleHat(c)} = 90°`,
            `Cạnh huyền ${rightAt}${b}; ${formatAngleHat(b)} + ${formatAngleHat(c)} = 180°`,
            `Cạnh huyền ${rightAt}${c}; ${formatAngleHat(b)} = ${formatAngleHat(c)}`,
            `Cạnh huyền ${b}${c}; ${formatAngleHat(b)} + ${formatAngleHat(c)} = 180°`,
          ],
          correctIndex: 0,
          explanation: `Cạnh đối diện góc vuông ${formatAngleHat(rightAt)} = 90° là cạnh huyền ${b}${c}. Hai góc nhọn phụ nhau nên ${formatAngleHat(b)} + ${formatAngleHat(c)} = 90°.`,
        });
        break;
      }
      case 'EQUILATERAL_TRIANGLE': {
        const v = (p.vertices || ['A', 'B', 'C']).join('');
        quizzes.push({
          id: `q-${step.index}`,
          stepIndex: step.index,
          question: `Trong tam giác đều △${v}, mỗi góc trong có số đo bằng bao nhiêu?`,
          options: ['60°', '45°', '90°', '120°'],
          correctIndex: 0,
          explanation: `Tam giác đều có ba cạnh bằng nhau và ba góc bằng nhau, mỗi góc bằng 180° : 3 = 60°.`,
        });
        break;
      }
      case 'MIDPOINT':
      case 'MEDIAN': {
        const pt = p.point || p.mid;
        quizzes.push({
          id: `q-${step.index}`,
          stepIndex: step.index,
          question: `${pt} là trung điểm của đoạn thẳng ${p.p1}${p.p2} cho ta suy ra tính chất nào?`,
          options: [
            `${p.p1}${pt} = ${pt}${p.p2} = ${p.p1}${p.p2} / 2`,
            `${p.p1}${pt} = 2 · ${pt}${p.p2}`,
            `${pt} nằm ngoài đoạn thẳng ${p.p1}${p.p2}`,
            `${p.p1}${pt} ⊥ ${pt}${p.p2}`,
          ],
          correctIndex: 0,
          explanation: `Trung điểm ${pt} nằm giữa ${p.p1}, ${p.p2} và chia đoạn ${p.p1}${p.p2} thành hai phần bằng nhau: ${p.p1}${pt} = ${pt}${p.p2}.`,
        });
        break;
      }
      case 'ANGLE_BISECTOR': {
        const ang1 = formatAngleHat(`${p.ray1}${p.vertex}${p.point}`);
        const ang2 = formatAngleHat(`${p.ray2}${p.vertex}${p.point}`);
        const angFull = formatAngleHat(`${p.ray1}${p.vertex}${p.ray2}`);
        quizzes.push({
          id: `q-${step.index}`,
          stepIndex: step.index,
          question: `Tia phân giác ${p.vertex}${p.point} của ${angFull} chia góc đó như thế nào?`,
          options: [
            `${ang1} = ${ang2} = ½ ${angFull}`,
            `${p.vertex}${p.point} ⊥ ${p.ray1}${p.ray2}`,
            `${p.ray1}${p.point} = ${p.ray2}${p.point}`,
            `${ang1} + ${ang2} = 90°`,
          ],
          correctIndex: 0,
          explanation: `Tia phân giác nằm giữa hai cạnh của góc và tạo với hai cạnh ấy hai góc bằng nhau.`,
        });
        break;
      }
      case 'PARALLEL_RAYS': {
        const ang1 = formatAngleHat(`${p.ray1}${p.p1}${p.p2}`);
        const ang2 = formatAngleHat(`${p.ray2}${p.p2}${p.p1}`);
        quizzes.push({
          id: `q-${step.index}`,
          stepIndex: step.index,
          question: `Khi hai tia ${p.p1}${p.ray1} // ${p.p2}${p.ray2} nằm cùng phía đối với ${p.p1}${p.p2}, hai góc trong cùng phía ${ang1} và ${ang2} có tính chất gì?`,
          options: [
            `${ang1} + ${ang2} = 180° (bù nhau)`,
            `${ang1} + ${ang2} = 90° (phụ nhau)`,
            `${ang1} = ${ang2}`,
            `${ang1} − ${ang2} = 90°`,
          ],
          correctIndex: 0,
          explanation: `Vì ${p.p1}${p.ray1} // ${p.p2}${p.ray2} nên cặp góc trong cùng phía ${ang1} và ${ang2} bù nhau: ${ang1} + ${ang2} = 180°.`,
        });
        break;
      }
      case 'BISECTOR_INTERSECTION': {
        const angI = formatAngleHat(`${p.vertex1}${p.point}${p.vertex2}`);
        const ang1 = formatAngleHat(`${p.ray1a}${p.vertex1}${p.ray1b}`);
        const ang2 = formatAngleHat(`${p.ray2a}${p.vertex2}${p.ray2b}`);
        quizzes.push({
          id: `q-${step.index}`,
          stepIndex: step.index,
          question: `Vì ${p.vertex1}${p.point} và ${p.vertex2}${p.point} là hai tia phân giác của ${ang1} và ${ang2}, tổng hai góc trong △${p.vertex1}${p.point}${p.vertex2} tại ${p.vertex1} và ${p.vertex2} bằng gì?`,
          options: [
            `½(${ang1} + ${ang2})`,
            `${ang1} + ${ang2}`,
            `180°`,
            `2(${ang1} + ${ang2})`,
          ],
          correctIndex: 0,
          explanation: `Tia phân giác chia đôi mỗi góc nên tổng hai góc tại ${p.vertex1} và ${p.vertex2} trong △${p.vertex1}${p.point}${p.vertex2} bằng ½(${ang1} + ${ang2}), từ đó suy ra số đo ${angI}.`,
        });
        break;
      }
      case 'PERPENDICULAR': {
        const a1 = formatAngleHat(`${p.from}${p.foot}${p.lineP1}`);
        const a2 = formatAngleHat(`${p.from}${p.foot}${p.lineP2}`);
        quizzes.push({
          id: `q-${step.index}`,
          stepIndex: step.index,
          question: `Khi kẻ ${p.from}${p.foot} ⊥ ${p.lineP1}${p.lineP2} tại ${p.foot}, góc nào có số đo bằng 90°?`,
          options: [
            `${a1} = ${a2} = 90°`,
            `${formatAngleHat(`${p.foot}${p.from}${p.lineP1}`)} = 90°`,
            `${formatAngleHat(`${p.lineP1}${p.lineP2}${p.from}`)} = 90°`,
            `${formatAngleHat(`${p.from}${p.lineP1}${p.foot}`)} = 45°`,
          ],
          correctIndex: 0,
          explanation: `Hai đường thẳng vuông góc tại ${p.foot} tạo thành các góc vuông bằng 90° tại chân đường vuông góc ${p.foot}.`,
        });
        break;
      }
      case 'ANGLE_MARK':
      case 'PARALLEL_TRANSVERSAL': {
        const deg = Number(p.degrees) || 65;
        const aLabel = p.angleLabel ? formatAngleHat(p.angleLabel) : 'Â₁';
        const bLabel = p.partnerLabel ? formatAngleHat(p.partnerLabel) : 'B̂₁';
        quizzes.push({
          id: `q-${step.index}-slt`,
          stepIndex: step.index,
          question: `Vì ${p.line1 || 'a'} // ${p.line2 || 'b'} và ${aLabel} = ${deg}° so le trong với ${bLabel}, số đo ${bLabel} bằng bao nhiêu?`,
          options: [`${deg}°`, `${180 - deg}°`, `${90 - deg}°`, `${deg * 2}°`],
          correctIndex: 0,
          explanation: `Nếu một đường thẳng cắt hai đường thẳng song song thì hai góc so le trong bằng nhau, suy ra ${bLabel} = ${aLabel} = ${deg}°.`,
        });
        quizzes.push({
          id: `q-${step.index}-kb`,
          stepIndex: step.index,
          question: `Góc kề bù với ${bLabel} (biết ${bLabel} = ${deg}°) có số đo bằng bao nhiêu?`,
          options: [`${180 - deg}°`, `${deg}°`, `${90 - deg}°`, `180°`],
          correctIndex: 0,
          explanation: `Hai góc kề bù có tổng số đo bằng 180°, nên góc kề bù với ${bLabel} bằng 180° − ${deg}° = ${180 - deg}°.`,
        });
        break;
      }
      case 'PARALLEL_THROUGH': {
        quizzes.push({
          id: `q-${step.index}`,
          stepIndex: step.index,
          question: `Qua điểm ${p.through} ngoài đường thẳng ${p.parallelP1}${p.parallelP2}, ta kẻ được bao nhiêu đường thẳng song song với ${p.parallelP1}${p.parallelP2}?`,
          options: [
            'Chỉ có một đường thẳng duy nhất (Tiên đề Euclid)',
            'Có hai đường thẳng',
            'Có vô số đường thẳng',
            'Không kẻ được đường nào',
          ],
          correctIndex: 0,
          explanation: `Theo Tiên đề Euclid (Hình học 7), qua một điểm nằm ngoài một đường thẳng chỉ có một đường thẳng song song với đường thẳng đó.`,
        });
        break;
      }
      case 'OPPOSITE_RAY_EQUAL': {
        quizzes.push({
          id: `q-${step.index}`,
          stepIndex: step.index,
          question: `Trên tia đối của tia ${p.origin}${p.ref} lấy ${p.point} sao cho ${p.origin}${p.point} = ${p.origin}${p.ref}. Điểm ${p.origin} có vai trò gì đối với đoạn ${p.ref}${p.point}?`,
          options: [
            `${p.origin} là trung điểm của đoạn thẳng ${p.ref}${p.point}`,
            `${p.ref} là trung điểm của ${p.origin}${p.point}`,
            `${p.point} nằm giữa ${p.origin} và ${p.ref}`,
            `${p.origin}${p.point} ⊥ ${p.origin}${p.ref}`,
          ],
          correctIndex: 0,
          explanation: `Vì ${p.origin}${p.point} và ${p.origin}${p.ref} là hai tia đối nhau nên ${p.origin} nằm giữa ${p.ref}, ${p.point}, lại có ${p.origin}${p.point} = ${p.origin}${p.ref} nên ${p.origin} là trung điểm của ${p.ref}${p.point}.`,
        });
        break;
      }
      case 'INTERSECTING_LINES_ANGLE': {
        const deg = Number(p.degrees) || 60;
        const ang1 = formatAngleHat(`${p.angleRay1 || p.line1A}${p.origin}${p.angleRay2 || p.line2A}`);
        const oppRay1 = (p.angleRay1 || p.line1A) === p.line1A ? p.line1B : p.line1A;
        const oppRay2 = (p.angleRay2 || p.line2A) === p.line2A ? p.line2B : p.line2A;
        const angOpp = formatAngleHat(`${oppRay1}${p.origin}${oppRay2}`);
        quizzes.push({
          id: `q-${step.index}`,
          stepIndex: step.index,
          question: `Hai đường thẳng ${p.line1A}${p.line1B} và ${p.line2A}${p.line2B} cắt nhau tại ${p.origin} biết ${ang1} = ${deg}°. Số đo góc đối đỉnh ${angOpp} bằng bao nhiêu?`,
          options: [`${deg}°`, `${180 - deg}°`, `${90 - deg > 0 ? 90 - deg : 90}°`, `180°`],
          correctIndex: 0,
          explanation: `Hai góc đối đỉnh thì bằng nhau nên ${angOpp} = ${ang1} = ${deg}° (còn hai góc kề bù với nó bằng ${180 - deg}°).`,
        });
        break;
      }
      case 'PERP_BISECTOR_INTERSECTION': {
        const verts = Array.from(new Set([p.seg1P1, p.seg1P2, p.seg2P1, p.seg2P2].filter(Boolean)));
        const pt = p.point || 'O';
        const vStr = verts.map((v: string) => `${pt}${v}`).join(' = ');
        quizzes.push({
          id: `q-${step.index}`,
          stepIndex: step.index,
          question: `Giao điểm ${pt} của hai đường trung trực các cạnh ${p.seg1P1}${p.seg1P2} và ${p.seg2P1}${p.seg2P2} có tính chất đặc biệt gì?`,
          options: [
            `${vStr} (cách đều các đỉnh của tam giác)`,
            `${pt} là trung điểm của ${p.seg1P1}${p.seg1P2}`,
            `${pt} luôn nằm trên cạnh ${p.seg1P1}${p.seg1P2}`,
            `${pt} là trọng tâm của tam giác`,
          ],
          correctIndex: 0,
          explanation: `Ba đường trung trực của một tam giác đồng quy tại một điểm cách đều ba đỉnh (${vStr}) — đó là tâm đường tròn ngoại tiếp tam giác.`,
        });
        break;
      }
      case 'EXTERNAL_TRIANGLE': {
        const triName = `${p.baseP1}${p.baseP2}${p.newPoint}`;
        const isEq = p.kind === 'equilateral';
        quizzes.push({
          id: `q-${step.index}`,
          stepIndex: step.index,
          question: isEq
            ? `Vì △${triName} đều được dựng trên cạnh ${p.baseP1}${p.baseP2}, phát biểu nào sau đây đúng?`
            : `Vì △${triName} vuông cân được dựng trên cạnh ${p.baseP1}${p.baseP2}, góc nhọn ở đáy bằng bao nhiêu?`,
          options: isEq
            ? [
                `${p.baseP1}${p.newPoint} = ${p.baseP2}${p.newPoint} = ${p.baseP1}${p.baseP2} và mỗi góc bằng 60°`,
                `Mỗi góc của △${triName} bằng 45°`,
                `△${triName} vuông tại ${p.newPoint}`,
                `${p.baseP1}${p.newPoint} ⊥ ${p.baseP2}${p.newPoint}`,
              ]
            : ['45°', '60°', '30°', '90°'],
          correctIndex: 0,
          explanation: isEq
            ? `Tam giác đều có 3 cạnh bằng nhau và 3 góc đều bằng 60°.`
            : `Tam giác vuông cân có một góc 90° và hai góc nhọn bằng nhau, mỗi góc bằng (180° − 90°) : 2 = 45°.`,
        });
        break;
      }
      case 'ZIGZAG_ANGLES': {
        const d1 = Number(p.deg1) || 40;
        const d2 = Number(p.deg2) || 50;
        const angC = formatAngleHat(`${p.p1}${p.bendPoint}${p.p2}`);
        quizzes.push({
          id: `q-${step.index}`,
          stepIndex: step.index,
          question: `Khi ${p.p1}${p.ray1} // ${p.p2}${p.ray2} và kẻ tia phụ qua ${p.bendPoint} song song với ${p.p1}${p.ray1}, biết ${p.label1} = ${d1}°, ${p.label2} = ${d2}°, số đo ${angC} bằng bao nhiêu?`,
          options: [`${d1 + d2}°`, `${Math.abs(d2 - d1)}°`, `${180 - d1 - d2}°`, `180°`],
          correctIndex: 0,
          explanation: `Kẻ tia phụ song song chia ${angC} thành hai góc so le trong lần lượt bằng ${d1}° và ${d2}°, suy ra ${angC} = ${d1}° + ${d2}° = ${d1 + d2}°.`,
        });
        break;
      }
      default:
        break;
    }
  }

  return quizzes.slice(0, 5);
}

/**
 * Rule-based Vietnamese Grade 7 Geometry NLP Parser
 */
export function parseGeometryRuleBased(rawInput: string): ParseResult {
  const normalizedText = normalizeMathText(rawInput);
  const clauses = splitIntoClauses(normalizedText);
  const steps: GeometryStep[] = [];
  const unrecognizedClauses: string[] = [];

  let knownTriangle: string[] = ['A', 'B', 'C'];
  let knownAngle: { ray1: string; vertex: string; ray2: string } | null = null;
  let parallelCtx: { line1: string; line2: string; transversal?: string; p1?: string; p2?: string } | null = null;
  let parallelRaysCtx: { p1: string; ray1: string; p2: string; ray2: string } | null = null;
  let intersectingLinesCtx: {
    line1A: string;
    line1B: string;
    line2A: string;
    line2B: string;
    origin: string;
    stepIndex: number;
  } | null = null;

  // Track recently constructed segments/rays by geometric role so anaphoric clauses like
  // "Các tia phân giác đó cắt nhau tại I" or "Hai đường cao trên cắt nhau tại H" resolve accurately.
  const constructedBisectors: [string, string][] = [];
  const constructedAltitudes: [string, string][] = [];
  const constructedMedians: [string, string][] = [];
  const constructedLines: [string, string][] = [];

  const addStep = (step: Omit<GeometryStep, 'id' | 'index'>) => {
    const idx = steps.length + 1;
    steps.push({
      ...step,
      id: `step-${idx}`,
      index: idx,
    });
    const p = step.params || {};
    if (step.commandType === 'ANGLE_BISECTOR' && p.vertex && p.point) {
      const pair: [string, string] = [p.vertex, p.point];
      constructedBisectors.push(pair);
      constructedLines.push(pair);
    } else if (step.commandType === 'PERPENDICULAR' && p.from && p.foot) {
      const pair: [string, string] = [p.from, p.foot];
      constructedAltitudes.push(pair);
      constructedLines.push(pair);
    } else if (step.commandType === 'MEDIAN' && p.vertex && p.point) {
      const pair: [string, string] = [p.vertex, p.point];
      constructedMedians.push(pair);
      constructedLines.push(pair);
    } else if (step.commandType === 'CONNECT' && p.from && p.to) {
      constructedLines.push([p.from, p.to]);
    } else if (step.commandType === 'PARALLEL_THROUGH' && p.through && p.point) {
      constructedLines.push([p.through, p.point]);
    }
  };

  for (const parsedClause of clauses) {
    const clause = parsedClause.text;
    const partLabel = parsedClause.partLabel;
    const lower = clause.toLowerCase();

    // 1. CONCLUSION (Only genuine conclusion verbs or question-form conclusions — NEVER blindly dump hypotheses in a)/b)/c) into KL!)
    if (isConclusionClause(clause)) {
      // Merge standalone "Vì sao" / "Tại sao" / "Giải thích" into the immediately preceding CONCLUSION of the same part
      if (/^(?:vì\s+sao|tại\s+sao|giải\s+thích(?:\s+vì\s+sao)?)$/i.test(clause.trim())) {
        const prevStep = steps[steps.length - 1];
        if (prevStep && prevStep.commandType === 'CONCLUSION' && prevStep.params?.partLabel === partLabel) {
          prevStep.originalSentence = `${prevStep.originalSentence.replace(/[?.\s]+$/, '')}? ${clause.trim()}?`;
          if (Array.isArray(prevStep.klItems) && prevStep.klItems.length > 0) {
            const lastIdx = prevStep.klItems.length - 1;
            prevStep.klItems[lastIdx] = `${prevStep.klItems[lastIdx].replace(/[?.\s]+$/, '')}? ${clause.trim()}?`;
          }
          continue;
        }
      }

      const cleaned = clause
        .replace(/^(?:hãy\s+)?(?:chứng\s+minh(?:\s+rằng)?|cm)\s*:?\s*/i, '')
        .trim();
      const protectedCleaned = cleaned
        .replace(/\([^()]*\)/g, (m) => m.replace(/;/g, '__SEMI__').replace(/,/g, '__COMMA__'))
        .replace(/\b([A-Z])\s*,\s*([A-Z])(?:\s*,\s*([A-Z]))?\b/g, (_m, a, b, c) =>
          c ? `${a}__COMMA__ ${b}__COMMA__ ${c}` : `${a}__COMMA__ ${b}`
        );
      const rawGoals = protectedCleaned
        .split(/\s*(?:;|và|,|\b[a-d]\))\s*/i)
        .map((g) => g.replace(/__SEMI__/g, ';').replace(/__COMMA__/g, ',').trim())
        .filter((g) => g.length > 1);

      const isCalc = /^(?:hãy\s+)?(?:tính|tìm|so\s+sánh|xác\s+định)/i.test(clause);

      if (/kề bù/i.test(lower)) {
        const prevAngleStep = [...steps]
          .reverse()
          .find((s) => s.commandType === 'ANGLE_MARK' || s.commandType === 'PARALLEL_TRANSVERSAL');
        if (prevAngleStep) {
          prevAngleStep.params.showSupplementary = true;
        }
      }

      const displaySentence = partLabel ? `${partLabel}) ${clause}` : clause;
      const goalList = rawGoals.length > 0 ? rawGoals : [cleaned || clause];
      const formattedKlItems = partLabel
        ? goalList.map((g, i) => (i === 0 ? `${partLabel}) ${g}` : g))
        : goalList;

      addStep({
        originalSentence: displaySentence,
        commandType: 'CONCLUSION',
        geogebraCode: isCalc
          ? `Tinh("${partLabel ? `${partLabel}) ` : ''}${clause}")`
          : `KetLuan("${formattedKlItems.join('; ')}")`,
        params: { goals: goalList, partLabel },
        pedagogicalNote: isCalc
          ? 'Đây là câu hỏi tính toán: Các đối tượng cần tính được vẽ nổi bật bằng màu hồng nét đứt để dễ quan sát và đối chiếu với giả thiết.'
          : 'Đây là câu Kết luận cần chứng minh: Các đoạn thẳng, tam giác hoặc góc cần chứng minh được vẽ nổi bật bằng màu hồng nét đứt để dễ đối chiếu với giả thiết.',
        klItems: formattedKlItems,
      });
      continue;
    }

    // 2A-0. TWO OR THREE PARALLEL RAYS ("Cho hình vẽ có Ax // By", "Ax // By // Cz") OR SINGLE AUXILIARY RAY ("Kẻ tia Cz // Ax", "Qua C kẻ tia Cz // Ax")
    const parRaysMatch = clause.match(
      /(?:[Tt]ia\s+)?\b([A-Z])([a-z])\b\s*(?:\/\/|song song\s+(?:với\s+)?)\s*(?:[Tt]ia\s+)?\b([A-Z])([a-z])\b(?:\s*(?:\/\/|và)\s*(?:[Tt]ia\s+)?\b([A-Z])([a-z])\b)?/
    );
    if (parRaysMatch) {
      const p1 = parRaysMatch[1];
      const ray1 = parRaysMatch[2];
      const p2 = parRaysMatch[3];
      const ray2 = parRaysMatch[4];
      const p3 = parRaysMatch[5];
      const ray3 = parRaysMatch[6];
      const opposite = /ngược phía|khác phía|so le/i.test(lower);

      const matchesExistingRef =
        parallelRaysCtx &&
        !p3 &&
        ((p2 === parallelRaysCtx.p1 && ray2 === parallelRaysCtx.ray1) ||
          (p2 === parallelRaysCtx.p2 && ray2 === parallelRaysCtx.ray2));

      if (matchesExistingRef || /(?:qua|từ)\s+[A-Z]\s+(?:kẻ|vẽ)/i.test(clause)) {
        addStep({
          originalSentence: clause,
          commandType: 'PARALLEL_RAY',
          geogebraCode: `TiaSongSongQua(${p1}${ray1}, ${p2}${ray2})`,
          params: {
            point: p1,
            ray: ray1,
            parallelToP: p2,
            parallelToRay: ray2,
            refP1: parallelRaysCtx?.p1 || p2,
            refRay1: parallelRaysCtx?.ray1 || ray2,
            refP2: parallelRaysCtx?.p2,
            refRay2: parallelRaysCtx?.ray2,
            opposite,
          },
          pedagogicalNote: `Qua điểm ${p1} kẻ tia phụ ${p1}${ray1} song song với tia ${p2}${ray2} để tạo các cặp góc so le trong (hoặc trong cùng phía) dễ tính toán.`,
          gtItem: `${p1}${ray1} // ${p2}${ray2}`,
        });
        continue;
      }

      parallelRaysCtx = { p1, ray1, p2, ray2 };
      addStep({
        originalSentence: clause,
        commandType: 'PARALLEL_RAYS',
        geogebraCode: p3
          ? `TiaSongSong(${p1}${ray1}, ${p2}${ray2}, ${p3}${ray3})`
          : `TiaSongSong(${p1}${ray1}, ${p2}${ray2})`,
        params: { p1, ray1, p2, ray2, p3, ray3, opposite },
        pedagogicalNote: `Vẽ hai tia song song ${p1}${ray1} // ${p2}${ray2}${p3 ? ` // ${p3}${ray3}` : ''} và đánh dấu cặp mũi tên song song (>>).`,
        gtItem: p3 ? `${p1}${ray1} // ${p2}${ray2} // ${p3}${ray3}` : `${p1}${ray1} // ${p2}${ray2}`,
      });
      continue;
    }

    // 2A-1. TWO INTERSECTING LINES WITH ANGLE ("Cho hai đường thẳng xy và zt cắt nhau tại O sao cho góc xOz = 60°")
    const interLinesMatch = clause.match(
      /(?:cho\s+)?(?:hai|2)\s+đường thẳng\s+([a-zA-Z])([a-zA-Z]'?)\s*(?:,|và)\s*([a-zA-Z])([a-zA-Z]'?)\s+cắt nhau\s+tại\s+([A-Z])/i
    );
    if (interLinesMatch) {
      const l1a = interLinesMatch[1];
      const l1b = interLinesMatch[2];
      const l2a = interLinesMatch[3];
      const l2b = interLinesMatch[4];
      const origin = interLinesMatch[5];
      const isLowerPair = /^[a-z]/.test(l1a) && /^[a-z]/.test(l2a);
      const meas = extractAngleMeasurements(clause);
      if (isLowerPair || steps.length === 0 || meas.length > 0) {
        let degrees = 60;
        let angleRay1 = l1a;
        let angleRay2 = l2a;
        let exactLabel = false;
        if (meas.length > 0) {
          degrees = meas[0].degrees;
          exactLabel = true;
          const stripped = stripHat(meas[0].raw);
          if (stripped.length === 3 && stripped[1] === origin) {
            const rA = stripped[0];
            const rB = stripped[2];
            if (rA === l1a || rA === l1b) {
              angleRay1 = rA;
              angleRay2 = rB;
            } else if (rB === l1a || rB === l1b) {
              angleRay1 = rB;
              angleRay2 = rA;
            }
          }
        }
        const angDisp = formatAngleHat(`${angleRay1}${origin}${angleRay2}`);
        addStep({
          originalSentence: clause,
          commandType: 'INTERSECTING_LINES_ANGLE',
          geogebraCode: exactLabel
            ? `HaiDuongCatNhau(${l1a}${l1b}, ${l2a}${l2b}, ${origin}, ${angDisp}=${degrees}°)`
            : `HaiDuongCatNhau(${l1a}${l1b}, ${l2a}${l2b}, ${origin})`,
          params: {
            line1A: l1a,
            line1B: l1b,
            line2A: l2a,
            line2B: l2b,
            origin,
            angleRay1,
            angleRay2,
            degrees,
            exactLabel,
          },
          pedagogicalNote: `Vẽ hai đường thẳng ${l1a}${l1b} và ${l2a}${l2b} cắt nhau tại ${origin}${exactLabel ? ` sao cho ${angDisp} = ${degrees}° (dùng thước đo góc)` : ''}, tạo hai cặp góc đối đỉnh.`,
          gtItem: exactLabel
            ? `${l1a}${l1b} ∩ ${l2a}${l2b} = {${origin}}; ${angDisp} = ${degrees}°`
            : `${l1a}${l1b} ∩ ${l2a}${l2b} = {${origin}}`,
        });
        intersectingLinesCtx = {
          line1A: l1a,
          line1B: l1b,
          line2A: l2a,
          line2B: l2b,
          origin,
          stepIndex: steps.length,
        };
        continue;
      }
    }

    // 2A. TWO PARALLEL LINES ("Cho hai đường thẳng song song a và b" / "a song song với b" / "a // b" / "xx' // yy'")
    const twoParMatch =
      clause.match(
        /hai đường thẳng(?:\s+song song)?\s+([a-z](?:[a-z]?'?|[₀₁₂₃₄₅₆₇₈₉0-9]))\s*(?:\/\/|và|,)\s*([a-z](?:[a-z]?'?|[₀₁₂₃₄₅₆₇₈₉0-9]))(?:\s+song song)?/i
      ) ||
      clause.match(
        /đường thẳng\s+([a-z](?:[a-z]?'?|[₀₁₂₃₄₅₆₇₈₉0-9]))\s*(?:song song\s+với|\/\/)\s*(?:đường thẳng\s+)?([a-z](?:[a-z]?'?|[₀₁₂₃₄₅₆₇₈₉0-9]))/i
      ) ||
      clause.match(
        /^(?:cho\s+(?:hình vẽ\s+có\s+)?)?([a-z](?:[a-z]?'?|[₀₁₂₃₄₅₆₇₈₉0-9]))\s*\/\/\s*([a-z](?:[a-z]?'?|[₀₁₂₃₄₅₆₇₈₉0-9]))(?=\s|$|[.,;)])/i
      );
    if (twoParMatch && !/cắt\s+[a-z]/i.test(clause)) {
      const line1 = twoParMatch[1];
      const line2 = twoParMatch[2];
      parallelCtx = { line1, line2 };
      addStep({
        originalSentence: clause,
        commandType: 'PARALLEL_LINES',
        geogebraCode: `SongSong(${line1}, ${line2})`,
        params: { line1, line2 },
        pedagogicalNote: `Dùng thước thẳng và êke vẽ hai đường thẳng song song ${line1} // ${line2}, đánh dấu cặp mũi tên song song (>>) màu xanh dương.`,
        gtItem: `${line1} // ${line2}`,
      });
      continue;
    }

    // 2B. TRANSVERSAL CUTTING TWO PARALLEL LINES
    // Supports both: "cắt a tại A và cắt b tại B" AND "cắt a, b lần lượt tại A và B" AND "xx' / yy'"
    // Strictly requires lowercase line names (a, b, xx', yy', d1) so it NEVER steals "song song BC cắt AB, AC tại D, E"
    const cutSeparately = !/song song|\/\//i.test(clause)
      ? clause.match(
          /[Cc]ắt\s+([a-z](?:[a-z]?'?|[₀₁₂₃₄₅₆₇₈₉0-9]))\s+tại\s+([A-Z]).*?(?:cắt\s+)?([a-z](?:[a-z]?'?|[₀₁₂₃₄₅₆₇₈₉0-9]))\s+tại\s+([A-Z])/
        )
      : null;
    const cutRespectively = !/song song|\/\//i.test(clause)
      ? clause.match(
          /[Cc]ắt\s+(?:hai đường thẳng\s+)?([a-z](?:[a-z]?'?|[₀₁₂₃₄₅₆₇₈₉0-9]))\s*(?:,|và)\s*([a-z](?:[a-z]?'?|[₀₁₂₃₄₅₆₇₈₉0-9]))\s+(?:lần lượt\s+)?tại\s+([A-Z])\s*(?:,|và)\s*([A-Z])/
        )
      : null;
    if (cutSeparately || cutRespectively) {
      const transNameMatch = clause.match(/(?:[Đđ]ường thẳng|[Cc]át tuyến)\s+([a-z](?:[a-z]?'?|[₀₁₂₃₄₅₆₇₈₉0-9]))\s+cắt/);
      const line1: string = parallelCtx?.line1 ?? (cutSeparately ? cutSeparately[1] : cutRespectively![1]);
      const line2: string = parallelCtx?.line2 ?? (cutSeparately ? cutSeparately[3] : cutRespectively![2]);
      const p1: string = cutSeparately ? cutSeparately[2] : cutRespectively![3];
      const p2: string = cutSeparately ? cutSeparately[4] : cutRespectively![4];
      const transversal: string = transNameMatch ? transNameMatch[1] : 'c';
      const meas = extractAngleMeasurements(clause);

      parallelCtx = { line1, line2, transversal, p1, p2 };

      if (meas.length > 0) {
        const angleLabel = meas[0].label;
        const degrees = meas[0].degrees;
        const allAngles = extractAngleTokens(clause);
        const partnerLabel = allAngles.find((t) => t !== angleLabel) || formatAngleHat(`${p2}₁`);
        addStep({
          originalSentence: clause,
          commandType: 'PARALLEL_TRANSVERSAL',
          geogebraCode: `SongSongCatTuyen(${line1}, ${line2}, ${transversal}, ${p1}, ${p2}, ${angleLabel}=${degrees}°)`,
          params: { line1, line2, transversal, p1, p2, angleLabel, partnerLabel, degrees },
          pedagogicalNote: `Vẽ hai đường thẳng song song ${line1} // ${line2}, kẻ cát tuyến ${transversal} cắt ${line1} tại ${p1}, cắt ${line2} tại ${p2} sao cho ${angleLabel} = ${degrees}°.`,
          gtItem: `${line1} // ${line2}; ${transversal} ∩ ${line1} = {${p1}}, ${transversal} ∩ ${line2} = {${p2}}; ${angleLabel} = ${degrees}°`,
        });
      } else {
        addStep({
          originalSentence: clause,
          commandType: 'TRANSVERSAL',
          geogebraCode: `CatTuyen(${transversal}, ${line1}, ${line2}, ${p1}, ${p2})`,
          params: { line1, line2, transversal, p1, p2 },
          pedagogicalNote: `Kẻ cát tuyến ${transversal} cắt đường thẳng ${line1} tại giao điểm ${p1} và cắt đường thẳng ${line2} tại giao điểm ${p2}.`,
          gtItem: `${transversal} ∩ ${line1} = {${p1}}; ${transversal} ∩ ${line2} = {${p2}}`,
        });
      }
      continue;
    }

    // 2C-0. ZIGZAG ANGLES BETWEEN PARALLEL RAYS ("Biết góc xAC = 40°, góc yBC = 50°")
    const angleMeasurements = extractAngleMeasurements(clause);
    if (angleMeasurements.length >= 1 && parallelRaysCtx && !/(?:△|tam giác)/i.test(clause)) {
      const parsedRays = angleMeasurements
        .map((m) => {
          const s = stripHat(m.raw);
          if (s.length !== 3) return null;
          const v = s[1];
          if (v === parallelRaysCtx!.p1 && (s[0] === parallelRaysCtx!.ray1 || s[2] === parallelRaysCtx!.ray1)) {
            const bend = s[0] === parallelRaysCtx!.ray1 ? s[2] : s[0];
            return { slot: 1 as const, bend, deg: m.degrees, label: m.label };
          }
          if (v === parallelRaysCtx!.p2 && (s[0] === parallelRaysCtx!.ray2 || s[2] === parallelRaysCtx!.ray2)) {
            const bend = s[0] === parallelRaysCtx!.ray2 ? s[2] : s[0];
            return { slot: 2 as const, bend, deg: m.degrees, label: m.label };
          }
          return null;
        })
        .filter((x): x is { slot: 1 | 2; bend: string; deg: number; label: string } => x !== null);

      if (parsedRays.length > 0) {
        const a1 = parsedRays.find((r) => r.slot === 1);
        const a2 = parsedRays.find((r) => r.slot === 2);
        const bendPoint = a1?.bend || a2?.bend || 'C';
        const existingZigzag = steps.find(
          (s) => s.commandType === 'ZIGZAG_ANGLES' && s.params.bendPoint === bendPoint
        );
        if (existingZigzag) {
          if (a1) {
            existingZigzag.params.deg1 = a1.deg;
            existingZigzag.params.label1 = a1.label;
          }
          if (a2) {
            existingZigzag.params.deg2 = a2.deg;
            existingZigzag.params.label2 = a2.label;
          }
          existingZigzag.gtItem = `${existingZigzag.params.label1} = ${existingZigzag.params.deg1}°; ${existingZigzag.params.label2} = ${existingZigzag.params.deg2}°`;
          continue;
        }
        const deg1 = a1?.deg ?? 40;
        const deg2 = a2?.deg ?? 50;
        const label1 = a1?.label || formatAngleHat(`${parallelRaysCtx.ray1}${parallelRaysCtx.p1}${bendPoint}`);
        const label2 = a2?.label || formatAngleHat(`${parallelRaysCtx.ray2}${parallelRaysCtx.p2}${bendPoint}`);
        addStep({
          originalSentence: clause,
          commandType: 'ZIGZAG_ANGLES',
          geogebraCode: `GocChuM(${bendPoint}, ${label1}=${deg1}°, ${label2}=${deg2}°)`,
          params: {
            bendPoint,
            p1: parallelRaysCtx.p1,
            ray1: parallelRaysCtx.ray1,
            deg1,
            label1,
            p2: parallelRaysCtx.p2,
            ray2: parallelRaysCtx.ray2,
            deg2,
            label2,
          },
          pedagogicalNote: `Từ ${parallelRaysCtx.p1} và ${parallelRaysCtx.p2}, dùng thước đo góc dựng ${label1} = ${deg1}° và ${label2} = ${deg2}° cắt nhau tại điểm gấp khúc ${bendPoint}.`,
          gtItem: a1 && a2 ? `${label1} = ${deg1}°; ${label2} = ${deg2}°` : a1 ? `${label1} = ${deg1}°` : `${label2} = ${deg2}°`,
        });
        continue;
      }
    }

    // 2C-1. FOLLOW-UP ANGLE ON INTERSECTING LINES ("Biết xÔz = 60°")
    if (angleMeasurements.length > 0 && intersectingLinesCtx && !/(?:△|tam giác)/i.test(clause)) {
      const m = angleMeasurements[0];
      const stripped = stripHat(m.raw);
      if (stripped.length === 3 && stripped[1] === intersectingLinesCtx.origin) {
        const prevStep = steps[intersectingLinesCtx.stepIndex - 1];
        if (prevStep && prevStep.commandType === 'INTERSECTING_LINES_ANGLE') {
          const rA = stripped[0];
          const rB = stripped[2];
          if (rA === intersectingLinesCtx.line1A || rA === intersectingLinesCtx.line1B) {
            prevStep.params.angleRay1 = rA;
            prevStep.params.angleRay2 = rB;
          } else {
            prevStep.params.angleRay1 = rB;
            prevStep.params.angleRay2 = rA;
          }
          prevStep.params.degrees = m.degrees;
          prevStep.params.exactLabel = true;
          prevStep.gtItem = `${prevStep.gtItem}; ${m.label} = ${m.degrees}°`;
          continue;
        }
      }
    }

    // 2C. ANGLE MEASUREMENT CLAUSE ON EXISTING TRANSVERSAL ("Biết Â₁ = 65° (góc so le trong với B̂₁)")
    if (angleMeasurements.length > 0 && parallelCtx && !/(?:△|tam giác)/i.test(clause)) {
      const mainAng = angleMeasurements[0];
      const allAngles = extractAngleTokens(clause);
      const partnerLabel =
        allAngles.find((t) => t !== mainAng.label) || formatAngleHat(`${parallelCtx.p2 || 'B'}₁`);
      const relation = /đồng vị/i.test(lower)
        ? 'dong_vi'
        : /trong cùng phía/i.test(lower)
        ? 'trong_cung_phia'
        : 'so_le_trong';
      const relLabel =
        relation === 'dong_vi' ? 'đồng vị' : relation === 'trong_cung_phia' ? 'trong cùng phía' : 'so le trong';

      addStep({
        originalSentence: clause,
        commandType: 'ANGLE_MARK',
        geogebraCode: `DanhDauGoc(${mainAng.label}=${mainAng.degrees}°, ${partnerLabel}, ${relation})`,
        params: {
          line1: parallelCtx.line1,
          line2: parallelCtx.line2,
          transversal: parallelCtx.transversal || 'c',
          p1: parallelCtx.p1 || 'A',
          p2: parallelCtx.p2 || 'B',
          angleLabel: mainAng.label,
          partnerLabel,
          relation,
          degrees: mainAng.degrees,
          showSupplementary: false,
        },
        pedagogicalNote: `Dùng thước đo góc xác định ${mainAng.label} = ${mainAng.degrees}° tại đỉnh ${parallelCtx.p1 || 'A'} và đánh dấu cặp góc ${relLabel} với ${partnerLabel} tại đỉnh ${parallelCtx.p2 || 'B'}.`,
        gtItem: `${mainAng.label} = ${mainAng.degrees}° (${relLabel} với ${partnerLabel})`,
      });
      continue;
    }

    // 2C-2. FOLLOW-UP VERTEX ANGLE MEASUREMENT ON EXISTING TRIANGLE ("Biết Â = 50°" / "Biết B̂ = 40°, Ĉ = 60°")
    if (
      angleMeasurements.length > 0 &&
      !/(?:△|tam giác)/i.test(clause) &&
      steps.length > 0 &&
      angleMeasurements.every((m) => knownTriangle.includes(m.vertex))
    ) {
      const prevTri = [...steps]
        .reverse()
        .find((s) =>
          ['TRIANGLE', 'ISOSCELES_TRIANGLE', 'RIGHT_TRIANGLE', 'ANGLE_TRIANGLE'].includes(s.commandType)
        );
      if (prevTri) {
        prevTri.params.angles = { ...(prevTri.params.angles || {}) };
        angleMeasurements.forEach((m) => {
          prevTri.params.angles[m.vertex] = m.degrees;
        });
        const labelStr = angleMeasurements.map((m) => `${m.label} = ${m.degrees}°`).join(', ');
        addStep({
          originalSentence: clause,
          commandType: 'ANGLE_MARK',
          geogebraCode: `DanhDauGocTamGiac(${labelStr})`,
          params: {
            mode: 'triangle',
            vertices: knownTriangle,
            triangleAngles: angleMeasurements.map((m) => {
              const [r1, r2] = getOtherVertices(knownTriangle, m.vertex);
              return { vertex: m.vertex, p1: r1, p2: r2, degrees: m.degrees, label: m.label };
            }),
          },
          pedagogicalNote: `Dùng thước đo góc xác định chính xác số đo ${labelStr} trong △${knownTriangle.join('')}.`,
          gtItem: labelStr,
        });
        continue;
      }
    }

    // 2D. EXTERNAL / INTERNAL TRIANGLE BUILT ON A SIDE ("Vẽ ra phía ngoài △ABC tam giác đều ABD" / "tam giác vuông cân tại A là ABD")
    const extTriMatch = clause.match(
      /(?:vẽ|dựng|kẻ)\s+(?:về\s+|ra\s+)?phía\s+(ngoài|trong)\s+(?:△|tam giác)\s*([A-Z])([A-Z])([A-Z]).*?(?:△|tam giác)\s+(đều|vuông cân)(?:\s+(?:vuông\s+)?(?:tại|đỉnh)\s+([A-Z]))?(?:\s+là)?\s+(?:(?:△|tam giác)\s*)?([A-Z])([A-Z])([A-Z])/i
    );
    if (extTriMatch) {
      const outward = extTriMatch[1].toLowerCase() === 'ngoài';
      const refTri = [extTriMatch[2], extTriMatch[3], extTriMatch[4]];
      const kind = /đều/i.test(extTriMatch[5]) ? 'equilateral' : 'right_isosceles';
      const explicitRightAt = extTriMatch[6];
      const newTri = [extTriMatch[7], extTriMatch[8], extTriMatch[9]];

      const shared = newTri.filter((v) => refTri.includes(v));
      const newPoint = newTri.find((v) => !refTri.includes(v)) || newTri[2];
      const baseP1 = shared[0] || refTri[0];
      const baseP2 = shared[1] || refTri[1];
      const refOpposite = refTri.find((v) => v !== baseP1 && v !== baseP2) || refTri[2];
      const rightAt = kind === 'right_isosceles' ? explicitRightAt || newPoint : undefined;

      addStep({
        originalSentence: clause,
        commandType: 'EXTERNAL_TRIANGLE',
        geogebraCode:
          kind === 'equilateral'
            ? `TamGiacDeuBenNgoai(${baseP1}, ${baseP2}, ${newPoint}, ngoai=${outward})`
            : `TamGiacVuongCanBenNgoai(${baseP1}, ${baseP2}, ${newPoint}, vuongTai=${rightAt})`,
        params: {
          baseP1,
          baseP2,
          newPoint,
          refOpposite,
          outward,
          kind,
          rightAt,
        },
        pedagogicalNote:
          kind === 'equilateral'
            ? `Trên cạnh ${baseP1}${baseP2}, dựng về phía ${outward ? 'ngoài' : 'trong'} △${refTri.join('')} tam giác đều △${newTri.join('')} (3 cạnh bằng ${baseP1}${baseP2}, các góc 60°).`
            : `Trên cạnh ${baseP1}${baseP2}, dựng về phía ${outward ? 'ngoài' : 'trong'} △${refTri.join('')} tam giác vuông cân △${newTri.join('')} vuông tại ${rightAt}.`,
        gtItem:
          kind === 'equilateral'
            ? `△${newTri.join('')} đều (phía ${outward ? 'ngoài' : 'trong'} △${refTri.join('')})`
            : `△${newTri.join('')} vuông cân tại ${rightAt} (phía ${outward ? 'ngoài' : 'trong'} △${refTri.join('')})`,
      });
      continue;
    }

    // 3. TRIANGLES (Equilateral, Right, Isosceles [including AB=AC], SSS sides, Angle-specified, General/Acute)
    const triMatch =
      !/nằm trong|phía\s+(?:ngoài|trong)/i.test(lower)
        ? clause.match(/(?:△|tam giác)\s*([A-Z])([A-Z])([A-Z])/)
        : null;
    if (triMatch) {
      const vertices = [triMatch[1], triMatch[2], triMatch[3]];
      knownTriangle = vertices;
      const triName = vertices.join('');

      const angleMap: Record<string, number> = {};
      angleMeasurements.forEach((m) => {
        if (vertices.includes(m.vertex)) {
          angleMap[m.vertex] = m.degrees;
        }
      });

      // Side inequality hint e.g. "(AB < AC)" or "AB > AC"
      let sideOrder: { shorter: [string, string]; longer: [string, string] } | undefined;
      const ineqMatch = clause.match(/\b([A-Z])([A-Z])\s*([<>])\s*([A-Z])([A-Z])\b/);
      if (ineqMatch) {
        const s1: [string, string] = [ineqMatch[1], ineqMatch[2]];
        const s2: [string, string] = [ineqMatch[4], ineqMatch[5]];
        if (
          vertices.includes(s1[0]) &&
          vertices.includes(s1[1]) &&
          vertices.includes(s2[0]) &&
          vertices.includes(s2[1])
        ) {
          sideOrder = ineqMatch[3] === '<' ? { shorter: s1, longer: s2 } : { shorter: s2, longer: s1 };
        }
      }

      // Side lengths e.g. AB = 3cm, AC = 4cm, BC = 5cm
      const sideLengths: Record<string, number> = {};
      for (const sm of clause.matchAll(/\b([A-Z]{2})\s*=\s*(\d+(?:\.\d+)?)\s*cm\b/gi)) {
        const seg = sm[1].toUpperCase();
        if (vertices.includes(seg[0]) && vertices.includes(seg[1])) {
          sideLengths[seg] = parseFloat(sm[2]);
        }
      }

      // Check implicit equality AB = AC = BC or AB = AC
      const eq3 = clause.match(/\b([A-Z]{2})\s*=\s*([A-Z]{2})\s*=\s*([A-Z]{2})\b/);
      const eq2 = !eq3 ? clause.match(/\b([A-Z]{2})\s*=\s*([A-Z]{2})\b/) : null;
      let implicitApex: string | null = null;
      if (eq2) {
        const s1 = eq2[1];
        const s2 = eq2[2];
        const shared = s1.split('').find((ch) => s2.includes(ch) && vertices.includes(ch));
        if (shared && s1 !== s2 && vertices.includes(s1[0]) && vertices.includes(s1[1]) && vertices.includes(s2[0]) && vertices.includes(s2[1])) {
          implicitApex = shared;
        }
      }

      // Check implicit right angle e.g. "có Â = 90°"
      const rightAngleVertex = Object.entries(angleMap).find(([, deg]) => deg === 90)?.[0];

      if (/đều/i.test(lower) || eq3) {
        addStep({
          originalSentence: clause,
          commandType: 'EQUILATERAL_TRIANGLE',
          geogebraCode: `TamGiacDeu(${vertices.join(', ')})`,
          params: { vertices },
          pedagogicalNote: `Vẽ cạnh đáy ${vertices[1]}${vertices[2]}, dùng compa mở khẩu độ bằng ${vertices[1]}${vertices[2]} quay hai cung tròn tâm ${vertices[1]} và ${vertices[2]} cắt nhau tại ${vertices[0]} để được △${triName} đều.`,
          gtItem: `△${triName} đều (${vertices[0]}${vertices[1]} = ${vertices[1]}${vertices[2]} = ${vertices[2]}${vertices[0]})`,
        });
        continue;
      }

      const rightMatch = clause.match(/vuông(?:\s+cân)?\s+(?:tại|ở)\s+([A-Z])/i);
      if (rightMatch || rightAngleVertex) {
        const rightAt = rightMatch ? rightMatch[1] : rightAngleVertex!;
        const isRightIso = /vuông\s+cân/i.test(lower) || implicitApex === rightAt;
        const [v1, v2] = getOtherVertices(vertices, rightAt);
        const extraDeg = Object.entries(angleMap)
          .filter(([k]) => k !== rightAt)
          .map(([k, v]) => `, ${formatAngleHat(k)} = ${v}°`)
          .join('');
        addStep({
          originalSentence: clause,
          commandType: 'RIGHT_TRIANGLE',
          geogebraCode: `TamGiacVuong(${vertices.join(', ')}, vuongTai=${rightAt}${extraDeg})`,
          params: { vertices, rightAt, isosceles: isRightIso, angles: angleMap, sideLengths, sideOrder },
          pedagogicalNote: `Dùng êke vẽ góc vuông tại đỉnh ${rightAt} (${formatAngleHat(rightAt)} = 90°), xác định hai đỉnh ${v1}, ${v2} trên hai cạnh góc vuông rồi nối cạnh huyền ${v1}${v2}.`,
          gtItem: `△${triName} ${isRightIso ? 'vuông cân' : 'vuông'} tại ${rightAt} (${formatAngleHat(rightAt)} = 90°${extraDeg}${sideOrder ? `, ${sideOrder.shorter.join('')} < ${sideOrder.longer.join('')}` : ''})`,
        });
        continue;
      }

      const isoMatch = clause.match(/cân\s+(?:tại|ở)\s+([A-Z])/i);
      if (isoMatch || implicitApex) {
        const apex = isoMatch ? isoMatch[1] : implicitApex!;
        const [b, c] = getOtherVertices(vertices, apex);
        const extraDeg = Object.entries(angleMap)
          .map(([k, v]) => `, ${formatAngleHat(k)} = ${v}°`)
          .join('');
        addStep({
          originalSentence: clause,
          commandType: 'ISOSCELES_TRIANGLE',
          geogebraCode: `TamGiacCan(${vertices.join(', ')}, canTai=${apex}${extraDeg})`,
          params: { vertices, apex, angles: angleMap },
          pedagogicalNote: `Vẽ cạnh đáy ${b}${c}, lấy đỉnh ${apex} nằm trên đường trung trực của ${b}${c} sao cho ${apex}${b} = ${apex}${c} và ký hiệu hai cạnh bên bằng nhau.`,
          gtItem: `△${triName} cân tại ${apex} (${apex}${b} = ${apex}${c}${extraDeg})`,
        });
        continue;
      }

      if (Object.keys(angleMap).length >= 1) {
        const angleEntries = Object.entries(angleMap)
          .map(([k, v]) => `${formatAngleHat(k)} = ${v}°`)
          .join(', ');
        addStep({
          originalSentence: clause,
          commandType: 'ANGLE_TRIANGLE',
          geogebraCode: `TamGiacGoc(${vertices.join(', ')}, ${angleEntries})`,
          params: { vertices, angles: angleMap },
          pedagogicalNote: `Vẽ cạnh đáy rồi dùng thước đo góc dựng chính xác các góc ${angleEntries} và nối giao điểm tạo thành △${triName}.`,
          gtItem: `△${triName} có ${angleEntries}`,
        });
        continue;
      }

      const isAcute = /nhọn/i.test(lower);
      const sideInfo = Object.entries(sideLengths)
        .map(([k, v]) => `${k} = ${v}cm`)
        .join(', ');
      const orderInfo = sideOrder ? `${sideOrder.shorter.join('')} < ${sideOrder.longer.join('')}` : '';
      addStep({
        originalSentence: clause,
        commandType: 'TRIANGLE',
        geogebraCode: `TamGiac(${vertices.join(', ')}${sideInfo ? `, ${sideInfo}` : ''})`,
        params: { vertices, kind: isAcute ? 'acute' : 'general', sideLengths, sideOrder },
        pedagogicalNote: sideInfo
          ? `Dùng thước và compa dựng △${triName} thỏa mãn độ dài ${sideInfo}.`
          : isAcute
          ? `Vẽ △${triName} nhọn (cả 3 góc đều nhỏ hơn 90°). Bạn có thể kéo các đỉnh màu xanh để kiểm chứng tính tổng quát.`
          : `Vẽ △${triName} thường với 3 đỉnh tự do ${vertices.join(', ')}. Bạn có thể kéo thả trực tiếp các đỉnh để xem hình biến thiên.`,
        gtItem: sideInfo
          ? `△${triName} có ${sideInfo}`
          : isAcute
          ? `△${triName} nhọn${orderInfo ? ` (${orderInfo})` : ''}`
          : `△${triName}${orderInfo ? ` (${orderInfo})` : ''}`,
      });
      continue;
    }

    // 4A. OPPOSITE RAY ("Trên tia đối của tia MA lấy D (sao cho MD = MA)", "Lấy Q thuộc tia đối của tia BC", or "Kéo dài AM một đoạn MD = MA")
    const oppRayPointFirst = clause.match(
      /(?:lấy|cho)\s+(?:điểm\s+)?([A-Z])\s+(?:trên|thuộc|nằm trên|∈)\s+tia đối\s+(?:của\s+)?(?:tia\s+)?([A-Z])([A-Z])(?:.*?sao cho\s+([A-Z]{2})\s*=\s*([A-Z]{2}|\d+(?:\.\d+)?\s*cm))?/i
    );
    const oppRayMatch =
      !oppRayPointFirst
        ? clause.match(
            /tia đối\s+(?:của\s+)?(?:tia\s+)?([A-Z])([A-Z]).*?lấy\s+(?:điểm\s+)?([A-Z])(?:.*?sao cho\s+([A-Z]{2})\s*=\s*([A-Z]{2}|\d+(?:\.\d+)?\s*cm))?/i
          ) ||
          clause.match(
            /kéo dài\s+(?:đoạn\s+|cạnh\s+|trung tuyến\s+)?([A-Z])([A-Z]).*?(?:lấy\s+(?:điểm\s+)?([A-Z])|một đoạn\s+([A-Z])([A-Z])\s*=\s*([A-Z]{2}|\d+(?:\.\d+)?\s*cm))/i
          )
        : null;
    // 4B. SYMMETRIC MIDPOINT REFLECTION ("Lấy điểm D sao cho M là trung điểm của AD")
    const reflMatch = clause.match(
      /lấy\s+(?:điểm\s+)?([A-Z])\s+sao cho\s+([A-Z])\s+là\s+trung điểm\s+(?:của\s+)?(?:đoạn thẳng\s+)?([A-Z])([A-Z])/i
    );

    if (reflMatch) {
      const point = reflMatch[1];
      const origin = reflMatch[2];
      const ref = reflMatch[3] === point ? reflMatch[4] : reflMatch[3];
      addStep({
        originalSentence: partLabel ? `${partLabel}) ${clause}` : clause,
        commandType: 'OPPOSITE_RAY_EQUAL',
        geogebraCode: `TiaDoiBangDoan(${point}, ${origin}, ${ref}, bang=${origin}${ref})`,
        params: { point, origin, ref, equalP1: origin, equalP2: ref, partLabel },
        pedagogicalNote: `Kéo dài ${ref}${origin} qua ${origin} lấy điểm ${point} sao cho ${origin}${point} = ${origin}${ref} để ${origin} là trung điểm của ${ref}${point}.`,
        gtItem: `${origin} là trung điểm của ${ref}${point} (${origin}${point} = ${origin}${ref})`,
      });
      continue;
    }

    if (oppRayPointFirst || oppRayMatch) {
      const isExtend = Boolean(oppRayMatch && (/^kéo dài/i.test(clause) || /kéo dài/i.test(oppRayMatch[0])));
      let origin = oppRayPointFirst ? oppRayPointFirst[2] : oppRayMatch![1];
      let ref = oppRayPointFirst ? oppRayPointFirst[3] : oppRayMatch![2];
      let point = oppRayPointFirst ? oppRayPointFirst[1] : oppRayMatch![3] || 'D';
      let equalP1: string | undefined;
      let equalP2: string | undefined;
      let lengthCm: number | undefined;
      let isFreeOnRay = false;

      if (isExtend && oppRayMatch) {
        // "Kéo dài AM một đoạn MD = MA": ref=A, origin=M
        ref = oppRayMatch[1];
        origin = oppRayMatch[2];
        if (oppRayMatch[4] && oppRayMatch[5]) {
          point = oppRayMatch[4] === origin ? oppRayMatch[5] : oppRayMatch[4];
        }
        const eqRight = oppRayMatch[6];
        if (eqRight) {
          if (/cm/i.test(eqRight)) lengthCm = parseFloat(eqRight);
          else if (eqRight.length === 2) {
            equalP1 = eqRight[0];
            equalP2 = eqRight[1];
          }
        } else {
          isFreeOnRay = true;
        }
      } else {
        const lhs = oppRayPointFirst ? oppRayPointFirst[4] : oppRayMatch![4];
        const rhs = oppRayPointFirst ? oppRayPointFirst[5] : oppRayMatch![5];
        if (lhs && rhs) {
          // Handle both "MD = MA", "MA = MD", and "CR = BQ"
          const otherSide = lhs.includes(point) ? rhs : lhs;
          if (/cm/i.test(otherSide)) lengthCm = parseFloat(otherSide);
          else if (otherSide.length === 2) {
            equalP1 = otherSide[0];
            equalP2 = otherSide[1];
          }
        } else {
          // Arbitrary point on opposite ray (no fixed equality yet — e.g., first half of "BQ = CR")
          isFreeOnRay = true;
        }
      }

      addStep({
        originalSentence: partLabel ? `${partLabel}) ${clause}` : clause,
        commandType: 'OPPOSITE_RAY_EQUAL',
        geogebraCode: isFreeOnRay
          ? `TiaDoi(${point}, ${origin}, ${ref})`
          : `TiaDoiBangDoan(${point}, ${origin}, ${ref}, bang=${lengthCm ? `${lengthCm}cm` : `${equalP1}${equalP2}`})`,
        params: { point, origin, ref, equalP1, equalP2, lengthCm, isFreeOnRay, partLabel },
        pedagogicalNote: isFreeOnRay
          ? `Kéo dài đoạn ${ref}${origin} qua ${origin} để tạo tia đối của tia ${origin}${ref}, lấy điểm ${point} nằm trên tia đối đó (bạn có thể kéo ${point} dọc theo tia).`
          : `Kéo dài đoạn ${ref}${origin} qua ${origin} để tạo tia đối của tia ${origin}${ref}, sau đó dùng compa đo đoạn ${lengthCm ? `${lengthCm}cm` : `${equalP1}${equalP2}`} đặt từ ${origin} lấy điểm ${point}.`,
        gtItem: isFreeOnRay
          ? `${point} ∈ tia đối của tia ${origin}${ref}`
          : `${point} ∈ tia đối của tia ${origin}${ref}; ${origin}${point} = ${lengthCm ? `${lengthCm}cm` : `${equalP1}${equalP2}`}`,
      });
      continue;
    }

    // 5A. POINT ON SEGMENT / RAY EQUAL TO SEGMENT OR LENGTH (optional cạnh/đoạn thẳng, supports ∈)
    const pointOnSegEqual = clause.match(
      /(?:trên\s+(?:(?:cạnh|đoạn thẳng|đoạn|tia|đường thẳng)\s+)?([A-Z])([A-Z]).*?lấy\s+(?:điểm\s+)?([A-Z])|(?:lấy|cho)\s+(?:điểm\s+)?([A-Z])\s+(?:trên|thuộc|nằm trên|∈)\s+(?:(?:cạnh|đoạn thẳng|đoạn|tia|đường thẳng)\s+)?([A-Z])([A-Z])).*?sao cho\s+([A-Z]{2})\s*=\s*([A-Z]{2}|\d+(?:\.\d+)?\s*cm)/i
    );
    if (pointOnSegEqual && !/trung điểm|phân giác/i.test(lower)) {
      const start = pointOnSegEqual[1] || pointOnSegEqual[5];
      const end = pointOnSegEqual[2] || pointOnSegEqual[6];
      const point = pointOnSegEqual[3] || pointOnSegEqual[4];
      const lhs = pointOnSegEqual[7];
      const rhs = pointOnSegEqual[8];

      // Determine which side of "=" contains the new point (handles both BE = BA, AE = AF, and AF = AE!)
      const hasNewOnLeft = lhs.includes(point);
      const newSeg = hasNewOnLeft ? lhs : rhs;
      const refSeg = hasNewOnLeft ? rhs : lhs;

      let actualStart = start;
      let actualEnd = end;
      if (newSeg.includes(end) && !newSeg.includes(start)) {
        actualStart = end;
        actualEnd = start;
      }

      let equalP1: string | undefined;
      let equalP2: string | undefined;
      let lengthCm: number | undefined;
      if (/cm/i.test(refSeg)) {
        lengthCm = parseFloat(refSeg);
      } else if (refSeg.length === 2) {
        equalP1 = refSeg[0];
        equalP2 = refSeg[1];
      }

      addStep({
        originalSentence: partLabel ? `${partLabel}) ${clause}` : clause,
        commandType: 'POINT_ON_SEGMENT_EQUAL',
        geogebraCode: `DiemBangDoan(${point}, ${actualStart}, ${actualEnd}, bang=${lengthCm ? `${lengthCm}cm` : `${equalP1}${equalP2}`})`,
        params: { point, start: actualStart, end: actualEnd, equalP1, equalP2, lengthCm, partLabel },
        pedagogicalNote: `Đặt mũi compa tại ${actualStart}, mở khẩu độ bằng ${lengthCm ? `${lengthCm}cm` : `đoạn ${equalP1}${equalP2}`} rồi đánh dấu điểm ${point} nằm trên ${actualStart}${actualEnd}.`,
        gtItem: `${point} ∈ ${start}${end}; ${actualStart}${point} = ${lengthCm ? `${lengthCm}cm` : `${equalP1}${equalP2}`}`,
      });
      continue;
    }

    // 5B. ARBITRARY POINT ON SEGMENT OR INSIDE TRIANGLE ("Trên cạnh BC lấy điểm M" / "Lấy điểm E thuộc AB")
    const arbPointOnSeg = clause.match(
      /(?:trên\s+(?:(?:cạnh|đoạn thẳng|đoạn|tia|đường thẳng)\s+)?([A-Z])([A-Z]).*?lấy\s+(?:điểm\s+)?([A-Z])|(?:lấy|cho)\s+(?:điểm\s+)?([A-Z])\s+(?:bất kì\s+)?(?:trên|thuộc|nằm trên|∈)\s+(?:(?:cạnh|đoạn thẳng|đoạn|tia|đường thẳng)\s+)?([A-Z])([A-Z]))/i
    );
    if (arbPointOnSeg && !/trung điểm|phân giác/i.test(lower)) {
      const start = arbPointOnSeg[1] || arbPointOnSeg[5];
      const end = arbPointOnSeg[2] || arbPointOnSeg[6];
      const point = arbPointOnSeg[3] || arbPointOnSeg[4];
      addStep({
        originalSentence: partLabel ? `${partLabel}) ${clause}` : clause,
        commandType: 'POINT_ON_SEGMENT',
        geogebraCode: `DiemTrenDoan(${point}, ${start}, ${end})`,
        params: { point, start, end, ratio: 0.3, partLabel },
        pedagogicalNote: `Lấy một điểm ${point} nằm trên cạnh ${start}${end} (không trùng với hai đầu mút). Bạn có thể kéo điểm ${point} dọc theo ${start}${end}.`,
        gtItem: `${point} ∈ ${start}${end}`,
      });
      continue;
    }

    const interiorPtMatch = clause.match(/(?:lấy|cho)\s+(?:điểm\s+)?([A-Z])\s+nằm trong\s+(?:△|tam giác)\s*([A-Z])([A-Z])([A-Z])/i);
    if (interiorPtMatch) {
      const point = interiorPtMatch[1];
      const verts = [interiorPtMatch[2], interiorPtMatch[3], interiorPtMatch[4]];
      addStep({
        originalSentence: clause,
        commandType: 'INTERIOR_POINT',
        geogebraCode: `DiemTrongTamGiac(${point}, ${verts.join(', ')})`,
        params: { point, vertices: verts },
        pedagogicalNote: `Chấm điểm ${point} nằm phía bên trong △${verts.join('')}. Bạn có thể kéo điểm ${point} tự do trong hình.`,
        gtItem: `${point} nằm trong △${verts.join('')}`,
      });
      continue;
    }

    // 6A. MEDIAN ("Vẽ đường trung tuyến AM của △ABC")
    const medMatch = clause.match(/(?:đường\s+)?trung tuyến\s+([A-Z])([A-Z])/i);
    if (medMatch) {
      const vertex = medMatch[1];
      const mid = medMatch[2];
      const [p1, p2] = getOtherVertices(knownTriangle, vertex);
      addStep({
        originalSentence: clause,
        commandType: 'MEDIAN',
        geogebraCode: `TrungTuyen(${vertex}, ${mid}, ${p1}, ${p2})`,
        params: { vertex, point: mid, p1, p2 },
        pedagogicalNote: `Xác định trung điểm ${mid} của cạnh đối diện ${p1}${p2}, sau đó nối đỉnh ${vertex} với ${mid} tạo thành đường trung tuyến ${vertex}${mid}.`,
        gtItem: `${vertex}${mid} là trung tuyến (${mid} là trung điểm ${p1}${p2})`,
      });
      continue;
    }

    // 6B. MIDPOINT (supports "M là trung điểm của cạnh/đoạn thẳng BC" and "M là trung điểm BC")
    const midMatch = clause.match(/([A-Z])\s+là\s+trung điểm\s+(?:của\s+)?(?:cạnh|đoạn thẳng|đoạn)?\s*([A-Z])([A-Z])/i);
    if (midMatch) {
      const point = midMatch[1];
      const p1 = midMatch[2];
      const p2 = midMatch[3];
      addStep({
        originalSentence: clause,
        commandType: 'MIDPOINT',
        geogebraCode: `TrungDiem(${point}, ${p1}, ${p2})`,
        params: { point, p1, p2 },
        pedagogicalNote: `Đo độ dài đoạn ${p1}${p2}, chia đôi để xác định trung điểm ${point} nằm chính giữa và đánh dấu gạch bằng nhau cho ${p1}${point} = ${point}${p2}.`,
        gtItem: `${point} là trung điểm của ${p1}${p2} (${p1}${point} = ${point}${p2})`,
      });
      continue;
    }

    // 6C. ANAPHORIC INTERSECTION OF PREVIOUSLY CONSTRUCTED LINES/RAYS
    // e.g. "Các tia phân giác đó cắt nhau tại I", "Hai đường cao trên cắt nhau tại H", "Chúng cắt nhau tại O", "Gọi I là giao điểm của hai tia phân giác đó"
    const anaphoricInterMatch =
      clause.match(
        /^(?:(?:các|hai|2)\s+(?:tia\s+|đường\s+)?(?:phân giác|đường cao|trung tuyến|đường thẳng|đoạn thẳng|tia)\s*(?:đó|trên|này|ấy|vừa vẽ|vừa kẻ)?|chúng)\s+(?:cắt nhau|giao nhau)\s+tại\s+(?:điểm\s+)?([A-Z])\b/i
      ) ||
      clause.match(
        /(?:gọi\s+)?([A-Z])\s+là\s+giao điểm\s+(?:của\s+)?(?:chúng|(?:các|hai|2)\s+(?:tia\s+|đường\s+)?(?:phân giác|đường cao|trung tuyến|đường thẳng|đoạn thẳng|tia)\s*(?:đó|trên|này|ấy|vừa vẽ|vừa kẻ))/i
      );
    if (anaphoricInterMatch) {
      const point = anaphoricInterMatch[1].toUpperCase();
      let pool: [string, string][] = constructedLines;
      if (/phân giác/i.test(lower) && constructedBisectors.length >= 2) {
        pool = constructedBisectors;
      } else if (/đường cao/i.test(lower) && constructedAltitudes.length >= 2) {
        pool = constructedAltitudes;
      } else if (/trung tuyến/i.test(lower) && constructedMedians.length >= 2) {
        pool = constructedMedians;
      }
      if (pool.length >= 2) {
        const [l1a, l1b] = pool[pool.length - 2];
        const [l2a, l2b] = pool[pool.length - 1];
        addStep({
          originalSentence: partLabel ? `${partLabel}) ${clause}` : clause,
          commandType: 'INTERSECTION',
          geogebraCode: `GiaoDiem(${point}, ${l1a}${l1b}, ${l2a}${l2b})`,
          params: { point, line1P1: l1a, line1P2: l1b, line2P1: l2a, line2P2: l2b, partLabel },
          pedagogicalNote: `Xác định giao điểm ${point} của hai đường ${l1a}${l1b} và ${l2a}${l2b} đã dựng ở các bước trước.`,
          gtItem: `${point} = ${l1a}${l1b} ∩ ${l2a}${l2b}`,
        });
        continue;
      }
    }

    // 7. ANGLE BISECTOR & TWO INTERSECTING BISECTORS
    if (/phân giác/i.test(lower)) {
      const plainClause = stripAngleHats(clause);

      // 7A. TWO INTERSECTING BISECTORS ("Tia phân giác của xÂB và tia phân giác của yB̂A cắt nhau tại I" / "Gọi I là giao điểm hai tia phân giác của góc B và góc C")
      const twoBisMatch = plainClause.match(
        /[Pp]hân giác(?:\s+trong)?(?:\s+của)?(?:\s+hai|\s+2)?(?:\s+góc|\s*∠)?\s+([A-Za-z]{1,3})\b\s*(?:,|và)\s*(?:(?:tia|đường)\s+phân giác(?:\s+trong)?\s+)?(?:của\s+)?(?:góc\s+|∠\s*)?([A-Za-z]{1,3})\b.*?(?:cắt nhau|giao nhau)\s+tại\s+([A-Z])\b/
      );
      const twoBisInterMatch = !twoBisMatch
        ? plainClause.match(
            /([A-Z])\s+là\s+giao điểm\s+(?:của\s+)?(?:hai\s+|2\s+)?(?:tia\s+|đường\s+)?phân giác(?:\s+trong)?(?:\s+của)?(?:\s+hai|\s+2)?(?:\s+góc|\s*∠)?\s+([A-Za-z]{1,3})\b\s*(?:,|và)\s*(?:góc\s+|∠\s*)?([A-Za-z]{1,3})\b/
          )
        : null;
      if (twoBisMatch || twoBisInterMatch) {
        const ang1Raw = twoBisMatch ? twoBisMatch[1] : twoBisInterMatch![2];
        const ang2Raw = twoBisMatch ? twoBisMatch[2] : twoBisInterMatch![3];
        const point = twoBisMatch ? twoBisMatch[3] : twoBisInterMatch![1];

        const resolveAng = (raw: string): { rayA: string; vertex: string; rayB: string } => {
          if (raw.length === 3) {
            return { rayA: raw[0], vertex: raw[1], rayB: raw[2] };
          }
          const v = raw[0].toUpperCase();
          const [r1, r2] = getOtherVertices(knownTriangle, v);
          return { rayA: r1, vertex: v, rayB: r2 };
        };

        const a1 = resolveAng(ang1Raw);
        const a2 = resolveAng(ang2Raw);
        const a1Disp = formatAngleHat(`${a1.rayA}${a1.vertex}${a1.rayB}`);
        const a2Disp = formatAngleHat(`${a2.rayA}${a2.vertex}${a2.rayB}`);

        addStep({
          originalSentence: partLabel ? `${partLabel}) ${clause}` : clause,
          commandType: 'BISECTOR_INTERSECTION',
          geogebraCode: `GiaoPhanGiac(${point}, ${a1.rayA}${a1.vertex}${a1.rayB}, ${a2.rayA}${a2.vertex}${a2.rayB})`,
          params: {
            point,
            ray1a: a1.rayA,
            vertex1: a1.vertex,
            ray1b: a1.rayB,
            ray2a: a2.rayA,
            vertex2: a2.vertex,
            ray2b: a2.rayB,
            partLabel,
          },
          pedagogicalNote: `Dùng thước đo góc vẽ tia phân giác của ${a1Disp} (từ ${a1.vertex}) và tia phân giác của ${a2Disp} (từ ${a2.vertex}), đánh dấu giao điểm của hai tia đó là ${point}.`,
          gtItem: `${a1.vertex}${point} là phân giác ${a1Disp}; ${a2.vertex}${point} là phân giác ${a2Disp}`,
        });
        continue;
      }

      // 7B. POINT ON ANGLE BISECTOR ("N là một điểm thuộc tia phân giác của góc xÔy" / "Trên tia phân giác của góc xÔy lấy điểm N")
      const bisPointFirst = plainClause.match(
        /(?:(?:[Cc]ho|[Ll]ấy|[Gg]ọi)\s+)?(?:một\s+)?(?:điểm\s+)?\b([A-Z])\b\s+(?:là\s+(?:một\s+)?điểm\s+)?(?:nằm\s+)?(?:trên|thuộc|∈)\s+(?:tia\s+|đường\s+)?[Pp]hân giác(?:\s+trong)?(?:\s+của)?(?:\s+(?:góc\s+đó|nó|(?:góc\s+|∠\s*)?([A-Za-z]{1,3})\b))?/
      );
      const bisRayPoint = !bisPointFirst
        ? plainClause.match(
            /[Tt]rên\s+(?:tia\s+|đường\s+)?[Pp]hân giác(?:\s+trong)?(?:\s+của)?(?:\s+(?:góc\s+đó|nó|(?:góc\s+|∠\s*)?([A-Za-z]{1,3})\b))?\s+lấy\s+(?:một\s+)?(?:điểm\s+)?\b([A-Z])\b/
          )
        : null;
      const bisPre = plainClause.match(
        /(?:[Tt]ia|[Đđ]ường thẳng|[Đđ]oạn thẳng)?\s*\b([A-Z])([A-Za-z])\b\s+là\s+(?:tia\s+|đường\s+)?phân giác(?:\s+trong)?(?:\s+của)?(?:\s+góc|\s*∠)?\s+([A-Za-z]{1,3}|đó|nó)\b/
      );
      const bisA = plainClause.match(
        /[Pp]hân giác(?:\s+trong)?\s+\b([A-Z])([A-Za-z])\b(?:\s+của)?(?:\s+góc|\s*∠)?(?:\s+([A-Za-z]{1,3})\b)?/
      );
      const bisB = plainClause.match(
        /[Pp]hân giác(?:\s+trong)?(?:\s+của)?(?:\s+góc|\s*∠)?\s+([A-Za-z]{1,3})\b(?:.*?cắt\s+(?:cạnh\s+(?:đối diện\s+)?|đoạn thẳng\s+|đường thẳng\s+)?([A-Z])([A-Z])\s+tại\s+([A-Z]))?/
      );
      const cutParen = plainClause.match(/\(\s*([A-Z])\s*(?:∈|thuộc)\s*([A-Z])([A-Z])\s*\)/i);

      // Guard: only emit ANGLE_BISECTOR when a genuine bisector pattern matched (never fabricate a default AD on BC!)
      if (bisPointFirst || bisRayPoint || bisPre || bisA || bisB) {
        let vertex = knownAngle?.vertex || knownTriangle[0] || 'A';
        let point = 'D';
        let ray1 = knownAngle?.ray1 || knownTriangle[1] || 'B';
        let ray2 = knownAngle?.ray2 || knownTriangle[2] || 'C';
        let cutP1: string | undefined;
        let cutP2: string | undefined;
        let isPointOnBisector = false;

        if (bisPointFirst || bisRayPoint) {
          isPointOnBisector = true;
          point = bisPointFirst ? bisPointFirst[1] : bisRayPoint![2];
          const ang = (bisPointFirst ? bisPointFirst[2] : bisRayPoint![1]) || '';
          if (ang.length === 3) {
            ray1 = ang[0];
            vertex = ang[1];
            ray2 = ang[2];
          } else if (ang.length === 1 && /^[A-Z]$/.test(ang)) {
            vertex = ang;
            if (knownAngle && knownAngle.vertex === vertex) {
              ray1 = knownAngle.ray1;
              ray2 = knownAngle.ray2;
            } else {
              [ray1, ray2] = getOtherVertices(knownTriangle, vertex);
            }
          } else if (knownAngle) {
            ray1 = knownAngle.ray1;
            vertex = knownAngle.vertex;
            ray2 = knownAngle.ray2;
          }
        } else if (bisPre) {
          vertex = bisPre[1];
          point = bisPre[2];
          const ang = bisPre[3];
          if (ang.length === 3) {
            ray1 = ang[0];
            vertex = ang[1];
            ray2 = ang[2];
          } else if (knownAngle && knownAngle.vertex === vertex) {
            ray1 = knownAngle.ray1;
            ray2 = knownAngle.ray2;
          } else {
            [ray1, ray2] = getOtherVertices(knownTriangle, vertex);
          }
        } else if (bisA) {
          vertex = bisA[1];
          point = bisA[2];
          const ang = bisA[3] || '';
          if (ang.length === 3) {
            ray1 = ang[0];
            vertex = ang[1];
            ray2 = ang[2];
          } else if (knownAngle && knownAngle.vertex === vertex) {
            ray1 = knownAngle.ray1;
            ray2 = knownAngle.ray2;
          } else {
            [ray1, ray2] = getOtherVertices(knownTriangle, vertex);
          }
        } else if (bisB) {
          const ang = bisB[1];
          if (ang.length === 3) {
            ray1 = ang[0];
            vertex = ang[1];
            ray2 = ang[2];
          } else {
            vertex = ang[0];
            [ray1, ray2] = getOtherVertices(knownTriangle, vertex);
          }
          if (bisB[4]) {
            point = bisB[4];
            cutP1 = bisB[2];
            cutP2 = bisB[3];
          }
        }

        if (cutParen) {
          point = cutParen[1];
          cutP1 = cutParen[2];
          cutP2 = cutParen[3];
        } else if (!cutP1 && !isPointOnBisector && knownTriangle.includes(ray1) && knownTriangle.includes(ray2)) {
          cutP1 = ray1;
          cutP2 = ray2;
        }

        const angDisplay = formatAngleHat(`${ray1}${vertex}${ray2}`);
        addStep({
          originalSentence: partLabel ? `${partLabel}) ${clause}` : clause,
          commandType: 'ANGLE_BISECTOR',
          geogebraCode: isPointOnBisector
            ? `DiemTrenPhanGiac(${point}, ${ray1}, ${vertex}, ${ray2})`
            : `TiaPhanGiac(${point}, ${ray1}, ${vertex}, ${ray2})`,
          params: { point, ray1, vertex, ray2, cutP1, cutP2, isPointOnBisector, partLabel },
          pedagogicalNote: isPointOnBisector
            ? `Vẽ tia phân giác của ${angDisplay} (chia đôi góc thành hai góc bằng nhau), rồi lấy điểm ${point} nằm trên tia phân giác đó (bạn có thể kéo ${point} trượt dọc theo tia phân giác).`
            : `Dùng thước đo góc chia đôi ${angDisplay}, vẽ tia phân giác ${vertex}${point}${cutP1 && cutP2 ? ` cắt cạnh ${cutP1}${cutP2} tại ${point}` : ''} và ký hiệu hai cung góc bằng nhau.`,
          gtItem: isPointOnBisector
            ? `${point} ∈ tia phân giác ${angDisplay}`
            : `${vertex}${point} là tia phân giác ${angDisplay}${cutP1 && cutP2 ? ` (${point} ∈ ${cutP1}${cutP2})` : ''}`,
        });
        continue;
      }
    }

    // 8. PERPENDICULAR BISECTOR & TWO INTERSECTING PERPENDICULAR BISECTORS (Circumcenter O)
    if (/trung trực/i.test(lower)) {
      const twoPbMatchA = clause.match(
        /trung trực\s+(?:của\s+)?(?:hai\s+|2\s+)?(?:cạnh|đoạn thẳng|đoạn)?\s*([A-Z])([A-Z])\s*(?:,|và)\s*(?:(?:đường\s+)?trung trực\s+)?(?:của\s+)?(?:cạnh|đoạn thẳng|đoạn)?\s*([A-Z])([A-Z]).*?(?:cắt nhau|giao nhau)\s+tại\s+([A-Z])/i
      );
      const twoPbMatchB = !twoPbMatchA
        ? clause.match(
            /([A-Z])\s+là\s+giao điểm\s+(?:của\s+)?(?:hai\s+|2\s+)?(?:đường\s+)?trung trực\s+(?:của\s+)?(?:hai\s+|2\s+)?(?:cạnh|đoạn thẳng|đoạn)?\s*([A-Z])([A-Z])\s*(?:,|và)\s*(?:(?:đường\s+)?trung trực\s+)?(?:của\s+)?(?:cạnh|đoạn thẳng|đoạn)?\s*([A-Z])([A-Z])/i
          )
        : null;

      if (twoPbMatchA || twoPbMatchB) {
        const point = twoPbMatchA ? twoPbMatchA[5] : twoPbMatchB![1];
        const seg1P1 = twoPbMatchA ? twoPbMatchA[1] : twoPbMatchB![2];
        const seg1P2 = twoPbMatchA ? twoPbMatchA[2] : twoPbMatchB![3];
        const seg2P1 = twoPbMatchA ? twoPbMatchA[3] : twoPbMatchB![4];
        const seg2P2 = twoPbMatchA ? twoPbMatchA[4] : twoPbMatchB![5];

        addStep({
          originalSentence: clause,
          commandType: 'PERP_BISECTOR_INTERSECTION',
          geogebraCode: `GiaoTrungTruc(${point}, ${seg1P1}${seg1P2}, ${seg2P1}${seg2P2})`,
          params: { point, seg1P1, seg1P2, seg2P1, seg2P2 },
          pedagogicalNote: `Dựng đường trung trực của ${seg1P1}${seg1P2} và đường trung trực của ${seg2P1}${seg2P2} (vuông góc tại trung điểm mỗi cạnh), đánh dấu giao điểm ${point} (cách đều các đỉnh).`,
          gtItem: `${point} là giao điểm 2 đường trung trực của ${seg1P1}${seg1P2} và ${seg2P1}${seg2P2}`,
        });
        continue;
      }

      const pbMatch = clause.match(
        /trung trực\s+(?:([a-z])\s+)?(?:của\s+)?(?:đoạn thẳng|cạnh|đoạn)?\s*([A-Z])([A-Z])(?:.*?cắt\s+(?:cạnh|đoạn thẳng|đường thẳng)?\s*([A-Z])([A-Z])\s+tại\s+([A-Z]))?/i
      );
      const lineNameMatch = clause.match(/gọi\s+([a-z])\s+là\s+(?:đường\s+)?trung trực/i);
      const lineName = lineNameMatch?.[1] || pbMatch?.[1] || 'd';
      const p1 = pbMatch?.[2] || knownTriangle[1] || 'B';
      const p2 = pbMatch?.[3] || knownTriangle[2] || 'C';
      const cutP1 = pbMatch?.[4];
      const cutP2 = pbMatch?.[5];
      const intersectPoint = pbMatch?.[6];

      addStep({
        originalSentence: clause,
        commandType: 'PERPENDICULAR_BISECTOR',
        geogebraCode: `TrungTruc(${lineName}, ${p1}, ${p2}${intersectPoint ? `, cat=${intersectPoint}` : ''})`,
        params: { lineName, p1, p2, cutP1, cutP2, intersectPoint },
        pedagogicalNote: `Lấy trung điểm đoạn ${p1}${p2}, sau đó dùng êke kẻ đường thẳng ${lineName} vuông góc với ${p1}${p2} ngay tại trung điểm đó${intersectPoint ? ` cắt ${cutP1}${cutP2} tại ${intersectPoint}` : ''}.`,
        gtItem: `${lineName} là đường trung trực của ${p1}${p2}${intersectPoint ? ` (${intersectPoint} = ${lineName} ∩ ${cutP1}${cutP2})` : ''}`,
      });
      continue;
    }

    // 9. PERPENDICULAR / ORTHOGONAL PROJECTION / ALTITUDE
    const projMatch = clause.match(
      /\b([A-Z])\s+là\s+hình chiếu(?:\s+vuông góc)?\s+của\s+([A-Z])\s+(?:trên|xuống|lên)\s+(?:(?:đường thẳng|cạnh|đoạn thẳng|tia)\s+)?([A-Z])([A-Za-z])\b/
    );
    if (projMatch) {
      const foot = projMatch[1];
      const from = projMatch[2];
      const lineP1 = projMatch[3];
      const lineP2 = projMatch[4];
      addStep({
        originalSentence: partLabel ? `${partLabel}) ${clause}` : clause,
        commandType: 'PERPENDICULAR',
        geogebraCode: `VuongGoc(${foot}, ${from}, ${lineP1}, ${lineP2})`,
        params: { foot, from, lineP1, lineP2, partLabel },
        pedagogicalNote: `Đặt một cạnh góc vuông của êke trùng với ${lineP1}${lineP2}, trượt êke đến điểm ${from} rồi kẻ ${from}${foot} ⊥ ${lineP1}${lineP2} tại ${foot} (đánh dấu ô vuông đỏ).`,
        gtItem: `${from}${foot} ⊥ ${lineP1}${lineP2} tại ${foot}`,
      });
      continue;
    }

    const perpSymMatch = clause.match(
      /\b([A-Z])([A-Z])\s*(?:⊥|[Vv]uông\s+[Gg]óc(?:\s+[Vv]ới)?)\s*(?:(?:cạnh|đoạn thẳng|đường thẳng|tia)\s+)?([A-Z])([A-Za-z])\b(?:\s*(?:tại\s+([A-Z])\b|\(\s*([A-Z])\s*(?:∈|thuộc)\s*(?:tia\s+)?[A-Z][A-Za-z]\s*\)))?/
    );
    const perpAtPointCutMatch = clause.match(
      /[Vv]uông góc\s+(?:với\s+)?(?:(?:cạnh|đoạn thẳng|đường thẳng|tia)\s+)?([A-Z])([A-Za-z])\s+tại\s+([A-Z]).*?cắt\s+(?:(?:tia|cạnh|đoạn thẳng|đường thẳng)\s+)?([A-Z])([A-Za-z])\s+tại\s+([A-Z])/
    );
    const perpWordMatch = clause.match(
      /(?:(?:[Qq]ua|[Tt]ừ)\s+([A-Z])\s+)?(?:[Kk]ẻ|[Vv]ẽ|[Hh]ạ)\s+(?:đường(?:\s+thẳng)?\s+|đoạn(?:\s+thẳng)?\s+)?(?:([A-Z])([A-Z])\s+)?vuông góc\s+(?:với\s+)?(?:(?:cạnh|đoạn thẳng|đường thẳng|tia)\s+)?([A-Z])([A-Za-z])\b(?:\s*(?:tại\s+([A-Z])\b|\(\s*([A-Z])\s*(?:∈|thuộc)\s*(?:tia\s+)?[A-Z][A-Za-z]\s*\)|(?:.*?cắt\s+(?:(?:cạnh|đoạn thẳng|đường thẳng|tia)\s+)?([A-Z])([A-Za-z])\s+tại\s+([A-Z])\b)))?/
    );
    const altMatch = clause.match(/[Đđ]ường cao\s+([A-Z])([A-Z])\b/);

    if (perpAtPointCutMatch) {
      const lineP1 = perpAtPointCutMatch[1];
      const lineP2 = perpAtPointCutMatch[2];
      const from = perpAtPointCutMatch[3];
      const cutP1 = perpAtPointCutMatch[4];
      const cutP2 = perpAtPointCutMatch[5];
      const foot = perpAtPointCutMatch[6];
      addStep({
        originalSentence: clause,
        commandType: 'PERPENDICULAR',
        geogebraCode: `VuongGoc(${foot}, ${from}, ${lineP1}, ${lineP2}, cat=${cutP1}${cutP2})`,
        params: { foot, from, lineP1, lineP2, cutP1, cutP2 },
        pedagogicalNote: `Tại ${from}, đặt êke kẻ đường vuông góc với ${lineP1}${lineP2}, kéo dài cắt ${cutP1}${cutP2} tại ${foot} và đánh dấu góc vuông tại ${from}.`,
        gtItem: `${from}${foot} ⊥ ${lineP1}${lineP2} tại ${from} (${foot} ∈ ${cutP1}${cutP2})`,
      });
      continue;
    }

    if (perpSymMatch) {
      const segA = perpSymMatch[1];
      const segB = perpSymMatch[2];
      const lineP1 = perpSymMatch[3];
      const lineP2 = perpSymMatch[4];
      const explicitFoot = perpSymMatch[5] || perpSymMatch[6];
      const foot = explicitFoot || segB;
      const from = foot === segB ? segA : segB;

      addStep({
        originalSentence: partLabel ? `${partLabel}) ${clause}` : clause,
        commandType: 'PERPENDICULAR',
        geogebraCode: `VuongGoc(${foot}, ${from}, ${lineP1}, ${lineP2})`,
        params: { foot, from, lineP1, lineP2, partLabel },
        pedagogicalNote: `Từ điểm ${from}, đặt êke kẻ đoạn ${from}${foot} vuông góc với cạnh ${lineP1}${lineP2} tại chân đường vuông góc ${foot} và ký hiệu góc vuông 90°.`,
        gtItem: `${from}${foot} ⊥ ${lineP1}${lineP2} tại ${foot}`,
      });
      continue;
    }

    if (perpWordMatch) {
      const from = perpWordMatch[1] || perpWordMatch[2] || 'A';
      const lineP1 = perpWordMatch[4];
      const lineP2 = perpWordMatch[5];
      const cutP1 = perpWordMatch[8];
      const cutP2 = perpWordMatch[9];
      const foot = perpWordMatch[10] || perpWordMatch[6] || perpWordMatch[7] || perpWordMatch[3] || 'H';

      addStep({
        originalSentence: partLabel ? `${partLabel}) ${clause}` : clause,
        commandType: 'PERPENDICULAR',
        geogebraCode: `VuongGoc(${foot}, ${from}, ${lineP1}, ${lineP2}${cutP1 ? `, cat=${cutP1}${cutP2}` : ''})`,
        params: { foot, from, lineP1, lineP2, cutP1, cutP2, partLabel },
        pedagogicalNote: `Qua ${from}, dùng êke kẻ đường vuông góc với ${lineP1}${lineP2}${cutP1 ? ` cắt ${cutP1}${cutP2} tại ${foot}` : ` tại ${foot}`} và đánh dấu ô góc vuông.`,
        gtItem: `${from}${foot} ⊥ ${lineP1}${lineP2}`,
      });
      continue;
    }

    if (altMatch) {
      const from = altMatch[1];
      const foot = altMatch[2];
      const [lineP1, lineP2] = getOtherVertices(knownTriangle, from);
      addStep({
        originalSentence: clause,
        commandType: 'PERPENDICULAR',
        geogebraCode: `VuongGoc(${foot}, ${from}, ${lineP1}, ${lineP2})`,
        params: { foot, from, lineP1, lineP2 },
        pedagogicalNote: `Vẽ đường cao ${from}${foot} xuất phát từ đỉnh ${from} và vuông góc với cạnh đối diện ${lineP1}${lineP2} tại ${foot}.`,
        gtItem: `${from}${foot} ⊥ ${lineP1}${lineP2} (${foot} ∈ ${lineP1}${lineP2})`,
      });
      continue;
    }

    // 10. PARALLEL THROUGH A POINT (supports cutting 1 side or 2 sides "cắt AB, AC lần lượt tại D và E" or "cắt AB tại D và cắt AC tại E")
    const parCutTwoMatch =
      clause.match(
        /(?:(?:đường\s+thẳng\s+)?(?:đi\s+)?(?:qua|từ)\s+([A-Z])\s+(?:(?:kẻ|vẽ)\s+)?(?:đường(?:\s+thẳng)?\s+)?(?:song song\s+(?:với\s+)?|\/\/\s*)(?:(?:cạnh|đoạn thẳng|đường thẳng)\s+)?([A-Z])([A-Z]).*?cắt\s+(?:hai cạnh\s+)?([A-Z])([A-Z])\s*(?:,|và)\s*([A-Z])([A-Z])\s+(?:lần lượt\s+)?tại\s+([A-Z])\s*(?:,|và)\s*([A-Z]))/i
      ) ||
      clause.match(
        /(?:(?:đường\s+thẳng\s+)?(?:đi\s+)?(?:qua|từ)\s+([A-Z])\s+(?:(?:kẻ|vẽ)\s+)?(?:đường(?:\s+thẳng)?\s+)?(?:song song\s+(?:với\s+)?|\/\/\s*)(?:(?:cạnh|đoạn thẳng|đường thẳng)\s+)?([A-Z])([A-Z]).*?cắt\s+(?:(?:cạnh|đoạn thẳng|đường thẳng)\s+)?([A-Z])([A-Z])\s+tại\s+([A-Z])\s*(?:,|và)\s*(?:cắt\s+)?(?:(?:cạnh|đoạn thẳng|đường thẳng)\s+)?([A-Z])([A-Z])\s+tại\s+([A-Z]))/i
      );
    const parThroughMatch = clause.match(
      /(?:(?:đường\s+thẳng\s+)?(?:đi\s+)?(?:qua|từ)\s+([A-Z])\s+(?:(?:kẻ|vẽ)\s+)?(?:đường(?:\s+thẳng)?\s+|tia\s+)?(?:[A-Z][a-z]\s+)?(?:song song\s+(?:với\s+)?|\/\/\s*)(?:(?:cạnh|đoạn thẳng|đường thẳng)\s+)?([A-Z])([A-Z])(?:\s*(?:cắt\s+(?:(?:cạnh|đoạn thẳng|đường thẳng|tia)\s+)?([A-Z])([A-Za-z])\s+tại\s+([A-Z])))?)/i
    );
    const parShortMatch = clause.match(
      /(?:kẻ|vẽ)\s+(?:đoạn(?:\s+thẳng)?\s+|tia\s+)?([A-Z])([A-Za-z])\s*\/\/\s*([A-Z])([A-Z])(?:\s*\(\s*([A-Z])\s*(?:∈|thuộc)\s*([A-Z])([A-Z])\s*\))?/i
    );

    if (parCutTwoMatch) {
      const isSep = /tại\s+[A-Z]\s*(?:,|và)\s*(?:cắt\s+)?/i.test(parCutTwoMatch[0]);
      const through = parCutTwoMatch[1];
      const parallelP1 = parCutTwoMatch[2];
      const parallelP2 = parCutTwoMatch[3];
      const cutP1 = parCutTwoMatch[4];
      const cutP2 = parCutTwoMatch[5];
      const cut2P1 = isSep ? parCutTwoMatch[7] : parCutTwoMatch[6];
      const cut2P2 = isSep ? parCutTwoMatch[8] : parCutTwoMatch[7];
      const point = isSep ? parCutTwoMatch[6] : parCutTwoMatch[8];
      const point2 = parCutTwoMatch[9];

      addStep({
        originalSentence: partLabel ? `${partLabel}) ${clause}` : clause,
        commandType: 'PARALLEL_THROUGH',
        geogebraCode: `SongSongQua(${point}${point2}, ${through}, ${parallelP1}${parallelP2})`,
        params: { point, point2, through, parallelP1, parallelP2, cutP1, cutP2, cut2P1, cut2P2, partLabel },
        pedagogicalNote: `Qua ${through} kẻ đường thẳng song song với ${parallelP1}${parallelP2}, cắt ${cutP1}${cutP2} tại ${point} và cắt ${cut2P1}${cut2P2} tại ${point2}.`,
        gtItem: `${point}${point2} // ${parallelP1}${parallelP2} (${point} ∈ ${cutP1}${cutP2}, ${point2} ∈ ${cut2P1}${cut2P2})`,
      });
      continue;
    }

    if (parThroughMatch) {
      const through = parThroughMatch[1];
      const parallelP1 = parThroughMatch[2];
      const parallelP2 = parThroughMatch[3];
      const cutP1 = parThroughMatch[4];
      const cutP2 = parThroughMatch[5];
      const point = parThroughMatch[6] || 'E';

      addStep({
        originalSentence: partLabel ? `${partLabel}) ${clause}` : clause,
        commandType: 'PARALLEL_THROUGH',
        geogebraCode: `SongSongQua(${point}, ${through}, ${parallelP1}, ${parallelP2}${cutP1 ? `, cat=${cutP1}${cutP2}` : ''})`,
        params: { point, through, parallelP1, parallelP2, cutP1, cutP2, partLabel },
        pedagogicalNote: `Trượt êke dọc theo thước thẳng để qua ${through} kẻ đường song song với ${parallelP1}${parallelP2}${cutP1 ? `, cắt cạnh ${cutP1}${cutP2} tại ${point}` : ''} và ký hiệu mũi tên song song >>.`,
        gtItem: `${through}${point} // ${parallelP1}${parallelP2}${cutP1 ? ` (${point} ∈ ${cutP1}${cutP2})` : ''}`,
      });
      continue;
    }

    if (parShortMatch) {
      const through = parShortMatch[1];
      const point = parShortMatch[5] || parShortMatch[2];
      const parallelP1 = parShortMatch[3];
      const parallelP2 = parShortMatch[4];
      const cutP1 = parShortMatch[6];
      const cutP2 = parShortMatch[7];

      addStep({
        originalSentence: partLabel ? `${partLabel}) ${clause}` : clause,
        commandType: 'PARALLEL_THROUGH',
        geogebraCode: `SongSongQua(${point}, ${through}, ${parallelP1}, ${parallelP2}${cutP1 ? `, cat=${cutP1}${cutP2}` : ''})`,
        params: { point, through, parallelP1, parallelP2, cutP1, cutP2, partLabel },
        pedagogicalNote: `Từ ${through} kẻ đoạn ${through}${point} // ${parallelP1}${parallelP2} và ký hiệu cặp mũi tên song song xanh dương.`,
        gtItem: `${through}${point} // ${parallelP1}${parallelP2}${cutP1 ? ` (${point} ∈ ${cutP1}${cutP2})` : ''}`,
      });
      continue;
    }

    // 11. INTERSECTION OF TWO SEGMENTS / LINES / RAYS (supports rays like Ox, Oy, "Kéo dài BN cắt Ox tại/ở D", and OCR variations)
    const interMatchA = clause.match(
      /\b([A-Z])\s+là\s+giao điểm\s+(?:của\s+)?(?:hai\s+|2\s+)?(?:(?:đường(?:\s+th[ăằắẳẵặaàáảãạ]ng)?|đoạn(?:\s+th[ăằắẳẵặaàáảãạ]ng)?|tia|cạnh|đường cao|trung tuyến|(?:tia\s+|đường\s+)?phân giác)\s+)?([A-Z])([A-Za-z])\s*(?:và|với|∩)\s*(?:(?:đường(?:\s+th[ăằắẳẵặaàáảãạ]ng)?|đoạn(?:\s+th[ăằắẳẵặaàáảãạ]ng)?|tia|cạnh|đường cao|trung tuyến|(?:tia\s+|đường\s+)?phân giác)\s+)?([A-Z])([A-Za-z])\b/
    );
    const interMatchB = clause.match(
      /(?:(?:hai\s+)?(?:đoạn(?:\s+th[ăằắẳẵặaàáảãạ]ng)?|đường(?:\s+th[ăằắẳẵặaàáảãạ]ng)?|dường\s+th[ăằắẳẵặaàáảãạ]ng|tia|cạnh|đường cao|trung tuyến|(?:tia\s+|đường\s+)?phân giác)\s+)?\b([A-Z])([A-Za-z])\b\s*(?:và\s+(?:(?:đoạn(?:\s+th[ăằắẳẵặaàáảãạ]ng)?|đường(?:\s+th[ăằắẳẵặaàáảãạ]ng)?|tia|cạnh|đường cao|trung tuyến|(?:tia\s+|đường\s+)?phân giác)\s+)?\b([A-Z])([A-Za-z])\b\s+(?:cắt nhau|giao nhau)\s+(?:tại|ở)|(?:kéo\s+dài\s+)?(?:cắt|∩)\s*(?:(?:đoạn(?:\s+th[ăằắẳẵặaàáảãạ]ng)?|đường(?:\s+th[ăằắẳẵặaàáảãạ]ng)?|tia|cạnh|đường cao|trung tuyến|(?:tia\s+|đường\s+)?phân giác)\s+)?\b([A-Z])([A-Za-z])\b\s*(?:tại|ở|=))\s*\{?([A-Z])\}?\b/
    );
    if (interMatchA || interMatchB) {
      const point = interMatchA ? interMatchA[1] : interMatchB![7];
      const line1P1 = interMatchA ? interMatchA[2] : interMatchB![1];
      const line1P2 = interMatchA ? interMatchA[3] : interMatchB![2];
      const line2P1 = interMatchA ? interMatchA[4] : interMatchB![3] || interMatchB![5];
      const line2P2 = interMatchA ? interMatchA[5] : interMatchB![4] || interMatchB![6];

      addStep({
        originalSentence: partLabel ? `${partLabel}) ${clause}` : clause,
        commandType: 'INTERSECTION',
        geogebraCode: `GiaoDiem(${point}, ${line1P1}${line1P2}, ${line2P1}${line2P2})`,
        params: { point, line1P1, line1P2, line2P1, line2P2, partLabel },
        pedagogicalNote: `Nối hai đường ${line1P1}${line1P2} và ${line2P1}${line2P2}, đánh dấu điểm cắt nhau của chúng là giao điểm ${point}.`,
        gtItem: `${point} = ${line1P1}${line1P2} ∩ ${line2P1}${line2P2}`,
      });
      continue;
    }

    // 12. CIRCLE
    const circleMatch = clause.match(
      /(?:đường tròn|cung tròn)\s*(?:\(\s*([A-Z])\s*[;,]\s*(\d+(?:\.\d+)?|[A-Z]{2})\s*(?:cm)?\s*\)|tâm\s+([A-Z])\s+bán kính\s+(\d+(?:\.\d+)?|[A-Z]{2})\s*(?:cm)?)/i
    );
    if (circleMatch) {
      const center = circleMatch[1] || circleMatch[3] || 'O';
      const rRaw = circleMatch[2] || circleMatch[4] || '3';
      const isNum = /^\d/.test(rRaw);
      const radiusCm = isNum ? parseFloat(rRaw) : undefined;
      const radiusSeg = !isNum ? rRaw : undefined;

      addStep({
        originalSentence: clause,
        commandType: 'CIRCLE',
        geogebraCode: `DuongTron(${center}, R=${radiusCm ? `${radiusCm}cm` : radiusSeg})`,
        params: { center, radiusCm, radiusSeg },
        pedagogicalNote: `Đặt mũi nhọn compa tại tâm ${center}, mở bán kính ${radiusCm ? `${radiusCm} cm` : radiusSeg} rồi quay một vòng tròn khép kín.`,
        gtItem: `Đường tròn (${center}; ${radiusCm ? `${radiusCm}cm` : radiusSeg})`,
      });
      continue;
    }

    // 13. STANDALONE ANGLE BY DEGREES OR TYPE ("Cho góc xÔy = 60°" / "Cho góc nhọn xÔy" / "Cho góc xÔy nhọn" / "Cho góc xÔy" / "Cho góc xÔy khác góc bẹt")
    const plainAngleClause = stripAngleHats(clause);
    const plainAngleDef = !/(?:△|tam\s+giác)/i.test(plainAngleClause)
      ? plainAngleClause.match(
          /(?:[Gg]óc|∠)?\s*\b([a-zA-Z])([A-Z])([a-zA-Z])\b(?:\s+(?:nhọn|tù|vuông|bẹt))?(?:\s*(?:=|có\s+số\s+đo(?:\s+bằng)?|bằng)\s*)(\d+(?:\.\d+)?)\s*°/
        )
      : null;
    const plainAngleKind =
      !plainAngleDef && !/(?:△|tam\s+giác|phân\s+giác|vuông\s+góc|⊥|\/\/|song\s+song)/i.test(plainAngleClause)
        ? plainAngleClause.match(
            /(?:[Cc]ho|[Vv]ẽ|[Dd]ựng)\s+(?:(?:góc\s+(?:(nhọn|tù|vuông|bẹt)\s+)?)|(?:∠\s*))([a-zA-Z])([A-Z])([a-zA-Z])\b(?:\s+(nhọn|tù|vuông|bẹt|khác\s+góc\s+bẹt))?/
          ) ||
          plainAngleClause.match(
            /(?:[Cc]ho|[Vv]ẽ|[Dd]ựng)\s+([a-zA-Z])([A-Z])([a-zA-Z])\b\s+(nhọn|tù|vuông|bẹt|khác\s+góc\s+bẹt)/
          )
        : null;

    if (plainAngleDef || plainAngleKind) {
      let ray1: string;
      let vertex: string;
      let ray2: string;
      let kind: string | undefined;
      if (plainAngleDef) {
        ray1 = plainAngleDef[1];
        vertex = plainAngleDef[2];
        ray2 = plainAngleDef[3];
      } else if (plainAngleKind!.length >= 6) {
        kind = (plainAngleKind![1] || plainAngleKind![5])?.toLowerCase();
        ray1 = plainAngleKind![2];
        vertex = plainAngleKind![3];
        ray2 = plainAngleKind![4];
      } else {
        ray1 = plainAngleKind![1];
        vertex = plainAngleKind![2];
        ray2 = plainAngleKind![3];
        kind = plainAngleKind![4]?.toLowerCase();
      }

      const isRight = kind === 'vuông' || (Boolean(plainAngleDef) && parseFloat(plainAngleDef![4]) === 90);
      const degrees = plainAngleDef
        ? parseFloat(plainAngleDef[4])
        : kind === 'tù'
        ? 120
        : kind === 'vuông'
        ? 90
        : kind === 'bẹt'
        ? 180
        : kind === 'nhọn'
        ? 58
        : 64;
      knownAngle = { ray1, vertex, ray2 };
      const angLabel = formatAngleHat(`${ray1}${vertex}${ray2}`);
      const kindCode =
        kind === 'nhọn'
          ? ', nhon'
          : kind === 'tù'
          ? ', tu'
          : kind === 'vuông'
          ? ', vuong'
          : kind === 'bẹt'
          ? ', bet'
          : '';

      addStep({
        originalSentence: partLabel ? `${partLabel}) ${clause}` : clause,
        commandType: 'ANGLE_DEF',
        geogebraCode: plainAngleDef
          ? `Goc(${ray1}, ${vertex}, ${ray2}, soDo=${degrees}°)`
          : `Goc(${ray1}, ${vertex}, ${ray2}${kindCode})`,
        params: { ray1, vertex, ray2, degrees, kind, isRight, exactLabel: Boolean(plainAngleDef), partLabel },
        pedagogicalNote: plainAngleDef
          ? `Vẽ tia gốc ${vertex}${ray1}, dùng thước đo góc dựng tia ${vertex}${ray2} tạo thành ${angLabel} = ${degrees}°.`
          : `Vẽ hai tia chung gốc ${vertex} là ${vertex}${ray1} và ${vertex}${ray2} tạo thành ${kind ? `góc ${kind} ` : ''}${angLabel}${!isRight && kind !== 'bẹt' ? ' (bạn có thể kéo đầu tia màu xanh để thay đổi độ mở góc)' : ''}.`,
        gtItem: plainAngleDef ? `${angLabel} = ${degrees}°` : `${angLabel}${kind ? ` (${kind})` : ''}`,
      });
      continue;
    }

    // 14. SEGMENT WITH LENGTH
    const segLenMatch = clause.match(/(?:đoạn thẳng|cạnh)?\s*([A-Z])([A-Z])\s*=\s*(\d+(?:\.\d+)?)\s*cm/i);
    if (segLenMatch) {
      const from = segLenMatch[1];
      const to = segLenMatch[2];
      const lengthCm = parseFloat(segLenMatch[3]);
      addStep({
        originalSentence: clause,
        commandType: 'SEGMENT',
        geogebraCode: `DoanThang(${from}, ${to}, doDai=${lengthCm}cm)`,
        params: { from, to, lengthCm },
        pedagogicalNote: `Dùng thước thẳng có chia vạch xăng-ti-mét vẽ đoạn thẳng ${from}${to} có độ dài đúng ${lengthCm} cm.`,
        gtItem: `${from}${to} = ${lengthCm}cm`,
      });
      continue;
    }

    // 15. CONNECT TWO POINTS
    const connectMatchA = clause.match(/(?:nối|kẻ|vẽ)\s+(?:điểm\s+)?([A-Z])\s*(?:với|và|đến)\s*([A-Z])/i);
    const connectMatchB = clause.match(/(?:nối|kẻ|vẽ)\s+(?:đoạn thẳng|đoạn|cạnh|tia)?\s*([A-Z])([A-Z])\b/i);
    if (connectMatchA || connectMatchB) {
      const from = connectMatchA ? connectMatchA[1] : connectMatchB![1];
      const to = connectMatchA ? connectMatchA[2] : connectMatchB![2];
      addStep({
        originalSentence: clause,
        commandType: 'CONNECT',
        geogebraCode: `Noi(${from}, ${to})`,
        params: { from, to },
        pedagogicalNote: `Đặt thước thẳng đi qua hai điểm ${from} và ${to}, kẻ đoạn thẳng nối ${from}${to}.`,
        gtItem: `Nối đoạn thẳng ${from}${to}`,
      });
      continue;
    }

    // Track any clause that could not be matched by rule-based patterns
    unrecognizedClauses.push(clause);
  }

  if (steps.length === 0 && normalizedText.length > 0) {
    addStep({
      originalSentence: normalizedText,
      commandType: 'TRIANGLE',
      geogebraCode: 'TamGiac(A, B, C)',
      params: { vertices: ['A', 'B', 'C'], kind: 'general' },
      pedagogicalNote:
        'Chưa nhận diện được cấu trúc câu dựng hình chuẩn; hệ thống dựng tạm △ABC mẫu. Bạn có thể chuyển sang Gemini AI hoặc điều chỉnh theo các nút Mẫu câu chuẩn.',
      gtItem: '△ABC (mặc định)',
    });
  }

  const quizzes = buildQuizzesFromSteps(steps);

  return {
    normalizedText,
    steps,
    quizzes,
    source: 'rule-based',
    unrecognizedClauses: unrecognizedClauses.length > 0 ? unrecognizedClauses : undefined,
  };
}
