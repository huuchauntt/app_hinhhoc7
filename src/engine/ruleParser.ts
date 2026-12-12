import { GeometryStep, ParseResult, QuizQuestion } from '../types/geometry';
import { formatAngleHat, normalizeMathText, stripAngleHats, stripHat } from './mathNormalizer';

/**
 * Matches angle measurements written with Vietnamese hat notation
 * (Â = 90°, Â₁ = 65°, B̂ = 55°, AB̂C = 60°, xÔy = 60°), ∠ notation, "góc A = 90°", or "M1 = 110°".
 */
function extractAngleMeasurements(clause: string): { raw: string; vertex: string; label: string; degrees: number }[] {
  const results: { raw: string; vertex: string; label: string; degrees: number }[] = [];
  const nfd = clause.normalize('NFD');
  const conn = '(?:=|' + 'có\\s+số\\s+đo(?:\\s+bằng)?|bằng'.normalize('NFD') + ')';
  const regex = new RegExp(
    `(?:(?<![A-Za-zÀ-ỹ])(?:[Gg]o\\u0301c\\s+|∠\\s*)?([A-Z]\\u0302?(?:[₀₁₂₃₄₅₆₇₈₉0-9]+)?|[A-Za-z][A-Z]\\u0302?[A-Za-z]'?)(?![A-Za-z\\u0300-\\u036f0-9']))\\s*${conn}\\s*(\\d+(?:\\.\\d+)?)\\s*°`,
    'g'
  );

  for (const m of nfd.matchAll(regex)) {
    const token = (m[1] || '').normalize('NFC');
    const deg = parseFloat(m[2]);
    if (!token || Number.isNaN(deg)) continue;
    const stripped = stripHat(token);
    const vertex = stripped.length >= 3 ? stripped[1] : stripped[0];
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
    /(?:(?<![A-Za-z])([A-Z]\u0302(?:[₀₁₂₃₄₅₆₇₈₉0-9]+)?|[A-Za-z][A-Z]\u0302[A-Za-z]'?)(?![A-Za-z\u0300-\u036f0-9'])|(?:∠\s*|[Gg]o\u0301c\s+)([A-Z]\u0302?(?:[₀₁₂₃₄₅₆₇₈₉0-9]+)?|[A-Za-z][A-Z]\u0302?[A-Za-z]'?))/g;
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
    // Half-plane multi-ray construction: "trên cùng một nửa mặt phẳng bờ chứa tia Ox, vẽ hai tia Oy, Oz sao cho xÔy = 40°, xÔz = 110°"
    /(?:trên\s+(?:cùng\s+)?(?:một\s+)?)?nửa\s+mặt\s+phẳng[^.;?!]*?bờ[^.;?!]*?(?:vẽ|kẻ)\s+(?:hai\s+|2\s+)?tia[^.;?!]+/gi,
    // Dual opposite rays: "trên tia đối của tia BC lấy Q và trên tia đối của tia CB lấy R sao cho BQ = CR"
    /trên\s+tia đối\s+(?:của\s+)?(?:tia\s+)?[A-Z][A-Za-z]'?\s+lấy\s+(?:điểm\s+)?[A-Z](?![A-Za-zÀ-ỹ])(?:\s+bất\s+k[ìỳ])?\s*(?:,|và)\s*(?:trên\s+)?tia đối\s+(?:của\s+)?(?:tia\s+)?[A-Z][A-Za-z]'?\s+lấy\s+(?:điểm\s+)?[A-Z](?![A-Za-zÀ-ỹ])(?:\s*,?\s*(?:sao cho|với)\s+[A-Z]{2}\s*=\s*(?:(?:\d+(?:\.\d+)?\s*)?[A-Z]{2}|\d+(?:\.\d+)?\s*cm)(?:\s*=\s*(?:[A-Z]{2}|\d+(?:\.\d+)?\s*cm))?)?/gi,
    // Dual opposite rays condensed: "trên (hai) tia đối của (hai) tia BC và CB lấy theo thứ tự hai điểm Q và R sao cho BQ = CR"
    /trên\s+(?:hai\s+|2\s+)?tia đối\s+(?:của\s+)?(?:hai\s+|2\s+)?(?:tia\s+)?[A-Z][A-Za-z]'?\s*(?:,|và)\s*(?:(?:tia đối\s+(?:của\s+)?)?(?:tia\s+)?)?[A-Z][A-Za-z]'?\s+(?:(?:lần lượt|theo thứ tự)\s+)?lấy\s+(?:(?:lần lượt|theo thứ tự)\s+)?(?:hai\s+|2\s+)?(?:điểm\s+)?[A-Z](?![A-Za-zÀ-ỹ])\s*(?:,|và)\s*(?:điểm\s+)?[A-Z](?![A-Za-zÀ-ỹ])(?:\s*,?\s*(?:sao cho|với)\s+[A-Z]{2}\s*=\s*(?:(?:\d+(?:\.\d+)?\s*)?[A-Z]{2}|\d+(?:\.\d+)?\s*cm)(?:\s*=\s*(?:[A-Z]{2}|\d+(?:\.\d+)?\s*cm))?)?/gi,
    // Point-first dual opposite rays: "lấy Q trên tia đối của tia BC và R trên tia đối của tia CB sao cho BQ = CR"
    /(?:lấy|cho)\s+(?:điểm\s+)?[A-Z](?![A-Za-zÀ-ỹ])\s+(?:trên|thuộc|nằm trên|∈)\s+tia đối\s+(?:của\s+)?(?:tia\s+)?[A-Z][A-Za-z]'?\s*(?:,|và)\s*(?:lấy\s+)?(?:điểm\s+)?[A-Z](?![A-Za-zÀ-ỹ])\s+(?:trên|thuộc|nằm trên|∈)\s+tia đối\s+(?:của\s+)?(?:tia\s+)?[A-Z][A-Za-z]'?(?:\s*,?\s*(?:sao cho|với)\s+[A-Z]{2}\s*=\s*(?:(?:\d+(?:\.\d+)?\s*)?[A-Z]{2}|\d+(?:\.\d+)?\s*cm)(?:\s*=\s*(?:[A-Z]{2}|\d+(?:\.\d+)?\s*cm))?)?/gi,
    // Dual or triple points on sides/segments with "lần lượt": "Trên các cạnh AB, BC, CA lần lượt lấy các điểm D, E, F sao cho AD = BE = CF"
    /trên\s+(?:(?:hai|ba|2|3|các)\s+)?(?:cạnh|đoạn thẳng|đoạn|tia|đường thẳng)\s+[A-Z][A-Za-z]'?(?:\s*,\s*[A-Z][A-Za-z]'?)+(?:\s*(?:,|và)\s*[A-Z][A-Za-z]'?)?\s+(?:(?:lần lượt|theo thứ tự)\s+)?lấy\s+(?:(?:lần lượt|theo thứ tự)\s+)?(?:(?:hai|ba|2|3|các)\s+)?(?:điểm\s+)?[A-Z](?![A-Za-zÀ-ỹ])(?:\s*,\s*[A-Z](?![A-Za-zÀ-ỹ]))+(?:\s*(?:,|và)\s*[A-Z](?![A-Za-zÀ-ỹ]))?(?:\s*,?\s*(?:sao cho|với|biết)\s+[A-Z]{2}(?:\s*=\s*(?:[A-Z]{2}|\d+(?:\.\d+)?\s*cm))+)*/gi,
    // Point-first multi-point "lần lượt": "Lấy các điểm D, E, F lần lượt thuộc các cạnh AB, BC, CA sao cho AD = BE = CF"
    /(?:lấy|cho)\s+(?:(?:hai|ba|2|3|các)\s+)?(?:điểm\s+)?[A-Z](?![A-Za-zÀ-ỹ])(?:\s*,\s*[A-Z](?![A-Za-zÀ-ỹ]))+(?:\s*(?:,|và)\s*[A-Z](?![A-Za-zÀ-ỹ]))?\s+(?:(?:lần lượt|theo thứ tự)\s+)?(?:trên|thuộc|nằm trên|∈)\s+(?:(?:hai|ba|2|3|các)\s+)?(?:cạnh|đoạn thẳng|đoạn|tia|đường thẳng)\s+[A-Z][A-Za-z]'?(?:\s*,\s*[A-Z][A-Za-z]'?)+(?:\s*(?:,|và)\s*[A-Z][A-Za-z]'?)?(?:\s*,?\s*(?:sao cho|với|biết)\s+[A-Z]{2}(?:\s*=\s*(?:[A-Z]{2}|\d+(?:\.\d+)?\s*cm))+)*/gi,
    // Two points on the SAME named line: "Trên đường thẳng d lấy hai điểm B và C sao cho HB < HC" / "Lấy điểm C và điểm D nằm trên đường thẳng d (...)"
    /trên\s+(?:đường(?:\s+thẳng|\s+trung\s+trực)?\s+)(?:\([a-z](?:[0-9₀₁₂₃₄₅₆₇₈₉']|[a-z]')?\)|[a-z](?:[0-9₀₁₂₃₄₅₆₇₈₉']|[a-z]')?)(?![A-Za-zÀ-ỹ0-9'])\s+lấy\s+(?:hai\s+|2\s+)?(?:điểm\s+)?[A-Z](?![A-Za-zÀ-ỹ])\s*(?:,|và)\s*(?:điểm\s+)?[A-Z](?![A-Za-zÀ-ỹ])(?:\s*\([^)]*\))?(?:\s*,?\s*(?:sao cho|với|biết)\s+[A-Z]{2}\s*(?:[<>]|=)\s*(?:[A-Z]{2}|\d+(?:\.\d+)?\s*cm)(?:\s*(?:,|và)\s*[A-Z]{2}\s*(?:[<>]|=)\s*(?:[A-Z]{2}|\d+(?:\.\d+)?\s*cm))?)?/gi,
    /(?:lấy|cho)\s+(?:hai\s+|2\s+)?(?:điểm\s+)?[A-Z](?![A-Za-zÀ-ỹ])\s*(?:,|và)\s*(?:điểm\s+)?[A-Z](?![A-Za-zÀ-ỹ])\s+(?:nằm\s+)?(?:trên|thuộc|∈)\s+(?:đường(?:\s+thẳng|\s+trung\s+trực)?\s+)(?:\([a-z](?:[0-9₀₁₂₃₄₅₆₇₈₉']|[a-z]')?\)|[a-z](?:[0-9₀₁₂₃₄₅₆₇₈₉']|[a-z]')?)(?![A-Za-zÀ-ỹ0-9'])(?:\s*\([^)]*\))?(?:\s*,?\s*(?:sao cho|với|biết)\s+[A-Z]{2}\s*(?:[<>]|=)\s*(?:[A-Z]{2}|\d+(?:\.\d+)?\s*cm))?/gi,
    // Two points on the SAME ray/segment: "trên tia Ox lấy hai điểm A và B sao cho OA = 2cm, OB = 5cm"
    /trên\s+(?:(?:cạnh|đoạn thẳng|đoạn|tia|đường thẳng)\s+)?[A-Z][A-Za-z]'?\s+lấy\s+(?:hai\s+|2\s+)?(?:điểm\s+)?[A-Z](?![A-Za-zÀ-ỹ])\s*(?:,|và)\s*(?:điểm\s+)?[A-Z](?![A-Za-zÀ-ỹ])(?:\s*,?\s*(?:sao cho|với|biết)\s+[A-Z]{2}\s*=\s*(?:(?:\d+(?:\.\d+)?\s*)?[A-Z]{2}|\d+(?:\.\d+)?\s*cm)(?:\s*(?:,|và)\s*[A-Z]{2}\s*=\s*(?:(?:\d+(?:\.\d+)?\s*)?[A-Z]{2}|\d+(?:\.\d+)?\s*cm))?)?/gi,
    // Dual points on segments/rays: "trên cạnh/tia Ox lấy điểm A, trên cạnh/tia Oy lấy điểm B sao cho OA = OB"
    /trên\s+(?:(?:cạnh|đoạn thẳng|đoạn|tia)\s+)?[A-Z][A-Za-z]'?(?:\s*\([^)]*\))?\s+lấy\s+(?:điểm\s+)?[A-Z](?![A-Za-zÀ-ỹ])(?:\s*\([^)]*\))?\s*(?:,|và)\s*trên\s+(?:(?:cạnh|đoạn thẳng|đoạn|tia)\s+)?[A-Z][A-Za-z]'?(?:\s*\([^)]*\))?\s+lấy\s+(?:điểm\s+)?[A-Z](?![A-Za-zÀ-ỹ])(?:\s*\([^)]*\))?(?:\s*,?\s*(?:sao cho|với|biết)\s+[A-Z]{2}\s*=\s*(?:(?:\d+(?:\.\d+)?\s*)?[A-Z]{2}|\d+(?:\.\d+)?\s*cm)(?:\s*=\s*\d+(?:\.\d+)?\s*cm)?)?/gi,
    // Dual points condensed: "trên hai cạnh/tia AB và AC lần lượt lấy hai điểm E và F sao cho AE = AF"
    /trên\s+(?:hai\s+|2\s+)?(?:cạnh|đoạn thẳng|đoạn|tia)\s+[A-Z][A-Za-z]'?\s*(?:,|và)\s*(?:(?:cạnh|đoạn thẳng|đoạn|tia)\s+)?[A-Z][A-Za-z]'?\s+(?:(?:lần lượt|theo thứ tự)\s+)?lấy\s+(?:(?:lần lượt|theo thứ tự)\s+)?(?:hai\s+|2\s+)?(?:điểm\s+)?[A-Z](?![A-Za-zÀ-ỹ])(?:\s*\([^)]*\))?\s*(?:,|và)\s*(?:điểm\s+)?[A-Z](?![A-Za-zÀ-ỹ])(?:\s*\([^)]*\))?(?:\s*,?\s*(?:sao cho|với|biết)\s+[A-Z]{2}\s*=\s*(?:(?:\d+(?:\.\d+)?\s*)?[A-Z]{2}|\d+(?:\.\d+)?\s*cm)(?:\s*=\s*\d+(?:\.\d+)?\s*cm)?)?/gi,
    // Point-first dual points: "lấy điểm E thuộc AB và điểm F thuộc AC sao cho AE = AF"
    /(?:lấy|cho)\s+(?:điểm\s+)?[A-Z](?![A-Za-zÀ-ỹ])(?:\s*\([^)]*\))?\s+(?:trên|thuộc|nằm trên|∈)\s+(?:(?:cạnh|đoạn thẳng|đoạn|tia|đường thẳng)\s+)?[A-Z][A-Za-z]'?(?:\s*\([^)]*\))?\s*(?:,|và)\s*(?:lấy\s+)?(?:điểm\s+)?[A-Z](?![A-Za-zÀ-ỹ])(?:\s*\([^)]*\))?\s+(?:trên|thuộc|nằm trên|∈)\s+(?:(?:cạnh|đoạn thẳng|đoạn|tia|đường thẳng)\s+)?[A-Z][A-Za-z]'?(?:\s*\([^)]*\))?(?:\s*,?\s*(?:sao cho|với|biết)\s+[A-Z]{2}\s*=\s*(?:(?:\d+(?:\.\d+)?\s*)?[A-Z]{2}|\d+(?:\.\d+)?\s*cm)(?:\s*=\s*\d+(?:\.\d+)?\s*cm)?|(?![^.;?!]*?(?:song song|\/\/|vuông góc|⊥)))/gi,
    // Parallel or perpendicular through point cutting two sides/rays
    /(?:(?:kẻ|vẽ|dựng)\s+)?(?:đường(?:\s+thẳng)?\s+)?(?:(?:đi\s+)?(?:qua|từ)\s+[A-Z]\s*(?:và\s+)?)(?:(?:kẻ|vẽ|hạ)\s+)?(?:đường(?:\s+thẳng)?\s+)?(?:song song\s+(?:với\s+)?|\/\/\s*|vuông góc\s+(?:với\s+)?|⊥\s*)(?:(?:cạnh|đoạn thẳng|đường thẳng|tia)\s+)?[A-Z][A-Za-z]'?[^.;?!]*?cắt\s+(?:(?:hai\s+)?(?:cạnh|tia|đường thẳng)\s+)?[A-Z][A-Za-z]'?\s*(?:tại\s+[A-Z]\s*(?:,|và)\s*(?:cắt\s+)?(?:(?:cạnh|tia|đường thẳng)\s+)?[A-Z][A-Za-z]'?\s+tại\s+[A-Z]|(?:,|và)\s*(?:(?:cạnh|tia|đường thẳng)\s+)?[A-Z][A-Za-z]'?\s+(?:lần lượt\s+)?tại\s+[A-Z]\s*(?:,|và)\s*[A-Z])/gi,
    // Two intersecting bisectors in one clause: "tia phân giác của góc B và tia phân giác của góc C cắt nhau tại I"
    /(?:tia\s+|đường\s+)?phân giác(?:\s+trong)?(?:\s+của)?(?:\s+hai|\s+2)?(?:\s+góc|\s*∠)?\s+[A-Za-zÂÊÔÎÛ\u0302']{1,4}\s*(?:,|và)\s*(?:(?:tia|đường)\s+phân giác(?:\s+trong)?\s+)?(?:của\s+)?(?:góc\s+|∠\s*)?[A-Za-zÂÊÔÎÛ\u0302']{1,4}\s+(?:cắt nhau|giao nhau)\s+tại\s+[A-Z]/gi,
    // Two intersecting perpendicular bisectors in one clause: "Đường trung trực của AB và đường trung trực của AC cắt nhau tại O"
    /(?:đường\s+)?trung\s+trực\s+(?:của\s+)?(?:(?:hai|2)\s+)?(?:cạnh|đoạn\s+thẳng|đoạn)?\s*[A-Z]{2}\s*(?:,|và)\s*(?:(?:đường\s+)?trung\s+trực\s+)?(?:của\s+)?(?:cạnh|đoạn\s+thẳng|đoạn)?\s*[A-Z]{2}\s+(?:cắt\s+nhau|giao\s+nhau)\s+(?:tại|ở)\s+[A-Z]\b/gi,
    // Two or three concurrent altitudes / medians / bisectors in one clause (supports "các đường thẳng chứa ba đường cao", "tại trọng tâm G / trực tâm H", and trailing "(M ∈ BC, ...)")
    /(?:(?:kẻ|vẽ|hạ|dựng)\s+)?(?:(?:các\s+)?đường\s+thẳng\s+chứa\s+)?(?:(?:hai|ba|các|2|3)\s+)?(?:đường\s+cao|(?:đường\s+)?trung\s+tuyến|(?:tia|đường)\s+phân\s+giác(?:\s+trong)?)\s+[A-Z]{2}\s*(?:,|và)\s*[A-Z]{2}(?:\s*(?:,|và)\s*[A-Z]{2})?(?:\s+của\s+(?:△|tam\s+giác)\s*[A-Z]{3})?(?:(?:,\s*chúng)?\s+(?:cắt\s+nhau|giao\s+nhau|đồng\s+quy)\s+tại\s+(?:(?:điểm|trọng\s+tâm|trực\s+tâm|tâm(?:\s+đường\s+tròn)?\s+(?:ngoại|nội)\s+tiếp)\s+)?[A-Z])?(?:\s*\([^)]*[∈thuộc][^)]*\))?/gi,
    // Center defined by two or three named concurrent lines: "Gọi G là giao điểm của (ba) đường trung tuyến AM, BN, CP (M ∈ BC, ...)"
    /(?:gọi\s+)?[A-Z]\s+là\s+giao\s+điểm\s+(?:của\s+)?(?:(?:các\s+)?đường\s+thẳng\s+chứa\s+)?(?:(?:hai|ba|các|2|3)\s+)?(?:đường\s+cao|(?:đường\s+)?trung\s+tuyến|(?:tia|đường)\s+phân\s+giác(?:\s+trong)?)\s+[A-Z]{2}\s*(?:,|và)\s*[A-Z]{2}(?:\s*(?:,|và)\s*[A-Z]{2})?(?:\s*\([^)]*[∈thuộc][^)]*\))?/gi,
    // Outward/inward dual triangles built on sides: "dựng ở phía ngoài △ABC hai tam giác vuông cân: △ABE và △ACD"
    /(?:(?:vẽ|dựng|kẻ)\s+)?(?:(?:về|ra|ở)\s+)?(?:phía|bên)\s+(?:ngoài|trong)\s+(?:△|tam\s+giác)\s*[A-Z]{3}[^.;?!]*?(?:△|tam\s+giác)\s+(?:đều|vuông\s+cân)[^.;?!]*?[A-Z]{3}\s*(?:,|và)\s*[^.;?!]*?[A-Z]{3}(?:\s*\([^)]*\)|\s*(?:vuông\s+cân|vuông)?\s*(?:tại|ở|đỉnh)\s+[A-Z])?/gi,
    // Three parallel lines: "ba đường thẳng song song a, b, c"
    /(?:(?:cho|vẽ|kẻ|dựng|biết)\s+)?(?:ba|3)\s+đường\s+thẳng(?:\s+song\s+song)?\s+[a-z](?:[0-9₀₁₂₃₄₅₆₇₈₉']|[a-z]')?\s*,\s*[a-z](?:[0-9₀₁₂₃₄₅₆₇₈₉']|[a-z]')?\s*(?:,|và)\s*[a-z](?:[0-9₀₁₂₃₄₅₆₇₈₉']|[a-z]')?(?:\s+song\s+song(?:\s+với\s+nhau)?)?/gi,
    // Relations between lowercase named lines: "hai đường thẳng phân biệt a, b cùng vuông góc với đường thẳng c" / "a ⊥ c và b ⊥ c" / "a // c và b // c"
    /(?:(?:cho|vẽ|kẻ|biết)\s+)?(?:hai|2)\s+đường\s+thẳng(?:\s+phân\s+biệt)?\s+[a-z](?:[0-9₀₁₂₃₄₅₆₇₈₉']|[a-z]')?\s*(?:,|và)\s*(?:đường\s+thẳng\s+)?[a-z](?:[0-9₀₁₂₃₄₅₆₇₈₉']|[a-z]')?\s+(?:cùng\s+)?(?:vuông\s+góc|⊥|song\s+song|\/\/)\s+(?:với\s+)?(?:đường\s+thẳng\s+)?[a-z](?:[0-9₀₁₂₃₄₅₆₇₈₉']|[a-z]')?(?![A-Za-zÀ-ỹ0-9'])/gi,
    /(?:(?:cho|vẽ|kẻ|biết)\s+)?(?:đường\s+thẳng\s+)?[a-z](?:[0-9₀₁₂₃₄₅₆₇₈₉']|[a-z]')?\s*(?:⊥|vuông\s+góc(?:\s+với)?|\/\/|song\s+song(?:\s+với)?)\s*(?:đường\s+thẳng\s+)?[a-z](?:[0-9₀₁₂₃₄₅₆₇₈₉']|[a-z]')?\s*(?:,|và)\s*(?:đường\s+thẳng\s+)?[a-z](?:[0-9₀₁₂₃₄₅₆₇₈₉']|[a-z]')?\s*(?:⊥|vuông\s+góc(?:\s+với)?|\/\/|song\s+song(?:\s+với)?)\s*(?:đường\s+thẳng\s+)?[a-z](?:[0-9₀₁₂₃₄₅₆₇₈₉']|[a-z]')?(?![A-Za-zÀ-ỹ0-9'])/gi,
    // Independent line and exterior point: "đường thẳng d và điểm M nằm ngoài d"
    /(?:đường\s+thẳng\s+)[a-z](?:[0-9₀₁₂₃₄₅₆₇₈₉']|[a-z]')?\s*(?:,|và)\s*(?:lấy\s+)?(?:điểm\s+)?[A-Z]\s+(?:nằm\s+(?:ở\s+)?ngoài|không\s+(?:thuộc|nằm\s+trên)|∉)\s+(?:đường(?:\s+thẳng)?\s+)?(?:[a-z](?:[0-9₀₁₂₃₄₅₆₇₈₉']|[a-z]')?|đó|này)/gi,
    // Two segments/lines intersecting at a point: "BD và CE cắt nhau tại I", "kẻ BD và CE cắt nhau tại I"
    /(?:(?:(?:kẻ|vẽ|nối|dựng)\s+)?(?:(?:hai|các|2)\s+)?(?:đoạn(?:\s+th[ăằắẳẵặaàáảãạ]ng)?|đường(?:\s+th[ăằắẳẵặaàáảãạ]ng)?|tia|cạnh)\s+)?\b[A-Z][A-Za-z]'?(?![A-Za-zÀ-ỹ0-9'])\s*(?:,|và)\s*(?:(?:đoạn(?:\s+th[ăằắẳẵặaàáảãạ]ng)?|đường(?:\s+th[ăằắẳẵặaàáảãạ]ng)?|tia|cạnh)\s+)?[A-Z][A-Za-z]'?(?![A-Za-zÀ-ỹ0-9'])\s+(?:cắt\s+nhau|giao\s+nhau)\s+(?:tại|ở)(?:\s+giao\s+điểm)?\s+[A-Z](?![A-Za-zÀ-ỹ])/gi,
    // Transversal cutting two or three lines: "cắt a, b, c lần lượt tại A, B, C" / "cắt a tại A và cắt b tại B"
    /cắt\s+(?:(?:ba|hai|2|3|các)\s+đường\s+thẳng\s+)?[a-z](?:'?[a-z]'?|[₀₁₂₃₄₅₆₇₈₉0-9]|')?\s*,\s*[a-z](?:'?[a-z]'?|[₀₁₂₃₄₅₆₇₈₉0-9]|')?\s*(?:,|và)\s*[a-z](?:'?[a-z]'?|[₀₁₂₃₄₅₆₇₈₉0-9]|')?\s+(?:lần\s+lượt\s+)?tại\s+[A-Z]\s*,\s*[A-Z]\s*(?:,|và)\s*[A-Z]\b/gi,
    /cắt\s+[a-z](?:'?[a-z]'?|[₀₁₂₃₄₅₆₇₈₉0-9]|')?\s+tại\s+[A-Z]\s*(?:,|và)\s*(?:cắt\s+)?[a-z](?:'?[a-z]'?|[₀₁₂₃₄₅₆₇₈₉0-9]|')?\s+tại\s+[A-Z]/gi,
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
    /^\s*(?:__PAIRED_\d+__|(?:cho|gọi|kẻ|vẽ|hạ|dựng|lấy|kéo\s+dài|nối|biết|cho\s+biết|chứng\s+minh|chứng\s+tỏ|c\s*\.?\s*m\s*\.?\s*r|c\s*\/?\s*m\s*r|c\s*\.?\s*m|c\s*\/\s*m|cmr|cm|tính|so\s+sánh|tìm|hỏi|xác\s+định|giải\s+thích)(?![A-Za-zÀ-ỹ])|(?:rồi|sau\s+đó|đồng\s+thời|từ\s+đó)\s+|trên\s+(?:cạnh|đoạn|tia|đường|hai|2|cùng|[a-z](?:[0-9₀₁₂₃₄₅₆₇₈₉']|[a-z]')?\s+(?:lấy|vẽ|chấm|có))|(?:qua|từ)\s+(?:điểm\s+)?[A-Z]|tại\s+(?:điểm\s+)?[A-Z]\s+(?:kẻ|vẽ|hạ|dựng)|(?:tia\s+)?[A-Z][a-z]'?\s+là\s+tia\s+đối(?![A-Za-zÀ-ỹ])|tia\s+đối(?:\s+[A-Z][a-z]'?)?(?![A-Za-zÀ-ỹ])|(?:△|tam\s+giác)\s*(?:(?:nhọn|tù|đều|vuông\s+cân|vuông|cân)\s+)?(?:(?:tại|ở)\s+[A-Z]\s+(?:là\s+)?)?[A-Z]{3}(?![A-Za-zÀ-ỹ])|(?:đường(?:\s+th[ăằắẳẵặaàáảãạ]ng)?|dường\s+th[ăằắẳẵặaàáảãạ]ng|đoạn(?:\s+th[ăằắẳẵặaàáảãạ]ng)?|tia|cạnh)\s+(?:(?:đi\s+)?qua\s+(?:điểm\s+)?[A-Z]|(?:vuông\s+góc|song\s+song|⊥|\/\/)|[A-Za-z0-9']+\s*(?:(?:kéo\s+dài\s+)?(?:⊥|\/\/|cắt|∩|vuông\s+góc|song\s+song)|đi\s+qua|qua\s+[A-Z]|là(?![A-Za-zÀ-ỹ])))|đường\s+trung\s+trực|trung\s+trực|(?:tia|đường)\s+phân\s+giác|phân\s+giác|đường\s+cao|(?:đường\s+)?trung\s+tuyến|(?:hai|ba|các|2|3)\s+(?:đường|tia|đoạn)|chúng\s+(?:cắt|giao)|điểm\s+[A-Z]\s+(?:là|thuộc|nằm|∈|đối\s+xứng)|[A-Z][A-Za-z]'?\s+là\s+(?:tia\s+|đường\s+)?phân\s+giác|[A-Z]\s+(?:là\s+(?:trung\s+điểm|giao\s+điểm|hình\s+chiếu|trọng\s+tâm|trực\s+tâm|tâm\s+đường\s+tròn|điểm\s+đối\s+xứng|một\s+điểm|điểm)|thuộc(?![A-Za-zÀ-ỹ])|nằm\s+(?:trên|trong|ngoài|giữa)|không\s+(?:thuộc|nằm)|đối\s+xứng|∈|∉)|[A-Z][A-Za-z]'?\s*(?:kéo\s+dài\s+)?(?:⊥|\/\/|cắt|∩|vuông\s+góc|song\s+song)|[a-z](?:[0-9₀₁₂₃₄₅₆₇₈₉']|[a-z]')?\s*(?:⊥|\/\/|cắt|∩|vuông\s+góc|song\s+song))/i;

  const conjMatchAt = (str: string, pos: number): { len: number; rest: string } | null => {
    const slice = str.slice(pos);
    const m = slice.match(/^\s+(?:và|rồi|sau\s+đó|đồng\s+thời|còn)\s+/i);
    if (!m) return null;
    return { len: m[0].length, rest: slice.slice(m[0].length) };
  };

  // Stricter trigger after conjunctions ("và", "rồi", ...) so noun pairs like "EH và FK" or "BD và CE cắt nhau tại I" are NEVER split
  const triggerAfterConj =
    /^(?:__PAIRED_\d+__|(?:cho|gọi|kẻ|vẽ|hạ|dựng|lấy|kéo\s+dài|nối|biết|cho\s+biết|chứng\s+minh|chứng\s+tỏ|c\s*\.?\s*m\s*\.?\s*r|c\s*\/?\s*m\s*r|c\s*\.?\s*m|c\s*\/\s*m|cmr|cm|tính|so\s+sánh|tìm|xác\s+định)(?![A-Za-zÀ-ỹ])|trên\s+(?:cạnh|đoạn|tia|đường|hai|2|cùng|[a-z](?:[0-9₀₁₂₃₄₅₆₇₈₉']|[a-z]')?\s+(?:lấy|vẽ|chấm|có))|(?:qua|từ)\s+(?:điểm\s+)?[A-Z]|tại\s+(?:điểm\s+)?[A-Z]\s+(?:kẻ|vẽ|hạ|dựng)|(?:tia\s+)?[A-Z][a-z]'?\s+là\s+tia\s+đối(?![A-Za-zÀ-ỹ])|tia\s+đối(?:\s+[A-Z][a-z]'?)?(?![A-Za-zÀ-ỹ])|(?:△|tam\s+giác)\s*(?:(?:nhọn|tù|đều|vuông\s+cân|vuông|cân)\s+)?(?:(?:tại|ở)\s+[A-Z]\s+(?:là\s+)?)?[A-Z]{3}(?![A-Za-zÀ-ỹ])|(?:đường(?:\s+th[ăằắẳẵặaàáảãạ]ng)?|dường\s+th[ăằắẳẵặaàáảãạ]ng|đoạn(?:\s+th[ăằắẳẵặaàáảãạ]ng)?|tia|cạnh)\s+(?:(?:đi\s+)?qua\s+(?:điểm\s+)?[A-Z]|(?:vuông\s+góc|song\s+song|⊥|\/\/)|[A-Za-z0-9']+\s*(?:(?:kéo\s+dài\s+)?(?:⊥|\/\/|cắt|∩|vuông\s+góc|song\s+song)|đi\s+qua|qua\s+[A-Z]))|(?:tia|đường)\s+phân\s+giác(?:\s+trong)?\s+(?:[A-Z][A-Za-z]|của)[^,.;]*?(?:cắt|là|tại)|[A-Z][A-Za-z]'?\s+là\s+(?:tia\s+|đường\s+)?phân\s+giác|đường\s+trung\s+trực[^,.;]*?(?:cắt|tại)|(?:hai|ba|các|2|3)\s+(?:đường|tia|đoạn)[^,.;]*?(?:cắt|giao|đồng\s+quy)|chúng\s+(?:cắt|giao)|điểm\s+[A-Z]\s+(?:là|thuộc|nằm|∈|∉|đối\s+xứng)|[A-Z]\s+(?:là\s+(?:trung\s+điểm|giao\s+điểm|hình\s+chiếu|trọng\s+tâm|trực\s+tâm|tâm\s+đường\s+tròn|điểm\s+đối\s+xứng|một\s+điểm|điểm)|thuộc(?![A-Za-zÀ-ỹ])|nằm\s+(?:trên|trong|ngoài|giữa)|không\s+(?:thuộc|nằm)|đối\s+xứng|∈|∉)|[A-Z][A-Za-z]'?\s*(?:kéo\s+dài\s+)?(?:⊥|\/\/|cắt|∩|vuông\s+góc|song\s+song)|[a-z](?:[0-9₀₁₂₃₄₅₆₇₈₉']|[a-z]')?\s*(?:⊥|\/\/|cắt|∩|vuông\s+góc|song\s+song))/i;

  const isMutualIntersectionTail = (str: string) =>
    /^\s*(?:(?:đoạn(?:\s+th[ăằắẳẵặaàáảãạ]ng)?|đường(?:\s+th[ăằắẳẵặaàáảãạ]ng)?|tia|cạnh)\s+)?[A-Z][A-Za-z]'?(?![A-Za-zÀ-ỹ0-9'])\s+(?:cắt\s+nhau|giao\s+nhau)\s+(?:tại|ở)/i.test(
      str
    );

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
        // Do NOT split "BD, CE cắt nhau tại I"
        if (isMutualIntersectionTail(rest)) continue;
        if (triggerAfterComma.test(rest)) {
          const piece = masked.slice(start, i).trim();
          if (piece) result.push(restorePairedSpans(piece, spans));
          start = i + 1;
        }
      } else if (ch === ' ' && i > start) {
        const conj = conjMatchAt(masked, i);
        if (conj && triggerAfterConj.test(conj.rest)) {
          // Guard: do NOT split "nối A với B và C với D" or "hai đường thẳng a và b" or "đường cao MK và NH" or "BD và CE cắt nhau tại I"
          const left = masked.slice(start, i).trim();
          if (
            left.length > 0 &&
            !isMutualIntersectionTail(conj.rest) &&
            !/\b(?:(?:hai|ba|2|3|các)\s+)?(?:đường thẳng|đoạn thẳng|cạnh|tia|góc|điểm|đường cao|(?:đường\s+)?trung tuyến|(?:tia|đường)\s+phân giác(?:\s+trong)?)\s+\S+$/i.test(left) &&
            !/\b(?:hai|2|các)\s+tam\s+giác\b[^,.;]*$/i.test(left) &&
            !/\b(?:của|là|bằng|giữa)\s*$/i.test(left) &&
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
  /^(?:(?:từ\s+đó\s+)?(?:hãy\s+)?(?:chứng\s+minh|chứng\s+tỏ|c\s*\.?\s*m\s*\.?\s*r\b|c\s*\/?\s*m\s*r\b|c\s*\.?\s*m\b|c\s*\/\s*m\b|cmr\b|cm\b|tính\b|so\s+sánh\b|tìm\b|hỏi\b|xác\s+định\b|chỉ\s+ra\b|giải\s+thích\b|vì\s+sao\b|tại\s+sao\b|suy\s+ra\b))/i;

const CONCLUSION_QUESTION_RE =
  /(?:là\s+(?:tam\s+giác|hình|góc|đường(?:\s+\S+)?)\s+gì(?![A-Za-zÀ-ỹ])|có\s+phải\s+là(?![A-Za-zÀ-ỹ])|có\s+(?:bằng\s+nhau|song\s+song|vuông\s+góc|thẳng\s+hàng|cân|đều|vuông|là)\b[^.!?]*(?:không|hay\s+không)(?![A-Za-zÀ-ỹ])|có\s+(?:song\s+song|vuông\s+góc|bằng\s+nhau|thẳng\s+hàng)(?:\s+với(?:\s+nhau)?)?\s*\??$|bằng\s+bao\s+nhiêu(?![A-Za-zÀ-ỹ])|bao\s+nhiêu\s+độ(?![A-Za-zÀ-ỹ]))/i;

const isConclusionClause = (text: string): boolean =>
  CONCLUSION_START_RE.test(text) || CONCLUSION_QUESTION_RE.test(text);

const PART_MARKER_RE = /^(?:(?:câu|ý)\s+)?(?:([a-e])\s*[).:/]|([1-9]\d?)\s*(?:[).]|:\s))\s*(.+)$/i;

interface ParsedClause {
  text: string;
  partLabel?: string;
  isConclusion?: boolean;
}

/**
 * Splits a Vietnamese geometry problem into atomic construction clauses
 * while preserving decimal numbers (e.g., 2.5cm), parenthetical annotations,
 * soft line breaks inside sentences, and properly separating hypotheses inside multi-part questions a), b), c), d) or 1), 2), 3), 4).
 */
function splitIntoClauses(normalizedText: string): ParsedClause[] {
  // Strip leading exercise numbering ("Bài 1:", "Câu 2.") and harmless worksheet wrapper preambles
  const cleanedTop = normalizedText
    .replace(/^(?:bài|câu)\s*(?:tập\s*)?\d+\s*[:.)/]\s*/i, '')
    .replace(
      /^(?:quan\s+sát\s+hình\s+vẽ(?:\s+(?:bên|sau|dưới\s+đây))?|cho\s+hình\s+vẽ(?:\s+(?:bên|sau|dưới\s+đây))?|vẽ\s+hình\s+(?:và\s+ghi\s+GT\s*,?\s*KL(?:\s+(?:cho|của)\s+bài\s+toán\s+sau)?|theo\s+yêu\s+cầu\s+sau)?)\s*(?:[:,]\s*(?:biết(?:\s+rằng)?|có)?|\s+(?:biết(?:\s+rằng)?|có))\s+/i,
      ''
    );

  // Merge soft line breaks inside a sentence while preserving genuine sentence/sub-question line breaks.
  const rawLines = cleanedTop
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .map((l) => l.replace(/^[-•*+]\s+/, '').trim())
    .filter((l) => l.length > 0 && !/^(?:vẽ\s+hình|hình\s+vẽ)\s*[:.]?$/i.test(l));
  const mergedLines: string[] = [];
  const trailingIncompleteRe =
    /(?:với|của|tại|thuộc|trên|trong|ngoài|là|và|hoặc|từ|qua|kẻ|vẽ|hạ|lấy|nối|cho|gọi|góc|tia|đoạn(?:\s+thẳng)?|cạnh|đường(?:\s+thẳng)?|sao\s+cho|cắt|bằng|song\s+song|vuông\s+góc|phân\s+giác|trung\s+điểm|trung\s+trực|trung\s+tuyến|[,=⊥<>+\-]|\/\/)$/i;
  const subQuestionStartRe = /^(?:(?:câu|ý|bài)\s+[a-e0-9]|[a-e]\s*[).:/]|\d+\s*[).:])\s*/i;
  const newSentenceStartRe =
    /^(?:(?:cho|gọi|kẻ|vẽ|hạ|lấy|trên|qua|từ|nối|biết|chứng\s+minh|chứng\s+tỏ|c\s*\.?\s*m\s*\.?\s*r|c\s*\/?\s*m\s*r|c\s*\.?\s*m|c\s*\/\s*m|cmr|cm|tính|so\s+sánh|tìm|hỏi|vì\s+sao|tại\s+sao|tia\s+phân\s+giác)(?![A-Za-zÀ-ỹ])|đường\s+)/i;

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

  const parenSpans: string[] = [];
  const protectedText = mergedLines
    .join('\n')
    // Protect decimal numbers (2.5cm)
    .replace(/(\d)\.(\d)/g, '$1__DEC__$2')
    // Protect parenthetical annotations like (O; OA) or (E khác A, F khác A) from sub-question / semicolon splitting
    .replace(/\([^()]*\)/g, (m) => {
      const idx = parenSpans.length;
      parenSpans.push(m);
      return `__PAREN_${idx}__`;
    })
    // Preserve question marks before sentence splitting so question clauses like "DE song song với BC?" stay recognizable
    .replace(/\?/g, '__QMARK__\n')
    // Put inline sub-question markers a) b) c) d) or 1) 2) 3) 4) or a/ b/ onto new lines (even right after ":", ",", ";")
    .replace(
      /(^|[\s:,;])((?:(?:câu|ý)\s+)?(?:[a-e]\)|[1-9]\d?\)))\s*(?=[A-ZÀ-Ỹ△∠a-z0-9])/gi,
      (_m, pre: string, mark: string) => `${pre === ':' || pre === ',' || pre === ';' ? pre : ''}\n${mark} `
    )
    .replace(/(^|[\s:,;])((?:(?:câu|ý)\s+)?[a-e]\/)\s+/gi, (_m, pre: string, mark: string) =>
      `${pre === ':' || pre === ',' || pre === ';' ? pre : ''}\n${mark} `
    )
    // Protect sub-question dots like "a. Chứng minh..." or "1. Chứng minh..." (at line start or after punctuation)
    .replace(/(^|\n|[.;!:]\s*)((?:(?:câu|ý)\s+)?(?:[a-e]|[1-9]\d?))\.\s+(?=[A-ZÀ-Ỹ△∠])/gi, (_m, pre: string, mark: string) =>
      `${pre.includes('\n') || pre === '' ? pre : `${pre}\n`}${mark}__PARTDOT__ `
    );

  const rawSentences = protectedText
    .split(/(?:[.!\n;])+/g)
    .map((s) =>
      s
        .replace(/__PAREN_(\d+)__/g, (_m, iStr: string) => parenSpans[Number(iStr)] ?? _m)
        .replace(/__DEC__/g, '.')
        .replace(/__PARTDOT__/g, ')')
        .replace(/__QMARK__/g, '?')
        .trim()
    )
    .filter((s) => s.length > 0);

  const clauses: ParsedClause[] = [];

  const splitDualPointsOnSegments = (text: string): string[] | null => {
    const segTok = "([A-Z])([A-Za-z]'?)";
    const eqVal = "((?:\\d+(?:\\.\\d+)?\\s*)?[A-Z]{2}|\\d+(?:\\.\\d+)?\\s*cm)";
    const optParen = "(?:\\s*\\([^)]*\\))?";
    const kindRe = "(cạnh|đoạn thẳng|đoạn|tia|đường thẳng)";
    // Pattern A: "Lấy điểm E thuộc AB và điểm F thuộc AC sao cho AE = AF"
    const mA = text.match(
      new RegExp(
        `^(?:lấy|cho)\\s+(?:điểm\\s+)?([A-Z])${optParen}\\s+(?:trên|thuộc|nằm trên|∈)\\s+(?:${kindRe}\\s+)?${segTok}${optParen}\\s*(?:,|và)\\s*(?:lấy\\s+)?(?:điểm\\s+)?([A-Z])${optParen}\\s+(?:trên|thuộc|nằm trên|∈)\\s+(?:${kindRe}\\s+)?${segTok}${optParen}(?:\\s*,?\\s*(?:sao cho|với|biết)\\s+([A-Z]{2})\\s*=\\s*${eqVal}(?:\\s*=\\s*(\\d+(?:\\.\\d+)?\\s*cm))?)?$`,
        'i'
      )
    );
    // Pattern B: "Trên hai cạnh AB và AC lần lượt lấy hai điểm E và F sao cho AE = AF"
    const mB = !mA
      ? text.match(
          new RegExp(
            `^trên\\s+(?:hai\\s+|2\\s+)?(?:${kindRe}\\s+)?${segTok}\\s*(?:,|và)\\s*(?:${kindRe}\\s+)?${segTok}\\s+(?:(?:lần lượt|theo thứ tự)\\s+)?lấy\\s+(?:(?:lần lượt|theo thứ tự)\\s+)?(?:hai\\s+|2\\s+)?(?:điểm\\s+)?([A-Z])${optParen}\\s*(?:,|và)\\s*(?:điểm\\s+)?([A-Z])${optParen}(?:\\s*,?\\s*(?:sao cho|với|biết)\\s+([A-Z]{2})\\s*=\\s*${eqVal}(?:\\s*=\\s*(\\d+(?:\\.\\d+)?\\s*cm))?)?$`,
            'i'
          )
        )
      : null;
    // Pattern C: "Trên cạnh AB lấy điểm E, trên cạnh AC lấy điểm F sao cho AE = AF" / "Trên tia MN lấy điểm E, trên tia NM lấy điểm F sao cho ME = NF"
    const mC =
      !mA && !mB
        ? text.match(
            new RegExp(
              `^trên\\s+(?:${kindRe}\\s+)?${segTok}${optParen}\\s+lấy\\s+(?:điểm\\s+)?([A-Z])${optParen}\\s*(?:,|và)\\s*trên\\s+(?:${kindRe}\\s+)?${segTok}${optParen}\\s+lấy\\s+(?:điểm\\s+)?([A-Z])${optParen}(?:\\s*,?\\s*(?:sao cho|với|biết)\\s+([A-Z]{2})\\s*=\\s*${eqVal}(?:\\s*=\\s*(\\d+(?:\\.\\d+)?\\s*cm))?)?$`,
              'i'
            )
          )
        : null;

    if (!mA && !mB && !mC) return null;

    const p1 = mA ? mA[1] : mB ? mB[7] : mC![4];
    const k1Raw = mA ? mA[2] : mB ? mB[1] : mC![1];
    const s1a = mA ? mA[3] : mB ? mB[2] : mC![2];
    const s1b = mA ? mA[4] : mB ? mB[3] : mC![3];
    const p2 = mA ? mA[5] : mB ? mB[8] : mC![8];
    const k2Raw = mA ? mA[6] : mB ? mB[4] : mC![5];
    const s2a = mA ? mA[7] : mB ? mB[5] : mC![6];
    const s2b = mA ? mA[8] : mB ? mB[6] : mC![7];
    const lhs = mA ? mA[9] : mB ? mB[9] : mC![9];
    const rhs = mA ? mA[10] : mB ? mB[10] : mC![10];
    const eqCm = mA ? mA[11] : mB ? mB[11] : mC![11];

    const resolveKind = (k: string | undefined, secondChar: string, fallbackKind?: string) => {
      if (k && /tia/i.test(k)) return 'tia';
      if (k && /đoạn/i.test(k)) return 'đoạn';
      if (k && /đường/i.test(k)) return 'đường thẳng';
      if (k && /cạnh/i.test(k)) return 'cạnh';
      if (fallbackKind) return fallbackKind;
      return /^[a-z]/.test(secondChar) ? 'tia' : 'cạnh';
    };
    const s1Kind = resolveKind(k1Raw, s1b);
    const s2Kind = resolveKind(k2Raw, s2b, mB ? s1Kind : undefined);

    if (lhs && rhs) {
      if (eqCm) {
        return [
          `Lấy điểm ${p1} thuộc ${s1Kind} ${s1a}${s1b} sao cho ${lhs} = ${eqCm}`,
          `Lấy điểm ${p2} thuộc ${s2Kind} ${s2a}${s2b} sao cho ${rhs} = ${lhs}`,
        ];
      }
      if (/cm/i.test(rhs)) {
        if (lhs.includes(p2) && !lhs.includes(p1)) {
          return [
            `Lấy điểm ${p1} thuộc ${s1Kind} ${s1a}${s1b}`,
            `Lấy điểm ${p2} thuộc ${s2Kind} ${s2a}${s2b} sao cho ${lhs} = ${rhs}`,
          ];
        }
        return [
          `Lấy điểm ${p1} thuộc ${s1Kind} ${s1a}${s1b} sao cho ${lhs} = ${rhs}`,
          `Lấy điểm ${p2} thuộc ${s2Kind} ${s2a}${s2b}`,
        ];
      }
      return [
        `Lấy điểm ${p1} thuộc ${s1Kind} ${s1a}${s1b}`,
        `Lấy điểm ${p2} thuộc ${s2Kind} ${s2a}${s2b} sao cho ${lhs} = ${rhs}`,
      ];
    }

    return [
      `Lấy điểm ${p1} thuộc ${s1Kind} ${s1a}${s1b}`,
      `Lấy điểm ${p2} thuộc ${s2Kind} ${s2a}${s2b}`,
    ];
  };

  const splitSameRayTwoPoints = (text: string): string[] | null => {
    const m = text.match(
      /^trên\s+(?:(tia|cạnh|đoạn thẳng|đoạn|đường thẳng)\s+)?([A-Z][A-Za-z]'?)\s+lấy\s+(?:hai\s+|2\s+)?(?:điểm\s+)?([A-Z])\s*(?:,|và)\s*(?:điểm\s+)?([A-Z])(?:\s*,?\s*(?:sao cho|với|biết)\s+(.+))?$/i
    );
    if (!m) return null;
    const kind = m[1] || (/^[A-Z][a-z]/.test(m[2]) ? 'tia' : 'đoạn');
    const target = m[2];
    const p1 = m[3];
    const p2 = m[4];
    if (p1 === p2) return null;
    const condRaw = m[5]?.trim();
    if (!condRaw) {
      return [`Trên ${kind} ${target} lấy điểm ${p1}`, `Trên ${kind} ${target} lấy điểm ${p2}`];
    }
    const conds = condRaw.split(/\s*(?:,|và|;)\s*/i).map((c) => c.trim()).filter(Boolean);
    const c1 = conds.find((c) => new RegExp(p1).test(c) && !new RegExp(p2).test(c));
    const c2 = conds.find((c) => new RegExp(p2).test(c) && !new RegExp(p1).test(c));
    const cBoth = conds.find((c) => new RegExp(p1).test(c) && new RegExp(p2).test(c));
    const out: string[] = [];
    out.push(c1 ? `Trên ${kind} ${target} lấy điểm ${p1} sao cho ${c1}` : `Trên ${kind} ${target} lấy điểm ${p1}`);
    if (c2) {
      out.push(`Trên ${kind} ${target} lấy điểm ${p2} sao cho ${c2}`);
    } else if (cBoth) {
      out.push(`Trên ${kind} ${target} lấy điểm ${p2} sao cho ${cBoth}`);
    } else {
      out.push(`Trên ${kind} ${target} lấy điểm ${p2}`);
    }
    return out;
  };

  const splitMultiPointsOnSegments = (text: string): string[] | null => {
    const segListRe = "([A-Z][A-Za-z]'?(?:\\s*,\\s*[A-Z][A-Za-z]'?)+(?:\\s*(?:,|và)\\s*[A-Z][A-Za-z]'?)?)";
    const ptListRe = '([A-Z](?:\\s*,\\s*[A-Z])+(?:\\s*(?:,|và)\\s*[A-Z])?)';
    const kindRe = '(cạnh|đoạn thẳng|đoạn|tia|đường thẳng)';
    const mSidesFirst = text.match(
      new RegExp(
        `^trên\\s+(?:(?:hai|ba|2|3|các)\\s+)?(?:${kindRe}\\s+)?${segListRe}\\s+(?:(?:lần lượt|theo thứ tự)\\s+)?lấy\\s+(?:(?:lần lượt|theo thứ tự)\\s+)?(?:(?:hai|ba|2|3|các)\\s+)?(?:điểm\\s+)?${ptListRe}(?:\\s*,?\\s*(?:sao cho|với|biết)\\s+(.+))?$`,
        'i'
      )
    );
    const mPtsFirst = !mSidesFirst
      ? text.match(
          new RegExp(
            `^(?:lấy|cho)\\s+(?:(?:hai|ba|2|3|các)\\s+)?(?:điểm\\s+)?${ptListRe}\\s+(?:(?:lần lượt|theo thứ tự)\\s+)?(?:trên|thuộc|nằm trên|∈)\\s+(?:(?:hai|ba|2|3|các)\\s+)?(?:${kindRe}\\s+)?${segListRe}(?:\\s*,?\\s*(?:sao cho|với|biết)\\s+(.+))?$`,
            'i'
          )
        )
      : null;

    if (!mSidesFirst && !mPtsFirst) return null;

    const kindRaw = mSidesFirst ? mSidesFirst[1] : mPtsFirst![2];
    const sidesRaw = mSidesFirst ? mSidesFirst[2] : mPtsFirst![3];
    const ptsRaw = mSidesFirst ? mSidesFirst[3] : mPtsFirst![1];
    const condRaw = (mSidesFirst ? mSidesFirst[4] : mPtsFirst![4])?.trim();

    const sides = sidesRaw
      .split(/\s*(?:,|và)\s*/i)
      .map((s) => s.trim())
      .filter((s) => /^[A-Z][A-Za-z]'?$/.test(s));
    const pts = ptsRaw
      .split(/\s*(?:,|và)\s*/i)
      .map((s) => s.trim())
      .filter((s) => /^[A-Z]$/.test(s));

    if (sides.length < 2 || sides.length !== pts.length) return null;

    const resolveKind = (s: string) => {
      if (kindRaw && /tia/i.test(kindRaw)) return 'tia';
      if (kindRaw && /đoạn/i.test(kindRaw)) return 'đoạn';
      if (kindRaw && /đường/i.test(kindRaw)) return 'đường thẳng';
      if (kindRaw && /cạnh/i.test(kindRaw)) return 'cạnh';
      return /^[A-Z][a-z]/.test(s) ? 'tia' : 'cạnh';
    };

    if (condRaw && /=/.test(condRaw) && !/,/.test(condRaw)) {
      const eqParts = condRaw
        .split(/\s*=\s*/)
        .map((s) => s.trim())
        .filter(Boolean);
      const cmPart = eqParts.find((p) => /^\d+(?:\.\d+)?\s*cm$/i.test(p));
      const segParts = eqParts.filter((p) => /^[A-Z]{2}$/.test(p));
      if (segParts.length === pts.length || (segParts.length >= 2 && eqParts.length >= 2)) {
        const findEqForPt = (pt: string, fallbackIdx: number) =>
          segParts.find((sp) => sp.includes(pt)) || segParts[fallbackIdx] || `${sides[fallbackIdx][0]}${pt}`;
        const eq0 = findEqForPt(pts[0], 0);
        const s0 = sides[0];
        let orientedS0 = s0;
        if (!/^[A-Z][a-z]/.test(s0) && eq0.includes(s0[1]) && !eq0.includes(s0[0])) {
          orientedS0 = `${s0[1]}${s0[0]}`;
        }
        if (cmPart) {
          return pts.map((pt, idx) => {
            const k = resolveKind(sides[idx]);
            const eqI = findEqForPt(pt, idx);
            return `Lấy điểm ${pt} thuộc ${k} ${sides[idx]} sao cho ${eqI} = ${cmPart}`;
          });
        }
        const out: string[] = [];
        out.push(`Lấy điểm ${pts[0]} thuộc ${resolveKind(s0)} ${orientedS0}`);
        for (let idx = 1; idx < pts.length; idx++) {
          const k = resolveKind(sides[idx]);
          const eqI = findEqForPt(pts[idx], idx);
          out.push(`Lấy điểm ${pts[idx]} thuộc ${k} ${sides[idx]} sao cho ${eqI} = ${eq0}`);
        }
        return out;
      }
    }

    return pts.map((pt, idx) => `Lấy điểm ${pt} thuộc ${resolveKind(sides[idx])} ${sides[idx]}`);
  };

  const splitTwoPointsOnNamedLine = (text: string): string[] | null => {
    const lineTok = "([a-z](?:[0-9₀₁₂₃₄₅₆₇₈₉']|[a-z]')?)";
    const m1 = text.match(
      new RegExp(
        `^trên\\s+(?:đường(?:\\s+thẳng|\\s+trung\\s+trực)?\\s+)?(?:\\(${lineTok}\\)|${lineTok})(?![A-Za-zÀ-ỹ0-9'])\\s+lấy\\s+(?:hai\\s+|2\\s+)?(?:điểm\\s+)?([A-Z])\\s*(?:,|và)\\s*(?:điểm\\s+)?([A-Z])(?:\\s*\\(([^)]*)\\))?(?:\\s*,?\\s*(?:sao cho|với|biết)\\s+(.+))?$`,
        'i'
      )
    );
    const m2 = !m1
      ? text.match(
          new RegExp(
            `^(?:lấy|cho)\\s+(?:hai\\s+|2\\s+)?(?:điểm\\s+)?([A-Z])\\s*(?:,|và)\\s*(?:điểm\\s+)?([A-Z])\\s+(?:nằm\\s+)?(?:trên|thuộc|∈)\\s+(?:đường(?:\\s+thẳng|\\s+trung\\s+trực)?\\s+)?(?:\\(${lineTok}\\)|${lineTok})(?![A-Za-zÀ-ỹ0-9'])(?:\\s*\\(([^)]*)\\))?(?:\\s*,?\\s*(?:sao cho|với|biết)\\s+(.+))?$`,
            'i'
          )
        )
      : null;

    if (!m1 && !m2) return null;

    const lineName = m1 ? m1[1] || m1[2] : m2![3] || m2![4];
    const p1 = m1 ? m1[3] : m2![1];
    const p2 = m1 ? m1[4] : m2![2];
    if (!lineName || p1 === p2 || /^(?:cạnh|tia|đoạn|đường|góc|hai|ba|các)$/i.test(lineName)) return null;

    const parenCond = (m1 ? m1[5] : m2![5])?.trim();
    const tailCond = (m1 ? m1[6] : m2![6])?.trim();
    const combinedCond = [parenCond, tailCond].filter(Boolean).join(', ');

    if (combinedCond && /khác\s+phía|hai\s+phía/i.test(combinedCond)) {
      return [
        `Lấy điểm ${p1} thuộc đường thẳng ${lineName} (${combinedCond} [phía_dương])`,
        `Lấy điểm ${p2} thuộc đường thẳng ${lineName} (${combinedCond} [phía_âm])`,
      ];
    }

    if (tailCond) {
      const ineq = tailCond.match(/^([A-Z]{2})\s*([<>])\s*([A-Z]{2})$/);
      if (ineq) {
        return [
          `Trên đường thẳng ${lineName} lấy điểm ${p1} sao cho ${tailCond}`,
          `Trên đường thẳng ${lineName} lấy điểm ${p2} sao cho ${tailCond}`,
        ];
      }
      const conds = tailCond.split(/\s*(?:,|và|;)\s*/i).map((c) => c.trim()).filter(Boolean);
      const c1 = conds.find((c) => new RegExp(p1).test(c) && !new RegExp(p2).test(c));
      const c2 = conds.find((c) => new RegExp(p2).test(c) && !new RegExp(p1).test(c));
      return [
        c1 ? `Trên đường thẳng ${lineName} lấy điểm ${p1} sao cho ${c1}` : `Trên đường thẳng ${lineName} lấy điểm ${p1}`,
        c2 ? `Trên đường thẳng ${lineName} lấy điểm ${p2} sao cho ${c2}` : `Trên đường thẳng ${lineName} lấy điểm ${p2}`,
      ];
    }

    return [
      `Trên đường thẳng ${lineName} lấy điểm ${p1}${parenCond ? ` (${parenCond})` : ''}`,
      `Trên đường thẳng ${lineName} lấy điểm ${p2}${parenCond ? ` (${parenCond})` : ''}`,
    ];
  };

  const splitDualOppositeRays = (text: string): string[] | null => {
    const segTok = "([A-Z])([A-Za-z]'?)";
    const eqVal = "((?:\\d+(?:\\.\\d+)?\\s*)?[A-Z]{2}|\\d+(?:\\.\\d+)?\\s*cm)";
    // Pattern 1: "Trên tia đối của tia BC lấy điểm Q và trên tia đối của tia CB lấy điểm R sao cho BQ = CR"
    const m1 = text.match(
      new RegExp(
        `^trên\\s+tia đối\\s+(?:của\\s+)?(?:tia\\s+)?${segTok}\\s+lấy\\s+(?:điểm\\s+)?([A-Z])(?:\\s+bất\\s+k[ìỳ])?\\s*(?:,|và)\\s*(?:trên\\s+)?tia đối\\s+(?:của\\s+)?(?:tia\\s+)?${segTok}\\s+lấy\\s+(?:điểm\\s+)?([A-Z])(?:\\s*,?\\s*(?:sao cho|với)\\s+([A-Z]{2})\\s*=\\s*${eqVal}(?:\\s*=\\s*${eqVal})?)?$`,
        'i'
      )
    );
    // Pattern 2: "Trên (hai) tia đối của (hai) tia BC và (tia) CB lấy theo thứ tự / lần lượt (hai) điểm Q và R sao cho BQ = CR"
    const m2 = !m1
      ? text.match(
          new RegExp(
            `^trên\\s+(?:hai\\s+|2\\s+)?tia đối\\s+(?:của\\s+)?(?:hai\\s+|2\\s+)?(?:tia\\s+)?${segTok}\\s*(?:,|và)\\s*(?:(?:tia đối\\s+(?:của\\s+)?)?(?:tia\\s+)?)?${segTok}\\s+(?:(?:lần lượt|theo thứ tự)\\s+)?lấy\\s+(?:(?:lần lượt|theo thứ tự)\\s+)?(?:hai\\s+|2\\s+)?(?:điểm\\s+)?([A-Z])\\s*(?:,|và)\\s*(?:điểm\\s+)?([A-Z])(?:\\s*,?\\s*(?:sao cho|với)\\s+([A-Z]{2})\\s*=\\s*${eqVal}(?:\\s*=\\s*${eqVal})?)?$`,
            'i'
          )
        )
      : null;
    // Pattern 3: "Lấy điểm Q trên tia đối của tia BC và điểm R trên tia đối của tia CB sao cho BQ = CR"
    const m3 =
      !m1 && !m2
        ? text.match(
            new RegExp(
              `^(?:lấy|cho)\\s+(?:điểm\\s+)?([A-Z])\\s+(?:trên|thuộc|nằm trên|∈)\\s+tia đối\\s+(?:của\\s+)?(?:tia\\s+)?${segTok}\\s*(?:,|và)\\s*(?:lấy\\s+)?(?:điểm\\s+)?([A-Z])\\s+(?:trên|thuộc|nằm trên|∈)\\s+tia đối\\s+(?:của\\s+)?(?:tia\\s+)?${segTok}(?:\\s*,?\\s*(?:sao cho|với)\\s+([A-Z]{2})\\s*=\\s*${eqVal}(?:\\s*=\\s*${eqVal})?)?$`,
              'i'
            )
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

  const splitHalfPlaneRays = (text: string): string[] | null => {
    const m2 = text.match(
      /^(?:trên\s+(?:cùng\s+)?(?:một\s+)?)?nửa\s+mặt\s+phẳng[^,;]*?bờ[^,;]*?(?:tia\s+)?([A-Z])([a-z]'?)(?:\s*,?\s*(?:ta\s+)?)?(?:vẽ|kẻ|dựng)\s+(?:hai\s+|2\s+)?tia\s+(?:[A-Z])([a-z]'?)\s*(?:,|và)\s*(?:tia\s+)?(?:[A-Z])([a-z]'?)(?:\s*,?\s*(?:sao cho|biết|với)\s+(.+))?$/i
    );
    if (m2) {
      const v = m2[1];
      const baseRay = m2[2];
      const rayA = m2[3];
      const rayB = m2[4];
      const tail = m2[5]?.trim();
      if (!tail) {
        return [`Vẽ góc ${baseRay}${formatAngleHat(v)}${rayA}`, `Vẽ tia ${v}${rayB} cùng phía ${v}${rayA}`];
      }
      const meas = extractAngleMeasurements(tail);
      if (meas.length >= 2) {
        const ang1 = meas[0];
        const ang2 = meas[1];
        const s1 = stripHat(ang1.raw);
        const s2 = stripHat(ang2.raw);
        // Find which angle mentions rayA or rayB so ordering is natural
        const firstUsesBaseAndA =
          s1.length === 3 && ((s1[0] === baseRay && s1[2] === rayA) || (s1[2] === baseRay && s1[0] === rayA));
        const firstUsesBaseAndB =
          s1.length === 3 && ((s1[0] === baseRay && s1[2] === rayB) || (s1[2] === baseRay && s1[0] === rayB));
        if (firstUsesBaseAndA) {
          return [
            `Vẽ góc ${ang1.label} = ${ang1.degrees}°`,
            `Vẽ tia ${v}${rayB} cùng phía ${v}${rayA} sao cho ${ang2.label} = ${ang2.degrees}°`,
          ];
        }
        if (firstUsesBaseAndB) {
          return [
            `Vẽ góc ${ang1.label} = ${ang1.degrees}°`,
            `Vẽ tia ${v}${rayA} cùng phía ${v}${rayB} sao cho ${ang2.label} = ${ang2.degrees}°`,
          ];
        }
        const newR2 = s2.includes(rayB) ? rayB : rayA;
        const prevR = newR2 === rayB ? rayA : rayB;
        return [
          `Vẽ góc ${ang1.label} = ${ang1.degrees}°`,
          `Vẽ tia ${v}${newR2} cùng phía ${v}${prevR} sao cho ${ang2.label} = ${ang2.degrees}°`,
        ];
      }
      if (meas.length === 1) {
        const ang1 = meas[0];
        const s1 = stripHat(ang1.raw);
        const otherRay = s1.includes(rayA) ? rayB : rayA;
        return [
          `Vẽ góc ${ang1.label} = ${ang1.degrees}°`,
          `Vẽ tia ${v}${otherRay} cùng phía ${v}${otherRay === rayB ? rayA : rayB}`,
        ];
      }
    }

    const m1 = text.match(
      /^(?:trên\s+(?:cùng\s+)?(?:một\s+)?)?nửa\s+mặt\s+phẳng[^,;]*?bờ[^,;]*?(?:tia\s+)?([A-Z])([a-z]'?)(?:\s*,?\s*(?:ta\s+)?)?(?:vẽ|kẻ|dựng)\s+tia\s+([A-Z])([a-z]'?)(?:\s*,?\s*(?:sao cho|biết|với)\s+(.+))?$/i
    );
    if (m1) {
      const v = m1[1];
      const baseRay = m1[2];
      const newRay = m1[4];
      const tail = m1[5]?.trim();
      const meas = tail ? extractAngleMeasurements(tail) : [];
      if (meas.length >= 1) {
        return [`Vẽ tia ${v}${newRay} với ${v}${baseRay} sao cho ${meas[0].label} = ${meas[0].degrees}°`];
      }
      return [`Vẽ góc ${baseRay}${formatAngleHat(v)}${newRay}`];
    }

    return null;
  };

  const splitStandaloneAngleCompound = (text: string): string[] | null => {
    const plain = stripAngleHats(text);
    const m = plain.match(
      /^((?:[Cc]ho|[Vv]ẽ|[Dd]ựng)\s+(?:góc\s+(?:(?:nhọn|tù|vuông|bẹt)\s+)?|(?:∠\s*)?)[a-zA-Z][A-Z][a-zA-Z]'?(?:\s+(?:nhọn|tù|vuông|bẹt|khác\s+góc\s+bẹt))?(?:\s*(?:=|có\s+số\s+đo(?:\s+bằng)?|bằng)\s*\d+(?:\.\d+)?\s*°)?)\s*(?:,\s*|\s+và\s+|\s+có\s+)((?:[A-Z][A-Za-z]?'?\s+(?:là|thuộc|nằm|∈)|(?:lấy|gọi|kẻ|vẽ|hạ|trên|điểm\s+[A-Z]|(?:tia|đường)\s+phân\s+giác|phân\s+giác|chứng\s+minh|chứng\s+tỏ|cm\b|tính\b|so\s+sánh|tìm\b)).+)$/
    );
    if (!m) return null;
    if (/tam\s+giác|△/i.test(m[1])) return null;
    const restoreHat = (s: string) =>
      s.replace(/((?:góc|∠)\s+(?:(?:nhọn|tù|vuông|bẹt)\s+)?)([a-zA-Z][A-Z][a-zA-Z])(?![A-Za-zÀ-ỹ'])/gi, (_f, pre: string, ang: string) =>
        `${pre}${formatAngleHat(ang)}`
      );
    return [restoreHat(m[1].trim()), restoreHat(m[2].trim())];
  };

  const splitTriangleWithInlineConstruction = (text: string): string[] | null => {
    const m = text.match(
      /^((?:cho|vẽ|dựng)\s+(?:△|tam\s+giác)[^,.;?!]+?)\s+(?:có|với|biết)\s+((?:[A-Z]\s+là\s+(?:trung\s+điểm|trọng\s+tâm|trực\s+tâm|giao\s+điểm|hình\s+chiếu|tâm)|(?:hai|ba|2|3|các)?\s*(?:đường\s+cao|đường\s+trung\s+tuyến|trung\s+tuyến|đường\s+trung\s+trực|trung\s+trực|(?:tia|đường)\s+phân\s+giác)|[A-Z]{2}\s+là\s+(?:đường\s+cao|trung\s+tuyến|trung\s+trực|(?:tia|đường)\s+phân\s+giác)|(?:điểm\s+)?[A-Z]\s+(?:thuộc|nằm\s+(?:trên|trong)|∈)).+)$/i
    );
    if (!m) return null;
    return [m[1].trim(), m[2].trim()];
  };

  const splitDualTriangles = (text: string): string[] | null => {
    const m1 = text.match(
      /^(?:cho|vẽ|dựng)\s+(?:hai|2)\s+tam\s+giác\s+(?:(vuông\s+cân|vuông|cân|đều)\s+)?([A-Z]{3})\s*(?:,|và)\s*([A-Z]{3})(?:[^.;]*?(?:lần\s+lượt\s+)?(vuông\s+cân|vuông|cân)\s+(?:tại|ở)\s+([A-Z])\s*(?:,|và)\s*([A-Z])(?:\s*\([^)]*\))?)?$/i
    );
    if (m1) {
      const preKind = m1[1]?.toLowerCase() || '';
      const t1 = m1[2].toUpperCase();
      const t2 = m1[3].toUpperCase();
      const kWord = m1[4]?.toLowerCase() || preKind;
      const at1 = m1[5]?.toUpperCase();
      const at2 = m1[6]?.toUpperCase();
      const sameSideHint = /cùng\s+phía/i.test(text) ? ' (cùng phía)' : '';
      if (kWord && at1 && at2) {
        return [`Cho tam giác ${t1} ${kWord} tại ${at1}`, `Cho tam giác ${t2} ${kWord} tại ${at2}${sameSideHint}`];
      }
      if (preKind === 'đều') {
        return [`Cho tam giác ${t1} đều`, `Cho tam giác ${t2} đều${sameSideHint}`];
      }
    }
    const m2 = text.match(
      /^(?:cho|vẽ|dựng)\s+(?:hai|2)\s+tam\s+giác\s+([A-Z]{3}\s+(?:vuông\s+cân|vuông|cân)\s+(?:tại|ở)\s+[A-Z](?:\s*\([^)]*\))?)\s*(?:,|và)\s*([A-Z]{3}\s+(?:vuông\s+cân|vuông|cân)\s+(?:tại|ở)\s+[A-Z](?:\s*\([^)]*\))?)$/i
    );
    if (m2) {
      return [`Cho tam giác ${m2[1].trim()}`, `Cho tam giác ${m2[2].trim()}`];
    }
    return null;
  };

  let activePartLabel: string | undefined;
  let inConclusionSection = false;
  let prevPartWasConclusion = false;

  const isStandaloneProofHeader = (text: string): boolean =>
    /^(?:(?:hãy\s+)?(?:chứng\s+minh(?:\s+rằng)?|chứng\s+tỏ(?:\s+rằng)?|c\s*\.?\s*m\s*\.?\s*r|c\s*\/?\s*m\s*r|c\s*\.?\s*m|c\s*\/\s*m|cmr|cm|kết\s+luận|kl))\s*:?$/i.test(
      text.trim()
    );

  const hasProofHeaderColon = (text: string): boolean =>
    /(?:chứng\s+minh(?:\s+rằng)?|chứng\s+tỏ(?:\s+rằng)?|c\s*\.?\s*m\s*\.?\s*r|c\s*\/?\s*m\s*r|c\s*\.?\s*m|c\s*\/\s*m|cmr|cm|kết\s+luận|kl)\s*:/i.test(
      text
    );

  for (const rawSentence of rawSentences) {
    // Detect sub-question marker a), b), c), d) or 1), 2), 3), 4) WITHOUT assuming it's a conclusion!
    const partMatch = rawSentence.match(PART_MARKER_RE);
    let body = rawSentence;
    if (partMatch) {
      activePartLabel = (partMatch[1] || partMatch[2]).toLowerCase();
      body = partMatch[3].trim();
    }

    // Track standalone proof section header like "Chứng minh:" / "Chứng minh rằng:" / "CMR:" / "C mr:" / "CM:" / "KL:"
    if (isStandaloneProofHeader(body)) {
      inConclusionSection = true;
      prevPartWasConclusion = true;
      continue;
    }

    // Exit proof block if a part explicitly introduces a new geometric construction imperative or action
    // (such as "cắt ... tại", "cắt nhau tại", "kẻ ", "vẽ ", "dựng ", "lấy điểm ", "gọi ... là ", "trên tia ", "qua ... kẻ").
    // Note: "Từ đó..." / "Từ △... suy ra..." is proof reasoning, NOT a "Từ <Điểm> kẻ..." construction.
    const startsWithConstruction =
      /^(?:cho|gọi|kẻ|vẽ|hạ|dựng|lấy|kéo\s+dài|nối|trên|qua|biết|giả\s+sử|từ(?!\s+đó\b)(?=\s+(?:điểm\s+)?[A-Z]\b))(?![A-Za-zÀ-ỹ])/i.test(
        body
      );
    const endedWithQMark = /\?$/.test(body);
    const isExplicitConclusionOrQuestion =
      CONCLUSION_START_RE.test(body) || endedWithQMark || CONCLUSION_QUESTION_RE.test(body);

    const hasConstructionAction =
      startsWithConstruction ||
      (!isExplicitConclusionOrQuestion &&
        /(?:\bcắt(?:\s+nhau)?\b[^.;?!]{0,45}?\b(?:tại|ở)\s+(?:điểm\s+|giao\s+điểm\s+)?[A-Z]\b|\bgiao\s+nhau\s+(?:tại|ở)\s+(?:điểm\s+)?[A-Z]\b|(?<![A-Za-zÀ-ỹ])(?<!hình\s)(?:kẻ|vẽ|hạ|dựng)\s+|(?<![A-Za-zÀ-ỹ])lấy\s+(?:điểm\s+)?[A-Z]\b|(?<![A-Za-zÀ-ỹ])gọi\s+[A-Z][^.;?!]{0,40}?\blà\b|(?<![A-Za-zÀ-ỹ])trên\s+(?:tia|cạnh|đoạn(?:\s+thẳng)?|đường(?:\s+thẳng)?)\b|(?<![A-Za-zÀ-ỹ])(?:qua|từ)\s+(?:điểm\s+)?[A-Z]\b[^.;?!]{0,45}?(?:kẻ|vẽ|hạ|dựng)\b|(?<![A-Za-zÀ-ỹ])nối\s+[A-Z]\b)/i.test(
          body
        ));

    if (inConclusionSection && (startsWithConstruction || (Boolean(partMatch) && hasConstructionAction))) {
      inConclusionSection = false;
      prevPartWasConclusion = false;
    }

    if (hasProofHeaderColon(body) && !startsWithConstruction && !hasConstructionAction) {
      inConclusionSection = true;
    }

    // If inside a standalone proof block, or if a sub-item follows a proof sub-item without construction actions,
    // or if the body itself is a conclusion / question -> emit as CONCLUSION
    const hasLeadingConstructionBeforeComma = startsWithConstruction && /,/.test(body);
    const continuedPartConclusion = Boolean(partMatch && prevPartWasConclusion && !hasConstructionAction);
    if (
      (inConclusionSection && !hasConstructionAction) ||
      continuedPartConclusion ||
      CONCLUSION_START_RE.test(body) ||
      (endedWithQMark && !startsWithConstruction) ||
      (CONCLUSION_QUESTION_RE.test(body) && !hasLeadingConstructionBeforeComma)
    ) {
      const cleanBody = body.replace(/\?+$/, '').trim();
      clauses.push({
        text:
          endedWithQMark && !isConclusionClause(cleanBody)
            ? `Chứng minh ${cleanBody}?`
            : cleanBody,
        partLabel: activePartLabel,
        isConclusion: true,
      });
      prevPartWasConclusion = true;
      continue;
    }

    if (partMatch) {
      prevPartWasConclusion = false;
    }

    // Split off trailing inline conclusion (verb or question-form) if present
    const inlineConclMatch =
      body.match(
        /^(.+?)(?:,\s*|\s+rồi\s+|\s+và\s+|\s+sau\s+đó\s+)((?:hãy\s+)?(?:chứng\s+minh|chứng\s+tỏ|c\s*\.?\s*m\s*\.?\s*r\b|c\s*\/?\s*m\s*r\b|c\s*\.?\s*m\b|c\s*\/\s*m\b|cmr\b|cm\b|tính\b|so\s+sánh\b|tìm\b|xác\s+định\b).+)$/i
      ) ||
      body.match(
        /^(.+?)(?:,\s*|\s+rồi\s+|\s+hỏi\s+)([^,]+?(?:là\s+(?:tam\s+giác|hình|góc|đường(?:\s+\S+)?)\s+gì(?![A-Za-zÀ-ỹ])|có\s+phải\s+là(?![A-Za-zÀ-ỹ])|bằng\s+bao\s+nhiêu(?![A-Za-zÀ-ỹ])|bao\s+nhiêu\s+độ(?![A-Za-zÀ-ỹ]))[^]*)$/i
      );
    const hypPart = inlineConclMatch ? inlineConclMatch[1].trim() : body;
    const trailingConcl = inlineConclMatch ? inlineConclMatch[2].replace(/\?+$/, '').trim() : null;

    // Preserve shared origin for "Từ N kẻ đường thẳng vuông góc với Ox tại A, đường thẳng vuông góc với Oy tại B"
    const sharedOriginPerpWhole = hypPart.match(
      /^((?:qua|từ)\s+(?:điểm\s+)?([A-Z])\s+(?:kẻ|vẽ|hạ)\s+(?:đường(?:\s+thẳng)?\s+)?(?:⊥|vuông\s+góc)\s+(?:với\s+)?(?:(?:cạnh|đoạn thẳng|đường thẳng|tia)\s+)?[A-Z][A-Za-z]'?\s+(?:tại|ở)\s+[A-Z](?:\s*\([^)]*\))?)\s*(?:,|và)\s*((?:đường(?:\s+thẳng)?\s+)?(?:⊥|vuông\s+góc)\s+(?:với\s+)?(?:(?:cạnh|đoạn thẳng|đường thẳng|tia)\s+)?[A-Z][A-Za-z]'?\s+(?:tại|ở)\s+[A-Z](?:\s*\([^)]*\))?)$/i
    );

    const halfPlane = splitHalfPlaneRays(hypPart);
    const dualTriWhole = !halfPlane ? splitDualTriangles(hypPart) : null;
    const triInline = !halfPlane && !dualTriWhole ? splitTriangleWithInlineConstruction(hypPart) : null;
    const angleCompound = !halfPlane && !dualTriWhole && !triInline ? splitStandaloneAngleCompound(hypPart) : null;
    const dualWhole = !halfPlane && !dualTriWhole && !triInline && !angleCompound
      ? splitDualOppositeRays(hypPart) ||
        splitTwoPointsOnNamedLine(hypPart) ||
        splitSameRayTwoPoints(hypPart) ||
        splitMultiPointsOnSegments(hypPart) ||
        splitDualPointsOnSegments(hypPart) ||
        (sharedOriginPerpWhole
          ? [sharedOriginPerpWhole[1].trim(), `Từ ${sharedOriginPerpWhole[2]} kẻ ${sharedOriginPerpWhole[3].trim()}`]
          : null)
      : null;

    const commaParts = halfPlane
      ? halfPlane
      : dualTriWhole
      ? dualTriWhole
      : triInline
      ? [triInline[0], ...splitByConstructionCommas(triInline[1])]
      : angleCompound
      ? [angleCompound[0], ...splitByConstructionCommas(angleCompound[1])]
      : dualWhole
      ? dualWhole
      : splitByConstructionCommas(hypPart);

    for (const sentence of commaParts) {
      if (isConclusionClause(sentence)) {
        clauses.push({ text: sentence, partLabel: activePartLabel });
        continue;
      }

      const hpInner = splitHalfPlaneRays(sentence);
      if (hpInner) {
        hpInner.forEach((p) => clauses.push({ text: p, partLabel: activePartLabel }));
        continue;
      }

      const dualTriInner = splitDualTriangles(sentence);
      if (dualTriInner) {
        dualTriInner.forEach((p) => clauses.push({ text: p, partLabel: activePartLabel }));
        continue;
      }

      const triInner = splitTriangleWithInlineConstruction(sentence);
      if (triInner) {
        clauses.push({ text: triInner[0], partLabel: activePartLabel });
        clauses.push({ text: triInner[1], partLabel: activePartLabel });
        continue;
      }

      const dualInner =
        splitDualOppositeRays(sentence) ||
        splitTwoPointsOnNamedLine(sentence) ||
        splitSameRayTwoPoints(sentence) ||
        splitMultiPointsOnSegments(sentence) ||
        splitDualPointsOnSegments(sentence);
      if (dualInner) {
        dualInner.forEach((p) => clauses.push({ text: p, partLabel: activePartLabel }));
        continue;
      }

      // Split "Từ M thuộc BC kẻ đường thẳng vuông góc..." -> "Lấy M thuộc BC" + "Từ M kẻ đường thẳng vuông góc..."
      const inlinePtOnSeg = sentence.match(
        /^(?:từ|qua)\s+(?:điểm\s+)?([A-Z])\s+(?:thuộc|nằm\s+trên|∈)\s+(?:(?:cạnh|đoạn(?:\s+thẳng)?|tia|đường\s+thẳng)\s+)?([A-Z])([A-Za-z]'?)\s*(?:,\s*)?((?:kẻ|vẽ|dựng|hạ)\s+.+)$/i
      );
      if (inlinePtOnSeg) {
        clauses.push({ text: `Lấy ${inlinePtOnSeg[1]} thuộc ${inlinePtOnSeg[2]}${inlinePtOnSeg[3]}`, partLabel: activePartLabel });
        clauses.push({ text: `Từ ${inlinePtOnSeg[1]} ${inlinePtOnSeg[4]}`, partLabel: activePartLabel });
        continue;
      }

      // Split "Gọi M, N lần lượt là trung điểm của (các cạnh) AB và AC"
      const multiMid = sentence.match(
        /(?:gọi|lấy|xác định)?\s*([A-Z])\s*(?:,|và)\s*([A-Z])\s+(?:lần lượt\s+)?là\s+trung điểm\s+(?:của\s+)?(?:hai\s+|các\s+)?(?:cạnh|đoạn thẳng|đoạn)?\s*([A-Z]{2})\s*(?:,|và)\s*(?:cạnh|đoạn thẳng|đoạn)?\s*([A-Z]{2})/i
      );
      if (multiMid) {
        clauses.push({ text: `Gọi ${multiMid[1]} là trung điểm của ${multiMid[3]}`, partLabel: activePartLabel });
        clauses.push({ text: `Gọi ${multiMid[2]} là trung điểm của ${multiMid[4]}`, partLabel: activePartLabel });
        continue;
      }

      // Split "Kẻ MH ⊥ AB tại H và MK ⊥ AC tại K"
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
      if (
        !/song\s+song|\/\//i.test(sentence) &&
        !/phân\s+giác/i.test(sentence) &&
        !/trung\s+trực/i.test(sentence)
      ) {
        const interHits = Array.from(
          sentence.matchAll(/\b[A-Z][A-Za-z]'?\b\s*(?:kéo\s+dài\s+)?(?:cắt|∩)\s*(?:(?:đoạn(?:\s+th[ăằắẳẵặaàáảãạ]ng)?|đường(?:\s+th[ăằắẳẵặaàáảãạ]ng)?|tia|cạnh)\s+)?\b[A-Z][A-Za-z]'?\b\s*(?:tại|ở|=)\s*\{?[A-Z]\}?\b/gi)
        );
        if (interHits.length >= 2) {
          const splitParts = sentence.split(
            /(?:,|và|rồi|đồng\s+thời)\s*(?=(?:[^\s,;.]+\s+){0,4}[A-Z][A-Za-z]'?\s*(?:kéo\s+dài\s+)?(?:cắt|∩))/i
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

      // Split "đường cao MK và NH cắt nhau tại I" / "các đường thẳng chứa ba đường cao AD, BE, CF cắt nhau tại trực tâm H (D ∈ BC, E ∈ AC, F ∈ AB)"
      const parseFeetConstraints = (parenText: string | undefined): Record<string, string> => {
        const map: Record<string, string> = {};
        if (!parenText) return map;
        for (const fm of parenText.matchAll(/\b([A-Z])\s*(?:∈|thuộc|nằm\s+trên)\s*([A-Z]{2})\b/gi)) {
          map[fm[1].toUpperCase()] = fm[2].toUpperCase();
        }
        return map;
      };
      const centerTitleRe =
        '(?:điểm|trọng\\s+tâm|trực\\s+tâm|tâm(?:\\s+đường\\s+tròn)?\\s+(?:ngoại|nội)\\s+tiếp)';

      const multiAlt =
        sentence.match(
          new RegExp(
            `(?:(?:kẻ|vẽ|hạ|dựng)\\s+)?(?:(?:các\\s+)?đường\\s+thẳng\\s+chứa\\s+)?(?:(?:hai|ba|các|2|3)\\s+)?đường cao\\s+([A-Z]{2})\\s*(?:,|và)\\s*([A-Z]{2})(?:\\s*(?:,|và)\\s*([A-Z]{2}))?(?:.*?(?:cắt nhau|giao nhau|đồng quy)\\s+tại\\s+(?:${centerTitleRe}\\s+)?([A-Z])\\b)?(?:\\s*\\(([^)]*)\\))?`,
            'i'
          )
        ) ||
        sentence.match(
          new RegExp(
            `(?:gọi\\s+)?([A-Z])\\s+là\\s+giao điểm\\s+(?:của\\s+)?(?:(?:các\\s+)?đường\\s+thẳng\\s+chứa\\s+)?(?:(?:hai|ba|các|2|3)\\s+)?đường cao\\s+([A-Z]{2})\\s*(?:,|và)\\s*([A-Z]{2})(?:\\s*(?:,|và)\\s*([A-Z]{2}))?(?:\\s*\\(([^)]*)\\))?`,
            'i'
          )
        );
      if (multiAlt) {
        const isInterFirst = multiAlt[1].length === 1;
        const s1 = isInterFirst ? multiAlt[2] : multiAlt[1];
        const s2 = isInterFirst ? multiAlt[3] : multiAlt[2];
        const s3 = isInterFirst ? multiAlt[4] : multiAlt[3];
        const interPt = isInterFirst ? multiAlt[1] : multiAlt[4];
        const footMap = parseFeetConstraints(multiAlt[5]);
        if (/^[A-Z]{2}$/.test(s1) && /^[A-Z]{2}$/.test(s2)) {
          clauses.push({
            text: `Kẻ đường cao ${s1}${footMap[s1[1]] ? ` (${s1[1]} ∈ ${footMap[s1[1]]})` : ''}`,
            partLabel: activePartLabel,
          });
          clauses.push({
            text: `Kẻ đường cao ${s2}${footMap[s2[1]] ? ` (${s2[1]} ∈ ${footMap[s2[1]]})` : ''}`,
            partLabel: activePartLabel,
          });
          if (s3 && /^[A-Z]{2}$/.test(s3)) {
            clauses.push({
              text: `Kẻ đường cao ${s3}${footMap[s3[1]] ? ` (${s3[1]} ∈ ${footMap[s3[1]]})` : ''}`,
              partLabel: activePartLabel,
            });
          }
          if (interPt && /^[A-Z]$/.test(interPt)) {
            clauses.push({
              text: `${s1} cắt ${s2} tại ${interPt}${s3 && /^[A-Z]{2}$/.test(s3) ? ` (và ${s3})` : ''}`,
              partLabel: activePartLabel,
            });
          }
          continue;
        }
      }

      // Split "các đường trung tuyến BM và CN cắt nhau tại G" / "ba đường trung tuyến AM, BN, CP cắt nhau tại trọng tâm G (M ∈ BC, N ∈ AC, P ∈ AB)"
      const multiMed =
        sentence.match(
          new RegExp(
            `(?:(?:kẻ|vẽ|dựng)\\s+)?(?:(?:hai|ba|các|2|3)\\s+)?(?:đường\\s+)?trung tuyến\\s+([A-Z]{2})\\s*(?:,|và)\\s*([A-Z]{2})(?:\\s*(?:,|và)\\s*([A-Z]{2}))?(?:.*?(?:cắt nhau|giao nhau|đồng quy)\\s+tại\\s+(?:${centerTitleRe}\\s+)?([A-Z])\\b)?(?:\\s*\\(([^)]*)\\))?`,
            'i'
          )
        ) ||
        sentence.match(
          new RegExp(
            `(?:gọi\\s+)?([A-Z])\\s+là\\s+giao điểm\\s+(?:của\\s+)?(?:(?:hai|ba|các|2|3)\\s+)?(?:đường\\s+)?trung tuyến\\s+([A-Z]{2})\\s*(?:,|và)\\s*([A-Z]{2})(?:\\s*(?:,|và)\\s*([A-Z]{2}))?(?:\\s*\\(([^)]*)\\))?`,
            'i'
          )
        );
      if (multiMed) {
        const isInterFirst = multiMed[1].length === 1;
        const s1 = isInterFirst ? multiMed[2] : multiMed[1];
        const s2 = isInterFirst ? multiMed[3] : multiMed[2];
        const s3 = isInterFirst ? multiMed[4] : multiMed[3];
        const interPt = isInterFirst ? multiMed[1] : multiMed[4];
        const footMap = parseFeetConstraints(multiMed[5]);
        if (/^[A-Z]{2}$/.test(s1) && /^[A-Z]{2}$/.test(s2)) {
          clauses.push({
            text: `Vẽ đường trung tuyến ${s1}${footMap[s1[1]] ? ` (${s1[1]} ∈ ${footMap[s1[1]]})` : ''}`,
            partLabel: activePartLabel,
          });
          clauses.push({
            text: `Vẽ đường trung tuyến ${s2}${footMap[s2[1]] ? ` (${s2[1]} ∈ ${footMap[s2[1]]})` : ''}`,
            partLabel: activePartLabel,
          });
          if (s3 && /^[A-Z]{2}$/.test(s3)) {
            clauses.push({
              text: `Vẽ đường trung tuyến ${s3}${footMap[s3[1]] ? ` (${s3[1]} ∈ ${footMap[s3[1]]})` : ''}`,
              partLabel: activePartLabel,
            });
          }
          if (interPt && /^[A-Z]$/.test(interPt)) {
            clauses.push({ text: `${s1} cắt ${s2} tại ${interPt}`, partLabel: activePartLabel });
          }
          continue;
        }
      }

      // Split "hai đường phân giác AD và BE cắt nhau tại I" / "ba đường phân giác AD, BE, CF cắt nhau tại tâm nội tiếp I (D ∈ BC, ...)"
      const multiBis =
        sentence.match(
          new RegExp(
            `(?:(?:kẻ|vẽ|dựng)\\s+)?(?:(?:hai|ba|các|2|3)\\s+)?(?:tia|đường)\\s+phân giác(?:\\s+trong)?\\s+([A-Z]{2})\\s*(?:,|và)\\s*([A-Z]{2})(?:\\s*(?:,|và)\\s*([A-Z]{2}))?(?:.*?(?:cắt nhau|giao nhau|đồng quy)\\s+tại\\s+(?:${centerTitleRe}\\s+)?([A-Z])\\b)?(?:\\s*\\(([^)]*)\\))?`,
            'i'
          )
        ) ||
        sentence.match(
          new RegExp(
            `(?:gọi\\s+)?([A-Z])\\s+là\\s+giao điểm\\s+(?:của\\s+)?(?:(?:hai|ba|các|2|3)\\s+)?(?:tia|đường)\\s+phân giác(?:\\s+trong)?\\s+([A-Z]{2})\\s*(?:,|và)\\s*([A-Z]{2})(?:\\s*(?:,|và)\\s*([A-Z]{2}))?(?:\\s*\\(([^)]*)\\))?`,
            'i'
          )
        );
      if (multiBis) {
        const isInterFirst = multiBis[1].length === 1;
        const s1 = isInterFirst ? multiBis[2] : multiBis[1];
        const s2 = isInterFirst ? multiBis[3] : multiBis[2];
        const s3 = isInterFirst ? multiBis[4] : multiBis[3];
        const interPt = isInterFirst ? multiBis[1] : multiBis[4];
        if (/^[A-Z]{2}$/.test(s1) && /^[A-Z]{2}$/.test(s2)) {
          clauses.push({ text: `Kẻ đường phân giác ${s1}`, partLabel: activePartLabel });
          clauses.push({ text: `Kẻ đường phân giác ${s2}`, partLabel: activePartLabel });
          if (s3 && /^[A-Z]{2}$/.test(s3)) {
            clauses.push({ text: `Kẻ đường phân giác ${s3}`, partLabel: activePartLabel });
          }
          if (interPt && /^[A-Z]$/.test(interPt)) {
            clauses.push({ text: `${s1} cắt ${s2} tại ${interPt}`, partLabel: activePartLabel });
          }
          continue;
        }
      }

      // Split condensed two bisectors: "Vẽ hai tia phân giác Om, On lần lượt của ∠xOy và ∠yOz"
      if (/phân giác/i.test(sentence) && !/cắt nhau|giao nhau/i.test(sentence)) {
        const twoBisCondensed = stripAngleHats(sentence).match(
          /(?:(?:vẽ|kẻ|dựng)\s+)?(?:(?:hai|2|các)\s+)?(?:(?:tia|đường)\s+phân giác(?:\s+trong)?\s+)?([A-Z][A-Za-z]'?)\s*(?:,|và)\s*([A-Z][A-Za-z]'?)\s+(?:lần lượt\s+)?(?:là\s+(?:(?:hai|2)\s+)?(?:tia|đường)\s+phân giác(?:\s+trong)?\s+)?(?:của\s+)?(?:(?:hai|2)\s+)?(?:góc\s+|∠\s*)?([A-Za-z][A-Z][A-Za-z]'?|[A-Z])\s*(?:,|và)\s*(?:góc\s+|∠\s*)?([A-Za-z][A-Z][A-Za-z]'?|[A-Z])(?![A-Za-zÀ-ỹ'])/i
        );
        if (twoBisCondensed && /^[A-Z]/.test(twoBisCondensed[1]) && /^[A-Z]/.test(twoBisCondensed[2])) {
          clauses.push({
            text: `Vẽ ${twoBisCondensed[1]} là tia phân giác của góc ${twoBisCondensed[3]}`,
            partLabel: activePartLabel,
          });
          clauses.push({
            text: `Vẽ ${twoBisCondensed[2]} là tia phân giác của góc ${twoBisCondensed[4]}`,
            partLabel: activePartLabel,
          });
          continue;
        }
      }

      // Split any two bisectors in one clause ("Vẽ Om là tia phân giác của ∠xOy, On là tia phân giác của ∠yOz" or "Tia phân giác của B̂ cắt AC tại D và tia phân giác của Ĉ cắt AB tại E")
      if (
        /phân giác/i.test(sentence) &&
        !/(?:cắt nhau|giao nhau)\s+tại/i.test(sentence) &&
        /(?:,|và)\s*(?:(?:kẻ|vẽ|dựng)\s+)?(?:(?:(?:tia|đường)\s+)?[A-Z][A-Za-z]'?\s+là\s+)?(?:tia\s+|đường\s+)?phân giác/i.test(sentence)
      ) {
        const parts = sentence.split(
          /(?:,|và)\s*(?=(?:(?:kẻ|vẽ|dựng)\s+)?(?:(?:(?:tia|đường)\s+)?[A-Z][A-Za-z]'?\s+là\s+)?(?:tia\s+|đường\s+)?phân giác)/i
        );
        if (parts.length >= 2) {
          parts.forEach((p) => {
            const t = p.trim();
            if (t) clauses.push({ text: t, partLabel: activePartLabel });
          });
          continue;
        }
      }

      // Split "Vẽ ra phía ngoài △ABC các tam giác đều ABD và ACE" / "Dựng ở phía ngoài △ABC hai tam giác vuông cân: △ABE và △ACD"
      const multiExtTri = sentence.match(
        /(?:(?:vẽ|dựng|kẻ)\s+)?(?:(?:về|ra|ở)\s+)?(?:phía|bên)\s+(ngoài|trong)\s+(?:△|tam giác)\s*([A-Z]{3})\s*(?:,?\s*(?:vẽ|dựng|kẻ|ta\s+(?:vẽ|dựng|kẻ)))?\s+(?:hai\s+|các\s+|2\s+)?(?:△|tam giác)\s+(đều|vuông cân)(?:\s*(?:\(\s*(?:vuông(?:\s+cân)?\s+)?(?:tại|ở|đỉnh)\s+([A-Z])\s*\)|(?:vuông(?:\s+cân)?\s+)?(?:tại|ở|đỉnh)\s+([A-Z])(?:\s*(?:,|và)\s*([A-Z]))?))?(?:\s*(?:là|:))?\s*(?:(?:△|tam giác)\s*)?([A-Z]{3})(?:\s*(?:\(\s*(?:vuông(?:\s+cân)?\s+)?(?:tại|ở|đỉnh)\s+([A-Z])\s*\)|(?:vuông(?:\s+cân)?\s+)?(?:tại|ở|đỉnh)\s+([A-Z])))?\s*(?:,|và)\s*(?:(?:△|tam giác)\s+(?:đều|vuông cân)\s+)?(?:(?:△|tam giác)\s*)?([A-Z]{3})(?:\s*(?:\(\s*(?:vuông(?:\s+cân)?\s+)?(?:tại|ở|đỉnh)\s+([A-Z])\s*\)|(?:vuông(?:\s+cân)?\s+)?(?:tại|ở|đỉnh)\s+([A-Z])))?/i
      );
      if (multiExtTri) {
        const sideDir = multiExtTri[1];
        const baseTri = multiExtTri[2];
        const triKind = multiExtTri[3];
        const sharedRight1 = multiExtTri[4] || multiExtTri[5];
        const sharedRight2 = multiExtTri[6];
        const tri1 = multiExtTri[7];
        const tri2 = multiExtTri[10];
        const commonApex = baseTri.split('').find((v) => tri1.includes(v) && tri2.includes(v));
        const isRightIso = /vuông\s+cân/i.test(triKind);
        const right1 =
          multiExtTri[8] ||
          multiExtTri[9] ||
          sharedRight1 ||
          (isRightIso ? commonApex : undefined);
        const right2 =
          multiExtTri[11] ||
          multiExtTri[12] ||
          sharedRight2 ||
          (sharedRight2 ? undefined : sharedRight1) ||
          (isRightIso ? commonApex : undefined);
        clauses.push({
          text: `Vẽ ra phía ${sideDir} △${baseTri} tam giác ${triKind}${right1 ? ` tại ${right1}` : ''} ${tri1}`,
          partLabel: activePartLabel,
        });
        clauses.push({
          text: `Vẽ ra phía ${sideDir} △${baseTri} tam giác ${triKind}${right2 ? ` tại ${right2}` : ''} ${tri2}`,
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
      if (isStandaloneProofHeader(trailingConcl)) {
        inConclusionSection = true;
        prevPartWasConclusion = true;
      } else {
        if (hasProofHeaderColon(trailingConcl)) {
          inConclusionSection = true;
        }
        clauses.push({ text: trailingConcl, partLabel: activePartLabel, isConclusion: true });
        prevPartWasConclusion = true;
      }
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
      case 'RAY_ANGLE': {
        const v = (p.vertex as string) || 'O';
        const r1 = (p.refRay as string) || 'x';
        const r2 = (p.newRay as string) || 'z';
        const ang = formatAngleHat(`${r1}${v}${r2}`);
        if (p.isOpposite) {
          quizzes.push({
            id: `q-${step.index}`,
            stepIndex: step.index,
            question: `Hai tia ${v}${r1} và ${v}${r2} đối nhau tạo thành góc có số đo bằng bao nhiêu?`,
            options: ['180° (góc bẹt)', '90° (góc vuông)', '60° (góc nhọn)', '120° (góc tù)'],
            correctIndex: 0,
            explanation: `Hai tia đối nhau chung gốc ${v} tạo thành một đường thẳng nên góc tạo bởi chúng là góc bẹt có số đo 180°.`,
          });
        } else {
          const deg = Number(p.degrees) || 45;
          const kindHint = deg < 90 ? 'góc nhọn' : deg === 90 ? 'góc vuông' : 'góc tù';
          quizzes.push({
            id: `q-${step.index}`,
            stepIndex: step.index,
            question: `Theo đề bài, tia ${v}${r2} hợp với tia ${v}${r1} tạo thành ${ang} = ${deg}°. Đây là loại góc nào?`,
            options: [
              `${kindHint} (vì ${deg < 90 ? `${deg}° < 90°` : deg === 90 ? 'bằng 90°' : `90° < ${deg}° < 180°`})`,
              'Góc bẹt (180°)',
              deg === 90 ? 'Góc nhọn' : 'Góc vuông (90°)',
              'Không xác định được',
            ],
            correctIndex: 0,
            explanation: `${ang} = ${deg}° nên là ${kindHint}.`,
          });
        }
        break;
      }
      case 'ADJACENT_SUPPLEMENTARY_ANGLES': {
        const v = (p.vertex as string) || 'O';
        const r1 = (p.ray1 as string) || 'x';
        const sr = (p.sharedRay as string) || 'y';
        const r2 = (p.ray2 as string) || 'z';
        const a1 = formatAngleHat(`${r1}${v}${sr}`);
        const a2 = formatAngleHat(`${sr}${v}${r2}`);
        quizzes.push({
          id: `q-${step.index}`,
          stepIndex: step.index,
          question: `Hai góc kề bù ${a1} và ${a2} có tổng số đo bằng bao nhiêu?`,
          options: ['180°', '90°', '120°', '360°'],
          correctIndex: 0,
          explanation: `Hai góc kề bù vừa kề nhau vừa bù nhau nên có tổng số đo bằng 180°: ${a1} + ${a2} = 180°. Nếu vẽ thêm hai tia phân giác của hai góc này thì hai tia phân giác vuông góc với nhau (tạo góc 90°).`,
        });
        break;
      }
      case 'LINES_RELATION': {
        const l1 = (p.line1 as string) || 'a';
        const l2 = p.line2 as string | undefined;
        const ref = (p.refLine as string) || 'c';
        if (l2 && p.relation === 'perp') {
          quizzes.push({
            id: `q-${step.index}`,
            stepIndex: step.index,
            question: `Hai đường thẳng phân biệt ${l1} và ${l2} cùng vuông góc với đường thẳng ${ref} thì có quan hệ gì với nhau?`,
            options: [`${l1} // ${l2}`, `${l1} ⊥ ${l2}`, `${l1} trùng ${l2}`, `${l1} cắt ${l2}`],
            correctIndex: 0,
            explanation: `Theo tính chất từ vuông góc đến song song: Hai đường thẳng phân biệt cùng vuông góc với một đường thẳng thứ ba thì chúng song song với nhau (${l1} // ${l2}).`,
          });
        } else if (l2 && p.relation === 'parallel') {
          quizzes.push({
            id: `q-${step.index}`,
            stepIndex: step.index,
            question: `Hai đường thẳng phân biệt ${l1} và ${l2} cùng song song với đường thẳng ${ref} thì chúng có quan hệ gì?`,
            options: [`${l1} // ${l2}`, `${l1} ⊥ ${l2}`, `${l1} cắt ${l2}`, `Chéo nhau`],
            correctIndex: 0,
            explanation: `Hai đường thẳng phân biệt cùng song song với một đường thẳng thứ ba thì chúng song song với nhau (${l1} // ${l2}).`,
          });
        }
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
  let validationWarning: string | undefined;

  let knownTriangle: string[] = ['A', 'B', 'C'];
  let hasTriangle = false;
  const builtTriangles: string[][] = [];
  let knownAngle: { ray1: string; vertex: string; ray2: string } | null = null;
  let adjacentSuppCtx: { ray1: string; vertex: string; sharedRay: string; ray2: string; stepIndex: number } | null = null;
  type ParallelCtx = {
    line1: string;
    line2: string;
    line3?: string;
    transversal?: string;
    p1?: string;
    p2?: string;
    p3?: string;
  };
  let parallelCtx: ParallelCtx | null = null;
  const getParallelCtx = (): ParallelCtx | null => parallelCtx;
  let parallelRaysCtx: { p1: string; ray1: string; p2: string; ray2: string } | null = null;
  let intersectingLinesCtx: {
    line1A: string;
    line1B: string;
    line2A: string;
    line2B: string;
    origin: string;
    stepIndex: number;
  } | null = null;
  const lineRelCtx: Record<string, { relation: 'perp' | 'parallel'; lines: string[] }> = {};

  // Track rays sharing a vertex, named lines/perpendicular bisectors, and points placed on the same segment
  const knownRays: Record<string, string[]> = {};
  const registerRay = (vertex: string, ray: string) => {
    if (!vertex || !ray) return;
    if (!knownRays[vertex]) knownRays[vertex] = [];
    if (!knownRays[vertex].includes(ray)) knownRays[vertex].push(ray);
  };
  const namedLines: Record<
    string,
    { kind: 'perp_bisector' | 'parallel_through' | 'line'; stepIndex: number; p1: string; p2: string; anchorPoint?: string }
  > = {};
  const isValidLineName = (raw: string | undefined): raw is string => {
    if (!raw) return false;
    if (namedLines[raw]) return true;
    return /^[a-z](?:[0-9₀₁₂₃₄₅₆₇₈₉']|[a-z]')?$/.test(raw);
  };
  const resolveLineEndpoints = (lineName: string): [string, string] => {
    const info = namedLines[lineName];
    if (info) return [info.p1, info.p2];
    return [`_pt_${lineName}_L`, `_pt_${lineName}_R`];
  };
  const validateTriangleSides = (verts: string[], sideLengths: Record<string, number>): string | undefined => {
    if (!verts || verts.length !== 3) return undefined;
    const getSide = (a: string, b: string): number | undefined =>
      sideLengths[`${a}${b}`] ?? sideLengths[`${b}${a}`];
    const [v0, v1, v2] = verts;
    const s01 = getSide(v0, v1);
    const s12 = getSide(v1, v2);
    const s02 = getSide(v0, v2);
    if (s01 !== undefined && s12 !== undefined && s02 !== undefined) {
      const sorted = [
        { name: `${v0}${v1}`, val: s01 },
        { name: `${v1}${v2}`, val: s12 },
        { name: `${v0}${v2}`, val: s02 },
      ].sort((a, b) => a.val - b.val);
      if (sorted[0].val <= 0 || sorted[0].val + sorted[1].val <= sorted[2].val + 1e-9) {
        const sum = Number((sorted[0].val + sorted[1].val).toFixed(4));
        return `Ba đoạn thẳng không thỏa mãn bất đẳng thức tam giác (${sorted[0].name} + ${sorted[1].name} = ${sorted[0].val} + ${sorted[1].val} = ${sum} ≤ ${sorted[2].name} = ${sorted[2].val}). Không thể dựng được △${verts.join('')}.`;
      }
    }
    return undefined;
  };
  const getSharedTriangleMeta = (verts: string[], lowerText: string) => {
    const matchingPrev = builtTriangles.find((prev) => verts.filter((v) => prev.includes(v)).length === 2);
    if (!matchingPrev) return {};
    const sharedEdge = verts.filter((v) => matchingPrev.includes(v));
    const oppositeOf = matchingPrev.find((v) => !sharedEdge.includes(v));
    const sameSide = /cùng\s+phía/i.test(lowerText);
    return { sharedEdge, oppositeOf, sameSide };
  };
  const onSegmentCounts: Record<string, number> = {};

  // Track recently constructed segments/rays by geometric role so anaphoric clauses like
  // "Các tia phân giác đó cắt nhau tại I" or "Hai đường cao trên cắt nhau tại H" resolve accurately.
  const constructedBisectors: [string, string][] = [];
  const constructedAltitudes: [string, string][] = [];
  const constructedMedians: [string, string][] = [];
  const constructedLines: [string, string][] = [];

  const exactConstructedPoints = new Set<string>();
  const constructedPoints = new Set<string>();

  const registerConstructedPoint = (pt: unknown, isExact: boolean) => {
    if (typeof pt !== 'string' || !/^[A-Z]$/.test(pt)) return;
    constructedPoints.add(pt);
    if (isExact) exactConstructedPoints.add(pt);
  };

  const addStep = (step: Omit<GeometryStep, 'id' | 'index'>) => {
    const idx = steps.length + 1;
    steps.push({
      ...step,
      id: `step-${idx}`,
      index: idx,
    });
    const p = step.params || {};
    if (step.commandType !== 'CONCLUSION') {
      const isExact = step.commandType !== 'POINT_ON_SEGMENT' && step.commandType !== 'INTERIOR_POINT';
      if (Array.isArray(p.vertices)) {
        p.vertices.forEach((v: unknown) => registerConstructedPoint(v, isExact));
      }
      for (const key of [
        'point',
        'point2',
        'from',
        'to',
        'foot',
        'foot2',
        'vertex',
        'origin',
        'ref',
        'p1',
        'p2',
        'intersectPoint',
        'intersectPoint2',
        'baseP1',
        'baseP2',
        'newPoint',
        'through',
        'start',
        'end',
      ]) {
        registerConstructedPoint(p[key], isExact);
      }
    }
    if (step.commandType === 'ANGLE_DEF' && p.vertex) {
      if (p.ray1) registerRay(p.vertex, p.ray1);
      if (p.ray2) registerRay(p.vertex, p.ray2);
    } else if (step.commandType === 'ADJACENT_SUPPLEMENTARY_ANGLES' && p.vertex) {
      if (p.ray1) registerRay(p.vertex, p.ray1);
      if (p.sharedRay) registerRay(p.vertex, p.sharedRay);
      if (p.ray2) registerRay(p.vertex, p.ray2);
    } else if (step.commandType === 'RAY_ANGLE' && p.vertex) {
      if (p.refRay) registerRay(p.vertex, p.refRay);
      if (p.newRay) registerRay(p.vertex, p.newRay);
    } else if (step.commandType === 'ANGLE_BISECTOR' && p.vertex && p.point) {
      const pair: [string, string] = [p.vertex, p.point];
      constructedBisectors.push(pair);
      constructedLines.push(pair);
      if (/^[a-z]/.test(p.point)) registerRay(p.vertex, p.point);
    } else if (step.commandType === 'PERPENDICULAR' && p.from && p.foot) {
      const pair: [string, string] = [p.from, p.foot];
      constructedAltitudes.push(pair);
      constructedLines.push(pair);
      if (p.lineName) {
        namedLines[p.lineName] = {
          kind: 'line',
          stepIndex: idx - 1,
          p1: `_pt_${p.lineName}_L`,
          p2: `_pt_${p.lineName}_R`,
          anchorPoint: p.from,
        };
      }
    } else if (step.commandType === 'MEDIAN' && p.vertex && p.point) {
      const pair: [string, string] = [p.vertex, p.point];
      constructedMedians.push(pair);
      constructedLines.push(pair);
    } else if (step.commandType === 'PERPENDICULAR_BISECTOR' && p.lineName && p.p1 && p.p2) {
      namedLines[p.lineName] = {
        kind: 'perp_bisector',
        stepIndex: idx - 1,
        p1: p.p1,
        p2: p.p2,
        anchorPoint: p.intersectPoint,
      };
    } else if (step.commandType === 'CONNECT' && p.from && p.to) {
      constructedLines.push([p.from, p.to]);
    } else if (step.commandType === 'PARALLEL_THROUGH' && p.through && p.point) {
      constructedLines.push([p.through, p.point]);
      if (p.lineName) {
        namedLines[p.lineName] = {
          kind: 'parallel_through',
          stepIndex: idx - 1,
          p1: `_pt_${p.lineName}_L`,
          p2: `_pt_${p.lineName}_R`,
          anchorPoint: p.through,
        };
      }
    } else if (step.commandType === 'LINE_AND_POINT' && p.lineName) {
      if (!namedLines[p.lineName]) {
        namedLines[p.lineName] = {
          kind: 'line',
          stepIndex: idx - 1,
          p1: `_pt_${p.lineName}_L`,
          p2: `_pt_${p.lineName}_R`,
          anchorPoint: p.point,
        };
      }
    } else if (step.commandType === 'LINES_RELATION') {
      if (p.refLine && !namedLines[p.refLine]) {
        namedLines[p.refLine] = {
          kind: 'line',
          stepIndex: idx - 1,
          p1: p.relation === 'perp' ? `_pt_${p.refLine}_B` : `_pt_${p.refLine}_L`,
          p2: p.relation === 'perp' ? `_pt_${p.refLine}_T` : `_pt_${p.refLine}_R`,
        };
      }
      if (p.line1 && !namedLines[p.line1]) {
        namedLines[p.line1] = {
          kind: 'line',
          stepIndex: idx - 1,
          p1: `_pt_${p.line1}_L`,
          p2: `_pt_${p.line1}_R`,
        };
      }
      if (p.line2 && !namedLines[p.line2]) {
        namedLines[p.line2] = {
          kind: 'line',
          stepIndex: idx - 1,
          p1: `_pt_${p.line2}_L`,
          p2: `_pt_${p.line2}_R`,
        };
      }
    } else if (step.commandType === 'PARALLEL_LINES') {
      for (const lKey of ['line1', 'line2', 'line3'] as const) {
        const lVal = p[lKey];
        if (typeof lVal === 'string' && !namedLines[lVal]) {
          namedLines[lVal] = {
            kind: 'line',
            stepIndex: idx - 1,
            p1: `_pt_${lVal}_L`,
            p2: `_pt_${lVal}_R`,
          };
        }
      }
    }
  };

  const pointOnSegMap: Record<string, [string, string]> = {};

  const addStepWithTrack = (step: Omit<GeometryStep, 'id' | 'index'>) => {
    addStep(step);
    if (
      (step.commandType === 'POINT_ON_SEGMENT' || step.commandType === 'POINT_ON_SEGMENT_EQUAL') &&
      step.params?.point &&
      step.params?.start &&
      step.params?.end
    ) {
      pointOnSegMap[step.params.point as string] = [step.params.start as string, step.params.end as string];
    }
  };

  for (let clauseIdx = 0; clauseIdx < clauses.length; clauseIdx++) {
    const parsedClause = clauses[clauseIdx];
    const clause = parsedClause.text;
    const partLabel = parsedClause.partLabel;
    const lower = clause.toLowerCase();

    // 1. CONCLUSION (Only genuine conclusion verbs, question-form conclusions, or sub-items inside a proof block)
    if (parsedClause.isConclusion || isConclusionClause(clause)) {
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
        .replace(
          /^(?:(?:từ\s+đó\s+)?(?:hãy\s+)?(?:chứng\s+minh(?:\s+rằng)?|chứng\s+tỏ(?:\s+rằng)?|c\s*\.?\s*m\s*\.?\s*r|c\s*\/?\s*m\s*r|c\s*\.?\s*m|c\s*\/\s*m|cmr|cm))\s*:?\s*/i,
          ''
        )
        .trim();
      const isCompareClause = /^(?:hãy\s+)?so\s+sánh\b/i.test(cleaned);
      const protectedCleaned = cleaned
        .replace(/\([^()]*\)/g, (m) => m.replace(/;/g, '__SEMI__').replace(/,/g, '__COMMA__'))
        .replace(/\b([A-Z])\s*,\s*([A-Z])(?:\s*,\s*([A-Z]))?\b/g, (_m, a, b, c) =>
          c ? `${a}__COMMA__ ${b}__COMMA__ ${c}` : `${a}__COMMA__ ${b}`
        );
      const rawGoals = isCompareClause
        ? [cleaned]
        : protectedCleaned
            .split(/\s*(?:;|và|,|\b[a-d]\))\s*/i)
            .map((g) => g.replace(/__SEMI__/g, ';').replace(/__COMMA__/g, ',').trim())
            .filter((g) => g.length > 1);

      const isCalc = /^(?:(?:từ\s+đó\s+)?(?:hãy\s+)?(?:tính|tìm|so\s+sánh|xác\s+định))/i.test(clause);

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

    // 2A-0. TWO OR THREE PARALLEL RAYS ("Cho hình vẽ có Ax // By", "Ax // By // Cz", "Cho hai tia Ax và By song song") OR SINGLE AUXILIARY RAY
    const parRaysMatch =
      clause.match(
        /(?:[Tt]ia\s+)?\b([A-Z])([a-z]'?)(?![A-Za-zÀ-ỹ0-9'])\s*(?:\/\/|song\s+song\s+(?:với\s+)?)\s*(?:[Tt]ia\s+)?\b([A-Z])([a-z]'?)(?![A-Za-zÀ-ỹ0-9'])(?:\s*(?:\/\/|và)\s*(?:[Tt]ia\s+)?\b([A-Z])([a-z]'?)(?![A-Za-zÀ-ỹ0-9']))?/
      ) ||
      clause.match(
        /(?:cho\s+|vẽ\s+)?(?:hai|2)\s+tia\s+\b([A-Z])([a-z]'?)(?![A-Za-zÀ-ỹ0-9'])\s*(?:,|và)\s*(?:tia\s+)?\b([A-Z])([a-z]'?)(?![A-Za-zÀ-ỹ0-9'])\s+song\s+song(?:\s+với\s+nhau)?/i
      );
    if (parRaysMatch && !/cắt\s+.*?\s+tại\s+[A-Z]/i.test(clause)) {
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

    // 2A-0b. TWO OPPOSITE RAYS BY NAME ("Cho hai tia đối nhau Ox và Oy" / "Vẽ hai tia Ox và Ox' đối nhau")
    const oppTwoRaysMatch = clause.match(
      /(?:cho|vẽ|dựng)\s+(?:hai|2)\s+tia(?:\s+đối\s+nhau)?\s+(?:là\s+)?([A-Z])([a-z]'?)\s*(?:,|và)\s*(?:tia\s+)?([A-Z])([a-z]'?)(?:\s+đối\s+nhau)?/i
    );
    if (oppTwoRaysMatch && /tia\s+đối\s+nhau|đối\s+nhau/i.test(lower) && oppTwoRaysMatch[1] === oppTwoRaysMatch[3]) {
      const vertex = oppTwoRaysMatch[1];
      const ray1 = oppTwoRaysMatch[2];
      const ray2 = oppTwoRaysMatch[4];
      knownAngle = { ray1, vertex, ray2 };
      const angLabel = formatAngleHat(`${ray1}${vertex}${ray2}`);
      addStep({
        originalSentence: partLabel ? `${partLabel}) ${clause}` : clause,
        commandType: 'ANGLE_DEF',
        geogebraCode: `HaiTiaDoi(${vertex}${ray1}, ${vertex}${ray2})`,
        params: { ray1, vertex, ray2, degrees: 180, kind: 'bẹt', isRight: false, exactLabel: false, partLabel },
        pedagogicalNote: `Vẽ đường thẳng đi qua gốc ${vertex}, lấy hai tia ${vertex}${ray1} và ${vertex}${ray2} đi về hai phía ngược nhau (${angLabel} = 180°).`,
        gtItem: `${vertex}${ray1} và ${vertex}${ray2} là hai tia đối nhau`,
      });
      continue;
    }

    // 2A-0c. TWO ADJACENT SUPPLEMENTARY ANGLES ("Cho hai góc kề bù xOy và yOz (biết xÔy = 120°)")
    if (/kề\s+bù/i.test(lower)) {
      const plainKebu = stripAngleHats(clause);
      const kebuMatch =
        plainKebu.match(
          /(?:[Cc]ho|[Vv]ẽ|[Dd]ựng)?\s*(?:hai|2)\s+góc\s+kề\s+bù\s+(?:là\s+)?([a-zA-Z]'?)([A-Z])([a-zA-Z]'?)\s*(?:,|và)\s*(?:góc\s+)?([a-zA-Z]'?)([A-Z])([a-zA-Z]'?)(?![A-Za-zÀ-ỹ0-9'])/
        ) ||
        plainKebu.match(
          /(?:[Cc]ho|[Vv]ẽ|[Dd]ựng)?\s*(?:(?:hai|2)\s+)?(?:góc\s+)?([a-zA-Z]'?)([A-Z])([a-zA-Z]'?)\s*(?:,|và)\s*(?:góc\s+)?([a-zA-Z]'?)([A-Z])([a-zA-Z]'?)\s+(?:là\s+(?:hai\s+)?góc\s+)?kề\s+bù(?![A-Za-zÀ-ỹ])/
        );
      if (kebuMatch) {
        const a1r1 = kebuMatch[1];
        const a1v = kebuMatch[2];
        const a1r2 = kebuMatch[3];
        const a2r1 = kebuMatch[4];
        const a2v = kebuMatch[5];
        const a2r2 = kebuMatch[6];
        if (a1v === a2v && a1r1 !== a1r2 && a2r1 !== a2r2) {
          const vertex = a1v;
          const pair1 = [a1r1, a1r2];
          const pair2 = [a2r1, a2r2];
          const sharedRay = pair1.find((r) => pair2.includes(r)) || a1r2;
          const ray1 = pair1.find((r) => r !== sharedRay) || a1r1;
          const ray2 = pair2.find((r) => r !== sharedRay) || a2r2;

          let deg1 = 120;
          let exactLabel = false;
          let explicitRay: 'first' | 'second' = 'first';
          const meas = extractAngleMeasurements(clause);
          if (meas.length > 0) {
            const m = meas[0];
            const stripped = stripHat(m.raw);
            if (stripped.length >= 3 && stripped.includes(vertex)) {
              const vIdx = stripped.indexOf(vertex);
              const rA = stripped.slice(0, vIdx);
              const rB = stripped.slice(vIdx + 1);
              const setM = [rA, rB];
              if (setM.includes(ray1) && setM.includes(sharedRay)) {
                deg1 = m.degrees;
                exactLabel = true;
                explicitRay = 'first';
              } else if (setM.includes(ray2) && setM.includes(sharedRay)) {
                deg1 = 180 - m.degrees;
                exactLabel = true;
                explicitRay = 'second';
              }
            }
          }

          knownAngle = { ray1, vertex, ray2: sharedRay };
          const ang1Disp = formatAngleHat(`${ray1}${vertex}${sharedRay}`);
          const ang2Disp = formatAngleHat(`${sharedRay}${vertex}${ray2}`);
          const shownDeg = explicitRay === 'second' ? 180 - deg1 : deg1;
          const shownDisp = explicitRay === 'second' ? ang2Disp : ang1Disp;

          addStep({
            originalSentence: partLabel ? `${partLabel}) ${clause}` : clause,
            commandType: 'ADJACENT_SUPPLEMENTARY_ANGLES',
            geogebraCode: exactLabel
              ? `HaiGocKeBu(${ray1}${vertex}${sharedRay}, ${sharedRay}${vertex}${ray2}, ${shownDisp}=${shownDeg}°)`
              : `HaiGocKeBu(${ray1}${vertex}${sharedRay}, ${sharedRay}${vertex}${ray2})`,
            params: {
              ray1,
              vertex,
              sharedRay,
              ray2,
              deg1,
              exactLabel,
              explicitRay,
              partLabel,
            },
            pedagogicalNote: `Vẽ đường thẳng qua gốc ${vertex} gồm hai tia đối nhau ${vertex}${ray1} và ${vertex}${ray2}, rồi vẽ tia chung gốc ${vertex}${sharedRay}${exactLabel ? ` sao cho ${shownDisp} = ${shownDeg}°` : ''} tạo hai góc kề bù ${ang1Disp} và ${ang2Disp}.`,
            gtItem: exactLabel
              ? `${ang1Disp} và ${ang2Disp} kề bù; ${shownDisp} = ${shownDeg}°`
              : `${ang1Disp} và ${ang2Disp} là hai góc kề bù`,
          });
          adjacentSuppCtx = { ray1, vertex, sharedRay, ray2, stepIndex: steps.length };
          continue;
        }
      }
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
          if (stripped.length >= 3 && stripped.includes(origin)) {
            const vIdx = stripped.indexOf(origin);
            const rA = stripped.slice(0, vIdx);
            const rB = stripped.slice(vIdx + 1);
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

    // 2A-1b. RELATIONS BETWEEN LOWERCASE NAMED LINES ("Cho hai đường thẳng phân biệt a, b cùng vuông góc với c" / "a ⊥ c và b ⊥ c" / "a // c, b // c")
    const lineTok = "([a-z](?:[0-9₀₁₂₃₄₅₆₇₈₉']|[a-z]')?)";
    const linesCombinedRel = clause.match(
      new RegExp(
        `(?:cho|vẽ|kẻ|dựng|biết)?\\s*(?:hai|2)\\s+đường\\s+thẳng(?:\\s+phân\\s+biệt)?\\s+${lineTok}\\s*(?:,|và)\\s*(?:đường\\s+thẳng\\s+)?${lineTok}\\s+(?:cùng\\s+)?(vuông\\s+góc|⊥|song\\s+song|\\/\\/)\\s+(?:với\\s+)?(?:đường\\s+thẳng\\s+)?${lineTok}(?![A-Za-zÀ-ỹ0-9'])`,
        'i'
      )
    );
    const linesPairedRel = !linesCombinedRel
      ? clause.match(
          new RegExp(
            `(?:cho|vẽ|kẻ|dựng|biết)?\\s*(?:đường\\s+thẳng\\s+)?${lineTok}\\s*(⊥|vuông\\s+góc(?:\\s+với)?|\\/\\/|song\\s+song(?:\\s+với)?)\\s*(?:đường\\s+thẳng\\s+)?${lineTok}\\s*(?:,|và|;)\\s*(?:đường\\s+thẳng\\s+)?${lineTok}\\s*(⊥|vuông\\s+góc(?:\\s+với)?|\\/\\/|song\\s+song(?:\\s+với)?)\\s*(?:đường\\s+thẳng\\s+)?${lineTok}(?![A-Za-zÀ-ỹ0-9'])`,
            'i'
          )
        )
      : null;

    if (
      linesCombinedRel &&
      isValidLineName(linesCombinedRel[1]) &&
      isValidLineName(linesCombinedRel[2]) &&
      isValidLineName(linesCombinedRel[4])
    ) {
      const line1 = linesCombinedRel[1];
      const line2 = linesCombinedRel[2];
      const relWord = linesCombinedRel[3].toLowerCase();
      const refLine = linesCombinedRel[4];
      const relation: 'perp' | 'parallel' = relWord.includes('⊥') || relWord.includes('vuông') ? 'perp' : 'parallel';
      parallelCtx = { line1, line2 };
      lineRelCtx[refLine] = { relation, lines: [line1, line2] };
      const sym = relation === 'perp' ? '⊥' : '//';
      addStep({
        originalSentence: partLabel ? `${partLabel}) ${clause}` : clause,
        commandType: 'LINES_RELATION',
        geogebraCode: `QuanHeDuongThang(${line1}, ${line2}, ${sym}, ${refLine})`,
        params: { line1, line2, refLine, relation, partLabel },
        pedagogicalNote:
          relation === 'perp'
            ? `Vẽ đường thẳng ${refLine}, rồi dùng êke kẻ hai đường thẳng phân biệt ${line1} và ${line2} cùng vuông góc với ${refLine} (${line1} ⊥ ${refLine}, ${line2} ⊥ ${refLine}).`
            : `Vẽ đường thẳng ${refLine}, rồi dùng êke kẻ hai đường thẳng phân biệt ${line1} và ${line2} cùng song song với ${refLine} (${line1} // ${refLine}, ${line2} // ${refLine}).`,
        gtItem: `${line1} ${sym} ${refLine}; ${line2} ${sym} ${refLine} (${line1}, ${line2} phân biệt)`,
      });
      continue;
    }

    if (
      linesPairedRel &&
      isValidLineName(linesPairedRel[1]) &&
      isValidLineName(linesPairedRel[3]) &&
      isValidLineName(linesPairedRel[4]) &&
      isValidLineName(linesPairedRel[6])
    ) {
      const a1 = linesPairedRel[1];
      const op1 = linesPairedRel[2].toLowerCase();
      const b1 = linesPairedRel[3];
      const a2 = linesPairedRel[4];
      const op2 = linesPairedRel[5].toLowerCase();
      const b2 = linesPairedRel[6];
      const r1: 'perp' | 'parallel' = op1.includes('⊥') || op1.includes('vuông') ? 'perp' : 'parallel';
      const r2: 'perp' | 'parallel' = op2.includes('⊥') || op2.includes('vuông') ? 'perp' : 'parallel';
      const refLine = a1 === a2 || a1 === b2 ? a1 : b1 === a2 || b1 === b2 ? b1 : null;
      if (refLine && r1 === r2) {
        const line1 = a1 === refLine ? b1 : a1;
        const line2 = a2 === refLine ? b2 : a2;
        if (line1 !== line2) {
          parallelCtx = { line1, line2 };
          lineRelCtx[refLine] = { relation: r1, lines: [line1, line2] };
          const sym = r1 === 'perp' ? '⊥' : '//';
          addStep({
            originalSentence: partLabel ? `${partLabel}) ${clause}` : clause,
            commandType: 'LINES_RELATION',
            geogebraCode: `QuanHeDuongThang(${line1}, ${line2}, ${sym}, ${refLine})`,
            params: { line1, line2, refLine, relation: r1, partLabel },
            pedagogicalNote:
              r1 === 'perp'
                ? `Vẽ đường thẳng ${refLine}, dùng êke kẻ ${line1} ⊥ ${refLine} và ${line2} ⊥ ${refLine}.`
                : `Vẽ đường thẳng ${refLine}, kẻ ${line1} // ${refLine} và ${line2} // ${refLine}.`,
            gtItem: `${line1} ${sym} ${refLine}; ${line2} ${sym} ${refLine}`,
          });
          continue;
        }
      }
    }

    // Single lowercase line perpendicular to another lowercase line ("Cho đường thẳng a vuông góc với c" / "Vẽ b ⊥ c")
    const singleLowerPerp = !/(?:qua|từ)\s+(?:điểm\s+)?[A-Z]|tại\s+[A-Z]/i.test(clause)
      ? clause.match(
          new RegExp(
            `^(?:cho|vẽ|kẻ|dựng)?\\s*(?:đường\\s+thẳng\\s+)?${lineTok}\\s*(?:⊥|vuông\\s+góc(?:\\s+với)?)\\s*(?:đường\\s+thẳng\\s+)?${lineTok}(?![A-Za-zÀ-ỹ0-9'])`,
            'i'
          )
        )
      : null;
    if (singleLowerPerp && isValidLineName(singleLowerPerp[1]) && isValidLineName(singleLowerPerp[2])) {
      const l1 = singleLowerPerp[1];
      const l2 = singleLowerPerp[2];
      const existingOnL2 = lineRelCtx[l2]?.relation === 'perp' ? lineRelCtx[l2] : null;
      const existingOnL1 = lineRelCtx[l1]?.relation === 'perp' ? lineRelCtx[l1] : null;
      const refLine = existingOnL1 ? l1 : l2;
      const line1 = existingOnL1 ? l2 : l1;
      const ctx = lineRelCtx[refLine];
      const slot = ctx && ctx.relation === 'perp' && !ctx.lines.includes(line1) ? 2 : 1;
      if (slot === 2 && ctx) {
        ctx.lines.push(line1);
        parallelCtx = { line1: ctx.lines[0], line2: line1 };
      } else {
        lineRelCtx[refLine] = { relation: 'perp', lines: [line1] };
      }
      addStep({
        originalSentence: partLabel ? `${partLabel}) ${clause}` : clause,
        commandType: 'LINES_RELATION',
        geogebraCode: `QuanHeDuongThang(${line1}, ${refLine}, ⊥)`,
        params: { line1, refLine, relation: 'perp', slot, partLabel },
        pedagogicalNote: `Dùng êke vẽ đường thẳng ${line1} vuông góc với đường thẳng ${refLine} tại góc vuông 90°.`,
        gtItem: `${line1} ⊥ ${refLine}`,
      });
      continue;
    }

    // 2A. TWO OR THREE PARALLEL LINES ("Cho hai đường thẳng song song a và b" / "Cho ba đường thẳng song song a, b, c" / "a // b" / "xx' // yy'")
    const threeParMatch = clause.match(
      /(?:ba|3)\s+đường thẳng(?:\s+song song)?\s+([a-z](?:'?[a-z]'?|[₀₁₂₃₄₅₆₇₈₉0-9]|')?)\s*,\s*([a-z](?:'?[a-z]'?|[₀₁₂₃₄₅₆₇₈₉0-9]|')?)\s*(?:,|và)\s*([a-z](?:'?[a-z]'?|[₀₁₂₃₄₅₆₇₈₉0-9]|')?)(?:\s+song song(?:\s+với\s+nhau)?)?/i
    );
    if (
      threeParMatch &&
      isValidLineName(threeParMatch[1]) &&
      isValidLineName(threeParMatch[2]) &&
      isValidLineName(threeParMatch[3]) &&
      !/cắt\s+[a-z]/i.test(clause)
    ) {
      const line1 = threeParMatch[1];
      const line2 = threeParMatch[2];
      const line3 = threeParMatch[3];
      parallelCtx = { line1, line2, line3 };
      addStep({
        originalSentence: partLabel ? `${partLabel}) ${clause}` : clause,
        commandType: 'PARALLEL_LINES',
        geogebraCode: `SongSong(${line1}, ${line2}, ${line3})`,
        params: { line1, line2, line3, partLabel },
        pedagogicalNote: `Dùng thước thẳng và êke vẽ ba đường thẳng song song ${line1} // ${line2} // ${line3}, đánh dấu các mũi tên song song (>>) cùng hướng.`,
        gtItem: `${line1} // ${line2} // ${line3}`,
      });
      continue;
    }

    const twoParMatch =
      clause.match(
        /hai đường thẳng(?:\s+song song)?\s+([a-z](?:'?[a-z]'?|[₀₁₂₃₄₅₆₇₈₉0-9]|')?)\s*(?:\/\/|và|,)\s*([a-z](?:'?[a-z]'?|[₀₁₂₃₄₅₆₇₈₉0-9]|')?)(?:\s+song song(?:\s+với\s+nhau)?)?/i
      ) ||
      clause.match(
        /(?:đường thẳng\s+)?([a-z](?:'?[a-z]'?|[₀₁₂₃₄₅₆₇₈₉0-9]|')?)\s*(?:song song\s+với|\/\/)\s*(?:đường thẳng\s+)?([a-z](?:'?[a-z]'?|[₀₁₂₃₄₅₆₇₈₉0-9]|')?)(?=\s|$|[.,;)])/i
      ) ||
      clause.match(
        /^(?:cho\s+(?:hình vẽ\s+có\s+)?)?([a-z](?:'?[a-z]'?|[₀₁₂₃₄₅₆₇₈₉0-9]|')?)\s*\/\/\s*([a-z](?:'?[a-z]'?|[₀₁₂₃₄₅₆₇₈₉0-9]|')?)(?=\s|$|[.,;)])/i
      );
    if (
      twoParMatch &&
      isValidLineName(twoParMatch[1]) &&
      isValidLineName(twoParMatch[2]) &&
      !/cắt\s+[a-z]/i.test(clause)
    ) {
      const line1 = twoParMatch[1];
      const line2 = twoParMatch[2];
      if (
        parallelCtx &&
        ((line2 === parallelCtx.line2 && line1 !== parallelCtx.line1) ||
          (line2 === parallelCtx.line1 && line1 !== parallelCtx.line2))
      ) {
        const companion = line2 === parallelCtx.line2 ? parallelCtx.line1 : parallelCtx.line2;
        addStep({
          originalSentence: partLabel ? `${partLabel}) ${clause}` : clause,
          commandType: 'LINES_RELATION',
          geogebraCode: `QuanHeDuongThang(${line1}, ${line2}, //)`,
          params: { line1, refLine: line2, relation: 'parallel', slot: 2, companionLine: companion, partLabel },
          pedagogicalNote: `Kẻ thêm đường thẳng ${line1} song song với ${line2} (nên ${line1} // ${companion} // ${line2}).`,
          gtItem: `${line1} // ${line2}`,
        });
        continue;
      }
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

    // 2A-2. INDEPENDENT LINE AND EXTERIOR POINT ("Cho điểm M nằm ngoài đường thẳng d" / "Cho đường thẳng d và điểm M nằm ngoài d" / "Cho đường thẳng d")
    const extPtLineMatch =
      clause.match(
        new RegExp(
          `(?:[Cc]ho|[Ll]ấy|[Vv]ẽ|[Gg]ọi)?\\s*(?:điểm\\s+)?([A-Z])(?![A-Za-zÀ-ỹ])\\s+(?:nằm\\s+(?:ở\\s+)?ngoài|không\\s+(?:thuộc|nằm\\s+trên)|∉)\\s+(?:đường(?:\\s+thẳng)?\\s+)?(?:\\(${lineTok}\\)|${lineTok})(?![A-Za-zÀ-ỹ0-9'])`
        )
      );
    const lineAndExtPtMatch = !extPtLineMatch
      ? clause.match(
          new RegExp(
            `(?:[Cc]ho|[Vv]ẽ|[Kk]ẻ)\\s+đường(?:\\s+thẳng)?\\s+(?:\\(${lineTok}\\)|${lineTok})(?![A-Za-zÀ-ỹ0-9'])(?:\\s*(?:,|và)\\s*(?:lấy\\s+)?(?:điểm\\s+)?([A-Z])(?![A-Za-zÀ-ỹ])\\s+(?:nằm\\s+(?:ở\\s+)?ngoài|không\\s+(?:thuộc|nằm\\s+trên)|∉)\\s+(?:đường(?:\\s+thẳng)?\\s+)?(?:[a-z](?:[0-9₀₁₂₃₄₅₆₇₈₉']|[a-z]')?|đó|này))?`
          )
        )
      : null;

    if (extPtLineMatch) {
      const point = extPtLineMatch[1];
      const lineName = extPtLineMatch[2] || extPtLineMatch[3];
      if (isValidLineName(lineName)) {
        addStep({
          originalSentence: partLabel ? `${partLabel}) ${clause}` : clause,
          commandType: 'LINE_AND_POINT',
          geogebraCode: `DuongThangVaDiem(${lineName}, ${point})`,
          params: { lineName, point, partLabel },
          pedagogicalNote: `Dùng thước thẳng vẽ đường thẳng ${lineName}, rồi chấm điểm ${point} nằm tách biệt phía ngoài đường thẳng ${lineName} (bạn có thể kéo ${point} tự do).`,
          gtItem: `Điểm ${point} ∉ ${lineName}`,
        });
        continue;
      }
    }

    if (
      lineAndExtPtMatch &&
      !/cắt|giao|\/\/|song\s+song|⊥|vuông\s+góc|trung\s+trực|đi\s+qua|phân\s+giác/i.test(lower)
    ) {
      const lineName = lineAndExtPtMatch[1] || lineAndExtPtMatch[2];
      const point = lineAndExtPtMatch[3];
      if (isValidLineName(lineName)) {
        addStep({
          originalSentence: partLabel ? `${partLabel}) ${clause}` : clause,
          commandType: 'LINE_AND_POINT',
          geogebraCode: point ? `DuongThangVaDiem(${lineName}, ${point})` : `DuongThang(${lineName})`,
          params: { lineName, point, partLabel },
          pedagogicalNote: point
            ? `Dùng thước thẳng vẽ đường thẳng ${lineName} và chấm điểm ${point} nằm ngoài đường thẳng ${lineName}.`
            : `Dùng thước thẳng vẽ đường thẳng ${lineName}.`,
          gtItem: point ? `Đường thẳng ${lineName}; ${point} ∉ ${lineName}` : `Đường thẳng ${lineName}`,
        });
        continue;
      }
    }

    // 2B. TRANSVERSAL CUTTING TWO OR THREE PARALLEL LINES
    const cutThreeRespectively = !/song song|\/\//i.test(clause)
      ? clause.match(
          /[Cc]ắt\s+(?:(?:ba|3|các)\s+đường\s+thẳng\s+)?([a-z](?:'?[a-z]'?|[₀₁₂₃₄₅₆₇₈₉0-9]|')?)\s*,\s*([a-z](?:'?[a-z]'?|[₀₁₂₃₄₅₆₇₈₉0-9]|')?)\s*(?:,|và)\s*([a-z](?:'?[a-z]'?|[₀₁₂₃₄₅₆₇₈₉0-9]|')?)\s+(?:lần lượt\s+)?tại\s+([A-Z])\s*,\s*([A-Z])\s*(?:,|và)\s*([A-Z])\b/
        )
      : null;
    const cutSeparately = !cutThreeRespectively && !/song song|\/\//i.test(clause)
      ? clause.match(
          /[Cc]ắt\s+([a-z](?:'?[a-z]'?|[₀₁₂₃₄₅₆₇₈₉0-9]|')?)\s+tại\s+([A-Z]).*?(?:cắt\s+)?([a-z](?:'?[a-z]'?|[₀₁₂₃₄₅₆₇₈₉0-9]|')?)\s+tại\s+([A-Z])/
        )
      : null;
    const cutRespectively = !cutThreeRespectively && !/song song|\/\//i.test(clause)
      ? clause.match(
          /[Cc]ắt\s+(?:hai đường thẳng\s+)?([a-z](?:'?[a-z]'?|[₀₁₂₃₄₅₆₇₈₉0-9]|')?)\s*(?:,|và)\s*([a-z](?:'?[a-z]'?|[₀₁₂₃₄₅₆₇₈₉0-9]|')?)\s+(?:lần lượt\s+)?tại\s+([A-Z])\s*(?:,|và)\s*([A-Z])/
        )
      : null;
    if (cutThreeRespectively || cutSeparately || cutRespectively) {
      const activeParallelCtx = getParallelCtx();
      const transNameMatch = clause.match(/(?:[Đđ]ường thẳng|[Cc]át tuyến)\s+([a-z](?:'?[a-z]'?|[₀₁₂₃₄₅₆₇₈₉0-9]|')?)\s+cắt/);
      const line1: string = cutThreeRespectively
        ? cutThreeRespectively[1]
        : activeParallelCtx?.line1 ?? (cutSeparately ? cutSeparately[1] : cutRespectively![1]);
      const line2: string = cutThreeRespectively
        ? cutThreeRespectively[2]
        : activeParallelCtx?.line2 ?? (cutSeparately ? cutSeparately[3] : cutRespectively![2]);
      const line3: string | undefined = cutThreeRespectively ? cutThreeRespectively[3] : activeParallelCtx?.line3;
      const p1: string = cutThreeRespectively
        ? cutThreeRespectively[4]
        : cutSeparately
        ? cutSeparately[2]
        : cutRespectively![3];
      const p2: string = cutThreeRespectively
        ? cutThreeRespectively[5]
        : cutSeparately
        ? cutSeparately[4]
        : cutRespectively![4];
      const p3: string | undefined = cutThreeRespectively ? cutThreeRespectively[6] : undefined;
      const transversal: string = transNameMatch ? transNameMatch[1] : line3 ? 'd' : 'c';
      const meas = extractAngleMeasurements(clause);
      const lineAngleMatch = clause.match(
        /góc\s+(?:tạo\s+bởi|giữa)\s+(?:đường\s+thẳng\s+)?([a-z](?:'?[a-z]'?|[₀₁₂₃₄₅₆₇₈₉0-9]|')?)\s+và\s+(?:đường\s+thẳng\s+)?([a-z](?:'?[a-z]'?|[₀₁₂₃₄₅₆₇₈₉0-9]|')?)\s*(?:=|bằng|có\s+số\s+đo(?:\s+bằng)?)\s*(\d+(?:\.\d+)?)\s*°/i
      );

      parallelCtx = { line1, line2, line3, transversal, p1, p2, p3 };

      if (meas.length > 0 || lineAngleMatch) {
        const angleLabel = meas.length > 0 ? meas[0].label : formatAngleHat(`${p1}₁`);
        const degrees = meas.length > 0 ? meas[0].degrees : parseFloat(lineAngleMatch![3]);
        const allAngles = extractAngleTokens(clause);
        const partnerLabel = allAngles.find((t) => t !== angleLabel) || formatAngleHat(`${p2}₁`);
        addStep({
          originalSentence: partLabel ? `${partLabel}) ${clause}` : clause,
          commandType: 'PARALLEL_TRANSVERSAL',
          geogebraCode: `SongSongCatTuyen(${line1}, ${line2}${line3 ? `, ${line3}` : ''}, ${transversal}, ${p1}, ${p2}${p3 ? `, ${p3}` : ''}, ${angleLabel}=${degrees}°)`,
          params: { line1, line2, line3, transversal, p1, p2, p3, angleLabel, partnerLabel, degrees, partLabel },
          pedagogicalNote: line3 && p3
            ? `Kẻ cát tuyến ${transversal} cắt ba đường thẳng song song ${line1}, ${line2}, ${line3} lần lượt tại ${p1}, ${p2}, ${p3} sao cho góc giữa ${transversal} và ${line1} bằng ${degrees}°.`
            : `Vẽ hai đường thẳng song song ${line1} // ${line2}, kẻ cát tuyến ${transversal} cắt ${line1} tại ${p1}, cắt ${line2} tại ${p2} sao cho ${angleLabel} = ${degrees}°.`,
          gtItem: line3 && p3
            ? `${line1} // ${line2} // ${line3}; ${transversal} ∩ (${line1}, ${line2}, ${line3}) = {${p1}, ${p2}, ${p3}}; ${angleLabel} = ${degrees}°`
            : `${line1} // ${line2}; ${transversal} ∩ ${line1} = {${p1}}, ${transversal} ∩ ${line2} = {${p2}}; ${angleLabel} = ${degrees}°`,
        });
      } else {
        addStep({
          originalSentence: partLabel ? `${partLabel}) ${clause}` : clause,
          commandType: 'TRANSVERSAL',
          geogebraCode: `CatTuyen(${transversal}, ${line1}, ${line2}${line3 ? `, ${line3}` : ''}, ${p1}, ${p2}${p3 ? `, ${p3}` : ''})`,
          params: { line1, line2, line3, transversal, p1, p2, p3, partLabel },
          pedagogicalNote: line3 && p3
            ? `Kẻ cát tuyến ${transversal} cắt các đường thẳng ${line1}, ${line2}, ${line3} lần lượt tại ${p1}, ${p2}, ${p3}.`
            : `Kẻ cát tuyến ${transversal} cắt đường thẳng ${line1} tại giao điểm ${p1} và cắt đường thẳng ${line2} tại giao điểm ${p2}.`,
          gtItem: line3 && p3
            ? `${transversal} ∩ (${line1}, ${line2}, ${line3}) = {${p1}, ${p2}, ${p3}}`
            : `${transversal} ∩ ${line1} = {${p1}}; ${transversal} ∩ ${line2} = {${p2}}`,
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

    // 2C-1b. FOLLOW-UP ANGLE ON ADJACENT SUPPLEMENTARY ANGLES ("Biết xÔy = 120°")
    if (angleMeasurements.length > 0 && adjacentSuppCtx && !/(?:△|tam giác)/i.test(clause)) {
      const m = angleMeasurements[0];
      const stripped = stripHat(m.raw);
      if (stripped.length >= 3 && stripped.includes(adjacentSuppCtx.vertex)) {
        const vIdx = stripped.indexOf(adjacentSuppCtx.vertex);
        const rA = stripped.slice(0, vIdx);
        const rB = stripped.slice(vIdx + 1);
        const prevStep = steps[adjacentSuppCtx.stepIndex - 1];
        if (prevStep && prevStep.commandType === 'ADJACENT_SUPPLEMENTARY_ANGLES') {
          const setM = [rA, rB];
          if (setM.includes(adjacentSuppCtx.ray1) && setM.includes(adjacentSuppCtx.sharedRay)) {
            prevStep.params.deg1 = m.degrees;
            prevStep.params.exactLabel = true;
            prevStep.params.explicitRay = 'first';
            prevStep.gtItem = `${prevStep.gtItem}; ${m.label} = ${m.degrees}°`;
            continue;
          } else if (setM.includes(adjacentSuppCtx.ray2) && setM.includes(adjacentSuppCtx.sharedRay)) {
            prevStep.params.deg1 = 180 - m.degrees;
            prevStep.params.exactLabel = true;
            prevStep.params.explicitRay = 'second';
            prevStep.gtItem = `${prevStep.gtItem}; ${m.label} = ${m.degrees}°`;
            continue;
          }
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

    // 2C-3. FOLLOW-UP TRIANGLE PROPERTIES ("Biết AB = 3cm, AC = 4cm, BC = 5cm" / "Biết AB = AC" / "có B̂ = Ĉ")
    if (
      !/(?:△|tam\s+giác)/i.test(clause) &&
      steps.length > 0 &&
      !/\b(?:lấy|kẻ|vẽ|dựng|nối|cắt|trung điểm|trung trực|phân giác|vuông góc|song song|tia đối|kéo dài)\b/i.test(lower)
    ) {
      const prevTri = [...steps]
        .reverse()
        .find((s) =>
          ['TRIANGLE', 'ISOSCELES_TRIANGLE', 'RIGHT_TRIANGLE', 'ANGLE_TRIANGLE'].includes(s.commandType)
        );
      if (prevTri) {
        const followSides: Record<string, number> = {};
        for (const sm of clause.matchAll(/\b([A-Z]{2})\s*=\s*(\d+(?:\.\d+)?)\s*cm\b/gi)) {
          const seg = sm[1].toUpperCase();
          if (knownTriangle.includes(seg[0]) && knownTriangle.includes(seg[1])) {
            followSides[seg] = parseFloat(sm[2]);
          }
        }
        if (Object.keys(followSides).length > 0) {
          prevTri.params.sideLengths = { ...(prevTri.params.sideLengths || {}), ...followSides };
          const info = Object.entries(followSides)
            .map(([k, v]) => `${k} = ${v}cm`)
            .join(', ');
          prevTri.gtItem = prevTri.gtItem ? `${prevTri.gtItem}; ${info}` : info;
          const triVerts = Array.isArray(prevTri.params.vertices) ? (prevTri.params.vertices as string[]) : knownTriangle;
          const warn = validateTriangleSides(triVerts, prevTri.params.sideLengths);
          if (warn) {
            validationWarning = warn;
            prevTri.params.triangleInequalityError = true;
            prevTri.params.validationWarning = warn;
            prevTri.pedagogicalNote = `⚠️ Cảnh báo: ${warn}`;
            prevTri.gtItem = `⚠️ Không thỏa mãn bất đẳng thức tam giác (${info})`;
          }
          continue;
        }
        const followEq2 = clause.match(/^\s*(?:biết|có|với)?\s*\b([A-Z]{2})\s*=\s*([A-Z]{2})\b/i);
        if (followEq2) {
          const s1 = followEq2[1];
          const s2 = followEq2[2];
          const shared = s1.split('').find((ch) => s2.includes(ch) && knownTriangle.includes(ch));
          if (shared && s1 !== s2 && knownTriangle.includes(s1[0]) && knownTriangle.includes(s1[1]) && knownTriangle.includes(s2[0]) && knownTriangle.includes(s2[1])) {
            if (prevTri.commandType === 'TRIANGLE') {
              prevTri.commandType = 'ISOSCELES_TRIANGLE';
              prevTri.params = { ...prevTri.params, apex: shared };
            } else if (prevTri.commandType === 'RIGHT_TRIANGLE' && prevTri.params.rightAt === shared) {
              prevTri.params.isosceles = true;
            }
            prevTri.gtItem = prevTri.gtItem ? `${prevTri.gtItem} (${s1} = ${s2})` : `${s1} = ${s2}`;
            continue;
          }
        }
      }
    }

    // 2D. EXTERNAL / INTERNAL TRIANGLE BUILT ON A SIDE ("Vẽ ra phía ngoài △ABC tam giác đều ABD" / "Dựng ở phía ngoài △ABC tam giác vuông cân: △ABE")
    const extTriMatch =
      clause.match(
        /(?:(?:vẽ|dựng|kẻ)\s+)?(?:(?:về|ra|ở)\s+)?(?:phía|bên)\s+(ngoài|trong)\s+(?:△|tam giác)\s*([A-Z])([A-Z])([A-Z]).*?(?:△|tam giác)\s+(đều|vuông cân)(?:\s*(?:\(\s*(?:vuông(?:\s+cân)?\s+)?(?:tại|ở|đỉnh)\s+([A-Z])\s*\)|(?:vuông(?:\s+cân)?\s+)?(?:tại|ở|đỉnh)\s+([A-Z])))?(?:\s*(?:là|:))?\s*(?:(?:△|tam giác)\s*)?([A-Z])([A-Z])([A-Z])(?:\s*(?:\(\s*(?:vuông(?:\s+cân)?\s+)?(?:tại|ở|đỉnh)\s+([A-Z])\s*\)|(?:vuông(?:\s+cân)?\s+)?(?:tại|ở|đỉnh)\s+([A-Z])))?/i
      ) ||
      clause.match(
        /^(?:ở\s+)?(?:phía|bên)\s+(ngoài|trong)\s+(?:△|tam giác)\s*([A-Z])([A-Z])([A-Z])\s*(?:,|\s)?(?:vẽ|dựng|kẻ)\s+(?:△|tam giác)\s+(đều|vuông cân)(?:\s*(?:\(\s*(?:vuông(?:\s+cân)?\s+)?(?:tại|ở|đỉnh)\s+([A-Z])\s*\)|(?:vuông(?:\s+cân)?\s+)?(?:tại|ở|đỉnh)\s+([A-Z])))?(?:\s*(?:là|:))?\s*(?:(?:△|tam giác)\s*)?([A-Z])([A-Z])([A-Z])(?:\s*(?:\(\s*(?:vuông(?:\s+cân)?\s+)?(?:tại|ở|đỉnh)\s+([A-Z])\s*\)|(?:vuông(?:\s+cân)?\s+)?(?:tại|ở|đỉnh)\s+([A-Z])))?/i
      );
    if (extTriMatch) {
      const outward = extTriMatch[1].toLowerCase() === 'ngoài';
      const refTri = [extTriMatch[2], extTriMatch[3], extTriMatch[4]];
      const kind = /đều/i.test(extTriMatch[5]) ? 'equilateral' : 'right_isosceles';
      const explicitRightAt = extTriMatch[6] || extTriMatch[7] || extTriMatch[11] || extTriMatch[12];
      const newTri = [extTriMatch[8], extTriMatch[9], extTriMatch[10]];

      const shared = newTri.filter((v) => refTri.includes(v));
      const newPoint = newTri.find((v) => !refTri.includes(v)) || newTri[2];
      const baseP1 = shared[0] || refTri[0];
      const baseP2 = shared[1] || refTri[1];
      const refOpposite = refTri.find((v) => v !== baseP1 && v !== baseP2) || refTri[2];
      const defaultRightAt = shared.includes(refTri[0]) ? refTri[0] : baseP1;
      const rightAt = kind === 'right_isosceles' ? explicitRightAt || defaultRightAt : undefined;

      addStep({
        originalSentence: partLabel ? `${partLabel}) ${clause}` : clause,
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
          partLabel,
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

    // 2E. CONCURRENCY CENTERS OF A TRIANGLE (Centroid, Orthocenter, Circumcenter, Incenter)
    const centroidMatch =
      clause.match(
        /(?:gọi|cho|lấy|vẽ)?\s*([A-Z])\s+là\s+trọng\s+tâm(?:\s+của)?(?:\s+(?:△|tam\s+giác)\s*([A-Z])([A-Z])([A-Z]))?/i
      ) ||
      clause.match(
        /(?:(?:các\s+)?đường\s+thẳng\s+chứa\s+)?(?:ba|3|hai|2|các)?\s*(?:đường\s+)?trung\s+tuyến(?:\s+của\s+(?:△|tam\s+giác)\s*([A-Z])([A-Z])([A-Z]))?\s+(?:cắt\s+nhau|giao\s+nhau|đồng\s+quy)\s+tại\s+(?:trọng\s+tâm\s+|điểm\s+)?([A-Z])\b/i
      ) ||
      clause.match(
        /(?:gọi|cho|lấy|vẽ)?\s*([A-Z])\s+là\s+giao\s+điểm\s+(?:của\s+)?(?:(?:các\s+)?đường\s+thẳng\s+chứa\s+)?(?:ba|3|hai|2|các)?\s*(?:đường\s+)?trung\s+tuyến(?!\s+[A-Z]{2}\b)(?:\s+của\s+(?:△|tam\s+giác)\s*([A-Z])([A-Z])([A-Z]))?/i
      );
    if (centroidMatch) {
      const isSecondForm = /cắt\s+nhau|giao\s+nhau|đồng\s+quy/i.test(centroidMatch[0]);
      const pt = isSecondForm ? centroidMatch[4] : centroidMatch[1];
      const verts = isSecondForm
        ? centroidMatch[1]
          ? [centroidMatch[1], centroidMatch[2], centroidMatch[3]]
          : knownTriangle
        : centroidMatch[2]
        ? [centroidMatch[2], centroidMatch[3], centroidMatch[4]]
        : knownTriangle;
      const [A, B, C] = verts;
      const existingMeds = constructedMedians.filter(([v, f]) => verts.includes(v) && !/^_m_/.test(f));
      if (existingMeds.length >= 2) {
        const [m1, m2, m3] = existingMeds.slice(-3);
        addStep({
          originalSentence: partLabel ? `${partLabel}) ${clause}` : clause,
          commandType: 'INTERSECTION',
          geogebraCode: `TrongTam(${pt}, ${verts.join('')})`,
          params: {
            point: pt,
            line1P1: m1[0],
            line1P2: m1[1],
            line2P1: m2[0],
            line2P2: m2[1],
            ...(m3 ? { line3P1: m3[0], line3P2: m3[1] } : {}),
            partLabel,
          },
          pedagogicalNote: `Xác định trọng tâm ${pt} là giao điểm các đường trung tuyến đã dựng của △${verts.join('')}.`,
          gtItem: `${pt} là trọng tâm △${verts.join('')}`,
        });
      } else {
        const m1 = `_m_${pt}_1`;
        const m2 = `_m_${pt}_2`;
        addStep({
          originalSentence: partLabel ? `${partLabel}) ${clause}` : clause,
          commandType: 'MEDIAN',
          geogebraCode: `TrungTuyen(${C}, ${m1}, ${A}, ${B})`,
          params: { vertex: C, point: m1, p1: A, p2: B, partLabel },
          pedagogicalNote: `Xác định trung điểm cạnh ${A}${B} và kẻ đường trung tuyến từ ${C}.`,
        });
        addStep({
          originalSentence: partLabel ? `${partLabel}) ${clause}` : clause,
          commandType: 'MEDIAN',
          geogebraCode: `TrungTuyen(${B}, ${m2}, ${A}, ${C})`,
          params: { vertex: B, point: m2, p1: A, p2: C, partLabel },
          pedagogicalNote: `Xác định trung điểm cạnh ${A}${C} và kẻ đường trung tuyến từ ${B}.`,
        });
        addStep({
          originalSentence: partLabel ? `${partLabel}) ${clause}` : clause,
          commandType: 'INTERSECTION',
          geogebraCode: `TrongTam(${pt}, ${verts.join('')})`,
          params: { point: pt, line1P1: C, line1P2: m1, line2P1: B, line2P2: m2, partLabel },
          pedagogicalNote: `Trọng tâm ${pt} là giao điểm ba đường trung tuyến của △${verts.join('')}.`,
          gtItem: `${pt} là trọng tâm △${verts.join('')}`,
        });
      }
      continue;
    }

    const orthoMatch =
      clause.match(
        /(?:gọi|cho|lấy|vẽ)?\s*([A-Z])\s+là\s+trực\s+tâm(?:\s+của)?(?:\s+(?:△|tam\s+giác)\s*([A-Z])([A-Z])([A-Z]))?/i
      ) ||
      clause.match(
        /(?:(?:các\s+)?đường\s+thẳng\s+chứa\s+)?(?:ba|3|hai|2|các)?\s*đường\s+cao(?:\s+của\s+(?:△|tam\s+giác)\s*([A-Z])([A-Z])([A-Z]))?\s+(?:cắt\s+nhau|giao\s+nhau|đồng\s+quy)\s+tại\s+(?:trực\s+tâm\s+|điểm\s+)?([A-Z])\b/i
      ) ||
      clause.match(
        /(?:gọi|cho|lấy|vẽ)?\s*([A-Z])\s+là\s+giao\s+điểm\s+(?:của\s+)?(?:(?:các\s+)?đường\s+thẳng\s+chứa\s+)?(?:ba|3|hai|2|các)?\s*đường\s+cao(?!\s+[A-Z]{2}\b)(?:\s+của\s+(?:△|tam\s+giác)\s*([A-Z])([A-Z])([A-Z]))?/i
      );
    if (orthoMatch) {
      const isSecondForm = /cắt\s+nhau|giao\s+nhau|đồng\s+quy/i.test(orthoMatch[0]);
      const pt = isSecondForm ? orthoMatch[4] : orthoMatch[1];
      const verts = isSecondForm
        ? orthoMatch[1]
          ? [orthoMatch[1], orthoMatch[2], orthoMatch[3]]
          : knownTriangle
        : orthoMatch[2]
        ? [orthoMatch[2], orthoMatch[3], orthoMatch[4]]
        : knownTriangle;
      const [A, B, C] = verts;
      const existingAlts = constructedAltitudes.filter(([f, t]) => verts.includes(f) && !/^_(?:h|perp)_/.test(t));
      if (existingAlts.length >= 2) {
        const [a1, a2, a3] = existingAlts.slice(-3);
        addStep({
          originalSentence: partLabel ? `${partLabel}) ${clause}` : clause,
          commandType: 'INTERSECTION',
          geogebraCode: `TrucTam(${pt}, ${verts.join('')})`,
          params: {
            point: pt,
            line1P1: a1[0],
            line1P2: a1[1],
            line2P1: a2[0],
            line2P2: a2[1],
            ...(a3 ? { line3P1: a3[0], line3P2: a3[1] } : {}),
            partLabel,
          },
          pedagogicalNote: `Kéo dài các đường cao đã vẽ cắt nhau tại trực tâm ${pt} của △${verts.join('')}.`,
          gtItem: `${pt} là trực tâm △${verts.join('')}`,
        });
      } else {
        const h1 = `_h_${pt}_1`;
        const h2 = `_h_${pt}_2`;
        const h3 = `_h_${pt}_3`;
        addStep({
          originalSentence: partLabel ? `${partLabel}) ${clause}` : clause,
          commandType: 'PERPENDICULAR',
          geogebraCode: `DuongCao(${B}, ${A}, ${C})`,
          params: { foot: h1, from: B, lineP1: A, lineP2: C, partLabel },
          pedagogicalNote: `Kẻ đường cao thứ nhất từ đỉnh ${B} vuông góc với ${A}${C}.`,
        });
        addStep({
          originalSentence: partLabel ? `${partLabel}) ${clause}` : clause,
          commandType: 'PERPENDICULAR',
          geogebraCode: `DuongCao(${C}, ${A}, ${B})`,
          params: { foot: h2, from: C, lineP1: A, lineP2: B, partLabel },
          pedagogicalNote: `Kẻ đường cao thứ hai từ đỉnh ${C} vuông góc với ${A}${B}.`,
        });
        addStep({
          originalSentence: partLabel ? `${partLabel}) ${clause}` : clause,
          commandType: 'PERPENDICULAR',
          geogebraCode: `DuongCao(${A}, ${B}, ${C})`,
          params: { foot: h3, from: A, lineP1: B, lineP2: C, partLabel },
          pedagogicalNote: `Kẻ đường cao thứ ba từ đỉnh ${A} vuông góc với ${B}${C}.`,
        });
        addStep({
          originalSentence: partLabel ? `${partLabel}) ${clause}` : clause,
          commandType: 'INTERSECTION',
          geogebraCode: `TrucTam(${pt}, ${verts.join('')})`,
          params: { point: pt, line1P1: B, line1P2: h1, line2P1: C, line2P2: h2, line3P1: A, line3P2: h3, partLabel },
          pedagogicalNote: `Trực tâm ${pt} là giao điểm ba đường cao (hoặc các đường thẳng chứa ba đường cao) của △${verts.join('')}.`,
          gtItem: `${pt} là trực tâm △${verts.join('')}`,
        });
      }
      continue;
    }

    const circumCenterMatch =
      clause.match(
        /(?:gọi|cho|lấy|vẽ)?\s*([A-Z])\s+là\s+(?:tâm\s+(?:đường\s+tròn\s+)?ngoại\s+tiếp|giao\s+điểm\s+(?:của\s+)?(?:(?:các\s+)?đường\s+thẳng\s+chứa\s+)?(?:ba|3|hai|2|các)?\s*đường\s+trung\s+trực)(?!\s+(?:của\s+)?(?:cạnh|đoạn(?:\s+thẳng)?\s+)?[A-Z]{2}\b)(?:\s+của)?(?:\s+(?:△|tam\s+giác)\s*([A-Z])([A-Z])([A-Z]))?/i
      ) ||
      clause.match(
        /(?:(?:các\s+)?đường\s+thẳng\s+chứa\s+)?(?:ba|3|hai|2|các)\s*đường\s+trung\s+trực(?:\s+của\s+(?:△|tam\s+giác)\s*([A-Z])([A-Z])([A-Z]))?\s+(?:cắt\s+nhau|giao\s+nhau|đồng\s+quy)\s+tại\s+(?:điểm\s+|tâm(?:\s+(?:đường\s+tròn\s+)?ngoại\s+tiếp)?\s+)?([A-Z])\b/i
      );
    if (circumCenterMatch) {
      const isSecondForm = /cắt\s+nhau|giao\s+nhau|đồng\s+quy/i.test(circumCenterMatch[0]);
      const pt = isSecondForm ? circumCenterMatch[4] : circumCenterMatch[1];
      const verts = isSecondForm
        ? circumCenterMatch[1]
          ? [circumCenterMatch[1], circumCenterMatch[2], circumCenterMatch[3]]
          : knownTriangle
        : circumCenterMatch[2]
        ? [circumCenterMatch[2], circumCenterMatch[3], circumCenterMatch[4]]
        : knownTriangle;
      const [A, B, C] = verts;
      addStep({
        originalSentence: partLabel ? `${partLabel}) ${clause}` : clause,
        commandType: 'PERP_BISECTOR_INTERSECTION',
        geogebraCode: `TamNgoaiTiep(${pt}, ${verts.join('')})`,
        params: { point: pt, seg1P1: A, seg1P2: B, seg2P1: A, seg2P2: C, partLabel },
        pedagogicalNote: `Dựng đường trung trực của ${A}${B} và ${A}${C} cắt nhau tại ${pt} (tâm đường tròn ngoại tiếp △${verts.join('')}).`,
        gtItem: `${pt} là tâm ngoại tiếp △${verts.join('')}`,
      });
      if (/đường\s+tròn\s+ngoại\s+tiếp/i.test(lower)) {
        addStep({
          originalSentence: `Đường tròn (${pt}; ${pt}${A})`,
          commandType: 'CIRCLE',
          geogebraCode: `DuongTron(${pt}, ${pt}${A})`,
          params: { center: pt, radiusSeg: `${pt}${A}` },
          pedagogicalNote: `Quay đường tròn tâm ${pt} bán kính ${pt}${A} đi qua ba đỉnh ${A}, ${B}, ${C}.`,
        });
      }
      continue;
    }

    const inCenterMatch =
      clause.match(
        /(?:gọi|cho|lấy|vẽ)?\s*([A-Z])\s+là\s+(?:tâm\s+(?:đường\s+tròn\s+)?nội\s+tiếp|giao\s+điểm\s+(?:của\s+)?(?:(?:các\s+)?(?:đường|tia)\s+thẳng\s+chứa\s+)?(?:ba|3|hai|2|các)?\s*(?:đường|tia)\s+phân\s+giác(?:\s+trong)?)(?!\s+(?:của\s+)?(?:góc\s+)?[A-Z]{1,3}\b|\s+[A-Z]{2}\b)(?:\s+của)?(?:\s+(?:△|tam\s+giác)\s*([A-Z])([A-Z])([A-Z]))?/i
      ) ||
      clause.match(
        /(?:ba|3|các)\s+(?:đường|tia)\s+phân\s+giác(?:\s+trong)?(?:\s+của\s+(?:△|tam\s+giác)\s*([A-Z])([A-Z])([A-Z]))?\s+(?:cắt\s+nhau|giao\s+nhau|đồng\s+quy)\s+tại\s+(?:điểm\s+|tâm(?:\s+(?:đường\s+tròn\s+)?nội\s+tiếp)?\s+)?([A-Z])\b/i
      );
    if (inCenterMatch) {
      const isSecondForm = /cắt\s+nhau|giao\s+nhau|đồng\s+quy/i.test(inCenterMatch[0]);
      const pt = isSecondForm ? inCenterMatch[4] : inCenterMatch[1];
      const verts = isSecondForm
        ? inCenterMatch[1]
          ? [inCenterMatch[1], inCenterMatch[2], inCenterMatch[3]]
          : knownTriangle
        : inCenterMatch[2]
        ? [inCenterMatch[2], inCenterMatch[3], inCenterMatch[4]]
        : knownTriangle;
      const [A, B, C] = verts;
      const existingBis = constructedBisectors.filter(([v]) => verts.includes(v));
      if (existingBis.length >= 2) {
        const [b1, b2, b3] = existingBis.slice(-3);
        addStep({
          originalSentence: partLabel ? `${partLabel}) ${clause}` : clause,
          commandType: 'INTERSECTION',
          geogebraCode: `TamNoiTiep(${pt}, ${verts.join('')})`,
          params: {
            point: pt,
            line1P1: b1[0],
            line1P2: b1[1],
            line2P1: b2[0],
            line2P2: b2[1],
            ...(b3 ? { line3P1: b3[0], line3P2: b3[1] } : {}),
            partLabel,
          },
          pedagogicalNote: `Xác định giao điểm ${pt} của các đường phân giác đã dựng của △${verts.join('')}.`,
          gtItem: `${pt} là tâm nội tiếp △${verts.join('')}`,
        });
      } else {
        addStep({
          originalSentence: partLabel ? `${partLabel}) ${clause}` : clause,
          commandType: 'BISECTOR_INTERSECTION',
          geogebraCode: `TamNoiTiep(${pt}, ${verts.join('')})`,
          params: { point: pt, ray1a: A, vertex1: B, ray1b: C, ray2a: A, vertex2: C, ray2b: B, partLabel },
          pedagogicalNote: `Kẻ hai tia phân giác từ đỉnh ${B} và ${C} cắt nhau tại ${pt} (giao điểm 3 đường phân giác của △${verts.join('')}).`,
          gtItem: `${pt} là tâm nội tiếp △${verts.join('')}`,
        });
      }
      continue;
    }

    // 3. TRIANGLES (Equilateral, Right, Isosceles [including AB=AC], SSS sides, Angle-specified, General/Acute/Obtuse)
    const triMatch =
      !/phân giác|trung tuyến|trung trực|đường cao|trọng tâm|trực tâm|ngoại tiếp|nội tiếp|nằm trong|phía\s+(?:ngoài|trong)|bên\s+(?:ngoài|trong)/i.test(
        lower
      )
        ? clause.match(
            /(?:△|tam giác)\s*(?:(nhọn|tù|đều|vuông\s+cân|vuông|cân)\s+)?(?:(?:tại|ở)\s+([A-Z])\s+(?:là\s+)?)?([A-Z])([A-Z])([A-Z])(?![A-Za-zÀ-ỹ])/i
          )
        : null;
    if (triMatch) {
      const preKind = triMatch[1]?.toLowerCase();
      const preAt = triMatch[2];
      const vertices = [triMatch[3], triMatch[4], triMatch[5]];
      knownTriangle = vertices;
      hasTriangle = true;
      const triName = vertices.join('');

      const angleMap: Record<string, number> = {};
      angleMeasurements.forEach((m) => {
        if (vertices.includes(m.vertex)) {
          angleMap[m.vertex] = m.degrees;
        }
      });

      // Check implicit "góc A vuông" or "Â = 1v" -> 90°
      const wordRightVert = clause.match(/(?:góc\s+)([A-Z])\s+vuông\b/i);
      if (wordRightVert && vertices.includes(wordRightVert[1])) {
        angleMap[wordRightVert[1]] = 90;
      }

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

      // Also check equal base angles "B̂ = Ĉ" -> apex is remaining vertex A
      if (!implicitApex) {
        const eqAngMatch = stripAngleHats(clause).match(/\b([A-Z])\s*=\s*([A-Z])\b(?!\s*=)/);
        if (eqAngMatch && vertices.includes(eqAngMatch[1]) && vertices.includes(eqAngMatch[2]) && eqAngMatch[1] !== eqAngMatch[2]) {
          implicitApex = vertices.find((v) => v !== eqAngMatch[1] && v !== eqAngMatch[2]) || null;
        }
      }

      // Check implicit right angle e.g. "có Â = 90°"
      const rightAngleVertex = Object.entries(angleMap).find(([, deg]) => deg === 90)?.[0];
      const sharedMeta = getSharedTriangleMeta(vertices, lower);

      if (preKind === 'đều' || /(?<![a-zà-ỹ])đều(?![a-zà-ỹ])/i.test(lower) || eq3) {
        builtTriangles.push(vertices);
        addStep({
          originalSentence: clause,
          commandType: 'EQUILATERAL_TRIANGLE',
          geogebraCode: `TamGiacDeu(${vertices.join(', ')})`,
          params: { vertices, ...sharedMeta },
          pedagogicalNote: `Vẽ cạnh đáy ${vertices[1]}${vertices[2]}, dùng compa mở khẩu độ bằng ${vertices[1]}${vertices[2]} quay hai cung tròn tâm ${vertices[1]} và ${vertices[2]} cắt nhau tại ${vertices[0]} để được △${triName} đều.`,
          gtItem: `△${triName} đều (${vertices[0]}${vertices[1]} = ${vertices[1]}${vertices[2]} = ${vertices[2]}${vertices[0]})`,
        });
        continue;
      }

      const rightMatch = clause.match(/vuông(?:\s+cân)?\s+(?:tại|ở)\s+([A-Z])/i);
      const isBareRight = /\bvuông\b/i.test(lower) && !/vuông\s+góc/i.test(lower);
      if (rightMatch || rightAngleVertex || preKind?.startsWith('vuông') || isBareRight) {
        const rightAt = rightMatch?.[1] || preAt || rightAngleVertex || vertices[0];
        const isRightIso = /vuông\s+cân/i.test(lower) || preKind === 'vuông cân' || implicitApex === rightAt;
        const [v1, v2] = getOtherVertices(vertices, rightAt);
        const extraDeg = Object.entries(angleMap)
          .filter(([k]) => k !== rightAt)
          .map(([k, v]) => `, ${formatAngleHat(k)} = ${v}°`)
          .join('');
        const warn = validateTriangleSides(vertices, sideLengths);
        if (warn) validationWarning = warn;
        builtTriangles.push(vertices);
        addStep({
          originalSentence: clause,
          commandType: 'RIGHT_TRIANGLE',
          geogebraCode: `TamGiacVuong(${vertices.join(', ')}, vuongTai=${rightAt}${extraDeg})`,
          params: {
            vertices,
            rightAt,
            isosceles: isRightIso,
            angles: angleMap,
            sideLengths,
            sideOrder,
            ...sharedMeta,
            ...(warn ? { triangleInequalityError: true, validationWarning: warn } : {}),
          },
          pedagogicalNote: warn
            ? `⚠️ Cảnh báo: ${warn}`
            : `Dùng êke vẽ góc vuông tại đỉnh ${rightAt} (${formatAngleHat(rightAt)} = 90°), xác định hai đỉnh ${v1}, ${v2} trên hai cạnh góc vuông rồi nối cạnh huyền ${v1}${v2}.`,
          gtItem: warn
            ? `⚠️ Không thỏa mãn bất đẳng thức tam giác`
            : `△${triName} ${isRightIso ? 'vuông cân' : 'vuông'} tại ${rightAt} (${formatAngleHat(rightAt)} = 90°${extraDeg}${sideOrder ? `, ${sideOrder.shorter.join('')} < ${sideOrder.longer.join('')}` : ''})`,
        });
        continue;
      }

      const isoMatch = clause.match(/cân\s+(?:tại|ở)\s+([A-Z])/i);
      const isBareIso = /\bcân\b/i.test(lower);
      if (isoMatch || implicitApex || preKind === 'cân' || isBareIso) {
        const apex = isoMatch?.[1] || preAt || implicitApex || vertices[0];
        const [b, c] = getOtherVertices(vertices, apex);
        const extraDeg = Object.entries(angleMap)
          .map(([k, v]) => `, ${formatAngleHat(k)} = ${v}°`)
          .join('');
        const warn = validateTriangleSides(vertices, sideLengths);
        if (warn) validationWarning = warn;
        builtTriangles.push(vertices);
        addStep({
          originalSentence: clause,
          commandType: 'ISOSCELES_TRIANGLE',
          geogebraCode: `TamGiacCan(${vertices.join(', ')}, canTai=${apex}${extraDeg})`,
          params: {
            vertices,
            apex,
            angles: angleMap,
            sideLengths,
            ...sharedMeta,
            ...(warn ? { triangleInequalityError: true, validationWarning: warn } : {}),
          },
          pedagogicalNote: warn
            ? `⚠️ Cảnh báo: ${warn}`
            : `Vẽ cạnh đáy ${b}${c}, lấy đỉnh ${apex} nằm trên đường trung trực của ${b}${c} sao cho ${apex}${b} = ${apex}${c} và ký hiệu hai cạnh bên bằng nhau.`,
          gtItem: warn
            ? `⚠️ Không thỏa mãn bất đẳng thức tam giác`
            : `△${triName} cân tại ${apex} (${apex}${b} = ${apex}${c}${extraDeg})`,
        });
        continue;
      }

      if (Object.keys(angleMap).length >= 1) {
        const angleEntries = Object.entries(angleMap)
          .map(([k, v]) => `${formatAngleHat(k)} = ${v}°`)
          .join(', ');
        builtTriangles.push(vertices);
        addStep({
          originalSentence: clause,
          commandType: 'ANGLE_TRIANGLE',
          geogebraCode: `TamGiacGoc(${vertices.join(', ')}, ${angleEntries})`,
          params: { vertices, angles: angleMap, ...sharedMeta },
          pedagogicalNote: `Vẽ cạnh đáy rồi dùng thước đo góc dựng chính xác các góc ${angleEntries} và nối giao điểm tạo thành △${triName}.`,
          gtItem: `△${triName} có ${angleEntries}`,
        });
        continue;
      }

      const isAcute = preKind === 'nhọn' || /(?<![a-zà-ỹ])nhọn(?![a-zà-ỹ])/i.test(lower);
      const isObtuse = preKind === 'tù' || /(?<![a-zà-ỹ])tù(?![a-zà-ỹ])/i.test(lower);
      const obtuseAtMatch = isObtuse
        ? stripAngleHats(clause).match(/(?:góc\s+|∠\s*)?([A-Z])\s+tù(?![A-Za-zÀ-ỹ])/i) ||
          clause.match(/tù\s+(?:tại|ở)\s+([A-Z])(?![A-Za-zÀ-ỹ])/i)
        : null;
      const obtuseAt = obtuseAtMatch && vertices.includes(obtuseAtMatch[1]) ? obtuseAtMatch[1] : preAt;
      const triKind = isObtuse ? 'obtuse' : isAcute ? 'acute' : 'general';
      const sideInfo = Object.entries(sideLengths)
        .map(([k, v]) => `${k} = ${v}cm`)
        .join(', ');
      const orderInfo = sideOrder ? `${sideOrder.shorter.join('')} < ${sideOrder.longer.join('')}` : '';
      const triWarn = validateTriangleSides(vertices, sideLengths);
      if (triWarn) validationWarning = triWarn;
      builtTriangles.push(vertices);
      addStep({
        originalSentence: clause,
        commandType: 'TRIANGLE',
        geogebraCode: `TamGiac(${vertices.join(', ')}${sideInfo ? `, ${sideInfo}` : ''})`,
        params: {
          vertices,
          kind: triKind,
          obtuseAt,
          sideLengths,
          sideOrder,
          ...sharedMeta,
          ...(triWarn ? { triangleInequalityError: true, validationWarning: triWarn } : {}),
        },
        pedagogicalNote: triWarn
          ? `⚠️ Cảnh báo: ${triWarn}`
          : sideInfo
          ? `Dùng thước và compa dựng △${triName} thỏa mãn độ dài ${sideInfo}.`
          : isObtuse
          ? `Vẽ △${triName} có một góc tù. Bạn có thể kéo các đỉnh màu xanh để kiểm chứng tính tổng quát.`
          : isAcute
          ? `Vẽ △${triName} nhọn (cả 3 góc đều nhỏ hơn 90°). Bạn có thể kéo các đỉnh màu xanh để kiểm chứng tính tổng quát.`
          : `Vẽ △${triName} thường với 3 đỉnh tự do ${vertices.join(', ')}. Bạn có thể kéo thả trực tiếp các đỉnh để xem hình biến thiên.`,
        gtItem: triWarn
          ? `⚠️ Không thỏa mãn bất đẳng thức tam giác (${sideInfo})`
          : sideInfo
          ? `△${triName} có ${sideInfo}`
          : isObtuse
          ? `△${triName} tù${orderInfo ? ` (${orderInfo})` : ''}`
          : isAcute
          ? `△${triName} nhọn${orderInfo ? ` (${orderInfo})` : ''}`
          : `△${triName}${orderInfo ? ` (${orderInfo})` : ''}`,
      });
      continue;
    }

    // 4A. OPPOSITE RAY ("Trên tia đối của tia MA lấy D (sao cho MD = MA)", "Lấy Q thuộc tia đối của tia BC", or "Kéo dài AM một đoạn MD = MA")
    const oppRayPointFirst = clause.match(
      /(?:lấy|cho)\s+(?:điểm\s+)?([A-Z])\s+(?:trên|thuộc|nằm trên|∈)\s+tia đối\s+(?:của\s+)?(?:tia\s+)?([A-Z])([A-Za-z]'?)(?:.*?sao cho\s+([A-Z]{2})\s*=\s*(?:(\d+(?:\.\d+)?)\s*\*?\s*([A-Z]{2})|([A-Z]{2}|\d+(?:\.\d+)?\s*cm)))?/i
    );
    const oppRayMatch =
      !oppRayPointFirst
        ? clause.match(
            /tia đối\s+(?:của\s+)?(?:tia\s+)?([A-Z])([A-Za-z]'?).*?lấy\s+(?:điểm\s+)?([A-Z])(?:.*?sao cho\s+([A-Z]{2})\s*=\s*(?:(\d+(?:\.\d+)?)\s*\*?\s*([A-Z]{2})|([A-Z]{2}|\d+(?:\.\d+)?\s*cm)))?/i
          ) ||
          clause.match(
            /kéo dài\s+(?:đoạn\s+|cạnh\s+|trung tuyến\s+)?([A-Z])([A-Z]).*?(?:lấy\s+(?:điểm\s+)?([A-Z])|một đoạn\s+([A-Z])([A-Z])\s*=\s*(?:(\d+(?:\.\d+)?)\s*\*?\s*([A-Z]{2})|([A-Z]{2}|\d+(?:\.\d+)?\s*cm)))/i
          )
        : null;
    // 4B. SYMMETRIC MIDPOINT REFLECTION ("Lấy điểm D sao cho M là trung điểm của AD" / "Lấy D đối xứng với A qua M")
    const reflMatch =
      clause.match(
        /lấy\s+(?:điểm\s+)?([A-Z])\s+sao cho\s+([A-Z])\s+là\s+trung điểm\s+(?:của\s+)?(?:đoạn thẳng\s+)?([A-Z])([A-Z])/i
      ) ||
      clause.match(
        /(?:lấy|vẽ|gọi)?\s*(?:điểm\s+)?([A-Z])\s+(?:là\s+điểm\s+)?đối\s+xứng(?:\s+với|\s+của)\s+(?:điểm\s+)?([A-Z])\s+qua\s+(?:điểm\s+)?([A-Z])\b/i
      );

    if (reflMatch) {
      const isSym = /đối\s+xứng/i.test(reflMatch[0]);
      const point = reflMatch[1];
      const origin = isSym ? reflMatch[3] : reflMatch[2];
      const ref = isSym ? reflMatch[2] : reflMatch[3] === point ? reflMatch[4] : reflMatch[3];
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
      let mult: number | undefined;
      let isFreeOnRay = false;

      if (isExtend && oppRayMatch) {
        ref = oppRayMatch[1];
        origin = oppRayMatch[2];
        if (oppRayMatch[4] && oppRayMatch[5]) {
          point = oppRayMatch[4] === origin ? oppRayMatch[5] : oppRayMatch[4];
        }
        const multRaw = oppRayMatch[6];
        const multSeg = oppRayMatch[7];
        const eqRight = oppRayMatch[8];
        if (multRaw && multSeg) {
          mult = parseFloat(multRaw);
          equalP1 = multSeg[0];
          equalP2 = multSeg[1];
        } else if (eqRight) {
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
        const multRaw = oppRayPointFirst ? oppRayPointFirst[5] : oppRayMatch![5];
        const multSeg = oppRayPointFirst ? oppRayPointFirst[6] : oppRayMatch![6];
        const rhs = oppRayPointFirst ? oppRayPointFirst[7] : oppRayMatch![7];
        if (lhs && multRaw && multSeg) {
          mult = parseFloat(multRaw);
          equalP1 = multSeg[0];
          equalP2 = multSeg[1];
        } else if (lhs && rhs) {
          const otherSide = lhs.includes(point) ? rhs : lhs;
          if (/cm/i.test(otherSide)) lengthCm = parseFloat(otherSide);
          else if (otherSide.length === 2) {
            equalP1 = otherSide[0];
            equalP2 = otherSide[1];
          }
        } else {
          isFreeOnRay = true;
        }
      }

      const eqStr = lengthCm
        ? `${lengthCm}cm`
        : `${mult && mult !== 1 ? mult : ''}${equalP1 || ''}${equalP2 || ''}`;
      addStep({
        originalSentence: partLabel ? `${partLabel}) ${clause}` : clause,
        commandType: 'OPPOSITE_RAY_EQUAL',
        geogebraCode: isFreeOnRay
          ? `TiaDoi(${point}, ${origin}, ${ref})`
          : `TiaDoiBangDoan(${point}, ${origin}, ${ref}, bang=${eqStr})`,
        params: { point, origin, ref, equalP1, equalP2, lengthCm, mult, isFreeOnRay, partLabel },
        pedagogicalNote: isFreeOnRay
          ? `Kéo dài đoạn ${ref}${origin} qua ${origin} để tạo tia đối của tia ${origin}${ref}, lấy điểm ${point} nằm trên tia đối đó (bạn có thể kéo ${point} dọc theo tia).`
          : `Kéo dài đoạn ${ref}${origin} qua ${origin} để tạo tia đối của tia ${origin}${ref}, sau đó dùng compa đo đoạn ${eqStr} đặt từ ${origin} lấy điểm ${point}.`,
        gtItem: isFreeOnRay
          ? `${point} ∈ tia đối của tia ${origin}${ref}`
          : `${point} ∈ tia đối của tia ${origin}${ref}; ${origin}${point} = ${eqStr}`,
      });
      continue;
    }

    // 5A-0. POINT ON A NAMED LINE AT GIVEN DISTANCE OR FREE ("Trên d lấy điểm M sao cho IM = 4cm" / "Trên đường thẳng d lấy M" / "lấy điểm N thuộc đường thẳng b sao cho AM = BN")
    // Guard: NEVER match segment/ray targets like "thuộc cạnh AB", "thuộc AB", "trên tia MN" (case-sensitive uppercase target!)
    const isExplicitSegOrRayTarget =
      /(?:[Tt]rên|[Tt]huộc|[Nn]ằm\s+[Tt]rên|∈)\s+(?:(?:[Cc]ạnh|[Đđ]oạn(?:\s+[Tt]hẳng)?|[Tt]ia|[Đđ]ường(?:\s+[Tt]hẳng)?)\s+)?[A-Z][A-Za-z]'?(?![A-Za-zÀ-ỹ'])/.test(
        clause
      );
    const lineDistTail =
      "(?:\\s*\\(([^)]*)\\))?(?:.*?(?:sao cho|biết|với)\\s+(?:([A-Z]{2})\\s*([<>])\\s*([A-Z]{2})|([A-Z]{2})\\s*=\\s*(?:(\\d+(?:\\.\\d+)?)\\s*\\*?\\s*([A-Z]{2})|([A-Z]{2}|\\d+(?:\\.\\d+)?\\s*cm))))?";
    const onNamedLineMatch = !isExplicitSegOrRayTarget
      ? clause.match(
          new RegExp(
            `[Tt]rên\\s+(?:đường(?:\\s+thẳng|\\s+trung\\s+trực)?\\s+)?(?:\\(([a-z](?:'?[a-z]'?|[₀₁₂₃₄₅₆₇₈₉0-9]|')?)\\)|([a-z](?:'?[a-z]'?|[₀₁₂₃₄₅₆₇₈₉0-9]|')?))(?![A-Za-zÀ-ỹ0-9'])\\s+lấy\\s+(?:một\\s+)?(?:điểm\\s+)?([A-Z])(?![A-Za-zÀ-ỹ])${lineDistTail}`
          )
        ) ||
        clause.match(
          new RegExp(
            `(?:(?:[Ll]ấy|[Cc]ho|[Gg]ọi|[Xx]ác\\s+định)\\s+)?(?:một\\s+)?(?:điểm\\s+)?([A-Z])(?![A-Za-zÀ-ỹ])\\s+(?:trên|thuộc|nằm\\s+trên|∈)\\s+(?:đường(?:\\s+thẳng|\\s+trung\\s+trực)?\\s+)?(?:\\(([a-z](?:'?[a-z]'?|[₀₁₂₃₄₅₆₇₈₉0-9]|')?)\\)|([a-z](?:'?[a-z]'?|[₀₁₂₃₄₅₆₇₈₉0-9]|')?))(?![A-Za-zÀ-ỹ0-9'])${lineDistTail}`
          )
        )
      : null;
    if (onNamedLineMatch && !/trung điểm|phân giác|tia đối/i.test(lower)) {
      const isFirstForm = /^[Tt]rên/.test(onNamedLineMatch[0]);
      const lineName = isFirstForm
        ? onNamedLineMatch[1] || onNamedLineMatch[2]
        : onNamedLineMatch[2] || onNamedLineMatch[3];
      const point = isFirstForm ? onNamedLineMatch[3] : onNamedLineMatch[1];
      const parenNote = onNamedLineMatch[4] || '';
      const ineqLhs = onNamedLineMatch[5];
      const ineqOp = onNamedLineMatch[6];
      const ineqRhs = onNamedLineMatch[7];
      const lhs = onNamedLineMatch[8];
      const multRaw = onNamedLineMatch[9];
      const multSeg = onNamedLineMatch[10];
      const rhs = onNamedLineMatch[11];
      const isReservedWord = Boolean(lineName && /^(?:cạnh|tia|đoạn|đường|góc|hai|các|nửa|mặt)$/i.test(lineName));
      const lineKnown =
        !isReservedWord &&
        (Boolean(lineName && namedLines[lineName]) ||
          /đường\s+thẳng|đường\s+trung\s+trực|\([a-z]/i.test(onNamedLineMatch[0]) ||
          Boolean(lineName && lineName.length === 1));
      if (lineKnown && lineName && point && (!/trung trực\s+của/i.test(lower) || Boolean(namedLines[lineName]))) {
        let anchorPoint: string | undefined;
        let equalP1: string | undefined;
        let equalP2: string | undefined;
        let lengthCm: number | undefined;
        let mult: number | undefined;
        let isFreeOnLine = false;
        let distanceOrder: 'shorter' | 'longer' | undefined;
        const sideHint: 'positive' | 'negative' | undefined = parenNote.includes('[phía_dương]')
          ? 'positive'
          : parenNote.includes('[phía_âm]')
          ? 'negative'
          : undefined;

        if (ineqLhs && ineqOp && ineqRhs) {
          const common = ineqLhs.split('').find((ch) => ineqRhs.includes(ch));
          if (common) anchorPoint = common;
          const isLess = ineqOp === '<';
          if (ineqLhs.includes(point) && !ineqRhs.includes(point)) {
            distanceOrder = isLess ? 'shorter' : 'longer';
          } else if (ineqRhs.includes(point) && !ineqLhs.includes(point)) {
            distanceOrder = isLess ? 'longer' : 'shorter';
          }
          isFreeOnLine = true;
        } else if (lhs && multRaw && multSeg) {
          anchorPoint = lhs[0] === point ? lhs[1] : lhs[1] === point ? lhs[0] : undefined;
          mult = parseFloat(multRaw);
          equalP1 = multSeg[0];
          equalP2 = multSeg[1];
        } else if (lhs && rhs) {
          const newSeg = lhs.includes(point) ? lhs : rhs;
          const refSeg = lhs.includes(point) ? rhs : lhs;
          if (newSeg.length === 2 && newSeg.includes(point)) {
            anchorPoint = newSeg[0] === point ? newSeg[1] : newSeg[0];
          }
          if (/cm/i.test(refSeg)) {
            lengthCm = parseFloat(refSeg);
          } else if (refSeg.length === 2) {
            equalP1 = refSeg[0];
            equalP2 = refSeg[1];
          }
        } else {
          isFreeOnLine = true;
        }

        const defaultAnchor = namedLines[lineName]?.anchorPoint;
        const anchorDisp = anchorPoint || defaultAnchor || '';
        const eqStr = lengthCm
          ? `${lengthCm}cm`
          : `${mult && mult !== 1 ? mult : ''}${equalP1 || ''}${equalP2 || ''}`;
        let onLineIndex = 0;
        if (isFreeOnLine) {
          const lineKey = `_line_${lineName}`;
          onLineIndex = onSegmentCounts[lineKey] || 0;
          onSegmentCounts[lineKey] = onLineIndex + 1;
        }
        const cleanOrig = (partLabel ? `${partLabel}) ${clause}` : clause).replace(/\s*\[phía_(?:dương|âm)\]/g, '');
        addStep({
          originalSentence: cleanOrig,
          commandType: 'POINT_ON_LINE_DISTANCE',
          geogebraCode: isFreeOnLine
            ? `DiemTrenDuongThang(${point}, ${lineName}${distanceOrder ? `, ${distanceOrder}` : ''})`
            : `DiemTrenDuongThang(${point}, ${lineName}, ${anchorDisp}${point}=${eqStr})`,
          params: {
            point,
            lineName,
            anchorPoint,
            defaultAnchor,
            equalP1,
            equalP2,
            lengthCm,
            mult,
            isFreeOnLine,
            onLineIndex,
            distanceOrder,
            sideHint,
            partLabel,
          },
          pedagogicalNote: distanceOrder
            ? `Lấy điểm ${point} nằm trên đường thẳng ${lineName} thỏa mãn điều kiện khoảng cách (${ineqLhs} ${ineqOp} ${ineqRhs}).`
            : isFreeOnLine
            ? `Lấy điểm ${point} nằm trên đường thẳng ${lineName} (bạn có thể kéo ${point} trượt dọc theo ${lineName}).`
            : `Trên đường thẳng ${lineName}, đặt mũi compa tại ${anchorDisp || lineName} đo khoảng cách ${eqStr} để xác định vị trí điểm ${point}.`,
          gtItem: distanceOrder
            ? `${point} ∈ ${lineName}; ${ineqLhs} ${ineqOp} ${ineqRhs}`
            : isFreeOnLine
            ? `${point} ∈ ${lineName}`
            : `${point} ∈ ${lineName}; ${anchorDisp}${point} = ${eqStr}`,
        });
        continue;
      }
    }

    // 5A. POINT ON SEGMENT / RAY EQUAL TO SEGMENT OR LENGTH (supports rays Ox/Ox', multipliers AC = 2AB)
    const pointOnSegEqual = clause.match(
      /(?:trên\s+(?:(?:cạnh|đoạn thẳng|đoạn|tia|đường thẳng)\s+)?([A-Z])([A-Za-z]'?).*?lấy\s+(?:điểm\s+)?([A-Z])|(?:lấy|cho|xác\s+định)\s+(?:điểm\s+)?([A-Z])(?:\s*\([^)]*\))?\s+(?:trên|thuộc|nằm trên|∈)\s+(?:(?:cạnh|đoạn thẳng|đoạn|tia|đường thẳng)\s+)?([A-Z])([A-Za-z]'?)).*?(?:sao cho|với|biết)\s+([A-Z]{2})\s*=\s*(?:(\d+(?:\.\d+)?)\s*\*?\s*([A-Z]{2})|([A-Z]{2}|\d+(?:\.\d+)?\s*cm))/i
    );
    if (
      pointOnSegEqual &&
      !/trung điểm|phân giác/i.test(lower) &&
      /^[A-Z]$/.test(pointOnSegEqual[1] || pointOnSegEqual[5] || '') &&
      /^[A-Z]$/.test(pointOnSegEqual[3] || pointOnSegEqual[4] || '')
    ) {
      const start = pointOnSegEqual[1] || pointOnSegEqual[5];
      const end = pointOnSegEqual[2] || pointOnSegEqual[6];
      const point = pointOnSegEqual[3] || pointOnSegEqual[4];
      const lhs = pointOnSegEqual[7];
      const multRaw = pointOnSegEqual[8];
      const multSeg = pointOnSegEqual[9];
      const rhs = pointOnSegEqual[10];

      let actualStart = start;
      let actualEnd = end;
      let equalP1: string | undefined;
      let equalP2: string | undefined;
      let lengthCm: number | undefined;
      let mult: number | undefined;

      if (multRaw && multSeg) {
        mult = parseFloat(multRaw);
        equalP1 = multSeg[0];
        equalP2 = multSeg[1];
      } else {
        const hasNewOnLeft = lhs.includes(point);
        const newSeg = hasNewOnLeft ? lhs : rhs;
        const refSeg = hasNewOnLeft ? rhs : lhs;

        if (!/^[a-z]/.test(end) && newSeg.includes(end) && !newSeg.includes(start)) {
          actualStart = end;
          actualEnd = start;
        }

        if (/cm/i.test(refSeg)) {
          lengthCm = parseFloat(refSeg);
        } else if (refSeg.length === 2) {
          equalP1 = refSeg[0];
          equalP2 = refSeg[1];
        }
      }

      const eqStr = lengthCm
        ? `${lengthCm}cm`
        : `${mult && mult !== 1 ? mult : ''}${equalP1 || ''}${equalP2 || ''}`;
      addStepWithTrack({
        originalSentence: partLabel ? `${partLabel}) ${clause}` : clause,
        commandType: 'POINT_ON_SEGMENT_EQUAL',
        geogebraCode: `DiemBangDoan(${point}, ${actualStart}, ${actualEnd}, bang=${eqStr})`,
        params: { point, start: actualStart, end: actualEnd, equalP1, equalP2, lengthCm, mult, partLabel },
        pedagogicalNote: `Đặt mũi compa tại ${actualStart}, mở khẩu độ bằng ${lengthCm ? `${lengthCm}cm` : `${mult && mult !== 1 ? `${mult} lần ` : ''}đoạn ${equalP1}${equalP2}`} rồi đánh dấu điểm ${point} nằm trên ${actualStart}${actualEnd}.`,
        gtItem: `${point} ∈ ${start}${end}; ${actualStart}${point} = ${eqStr}`,
      });
      continue;
    }

    // 5A-2. POINT BETWEEN TWO POINTS ("Điểm M nằm giữa A và B")
    const betweenMatch = clause.match(
      /(?:lấy|cho|gọi|biết)?\s*(?:điểm\s+)?([A-Z])\s+nằm\s+giữa\s+(?:hai\s+điểm\s+)?([A-Z])\s*(?:và|,)\s*([A-Z])\b/i
    );
    if (
      betweenMatch &&
      /^[A-Z]$/.test(betweenMatch[1]) &&
      /^[A-Z]$/.test(betweenMatch[2]) &&
      /^[A-Z]$/.test(betweenMatch[3])
    ) {
      const point = betweenMatch[1];
      const start = betweenMatch[2];
      const end = betweenMatch[3];
      if (exactConstructedPoints.has(point)) {
        const ownerStep = [...steps]
          .reverse()
          .find(
            (s) =>
              s.params?.point === point ||
              s.params?.foot === point ||
              s.params?.foot2 === point ||
              s.params?.intersectPoint === point
          );
        if (ownerStep && ownerStep.gtItem && !ownerStep.gtItem.includes(`${point} ∈ ${start}${end}`)) {
          ownerStep.gtItem = `${ownerStep.gtItem} (${point} ∈ ${start}${end})`;
        }
        continue;
      }
      addStepWithTrack({
        originalSentence: partLabel ? `${partLabel}) ${clause}` : clause,
        commandType: 'POINT_ON_SEGMENT',
        geogebraCode: `DiemTrenDoan(${point}, ${start}, ${end})`,
        params: { point, start, end, ratio: 0.42, partLabel },
        pedagogicalNote: `Lấy điểm ${point} nằm trên đoạn thẳng nối giữa ${start} và ${end}.`,
        gtItem: `${point} nằm giữa ${start} và ${end}`,
      });
      continue;
    }

    // 5B. ARBITRARY POINT ON SEGMENT/RAY OR INSIDE TRIANGLE
    const arbPointOnSeg = !/song\s+song|\/\//i.test(lower)
      ? clause.match(
          /(?:trên\s+(?:(?:cạnh|đoạn thẳng|đoạn|tia|đường thẳng)\s+)?([A-Z])([A-Za-z]'?)(?![A-Za-zÀ-ỹ0-9']).*?lấy\s+(?:điểm\s+)?([A-Z])(?![A-Za-zÀ-ỹ])|(?:lấy|cho|gọi|xác\s+định)\s+(?:điểm\s+)?([A-Z])(?![A-Za-zÀ-ỹ])(?:\s*\([^)]*\))?\s+(?:bất\s+k[ìỳ]\s+|tùy\s+ý\s+)?(?:trên|thuộc|nằm\s+trên|∈)\s+(?:(?:cạnh|đoạn thẳng|đoạn|tia|đường thẳng)\s+)?([A-Z])([A-Za-z]'?)(?![A-Za-zÀ-ỹ0-9']))/i
        ) ||
        (!/trung điểm|trọng tâm|trực tâm|hình chiếu|giao điểm|phân giác|đối xứng|tia đối/i.test(lower)
          ? clause.match(
              /^(?:điểm\s+)?([A-Z])(?![A-Za-zÀ-ỹ])\s+(?:thuộc|nằm\s+trên|∈)\s+(?:(?:cạnh|đoạn thẳng|đoạn|tia|đường thẳng)\s+)?([A-Z])([A-Za-z]'?)(?![A-Za-zÀ-ỹ0-9'])/i
            )
          : null)
      : null;
    if (
      arbPointOnSeg &&
      !/trung điểm|phân giác|tia đối|trung trực/i.test(lower) &&
      (arbPointOnSeg.length <= 4
        ? /^[A-Z]$/.test(arbPointOnSeg[1]) && /^[A-Z]$/.test(arbPointOnSeg[2])
        : /^[A-Z]$/.test(arbPointOnSeg[1] || arbPointOnSeg[5] || '') &&
          /^[A-Z]$/.test(arbPointOnSeg[3] || arbPointOnSeg[4] || ''))
    ) {
      let start: string;
      let end: string;
      let point: string;
      if (arbPointOnSeg.length <= 4) {
        point = arbPointOnSeg[1];
        start = arbPointOnSeg[2];
        end = arbPointOnSeg[3];
      } else {
        start = arbPointOnSeg[1] || arbPointOnSeg[5];
        end = arbPointOnSeg[2] || arbPointOnSeg[6];
        point = arbPointOnSeg[3] || arbPointOnSeg[4];
      }
      const isPassiveMembership =
        arbPointOnSeg.length <= 4 ||
        /^(?:điểm\s+)?[A-Z](?:\s*\([^)]*\))?\s+(?:thuộc|nằm\s+trên|∈)/i.test(clause.trim());
      if (exactConstructedPoints.has(point) || (isPassiveMembership && constructedPoints.has(point))) {
        const ownerStep = [...steps]
          .reverse()
          .find(
            (s) =>
              s.params?.point === point ||
              s.params?.foot === point ||
              s.params?.foot2 === point ||
              s.params?.intersectPoint === point
          );
        if (ownerStep && ownerStep.gtItem && !ownerStep.gtItem.includes(`${point} ∈ ${start}${end}`)) {
          ownerStep.gtItem = `${ownerStep.gtItem} (${point} ∈ ${start}${end})`;
        }
        continue;
      }
      const segKey = [start, end].sort().join('-');
      const count = onSegmentCounts[segKey] || 0;
      onSegmentCounts[segKey] = count + 1;
      const ratioPool = [0.32, 0.68, 0.5, 0.22, 0.78];
      const ratio = ratioPool[count % ratioPool.length];
      addStepWithTrack({
        originalSentence: partLabel ? `${partLabel}) ${clause}` : clause,
        commandType: 'POINT_ON_SEGMENT',
        geogebraCode: `DiemTrenDoan(${point}, ${start}, ${end})`,
        params: { point, start, end, ratio, partLabel },
        pedagogicalNote: `Lấy một điểm ${point} nằm trên ${start}${end}. Bạn có thể kéo điểm ${point} dọc theo ${start}${end}.`,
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

    // 6A. MEDIAN ("Vẽ đường trung tuyến AM của △ABC" or "Kẻ trung tuyến từ đỉnh A cắt BC tại M")
    const medMatch = clause.match(/(?:đường\s+)?trung tuyến\s+([A-Z])([A-Z])/i);
    const medFromVertexMatch = !medMatch
      ? clause.match(/(?:đường\s+)?trung tuyến\s+(?:từ\s+(?:đỉnh\s+)?)?([A-Z])\s+cắt\s+([A-Z])([A-Z])\s+tại\s+([A-Z])/i)
      : null;
    if (medMatch || medFromVertexMatch) {
      const vertex = medMatch ? medMatch[1] : medFromVertexMatch![1];
      const mid = medMatch ? medMatch[2] : medFromVertexMatch![4];
      const explicitSide = clause.match(new RegExp(`\\(\\s*${mid}\\s*(?:∈|thuộc)\\s*([A-Z])([A-Z])\\s*\\)`, 'i'));
      const [p1, p2] = medFromVertexMatch
        ? [medFromVertexMatch[2], medFromVertexMatch[3]]
        : explicitSide
        ? [explicitSide[1].toUpperCase(), explicitSide[2].toUpperCase()]
        : getOtherVertices(knownTriangle, vertex);
      if (steps.some((s) => s.commandType === 'MEDIAN' && s.params.vertex === vertex && s.params.point === mid)) {
        continue;
      }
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

    // 6B. MIDPOINT (supports "M là trung điểm BC", "Lấy/Vẽ/Xác định trung điểm M của BC")
    const midMatch =
      clause.match(/([A-Z])\s+là\s+trung điểm\s+(?:của\s+)?(?:cạnh|đoạn thẳng|đoạn)?\s*([A-Z])([A-Z])/i) ||
      clause.match(/(?:lấy|vẽ|kẻ|xác định|gọi)\s+trung điểm\s+([A-Z])\s+(?:của\s+)?(?:cạnh|đoạn thẳng|đoạn)?\s*([A-Z])([A-Z])/i);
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

      // Angle token matcher restricted to 3-letter angle (ABC, xOy, xOy') or single uppercase vertex (A, B, C) — never Vietnamese words like "tam"
      const twoBisMatch = plainClause.match(
        /[Pp]hân giác(?:\s+trong)?(?:\s+của)?(?:\s+hai|\s+2)?(?:\s+góc|\s*∠)?\s+([A-Za-z][A-Z][A-Za-z]'?|[A-Z])(?![A-Za-zÀ-ỹ'])\s*(?:,|và)\s*(?:(?:tia|đường)\s+phân giác(?:\s+trong)?\s+)?(?:của\s+)?(?:góc\s+|∠\s*)?([A-Za-z][A-Z][A-Za-z]'?|[A-Z])(?![A-Za-zÀ-ỹ']).*?(?:cắt nhau|giao nhau)\s+tại\s+([A-Z])\b/
      );
      const twoBisInterMatch = !twoBisMatch
        ? plainClause.match(
            /([A-Z])\s+là\s+giao điểm\s+(?:của\s+)?(?:hai\s+|2\s+)?(?:tia\s+|đường\s+)?phân giác(?:\s+trong)?(?:\s+của)?(?:\s+hai|\s+2)?(?:\s+góc|\s*∠)?\s+([A-Za-z][A-Z][A-Za-z]'?|[A-Z])(?![A-Za-zÀ-ỹ'])\s*(?:,|và)\s*(?:góc\s+|∠\s*)?([A-Za-z][A-Z][A-Za-z]'?|[A-Z])(?![A-Za-zÀ-ỹ'])/
          )
        : null;
      if (twoBisMatch || twoBisInterMatch) {
        const ang1Raw = twoBisMatch ? twoBisMatch[1] : twoBisInterMatch![2];
        const ang2Raw = twoBisMatch ? twoBisMatch[2] : twoBisInterMatch![3];
        const point = twoBisMatch ? twoBisMatch[3] : twoBisInterMatch![1];

        const resolveAng = (raw: string): { rayA: string; vertex: string; rayB: string } => {
          const clean = raw.replace(/'/g, '');
          if (clean.length === 3) {
            return { rayA: clean[0], vertex: clean[1], rayB: raw.endsWith("'") ? raw.slice(2) : clean[2] };
          }
          const v = clean[0].toUpperCase();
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

      // 7B. POINT ON ANGLE BISECTOR / SINGLE ANGLE BISECTOR
      const bisPointFirst = plainClause.match(
        /(?:(?:[Cc]ho|[Ll]ấy|[Gg]ọi)\s+)?(?:một\s+)?(?:điểm\s+)?\b([A-Z])\b\s+(?:là\s+(?:một\s+)?điểm\s+)?(?:nằm\s+)?(?:trên|thuộc|∈)\s+(?:tia\s+|đường\s+)?[Pp]hân giác(?:\s+trong)?(?:\s+của)?(?:\s+(?:góc\s+đó|nó|(?:góc\s+|∠\s*)?([A-Za-z][A-Z][A-Za-z]'?|[A-Z])(?![A-Za-zÀ-ỹ'])))?/
      );
      const bisRayPoint = !bisPointFirst
        ? plainClause.match(
            /[Tt]rên\s+(?:tia\s+|đường\s+)?[Pp]hân giác(?:\s+trong)?(?:\s+của)?(?:\s+(?:góc\s+đó|nó|(?:góc\s+|∠\s*)?([A-Za-z][A-Z][A-Za-z]'?|[A-Z])(?![A-Za-zÀ-ỹ'])))?\s+lấy\s+(?:một\s+)?(?:điểm\s+)?\b([A-Z])\b/
          )
        : null;
      const bisPre = plainClause.match(
        /(?:[Tt]ia|[Đđ]ường thẳng|[Đđ]oạn thẳng)?\s*\b([A-Z])([A-Za-z]'?)(?![A-Za-zÀ-ỹ'])\s+là\s+(?:tia\s+|đường\s+)?phân giác(?:\s+trong)?(?:\s+(?:của)?(?:\s+góc|\s*∠)?\s+([A-Za-z][A-Z][A-Za-z]'?|[A-Z]|đó|nó)(?![A-Za-zÀ-ỹ']))?/
      );
      const bisA = plainClause.match(
        /[Pp]hân giác(?:\s+trong)?\s+\b([A-Z])([A-Za-z]'?)(?![A-Za-zÀ-ỹ'])(?:\s+của)?(?:\s+góc|\s*∠)?(?:\s+([A-Za-z][A-Z][A-Za-z]'?|[A-Z])(?![A-Za-zÀ-ỹ']))?(?:.*?cắt\s+(?:cạnh\s+(?:đối diện\s+)?|đoạn thẳng\s+|đường thẳng\s+)?([A-Z])([A-Z])\s+tại\s+([A-Z]))?/
      );
      const bisB = plainClause.match(
        /[Pp]hân giác(?:\s+trong)?(?:\s+của)?(?:\s+góc|\s*∠)?\s+([A-Za-z][A-Z][A-Za-z]'?|[A-Z])(?![A-Za-zÀ-ỹ'])(?:.*?cắt\s+(?:cạnh\s+(?:đối diện\s+)?|đoạn thẳng\s+|đường thẳng\s+)?([A-Z])([A-Z])\s+tại\s+([A-Z]))?/
      );
      const cutParen = plainClause.match(/\(\s*([A-Z])\s*(?:∈|thuộc)\s*([A-Z])([A-Z])\s*\)/i);

      if (bisPointFirst || bisRayPoint || bisPre || bisA || bisB) {
        let vertex = knownAngle?.vertex || knownTriangle[0] || 'A';
        let point = 'D';
        let ray1 = knownAngle?.ray1 || knownTriangle[1] || 'B';
        let ray2 = knownAngle?.ray2 || knownTriangle[2] || 'C';
        let cutP1: string | undefined;
        let cutP2: string | undefined;
        let isPointOnBisector = false;

        const applyThreeLetterAngle = (ang: string) => {
          const clean = ang.replace(/'/g, '');
          if (clean.length === 3) {
            ray1 = ang[0];
            vertex = ang[1];
            ray2 = ang.slice(2);
            return true;
          }
          return false;
        };

        if (bisPointFirst || bisRayPoint) {
          isPointOnBisector = true;
          point = bisPointFirst ? bisPointFirst[1] : bisRayPoint![2];
          const ang = (bisPointFirst ? bisPointFirst[2] : bisRayPoint![1]) || '';
          if (applyThreeLetterAngle(ang)) {
            // resolved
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
          const ang = bisPre[3] || '';
          if (applyThreeLetterAngle(ang)) {
            // resolved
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
          if (applyThreeLetterAngle(ang)) {
            // resolved
          } else if (knownAngle && knownAngle.vertex === vertex) {
            ray1 = knownAngle.ray1;
            ray2 = knownAngle.ray2;
          } else {
            [ray1, ray2] = getOtherVertices(knownTriangle, vertex);
          }
          if (bisA[4] && bisA[5] && bisA[6]) {
            cutP1 = bisA[4];
            cutP2 = bisA[5];
            point = bisA[6];
          }
        } else if (bisB) {
          const ang = bisB[1];
          if (!applyThreeLetterAngle(ang)) {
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
        } else if (hasTriangle && !cutP1 && !isPointOnBisector && knownTriangle.includes(ray1) && knownTriangle.includes(ray2)) {
          cutP1 = ray1;
          cutP2 = ray2;
        }

        if (
          !isPointOnBisector &&
          steps.some(
            (s) =>
              s.commandType === 'ANGLE_BISECTOR' &&
              !s.params.isPointOnBisector &&
              s.params.vertex === vertex &&
              s.params.point === point
          )
        ) {
          continue;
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

      const pbTwoCutMatch = clause.match(
        /trung trực\s+(?:([a-z])\s+)?(?:của\s+)?(?:đoạn thẳng|cạnh|đoạn)?\s*([A-Z])([A-Z]).*?cắt\s+(?:cạnh|đoạn thẳng|đường thẳng)?\s*([A-Z])([A-Z])\s+tại\s+([A-Z])\s*(?:,|và)\s*(?:cắt\s+)?(?:cạnh|đoạn thẳng|đường thẳng)?\s*([A-Z])([A-Z])\s+tại\s+([A-Z])/i
      );
      const pbMatch = !pbTwoCutMatch
        ? clause.match(
            /trung trực\s+(?:([a-z])\s+)?(?:của\s+)?(?:đoạn thẳng|cạnh|đoạn)?\s*([A-Z])([A-Z])(?:.*?(?:cắt\s+(?:cạnh|đoạn thẳng|đường thẳng)?\s*([A-Z])([A-Z])\s+)?tại\s+(?:trung điểm\s+)?([A-Z]))?/i
          )
        : null;
      const lineNameMatch = clause.match(/(?:gọi|vẽ|kẻ)\s+(?:đường thẳng\s+)?([a-z])\s+là\s+(?:đường\s+)?trung trực/i);
      const lineName = lineNameMatch?.[1] || pbTwoCutMatch?.[1] || pbMatch?.[1] || 'd';
      const p1 = pbTwoCutMatch?.[2] || pbMatch?.[2] || knownTriangle[1] || 'B';
      const p2 = pbTwoCutMatch?.[3] || pbMatch?.[3] || knownTriangle[2] || 'C';
      const intersectPoint = pbTwoCutMatch?.[6] || pbMatch?.[6];
      const cutP1 = pbTwoCutMatch?.[4] || pbMatch?.[4] || (intersectPoint ? p1 : undefined);
      const cutP2 = pbTwoCutMatch?.[5] || pbMatch?.[5] || (intersectPoint ? p2 : undefined);
      const cut2P1 = pbTwoCutMatch?.[7];
      const cut2P2 = pbTwoCutMatch?.[8];
      const intersectPoint2 = pbTwoCutMatch?.[9];

      addStep({
        originalSentence: clause,
        commandType: 'PERPENDICULAR_BISECTOR',
        geogebraCode: `TrungTruc(${lineName}, ${p1}, ${p2}${intersectPoint ? `, cat=${intersectPoint}` : ''})`,
        params: {
          lineName,
          p1,
          p2,
          cutP1,
          cutP2,
          intersectPoint,
          cut2P1,
          cut2P2,
          intersectPoint2,
        },
        pedagogicalNote: `Lấy trung điểm đoạn ${p1}${p2}, sau đó dùng êke kẻ đường thẳng ${lineName} vuông góc với ${p1}${p2} ngay tại trung điểm đó${intersectPoint ? ` cắt ${cutP1}${cutP2} tại ${intersectPoint}` : ''}${intersectPoint2 ? ` và cắt ${cut2P1}${cut2P2} tại ${intersectPoint2}` : ''}.`,
        gtItem: `${lineName} là đường trung trực của ${p1}${p2}${intersectPoint ? ` (${intersectPoint} = ${lineName} ∩ ${cutP1}${cutP2}${intersectPoint2 ? `, ${intersectPoint2} = ${lineName} ∩ ${cut2P1}${cut2P2}` : ''})` : ''}`,
      });
      continue;
    }

    // 9. PERPENDICULAR / ORTHOGONAL PROJECTION / ALTITUDE
    const projMatch = clause.match(
      /\b([A-Z])\s+là\s+hình chiếu(?:\s+vuông góc)?\s+của\s+([A-Z])\s+(?:trên|xuống|lên)\s+(?:(?:đường thẳng|cạnh|đoạn thẳng|tia)\s+)?([A-Z])([A-Za-z]'?)\b/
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

    // Dual-cut perpendicular ("Qua M kẻ đường thẳng vuông góc với Oz cắt Ox, Oy lần lượt tại A và B")
    const perpTwoCutResp = clause.match(
      /(?:(?:[Qq]ua|[Tt]ừ)\s+([A-Z])\s+)?(?:[Kk]ẻ|[Vv]ẽ|[Dd]ựng)\s+(?:đường(?:\s+thẳng)?\s+(?:đi\s+qua\s+([A-Z])\s+(?:và\s+)?)?)?[Vv]uông góc\s+(?:với\s+)?(?:(?:cạnh|đoạn thẳng|đường thẳng|tia)\s+)?([A-Z])([A-Za-z]'?).*?cắt\s+(?:(?:hai\s+)?(?:tia|cạnh|đoạn thẳng|đường thẳng)\s+)?([A-Z])([A-Za-z]'?)\s*(?:,|và)\s*(?:(?:tia|cạnh|đoạn thẳng|đường thẳng)\s+)?([A-Z])([A-Za-z]'?)\s+(?:lần lượt\s+)?tại\s+([A-Z])\s*(?:,|và)\s*([A-Z])\b/
    );
    const perpTwoCutSep = !perpTwoCutResp
      ? clause.match(
          /(?:(?:[Qq]ua|[Tt]ừ)\s+([A-Z])\s+)?(?:[Kk]ẻ|[Vv]ẽ|[Dd]ựng)\s+(?:đường(?:\s+thẳng)?\s+(?:đi\s+qua\s+([A-Z])\s+(?:và\s+)?)?)?[Vv]uông góc\s+(?:với\s+)?(?:(?:cạnh|đoạn thẳng|đường thẳng|tia)\s+)?([A-Z])([A-Za-z]'?).*?cắt\s+(?:(?:tia|cạnh|đoạn thẳng|đường thẳng)\s+)?([A-Z])([A-Za-z]'?)\s+tại\s+([A-Z])\s*(?:,|và)\s*(?:cắt\s+)?(?:(?:tia|cạnh|đoạn thẳng|đường thẳng)\s+)?([A-Z])([A-Za-z]'?)\s+tại\s+([A-Z])\b/
        )
      : null;

    if (perpTwoCutResp || perpTwoCutSep) {
      const from = (perpTwoCutResp ? perpTwoCutResp[1] || perpTwoCutResp[2] : perpTwoCutSep![1] || perpTwoCutSep![2]) || 'M';
      const lineP1 = perpTwoCutResp ? perpTwoCutResp[3] : perpTwoCutSep![3];
      const lineP2 = perpTwoCutResp ? perpTwoCutResp[4] : perpTwoCutSep![4];
      const cutP1 = perpTwoCutResp ? perpTwoCutResp[5] : perpTwoCutSep![5];
      const cutP2 = perpTwoCutResp ? perpTwoCutResp[6] : perpTwoCutSep![6];
      const foot = perpTwoCutResp ? perpTwoCutResp[9] : perpTwoCutSep![7];
      const cut2P1 = perpTwoCutResp ? perpTwoCutResp[7] : perpTwoCutSep![8];
      const cut2P2 = perpTwoCutResp ? perpTwoCutResp[8] : perpTwoCutSep![9];
      const foot2 = perpTwoCutResp ? perpTwoCutResp[10] : perpTwoCutSep![10];

      addStep({
        originalSentence: partLabel ? `${partLabel}) ${clause}` : clause,
        commandType: 'PERPENDICULAR',
        geogebraCode: `VuongGocCat(${from}, ${lineP1}${lineP2}, ${foot}, ${foot2})`,
        params: { foot, foot2, from, lineP1, lineP2, cutP1, cutP2, cut2P1, cut2P2, partLabel },
        pedagogicalNote: `Qua ${from}, dùng êke kẻ đường thẳng vuông góc với ${lineP1}${lineP2} cắt ${cutP1}${cutP2} tại ${foot} và cắt ${cut2P1}${cut2P2} tại ${foot2}.`,
        gtItem: `${foot}${foot2} ⊥ ${lineP1}${lineP2} (${foot} ∈ ${cutP1}${cutP2}, ${foot2} ∈ ${cut2P1}${cut2P2})`,
      });
      continue;
    }

    const perpNamedLineMatch = clause.match(
      new RegExp(
        `^(?:(?:[Qq]ua|[Tt]ừ)\\s+(?:điểm\\s+)?([A-Z])(?![A-Za-zÀ-ỹ])\\s+)?(?:(?:[Kk]ẻ|[Vv]ẽ|[Dd]ựng|[Hh]ạ)\\s+)?(?:đường(?:\\s+thẳng)?\\s+)(?:\\(${lineTok}\\)|${lineTok})(?![A-Za-zÀ-ỹ0-9'])(?:\\s+(?:đi\\s+)?(?:qua|từ)\\s+(?:điểm\\s+)?([A-Z])(?![A-Za-zÀ-ỹ]))?\\s*(?:,|và)?\\s*(?:[Vv]uông\\s+[Gg]óc(?:\\s+[Vv]ới)?\\s+|⊥\\s*)(?:(?:cạnh|đoạn(?:\\s+thẳng)?|đường(?:\\s+thẳng)?|tia)\\s+)?(?:([A-Z])([A-Za-z]'?)|(?:\\(${lineTok}\\)|${lineTok}))(?![A-Za-zÀ-ỹ0-9'])(?:\\s*(?:tại|ở)\\s+([A-Z])\\b|\\s*.*?cắt\\s+(?:(?:cạnh|đoạn(?:\\s+thẳng)?|đường(?:\\s+thẳng)?|tia)\\s+)?([A-Z])([A-Za-z]'?)\\s+tại\\s+([A-Z])\\b)?`
      )
    );
    const perpSymMatch = clause.match(
      /(?:\b(?:tia|đoạn thẳng|đoạn|cạnh|đường thẳng)\s+)?\b([A-Z])([A-Za-z]'?)\b\s*(?:⊥|[Vv]uông\s+[Gg]óc(?:\s+[Vv]ới)?)\s*(?:(?:cạnh|đoạn thẳng|đường thẳng|tia)\s+)?(?:([A-Z])([A-Za-z]'?)|(?:\(([a-z](?:[0-9₀₁₂₃₄₅₆₇₈₉']|[a-z]')?)\)|([a-z](?:[0-9₀₁₂₃₄₅₆₇₈₉']|[a-z]')?)))(?![A-Za-zÀ-ỹ0-9'])(?:\s*(?:tại\s+([A-Z])\b|\(\s*([A-Z])\s*(?:∈|thuộc)\s*(?:tia\s+|đường(?:\s+thẳng)?\s+)?(?:[A-Z][A-Za-z]'?|[a-z](?:[0-9₀₁₂₃₄₅₆₇₈₉']|[a-z]')?)\s*\)))?/
    );
    const perpAtPointCutMatch = clause.match(
      /[Vv]uông góc\s+(?:với\s+)?(?:(?:cạnh|đoạn thẳng|đường thẳng|tia)\s+)?([A-Z])([A-Za-z]'?)\s+tại\s+([A-Z]).*?cắt\s+(?:(?:tia|cạnh|đoạn thẳng|đường thẳng)\s+)?([A-Z])([A-Za-z]'?)\s+tại\s+([A-Z])/
    );
    const perpThroughWordMatch = clause.match(
      /(?:[Kk]ẻ|[Vv]ẽ|[Dd]ựng)\s+(?:đường(?:\s+thẳng)?\s+(?:(?:\([a-z]\)|[a-z])\s+)?(?:đi\s+)?)?qua\s+(?:điểm\s+)?([A-Z])\s+(?:và\s+)?(?:vuông góc\s+(?:với\s+)?|⊥\s*)(?:(?:cạnh|đoạn thẳng|đường thẳng|tia)\s+)?(?:([A-Z])([A-Za-z]'?)|(?:\(([a-z](?:[0-9₀₁₂₃₄₅₆₇₈₉']|[a-z]')?)\)|([a-z](?:[0-9₀₁₂₃₄₅₆₇₈₉']|[a-z]')?)))(?![A-Za-zÀ-ỹ0-9'])(?:\s+tại\s+([A-Z])\b|\s*.*?cắt\s+(?:(?:cạnh|đoạn thẳng|đường thẳng|tia)\s+)?([A-Z])([A-Za-z]'?)\s+tại\s+([A-Z])\b)?/
    );
    const perpWordMatch = clause.match(
      /(?:(?:[Qq]ua|[Tt]ừ)\s+(?:điểm\s+)?([A-Z])\s+)?(?:[Kk]ẻ|[Vv]ẽ|[Hh]ạ|[Dd]ựng)\s+(?:đường(?:\s+thẳng)?\s+|đoạn(?:\s+thẳng)?\s+)?(?:([A-Z])([A-Z])\s+)?(?:vuông góc\s+(?:với\s+)?|⊥\s*)(?:(?:cạnh|đoạn thẳng|đường thẳng|tia)\s+)?(?:([A-Z])([A-Za-z]'?)|(?:\(([a-z](?:[0-9₀₁₂₃₄₅₆₇₈₉']|[a-z]')?)\)|([a-z](?:[0-9₀₁₂₃₄₅₆₇₈₉']|[a-z]')?)))(?![A-Za-zÀ-ỹ0-9'])(?:\s*(?:tại\s+([A-Z])\b|\(\s*([A-Z])\s*(?:∈|thuộc)\s*(?:tia\s+|đường(?:\s+thẳng)?\s+)?(?:[A-Z][A-Za-z]'?|[a-z](?:[0-9₀₁₂₃₄₅₆₇₈₉']|[a-z]')?)\s*\)|(?:.*?cắt\s+(?:(?:cạnh|đoạn thẳng|đường thẳng|tia)\s+)?([A-Z])([A-Za-z]'?)\s+tại\s+([A-Z])\b)))?/
    );
    const altMatch = clause.match(/[Đđ]ường cao\s+([A-Z])([A-Z])\b/);

    if (
      perpNamedLineMatch &&
      isValidLineName(perpNamedLineMatch[2] || perpNamedLineMatch[3]) &&
      (perpNamedLineMatch[5] || isValidLineName(perpNamedLineMatch[7] || perpNamedLineMatch[8]))
    ) {
      const lineName = (perpNamedLineMatch[2] || perpNamedLineMatch[3])!;
      const explicitFrom = perpNamedLineMatch[1] || perpNamedLineMatch[4];
      const targetLine = perpNamedLineMatch[7] || perpNamedLineMatch[8];
      const [lineP1, lineP2] = targetLine
        ? resolveLineEndpoints(targetLine)
        : [perpNamedLineMatch[5], perpNamedLineMatch[6]];
      const targetDisp = targetLine || `${lineP1}${lineP2}`;
      const explicitFoot = perpNamedLineMatch[9];
      const cutP1 = perpNamedLineMatch[10];
      const cutP2 = perpNamedLineMatch[11];
      const cutFoot = perpNamedLineMatch[12];
      const placeFromOnLine = !explicitFrom && Boolean(explicitFoot) && !constructedPoints.has(explicitFoot!);
      const from = explicitFrom || explicitFoot || lineP1;
      const foot = cutFoot || (explicitFrom && explicitFoot && explicitFoot !== from ? explicitFoot : `_perp_${lineName}`);
      addStep({
        originalSentence: partLabel ? `${partLabel}) ${clause}` : clause,
        commandType: 'PERPENDICULAR',
        geogebraCode: `VuongGoc(${lineName}, ${from}, ${targetDisp}${cutP1 ? `, cat=${cutP1}${cutP2}` : ''})`,
        params: { foot, from, lineP1, lineP2, targetLine, cutP1, cutP2, lineName, placeFromOnLine, partLabel },
        pedagogicalNote: `Đặt êke vẽ đường thẳng ${lineName} ${explicitFrom ? `đi qua ${explicitFrom} và ` : ''}vuông góc với ${targetDisp}${explicitFoot ? ` tại ${explicitFoot}` : ''}${cutP1 ? `, cắt ${cutP1}${cutP2} tại ${foot}` : ''} và ký hiệu góc vuông 90°.`,
        gtItem: `${lineName} ⊥ ${targetDisp}${explicitFoot ? ` tại ${explicitFoot}` : explicitFrom ? ` (${explicitFrom} ∈ ${lineName})` : ''}`,
      });
      continue;
    }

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

    if (perpSymMatch && (perpSymMatch[3] || isValidLineName(perpSymMatch[5] || perpSymMatch[6]))) {
      const segA = perpSymMatch[1];
      const segB = perpSymMatch[2];
      const targetLine = perpSymMatch[5] || perpSymMatch[6];
      const [lineP1, lineP2] = targetLine ? resolveLineEndpoints(targetLine) : [perpSymMatch[3], perpSymMatch[4]];
      const targetDisp = targetLine || `${lineP1}${lineP2}`;
      const explicitFoot = perpSymMatch[7] || perpSymMatch[8];
      let foot = explicitFoot || segB;
      const from = foot === segB ? segA : segB;
      if (foot === from && explicitFoot) {
        foot = `_perp_${steps.length + 1}`;
      }

      addStep({
        originalSentence: partLabel ? `${partLabel}) ${clause}` : clause,
        commandType: 'PERPENDICULAR',
        geogebraCode: `VuongGoc(${foot}, ${from}, ${targetDisp})`,
        params: { foot, from, lineP1, lineP2, targetLine, partLabel },
        pedagogicalNote: `Từ điểm ${from}, đặt êke kẻ ${/^[a-z]/.test(foot) ? `tia ${from}${foot}` : `đoạn ${from}${foot}`} vuông góc với ${targetDisp}${explicitFoot ? ` tại ${explicitFoot}` : ''} và ký hiệu góc vuông 90°.`,
        gtItem: `${from}${foot} ⊥ ${targetDisp}${explicitFoot ? ` tại ${explicitFoot}` : ''}`,
      });
      continue;
    }

    if (perpThroughWordMatch && (perpThroughWordMatch[2] || isValidLineName(perpThroughWordMatch[4] || perpThroughWordMatch[5]))) {
      const from = perpThroughWordMatch[1];
      const targetLine = perpThroughWordMatch[4] || perpThroughWordMatch[5];
      const [lineP1, lineP2] = targetLine ? resolveLineEndpoints(targetLine) : [perpThroughWordMatch[2], perpThroughWordMatch[3]];
      const targetDisp = targetLine || `${lineP1}${lineP2}`;
      const cutP1 = perpThroughWordMatch[7];
      const cutP2 = perpThroughWordMatch[8];
      const rawFoot = perpThroughWordMatch[9] || perpThroughWordMatch[6] || 'H';
      const foot = rawFoot === from ? `_perp_${steps.length + 1}` : rawFoot;
      addStep({
        originalSentence: partLabel ? `${partLabel}) ${clause}` : clause,
        commandType: 'PERPENDICULAR',
        geogebraCode: `VuongGoc(${foot}, ${from}, ${targetDisp}${cutP1 ? `, cat=${cutP1}${cutP2}` : ''})`,
        params: { foot, from, lineP1, lineP2, targetLine, cutP1, cutP2, partLabel },
        pedagogicalNote: `Qua ${from}, dùng êke kẻ đường vuông góc với ${targetDisp}${cutP1 ? ` cắt ${cutP1}${cutP2} tại ${foot}` : rawFoot !== from ? ` tại ${rawFoot}` : ''} và đánh dấu ô góc vuông.`,
        gtItem: `${from}${rawFoot === from ? '' : rawFoot} ⊥ ${targetDisp}`,
      });
      continue;
    }

    if (perpWordMatch && (perpWordMatch[4] || isValidLineName(perpWordMatch[6] || perpWordMatch[7]))) {
      const from = perpWordMatch[1] || perpWordMatch[2] || 'A';
      const targetLine = perpWordMatch[6] || perpWordMatch[7];
      const [lineP1, lineP2] = targetLine ? resolveLineEndpoints(targetLine) : [perpWordMatch[4], perpWordMatch[5]];
      const targetDisp = targetLine || `${lineP1}${lineP2}`;
      const cutP1 = perpWordMatch[10];
      const cutP2 = perpWordMatch[11];
      const rawFoot = perpWordMatch[12] || perpWordMatch[8] || perpWordMatch[9] || perpWordMatch[3] || 'H';
      const foot = rawFoot === from ? `_perp_${steps.length + 1}` : rawFoot;

      addStep({
        originalSentence: partLabel ? `${partLabel}) ${clause}` : clause,
        commandType: 'PERPENDICULAR',
        geogebraCode: `VuongGoc(${foot}, ${from}, ${targetDisp}${cutP1 ? `, cat=${cutP1}${cutP2}` : ''})`,
        params: { foot, from, lineP1, lineP2, targetLine, cutP1, cutP2, partLabel },
        pedagogicalNote: `Qua ${from}, dùng êke kẻ đường vuông góc với ${targetDisp}${cutP1 ? ` cắt ${cutP1}${cutP2} tại ${foot}` : rawFoot !== from ? ` tại ${rawFoot}` : ''} và đánh dấu ô góc vuông.`,
        gtItem: `${from}${rawFoot === from ? '' : rawFoot} ⊥ ${targetDisp}`,
      });
      continue;
    }

    if (altMatch) {
      const from = altMatch[1];
      const foot = altMatch[2];
      const explicitSide = clause.match(new RegExp(`\\(\\s*${foot}\\s*(?:∈|thuộc)\\s*([A-Z])([A-Z])\\s*\\)`, 'i'));
      const [lineP1, lineP2] = explicitSide
        ? [explicitSide[1].toUpperCase(), explicitSide[2].toUpperCase()]
        : getOtherVertices(knownTriangle, from);
      if (steps.some((s) => s.commandType === 'PERPENDICULAR' && s.params.from === from && s.params.foot === foot)) {
        continue;
      }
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

    // 10. PARALLEL THROUGH A POINT
    const parCutRespMatch = clause.match(
      /(?:(?:[Kk]ẻ|[Vv]ẽ)\s+)?(?:(?:đường\s+thẳng\s+)?(?:đi\s+)?)?(?:[Qq]ua|[Tt]ừ)\s+([A-Z])\s+(?:(?:kẻ|vẽ)\s+)?(?:đường(?:\s+thẳng)?\s+)?(?:và\s+)?(?:song song\s+(?:với\s+)?|\/\/\s*)(?:(?:cạnh|đoạn thẳng|đường thẳng|tia)\s+)?([A-Z])([A-Za-z]'?).*?cắt\s+(?:hai cạnh\s+)?([A-Z])([A-Za-z]'?)\s*(?:,|và)\s*([A-Z])([A-Za-z]'?)\s+(?:lần lượt\s+)?tại\s+([A-Z])\s*(?:,|và)\s*([A-Z])/i
    );
    const parCutSepMatch = !parCutRespMatch
      ? clause.match(
          /(?:(?:[Kk]ẻ|[Vv]ẽ)\s+)?(?:(?:đường\s+thẳng\s+)?(?:đi\s+)?)?(?:[Qq]ua|[Tt]ừ)\s+([A-Z])\s+(?:(?:kẻ|vẽ)\s+)?(?:đường(?:\s+thẳng)?\s+)?(?:và\s+)?(?:song song\s+(?:với\s+)?|\/\/\s*)(?:(?:cạnh|đoạn thẳng|đường thẳng|tia)\s+)?([A-Z])([A-Za-z]'?).*?cắt\s+(?:(?:cạnh|đoạn thẳng|đường thẳng|tia)\s+)?([A-Z])([A-Za-z]'?)\s+tại\s+([A-Z])\s*(?:,|và)\s*(?:cắt\s+)?(?:(?:cạnh|đoạn thẳng|đường thẳng|tia)\s+)?([A-Z])([A-Za-z]'?)\s+tại\s+([A-Z])/i
        )
      : null;
    const parLineThroughMatch = !parCutRespMatch && !parCutSepMatch
      ? clause.match(
          /(?:(?:[Kk]ẻ|[Vv]ẽ|[Dd]ựng)\s+)?(?:đường(?:\s+thẳng)?\s+)(?:\(([a-z](?:[0-9₀₁₂₃₄₅₆₇₈₉']|[a-z]')?)\)|([a-z](?:[0-9₀₁₂₃₄₅₆₇₈₉']|[a-z]')?))(?![A-Za-zÀ-ỹ0-9'])\s+(?:đi\s+)?qua\s+(?:điểm\s+)?([A-Z])(?![A-Za-zÀ-ỹ])\s*(?:,|và)?\s*(?:song\s+song\s+(?:với\s+)?|\/\/\s*)(?:(?:cạnh|đoạn(?:\s+thẳng)?|đường(?:\s+thẳng)?|tia)\s+)?(?:([A-Z])([A-Za-z]'?)|(?:\(([a-z](?:[0-9₀₁₂₃₄₅₆₇₈₉']|[a-z]')?)\)|([a-z](?:[0-9₀₁₂₃₄₅₆₇₈₉']|[a-z]')?)))(?![A-Za-zÀ-ỹ0-9'])(?:\s*(?:,|rồi|và)?\s*(?:cắt\s+(?:(?:cạnh|đoạn(?:\s+thẳng)?|đường(?:\s+thẳng)?|tia)\s+)?([A-Z])([A-Za-z]'?)\s+(?:tại|ở)\s+([A-Z])))?/
        )
      : null;
    const parLineRelFirstMatch = !parCutRespMatch && !parCutSepMatch && !parLineThroughMatch
      ? clause.match(
          /(?:(?:[Kk]ẻ|[Vv]ẽ|[Dd]ựng)\s+)?(?:đường(?:\s+thẳng)?\s+)(?:\(([a-z](?:[0-9₀₁₂₃₄₅₆₇₈₉']|[a-z]')?)\)|([a-z](?:[0-9₀₁₂₃₄₅₆₇₈₉']|[a-z]')?))(?![A-Za-zÀ-ỹ0-9'])\s*(?:song\s+song\s+(?:với\s+)?|\/\/\s*)(?:(?:cạnh|đoạn(?:\s+thẳng)?|đường(?:\s+thẳng)?|tia)\s+)?(?:([A-Z])([A-Za-z]'?)|(?:\(([a-z](?:[0-9₀₁₂₃₄₅₆₇₈₉']|[a-z]')?)\)|([a-z](?:[0-9₀₁₂₃₄₅₆₇₈₉']|[a-z]')?)))(?![A-Za-zÀ-ỹ0-9'])\s*(?:,|và)?\s*(?:đi\s+)?(?:qua|từ)\s+(?:điểm\s+)?([A-Z])(?![A-Za-zÀ-ỹ])(?:\s*(?:,|rồi|và)?\s*(?:cắt\s+(?:(?:cạnh|đoạn(?:\s+thẳng)?|đường(?:\s+thẳng)?|tia)\s+)?([A-Z])([A-Za-z]'?)\s+(?:tại|ở)\s+([A-Z])))?/
        )
      : null;
    const parThroughMatch = clause.match(
      /(?:(?:[Kk]ẻ|[Vv]ẽ|[Dd]ựng)\s+)?(?:(?:đường(?:\s+thẳng)?\s+)?(?:đi\s+)?)?(?:[Qq]ua|[Tt]ừ)\s+(?:điểm\s+)?([A-Z])\s+(?:(?:kẻ|vẽ|dựng)\s+)?(?:(?:đường(?:\s+thẳng)?|[Tt]ia)\s+)?(?:(?:([A-Z][a-z]'?)|\(([a-z](?:'?[a-z]'?|[₀₁₂₃₄₅₆₇₈₉0-9]|')?)\)|(?!song\b|cắt\b|và\b)([a-z](?:'?[a-z]'?|[₀₁₂₃₄₅₆₇₈₉0-9]|')?))\s+)?(?:và\s+)?(?:song\s+song\s+(?:với\s+)?|\/\/\s*)(?:(?:cạnh|đoạn(?:\s+thẳng)?|đường(?:\s+thẳng)?|tia)\s+)?(?:([A-Z])([A-Za-z]'?)|(?:\(([a-z](?:[0-9₀₁₂₃₄₅₆₇₈₉']|[a-z]')?)\)|([a-z](?:[0-9₀₁₂₃₄₅₆₇₈₉']|[a-z]')?)))(?![A-Za-zÀ-ỹ0-9'])(?:\s*(?:,|rồi|và)?\s*(?:cắt\s+(?:(?:cạnh|đoạn(?:\s+thẳng)?|đường(?:\s+thẳng)?|tia)\s+)?([A-Z])([A-Za-z]'?)\s+(?:tại|ở)\s+([A-Z])))?/
    );
    const parPtSideWithCond = !parCutRespMatch && !parCutSepMatch
      ? clause.match(
          /^(?:lấy\s+)?(?:điểm\s+)?([A-Z])\s+(?:trên|thuộc|nằm\s+trên|∈)\s+(?:(?:cạnh|đoạn(?:\s+thẳng)?|tia|đường(?:\s+thẳng)?)\s+)?([A-Z])([A-Za-z]'?)\s*(?:,\s*)?sao cho\s+(?:(?:đoạn(?:\s+thẳng)?|đường(?:\s+thẳng)?)\s+)?([A-Z])([A-Z])\s*(?:\/\/|song song\s+(?:với\s+)?)\s*(?:(?:cạnh|đoạn(?:\s+thẳng)?|đường(?:\s+thẳng)?)\s+)?([A-Z])([A-Za-z]'?)/i
        )
      : null;
    const parTwoPointsOnSides = clause.match(
      /(?:kẻ|vẽ)\s+(?:đoạn(?:\s+thẳng)?\s+)?([A-Z])([A-Z])\s*(?:\/\/|song song\s+(?:với\s+)?)\s*([A-Z])([A-Z])\s*\(\s*([A-Z])\s*(?:∈|thuộc)\s*([A-Z])([A-Z])\s*[,;]\s*([A-Z])\s*(?:∈|thuộc)\s*([A-Z])([A-Z])\s*\)/i
    );
    const parShortMatch = !parTwoPointsOnSides && !parPtSideWithCond
      ? clause.match(
          /(?:(?:cho|kẻ|vẽ|dựng)\s+)?(?:(?:đoạn(?:\s+thẳng)?|đường(?:\s+thẳng)?|tia|cạnh)\s+)?([A-Z])([A-Za-z]'?)(?![A-Za-zÀ-ỹ0-9'])\s*(?:\/\/|song song\s+(?:với\s+)?)\s*(?:(?:cạnh|đoạn(?:\s+thẳng)?|đường(?:\s+thẳng)?|tia)\s+)?([A-Z])([A-Za-z]'?)(?![A-Za-zÀ-ỹ0-9'])(?:\s*\(\s*([A-Z])\s*(?:∈|thuộc)\s*([A-Z])([A-Z])\s*\))?(?:\s*,?\s*cắt\s+(?:(?:cạnh|đoạn(?:\s+thẳng)?|đường(?:\s+thẳng)?|tia)\s+)?([A-Z])([A-Za-z]'?)\s+(?:tại|ở)\s+([A-Z]))?/i
        )
      : null;

    if (parPtSideWithCond) {
      const pt = parPtSideWithCond[1];
      const cutP1 = parPtSideWithCond[2];
      const cutP2 = parPtSideWithCond[3];
      const s1 = parPtSideWithCond[4];
      const s2 = parPtSideWithCond[5];
      const through = s1 === pt ? s2 : s1;
      const par1 = parPtSideWithCond[6];
      const par2 = parPtSideWithCond[7];
      addStep({
        originalSentence: partLabel ? `${partLabel}) ${clause}` : clause,
        commandType: 'PARALLEL_THROUGH',
        geogebraCode: `SongSongQua(${pt}, ${through}, ${par1}, ${par2}, cat=${cutP1}${cutP2})`,
        params: { point: pt, through, parallelP1: par1, parallelP2: par2, cutP1, cutP2, partLabel },
        pedagogicalNote: `Qua ${through} kẻ đường thẳng song song với ${par1}${par2}, cắt ${cutP1}${cutP2} tại ${pt}.`,
        gtItem: `${through}${pt} // ${par1}${par2} (${pt} ∈ ${cutP1}${cutP2})`,
      });
      continue;
    }

    if (parCutRespMatch || parCutSepMatch) {
      const m = parCutRespMatch || parCutSepMatch!;
      const isSep = Boolean(parCutSepMatch);
      const through = m[1];
      const parallelP1 = m[2];
      const parallelP2 = m[3];
      const cutP1 = m[4];
      const cutP2 = m[5];
      const cut2P1 = isSep ? m[7] : m[6];
      const cut2P2 = isSep ? m[8] : m[7];
      const point = isSep ? m[6] : m[8];
      const point2 = m[9];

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

    const parLineAnyMatch = parLineThroughMatch || parLineRelFirstMatch;
    if (
      parLineAnyMatch &&
      isValidLineName(parLineAnyMatch[1] || parLineAnyMatch[2]) &&
      ((parLineThroughMatch ? parLineAnyMatch[4] : parLineAnyMatch[3]) ||
        isValidLineName(
          parLineThroughMatch
            ? parLineAnyMatch[6] || parLineAnyMatch[7]
            : parLineAnyMatch[5] || parLineAnyMatch[6]
        ))
    ) {
      const lineName = (parLineAnyMatch[1] || parLineAnyMatch[2])!;
      const through = parLineThroughMatch ? parLineAnyMatch[3] : parLineAnyMatch[7];
      const targetLine = parLineThroughMatch
        ? parLineAnyMatch[6] || parLineAnyMatch[7]
        : parLineAnyMatch[5] || parLineAnyMatch[6];
      const [parallelP1, parallelP2] = targetLine
        ? resolveLineEndpoints(targetLine)
        : parLineThroughMatch
        ? [parLineAnyMatch[4], parLineAnyMatch[5]]
        : [parLineAnyMatch[3], parLineAnyMatch[4]];
      const targetDisp = targetLine || `${parallelP1}${parallelP2}`;
      const cutP1 = parLineAnyMatch[8];
      const cutP2 = parLineAnyMatch[9];
      const point = parLineAnyMatch[10] || `_par_${lineName}`;
      addStep({
        originalSentence: partLabel ? `${partLabel}) ${clause}` : clause,
        commandType: 'PARALLEL_THROUGH',
        geogebraCode: `SongSongQua(${lineName}, ${through}, ${targetDisp}${cutP1 ? `, cat=${cutP1}${cutP2}` : ''})`,
        params: { point, through, parallelP1, parallelP2, targetLine, cutP1, cutP2, lineName, partLabel },
        pedagogicalNote: `Trượt êke dọc theo thước thẳng để qua ${through} kẻ đường thẳng ${lineName} song song với ${targetDisp}${cutP1 ? `, cắt ${cutP1}${cutP2} tại ${point}` : ''} và ký hiệu mũi tên song song >>.`,
        gtItem: `${lineName} // ${targetDisp} (${through} ∈ ${lineName}${cutP1 ? `; ${point} ∈ ${cutP1}${cutP2}` : ''})`,
      });
      continue;
    }

    if (parThroughMatch && (parThroughMatch[5] || isValidLineName(parThroughMatch[7] || parThroughMatch[8]))) {
      const through = parThroughMatch[1];
      const rayName = parThroughMatch[2];
      const lineName = parThroughMatch[3] || parThroughMatch[4];
      const targetLine = parThroughMatch[7] || parThroughMatch[8];
      const [parallelP1, parallelP2] = targetLine
        ? resolveLineEndpoints(targetLine)
        : [parThroughMatch[5], parThroughMatch[6]];
      const targetDisp = targetLine || `${parallelP1}${parallelP2}`;
      const cutP1 = parThroughMatch[9];
      const cutP2 = parThroughMatch[10];
      const point = parThroughMatch[11] || (rayName ? rayName.slice(1) : lineName ? `_par_${lineName}` : 'E');
      const objLabel = lineName ? `đường thẳng ${lineName}` : rayName ? `tia ${rayName}` : `${through}${point}`;

      addStep({
        originalSentence: partLabel ? `${partLabel}) ${clause}` : clause,
        commandType: 'PARALLEL_THROUGH',
        geogebraCode: `SongSongQua(${lineName || rayName || point}, ${through}, ${targetDisp}${cutP1 ? `, cat=${cutP1}${cutP2}` : ''})`,
        params: { point, through, parallelP1, parallelP2, targetLine, cutP1, cutP2, lineName, rayName, partLabel },
        pedagogicalNote: `Trượt êke dọc theo thước thẳng để qua ${through} kẻ ${objLabel} song song với ${targetDisp}${cutP1 ? `, cắt ${cutP1}${cutP2} tại ${point}` : ''} và ký hiệu mũi tên song song >>.`,
        gtItem: `${lineName || rayName || `${through}${point}`} // ${targetDisp}${cutP1 ? ` (${point} ∈ ${cutP1}${cutP2})` : ''}`,
      });
      continue;
    }

    if (parTwoPointsOnSides) {
      const pt1 = parTwoPointsOnSides[5];
      const side1A = parTwoPointsOnSides[6];
      const side1B = parTwoPointsOnSides[7];
      const pt2 = parTwoPointsOnSides[8];
      const side2A = parTwoPointsOnSides[9];
      const side2B = parTwoPointsOnSides[10];
      const par1 = parTwoPointsOnSides[3];
      const par2 = parTwoPointsOnSides[4];
      addStepWithTrack({
        originalSentence: partLabel ? `${partLabel}) ${clause}` : clause,
        commandType: 'POINT_ON_SEGMENT',
        geogebraCode: `DiemTrenDoan(${pt1}, ${side1A}, ${side1B})`,
        params: { point: pt1, start: side1A, end: side1B, ratio: 0.4, partLabel },
        pedagogicalNote: `Lấy điểm ${pt1} thuộc cạnh ${side1A}${side1B}.`,
        gtItem: `${pt1} ∈ ${side1A}${side1B}`,
      });
      addStep({
        originalSentence: partLabel ? `${partLabel}) ${clause}` : clause,
        commandType: 'PARALLEL_THROUGH',
        geogebraCode: `SongSongQua(${pt2}, ${pt1}, ${par1}, ${par2}, cat=${side2A}${side2B})`,
        params: { point: pt2, through: pt1, parallelP1: par1, parallelP2: par2, cutP1: side2A, cutP2: side2B, partLabel },
        pedagogicalNote: `Qua ${pt1} kẻ ${pt1}${pt2} // ${par1}${par2} cắt ${side2A}${side2B} tại ${pt2}.`,
        gtItem: `${pt1}${pt2} // ${par1}${par2} (${pt2} ∈ ${side2A}${side2B})`,
      });
      continue;
    }

    if (parShortMatch) {
      let through = parShortMatch[1];
      let point = parShortMatch[5] || parShortMatch[10] || parShortMatch[2];
      const parallelP1 = parShortMatch[3];
      const parallelP2 = parShortMatch[4];
      let cutP1 = parShortMatch[6] || parShortMatch[8];
      let cutP2 = parShortMatch[7] || parShortMatch[9];
      if (!cutP1 && pointOnSegMap[point]) {
        [cutP1, cutP2] = pointOnSegMap[point];
      } else if (!cutP1 && !parShortMatch[5] && !parShortMatch[10] && pointOnSegMap[through] && !pointOnSegMap[point]) {
        // Flip so the already-placed point acts as the anchor if the other point wasn't placed yet
        const tmp = through;
        through = point;
        point = tmp;
        [cutP1, cutP2] = pointOnSegMap[point];
      }

      addStep({
        originalSentence: partLabel ? `${partLabel}) ${clause}` : clause,
        commandType: 'PARALLEL_THROUGH',
        geogebraCode: `SongSongQua(${point}, ${through}, ${parallelP1}, ${parallelP2}${cutP1 ? `, cat=${cutP1}${cutP2}` : ''})`,
        params: { point, through, parallelP1, parallelP2, cutP1, cutP2, partLabel },
        pedagogicalNote: `Từ ${through} kẻ ${through}${point} // ${parallelP1}${parallelP2}${cutP1 ? ` cắt ${cutP1}${cutP2} tại ${point}` : ''} và ký hiệu cặp mũi tên song song xanh dương.`,
        gtItem: `${through}${point} // ${parallelP1}${parallelP2}${cutP1 ? ` (${point} ∈ ${cutP1}${cutP2})` : ''}`,
      });
      continue;
    }

    // 11. INTERSECTION OF NAMED LINE OR TWO SEGMENTS / LINES / RAYS
    const namedLineTwoCutMatch = clause.match(
      /^(?:đường\s+thẳng\s+)?([a-z](?:[0-9₀₁₂₃₄₅₆₇₈₉']|[a-z]')?)\s+cắt\s+(?:hai\s+cạnh\s+)?([A-Z])([A-Za-z]'?)\s*(?:,|và)\s*([A-Z])([A-Za-z]'?)\s+(?:lần lượt\s+)?tại\s+([A-Z])\s*(?:,|và)\s*([A-Z])\b/i
    );
    const namedLineCutMatch = !namedLineTwoCutMatch
      ? clause.match(
          /^(?:đường\s+thẳng\s+)?([a-z](?:[0-9₀₁₂₃₄₅₆₇₈₉']|[a-z]')?)\s+cắt\s+(?:cạnh|đoạn thẳng|đường thẳng|tia)?\s*([A-Z])([A-Za-z]'?)\s+(?:tại|ở)\s+([A-Z])\b/i
        )
      : null;
    if ((namedLineTwoCutMatch || namedLineCutMatch) && namedLines[(namedLineTwoCutMatch || namedLineCutMatch)![1]]) {
      const lname = (namedLineTwoCutMatch || namedLineCutMatch)![1];
      const info = namedLines[lname];
      const targetStep = steps[info.stepIndex];
      if (targetStep && targetStep.commandType === 'PERPENDICULAR_BISECTOR') {
        if (namedLineTwoCutMatch) {
          targetStep.params.cutP1 = namedLineTwoCutMatch[2];
          targetStep.params.cutP2 = namedLineTwoCutMatch[3];
          targetStep.params.cut2P1 = namedLineTwoCutMatch[4];
          targetStep.params.cut2P2 = namedLineTwoCutMatch[5];
          targetStep.params.intersectPoint = namedLineTwoCutMatch[6];
          targetStep.params.intersectPoint2 = namedLineTwoCutMatch[7];
          targetStep.gtItem = `${lname} là trung trực của ${info.p1}${info.p2}; ${namedLineTwoCutMatch[6]} = ${lname} ∩ ${namedLineTwoCutMatch[2]}${namedLineTwoCutMatch[3]}; ${namedLineTwoCutMatch[7]} = ${lname} ∩ ${namedLineTwoCutMatch[4]}${namedLineTwoCutMatch[5]}`;
        } else if (namedLineCutMatch) {
          if (!targetStep.params.intersectPoint) {
            targetStep.params.cutP1 = namedLineCutMatch[2];
            targetStep.params.cutP2 = namedLineCutMatch[3];
            targetStep.params.intersectPoint = namedLineCutMatch[4];
          } else {
            targetStep.params.cut2P1 = namedLineCutMatch[2];
            targetStep.params.cut2P2 = namedLineCutMatch[3];
            targetStep.params.intersectPoint2 = namedLineCutMatch[4];
          }
          targetStep.gtItem = `${targetStep.gtItem || lname}; ${namedLineCutMatch[4]} = ${lname} ∩ ${namedLineCutMatch[2]}${namedLineCutMatch[3]}`;
        }
        continue;
      } else if (targetStep && targetStep.commandType === 'PARALLEL_THROUGH' && namedLineCutMatch && !targetStep.params.cutP1) {
        targetStep.params.cutP1 = namedLineCutMatch[2];
        targetStep.params.cutP2 = namedLineCutMatch[3];
        targetStep.params.point = namedLineCutMatch[4];
        targetStep.gtItem = `${targetStep.gtItem || lname} (${namedLineCutMatch[4]} = ${lname} ∩ ${namedLineCutMatch[2]}${namedLineCutMatch[3]})`;
        continue;
      } else if (namedLineTwoCutMatch) {
        addStep({
          originalSentence: partLabel ? `${partLabel}) ${clause}` : clause,
          commandType: 'INTERSECTION',
          geogebraCode: `GiaoDiem(${namedLineTwoCutMatch[6]}, ${lname}, ${namedLineTwoCutMatch[2]}${namedLineTwoCutMatch[3]})`,
          params: {
            point: namedLineTwoCutMatch[6],
            line1P1: info.p1,
            line1P2: info.p2,
            line2P1: namedLineTwoCutMatch[2],
            line2P2: namedLineTwoCutMatch[3],
            partLabel,
          },
          pedagogicalNote: `Xác định giao điểm ${namedLineTwoCutMatch[6]} của đường thẳng ${lname} và ${namedLineTwoCutMatch[2]}${namedLineTwoCutMatch[3]}.`,
          gtItem: `${namedLineTwoCutMatch[6]} = ${lname} ∩ ${namedLineTwoCutMatch[2]}${namedLineTwoCutMatch[3]}`,
        });
        addStep({
          originalSentence: partLabel ? `${partLabel}) ${clause}` : clause,
          commandType: 'INTERSECTION',
          geogebraCode: `GiaoDiem(${namedLineTwoCutMatch[7]}, ${lname}, ${namedLineTwoCutMatch[4]}${namedLineTwoCutMatch[5]})`,
          params: {
            point: namedLineTwoCutMatch[7],
            line1P1: info.p1,
            line1P2: info.p2,
            line2P1: namedLineTwoCutMatch[4],
            line2P2: namedLineTwoCutMatch[5],
            partLabel,
          },
          pedagogicalNote: `Xác định giao điểm ${namedLineTwoCutMatch[7]} của đường thẳng ${lname} và ${namedLineTwoCutMatch[4]}${namedLineTwoCutMatch[5]}.`,
          gtItem: `${namedLineTwoCutMatch[7]} = ${lname} ∩ ${namedLineTwoCutMatch[4]}${namedLineTwoCutMatch[5]}`,
        });
        continue;
      } else if (namedLineCutMatch) {
        addStep({
          originalSentence: partLabel ? `${partLabel}) ${clause}` : clause,
          commandType: 'INTERSECTION',
          geogebraCode: `GiaoDiem(${namedLineCutMatch[4]}, ${lname}, ${namedLineCutMatch[2]}${namedLineCutMatch[3]})`,
          params: {
            point: namedLineCutMatch[4],
            line1P1: info.p1,
            line1P2: info.p2,
            line2P1: namedLineCutMatch[2],
            line2P2: namedLineCutMatch[3],
            partLabel,
          },
          pedagogicalNote: `Xác định giao điểm ${namedLineCutMatch[4]} của đường thẳng ${lname} và ${namedLineCutMatch[2]}${namedLineCutMatch[3]}.`,
          gtItem: `${namedLineCutMatch[4]} = ${lname} ∩ ${namedLineCutMatch[2]}${namedLineCutMatch[3]}`,
        });
        continue;
      }
    }

    const interSymMatch = clause.match(
      /^(?:gọi\s+)?([A-Z])\s*=\s*([A-Z])([A-Za-z]'?)\s*∩\s*([A-Z])([A-Za-z]'?)\b/
    );
    const interLineThroughMatch = !interSymMatch
      ? clause.match(
          /đường(?:\s+thẳng)?\s+(?:đi\s+)?qua\s+([A-Z])\s*(?:và|,)\s*([A-Z])\s+cắt\s+(?:(?:đoạn thẳng|đường thẳng|tia|cạnh)\s+)?([A-Z])([A-Za-z]'?)\s+(?:tại|ở)\s+([A-Z])\b/i
        )
      : null;
    const interMatchA = clause.match(
      /\b([A-Z])\s+là\s+giao điểm\s+(?:của\s+)?(?:hai\s+|2\s+)?(?:(?:đường(?:\s+th[ăằắẳẵặaàáảãạ]ng)?|đoạn(?:\s+th[ăằắẳẵặaàáảãạ]ng)?|tia|cạnh|đường cao|trung tuyến|(?:tia\s+|đường\s+)?phân giác)\s+)?([A-Z])([A-Za-z]'?)\s*(?:và|với|∩)\s*(?:(?:đường(?:\s+th[ăằắẳẵặaàáảãạ]ng)?|đoạn(?:\s+th[ăằắẳẵặaàáảãạ]ng)?|tia|cạnh|đường cao|trung tuyến|(?:tia\s+|đường\s+)?phân giác)\s+)?([A-Z])([A-Za-z]'?)/
    );
    const interMatchB = clause.match(
      /(?:(?:hai\s+)?(?:đoạn(?:\s+th[ăằắẳẵặaàáảãạ]ng)?|đường(?:\s+th[ăằắẳẵặaàáảãạ]ng)?|dường\s+th[ăằắẳẵặaàáảãạ]ng|tia|cạnh|đường cao|trung tuyến|(?:tia\s+|đường\s+)?phân giác)\s+)?\b([A-Z])([A-Za-z]'?)(?![A-Za-zÀ-ỹ0-9'])\s*(?:(?:,|và)\s+(?:(?:đoạn(?:\s+th[ăằắẳẵặaàáảãạ]ng)?|đường(?:\s+th[ăằắẳẵặaàáảãạ]ng)?|tia|cạnh|đường cao|trung tuyến|(?:tia\s+|đường\s+)?phân giác)\s+)?\b([A-Z])([A-Za-z]'?)(?![A-Za-zÀ-ỹ0-9'])\s+(?:cắt nhau|giao nhau)\s+(?:tại|ở)(?:\s+giao\s+điểm)?|(?:kéo\s+dài\s+)?(?:cắt|∩)\s*(?:(?:đoạn(?:\s+th[ăằắẳẵặaàáảãạ]ng)?|đường(?:\s+th[ăằắẳẵặaàáảãạ]ng)?|tia|cạnh|đường cao|trung tuyến|(?:tia\s+|đường\s+)?phân giác)\s+)?\b([A-Z])([A-Za-z]'?)(?![A-Za-zÀ-ỹ0-9'])\s*(?:tại|ở|=))\s*\{?([A-Z])\}?\b(?:\s*\(\s*và\s+([A-Z])([A-Z])\s*\))?/
    );
    if (interSymMatch || interLineThroughMatch || interMatchA || interMatchB) {
      const point = interSymMatch
        ? interSymMatch[1]
        : interLineThroughMatch
        ? interLineThroughMatch[5]
        : interMatchA
        ? interMatchA[1]
        : interMatchB![7];
      const line1P1 = interSymMatch
        ? interSymMatch[2]
        : interLineThroughMatch
        ? interLineThroughMatch[1]
        : interMatchA
        ? interMatchA[2]
        : interMatchB![1];
      const line1P2 = interSymMatch
        ? interSymMatch[3]
        : interLineThroughMatch
        ? interLineThroughMatch[2]
        : interMatchA
        ? interMatchA[3]
        : interMatchB![2];
      const line2P1 = interSymMatch
        ? interSymMatch[4]
        : interLineThroughMatch
        ? interLineThroughMatch[3]
        : interMatchA
        ? interMatchA[4]
        : interMatchB![3] || interMatchB![5];
      const line2P2 = interSymMatch
        ? interSymMatch[5]
        : interLineThroughMatch
        ? interLineThroughMatch[4]
        : interMatchA
        ? interMatchA[5]
        : interMatchB![4] || interMatchB![6];
      const line3P1 = interMatchB?.[8];
      const line3P2 = interMatchB?.[9];

      addStep({
        originalSentence: partLabel ? `${partLabel}) ${clause}` : clause,
        commandType: 'INTERSECTION',
        geogebraCode: `GiaoDiem(${point}, ${line1P1}${line1P2}, ${line2P1}${line2P2})`,
        params: { point, line1P1, line1P2, line2P1, line2P2, line3P1, line3P2, partLabel },
        pedagogicalNote: `Nối hai đường ${line1P1}${line1P2} và ${line2P1}${line2P2}, đánh dấu điểm cắt nhau của chúng là giao điểm ${point}.`,
        gtItem: `${point} = ${line1P1}${line1P2} ∩ ${line2P1}${line2P2}`,
      });
      continue;
    }

    // 12. CIRCLE
    const circleMatch = clause.match(
      /(?:đường tròn|cung tròn)\s*(?:\(\s*([A-Z])\s*[;,]\s*(\d+(?:\.\d+)?|[A-Z]{2})\s*(?:cm)?\s*\)|tâm\s+([A-Z])\s+(?:bán kính|có bán kính)\s+(\d+(?:\.\d+)?|[A-Z]{2})\s*(?:cm)?)/i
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

    // 13. ADDITIONAL RAY AT EXISTING VERTEX OR STANDALONE ANGLE
    const plainAngleClause = stripAngleHats(clause);

    // 13A. Single opposite ray ("Vẽ tia Oz là tia đối của tia Ox" / "Cx là tia đối của tia CB" / "Kẻ tia đối Cx của tia CB")
    const singleOppRayMatch =
      plainAngleClause.match(
        /(?:(?:[Cc]ho|[Vv]ẽ|[Kk]ẻ|[Dd]ựng|[Ll]ấy|[Gg]ọi)\s+)?(?:tia\s+)?([A-Z])([a-z]'?)(?![A-Za-zÀ-ỹ0-9'])\s+là\s+tia\s+đối(?:\s+của)?\s+(?:tia\s+)?([A-Z])([A-Za-z]'?)(?![A-Za-zÀ-ỹ0-9'])/
      ) ||
      plainAngleClause.match(
        /(?:(?:[Cc]ho|[Vv]ẽ|[Kk]ẻ|[Dd]ựng)\s+)?tia\s+đối\s+(?:tia\s+)?([A-Z])([a-z]'?)(?![A-Za-zÀ-ỹ0-9'])\s+(?:của\s+)?(?:tia\s+)?([A-Z])([A-Za-z]'?)(?![A-Za-zÀ-ỹ0-9'])/
      );
    if (singleOppRayMatch && singleOppRayMatch[1] === singleOppRayMatch[3]) {
      const vertex = singleOppRayMatch[1];
      const newRay = singleOppRayMatch[2];
      const refRay = singleOppRayMatch[4];
      addStep({
        originalSentence: partLabel ? `${partLabel}) ${clause}` : clause,
        commandType: 'RAY_ANGLE',
        geogebraCode: `TiaDoi(${vertex}${newRay}, ${vertex}${refRay})`,
        params: {
          vertex,
          refRay,
          newRay,
          degrees: 180,
          isOpposite: true,
          exactLabel: false,
          partLabel,
        },
        pedagogicalNote: `Kéo dài tia ${vertex}${refRay} ngược qua gốc ${vertex} để được tia đối ${vertex}${newRay}.`,
        gtItem: `${vertex}${newRay} là tia đối của tia ${vertex}${refRay}`,
      });
      continue;
    }

    const plainAngleDef = !/(?:△|tam\s+giác)/i.test(plainAngleClause)
      ? plainAngleClause.match(
          /(?:[Gg]óc|∠)?\s*\b([a-zA-Z])([A-Z])([a-zA-Z]'?)(?![A-Za-zÀ-ỹ0-9'])(?:\s+(?:nhọn|tù|vuông|bẹt))?(?:\s*(?:=|có\s+số\s+đo(?:\s+bằng)?|bằng)\s*)(\d+(?:\.\d+)?)\s*°/
        )
      : null;

    // 13B. Draw an additional ray at an already-known vertex with specific degrees ("Vẽ tia Oz sao cho xÔz = 60°", "Vẽ tia Oz nằm giữa Ox và Oy...", "Vẽ tia Oz cùng phía Oy sao cho xÔz = 110°")
    const rayDrawMatch = !/(?:△|tam\s+giác)/i.test(plainAngleClause)
      ? plainAngleClause.match(
          /(?:[Vv]ẽ|[Kk]ẻ|[Dd]ựng])\s+(?:thêm\s+)?tia\s+([A-Z])([a-z]'?)(?![A-Za-zÀ-ỹ0-9'])/
        )
      : null;
    if (rayDrawMatch && plainAngleDef) {
      const vertex = rayDrawMatch[1];
      const drawnRay = rayDrawMatch[2];
      const r1 = plainAngleDef[1];
      const angV = plainAngleDef[2];
      const r2 = plainAngleDef[3];
      const degrees = parseFloat(plainAngleDef[4]);
      const raysAtV = knownRays[vertex] || [];
      if (angV === vertex && (r1 === drawnRay || r2 === drawnRay)) {
        const refRay = r1 === drawnRay ? r2 : r1;
        const hasRefAlready = raysAtV.includes(refRay) || (knownAngle?.vertex === vertex && (knownAngle.ray1 === refRay || knownAngle.ray2 === refRay));
        const betweenMatch = plainAngleClause.match(/nằm\s+(?:giữa\s+(?:hai\s+tia\s+)?[A-Z]([a-z]'?)\s+và\s+[A-Z]([a-z]'?)|trong\s+(?:góc\s+)?([a-zA-Z])([A-Z])([a-zA-Z]'?))/i);
        const sameSideMatch = plainAngleClause.match(/cùng\s+phía(?:\s+với)?\s+(?:tia\s+)?[A-Z]([a-z]'?)/i);
        const oppSideMatch = plainAngleClause.match(/(?:nửa\s+mặt\s+phẳng\s+đối|khác\s+phía|ngược\s+phía|hai\s+nửa\s+mặt\s+phẳng\s+đối\s+nhau).*?(?:tia\s+)?[A-Z]([a-z]'?)/i);

        let betweenRay: string | undefined;
        if (betweenMatch) {
          if (betweenMatch[1] && betweenMatch[2]) {
            betweenRay = betweenMatch[1] === refRay ? betweenMatch[2] : betweenMatch[1];
          } else if (betweenMatch[3] && betweenMatch[5]) {
            betweenRay = betweenMatch[3] === refRay ? betweenMatch[5] : betweenMatch[3];
          }
        }
        const sameSideAs = sameSideMatch?.[1] && sameSideMatch[1] !== refRay ? sameSideMatch[1] : raysAtV.find((r) => r !== refRay && r !== drawnRay);
        const oppositeSideAs = oppSideMatch?.[1] && oppSideMatch[1] !== refRay ? oppSideMatch[1] : undefined;

        if (hasRefAlready || raysAtV.length > 0 || betweenRay || sameSideAs || oppositeSideAs) {
          const angLabel = formatAngleHat(`${r1}${vertex}${r2}`);
          const isRight = Math.abs(degrees - 90) < 1e-3;
          addStep({
            originalSentence: partLabel ? `${partLabel}) ${clause}` : clause,
            commandType: 'RAY_ANGLE',
            geogebraCode: `TiaGoc(${vertex}${drawnRay}, ${vertex}${refRay}, ${degrees}°)`,
            params: {
              vertex,
              refRay,
              newRay: drawnRay,
              degrees,
              betweenRay,
              sameSideAs,
              oppositeSideAs,
              isRight,
              exactLabel: true,
              partLabel,
            },
            pedagogicalNote: `Từ gốc ${vertex}, dùng thước đo góc đặt cạnh trùng với tia ${vertex}${refRay} và đánh dấu dựng tia ${vertex}${drawnRay} sao cho ${angLabel} = ${degrees}°.`,
            gtItem: `${angLabel} = ${degrees}°`,
          });
          continue;
        }
      }
    }

    const plainAngleKind =
      !plainAngleDef && !/(?:△|tam\s+giác|phân\s+giác|vuông\s+góc|⊥|\/\/|song\s+song)/i.test(plainAngleClause)
        ? plainAngleClause.match(
            /(?:[Cc]ho|[Vv]ẽ|[Dd]ựng)\s+(?:(?:góc\s+(?:(nhọn|tù|vuông|bẹt)\s+)?)|(?:∠\s*))([a-zA-Z])([A-Z])([a-zA-Z]'?)(?![A-Za-zÀ-ỹ0-9'])(?:\s+(nhọn|tù|vuông|bẹt|khác\s+góc\s+bẹt))?/
          ) ||
          plainAngleClause.match(
            /(?:[Cc]ho|[Vv]ẽ|[Dd]ựng)\s+([a-zA-Z])([A-Z])([a-zA-Z]'?)(?![A-Za-zÀ-ỹ0-9'])\s+(nhọn|tù|vuông|bẹt|khác\s+góc\s+bẹt)/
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

    // 14. SEGMENT WITH OR WITHOUT LENGTH ("Cho đoạn thẳng AB dài 6cm" / "AB = 5cm" / "Cho đoạn thẳng AB")
    const segLenMatch = clause.match(
      /(?:đoạn\s+thẳng|đoạn|cạnh)?\s*\b([A-Z])([A-Z])\b(?:\s+có\s+độ\s+dài(?:\s+bằng)?|\s+dài|\s*=)\s*(\d+(?:\.\d+)?)\s*cm/i
    );
    const bareSegMatch = !segLenMatch
      ? clause.match(/^(?:cho|vẽ|kẻ|dựng)\s+đoạn\s+(?:thẳng\s+)?([A-Z])([A-Z])\b(?:\s+bất\s+k[ìỳ])?$/i)
      : null;
    if (segLenMatch || bareSegMatch) {
      const from = (segLenMatch || bareSegMatch)![1];
      const to = (segLenMatch || bareSegMatch)![2];
      const lengthCm = segLenMatch ? parseFloat(segLenMatch[3]) : undefined;
      addStep({
        originalSentence: clause,
        commandType: 'SEGMENT',
        geogebraCode: lengthCm ? `DoanThang(${from}, ${to}, doDai=${lengthCm}cm)` : `DoanThang(${from}, ${to})`,
        params: { from, to, lengthCm },
        pedagogicalNote: lengthCm
          ? `Dùng thước thẳng có chia vạch xăng-ti-mét vẽ đoạn thẳng ${from}${to} có độ dài đúng ${lengthCm} cm.`
          : `Dùng thước thẳng vẽ đoạn thẳng ${from}${to}.`,
        gtItem: lengthCm ? `${from}${to} = ${lengthCm}cm` : `Đoạn thẳng ${from}${to}`,
      });
      continue;
    }

    // 15. CONNECT TWO POINTS OR DRAW SINGLE RAY
    const connectMatchA = clause.match(/(?:nối|kẻ|vẽ)\s+(?:hai\s+điểm\s+|điểm\s+)?([A-Z])\s*(?:với|và|đến)\s*([A-Z])\b/i);
    const connectMatchB = clause.match(/(?:nối|kẻ|vẽ)\s+(?:đoạn\s+thẳng|đoạn|cạnh|tia|đường\s+thẳng)?\s*([A-Z])([A-Za-z]'?)(?![A-Za-zÀ-ỹ0-9'])/i);
    if (connectMatchA || connectMatchB) {
      const from = connectMatchA ? connectMatchA[1] : connectMatchB![1];
      const to = connectMatchA ? connectMatchA[2] : connectMatchB![2];
      const isRay = /\btia\b/i.test(lower) || /^[a-z]/.test(to);
      if (isRay) {
        registerRay(from, to);
        // If a subsequent clause constructs an angle at vertex `from` using ray `to`, avoid emitting a duplicate standalone step
        const hasAngleLater = clauses.slice(clauseIdx + 1).some((nextC) => {
          const plainNext = stripAngleHats(nextC.text);
          return (
            extractAngleMeasurements(nextC.text).some((m) => {
              const s = stripHat(m.raw);
              return s.includes(from) && s.includes(to.replace(/'/g, ''));
            }) ||
            new RegExp(`góc\\s*(?:nhọn|tù|vuông|bẹt)?\\s*[a-zA-Z]?${from}[a-zA-Z]'?`, 'i').test(plainNext)
          );
        });
        if (hasAngleLater) {
          continue;
        }
      }
      addStep({
        originalSentence: clause,
        commandType: 'CONNECT',
        geogebraCode: isRay ? `Tia(${from}${to})` : `Noi(${from}, ${to})`,
        params: { from, to, isRay },
        pedagogicalNote: isRay
          ? `Đặt thước thẳng đi qua gốc ${from}, vạch tia ${from}${to} kéo dài về phía ${to}.`
          : `Đặt thước thẳng đi qua hai điểm ${from} và ${to}, kẻ đoạn thẳng nối ${from}${to}.`,
        gtItem: isRay ? `Tia ${from}${to}` : `Nối đoạn thẳng ${from}${to}`,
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
    validationWarning,
  };
}
