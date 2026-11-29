import { ParseResult, ParserMode } from '../types/geometry';
import { normalizeMathText } from './mathNormalizer';
import { buildQuizzesFromSteps, parseGeometryRuleBased } from './ruleParser';

export async function parseGeometryProblem(rawText: string, mode: ParserMode): Promise<ParseResult> {
  const normalizedText = normalizeMathText(rawText);

  if (mode === 'rule-based') {
    return parseGeometryRuleBased(normalizedText);
  }

  // Online Gemini AI mode via server-side proxy /api/parse-geometry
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
      const fallback = parseGeometryRuleBased(normalizedText);
      return {
        ...fallback,
        fallbackNotice: `Gemini AI tạm thời chưa phản hồi (${reason}). Đã tự động phân tích và dựng hình bằng bộ Rule-based nội bộ.`,
      };
    }

    const quizzes =
      Array.isArray(data.quizzes) && data.quizzes.length > 0
        ? data.quizzes
        : buildQuizzesFromSteps(data.steps);

    return {
      normalizedText,
      steps: data.steps,
      quizzes,
      source: 'gemini',
      modelUsed: data.modelUsed,
    };
  } catch (err: any) {
    globalThis.clearTimeout(timeoutId);
    const isTimeout = err?.name === 'AbortError';
    const fallback = parseGeometryRuleBased(normalizedText);
    return {
      ...fallback,
      fallbackNotice: `Gemini AI tạm thời chưa phản hồi (${
        isTimeout ? 'Hết thời gian chờ phản hồi từ Google AI' : err?.message || 'Lỗi kết nối'
      }). Đã tự động phân tích và dựng hình bằng bộ Rule-based nội bộ.`,
    };
  }
}
