import { useCallback, useEffect, useState } from 'react';
import { Monitor, Pencil, Smartphone, Volume2, VolumeX } from 'lucide-react';
import { DisplayMode, GeometryStep, ParserMode, QuizQuestion, RightTab, ViewportMode } from './types/geometry';
import { SAMPLE_PROBLEMS } from './engine/sampleProblems';
import { parseGeometryRuleBased } from './engine/ruleParser';
import { parseGeometryProblem } from './engine/parserService';
import { GeometryCanvas } from './components/GeometryCanvas';
import { ProblemInputPanel } from './components/ProblemInputPanel';
import { StepListPanel } from './components/StepListPanel';
import { PlaybackControls } from './components/PlaybackControls';
import { RightSummaryPanel } from './components/RightSummaryPanel';
import { soundEngine } from './utils/sound';

type WorkspaceTab = 'input' | 'steps' | 'gtkl' | 'quiz';

const WORKSPACE_TABS: { id: WorkspaceTab; label: string }[] = [
  { id: 'input', label: 'Đề bài' },
  { id: 'steps', label: 'Các bước' },
  { id: 'gtkl', label: 'GT–KL' },
  { id: 'quiz', label: 'Kiểm tra' },
];

export default function App() {
  const initialProblem = SAMPLE_PROBLEMS[0].text;
  const initialParsed = parseGeometryRuleBased(initialProblem);

  const [problemText, setProblemText] = useState(initialProblem);
  const [parserMode, setParserMode] = useState<ParserMode>('rule-based');
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [steps, setSteps] = useState<GeometryStep[]>(initialParsed.steps);
  const [quizzes, setQuizzes] = useState<QuizQuestion[]>(initialParsed.quizzes);
  const [parseMeta, setParseMeta] = useState<{
    source: 'rule-based' | 'gemini';
    modelUsed?: string;
    fallbackNotice?: string;
    unrecognizedClauses?: string[];
  } | null>({ source: 'rule-based', unrecognizedClauses: initialParsed.unrecognizedClauses });

  const [activeStepIndex, setActiveStepIndex] = useState<number>(initialParsed.steps.length);
  const [displayMode, setDisplayMode] = useState<DisplayMode>('cumulative');
  const [rightTab, setRightTab] = useState<RightTab>('gtkl');
  const [isAutoPlaying, setIsAutoPlaying] = useState(false);
  const [resetSignal, setResetSignal] = useState(0);
  const [soundOn, setSoundOn] = useState(true);
  const [viewportMode, setViewportMode] = useState<ViewportMode>('pc');
  const [mobileSection, setMobileSection] = useState<WorkspaceTab>('steps');
  const [pcTab, setPcTab] = useState<WorkspaceTab>('steps');
  const [isSidebarOpen, setIsSidebarOpen] = useState(true);
  const [isMobileCanvasExpanded, setIsMobileCanvasExpanded] = useState(false);

  // Auto-detect narrow screens into mobile layout initially
  useEffect(() => {
    if (typeof window !== 'undefined' && window.innerWidth < 1024) {
      setViewportMode('mobile');
    }
  }, []);

  // Auto-step playback timer
  useEffect(() => {
    if (!isAutoPlaying || steps.length <= 1) return;
    const timer = window.setInterval(() => {
      setActiveStepIndex((prev) => {
        if (prev >= steps.length) {
          setIsAutoPlaying(false);
          soundEngine.playSuccess();
          return prev;
        }
        soundEngine.playStep();
        return prev + 1;
      });
    }, 1500);
    return () => window.clearInterval(timer);
  }, [isAutoPlaying, steps.length]);

  const handleToggleAuto = useCallback(() => {
    setIsAutoPlaying((playing) => {
      if (playing) return false;
      setActiveStepIndex((prev) => (prev >= steps.length ? 1 : prev));
      return true;
    });
  }, [steps.length]);

  const handleSelectStep = useCallback((idx: number) => {
    setIsAutoPlaying(false);
    setActiveStepIndex(idx);
  }, []);

  // Desktop keyboard shortcuts: Left/Right arrows for stepping, Space for auto-play
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName;
      if (tag === 'TEXTAREA' || tag === 'INPUT' || tag === 'SELECT' || target?.isContentEditable) {
        return;
      }
      if (steps.length === 0) return;

      if (e.key === 'ArrowRight') {
        e.preventDefault();
        setIsAutoPlaying(false);
        setActiveStepIndex((i) => {
          const next = Math.min(steps.length, i + 1);
          if (next !== i) soundEngine.playStep();
          return next;
        });
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        setIsAutoPlaying(false);
        setActiveStepIndex((i) => {
          const prev = Math.max(1, i - 1);
          if (prev !== i) soundEngine.playStep();
          return prev;
        });
      } else if (e.key === ' ' && steps.length > 1) {
        e.preventDefault();
        soundEngine.playClick();
        handleToggleAuto();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [steps.length, handleToggleAuto]);

  const handleAnalyze = useCallback(
    async (textOverride?: string, modeOverride?: ParserMode) => {
      const targetText = (textOverride ?? problemText).trim();
      const targetMode = modeOverride ?? parserMode;
      if (!targetText) return undefined;

      setIsAutoPlaying(false);
      setIsAnalyzing(true);
      try {
        const result = await parseGeometryProblem(targetText, targetMode);
        setProblemText(result.normalizedText);
        setSteps(result.steps);
        setQuizzes(result.quizzes);
        setParseMeta({
          source: result.source,
          modelUsed: result.modelUsed,
          fallbackNotice: result.fallbackNotice,
          unrecognizedClauses: result.unrecognizedClauses,
        });
        // Show complete constructed figure immediately so students confirm all strokes are drawn
        setActiveStepIndex(result.steps.length);
        setResetSignal((n) => n + 1);
        return result;
      } finally {
        setIsAnalyzing(false);
      }
    },
    [problemText, parserMode]
  );

  const handleToggleSound = () => {
    const next = !soundOn;
    setSoundOn(next);
    soundEngine.setEnabled(next);
    if (next) soundEngine.playClick();
  };

  const isMobileView = viewportMode === 'mobile';

  const mobileCanvasHeightClass = isMobileCanvasExpanded
    ? 'h-[62dvh] min-h-[300px]'
    : mobileSection === 'input'
    ? 'h-[23dvh] min-h-[145px] max-h-[185px]'
    : 'h-[44dvh] min-h-[240px] max-h-[380px]';

  const handleSelectPcTab = (tabId: WorkspaceTab) => {
    soundEngine.playClick();
    setPcTab(tabId);
    if (tabId === 'gtkl' || tabId === 'quiz') {
      setRightTab(tabId);
    }
  };

  return (
    <div
      className={`flex flex-col bg-slate-50 text-slate-900 ${
        isMobileView ? 'h-[100dvh] overflow-hidden' : 'min-h-screen md:h-[100dvh] md:overflow-hidden'
      }`}
    >
      {/* Clean Single-Row 3-Zone Top Bar */}
      <header
        className={`shrink-0 z-30 bg-white border-b border-slate-200 px-3 sm:px-5 flex items-center justify-between gap-3 sm:gap-8 ${
          isMobileView ? 'h-11' : 'h-12 sticky top-0'
        }`}
      >
        {/* Zone 1: Single-line Brand Wordmark */}
        <a
          href="#top"
          onClick={(e) => e.preventDefault()}
          className="text-[15px] sm:text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0 flex items-center gap-2 min-w-0"
        >
          <svg
            width="21"
            height="21"
            viewBox="0 0 24 24"
            fill="none"
            className="text-sky-600 shrink-0"
            aria-hidden="true"
          >
            <polygon points="12,3 3,20 21,20" stroke="currentColor" strokeWidth="2.1" strokeLinejoin="round" />
            <line x1="12" y1="3" x2="12" y2="20" stroke="#EA580C" strokeWidth="1.8" strokeDasharray="3 2.5" />
            <circle cx="12" cy="3" r="2.2" fill="currentColor" />
          </svg>
          <span className="truncate">Hỗ Trợ Hình Học 7A9</span>
        </a>

        {/* Zone 2: Concise Single-Line Workspace Mode Controls (Desktop) */}
        <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600">
          <button
            type="button"
            onClick={() => {
              soundEngine.playClick();
              setViewportMode('pc');
            }}
            className={`inline-flex items-center gap-1.5 py-1 transition-colors whitespace-nowrap shrink-0 ${
              !isMobileView ? 'text-sky-700 font-semibold' : 'hover:text-slate-900'
            }`}
          >
            <Monitor className="w-4 h-4" />
            Máy tính
          </button>
          <button
            type="button"
            onClick={() => {
              soundEngine.playClick();
              setViewportMode('mobile');
            }}
            className={`inline-flex items-center gap-1.5 py-1 transition-colors whitespace-nowrap shrink-0 ${
              isMobileView ? 'text-sky-700 font-semibold' : 'hover:text-slate-900'
            }`}
          >
            <Smartphone className="w-4 h-4" />
            Di động
          </button>
        </nav>

        {/* Zone 3: Quiet Utility Controls */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          <button
            type="button"
            onClick={() => {
              soundEngine.playClick();
              setViewportMode((m) => (m === 'pc' ? 'mobile' : 'pc'));
            }}
            className="md:hidden min-h-[36px] px-2.5 rounded-lg border border-slate-200 bg-white text-xs font-medium text-slate-700 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            {isMobileView ? <Monitor className="w-3.5 h-3.5 text-sky-600" /> : <Smartphone className="w-3.5 h-3.5 text-sky-600" />}
            {isMobileView ? 'PC' : 'Di động'}
          </button>

          <button
            type="button"
            onClick={handleToggleSound}
            title={soundOn ? 'Tắt âm thanh thao tác' : 'Bật âm thanh thao tác'}
            aria-label={soundOn ? 'Tắt âm thanh' : 'Bật âm thanh'}
            className="min-h-[36px] sm:min-h-[38px] px-2 sm:px-3 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700 inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
          >
            {soundOn ? <Volume2 className="w-4 h-4 text-sky-600" /> : <VolumeX className="w-4 h-4 text-slate-500" />}
            <span className="hidden sm:inline">{soundOn ? 'Âm thanh: Bật' : 'Âm thanh: Tắt'}</span>
          </button>
        </div>
      </header>

      {/* Main Content Area */}
      {!isMobileView ? (
        /* PC 2-Zone GeoGebra Studio: Collapsible Left Tabbed Sidebar + Maximized Dominant Canvas */
        <main
          className={`flex-1 min-h-0 w-full max-w-[1920px] mx-auto p-2 sm:p-2.5 grid gap-2.5 md:overflow-hidden ${
            isSidebarOpen
              ? 'grid-cols-1 md:grid-cols-[315px_minmax(0,1fr)] xl:grid-cols-[345px_minmax(0,1fr)]'
              : 'grid-cols-1'
          }`}
        >
          {/* Left Unified Tabbed Sidebar (Collapsible to give Canvas ~99% viewport width) */}
          {isSidebarOpen && (
            <aside className="order-2 md:order-1 bg-white border border-slate-200 rounded-xl flex flex-col min-h-[380px] md:min-h-0 overflow-hidden">
              {/* 4-Tab Workspace Selector */}
              <div className="shrink-0 p-1.5 border-b border-slate-200 bg-slate-50/80">
                <div className="grid grid-cols-4 gap-0.5 p-0.5 bg-slate-200/75 rounded-lg">
                  {WORKSPACE_TABS.map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => handleSelectPcTab(tab.id)}
                      className={`min-h-[34px] px-1 rounded-md text-xs font-semibold transition-all duration-150 whitespace-nowrap ${
                        pcTab === tab.id
                          ? 'bg-white text-sky-800 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Active Sidebar Tab Content */}
              <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
                {pcTab === 'steps' && (
                  <>
                    {/* Compact Current Problem Bar with Quick Edit */}
                    <div className="shrink-0 px-3 py-2 border-b border-slate-100 bg-sky-50/40 flex items-start justify-between gap-2">
                      <p className="text-xs text-slate-700 leading-relaxed line-clamp-2 flex-1">
                        <span className="font-semibold text-slate-900">Đề: </span>
                        {problemText}
                      </p>
                      <button
                        type="button"
                        onClick={() => handleSelectPcTab('input')}
                        className="shrink-0 min-h-[28px] px-2 rounded-md border border-slate-200 bg-white hover:bg-slate-50 text-[11px] font-semibold text-sky-700 inline-flex items-center gap-1 whitespace-nowrap"
                      >
                        <Pencil className="w-3 h-3" />
                        Sửa đề
                      </button>
                    </div>
                    <StepListPanel
                      steps={steps}
                      activeStepIndex={activeStepIndex}
                      onSelectStep={handleSelectStep}
                      compact
                    />
                  </>
                )}

                {pcTab === 'input' && (
                  <div className="flex-1 min-h-0 overflow-y-auto">
                    <ProblemInputPanel
                      problemText={problemText}
                      onChangeText={setProblemText}
                      parserMode={parserMode}
                      onParserModeChange={setParserMode}
                      onAnalyze={async (t, m) => {
                        const res = await handleAnalyze(t, m);
                        if (
                          res &&
                          res.steps.length > 0 &&
                          !res.fallbackNotice &&
                          (!res.unrecognizedClauses || res.unrecognizedClauses.length === 0)
                        ) {
                          setPcTab('steps');
                        }
                      }}
                      isAnalyzing={isAnalyzing}
                      parseMeta={parseMeta}
                      embedded
                    />
                  </div>
                )}

                {(pcTab === 'gtkl' || pcTab === 'quiz') && (
                  <RightSummaryPanel
                    steps={steps}
                    activeStepIndex={activeStepIndex}
                    quizzes={quizzes}
                    activeTab={rightTab}
                    onTabChange={(t) => {
                      if (t === 'gtkl' || t === 'quiz') {
                        setRightTab(t);
                        setPcTab(t);
                      }
                    }}
                    problemKey={resetSignal}
                    hideTabBar
                  />
                )}
              </div>
            </aside>
          )}

          {/* Dominant Canvas Anchor (order-1 on < md so Canvas stays pinned at top even on narrow screens) */}
          <section className="order-1 md:order-2 flex flex-col gap-2 min-h-[460px] md:min-h-0 overflow-hidden">
            <GeometryCanvas
              steps={steps}
              activeStepIndex={activeStepIndex}
              displayMode={displayMode}
              onDisplayModeChange={setDisplayMode}
              resetSignal={resetSignal}
              isSidebarOpen={isSidebarOpen}
              onToggleSidebar={() => setIsSidebarOpen((open) => !open)}
            />
            <PlaybackControls
              steps={steps}
              activeStepIndex={activeStepIndex}
              isAutoPlaying={isAutoPlaying}
              onSelectStep={handleSelectStep}
              onGoFirst={() => handleSelectStep(1)}
              onGoPrev={() => handleSelectStep(Math.max(1, activeStepIndex - 1))}
              onGoNext={() => handleSelectStep(Math.min(steps.length, activeStepIndex + 1))}
              onToggleAuto={handleToggleAuto}
              onGoLast={() => handleSelectStep(steps.length)}
            />
          </section>
        </main>
      ) : (
        /* Mobile Split-Viewport Shell: Top Stage (Canvas + Step Bar) ALWAYS PINNED, Bottom Pane scrolls independently */
        <main className="flex-1 min-h-0 w-full max-w-[540px] mx-auto p-1.5 flex flex-col gap-1.5 overflow-hidden">
          {/* Pinned Upper Stage: Maximized Geometry Figure stays stationary while choosing steps */}
          <div className={`${mobileCanvasHeightClass} shrink-0 flex flex-col transition-[height] duration-150`}>
            <GeometryCanvas
              steps={steps}
              activeStepIndex={activeStepIndex}
              displayMode={displayMode}
              onDisplayModeChange={setDisplayMode}
              resetSignal={resetSignal}
              compact
              isExpanded={isMobileCanvasExpanded}
              onToggleExpand={() => setIsMobileCanvasExpanded((v) => !v)}
            />
          </div>

          {/* Direct Step Controls + One-Tap Step Strip (B1..KL) + Chú thích right under figure */}
          <PlaybackControls
            steps={steps}
            activeStepIndex={activeStepIndex}
            isAutoPlaying={isAutoPlaying}
            onSelectStep={handleSelectStep}
            onGoFirst={() => handleSelectStep(1)}
            onGoPrev={() => handleSelectStep(Math.max(1, activeStepIndex - 1))}
            onGoNext={() => handleSelectStep(Math.min(steps.length, activeStepIndex + 1))}
            onToggleAuto={handleToggleAuto}
            onGoLast={() => handleSelectStep(steps.length)}
            compact
          />

          {/* Lower Independent Scrollable Learning Panel (Never scrolls the figure off-screen!) */}
          <div className="flex-1 min-h-0 bg-white border border-slate-200 rounded-xl flex flex-col overflow-hidden">
            {/* Unified 4-Tab Bar pinned at top of lower pane */}
            <div className="shrink-0 p-1 border-b border-slate-200 bg-slate-50/80">
              <div className="grid grid-cols-4 gap-0.5 p-0.5 bg-slate-200/75 rounded-lg">
                {WORKSPACE_TABS.map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => {
                      soundEngine.playClick();
                      setMobileSection(tab.id);
                      if (tab.id === 'input') {
                        setIsMobileCanvasExpanded(false);
                      }
                      if (tab.id === 'gtkl' || tab.id === 'quiz') {
                        setRightTab(tab.id);
                      }
                    }}
                    className={`min-h-[34px] px-1 rounded-md text-xs font-semibold transition-all duration-150 whitespace-nowrap ${
                      mobileSection === tab.id
                        ? 'bg-white text-sky-800 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Independently Scrollable Tab Content */}
            <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
              {mobileSection === 'steps' && (
                <StepListPanel
                  steps={steps}
                  activeStepIndex={activeStepIndex}
                  onSelectStep={handleSelectStep}
                  compact
                />
              )}

              {mobileSection === 'input' && (
                <div className="flex-1 min-h-0 overflow-y-auto">
                  <ProblemInputPanel
                    problemText={problemText}
                    onChangeText={setProblemText}
                    parserMode={parserMode}
                    onParserModeChange={setParserMode}
                    onAnalyze={async (t, m) => {
                      const res = await handleAnalyze(t, m);
                      if (res && res.steps.length > 0) {
                        if (!res.unrecognizedClauses || res.unrecognizedClauses.length === 0) {
                          setMobileSection('steps');
                        }
                      }
                    }}
                    isAnalyzing={isAnalyzing}
                    parseMeta={parseMeta}
                    embedded
                  />
                </div>
              )}

              {(mobileSection === 'gtkl' || mobileSection === 'quiz') && (
                <RightSummaryPanel
                  steps={steps}
                  activeStepIndex={activeStepIndex}
                  quizzes={quizzes}
                  activeTab={rightTab}
                  onTabChange={(t) => {
                    if (t === 'gtkl' || t === 'quiz') {
                      setRightTab(t);
                      setMobileSection(t);
                    }
                  }}
                  problemKey={resetSignal}
                  hideTabBar
                />
              )}
            </div>
          </div>
        </main>
      )}
    </div>
  );
}
