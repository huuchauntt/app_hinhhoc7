import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, BookOpen, ChevronDown, ChevronUp, Cpu, Eraser, Loader2, Mic, Play, Sparkles, Square, Wand2, X } from 'lucide-react';
import { ParserMode } from '../types/geometry';
import { hasLatexSyntax, preprocessMathText } from '../engine/mathNormalizer';
import { MATH_KEYBOARD_KEYS, QUICK_TEMPLATES, SAMPLE_PROBLEMS } from '../engine/sampleProblems';
import { soundEngine } from '../utils/sound';
import { useSpeechRecognition } from '../utils/speechGeometry';

interface ProblemInputPanelProps {
  problemText: string;
  onChangeText: (text: string) => void;
  parserMode: ParserMode;
  onParserModeChange: (mode: ParserMode) => void;
  onAnalyze: (textOverride?: string, modeOverride?: ParserMode) => void;
  isAnalyzing: boolean;
  parseMeta: {
    source: 'rule-based' | 'gemini';
    modelUsed?: string;
    fallbackNotice?: string;
    unrecognizedClauses?: string[];
    validationWarning?: string;
  } | null;
  collapsed?: boolean;
  onToggleCollapse?: () => void;
  embedded?: boolean;
  onInputFocusChange?: (focused: boolean) => void;
}

