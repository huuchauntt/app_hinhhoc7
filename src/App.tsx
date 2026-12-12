import { useCallback, useEffect, useMemo, useState } from 'react';
import { HelpCircle, Monitor, Pencil, Smartphone, Volume2, VolumeX } from 'lucide-react';
import { DisplayMode, GeometryStep, ParserMode, QuizQuestion, RightTab, ViewportMode } from './types/geometry';
import { SAMPLE_PROBLEMS } from './engine/sampleProblems';
import { parseGeometryRuleBased } from './engine/ruleParser';
import { parseGeometryProblem } from './engine/parserService';
import { GeometryCanvas } from './components/GeometryCanvas';
import { ProblemInputPanel } from './components/ProblemInputPanel';
import { StepListPanel } from './components/StepListPanel';
import { PlaybackControls } from './components/PlaybackControls';
import { RightSummaryPanel } from './components/RightSummaryPanel';
import { UserGuideModal } from './components/UserGuideModal';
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
  const initialParsed = useMemo(() => parseGeometryRuleBased(initialProblem), []);

  const [problemText, setProblemText] = useState(initialProblem);
  const [parserMode, setParserMode] = useState<ParserMode>('hybrid');
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [steps, setSteps] = useState<GeometryStep[]>(initialParsed.steps);
  const [quizzes, setQuizzes] = useState<QuizQuestion[]>(initialParsed.quizzes);
  const [parseMeta, setParseMeta] = useState<{
    source: 'rule-based' | 'gemini';
    modelUsed?: string;
    fallbackNotice?: string;
    unrecognizedClauses?: string[];
    validationWarning?: string;
  } | null>({
    source: 'rule-based',
    unrecognizedClauses: initialParsed.unrecognizedClauses,
    validationWarning: initialParsed.validationWarning,
  });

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
  const [isRightPanelOpen, setIsRightPanelOpen] = useState(true);
  const [isMobileCanvasExpanded, setIsMobileCanvasExpanded] = useState(false);
  const [visualHeight, setVisualHeight] = useState<number | null>(null);
  const [isKeyboardOpen, setIsKeyboardOpen] = useState(false);
  const [isInputFocused, setIsInputFocused] = useState(false);
  const [isGuideOpen, setIsGuideOpen] = useState(false);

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

  const handleToggleSidebar = useCallback(() => {
    setIsSidebarOpen((open) => !open);
  }, []);

  const handleToggleRightPanel = useCallback(() => {
    setIsRightPanelOpen((open) => !open);
  }, []);

  const handleToggleExpand = useCallback(() => {
    setIsMobileCanvasExpanded((v) => !v);
  }, []);

  // Desktop keyboard shortcuts: Left/Right arrows for stepping, Space for auto-play
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (isGuideOpen) return;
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
  }, [steps.length, handleToggleAuto, isGuideOpen]);

  const handleAnalyze = useCallback(
    async (textOverride?: string, modeOverride?: ParserMode) => {
      const targetText = (textOverride ?? problemText).trim();
      const targetMode = modeOverride ?? parserMode;
      if (!targetText) return undefined;

      setIsInputFocused(false);
      if (typeof document !== 'undefined' && document.activeElement instanceof HTMLTextAreaElement) {
        document.activeElement.blur();
      }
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
          validationWarning: result.validationWarning,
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

  // Track visible viewport height & virtual keyboard state on mobile Chrome/Safari
  useEffect(() => {
    if (!isMobileView || typeof window === 'undefined') {
      setVisualHeight(null);
      setIsKeyboardOpen(false);
      return;
    }

    const vv = window.visualViewport;
    let lastWidth = vv ? vv.width : window.innerWidth;
    let baselineHeight = Math.max(window.innerHeight, vv ? vv.height : 0);

    const updateViewport = () => {
      const currentWidth = vv ? vv.width : window.innerWidth;
      const currentHeight = vv ? vv.height : window.innerHeight;
      if (Math.abs(currentWidth - lastWidth) > 80) {
        lastWidth = currentWidth;
        baselineHeight = Math.max(window.innerHeight, currentHeight);
      } else if (currentHeight > baselineHeight) {
        baselineHeight = currentHeight;
      }

      setVisualHeight(Math.round(currentHeight));
      const keyboardOpen = vv
        ? vv.height < window.innerHeight * 0.78 || vv.height < baselineHeight * 0.78
        : false;
      setIsKeyboardOpen(keyboardOpen);
    };

    updateViewport();

    if (vv) {
      vv.addEventListener('resize', updateViewport);
      vv.addEventListener('scroll', updateViewport);
    }
    window.addEventListener('resize', updateViewport);

    return () => {
      if (vv) {
        vv.removeEventListener('resize', updateViewport);
        vv.removeEventListener('scroll', updateViewport);
      }
      window.removeEventListener('resize', updateViewport);
    };
  }, [isMobileView]);

  const isMobileCanvasCollapsed =
    isMobileView && (isKeyboardOpen || (mobileSection === 'input' && isInputFocused));

  const mobileCanvasHeightClass = isMobileCanvasCollapsed
    ? 'h-0 min-h-0 overflow-hidden opacity-0 pointer-events-none'
    : isMobileCanvasExpanded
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
      style={isMobileView ? { height: visualHeight ? `${visualHeight}px` : '100dvh' } : undefined}
      className={`flex flex-col bg-slate-50 text-slate-900 ${
        isMobileView ? 'h-[100dvh] overflow-hidden' : 'min-h-screen md:h-[100dvh] md:overflow-hidden'
      }`}
    >
      {/* Clean Single-Row 3-Zone Top Bar — slimmed on PC to maximize figure height */}
      <header
        className={`shrink-0 z-30 bg-white border-b border-slate-200 flex items-center justify-between gap-3 ${
          isMobileView ? 'h-11 px-3' : 'h-9 px-3 sm:px-4 sticky top-0'
        }`}
      >
        {/* Zone 1: Single-line Brand Wordmark */}
        <a
          href="#top"
          onClick={(e) => e.preventDefault()}
          className={`font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0 flex items-center gap-1.5 min-w-0 ${
            isMobileView ? 'text-[15px]' : 'text-sm sm:text-[15px]'
          }`}
        >
          <svg
            width={isMobileView ? 20 : 17}
            height={isMobileView ? 20 : 17}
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
        <nav className="hidden md:flex items-center gap-5 text-xs font-medium text-slate-600">
          <button
            type="button"
            onClick={() => {
              soundEngine.playClick();
              setViewportMode('pc');
            }}
            className={`inline-flex items-center gap-1.5 py-0.5 transition-colors whitespace-nowrap shrink-0 ${
              !isMobileView ? 'text-sky-700 font-semibold' : 'hover:text-slate-900'
            }`}
          >
            <Monitor className="w-3.5 h-3.5" />
            Máy tính
          </button>
          <button
            type="button"
            onClick={() => {
              soundEngine.playClick();
              setViewportMode('mobile');
            }}
            className={`inline-flex items-center gap-1.5 py-0.5 transition-colors whitespace-nowrap shrink-0 ${
              isMobileView ? 'text-sky-700 font-semibold' : 'hover:text-slate-900'
            }`}
          >
            <Smartphone className="w-3.5 h-3.5" />
            Di động
          </button>
        </nav>

        {/* Zone 3: Quiet Utility Controls */}
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => {
              soundEngine.playClick();
              setViewportMode((m) => (m === 'pc' ? 'mobile' : 'pc'));
            }}
            className={`md:hidden px-2.5 rounded-lg border border-slate-200 bg-white text-xs font-medium text-slate-700 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 ${
              isMobileView ? 'min-h-[34px]' : 'h-7'
            }`}
          >
            {isMobileView ? <Monitor className="w-3.5 h-3.5 text-sky-600" /> : <Smartphone className="w-3.5 h-3.5 text-sky-600" />}
            {isMobileView ? 'PC' : 'Di động'}
          </button>

          <button
            type="button"
            onClick={() => {
              soundEngine.playClick();
              setIsGuideOpen(true);
            }}
            title="Xem hướng dẫn sử dụng"
            aria-label="Hướng dẫn sử dụng"
            className={`rounded-lg border border-slate-200 bg-white hover:bg-slate-50 font-medium text-slate-700 inline-flex items-center gap-1 transition-colors whitespace-nowrap shrink-0 ${
              isMobileView ? 'min-h-[34px] px-2 text-xs' : 'h-7 px-2 sm:px-2.5 text-[11px]'
            }`}
          >
            <HelpCircle className="w-3.5 h-3.5 text-sky-600 shrink-0" />
            <span>Hướng dẫn</span>
          </button>

          <button
            type="button"
            onClick={handleToggleSound}
            title={soundOn ? 'Tắt âm thanh thao tác' : 'Bật âm thanh thao tác'}
            aria-label={soundOn ? 'Tắt âm thanh' : 'Bật âm thanh'}
            className={`rounded-lg border border-slate-200 bg-white hover:bg-slate-50 font-medium text-slate-700 inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 ${
              isMobileView ? 'min-h-[34px] px-2 text-xs' : 'h-7 px-2.5 text-[11px]'
            }`}
          >
            {soundOn ? (
              <Volume2 className="w-3.5 h-3.5 text-sky-600" />
            ) : (
              <VolumeX className="w-3.5 h-3.5 text-slate-500" />
            )}
            <span className="hidden sm:inline">{soundOn ? 'Âm thanh: Bật' : 'Âm thanh: Tắt'}</span>
          </button>
        </div>
      </header>

      {/* Main Content Area */}
      {!isMobileView ? (
        /* PC Studio Layout: Collapsible Left Tabbed Sidebar + Full-Height Dominant Canvas + Collapsible Right Steps/Annotation Sidebar */
        <main
          className={`flex-1 min-h-0 w-full max-w-[1920px] mx-auto p-1.5 grid gap-1.5 md:overflow-hidden ${
            isSidebarOpen && isRightPanelOpen
              ? 'grid-cols-1 md:grid-cols-[240px_minmax(0,1fr)_212px] lg:grid-cols-[276px_minmax(0,1fr)_236px] xl:grid-cols-[308px_minmax(0,1fr)_264px]'
              : isSidebarOpen
              ? 'grid-cols-1 md:grid-cols-[280px_minmax(0,1fr)] xl:grid-cols-[320px_minmax(0,1fr)]'
              : isRightPanelOpen
              ? 'grid-cols-1 md:grid-cols-[minmax(0,1fr)_236px] xl:grid-cols-[minmax(0,1fr)_268px]'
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
                          !res.validationWarning &&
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

          {/* Dominant Full-Height Canvas Anchor (order-1 on < md so Canvas stays pinned at top) */}
          <section className="order-1 md:order-2 flex flex-col min-h-[460px] md:min-h-0 overflow-hidden">
            <GeometryCanvas
              steps={steps}
              activeStepIndex={activeStepIndex}
              displayMode={displayMode}
              onDisplayModeChange={setDisplayMode}
              resetSignal={resetSignal}
              isSidebarOpen={isSidebarOpen}
              onToggleSidebar={handleToggleSidebar}
              isRightPanelOpen={isRightPanelOpen}
              onToggleRightPanel={handleToggleRightPanel}
            />
          </section>

          {/* Right Collapsible Steps & Pedagogical Note ("Chú thích") Sidebar */}
          {isRightPanelOpen && (
            <aside className="order-3 md:order-3 min-h-[260px] md:min-h-0 overflow-hidden">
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
                layout="sidebar"
                onCollapse={() => setIsRightPanelOpen(false)}
              />
            </aside>
          )}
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
              onToggleExpand={handleToggleExpand}
            />
          </div>

          {/* Direct Step Controls + One-Tap Step Strip (B1..KL) + Chú thích right under figure */}
          {!isMobileCanvasCollapsed && (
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
          )}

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
                      if (tab.id !== 'input') {
                        setIsInputFocused(false);
                      }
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
                        if (
                          !res.validationWarning &&
                          (!res.unrecognizedClauses || res.unrecognizedClauses.length === 0)
                        ) {
                          setMobileSection('steps');
                        }
                      }
                    }}
                    isAnalyzing={isAnalyzing}
                    parseMeta={parseMeta}
                    embedded
                    onInputFocusChange={setIsInputFocused}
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

      <UserGuideModal isOpen={isGuideOpen} onClose={() => setIsGuideOpen(false)} />
    </div>
  );
}
