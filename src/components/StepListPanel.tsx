import React, { useEffect, useRef } from 'react';
import { ListOrdered } from 'lucide-react';
import { GeometryStep } from '../types/geometry';
import { soundEngine } from '../utils/sound';

interface StepListPanelProps {
  steps: GeometryStep[];
  activeStepIndex: number;
  onSelectStep: (stepIndex: number) => void;
  compact?: boolean;
}

export const StepListPanel: React.FC<StepListPanelProps> = ({
  steps,
  activeStepIndex,
  onSelectStep,
  compact = false,
}) => {
  const listContainerRef = useRef<HTMLDivElement | null>(null);
  const activeItemRef = useRef<HTMLButtonElement | null>(null);

  // Scroll ONLY inside this list container — NEVER use Element.scrollIntoView() which jumps the whole page!
  useEffect(() => {
    const container = listContainerRef.current;
    const item = activeItemRef.current;
    if (!container || !item) return;
    if (container.scrollHeight <= container.clientHeight + 2) return;

    const itemTop = item.offsetTop;
    const itemBottom = itemTop + item.offsetHeight;
    const viewTop = container.scrollTop;
    const viewBottom = viewTop + container.clientHeight;

    if (itemTop < viewTop) {
      container.scrollTo({ top: Math.max(0, itemTop - 8), behavior: 'smooth' });
    } else if (itemBottom > viewBottom) {
      container.scrollTo({ top: itemBottom - container.clientHeight + 8, behavior: 'smooth' });
    }
  }, [activeStepIndex]);

  return (
    <section
      className={`bg-white flex flex-col min-h-0 flex-1 overflow-hidden ${
        compact ? '' : 'border border-slate-200 rounded-xl'
      }`}
    >
      {!compact && (
        <div className="flex items-center justify-between px-4 py-2.5 border-b border-slate-200 bg-slate-50/70 shrink-0">
          <div className="flex items-center gap-2">
            <ListOrdered className="w-4 h-4 text-sky-600 shrink-0" />
            <h2 className="text-sm font-semibold text-slate-900">Các bước vẽ hình</h2>
          </div>
          <span className="text-xs font-medium text-slate-600 tabular-nums">{steps.length} bước</span>
        </div>
      )}

      <div
        ref={listContainerRef}
        className={`relative overflow-y-auto flex-1 ${compact ? 'p-2 space-y-1.5' : 'p-2.5 space-y-1.5'}`}
      >
        {steps.length === 0 ? (
          <p className="text-xs text-slate-600 p-3 text-center">Chưa có bước vẽ nào được phân tích.</p>
        ) : (
          steps.map((step) => {
            const isActive = step.index === activeStepIndex;
            const isPast = step.index < activeStepIndex;
            const isConclusion = step.commandType === 'CONCLUSION';

            return (
              <button
                key={step.id}
                ref={isActive ? activeItemRef : undefined}
                type="button"
                onClick={() => {
                  soundEngine.playStep();
                  onSelectStep(step.index);
                }}
                className={`w-full text-left min-h-[46px] px-3 py-2 rounded-lg border transition-colors ${
                  isActive
                    ? isConclusion
                      ? 'bg-emerald-50/85 border-emerald-300 text-slate-900'
                      : 'bg-orange-50/80 border-orange-300 text-slate-900'
                    : isPast
                    ? 'bg-white border-slate-200/85 text-slate-800 hover:bg-slate-50'
                    : 'bg-slate-50/60 border-slate-200/70 text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                }`}
              >
                <div className="flex items-start gap-2.5">
                  <span
                    className={`mt-0.5 text-xs font-mono font-semibold tabular-nums shrink-0 ${
                      isActive
                        ? isConclusion
                          ? 'text-emerald-700'
                          : 'text-orange-700'
                        : isPast
                        ? 'text-sky-700'
                        : 'text-slate-500'
                    }`}
                  >
                    {isConclusion
                      ? typeof step.params?.partLabel === 'string' && step.params.partLabel
                        ? `KL${step.params.partLabel}`
                        : 'KL'
                      : `B${step.index}`}
                    .
                  </span>
                  <div className="min-w-0 flex-1">
                    <p
                      title={step.originalSentence}
                      className="text-xs sm:text-[13px] font-medium leading-snug break-words line-clamp-2"
                    >
                      {step.originalSentence}
                    </p>
                    <p
                      title={step.geogebraCode}
                      className={`mt-0.5 text-[11px] sm:text-xs font-mono truncate ${
                        isActive
                          ? isConclusion
                            ? 'text-emerald-700'
                            : 'text-orange-700'
                          : 'text-slate-500'
                      }`}
                    >
                      {step.geogebraCode}
                    </p>
                  </div>
                </div>
              </button>
            );
          })
        )}
      </div>
    </section>
  );
};
