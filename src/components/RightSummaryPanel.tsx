import React, { useEffect, useState } from 'react';
import { Check, CheckCircle2, Code2, Copy, FileSpreadsheet, HelpCircle, RotateCcw, XCircle } from 'lucide-react';
import { GeometryStep, QuizQuestion, RightTab } from '../types/geometry';
import { soundEngine } from '../utils/sound';

interface RightSummaryPanelProps {
  steps: GeometryStep[];
  activeStepIndex: number;
  quizzes: QuizQuestion[];
  activeTab: RightTab;
  onTabChange: (tab: RightTab) => void;
  problemKey: number;
  hideTabBar?: boolean;
}

export const RightSummaryPanel: React.FC<RightSummaryPanelProps> = ({
  steps,
  activeStepIndex,
  quizzes,
  activeTab,
  onTabChange,
  problemKey,
  hideTabBar = false,
}) => {
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [copyStatus, setCopyStatus] = useState<'idle' | 'copied' | 'error'>('idle');

  // Reset quiz selections whenever a new problem is analyzed
  useEffect(() => {
    setAnswers({});
  }, [problemKey]);

  const visibleSteps = steps.filter((s) => s.index <= activeStepIndex);
  const gtEntries = visibleSteps.filter((s) => s.gtItem && s.commandType !== 'CONCLUSION');
  const klEntries = visibleSteps
    .filter((s) => s.commandType === 'CONCLUSION')
    .flatMap((s) => (s.klItems && s.klItems.length > 0 ? s.klItems : [s.originalSentence]));

  const totalQuizzes = quizzes.length;
  const answeredCount = Object.keys(answers).length;
  const correctCount = quizzes.reduce(
    (sum, q) => (answers[q.id] === q.correctIndex ? sum + 1 : sum),
    0
  );

  const jsonPayload = JSON.stringify(
    {
      app: 'Hỗ Trợ Hình Học 7A9',
      activeStepIndex,
      totalSteps: steps.length,
      commands: steps.map((s) => ({
        step: s.index,
        type: s.commandType,
        code: s.geogebraCode,
        params: s.params,
        gt: s.gtItem ?? null,
        kl: s.klItems ?? null,
      })),
    },
    null,
    2
  );

  const handleCopyJson = async () => {
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(jsonPayload);
      } else {
        throw new Error('Clipboard unavailable');
      }
      soundEngine.playClick();
      setCopyStatus('copied');
      setTimeout(() => setCopyStatus('idle'), 2200);
    } catch {
      // Fallback copy via temporary textarea for restricted iframe contexts
      try {
        const el = document.createElement('textarea');
        el.value = jsonPayload;
        el.setAttribute('readonly', '');
        el.style.position = 'fixed';
        el.style.opacity = '0';
        document.body.appendChild(el);
        el.select();
        const ok = document.execCommand('copy');
        document.body.removeChild(el);
        if (ok) {
          soundEngine.playClick();
          setCopyStatus('copied');
        } else {
          setCopyStatus('error');
        }
      } catch {
        setCopyStatus('error');
      }
      setTimeout(() => setCopyStatus('idle'), 2500);
    }
  };

  return (
    <section
      className={`bg-white flex flex-col min-h-0 flex-1 overflow-hidden ${
        hideTabBar ? '' : 'border border-slate-200 rounded-xl'
      }`}
    >
      {/* 2-Tab Header (Hidden when outer workspace tab bar switches sections) */}
      {!hideTabBar && (
        <div className="p-2 border-b border-slate-200 bg-slate-50/70">
          <div className="grid grid-cols-2 gap-1 p-0.5 bg-slate-200/75 rounded-lg" role="tablist">
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'gtkl'}
              onClick={() => {
                soundEngine.playClick();
                onTabChange('gtkl');
              }}
              className={`min-h-[38px] px-2 inline-flex items-center justify-center gap-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                activeTab === 'gtkl' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <FileSpreadsheet className="w-3.5 h-3.5 shrink-0" />
              GT – KL
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'quiz'}
              onClick={() => {
                soundEngine.playClick();
                onTabChange('quiz');
              }}
              className={`min-h-[38px] px-2 inline-flex items-center justify-center gap-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                activeTab === 'quiz' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <HelpCircle className="w-3.5 h-3.5 shrink-0" />
              Tự kiểm tra
            </button>
          </div>
        </div>
      )}

      {/* Tab Content */}
      <div className="flex-1 overflow-y-auto p-4">
        {activeTab === 'gtkl' && (
          <div className="space-y-4">
            <div className="flex items-center justify-between text-xs text-slate-600">
              <span>Tóm tắt cập nhật theo từng bước</span>
              <span className="font-mono font-medium tabular-nums">
                Bước {activeStepIndex}/{steps.length}
              </span>
            </div>

            {/* Traditional Vietnamese GT - KL Table */}
            <div className="border border-slate-200 rounded-lg overflow-hidden">
              <div className="grid grid-cols-[56px_1fr] border-b border-slate-200">
                <div className="bg-slate-50 px-3 py-3 text-xs font-bold text-sky-800 border-r border-slate-200 flex items-start justify-center">
                  GT
                </div>
                <div className="p-3 space-y-2 bg-white">
                  {gtEntries.length === 0 ? (
                    <p className="text-xs text-slate-600 italic">Chưa có dữ kiện giả thiết ở bước này.</p>
                  ) : (
                    gtEntries.map((item) => {
                      const isCurrent = item.index === activeStepIndex;
                      return (
                        <div
                          key={item.id}
                          className={`text-xs sm:text-[13px] leading-relaxed rounded-md px-2 py-1 transition-colors ${
                            isCurrent ? 'bg-orange-50 text-orange-950 font-medium' : 'text-slate-800'
                          }`}
                        >
                          <span className="font-mono text-xs text-slate-500 mr-1.5 tabular-nums">
                            {item.index}.
                          </span>
                          {item.gtItem}
                        </div>
                      );
                    })
                  )}
                </div>
              </div>

              <div className="grid grid-cols-[56px_1fr]">
                <div className="bg-slate-50 px-3 py-3 text-xs font-bold text-emerald-800 border-r border-slate-200 flex items-start justify-center">
                  KL
                </div>
                <div className="p-3 space-y-2 bg-white">
                  {klEntries.length === 0 ? (
                    <p className="text-xs text-slate-600 italic">
                      Tiến tới bước cuối hoặc nhấn Vẽ hết để hiển thị Kết luận.
                    </p>
                  ) : (
                    klEntries.map((kl, i) => (
                      <div
                        key={i}
                        className="text-xs sm:text-[13px] leading-relaxed text-emerald-950 bg-emerald-50/70 rounded-md px-2 py-1 font-medium"
                      >
                        {/^[a-z]\)\s+/i.test(kl) ? kl : `${String.fromCharCode(97 + i)}) ${kl}`}
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>

            <p className="text-xs text-slate-600 leading-relaxed">
              Mẹo học Hình học 7: Đọc từng dòng trong bảng GT–KL để đối chiếu với ký hiệu màu đỏ (góc vuông), tím
              (đoạn/góc bằng nhau), xanh dương (song song) và hồng nét đứt (đối tượng cần chứng minh/tính).
            </p>
          </div>
        )}

        {activeTab === 'quiz' && (
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-2 text-xs text-slate-700">
              <span>
                Đúng{' '}
                <strong className="font-mono tabular-nums text-slate-900">
                  {correctCount}/{totalQuizzes}
                </strong>{' '}
                câu ({answeredCount} đã chọn)
              </span>
              {answeredCount > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playClick();
                    setAnswers({});
                  }}
                  className="inline-flex items-center gap-1 min-h-[32px] px-2 rounded-md text-sky-700 hover:bg-sky-50 hover:text-sky-900 font-semibold transition-colors"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Làm lại
                </button>
              )}
            </div>

            {quizzes.length === 0 ? (
              <p className="text-xs text-slate-600 py-6 text-center">
                Chưa có câu hỏi trắc nghiệm cho đề bài này. Hãy chọn một đề mẫu có tam giác cân, vuông, trung điểm hoặc
                song song.
              </p>
            ) : (
              <div className="space-y-4">
                {quizzes.map((q, qIdx) => {
                  const chosen = answers[q.id];
                  const isAnswered = chosen !== undefined;
                  const isRight = chosen === q.correctIndex;

                  return (
                    <div key={q.id} className="pb-4 border-b border-slate-100 last:border-b-0 last:pb-0 space-y-2.5">
                      <p className="text-xs sm:text-[13px] font-semibold text-slate-900 leading-snug">
                        Câu {qIdx + 1}: {q.question}
                      </p>

                      <div className="space-y-1.5">
                        {q.options.map((opt, optIdx) => {
                          const selected = chosen === optIdx;
                          const showCorrect = isAnswered && optIdx === q.correctIndex;
                          const showWrong = selected && !isRight;

                          let btnClass =
                            'border-slate-200 bg-white text-slate-800 hover:bg-slate-50 hover:border-slate-300';
                          if (showCorrect) {
                            btnClass = 'border-emerald-300 bg-emerald-50 text-emerald-950 font-medium';
                          } else if (showWrong) {
                            btnClass = 'border-red-300 bg-red-50 text-red-950 font-medium';
                          } else if (isAnswered) {
                            btnClass = 'border-slate-200 bg-slate-50/70 text-slate-600';
                          }

                          return (
                            <button
                              key={optIdx}
                              type="button"
                              disabled={isAnswered}
                              onClick={() => {
                                if (isAnswered) return;
                                setAnswers((prev) => ({ ...prev, [q.id]: optIdx }));
                                if (optIdx === q.correctIndex) {
                                  soundEngine.playSuccess();
                                } else {
                                  soundEngine.playError();
                                }
                              }}
                              className={`w-full min-h-[42px] px-3 py-2 text-left text-xs rounded-lg border flex items-center justify-between gap-2 transition-colors disabled:cursor-default ${btnClass}`}
                            >
                              <span>
                                <span className="font-mono font-semibold mr-1.5">
                                  {String.fromCharCode(65 + optIdx)}.
                                </span>
                                {opt}
                              </span>
                              {showCorrect && <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />}
                              {showWrong && <XCircle className="w-4 h-4 text-red-600 shrink-0" />}
                            </button>
                          );
                        })}
                      </div>

                      {isAnswered && (
                        <p
                          className={`text-xs leading-relaxed px-2.5 py-2 rounded-lg ${
                            isRight ? 'bg-emerald-50/80 text-emerald-950' : 'bg-amber-50 text-amber-950'
                          }`}
                        >
                          <strong>{isRight ? 'Chính xác: ' : 'Gợi ý: '}</strong>
                          {q.explanation}
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {activeTab === 'json' && (
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-slate-600">Mã lệnh dựng hình (JSON)</span>
              <button
                type="button"
                onClick={handleCopyJson}
                className={`min-h-[36px] px-2.5 rounded-md border text-xs font-medium inline-flex items-center gap-1.5 transition-colors whitespace-nowrap ${
                  copyStatus === 'error'
                    ? 'border-red-200 bg-red-50 text-red-800'
                    : 'border-slate-200 bg-white hover:bg-slate-50 text-slate-700'
                }`}
              >
                {copyStatus === 'copied' ? (
                  <Check className="w-3.5 h-3.5 text-emerald-600" />
                ) : (
                  <Copy className="w-3.5 h-3.5" />
                )}
                {copyStatus === 'copied'
                  ? 'Đã chép'
                  : copyStatus === 'error'
                  ? 'Không chép được'
                  : 'Sao chép'}
              </button>
            </div>
            <pre className="p-3 rounded-lg bg-slate-900 text-slate-100 text-xs font-mono leading-relaxed overflow-x-auto max-h-[480px]">
              {jsonPayload}
            </pre>
          </div>
        )}
      </div>
    </section>
  );
};
