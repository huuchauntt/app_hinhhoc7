import { ParseResult, ParserMode } from '../types/geometry';
import { normalizeMathText } from './mathNormalizer';
import { buildQuizzesFromSteps, parseGeometryRuleBased } from './ruleParser';

export async function parseGeometryProblem(rawText: string, mode: ParserMode = 'hybrid'): Promise<ParseResult> {
  const normalizedText = normalizeMathText(rawText);

  if (mode === 'rule-based') {
    return parseGeometryRuleBased(normalizedText);
  }

  let precomputedRuleResult: ParseResult | null = null;
  if (mode === 'hybrid') {
    precomputedRuleResult = parseGeometryRuleBased(normalizedText);
    const hasUnrecognized =
      Array.isArray(precomputedRuleResult.unrecognizedClauses) &&
      precomputedRuleResult.unrecognizedClauses.length > 0;
    if (!hasUnrecognized && precomputedRuleResult.steps.length > 0) {
      return precomputedRuleResult;
    }
  }

  // Online Gemini AI mode (explicit 'gemini' or 'hybrid' fallback when rule-based has unrecognized clauses)
  const controller = new AbortController();
  const timeoutId = globalThis.setTimeout(() => controller.abort(), 20000);
  try {
    const response = await fetch('/api/parse-geometry', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ problemText: normalizedText }),
      signal: controller.signal,
    });
    globalThis.clearTimeout(timeoutId);

    const contentType = response.headers.get('content-type') || '';
    const isJson = contentType.includes('application/json');
    const data = isJson ? await response.json().catch(() => ({})) : {};

    if (!isJson || !response.ok || !Array.isArray(data.steps) || data.steps.length === 0) {
      const reason = !isJson
        ? response.ok
          ? 'Môi trường xem trước tĩnh chưa bật máy chủ API'
          : `Máy chủ tạm thời gián đoạn (HTTP ${response.status})`
        : data?.error || `Máy chủ trả về mã lỗi ${response.status}`;
      const fallback = precomputedRuleResult ?? parseGeometryRuleBased(normalizedText);
      return {
        ...fallback,
        fallbackNotice: `Gemini AI tạm thời chưa phản hồi (${reason}). Đã tự động dùng bộ phân tích nội bộ cho các mệnh đề nhận diện được.`,
      };
    }

    const quizzes =
      Array.isArray(data.quizzes) && data.quizzes.length > 0
        ? data.quizzes
        : buildQuizzesFromSteps(data.steps);

    let validationWarning: string | undefined;
    for (const st of data.steps as any[]) {
      const p = st?.params;
      if (p?.validationWarning) {
        validationWarning = p.validationWarning;
        break;
      }
      if (Array.isArray(p?.vertices) && p.vertices.length === 3 && p?.sideLengths) {
        const [v0, v1, v2] = p.vertices as string[];
        const sl = p.sideLengths as Record<string, number>;
        const s01 = sl[`${v0}${v1}`] ?? sl[`${v1}${v0}`];
        const s12 = sl[`${v1}${v2}`] ?? sl[`${v2}${v1}`];
        const s02 = sl[`${v0}${v2}`] ?? sl[`${v2}${v0}`];
        if (s01 !== undefined && s12 !== undefined && s02 !== undefined) {
          const sorted = [s01, s12, s02].sort((a, b) => a - b);
          if (sorted[0] <= 0 || sorted[0] + sorted[1] <= sorted[2] + 1e-9) {
            validationWarning = `Ba đoạn thẳng không thỏa mãn bất đẳng thức tam giác (${sorted[0]} + ${sorted[1]} ≤ ${sorted[2]}). Không thể dựng được △${v0}${v1}${v2}.`;
            p.triangleInequalityError = true;
            p.validationWarning = validationWarning;
            break;
          }
        }
      }
    }

    return {
      normalizedText,
      steps: data.steps,
      quizzes,
      source: 'gemini',
      modelUsed: data.modelUsed,
      validationWarning,
    };
  } catch (err: any) {
    globalThis.clearTimeout(timeoutId);
    const isTimeout = err?.name === 'AbortError';
    const fallback = precomputedRuleResult ?? parseGeometryRuleBased(normalizedText);
    return {
      ...fallback,
      fallbackNotice: `Gemini AI tạm thời chưa phản hồi (${
        isTimeout ? 'Hết thời gian chờ phản hồi từ Google AI' : err?.message || 'Lỗi kết nối'
      }). Đã tự động dùng bộ phân tích nội bộ cho các mệnh đề nhận diện được.`,
    };
  }
}
