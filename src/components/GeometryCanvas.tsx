import React, { useCallback, useEffect, useRef, useState } from 'react';
import gsap from 'gsap';
import {
  AlertTriangle,
  Compass,
  Download,
  Eye,
  EyeOff,
  Grid,
  LocateFixed,
  Maximize2,
  Minimize2,
  Move,
  PanelLeftClose,
  PanelLeftOpen,
  PanelRightClose,
  PanelRightOpen,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { DisplayMode, GeometryStep, Vec2 } from '../types/geometry';
import { dist, evaluateGeometryScene, normalize, perp, sub } from '../engine/geometryEngine';
import { soundEngine } from '../utils/sound';

interface GeometryCanvasProps {
  steps: GeometryStep[];
  activeStepIndex: number;
  displayMode: DisplayMode;
  onDisplayModeChange: (mode: DisplayMode) => void;
  resetSignal: number;
  compact?: boolean;
  isExpanded?: boolean;
  onToggleExpand?: () => void;
  isSidebarOpen?: boolean;
  onToggleSidebar?: () => void;
  isRightPanelOpen?: boolean;
  onToggleRightPanel?: () => void;
}

interface ViewState {
  offsetX: number;
  offsetY: number;
  scale: number; // pixels per world unit
}

const MIN_SCALE = 20;
const MAX_SCALE = 150;

export const GeometryCanvas = React.memo<GeometryCanvasProps>(({
  steps,
  activeStepIndex,
  displayMode,
  onDisplayModeChange,
  resetSignal,
  compact = false,
  isExpanded = false,
  onToggleExpand,
  isSidebarOpen = true,
  onToggleSidebar,
  isRightPanelOpen = true,
  onToggleRightPanel,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const [showGrid, setShowGrid] = useState(true);
  const [showLabels, setShowLabels] = useState(true);
  const [zoomPercent, setZoomPercent] = useState(100);
  const [draggingPointName, setDraggingPointName] = useState<string | null>(null);

  // Refs for 60fps interaction without React re-render jitter
  const viewRef = useRef<ViewState>({ offsetX: 0, offsetY: 0, scale: 58 });
  const overridesRef = useRef<Record<string, Vec2>>({});
  const hoveredPointRef = useRef<string | null>(null);
  const draggingPointRef = useRef<string | null>(null);
  const panningRef = useRef<{ active: boolean; startX: number; startY: number; origX: number; origY: number }>({
    active: false,
    startX: 0,
    startY: 0,
    origX: 0,
    origY: 0,
  });
  const pinchRef = useRef<{ active: boolean; startDist: number; startScale: number; midX: number; midY: number }>({
    active: false,
    startDist: 0,
    startScale: 58,
    midX: 0,
    midY: 0,
  });
  const sizeRef = useRef<{ width: number; height: number }>({ width: 720, height: 480 });
  const rafRef = useRef<number | null>(null);

  // GSAP-driven animation values (pure 60fps canvas rendering, zero React re-render overhead)
  const animRef = useRef({
    strokeProgress: 1,
    markProgress: 1,
    pointScale: 1,
    rippleProgress: 1,
    otherAlpha: 1,
    conclusionGlow: 0,
  });
  const stepTimelineRef = useRef<gsap.core.Timeline | null>(null);
  const modeTweenRef = useRef<gsap.core.Tween | null>(null);
  const viewTweenRef = useRef<gsap.core.Tween | null>(null);
  const isFirstRenderRef = useRef(true);

  // Keep props synced into refs for render loop
  const propsRef = useRef({ steps, activeStepIndex, displayMode, showGrid, showLabels });
  propsRef.current = { steps, activeStepIndex, displayMode, showGrid, showLabels };

  const worldToScreen = useCallback((p: Vec2): Vec2 => {
    const { offsetX, offsetY, scale } = viewRef.current;
    const { width, height } = sizeRef.current;
    return {
      x: width / 2 + offsetX + p.x * scale,
      y: height / 2 + offsetY - p.y * scale,
    };
  }, []);

  const screenToWorld = useCallback((sx: number, sy: number): Vec2 => {
    const { offsetX, offsetY, scale } = viewRef.current;
    const { width, height } = sizeRef.current;
    return {
      x: (sx - width / 2 - offsetX) / scale,
      y: -(sy - height / 2 - offsetY) / scale,
    };
  }, []);

  const drawFrame = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const { width, height } = sizeRef.current;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    if (canvas.width !== Math.round(width * dpr) || canvas.height !== Math.round(height * dpr)) {
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
    }

    ctx.save();
    ctx.scale(dpr, dpr);

    // 1. Clean bright drafting canvas background
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, width, height);

    const { steps: curSteps, activeStepIndex: curIdx, displayMode: curMode, showGrid: gridOn, showLabels: labelsOn } =
      propsRef.current;
    const { offsetX, offsetY, scale } = viewRef.current;

    // 2. Coordinate Grid (GeoGebra crisp subtle style)
    if (gridOn) {
      const originX = width / 2 + offsetX;
      const originY = height / 2 + offsetY;
      const stepPx = scale;

      if (stepPx >= 18) {
        ctx.lineWidth = 1;
        ctx.strokeStyle = '#F1F5F9';
        ctx.beginPath();
        const startX = ((originX % stepPx) + stepPx) % stepPx;
        for (let x = startX; x < width; x += stepPx) {
          ctx.moveTo(x, 0);
          ctx.lineTo(x, height);
        }
        const startY = ((originY % stepPx) + stepPx) % stepPx;
        for (let y = startY; y < height; y += stepPx) {
          ctx.moveTo(0, y);
          ctx.lineTo(width, y);
        }
        ctx.stroke();

        // Subtle major axes
        ctx.strokeStyle = '#E2E8F0';
        ctx.lineWidth = 1.25;
        ctx.beginPath();
        if (originX >= 0 && originX <= width) {
          ctx.moveTo(originX, 0);
          ctx.lineTo(originX, height);
        }
        if (originY >= 0 && originY <= height) {
          ctx.moveTo(0, originY);
          ctx.lineTo(width, originY);
        }
        ctx.stroke();
      }
    }

    if (curSteps.length === 0) {
      ctx.restore();
      return;
    }

    const activeStep = curSteps.find((s) => s.index === curIdx);
    const isConclusionActive = activeStep?.commandType === 'CONCLUSION';

    // Evaluate scene up to activeStepIndex (cumulative construction order)
    const visibleSteps = curSteps.filter((s) => s.index <= curIdx);
    const scene = evaluateGeometryScene(visibleSteps, overridesRef.current, curIdx);

    const anim = animRef.current;

    const getAlphaForStep = (stepIdx: number): number => {
      if (isConclusionActive) return 1.0;
      if (stepIdx === curIdx) return 1.0;
      return anim.otherAlpha;
    };

    const isHighlightedStep = (stepIdx: number): boolean => {
      return !isConclusionActive && stepIdx === curIdx;
    };

    // Helper: draw segment/ray/line with optional progressive GSAP stroke reveal (0..1)
    const drawLineOrSegment = (
      p1: Vec2,
      p2: Vec2,
      isLine?: boolean,
      isRay?: boolean,
      progress = 1
    ): { s1: Vec2; s2: Vec2 } => {
      const s1 = worldToScreen(p1);
      const s2 = worldToScreen(p2);
      const dx = s2.x - s1.x;
      const dy = s2.y - s1.y;
      const len = Math.hypot(dx, dy);
      if (len < 1e-3 || progress <= 0.001) return { s1, s2 };
      const ux = dx / len;
      const uy = dy / len;
      const extend = Math.max(width, height) * 1.4;
      const clampedP = Math.max(0, Math.min(1, progress));

      let start = s1;
      let end = s2;
      if (isLine) {
        const fullStart = { x: s1.x - ux * extend, y: s1.y - uy * extend };
        const fullEnd = { x: s2.x + ux * extend, y: s2.y + uy * extend };
        const midX = (s1.x + s2.x) / 2;
        const midY = (s1.y + s2.y) / 2;
        start = {
          x: midX + (fullStart.x - midX) * clampedP,
          y: midY + (fullStart.y - midY) * clampedP,
        };
        end = {
          x: midX + (fullEnd.x - midX) * clampedP,
          y: midY + (fullEnd.y - midY) * clampedP,
        };
      } else if (isRay) {
        const fullEnd = { x: s1.x + ux * extend, y: s1.y + uy * extend };
        end = {
          x: s1.x + (fullEnd.x - s1.x) * clampedP,
          y: s1.y + (fullEnd.y - s1.y) * clampedP,
        };
      } else if (clampedP < 1) {
        end = {
          x: s1.x + (s2.x - s1.x) * clampedP,
          y: s1.y + (s2.y - s1.y) * clampedP,
        };
      }

      ctx.beginPath();
      ctx.moveTo(start.x, start.y);
      ctx.lineTo(end.x, end.y);
      ctx.stroke();
      return { s1, s2 };
    };

    // Helper: draw haloed text for clean readability on top of lines
    const drawHaloText = (text: string, x: number, y: number, color: string, font: string, align: CanvasTextAlign = 'center') => {
      ctx.font = font;
      ctx.textAlign = align;
      ctx.textBaseline = 'middle';
      ctx.lineJoin = 'round';
      ctx.lineWidth = 4;
      ctx.strokeStyle = 'rgba(255,255,255,0.92)';
      ctx.strokeText(text, x, y);
      ctx.fillStyle = color;
      ctx.fillText(text, x, y);
    };

    // 2.5. Soft tinted fill for triangles explicitly referenced in the active Conclusion (e.g. △OEF cân)
    for (const poly of scene.conclusionPolygons) {
      const [v1, v2, v3] = poly.vertices;
      const p1 = scene.points[v1];
      const p2 = scene.points[v2];
      const p3 = scene.points[v3];
      if (!p1 || !p2 || !p3) continue;
      const isCurrentPoly = isConclusionActive && poly.stepIndex === curIdx;
      const s1 = worldToScreen(p1.pos);
      const s2 = worldToScreen(p2.pos);
      const s3 = worldToScreen(p3.pos);

      ctx.save();
      ctx.fillStyle = isCurrentPoly
        ? `rgba(219, 39, 119, ${0.06 + 0.08 * anim.conclusionGlow})`
        : `rgba(219, 39, 119, ${0.035 * anim.otherAlpha})`;
      ctx.beginPath();
      ctx.moveTo(s1.x, s1.y);
      ctx.lineTo(s2.x, s2.y);
      ctx.lineTo(s3.x, s3.y);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    // 3. Draw Circles (smooth compass sweep on active step)
    for (const circle of scene.circles) {
      const centerPt = scene.points[circle.center];
      if (!centerPt) continue;
      const sc = worldToScreen(centerPt.pos);
      const rPx = circle.radius * scale;
      const active = isHighlightedStep(circle.stepIndex);
      const sweep = active ? Math.max(0.001, anim.strokeProgress) : 1;

      ctx.save();
      ctx.globalAlpha = getAlphaForStep(circle.stepIndex);
      ctx.strokeStyle = active ? '#EA580C' : '#0284C7';
      ctx.lineWidth = active ? 2.6 : 1.9;
      ctx.beginPath();
      ctx.arc(sc.x, sc.y, Math.max(2, rPx), -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * sweep);
      ctx.stroke();

      if (circle.radiusLabel && (!active || sweep > 0.55)) {
        const labelAlpha = active ? Math.min(1, (sweep - 0.55) / 0.45) : 1;
        ctx.globalAlpha = getAlphaForStep(circle.stepIndex) * labelAlpha;
        const lx = sc.x + rPx * 0.72;
        const ly = sc.y - rPx * 0.72;
        drawHaloText(circle.radiusLabel, lx, ly, active ? '#C2410C' : '#0369A1', '600 12px "JetBrains Mono", monospace');
      }
      ctx.restore();
    }

    // 4. Draw Equal-Angle Arcs (Purple #7C3AED)
    for (const ang of scene.equalAngles) {
      const vPt = scene.points[ang.vertex];
      const p1Pt = scene.points[ang.p1];
      const p2Pt = scene.points[ang.p2];
      if (!vPt || !p1Pt || !p2Pt) continue;

      const sv = worldToScreen(vPt.pos);
      const s1 = worldToScreen(p1Pt.pos);
      const s2 = worldToScreen(p2Pt.pos);

      let a1 = Math.atan2(s1.y - sv.y, s1.x - sv.x);
      let a2 = Math.atan2(s2.y - sv.y, s2.x - sv.x);
      let diff = a2 - a1;
      while (diff > Math.PI) diff -= 2 * Math.PI;
      while (diff < -Math.PI) diff += 2 * Math.PI;

      const startAng = diff >= 0 ? a1 : a2;
      const endAng = diff >= 0 ? a1 + diff : a2 - diff;
      const midAng = (startAng + endAng) / 2;

      const active = isHighlightedStep(ang.stepIndex) || (Boolean(ang.isConclusion) && isConclusionActive && ang.stepIndex === curIdx);
      const mp = active ? anim.markProgress : 1;
      if (mp <= 0.01) continue;
      const animEndAng = startAng + (endAng - startAng) * mp;

      ctx.save();
      const baseAlpha = ang.isConclusion
        ? isConclusionActive && ang.stepIndex === curIdx
          ? 1.0
          : 0.45 * getAlphaForStep(ang.stepIndex)
        : getAlphaForStep(ang.stepIndex);
      ctx.globalAlpha = baseAlpha * mp;
      ctx.strokeStyle = ang.isConclusion ? '#DB2777' : active ? '#EA580C' : '#7C3AED';
      ctx.fillStyle = ang.isConclusion
        ? 'rgba(219, 39, 119, 0.12)'
        : active
        ? 'rgba(234, 88, 12, 0.11)'
        : 'rgba(124, 58, 237, 0.09)';
      ctx.lineWidth = active ? 2.1 : 1.7;

      const baseR = 24;
      // Soft filled sector
      ctx.beginPath();
      ctx.moveTo(sv.x, sv.y);
      ctx.arc(sv.x, sv.y, baseR, startAng, animEndAng);
      ctx.closePath();
      ctx.fill();

      // Arc strokes (1, 2, or 3 arcs for clear angle group distinction)
      const arcCount = Math.min(3, Math.max(1, ang.group));
      for (let k = 0; k < arcCount; k++) {
        ctx.beginPath();
        ctx.arc(sv.x, sv.y, baseR + k * 4.5, startAng, animEndAng);
        ctx.stroke();
      }

      if (ang.label && mp > 0.4) {
        const labelR = baseR + arcCount * 4.5 + 17;
        const lx = Math.max(36, Math.min(width - 36, sv.x + Math.cos(midAng) * labelR));
        const ly = Math.max(18, Math.min(height - 18, sv.y + Math.sin(midAng) * labelR));
        drawHaloText(
          ang.label,
          lx,
          ly,
          ang.isConclusion ? '#BE185D' : active ? '#C2410C' : '#6D28D9',
          '600 12px "Plus Jakarta Sans", sans-serif'
        );
      }
      ctx.restore();
    }

    // 5. Draw Right-Angle Squares (Red #DC2626)
    for (const ra of scene.rightAngles) {
      const vPt = scene.points[ra.vertex];
      const p1Pt = scene.points[ra.p1];
      const p2Pt = scene.points[ra.p2];
      if (!vPt || !p1Pt || !p2Pt) continue;

      const active = isHighlightedStep(ra.stepIndex);
      const mp = active ? anim.markProgress : 1;
      if (mp <= 0.01) continue;

      const sv = worldToScreen(vPt.pos);
      const s1 = worldToScreen(p1Pt.pos);
      const s2 = worldToScreen(p2Pt.pos);
      const u1 = normalize(sub(s1, sv));
      const u2 = normalize(sub(s2, sv));

      const sqSize = 12 * (0.45 + 0.55 * mp);
      const c1 = { x: sv.x + u1.x * sqSize, y: sv.y + u1.y * sqSize };
      const c2 = { x: sv.x + (u1.x + u2.x) * sqSize, y: sv.y + (u1.y + u2.y) * sqSize };
      const c3 = { x: sv.x + u2.x * sqSize, y: sv.y + u2.y * sqSize };

      ctx.save();
      ctx.globalAlpha = getAlphaForStep(ra.stepIndex) * mp;
      ctx.fillStyle = 'rgba(220, 38, 38, 0.14)';
      ctx.strokeStyle = '#DC2626';
      ctx.lineWidth = active ? 2.1 : 1.7;
      ctx.beginPath();
      ctx.moveTo(sv.x, sv.y);
      ctx.lineTo(c1.x, c1.y);
      ctx.lineTo(c2.x, c2.y);
      ctx.lineTo(c3.x, c3.y);
      ctx.closePath();
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(c1.x, c1.y);
      ctx.lineTo(c2.x, c2.y);
      ctx.lineTo(c3.x, c3.y);
      ctx.stroke();
      ctx.restore();
    }

    // 6. Draw Segments / Rays / Lines (progressive GSAP stroke reveal on active step)
    for (const seg of scene.segments) {
      const pFrom = scene.points[seg.from];
      const pTo = scene.points[seg.to];
      if (!pFrom || !pTo) continue;

      const isConclusionSeg = seg.colorHint === 'conclusion';
      const isCurrentConclusionSeg = isConclusionSeg && isConclusionActive && seg.stepIndex === curIdx;
      const active = isHighlightedStep(seg.stepIndex);
      const isConclusionMatch =
        isConclusionActive &&
        scene.conclusionHighlights.some(
          (tok) =>
            tok === `${seg.from}${seg.to}` ||
            tok === `${seg.to}${seg.from}` ||
            (tok.length === 3 && tok.includes(seg.from) && tok.includes(seg.to))
        );

      const segProgress = active || isCurrentConclusionSeg ? anim.strokeProgress : 1;

      ctx.save();
      if (isConclusionSeg && !isCurrentConclusionSeg && !isConclusionMatch) {
        // Keep earlier conclusion dashed helpers softly visible so students see prior targets without clutter
        ctx.globalAlpha = isConclusionActive ? 0.42 : Math.min(0.62, anim.otherAlpha);
      } else {
        ctx.globalAlpha = getAlphaForStep(seg.stepIndex);
      }

      let strokeColor = '#1E293B';
      if (seg.colorHint === 'parallel') strokeColor = '#0284C7';
      else if (seg.colorHint === 'perp') strokeColor = '#0F766E';
      else if (seg.colorHint === 'bisector') strokeColor = '#6D28D9';
      else if (seg.colorHint === 'aux') strokeColor = '#2563EB';
      else if (seg.colorHint === 'conclusion') strokeColor = '#DB2777';

      if (active) {
        strokeColor = '#EA580C';
      } else if (isConclusionMatch || isCurrentConclusionSeg) {
        strokeColor = '#DB2777';
      }

      // Soft pulsing highlight under segments referenced in the active Conclusion (KL)
      if ((isConclusionMatch || isCurrentConclusionSeg) && anim.conclusionGlow > 0.01) {
        ctx.save();
        ctx.strokeStyle = `rgba(219, 39, 119, ${0.28 * anim.conclusionGlow})`;
        ctx.lineWidth = 8;
        ctx.lineCap = 'round';
        drawLineOrSegment(pFrom.pos, pTo.pos, seg.isLine, seg.isRay, segProgress);
        ctx.restore();
      }

      ctx.strokeStyle = strokeColor;
      ctx.lineWidth = active ? 3.2 : isConclusionMatch || isCurrentConclusionSeg ? 2.8 : isConclusionSeg ? 2.0 : 2.1;
      ctx.lineCap = 'round';
      if (seg.dashed) {
        ctx.setLineDash([7, 5]);
      }

      const { s1, s2 } = drawLineOrSegment(pFrom.pos, pTo.pos, seg.isLine, seg.isRay, segProgress);
      ctx.setLineDash([]);

      const labelFade = active || isCurrentConclusionSeg ? Math.max(0, Math.min(1, (segProgress - 0.45) / 0.55)) : 1;

      // Line name label (e.g. a, b, c, d)
      if (seg.lineName && labelFade > 0.02) {
        ctx.globalAlpha = getAlphaForStep(seg.stepIndex) * labelFade;
        const dir = normalize(sub(s2, s1));
        const anchor = {
          x: Math.max(24, Math.min(width - 24, s2.x - dir.x * 18)),
          y: Math.max(20, Math.min(height - 20, s2.y - dir.y * 18 - 14)),
        };
        drawHaloText(seg.lineName, anchor.x, anchor.y, strokeColor, 'italic 600 14px "Plus Jakarta Sans", sans-serif');
      }

      // Segment length label (e.g. 6 cm)
      if (seg.lengthLabel && labelFade > 0.02) {
        ctx.globalAlpha = getAlphaForStep(seg.stepIndex) * labelFade;
        const mx = (s1.x + s2.x) / 2;
        const my = (s1.y + s2.y) / 2;
        const n = perp(normalize(sub(s2, s1)));
        const lx = Math.max(30, Math.min(width - 30, mx + n.x * 16));
        const ly = Math.max(18, Math.min(height - 18, my + n.y * 16));
        drawHaloText(seg.lengthLabel, lx, ly, active ? '#C2410C' : '#334155', '600 12px "JetBrains Mono", monospace');
      }

      ctx.restore();
    }

    // 7. Draw Equal-Segment Tick Marks (Purple #7C3AED)
    for (const eq of scene.equalSegments) {
      const p1 = scene.points[eq.p1];
      const p2 = scene.points[eq.p2];
      if (!p1 || !p2) continue;

      const active = isHighlightedStep(eq.stepIndex);
      const mp = active ? anim.markProgress : 1;
      if (mp <= 0.01) continue;

      const s1 = worldToScreen(p1.pos);
      const s2 = worldToScreen(p2.pos);
      const dir = normalize(sub(s2, s1));
      const normal = perp(dir);
      const mx = (s1.x + s2.x) / 2;
      const my = (s1.y + s2.y) / 2;

      const count = Math.min(3, Math.max(1, eq.group));
      const spacing = 5;
      const tickHalf = 6.5 * (0.45 + 0.55 * mp);

      ctx.save();
      ctx.globalAlpha = getAlphaForStep(eq.stepIndex) * mp;
      ctx.strokeStyle = active ? '#EA580C' : '#7C3AED';
      ctx.lineWidth = 2;
      ctx.lineCap = 'round';

      for (let i = 0; i < count; i++) {
        const offset = (i - (count - 1) / 2) * spacing;
        const cx = mx + dir.x * offset;
        const cy = my + dir.y * offset;
        ctx.beginPath();
        ctx.moveTo(cx - normal.x * tickHalf, cy - normal.y * tickHalf);
        ctx.lineTo(cx + normal.x * tickHalf, cy + normal.y * tickHalf);
        ctx.stroke();
      }
      ctx.restore();
    }

    // 8. Draw Parallel Arrows >> (Azure Blue #0284C7)
    for (const par of scene.parallelArrows) {
      const p1 = scene.points[par.p1];
      const p2 = scene.points[par.p2];
      if (!p1 || !p2) continue;

      const active = isHighlightedStep(par.stepIndex);
      const mp = active ? anim.markProgress : 1;
      if (mp <= 0.01) continue;

      const s1 = worldToScreen(p1.pos);
      const s2 = worldToScreen(p2.pos);
      // Consistent left-to-right orientation for chevron arrows
      const leftToRight = s2.x >= s1.x ? sub(s2, s1) : sub(s1, s2);
      const dir = normalize(leftToRight);
      const normal = perp(dir);

      // Place arrow slightly offset from midpoint so it doesn't collide with intersection points
      const t = 0.68;
      const bx = s1.x + (s2.x - s1.x) * t;
      const by = s1.y + (s2.y - s1.y) * t;

      ctx.save();
      ctx.globalAlpha = getAlphaForStep(par.stepIndex) * mp;
      ctx.strokeStyle = active ? '#EA580C' : '#0284C7';
      ctx.lineWidth = 2.1;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      const arm = 6.5 * (0.5 + 0.5 * mp);
      for (const shift of [-3.5, 3.5]) {
        const tipX = bx + dir.x * shift;
        const tipY = by + dir.y * shift;
        ctx.beginPath();
        ctx.moveTo(tipX - dir.x * arm + normal.x * arm * 0.72, tipY - dir.y * arm + normal.y * arm * 0.72);
        ctx.lineTo(tipX, tipY);
        ctx.lineTo(tipX - dir.x * arm - normal.x * arm * 0.72, tipY - dir.y * arm - normal.y * arm * 0.72);
        ctx.stroke();
      }
      ctx.restore();
    }

    // 9. Draw Points & Smart Clamped Labels
    const visiblePoints = Object.values(scene.points).filter((pt) => !pt.name.startsWith('_'));
    const centroid =
      visiblePoints.length > 0
        ? visiblePoints.reduce((acc, pt) => ({ x: acc.x + pt.pos.x, y: acc.y + pt.pos.y }), { x: 0, y: 0 })
        : { x: 0, y: 0 };
    if (visiblePoints.length > 0) {
      centroid.x /= visiblePoints.length;
      centroid.y /= visiblePoints.length;
    }
    const centroidScreen = worldToScreen(centroid);

    for (const pt of visiblePoints) {
      const sp = worldToScreen(pt.pos);
      const active = isHighlightedStep(pt.stepIndex);
      const isHovered = hoveredPointRef.current === pt.name;
      const isDragging = draggingPointRef.current === pt.name;

      ctx.save();
      ctx.globalAlpha = getAlphaForStep(pt.stepIndex);

      // Soft expanding ripple ring when a point is newly constructed on the active step
      if (active && anim.rippleProgress < 0.99) {
        const rippleR = 5 + anim.rippleProgress * 18;
        ctx.save();
        ctx.strokeStyle = `rgba(234, 88, 12, ${(1 - anim.rippleProgress) * 0.62})`;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(sp.x, sp.y, rippleR, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      // Drag/hover halo for free points
      if (pt.isFree && (isHovered || isDragging)) {
        ctx.fillStyle = 'rgba(2, 132, 199, 0.2)';
        ctx.beginPath();
        ctx.arc(sp.x, sp.y, 13, 0, Math.PI * 2);
        ctx.fill();
      }

      // Point dot with smooth GSAP pop-in on newly constructed step
      const baseRadius = pt.isFree ? (isDragging ? 6.5 : 5.5) : 4.2;
      const radius = Math.max(0.5, baseRadius * (active ? anim.pointScale : 1));
      ctx.beginPath();
      ctx.arc(sp.x, sp.y, radius, 0, Math.PI * 2);
      if (pt.isFree) {
        ctx.fillStyle = active ? '#EA580C' : '#0284C7';
        ctx.fill();
        ctx.lineWidth = 2;
        ctx.strokeStyle = '#FFFFFF';
        ctx.stroke();
      } else {
        ctx.fillStyle = active ? '#EA580C' : '#0F172A';
        ctx.fill();
        ctx.lineWidth = 1.5;
        ctx.strokeStyle = '#FFFFFF';
        ctx.stroke();
      }

      // Label pushed outward away from diagram centroid & clamped cleanly inside viewport
      if (labelsOn) {
        let outDir = sub(sp, centroidScreen);
        if (Math.hypot(outDir.x, outDir.y) < 10) {
          outDir = { x: 0.7, y: -0.7 };
        } else {
          outDir = normalize(outDir);
        }
        const pad = 20;
        const labelOffsetDist = 17;
        const rawLx = sp.x + outDir.x * labelOffsetDist;
        const rawLy = sp.y + outDir.y * labelOffsetDist;
        const lx = Math.max(pad, Math.min(width - pad, rawLx));
        const ly = Math.max(pad, Math.min(height - pad, rawLy));

        if (active) {
          ctx.globalAlpha = getAlphaForStep(pt.stepIndex) * Math.max(0, Math.min(1, anim.pointScale));
        }
        const labelColor = active ? '#C2410C' : pt.isFree ? '#0369A1' : '#0F172A';
        drawHaloText(pt.name, lx, ly, labelColor, '700 14px "Plus Jakarta Sans", sans-serif');
      }

      ctx.restore();
    }

    ctx.restore();
  }, [worldToScreen]);

  const scheduleDraw = useCallback(() => {
    if (rafRef.current !== null) return;
    rafRef.current = requestAnimationFrame(() => {
      rafRef.current = null;
      drawFrame();
    });
  }, [drawFrame]);

  // Fit & center the whole construction comfortably inside the viewport
  const centerView = useCallback(
    (resetOverrides = false, animate = false) => {
      if (resetOverrides) {
        overridesRef.current = {};
      }
      const scene = evaluateGeometryScene(propsRef.current.steps, overridesRef.current, propsRef.current.steps.length);
      const pts = Object.values(scene.points).filter((pt) => !pt.name.startsWith('_'));

      if (pts.length === 0) {
        viewTweenRef.current?.kill();
        viewRef.current = { offsetX: 0, offsetY: 0, scale: 58 };
        setZoomPercent(100);
        scheduleDraw();
        return;
      }

      let minX = Infinity;
      let maxX = -Infinity;
      let minY = Infinity;
      let maxY = -Infinity;
      for (const pt of pts) {
        minX = Math.min(minX, pt.pos.x);
        maxX = Math.max(maxX, pt.pos.x);
        minY = Math.min(minY, pt.pos.y);
        maxY = Math.max(maxY, pt.pos.y);
      }

      // Include circle bounds
      for (const cir of scene.circles) {
        const c = scene.points[cir.center]?.pos;
        if (c) {
          minX = Math.min(minX, c.x - cir.radius);
          maxX = Math.max(maxX, c.x + cir.radius);
          minY = Math.min(minY, c.y - cir.radius);
          maxY = Math.max(maxY, c.y + cir.radius);
        }
      }

      const { width, height } = sizeRef.current;
      const topReserve = 16;
      const bottomReserve = compact ? 34 : 46;
      const usableHeight = Math.max(120, height - topReserve - bottomReserve);
      const worldW = Math.max(3.5, maxX - minX);
      const worldH = Math.max(3.0, maxY - minY);
      const padRatio = compact ? 0.76 : 0.8;
      const fitScale = Math.max(
        MIN_SCALE,
        Math.min(125, Math.min((width * padRatio) / worldW, (usableHeight * padRatio) / worldH))
      );

      const midX = (minX + maxX) / 2;
      const midY = (minY + maxY) / 2;
      const verticalShift = (topReserve - bottomReserve) / 2;
      const targetView = {
        scale: fitScale,
        offsetX: -midX * fitScale,
        offsetY: midY * fitScale + verticalShift,
      };

      viewTweenRef.current?.kill();
      if (animate) {
        viewTweenRef.current = gsap.to(viewRef.current, {
          ...targetView,
          duration: 0.36,
          ease: 'power2.out',
          onUpdate: () => {
            scheduleDraw();
          },
          onComplete: () => {
            setZoomPercent(Math.round((fitScale / 58) * 100));
          },
        });
      } else {
        viewRef.current = targetView;
        setZoomPercent(Math.round((fitScale / 58) * 100));
        scheduleDraw();
      }
    },
    [compact, scheduleDraw]
  );

  const centerViewRef = useRef(centerView);
  centerViewRef.current = centerView;
  const lastFittedSizeRef = useRef<{ width: number; height: number }>({ width: 0, height: 0 });

  // ResizeObserver for crisp responsive sizing & auto-scaling when canvas grows/shrinks
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const updateSize = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 10 && rect.height > 10) {
        sizeRef.current = { width: rect.width, height: rect.height };
        const prev = lastFittedSizeRef.current;
        const significantResize =
          prev.width === 0 ||
          Math.abs(rect.width - prev.width) > 36 ||
          Math.abs(rect.height - prev.height) > 36;
        if (significantResize) {
          lastFittedSizeRef.current = { width: rect.width, height: rect.height };
          centerViewRef.current(false, false);
        } else {
          scheduleDraw();
        }
      }
    };

    updateSize();
    const ro = new ResizeObserver(updateSize);
    ro.observe(el);
    return () => {
      ro.disconnect();
      stepTimelineRef.current?.kill();
      modeTweenRef.current?.kill();
      viewTweenRef.current?.kill();
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    };
  }, [scheduleDraw]);

  // Reset overrides & center when problem changes
  useEffect(() => {
    centerView(true, false);
  }, [resetSignal, centerView]);

  // GSAP smooth geometric drawing animation whenever activeStepIndex changes
  useEffect(() => {
    if (steps.length === 0) {
      scheduleDraw();
      return;
    }

    // Skip intro animation only on the very first mount so the initial diagram appears crisp immediately
    if (isFirstRenderRef.current) {
      isFirstRenderRef.current = false;
      animRef.current.strokeProgress = 1;
      animRef.current.markProgress = 1;
      animRef.current.pointScale = 1;
      animRef.current.rippleProgress = 1;
      animRef.current.conclusionGlow = 0.55;
      scheduleDraw();
      return;
    }

    stepTimelineRef.current?.kill();

    const activeStep = steps.find((s) => s.index === activeStepIndex);
    const isConclusion = activeStep?.commandType === 'CONCLUSION';

    if (isConclusion) {
      animRef.current.strokeProgress = 0;
      animRef.current.markProgress = 0;
      animRef.current.pointScale = 1;
      animRef.current.rippleProgress = 1;
      animRef.current.conclusionGlow = 0;

      const tl = gsap.timeline({ onUpdate: scheduleDraw });
      tl.to(animRef.current, { strokeProgress: 1, duration: 0.42, ease: 'power2.out' }, 0)
        .to(animRef.current, { markProgress: 1, duration: 0.34, ease: 'power2.out' }, 0.12)
        .to(animRef.current, { conclusionGlow: 1, duration: 0.34, ease: 'sine.out' }, 0.08)
        .to(animRef.current, { conclusionGlow: 0.6, duration: 0.42, ease: 'sine.inOut' });
      stepTimelineRef.current = tl;
      return;
    }

    // Reset active step elements for smooth ruler/compass drawing animation
    animRef.current.strokeProgress = 0;
    animRef.current.markProgress = 0;
    animRef.current.pointScale = 0;
    animRef.current.rippleProgress = 0;
    animRef.current.conclusionGlow = 0;

    const tl = gsap.timeline({ onUpdate: scheduleDraw });
    tl.to(animRef.current, { pointScale: 1, duration: 0.36, ease: 'back.out(1.75)' }, 0)
      .to(animRef.current, { rippleProgress: 1, duration: 0.62, ease: 'power2.out' }, 0.02)
      .to(animRef.current, { strokeProgress: 1, duration: 0.48, ease: 'power2.out' }, 0.04)
      .to(animRef.current, { markProgress: 1, duration: 0.34, ease: 'power2.out' }, 0.24);
    stepTimelineRef.current = tl;
  }, [activeStepIndex, steps, scheduleDraw]);

  // Smooth GSAP cross-fade when toggling between Cumulative and Isolate display modes
  useEffect(() => {
    const activeStep = steps.find((s) => s.index === activeStepIndex);
    const isConclusion = activeStep?.commandType === 'CONCLUSION';
    const targetAlpha = displayMode === 'isolate' && !isConclusion ? 0.14 : 1.0;

    modeTweenRef.current?.kill();
    modeTweenRef.current = gsap.to(animRef.current, {
      otherAlpha: targetAlpha,
      duration: 0.26,
      ease: 'power2.out',
      onUpdate: scheduleDraw,
    });
  }, [displayMode, activeStepIndex, steps, scheduleDraw]);

  // Redraw when grid or labels toggle
  useEffect(() => {
    scheduleDraw();
  }, [showGrid, showLabels, scheduleDraw]);

  // Find closest draggable free point at canvas coordinates
  const hitTestFreePoint = (sx: number, sy: number, hitRadius = 18): string | null => {
    const visibleSteps = propsRef.current.steps.filter((s) => s.index <= propsRef.current.activeStepIndex);
    const scene = evaluateGeometryScene(visibleSteps, overridesRef.current, propsRef.current.activeStepIndex);
    let best: string | null = null;
    let bestDist = hitRadius;
    for (const pt of Object.values(scene.points)) {
      if (!pt.isFree || pt.name.startsWith('_')) continue;
      const sp = worldToScreen(pt.pos);
      const d = Math.hypot(sp.x - sx, sp.y - sy);
      if (d < bestDist) {
        bestDist = d;
        best = pt.name;
      }
    }
    return best;
  };

  const getLocalPos = (clientX: number, clientY: number): Vec2 => {
    const rect = canvasRef.current!.getBoundingClientRect();
    return { x: clientX - rect.left, y: clientY - rect.top };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (e.pointerType === 'touch' && !e.isPrimary) return;
    const pos = getLocalPos(e.clientX, e.clientY);
    const hitRadius = e.pointerType === 'touch' ? 28 : 18;
    const hit = hitTestFreePoint(pos.x, pos.y, hitRadius);

    (e.currentTarget as HTMLCanvasElement).setPointerCapture(e.pointerId);

    if (hit) {
      draggingPointRef.current = hit;
      setDraggingPointName(hit);
      scheduleDraw();
    } else {
      panningRef.current = {
        active: true,
        startX: pos.x,
        startY: pos.y,
        origX: viewRef.current.offsetX,
        origY: viewRef.current.offsetY,
      };
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const pos = getLocalPos(e.clientX, e.clientY);

    if (draggingPointRef.current) {
      const worldPos = screenToWorld(pos.x, pos.y);
      overridesRef.current = {
        ...overridesRef.current,
        [draggingPointRef.current]: worldPos,
      };
      scheduleDraw();
      return;
    }

    if (panningRef.current.active) {
      viewRef.current = {
        ...viewRef.current,
        offsetX: panningRef.current.origX + (pos.x - panningRef.current.startX),
        offsetY: panningRef.current.origY + (pos.y - panningRef.current.startY),
      };
      scheduleDraw();
      return;
    }

    if (e.pointerType === 'mouse') {
      const hit = hitTestFreePoint(pos.x, pos.y, 16);
      if (hoveredPointRef.current !== hit) {
        hoveredPointRef.current = hit;
        if (canvasRef.current) {
          canvasRef.current.style.cursor = hit ? 'grab' : 'default';
        }
        scheduleDraw();
      }
    }
  };

  const handlePointerUp = () => {
    draggingPointRef.current = null;
    panningRef.current.active = false;
    setDraggingPointName(null);
    scheduleDraw();
  };

  // Pinch-to-zoom for mobile/tablet touchscreens
  const handleTouchStart = (e: React.TouchEvent<HTMLCanvasElement>) => {
    if (e.touches.length === 2) {
      draggingPointRef.current = null;
      panningRef.current.active = false;
      const t0 = getLocalPos(e.touches[0].clientX, e.touches[0].clientY);
      const t1 = getLocalPos(e.touches[1].clientX, e.touches[1].clientY);
      pinchRef.current = {
        active: true,
        startDist: Math.max(10, dist(t0, t1)),
        startScale: viewRef.current.scale,
        midX: (t0.x + t1.x) / 2,
        midY: (t0.y + t1.y) / 2,
      };
    }
  };

  const handleTouchMove = (e: React.TouchEvent<HTMLCanvasElement>) => {
    if (pinchRef.current.active && e.touches.length === 2) {
      const t0 = getLocalPos(e.touches[0].clientX, e.touches[0].clientY);
      const t1 = getLocalPos(e.touches[1].clientX, e.touches[1].clientY);
      const curDist = Math.max(10, dist(t0, t1));
      const nextScale = Math.max(
        MIN_SCALE,
        Math.min(MAX_SCALE, pinchRef.current.startScale * (curDist / pinchRef.current.startDist))
      );
      viewRef.current = { ...viewRef.current, scale: nextScale };
      setZoomPercent(Math.round((nextScale / 58) * 100));
      scheduleDraw();
    }
  };

  const handleTouchEnd = () => {
    pinchRef.current.active = false;
  };

  const handleWheel = (e: React.WheelEvent<HTMLCanvasElement>) => {
    e.preventDefault();
    const pos = getLocalPos(e.clientX, e.clientY);
    const before = screenToWorld(pos.x, pos.y);
    const factor = e.deltaY < 0 ? 1.1 : 0.91;
    const nextScale = Math.max(MIN_SCALE, Math.min(MAX_SCALE, viewRef.current.scale * factor));
    const { width, height } = sizeRef.current;

    viewRef.current = {
      scale: nextScale,
      offsetX: pos.x - width / 2 - before.x * nextScale,
      offsetY: pos.y - height / 2 + before.y * nextScale,
    };
    setZoomPercent(Math.round((nextScale / 58) * 100));
    scheduleDraw();
  };

  const adjustZoom = (factor: number) => {
    soundEngine.playClick();
    const nextScale = Math.max(MIN_SCALE, Math.min(MAX_SCALE, viewRef.current.scale * factor));
    viewRef.current = { ...viewRef.current, scale: nextScale };
    setZoomPercent(Math.round((nextScale / 58) * 100));
    scheduleDraw();
  };

  const handleDownloadImage = () => {
    const srcCanvas = canvasRef.current;
    if (!srcCanvas || srcCanvas.width === 0 || srcCanvas.height === 0) return;

    soundEngine.playClick();

    const offscreenCanvas = document.createElement('canvas');
    offscreenCanvas.width = srcCanvas.width;
    offscreenCanvas.height = srcCanvas.height;
    const ctx = offscreenCanvas.getContext('2d');
    if (!ctx) return;

    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, offscreenCanvas.width, offscreenCanvas.height);
    ctx.drawImage(srcCanvas, 0, 0);

    const fileName = `hinh-hoc-7a9-buoc-${activeStepIndex}.png`;
    const triggerDownload = (href: string, onDone?: () => void) => {
      const link = document.createElement('a');
      link.href = href;
      link.download = fileName;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      if (onDone) {
        window.setTimeout(onDone, 1000);
      }
    };

    if (typeof offscreenCanvas.toBlob === 'function') {
      offscreenCanvas.toBlob((blob) => {
        if (blob) {
          const url = URL.createObjectURL(blob);
          triggerDownload(url, () => URL.revokeObjectURL(url));
        } else {
          triggerDownload(offscreenCanvas.toDataURL('image/png'));
        }
      }, 'image/png');
    } else {
      triggerDownload(offscreenCanvas.toDataURL('image/png'));
    }
  };

  const validationWarning = steps.find(
    (s) => typeof s.params?.validationWarning === 'string'
  )?.params?.validationWarning as string | undefined;

  return (
    <div className="flex flex-col flex-1 min-h-0 bg-white border border-slate-200 rounded-xl overflow-hidden">
      {/* Single-Row Responsive Canvas Toolbar — compact height on PC to maximize figure height */}
      <div
        className={`flex items-center justify-between gap-1.5 border-b border-slate-200 bg-slate-50/70 overflow-x-auto ${
          compact ? 'px-2 py-1.5' : 'px-2 sm:px-2.5 py-1'
        }`}
      >
        {/* Left: Optional PC Sidebar Toggle + Display Mode Toggle */}
        <div className="flex items-center gap-1.5 min-w-0 shrink-0">
          {!compact && onToggleSidebar && (
            <button
              type="button"
              onClick={() => {
                soundEngine.playClick();
                onToggleSidebar();
              }}
              title={isSidebarOpen ? 'Thu gọn bảng đề bài bên trái' : 'Mở bảng đề bài bên trái'}
              aria-label={isSidebarOpen ? 'Thu gọn bảng trái' : 'Mở bảng trái'}
              className={`hidden md:inline-flex min-h-[30px] px-2 items-center gap-1.5 rounded-lg border text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                !isSidebarOpen
                  ? 'bg-sky-50 border-sky-200 text-sky-700'
                  : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-100'
              }`}
            >
              {isSidebarOpen ? (
                <PanelLeftClose className="w-3.5 h-3.5 shrink-0" />
              ) : (
                <PanelLeftOpen className="w-3.5 h-3.5 shrink-0" />
              )}
              <span className={isSidebarOpen ? 'hidden xl:inline' : 'hidden lg:inline'}>
                {isSidebarOpen ? 'Ẩn đề' : 'Hiện đề'}
              </span>
            </button>
          )}

          <div
            className="inline-flex items-center p-0.5 bg-slate-200/75 rounded-lg shrink-0"
            role="group"
            aria-label="Chế độ hiển thị bước vẽ"
          >
            <button
              type="button"
              onClick={() => {
                soundEngine.playClick();
                onDisplayModeChange('cumulative');
              }}
              className={`${
                compact ? 'min-h-[32px] px-2' : 'min-h-[26px] px-2 sm:px-2.5'
              } text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                displayMode === 'cumulative'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <span className="2xl:hidden">Từng bước</span>
              <span className="hidden 2xl:inline">Tích lũy từng bước</span>
            </button>
            <button
              type="button"
              onClick={() => {
                soundEngine.playClick();
                onDisplayModeChange('isolate');
              }}
              className={`${
                compact ? 'min-h-[32px] px-2' : 'min-h-[26px] px-2 sm:px-2.5'
              } text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                displayMode === 'isolate'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <span className="2xl:hidden">1 bước</span>
              <span className="hidden 2xl:inline">Chỉ làm rõ lệnh chọn</span>
            </button>
          </div>
        </div>

        {/* Right: Canvas Utility Controls + Right Sidebar Toggle */}
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => {
              soundEngine.playClick();
              setShowGrid((g) => !g);
            }}
            title={showGrid ? 'Ẩn lưới tọa độ' : 'Hiện lưới tọa độ'}
            className={`${
              compact ? 'min-w-[32px] min-h-[32px]' : 'min-w-[30px] min-h-[30px]'
            } inline-flex items-center justify-center rounded-lg border text-xs font-medium transition-colors ${
              showGrid
                ? 'bg-sky-50 border-sky-200 text-sky-700'
                : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-100'
            }`}
            aria-label="Bật tắt lưới tọa độ"
          >
            <Grid className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            onClick={() => {
              soundEngine.playClick();
              setShowLabels((l) => !l);
            }}
            title={showLabels ? 'Ẩn tên điểm' : 'Hiện tên điểm'}
            className={`${
              compact ? 'min-w-[32px] min-h-[32px]' : 'min-w-[30px] min-h-[30px]'
            } inline-flex items-center justify-center rounded-lg border text-xs font-medium transition-colors ${
              showLabels
                ? 'bg-sky-50 border-sky-200 text-sky-700'
                : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-100'
            }`}
            aria-label="Bật tắt nhãn điểm"
          >
            {showLabels ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
          </button>

          <div className="h-4 w-px bg-slate-200 mx-0.5 hidden sm:block" />

          <button
            type="button"
            onClick={() => adjustZoom(0.86)}
            title="Thu nhỏ"
            className={`${
              compact ? 'min-w-[32px] min-h-[32px]' : 'min-w-[30px] min-h-[30px]'
            } inline-flex items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-100 transition-colors`}
            aria-label="Thu nhỏ"
          >
            <ZoomOut className="w-3.5 h-3.5" />
          </button>

          <span className="hidden lg:inline-block min-w-[38px] text-center text-xs font-mono tabular-nums text-slate-600">
            {zoomPercent}%
          </span>

          <button
            type="button"
            onClick={() => adjustZoom(1.16)}
            title="Phóng to"
            className={`${
              compact ? 'min-w-[32px] min-h-[32px]' : 'min-w-[30px] min-h-[30px]'
            } inline-flex items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-100 transition-colors`}
            aria-label="Phóng to"
          >
            <ZoomIn className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            onClick={() => {
              soundEngine.playClick();
              centerView(true, true);
            }}
            title="Căn giữa và đặt lại vị trí các đỉnh về ban đầu"
            aria-label="Đặt lại khung hình"
            className={`${
              compact ? 'min-w-[32px] min-h-[32px] sm:px-2.5' : 'min-w-[30px] min-h-[30px] xl:px-2'
            } inline-flex items-center justify-center gap-1 rounded-lg border border-slate-200 bg-white text-xs font-medium text-slate-700 hover:bg-slate-100 transition-colors whitespace-nowrap shrink-0`}
          >
            <LocateFixed className="w-3.5 h-3.5 text-sky-600 shrink-0" />
            <span className={compact ? 'hidden sm:inline' : 'hidden xl:inline'}>Đặt lại</span>
          </button>

          <button
            type="button"
            disabled={steps.length === 0}
            onClick={handleDownloadImage}
            title="Tải ảnh hình vẽ về máy (PNG)"
            aria-label="Tải ảnh hình vẽ về máy"
            className={`${
              compact ? 'min-w-[32px] min-h-[32px] sm:px-2.5' : 'min-w-[30px] min-h-[30px] xl:px-2'
            } inline-flex items-center justify-center gap-1 rounded-lg border border-slate-200 bg-white text-xs font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-45 disabled:pointer-events-none transition-colors whitespace-nowrap shrink-0`}
          >
            <Download className="w-3.5 h-3.5 text-sky-600 shrink-0" />
            <span className={compact ? 'hidden sm:inline' : 'hidden xl:inline'}>Tải ảnh</span>
          </button>

          {!compact && onToggleRightPanel && (
            <button
              type="button"
              onClick={() => {
                soundEngine.playClick();
                onToggleRightPanel();
              }}
              title={
                isRightPanelOpen
                  ? 'Ẩn thanh bước vẽ & chú thích bên phải'
                  : 'Hiện thanh bước vẽ & chú thích bên phải'
              }
              aria-label={isRightPanelOpen ? 'Ẩn thanh chú thích bên phải' : 'Hiện thanh chú thích bên phải'}
              className={`hidden md:inline-flex min-h-[30px] px-2 items-center gap-1.5 rounded-lg border text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                !isRightPanelOpen
                  ? 'bg-sky-50 border-sky-200 text-sky-700'
                  : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-100'
              }`}
            >
              {isRightPanelOpen ? (
                <PanelRightClose className="w-3.5 h-3.5 shrink-0" />
              ) : (
                <PanelRightOpen className="w-3.5 h-3.5 shrink-0" />
              )}
              <span className={isRightPanelOpen ? 'hidden xl:inline' : 'hidden lg:inline'}>
                {isRightPanelOpen ? 'Ẩn chú thích' : 'Chú thích'}
              </span>
            </button>
          )}

          {compact && onToggleExpand && (
            <button
              type="button"
              onClick={() => {
                soundEngine.playClick();
                onToggleExpand();
              }}
              title={isExpanded ? 'Thu gọn khung hình' : 'Phóng rộng khung hình'}
              aria-label={isExpanded ? 'Thu gọn khung hình' : 'Phóng rộng khung hình'}
              className={`min-w-[32px] min-h-[32px] sm:min-w-[36px] sm:min-h-[36px] inline-flex items-center justify-center rounded-lg border text-xs font-medium transition-colors shrink-0 ${
                isExpanded
                  ? 'bg-sky-50 border-sky-200 text-sky-700'
                  : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-100'
              }`}
            >
              {isExpanded ? (
                <Minimize2 className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
              ) : (
                <Maximize2 className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
              )}
            </button>
          )}
        </div>
      </div>

      {/* Main Drafting Stage */}
      <div
        ref={containerRef}
        className={`relative flex-1 w-full bg-white select-none overflow-hidden ${
          compact ? 'min-h-[140px]' : 'min-h-[360px]'
        }`}
      >
        <canvas
          ref={canvasRef}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          onTouchStart={handleTouchStart}
          onTouchMove={handleTouchMove}
          onTouchEnd={handleTouchEnd}
          onWheel={handleWheel}
          style={{ touchAction: 'none' }}
          className="block w-full h-full"
        />

        {validationWarning && (
          <div
            role="alert"
            className="pointer-events-none absolute top-2 left-2 right-2 sm:left-3 sm:right-3 z-10 flex justify-center"
          >
            <div className="bg-amber-50/95 backdrop-blur-xs border border-amber-300 text-amber-950 rounded-lg px-3 py-2 shadow-xs flex items-start gap-2 max-w-xl text-xs leading-relaxed">
              <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
              <span>{validationWarning}</span>
            </div>
          </div>
        )}

        {/* Quiet legend & interaction guide along bottom of canvas */}
        <div className="pointer-events-none absolute bottom-1.5 sm:bottom-2 left-1.5 sm:left-2.5 right-1.5 sm:right-2.5 flex flex-wrap items-center justify-between gap-1.5 text-[11px] sm:text-xs text-slate-600">
          <div className="bg-white/92 backdrop-blur-xs px-2 py-0.5 sm:px-2.5 sm:py-1 rounded-md border border-slate-200/90 flex items-center gap-1.5">
            <Move className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-sky-600 shrink-0" />
            <span>
              {draggingPointName
                ? `Đang kéo đỉnh ${draggingPointName}`
                : compact
                ? 'Kéo đỉnh xanh · Kéo nền để dịch'
                : 'Kéo đỉnh xanh để đổi hình · Kéo nền để di chuyển'}
            </span>
          </div>
          {!compact && (
            <div className="bg-white/92 backdrop-blur-xs px-2.5 py-1 rounded-md border border-slate-200/90 hidden xl:flex items-center gap-2.5">
              <span className="text-orange-700 font-medium">Nét cam: Bước chọn</span>
              <span aria-hidden="true">·</span>
              <span className="text-pink-700 font-medium">Hồng đứt: Cần CM/Tính</span>
              <span aria-hidden="true">·</span>
              <span className="text-red-700 font-medium">Vuông đỏ: 90°</span>
              <span aria-hidden="true">·</span>
              <span className="text-violet-700 font-medium">Tím: Bằng nhau</span>
              <span aria-hidden="true">·</span>
              <span className="text-sky-700 font-medium">{'>>'} Song song</span>
            </div>
          )}
        </div>

        {steps.length === 0 && (
          <div className="absolute inset-0 flex flex-col items-center justify-center text-center p-6 bg-slate-50/60">
            <Compass className="w-10 h-10 text-slate-400 mb-3" />
            <p className="text-sm font-semibold text-slate-700">Chưa có lệnh dựng hình</p>
            <p className="text-xs text-slate-500 mt-1 max-w-xs">
              Hãy nhập đề bài Hình học 7 hoặc chọn một đề mẫu rồi nhấn Phân tích & Vẽ hình.
            </p>
          </div>
        )}
      </div>
    </div>
  );
});
