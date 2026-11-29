import React, { useState } from 'react';
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  FastForward,
  Lightbulb,
  Pause,
  Play,
  SkipBack,
} from 'lucide-react';
import { GeometryStep } from '../types/geometry';
import { soundEngine } from '../utils/sound';

interface PlaybackControlsProps {
  steps: GeometryStep[];
  activeStepIndex: number;
  isAutoPlaying: boolean;
  onSelectStep: (stepIndex: number) => void;
  onGoFirst: () => void;
  onGoPrev: () => void;
  onGoNext: () => void;
  onToggleAuto: () => void;
  onGoLast: () => void;
  compact?: boolean;
}

export const PlaybackControls: React.FC<PlaybackControlsProps> = ({
  steps,
  activeStepIndex,
  isAutoPlaying,
  onSelectStep,
  onGoFirst,
  onGoPrev,
  onGoNext,
  onToggleAuto,
  onGoLast,
  compact = false,
}) => {
  const [noteExpanded, setNoteExpanded] = useState(false);
  const total = steps.length;
  const activeStep = steps.find((s) => s.index === activeStepIndex);

  const renderStepButtons = () =>
    steps.map((step) => {
      const isActive = step.index === activeStepIndex;
      const isPast = step.index < activeStepIndex;
      const isConclusion = step.commandType === 'CONCLUSION';
      const partLabel = typeof step.params?.partLabel === 'string' ? step.params.partLabel : '';
      const shortLabel = isConclusion ? (partLabel ? `KL${partLabel}` : 'KL') : `B${step.index}`;

      return (
        <button
          key={step.id}
          type="button"
          title={`Bước ${step.index}: ${step.originalSentence}`}
          onClick={() => {
            soundEngine.playStep();
            onSelectStep(step.index);
          }}
          className={`min-h-[32px] min-w-[36px] px-2 rounded-lg border text-xs font-mono font-semibold tabular-nums transition-colors whitespace-nowrap shrink-0 ${
            isActive
              ? isConclusion
                ? 'bg-emerald-600 border-emerald-600 text-white'
                : 'bg-orange-600 border-orange-600 text-white'
              : isPast
              ? 'bg-sky-50 border-sky-200 text-sky-800 hover:bg-sky-100'
              : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100 hover:text-slate-900'
          }`}
        >
          {shortLabel}
        </button>
      );
    });

  return (
    <div
      className={`bg-white border border-slate-200 rounded-xl flex flex-col shrink-0 ${
        compact ? 'px-2 py-1.5 gap-1.5' : 'px-3 py-2 gap-2'
      }`}
    >
      {/* Row 1: Responsive Playback Controls + Inline Step Bar on wide PC (ZERO overlap on 360px phones!) */}
      <div className="flex items-center justify-between gap-2 min-w-0">
        <div className="flex items-center gap-1 min-w-0 overflow-x-auto">
          <button
            type="button"
            disabled={total === 0 || activeStepIndex <= 1}
            onClick={() => {
              soundEngine.playStep();
              onGoFirst();
            }}
            title="Về bước đầu tiên"
            aria-label="Về bước đầu"
            className="min-h-[36px] min-w-[36px] px-2 sm:px-2.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-40 text-xs font-medium text-slate-700 inline-flex items-center justify-center gap-1 transition-colors whitespace-nowrap shrink-0"
          >
            <SkipBack className="w-3.5 h-3.5 shrink-0" />
            {!compact && <span className="hidden sm:inline">Đầu</span>}
          </button>

          <button
            type="button"
            disabled={total === 0 || activeStepIndex <= 1}
            onClick={() => {
              soundEngine.playStep();
              onGoPrev();
            }}
            title="Bước trước"
            aria-label="Lùi 1 bước"
            className="min-h-[36px] px-2 sm:px-2.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-40 text-xs font-medium text-slate-700 inline-flex items-center justify-center gap-0.5 transition-colors whitespace-nowrap shrink-0"
          >
            <ChevronLeft className="w-4 h-4 shrink-0" />
            <span>Lùi</span>
          </button>

          <button
            type="button"
            disabled={total === 0 || activeStepIndex >= total}
            onClick={() => {
              soundEngine.playStep();
              onGoNext();
            }}
            title="Bước tiếp theo"
            className="min-h-[36px] px-2.5 sm:px-3.5 rounded-lg bg-sky-600 hover:bg-sky-700 disabled:bg-slate-300 text-xs font-semibold text-white inline-flex items-center justify-center gap-0.5 transition-colors whitespace-nowrap shrink-0"
          >
            <span>Bước tiếp</span>
            <ChevronRight className="w-4 h-4 shrink-0" />
          </button>

          <button
            type="button"
            disabled={total <= 1}
            onClick={() => {
              soundEngine.playClick();
              onToggleAuto();
            }}
            title={isAutoPlaying ? 'Tạm dừng tự động chạy' : 'Tự động vẽ từng bước'}
            aria-label={isAutoPlaying ? 'Tạm dừng' : 'Tự động'}
            className={`min-h-[36px] min-w-[36px] px-2 sm:px-2.5 rounded-lg border text-xs font-medium inline-flex items-center justify-center gap-1 transition-colors whitespace-nowrap shrink-0 disabled:opacity-40 ${
              isAutoPlaying
                ? 'bg-orange-50 border-orange-300 text-orange-800'
                : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
            }`}
          >
            {isAutoPlaying ? <Pause className="w-3.5 h-3.5 shrink-0" /> : <Play className="w-3.5 h-3.5 shrink-0" />}
            {!compact && <span className="hidden md:inline">{isAutoPlaying ? 'Dừng' : 'Tự động'}</span>}
          </button>

          <button
            type="button"
            disabled={total === 0 || activeStepIndex >= total}
            onClick={() => {
              soundEngine.playSuccess();
              onGoLast();
            }}
            title="Vẽ toàn bộ hình hoàn chỉnh"
            aria-label="Vẽ hết"
            className="min-h-[36px] min-w-[36px] px-2 sm:px-2.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-40 text-xs font-medium text-slate-700 inline-flex items-center justify-center gap-1 transition-colors whitespace-nowrap shrink-0"
          >
            <FastForward className="w-3.5 h-3.5 shrink-0" />
            <span className="hidden sm:inline">Vẽ hết</span>
          </button>

          {/* On wide PC screens, place step jump strip inline to maximize canvas vertical height */}
          {!compact && steps.length > 0 && (
            <div className="hidden xl:flex items-center gap-1 pl-2 ml-1 border-l border-slate-200">
              {renderStepButtons()}
            </div>
          )}
        </div>

        <div className="flex items-center gap-2 shrink-0 pl-1">
          {!compact && (
            <span className="hidden 2xl:inline text-xs text-slate-500 whitespace-nowrap">
              ← / → · Space
            </span>
          )}
          <div className="text-xs font-mono font-semibold text-slate-700 tabular-nums whitespace-nowrap">
            {total > 0 ? `${activeStepIndex}/${total}` : '0/0'}
          </div>
        </div>
      </div>

      {/* Row 2 (Mobile / Medium): Direct One-Tap Step Selector Strip right underneath the canvas */}
      {steps.length > 0 && (
        <div
          className={`flex items-center gap-1 overflow-x-auto ${compact ? '' : 'xl:hidden'}`}
          role="group"
          aria-label="Chọn nhanh bước vẽ"
        >
          {renderStepButtons()}
        </div>
      )}

      {/* Row 3: Concise Note ("Chú thích") — single compact line on mobile (tap to expand) */}
      {activeStep && (
        <div
          className={`pt-1.5 border-t border-slate-100 flex items-start gap-2 ${
            compact ? 'cursor-pointer' : ''
          }`}
          onClick={compact ? () => setNoteExpanded((v) => !v) : undefined}
        >
          <Lightbulb
            className={`w-3.5 h-3.5 mt-0.5 shrink-0 ${
              activeStep.commandType === 'CONCLUSION' ? 'text-emerald-600' : 'text-orange-600'
            }`}
          />
          <div className="min-w-0 flex-1 text-xs leading-snug text-slate-700">
            <p className={compact && !noteExpanded ? 'line-clamp-1' : ''}>
              <span className="font-semibold text-slate-900">
                Chú thích (B{activeStep.index}):{' '}
              </span>
              <span>{activeStep.pedagogicalNote}</span>
            </p>
          </div>
          {compact && (
            <button
              type="button"
              aria-label={noteExpanded ? 'Thu gọn chú thích' : 'Xem đủ chú thích'}
              onClick={(e) => {
                e.stopPropagation();
                setNoteExpanded((v) => !v);
              }}
              className="p-0.5 text-slate-500 hover:text-slate-800 shrink-0"
            >
              {noteExpanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
            </button>
          )}
        </div>
      )}
    </div>
  );
};