export const ProblemInputPanel: React.FC<ProblemInputPanelProps> = ({
  problemText,
  onChangeText,
  parserMode,
  onParserModeChange,
  onAnalyze,
  isAnalyzing,
  parseMeta,
  collapsed = false,
  onToggleCollapse,
  embedded = false,
  onInputFocusChange,
}) => {
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const problemTextRef = useRef(problemText);
  problemTextRef.current = problemText;
  const prevLengthRef = useRef(problemText.length);
  const replaceSampleOnSpeechRef = useRef(false);
  const focusScrollTimerRef = useRef<number | null>(null);
  const blurTimerRef = useRef<number | null>(null);
  const pendingCursorRef = useRef<{
    pos: number;
    parentEl: HTMLElement | null;
    parentScrollTop: number;
    winY: number;
  } | null>(null);

  const [showTemplates, setShowTemplates] = useState(false);
  const [showAdvancedOptions, setShowAdvancedOptions] = useState(false);
  const [pasteNotice, setPasteNotice] = useState<string | null>(null);
  const [debouncedText, setDebouncedText] = useState(problemText);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedText(problemText);
    }, 300);
    return () => window.clearTimeout(timer);
  }, [problemText]);

  useEffect(() => {
    return () => {
      if (focusScrollTimerRef.current !== null) {
        window.clearTimeout(focusScrollTimerRef.current);
      }
      if (blurTimerRef.current !== null) {
        window.clearTimeout(blurTimerRef.current);
      }
    };
  }, []);

  const getScrollableParent = useCallback((el: HTMLElement | null): HTMLElement | null => {
    let cur = el?.parentElement || null;
    while (cur && cur !== document.body && cur !== document.documentElement) {
      const style = window.getComputedStyle(cur);
      if (/(auto|scroll)/.test(style.overflowY) && cur.scrollHeight > cur.clientHeight) {
        return cur;
      }
      cur = cur.parentElement;
    }
    return null;
  }, []);

  const syncTextareaHeight = useCallback(
    (forceMeasure = false) => {
      const ta = textareaRef.current;
      if (!ta) return;

      const currentLength = problemTextRef.current.length;
      const isGrowingOrSame = currentLength >= prevLengthRef.current;
      prevLengthRef.current = currentLength;

      if (!forceMeasure && isGrowingOrSame && ta.style.height && ta.scrollHeight <= ta.clientHeight) {
        return;
      }

      const parentEl = getScrollableParent(ta);
      const prevParentTop = parentEl ? parentEl.scrollTop : 0;
      const prevWinY = window.scrollY;

      ta.style.height = 'auto';
      const nextHeight = Math.max(88, ta.scrollHeight + 2);
      ta.style.height = `${nextHeight}px`;

      if (parentEl) {
        parentEl.scrollTop = prevParentTop;
      }
      if (window.scrollY !== prevWinY) {
        window.scrollTo(window.scrollX, prevWinY);
      }
    },
    [getScrollableParent]
  );

  // Auto-fit textarea height to full problem content AND restore cursor/scroll with zero jump after symbol insertion
  useLayoutEffect(() => {
    syncTextareaHeight();
    const pending = pendingCursorRef.current;
    const ta = textareaRef.current;
    if (pending && ta) {
      pendingCursorRef.current = null;
      if (document.activeElement !== ta) {
        ta.focus({ preventScroll: true });
      }
      ta.setSelectionRange(pending.pos, pending.pos);
      if (pending.parentEl && pending.parentEl.scrollTop !== pending.parentScrollTop) {
        pending.parentEl.scrollTop = pending.parentScrollTop;
      }
      if (window.scrollY !== pending.winY) {
        window.scrollTo(window.scrollX, pending.winY);
      }
    }
  }, [problemText, collapsed, syncTextareaHeight]);

  // Also re-fit height when panel width changes (e.g. toggling PC/Mobile or resizing window)
  useEffect(() => {
    const ta = textareaRef.current;
    if (!ta || typeof ResizeObserver === 'undefined') return;
    let lastWidth = ta.clientWidth;
    const observer = new ResizeObserver(() => {
      if (ta.clientWidth !== lastWidth) {
        lastWidth = ta.clientWidth;
        syncTextareaHeight(true);
      }
    });
    observer.observe(ta);
    return () => observer.disconnect();
  }, [collapsed, syncTextareaHeight]);

  const preprocessPreview = useMemo(() => preprocessMathText(debouncedText), [debouncedText]);
  const latexDetected = useMemo(() => hasLatexSyntax(debouncedText), [debouncedText]);

  // Automatically reflect "__custom__" when student edits text manually
  const selectedSampleId = useMemo(() => {
    const trimmed = problemText.trim();
    const matched = SAMPLE_PROBLEMS.find((s) => s.text.trim() === trimmed);
    return matched ? matched.id : '__custom__';
  }, [problemText]);

  const handleSpeechFinal = useCallback(
    (spokenChunk: string) => {
      const current = replaceSampleOnSpeechRef.current ? '' : problemTextRef.current.trim();
      replaceSampleOnSpeechRef.current = false;
      if (!current) {
        onChangeText(spokenChunk);
        return;
      }
      const needsSeparator = !/[.,;:!?]$/.test(current);
      const merged = `${current}${needsSeparator ? '. ' : ' '}${spokenChunk}`;
      onChangeText(merged);
    },
    [onChangeText]
  );

  const {
    isSupported: isSpeechSupported,
    isListening,
    interimText,
    errorMessage: speechError,
    stopListening,
    toggleListening,
    clearError: clearSpeechError,
  } = useSpeechRecognition({
    lang: 'vi-VN',
    onFinalTranscript: handleSpeechFinal,
  });

  const handleToggleVoice = () => {
    soundEngine.playClick();
    if (!isListening) {
      // If textarea still has an unedited sample problem, replace it cleanly when student starts speaking
      replaceSampleOnSpeechRef.current = selectedSampleId !== '__custom__';
    }
    toggleListening();
  };

  const insertAtCursor = (snippet: string, addSpaceIfNeeded = false, combinePrev = false) => {
    soundEngine.playClick();
    const ta = textareaRef.current;
    if (!ta) {
      const nextRaw =
        problemText + (addSpaceIfNeeded && problemText && !problemText.endsWith(' ') ? ' ' : '') + snippet;
      onChangeText(combinePrev ? nextRaw.normalize('NFC') : nextRaw);
      return;
    }
    const parentEl = getScrollableParent(ta);
    const parentScrollTop = parentEl ? parentEl.scrollTop : 0;
    const winY = window.scrollY;

    const start = ta.selectionStart ?? problemText.length;
    const end = ta.selectionEnd ?? problemText.length;
    const before = problemText.slice(0, start);
    const after = problemText.slice(end);
    const prefix = addSpaceIfNeeded && before.length > 0 && !/\s$/.test(before) ? ' ' : '';

    let mergedBefore = before + prefix + snippet;
    if (combinePrev) {
      mergedBefore = mergedBefore.normalize('NFC');
    }
    const next = mergedBefore + after;
    const nextPos = mergedBefore.length;

    pendingCursorRef.current = {
      pos: nextPos,
      parentEl,
      parentScrollTop,
      winY,
    };
    onChangeText(next);
  };

  const handlePaste = (e: React.ClipboardEvent<HTMLTextAreaElement>) => {
    const pasted = e.clipboardData.getData('text');
    if (pasted && hasLatexSyntax(pasted)) {
      e.preventDefault();
      const result = preprocessMathText(pasted);
      insertAtCursor(result.normalized, false);
      const summary = result.replacements.map((r) => `${r.label} → ${r.symbol}`).slice(0, 4).join(' · ');
      setPasteNotice(
        summary
          ? `Đã tự chuyển ký hiệu: ${summary}`
          : 'Đã tự động chuẩn hóa ký hiệu Toán học.'
      );
      setTimeout(() => setPasteNotice(null), 4000);
    }
  };

  const handleSelectSample = (sampleId: string) => {
    if (sampleId === '__custom__') return;
    const found = SAMPLE_PROBLEMS.find((s) => s.id === sampleId);
    if (!found) return;
    soundEngine.playClick();
    onChangeText(found.text);
    onAnalyze(found.text);
  };

  const handleManualNormalize = () => {
    soundEngine.playClick();
    const latestNormalized = preprocessMathText(problemText).normalized;
    onChangeText(latestNormalized);
    setPasteNotice('Đã chuyển đổi ký hiệu sang chuẩn SGK Toán 7.');
    setTimeout(() => setPasteNotice(null), 2500);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter' && problemText.trim() && !isAnalyzing) {
      e.preventDefault();
      soundEngine.playStep();
      onAnalyze();
    }
  };

  // Compact collapsed view on PC so StepListPanel gets maximum vertical space
  if (collapsed && onToggleCollapse) {
    return (
      <section className="bg-white border border-slate-200 rounded-xl p-3 flex flex-col gap-2 shrink-0">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <BookOpen className="w-4 h-4 text-sky-600 shrink-0" />
            <h2 className="text-sm font-semibold text-slate-900 truncate">Đề bài hiện tại</h2>
          </div>
          <button
            type="button"
            onClick={() => {
              soundEngine.playClick();
              onToggleCollapse();
            }}
            className="min-h-[34px] px-2.5 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-semibold text-sky-700 inline-flex items-center gap-1 whitespace-nowrap shrink-0 transition-colors"
          >
            Sửa đề
            <ChevronDown className="w-3.5 h-3.5" />
          </button>
        </div>
        <p className="text-xs text-slate-700 leading-relaxed line-clamp-2" title={problemText}>
          {problemText || 'Chưa nhập đề bài.'}
        </p>
      </section>
    );
  }

  return (
    <section
      className={`bg-white flex flex-col gap-3 shrink-0 ${
        embedded ? 'p-3' : 'border border-slate-200 rounded-xl p-3.5 sm:p-4'
      }`}
    >
      {/* Header Row: Title + Sample Selector + Optional Collapse */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <BookOpen className="w-4 h-4 text-sky-600 shrink-0" />
          <h2 className="text-sm font-semibold text-slate-900 whitespace-nowrap">Nhập đề bài Hình học 7</h2>
        </div>

        <div className="flex items-center gap-1.5 min-w-0 max-w-full">
          <select
            aria-label="Chọn đề mẫu Toán 7"
            value={selectedSampleId}
            onChange={(e) => handleSelectSample(e.target.value)}
            className="min-h-[38px] max-w-[195px] sm:max-w-[205px] truncate rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-xs font-medium text-slate-800 hover:border-slate-300 focus:outline-none focus:ring-2 focus:ring-sky-500/30"
          >
            <option value="__custom__">Đề tự nhập</option>
            {SAMPLE_PROBLEMS.map((s) => (
              <option key={s.id} value={s.id}>
                {s.title}
              </option>
            ))}
          </select>

          {onToggleCollapse && (
            <button
              type="button"
              onClick={() => {
                soundEngine.playClick();
                onToggleCollapse();
              }}
              title="Thu gọn khung nhập đề để xem rộng danh sách bước"
              aria-label="Thu gọn khung nhập đề"
              className="min-w-[38px] min-h-[38px] inline-flex items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 hover:text-slate-900 transition-colors shrink-0"
            >
              <ChevronUp className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* Textarea */}
      <div className="space-y-1.5">
        <div className="relative">
          <textarea
            ref={textareaRef}
            rows={3}
            value={problemText}
            onChange={(e) => {
              replaceSampleOnSpeechRef.current = false;
              onChangeText(e.target.value);
            }}
            onFocus={() => {
              if (blurTimerRef.current !== null) {
                window.clearTimeout(blurTimerRef.current);
                blurTimerRef.current = null;
              }
              onInputFocusChange?.(true);
              if (focusScrollTimerRef.current !== null) {
                window.clearTimeout(focusScrollTimerRef.current);
              }
              focusScrollTimerRef.current = window.setTimeout(() => {
                focusScrollTimerRef.current = null;
                textareaRef.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
              }, 150);
            }}
            onBlur={() => {
              if (blurTimerRef.current !== null) {
                window.clearTimeout(blurTimerRef.current);
              }
              blurTimerRef.current = window.setTimeout(() => {
                blurTimerRef.current = null;
                if (document.activeElement !== textareaRef.current) {
                  onInputFocusChange?.(false);
                }
              }, 120);
            }}
            onPaste={handlePaste}
            onKeyDown={handleKeyDown}
            placeholder="Nhập, dán hoặc bấm Đọc đề để đọc bằng giọng nói (ví dụ: Cho tam giác ABC cân tại A, gọi M là trung điểm BC...)"
            className={`w-full rounded-lg border bg-slate-50/50 pl-3 pr-10 py-2.5 text-sm leading-relaxed text-slate-900 placeholder:text-slate-500 focus:bg-white focus:outline-none focus:ring-2 resize-none overflow-hidden min-h-[88px] transition-colors ${
              isListening
                ? 'border-red-400 focus:border-red-500 focus:ring-red-500/20'
                : 'border-slate-200 focus:border-sky-500 focus:ring-sky-500/20'
            }`}
          />
          {problemText.trim().length > 0 && (
            <button
              type="button"
              onClick={() => {
                soundEngine.playClick();
                if (isListening) stopListening();
                replaceSampleOnSpeechRef.current = false;
                onChangeText('');
              }}
              title="Xóa nội dung đề"
              aria-label="Xóa nội dung đề"
              className="absolute top-2 right-2 min-w-[32px] min-h-[32px] inline-flex items-center justify-center rounded-md bg-white/90 text-slate-500 hover:text-slate-800 hover:bg-slate-200/70 transition-colors"
            >
              <Eraser className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* Voice Dictation Row (Web SpeechRecognition API) */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            onClick={handleToggleVoice}
            title={
              isListening
                ? 'Dừng ghi âm giọng nói'
                : isSpeechSupported
                ? 'Đọc đề bài Hình học bằng giọng nói tiếng Việt'
                : 'Trình duyệt hiện tại chưa hỗ trợ nhận diện giọng nói'
            }
            className={`min-h-[38px] px-3 rounded-lg border text-xs font-semibold inline-flex items-center gap-1.5 transition-all whitespace-nowrap ${
              isListening
                ? 'bg-red-50 border-red-300 text-red-700 hover:bg-red-100'
                : isSpeechSupported
                ? 'bg-white border-sky-200 text-sky-700 hover:bg-sky-50 hover:border-sky-300'
                : 'bg-slate-50 border-slate-200 text-slate-500'
            }`}
          >
            {isListening ? (
              <>
                <span className="w-2 h-2 rounded-full bg-red-600 animate-pulse shrink-0" />
                <Square className="w-3.5 h-3.5 fill-current shrink-0" />
                Dừng đọc
              </>
            ) : (
              <>
                <Mic className="w-3.5 h-3.5 shrink-0" />
                Đọc đề bằng giọng nói
              </>
            )}
          </button>

          <span className="text-[11px] text-slate-500">
            {isListening ? 'Nói “chấm” để ngắt câu' : 'Hỗ trợ đọc △, góc, độ, cm'}
          </span>
        </div>

        {/* Live Interim Speech Transcript Preview */}
        {isListening && (
          <div className="px-3 py-2 rounded-lg bg-red-50/70 border border-red-200/80 text-xs text-red-900 flex items-start gap-2">
            <Mic className="w-3.5 h-3.5 text-red-600 shrink-0 mt-0.5 animate-pulse" />
            <p className="leading-relaxed break-words">
              {interimText ? (
                <>
                  <span className="font-semibold">Đang nghe: </span>
                  {interimText}
                </>
              ) : (
                'Đang nghe giọng đọc của bạn... Hãy đọc chậm rãi đề bài Hình học 7.'
              )}
            </p>
          </div>
        )}

        {/* Inline Speech Recognition Error Notice */}
        {speechError && (
          <div className="px-3 py-2 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-900 flex items-start justify-between gap-2">
            <span className="leading-relaxed">{speechError}</span>
            <button
              type="button"
              onClick={clearSpeechError}
              aria-label="Đóng thông báo micro"
              className="shrink-0 p-0.5 text-amber-700 hover:text-amber-950"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
      </div>

      {/* Live Regex LaTeX Pre-Processor Preview */}
      {(latexDetected || pasteNotice) && (
        <div className="px-3 py-2 rounded-lg bg-sky-50 border border-sky-200/80 text-xs text-sky-950 space-y-1.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-medium text-sky-900">
              {pasteNotice || 'Chuẩn hóa ký hiệu theo SGK Toán 7:'}
            </span>
            {latexDetected && (
              <button
                type="button"
                onClick={handleManualNormalize}
                className="inline-flex items-center gap-1 font-semibold text-sky-700 hover:text-sky-900 whitespace-nowrap shrink-0"
              >
                <Wand2 className="w-3.5 h-3.5" />
                Áp dụng ngay
              </button>
            )}
          </div>
          {latexDetected && preprocessPreview.replacements.length > 0 && (
            <div className="text-xs font-mono text-sky-800 leading-relaxed break-words">
              {preprocessPreview.replacements.map((r) => `${r.label} → ${r.symbol}`).join(' · ')}
            </div>
          )}
          {latexDetected && preprocessPreview.changed && (
            <p className="text-xs text-slate-700 pt-1 border-t border-sky-200/60 leading-relaxed break-words">
              {preprocessPreview.normalized}
            </p>
          )}
        </div>
      )}

      {/* Math Symbol Keyboard (Touch-friendly >= 40x40px targets, zero clipping) */}
      <div className="min-w-0">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
          <span className="text-xs font-medium text-slate-600">Bàn phím ký hiệu</span>
          <button
            type="button"
            onClick={() => {
              soundEngine.playClick();
              setShowTemplates((v) => !v);
            }}
            className="text-xs font-semibold text-sky-700 hover:text-sky-900 transition-colors whitespace-nowrap"
          >
            {showTemplates ? 'Ẩn mẫu câu' : 'Chèn mẫu câu'}
          </button>
        </div>

        <div className="flex flex-nowrap overflow-x-auto pb-1 sm:pb-0 sm:flex-wrap gap-1.5 [scrollbar-width:thin]">
          {MATH_KEYBOARD_KEYS.map((key) => (
            <button
              key={key.label}
              type="button"
              title={key.title}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => insertAtCursor(key.insert, false, Boolean(key.combinePrev))}
              className="shrink-0 min-w-[40px] min-h-[40px] px-2 rounded-lg border border-slate-200 bg-white text-sm font-mono font-medium text-slate-800 hover:bg-sky-50 hover:border-sky-300 hover:text-sky-800 active:scale-95 transition-all touch-manipulation"
            >
              {key.label}
            </button>
          ))}
        </div>

        {showTemplates && (
          <div className="mt-2 pt-2 border-t border-slate-100 flex flex-wrap gap-1.5">
            {QUICK_TEMPLATES.map((tpl) => (
              <button
                key={tpl.label}
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => insertAtCursor(tpl.text, true)}
                className="min-h-[38px] px-2.5 rounded-lg border border-slate-200 bg-slate-50 text-xs font-medium text-slate-700 hover:bg-sky-50 hover:border-sky-300 hover:text-sky-800 transition-colors whitespace-nowrap"
              >
                + {tpl.label}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Advanced Parser Mode Toggle & Primary Analyze CTA */}
      <div className="pt-2 border-t border-slate-100 flex flex-col gap-2">
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => {
              soundEngine.playClick();
              setShowAdvancedOptions((v) => !v);
            }}
            aria-expanded={showAdvancedOptions}
            className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-slate-800 transition-colors py-1"
          >
            <span>Tùy chọn nâng cao</span>
            {showAdvancedOptions ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
          </button>
          {!showAdvancedOptions && parserMode !== 'hybrid' && (
            <span className="text-[11px] font-medium text-sky-700">
              {parserMode === 'gemini' ? 'Chế độ: AI' : 'Chế độ: Nhanh'}
            </span>
          )}
        </div>

        {showAdvancedOptions && (
          <div className="flex flex-wrap items-center justify-between gap-2 pb-1">
            <span className="text-xs font-medium text-slate-600 whitespace-nowrap">Cách phân tích</span>
            <div className="inline-flex flex-wrap items-center p-0.5 bg-slate-100 rounded-lg border border-slate-200/80 max-w-full">
              <button
                type="button"
                onClick={() => {
                  soundEngine.playClick();
                  onParserModeChange('hybrid');
                }}
                title="Tự động dùng bộ phân tích nhanh và chỉ gọi AI khi gặp câu khó"
                className={`min-h-[36px] px-2.5 inline-flex items-center gap-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  parserMode === 'hybrid'
                    ? 'bg-white text-sky-800 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Wand2 className="w-3.5 h-3.5 shrink-0" />
                Tự động
              </button>
              <button
                type="button"
                onClick={() => {
                  soundEngine.playClick();
                  onParserModeChange('rule-based');
                }}
                className={`min-h-[36px] px-2.5 inline-flex items-center gap-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  parserMode === 'rule-based'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Cpu className="w-3.5 h-3.5 shrink-0" />
                Nhanh
              </button>
              <button
                type="button"
                onClick={() => {
                  soundEngine.playClick();
                  onParserModeChange('gemini');
                }}
                className={`min-h-[36px] px-2.5 inline-flex items-center gap-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  parserMode === 'gemini'
                    ? 'bg-white text-sky-800 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Sparkles className="w-3.5 h-3.5 shrink-0" />
                AI
              </button>
            </div>
          </div>
        )}

        <div className={embedded ? 'sticky bottom-0 z-10 bg-white/95 backdrop-blur-xs pt-1 pb-0.5 -mx-1 px-1' : ''}>
          <button
            type="button"
            disabled={isAnalyzing || !problemText.trim()}
            onClick={() => {
              if (isListening) stopListening();
              soundEngine.playStep();
              onAnalyze();
            }}
            className="w-full min-h-[46px] px-4 py-2.5 rounded-lg bg-sky-600 hover:bg-sky-700 disabled:bg-slate-300 disabled:text-slate-600 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap shadow-xs"
          >
            {isAnalyzing ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                {parserMode === 'gemini'
                  ? 'Đang đọc đề với AI...'
                  : parserMode === 'hybrid'
                  ? 'Đang phân tích thông minh...'
                  : 'Đang phân tích đề...'}
              </>
            ) : (
              <>
                <Play className="w-4 h-4 fill-current shrink-0" />
                Phân tích & Vẽ hình
              </>
            )}
          </button>
        </div>

        {!problemText.trim() && (
          <p className="text-xs text-slate-600 text-center">
            Hãy nhập đề bài hoặc chọn một đề mẫu ở trên để bắt đầu vẽ hình.
          </p>
        )}

        {parseMeta && (
          <div className="text-xs text-slate-600 leading-relaxed flex flex-col gap-2">
            {parseMeta.validationWarning && (
              <div
                role="alert"
                className="px-3 py-2 rounded-lg bg-amber-50 border border-amber-300 text-amber-950 flex items-start gap-2"
              >
                <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                <span>{parseMeta.validationWarning}</span>
              </div>
            )}

            {parseMeta.fallbackNotice ? (
              <div className="px-3 py-2 rounded-lg bg-amber-50 border border-amber-200 text-amber-900">
                {parseMeta.fallbackNotice}
              </div>
            ) : (
              <p>
                {parseMeta.source === 'gemini' ? (
                  <>
                    Đã phân tích bằng{' '}
                    <span className="font-semibold text-sky-800">
                      AI Thông minh ({parseMeta.modelUsed || 'Online'})
                    </span>
                  </>
                ) : (
                  <>
                    Đã dựng bằng <span className="font-semibold text-slate-800">bộ phân tích nhanh</span>
                  </>
                )}
              </p>
            )}

            {parseMeta.unrecognizedClauses && parseMeta.unrecognizedClauses.length > 0 && (
              <div
                role="status"
                className="px-3 py-2.5 rounded-lg bg-amber-50/90 border border-amber-200 text-amber-950 space-y-1.5"
              >
                <div className="flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                  <div className="min-w-0 space-y-1">
                    <p className="font-semibold text-amber-950 break-words">
                      Hệ thống chưa hiểu cụm:{' '}
                      <span className="font-normal">
                        [{parseMeta.unrecognizedClauses.map((c) => `“${c}”`).join('; ')}]
                      </span>
                    </p>
                    <p className="text-xs text-amber-900">
                      Thầy/em thử tách thành câu đơn ngắn hơn hoặc bật chế độ AI để nhận diện đầy đủ.
                    </p>
                  </div>
                </div>
                {parserMode !== 'gemini' && (
                  <button
                    type="button"
                    disabled={isAnalyzing}
                    onClick={() => {
                      soundEngine.playStep();
                      onParserModeChange('gemini');
                      onAnalyze(undefined, 'gemini');
                    }}
                    className="inline-flex items-center gap-1.5 min-h-[36px] pl-6 text-xs font-semibold text-sky-700 hover:text-sky-900 disabled:opacity-50"
                  >
                    <Sparkles className="w-3.5 h-3.5 shrink-0" />
                    Bật chế độ AI & Phân tích lại
                  </button>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </section>
  );
};
