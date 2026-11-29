import { useCallback, useEffect, useRef, useState } from 'react';

// TypeScript declarations for Web Speech API (SpeechRecognition / webkitSpeechRecognition)
interface SpeechRecognitionAlternativeLike {
  transcript: string;
  confidence: number;
}

interface SpeechRecognitionResultLike {
  readonly isFinal: boolean;
  readonly length: number;
  [index: number]: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionResultListLike {
  readonly length: number;
  [index: number]: SpeechRecognitionResultLike;
}

interface SpeechRecognitionEventLike extends Event {
  readonly resultIndex: number;
  readonly results: SpeechRecognitionResultListLike;
}

interface SpeechRecognitionErrorEventLike extends Event {
  readonly error: string;
  readonly message?: string;
}

interface SpeechRecognitionInstanceLike extends EventTarget {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  start: () => void;
  stop: () => void;
  abort: () => void;
  onstart: ((this: SpeechRecognitionInstanceLike, ev: Event) => void) | null;
  onend: ((this: SpeechRecognitionInstanceLike, ev: Event) => void) | null;
  onerror: ((this: SpeechRecognitionInstanceLike, ev: SpeechRecognitionErrorEventLike) => void) | null;
  onresult: ((this: SpeechRecognitionInstanceLike, ev: SpeechRecognitionEventLike) => void) | null;
}

type SpeechRecognitionConstructorLike = new () => SpeechRecognitionInstanceLike;

declare global {
  interface Window {
    SpeechRecognition?: SpeechRecognitionConstructorLike;
    webkitSpeechRecognition?: SpeechRecognitionConstructorLike;
  }
}

const SUBSCRIPT_DIGITS: Record<string, string> = {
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

function toSubscript(digits: string): string {
  return digits
    .split('')
    .map((d) => SUBSCRIPT_DIGITS[d] || d)
    .join('');
}

function addAngleHat(letter: string): string {
  const upper = letter.toUpperCase();
  return `${upper}\u0302`.normalize('NFC');
}

/**
 * Formats Vietnamese spoken geometry phrases into clean Grade 7 textbook notation
 * (e.g. "tam giác a b c vuông tại a góc b bằng 60 độ" -> "△ABC vuông tại A, B̂ = 60°").
 */
export function formatSpokenGeometryText(raw: string): string {
  let text = raw.replace(/\s+/g, ' ').trim();
  if (!text) return '';

  const BOUNDARY_START = '(^|[\\s.,;:?!(\\[])';
  const BOUNDARY_END = '(?=[\\s.,;:?!)]|$)';

  // 1. Spoken punctuation
  text = text
    .replace(new RegExp(`${BOUNDARY_START}chấm phẩy${BOUNDARY_END}`, 'gi'), '$1; ')
    .replace(new RegExp(`${BOUNDARY_START}chấm${BOUNDARY_END}`, 'gi'), '$1. ')
    .replace(new RegExp(`${BOUNDARY_START}phẩy${BOUNDARY_END}`, 'gi'), '$1, ');

  // 2. Spoken units: degrees & centimeters
  text = text
    .replace(new RegExp(`(\\d+(?:[.,]\\d+)?)\\s*độ${BOUNDARY_END}`, 'gi'), '$1°')
    .replace(
      new RegExp(`(\\d+(?:[.,]\\d+)?)\\s*(?:xăng[\\s-]*ti[\\s-]*mét|xen[\\s-]*ti[\\s-]*mét|centimet|cm)${BOUNDARY_END}`, 'gi'),
      '$1cm'
    );

  // 3. Spoken triangles: "tam giác a b c" or "tam giác abc" -> "△ABC"
  text = text.replace(
    new RegExp(`${BOUNDARY_START}tam giác\\s+([a-zA-Z])\\s*([a-zA-Z])\\s*([a-zA-Z])${BOUNDARY_END}`, 'gi'),
    (_m, lead: string, a: string, b: string, c: string) =>
      `${lead}△${a.toUpperCase()}${b.toUpperCase()}${c.toUpperCase()}`
  );

  // 4. Spoken 3-letter angles: "góc b a c" or "góc x a b" -> "BÂC" / "xÂB"
  text = text.replace(
    new RegExp(`${BOUNDARY_START}góc\\s+([a-zA-Z])\\s*([a-zA-Z])\\s*([a-zA-Z])${BOUNDARY_END}`, 'gi'),
    (_m, lead: string, r1: string, v: string, r2: string) => {
      const p1 = /^[xyzmt]$/.test(r1.toLowerCase()) ? r1.toLowerCase() : r1.toUpperCase();
      const p2 = /^[xyzmt]$/.test(r2.toLowerCase()) ? r2.toLowerCase() : r2.toUpperCase();
      return `${lead}${p1}${addAngleHat(v)}${p2}`;
    }
  );

  // 5. Spoken single-vertex angles with optional subscript: "góc a 1" -> "Â₁", "góc b" -> "B̂"
  text = text.replace(
    new RegExp(`${BOUNDARY_START}góc\\s+([a-zA-Z])\\s*([0-9])?${BOUNDARY_END}`, 'gi'),
    (_m, lead: string, v: string, sub?: string) => `${lead}${addAngleHat(v)}${sub ? toSubscript(sub) : ''}`
  );

  // 6. Spoken geometry point/segment tokens after Vietnamese keywords (Unicode-safe boundaries)
  text = text.replace(
    new RegExp(`${BOUNDARY_START}(điểm|đỉnh|tại|tâm|qua|gọi)\\s+([a-zA-Z])${BOUNDARY_END}`, 'gi'),
    (_m, lead: string, kw: string, p: string) => `${lead}${kw} ${p.toUpperCase()}`
  );
  text = text.replace(
    new RegExp(
      `${BOUNDARY_START}(cạnh|đoạn thẳng|đoạn|đường thẳng|đường trung trực của|trung điểm của|tia phân giác|đường cao|đường trung tuyến|tia|kẻ|vẽ|nối|bán kính)\\s+([a-zA-Z])\\s+([a-zA-Z])${BOUNDARY_END}`,
      'gi'
    ),
    (_m, lead: string, kw: string, a: string, b: string) => `${lead}${kw} ${a.toUpperCase()}${b.toUpperCase()}`
  );
  text = text.replace(
    new RegExp(
      `${BOUNDARY_START}(cạnh|đoạn thẳng|đoạn|tia phân giác|đường cao|đường trung tuyến|kẻ|vẽ|nối|bán kính)\\s+([a-zA-Z]{2})${BOUNDARY_END}`,
      'gi'
    ),
    (_m, lead: string, kw: string, seg: string) => {
      if (/^(và|có|là|từ|ra|đi|về|cả|đó|nó|họ|ta|ba|am|em|in|do|ở)$/i.test(seg)) return _m;
      return `${lead}${kw} ${seg.toUpperCase()}`;
    }
  );
  text = text.replace(
    new RegExp(`${BOUNDARY_START}([a-zA-Z])\\s+với\\s+([a-zA-Z])${BOUNDARY_END}`, 'gi'),
    (_m, lead: string, a: string, b: string) => `${lead}${a.toUpperCase()} với ${b.toUpperCase()}`
  );

  // 7. Context-aware math relations (handles both "MH vuông góc với a b" and "m k vuông góc với a c")
  text = text
    .replace(
      new RegExp(
        `${BOUNDARY_START}([a-zA-Z])\\s*([a-zA-Z])\\s+vuông góc(?:\\s+với)?\\s+([a-zA-Z])\\s*([a-zA-Z])${BOUNDARY_END}`,
        'gi'
      ),
      (_m, lead: string, a1: string, a2: string, b1: string, b2: string) =>
        `${lead}${a1.toUpperCase()}${a2.toUpperCase()} ⊥ ${b1.toUpperCase()}${b2.toUpperCase()}`
    )
    .replace(
      new RegExp(
        `${BOUNDARY_START}([a-zA-Z])\\s*([a-zA-Z])\\s+song song(?:\\s+với)?\\s+([a-zA-Z])\\s*([a-zA-Z])${BOUNDARY_END}`,
        'gi'
      ),
      (_m, lead: string, a1: string, a2: string, b1: string, b2: string) => {
        const left = /^[xyzmt]$/.test(a2.toLowerCase()) ? `${a1.toUpperCase()}${a2.toLowerCase()}` : `${a1.toUpperCase()}${a2.toUpperCase()}`;
        const right = /^[xyzmt]$/.test(b2.toLowerCase()) ? `${b1.toUpperCase()}${b2.toLowerCase()}` : `${b1.toUpperCase()}${b2.toUpperCase()}`;
        return `${lead}${left} // ${right}`;
      }
    )
    .replace(
      /([A-ZÂB̂ĈD̂ÊĜĤÎĴK̂L̂M̂N̂ÔP̂Q̂R̂ŜT̂ÛV̂ŴX̂ŶẐ₀-₉]{1,4})\s+bằng\s+(\d+(?:[.,]\d+)?(?:°|cm)?|[A-Z△])/g,
      '$1 = $2'
    );

  // 8. Clean spacing around punctuation and capitalize sentence starts
  text = text
    .replace(/\s+([.,;:])/g, '$1')
    .replace(/([.,;:])([^\s])/g, '$1 $2')
    .replace(/\s{2,}/g, ' ')
    .trim();

  text = text.replace(/(^|[.!?]\s+)([a-zà-ỹ])/g, (_m, pre: string, ch: string) => pre + ch.toUpperCase());

  return text;
}

export interface UseSpeechRecognitionOptions {
  lang?: string;
  onFinalTranscript: (formattedText: string) => void;
}

export interface UseSpeechRecognitionResult {
  isSupported: boolean;
  isListening: boolean;
  interimText: string;
  errorMessage: string | null;
  startListening: () => void;
  stopListening: () => void;
  toggleListening: () => void;
  clearError: () => void;
}

export function useSpeechRecognition({
  lang = 'vi-VN',
  onFinalTranscript,
}: UseSpeechRecognitionOptions): UseSpeechRecognitionResult {
  const [isListening, setIsListening] = useState(false);
  const [interimText, setInterimText] = useState('');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const recognitionRef = useRef<SpeechRecognitionInstanceLike | null>(null);
  const onFinalRef = useRef(onFinalTranscript);
  onFinalRef.current = onFinalTranscript;

  const isSupported =
    typeof window !== 'undefined' && Boolean(window.SpeechRecognition || window.webkitSpeechRecognition);

  const stopListening = useCallback(() => {
    try {
      recognitionRef.current?.stop();
    } catch {
      // Ignore stop errors if already stopped
    }
    setIsListening(false);
    setInterimText('');
  }, []);

  const startListening = useCallback(() => {
    if (!isSupported) {
      setErrorMessage('Trình duyệt hiện tại chưa hỗ trợ nhận diện giọng nói. Hãy thử Chrome, Edge hoặc Safari.');
      return;
    }

    setErrorMessage(null);
    setInterimText('');

    const Ctor = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!Ctor) return;

    // Abort any stale instance
    if (recognitionRef.current) {
      try {
        recognitionRef.current.abort();
      } catch {
        // Ignore
      }
    }

    const recognition = new Ctor();
    recognition.lang = lang;
    recognition.continuous = true;
    recognition.interimResults = true;
    recognition.maxAlternatives = 1;

    recognition.onstart = () => {
      setIsListening(true);
      setErrorMessage(null);
    };

    recognition.onresult = (event: SpeechRecognitionEventLike) => {
      let interim = '';
      let finalChunk = '';

      for (let i = event.resultIndex; i < event.results.length; i++) {
        const res = event.results[i];
        const transcript = res[0]?.transcript || '';
        if (res.isFinal) {
          finalChunk += transcript + ' ';
        } else {
          interim += transcript;
        }
      }

      setInterimText(interim.trim());

      if (finalChunk.trim()) {
        const formatted = formatSpokenGeometryText(finalChunk);
        if (formatted) {
          onFinalRef.current(formatted);
        }
      }
    };

    recognition.onerror = (event: SpeechRecognitionErrorEventLike) => {
      const code = event.error;
      if (code === 'aborted') {
        setIsListening(false);
        setInterimText('');
        return;
      }
      if (code === 'not-allowed' || code === 'service-not-allowed') {
        setErrorMessage('Chưa được cấp quyền micro. Vui lòng bấm cho phép truy cập micro trên trình duyệt.');
      } else if (code === 'no-speech') {
        setErrorMessage('Chưa nghe thấy giọng đọc. Hãy nhấn lại nút Đọc đề và nói gần micro hơn.');
      } else if (code === 'audio-capture') {
        setErrorMessage('Không tìm thấy thiết bị micro trên máy của bạn.');
      } else if (code === 'network') {
        setErrorMessage('Lỗi kết nối dịch vụ nhận diện giọng nói. Vui lòng kiểm tra mạng.');
      } else {
        setErrorMessage('Không thể nhận diện giọng nói lúc này. Hãy thử lại hoặc gõ trực tiếp.');
      }
      setIsListening(false);
      setInterimText('');
    };

    recognition.onend = () => {
      setIsListening(false);
      setInterimText('');
    };

    recognitionRef.current = recognition;
    try {
      recognition.start();
    } catch {
      setIsListening(false);
      setErrorMessage('Không thể khởi động micro. Vui lòng thử bấm lại.');
    }
  }, [isSupported, lang]);

  const toggleListening = useCallback(() => {
    if (isListening) {
      stopListening();
    } else {
      startListening();
    }
  }, [isListening, startListening, stopListening]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      if (recognitionRef.current) {
        try {
          recognitionRef.current.abort();
        } catch {
          // Ignore
        }
        recognitionRef.current = null;
      }
    };
  }, []);

  return {
    isSupported,
    isListening,
    interimText,
    errorMessage,
    startListening,
    stopListening,
    toggleListening,
    clearError: () => setErrorMessage(null),
  };
}
