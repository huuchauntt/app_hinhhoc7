import {
  ComputedScene,
  EqualAngleMark,
  EqualSegmentMark,
  GeoCircle,
  GeoPoint,
  GeoPolygon,
  GeoSegment,
  GeometryStep,
  ParallelArrowMark,
  RightAngleMark,
  Vec2,
} from '../types/geometry';
import { stripAngleHats } from './mathNormalizer';

const EPS = 1e-6;

export function add(a: Vec2, b: Vec2): Vec2 {
  return { x: a.x + b.x, y: a.y + b.y };
}

export function sub(a: Vec2, b: Vec2): Vec2 {
  return { x: a.x - b.x, y: a.y - b.y };
}

export function scale(v: Vec2, s: number): Vec2 {
  return { x: v.x * s, y: v.y * s };
}

export function dot(a: Vec2, b: Vec2): number {
  return a.x * b.x + a.y * b.y;
}

export function cross(a: Vec2, b: Vec2): number {
  return a.x * b.y - a.y * b.x;
}

export function length(v: Vec2): number {
  return Math.hypot(v.x, v.y);
}

export function dist(a: Vec2, b: Vec2): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

export function normalize(v: Vec2): Vec2 {
  const len = length(v);
  if (len < EPS) return { x: 1, y: 0 };
  return { x: v.x / len, y: v.y / len };
}

export function perp(v: Vec2): Vec2 {
  return { x: -v.y, y: v.x };
}

export function midpoint(a: Vec2, b: Vec2): Vec2 {
  return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
}

export function rotate(v: Vec2, rad: number): Vec2 {
  const c = Math.cos(rad);
  const s = Math.sin(rad);
  return { x: v.x * c - v.y * s, y: v.x * s + v.y * c };
}

export function projectPointOnLine(p: Vec2, a: Vec2, b: Vec2): Vec2 {
  const ab = sub(b, a);
  const denom = dot(ab, ab);
  if (denom < EPS) return { ...a };
  const t = dot(sub(p, a), ab) / denom;
  return add(a, scale(ab, t));
}

export function lineIntersection(a1: Vec2, a2: Vec2, b1: Vec2, b2: Vec2): Vec2 | null {
  const r = sub(a2, a1);
  const s = sub(b2, b1);
  const denom = cross(r, s);
  if (Math.abs(denom) < EPS) return null;
  const t = cross(sub(b1, a1), s) / denom;
  return add(a1, scale(r, t));
}

export function degToRad(deg: number): number {
  return (deg * Math.PI) / 180;
}

/**
 * Evaluates all geometry construction steps sequentially from freePointOverrides.
 * Dependent points are always recomputed analytically so dragging free points updates
 * the entire figure cleanly at 60fps.
 */
export function evaluateGeometryScene(
  steps: GeometryStep[],
  freePointOverrides: Record<string, Vec2>,
  activeStepIndex: number
): ComputedScene {
  const points: Record<string, GeoPoint> = {};
  const segments: GeoSegment[] = [];
  const circles: GeoCircle[] = [];
  const rightAngles: RightAngleMark[] = [];
  const equalSegments: EqualSegmentMark[] = [];
  const equalAngles: EqualAngleMark[] = [];
  const parallelArrows: ParallelArrowMark[] = [];
  const conclusionPolygons: GeoPolygon[] = [];

  let eqSegGroup = 0;
  let eqAngGroup = 0;
  let parGroup = 0;

  const isPointOnSegment = (p: Vec2, a: Vec2, b: Vec2, tol = 1e-2): boolean => {
    const ab = sub(b, a);
    const abLen = length(ab);
    if (abLen < EPS) return dist(p, a) < tol;
    const perpDist = Math.abs(cross(sub(p, a), ab)) / abLen;
    if (perpDist > tol) return false;
    const t = dot(sub(p, a), ab) / (abLen * abLen);
    return t >= -1e-2 && t <= 1 + 1e-2;
  };

  const hasSegment = (a: string, b: string) =>
    segments.some(
      (s) =>
        !s.isLine &&
        !s.isRay &&
        s.colorHint !== 'conclusion' &&
        ((s.from === a && s.to === b) || (s.from === b && s.to === a))
    );

  const ensureFreePoint = (name: string, defaultPos: Vec2, stepIndex: number): Vec2 => {
    if (points[name]) return points[name].pos;
    const pos = freePointOverrides[name] ? { ...freePointOverrides[name] } : { ...defaultPos };
    points[name] = {
      name,
      pos,
      isFree: true,
      constraint: { type: 'free' },
      stepIndex,
    };
    return pos;
  };

  const setDependentPoint = (
    name: string,
    pos: Vec2,
    stepIndex: number,
    isFree = false,
    constraint?: GeoPoint['constraint']
  ) => {
    points[name] = {
      name,
      pos,
      isFree,
      constraint: constraint || (isFree ? { type: 'free' } : undefined),
      stepIndex,
    };
  };

  const getPt = (name: string, fallback: Vec2 = { x: 0, y: 0 }, stepIndex = 1): Vec2 => {
    if (points[name]) return points[name].pos;
    return ensureFreePoint(name, fallback, stepIndex);
  };

  const addSeg = (
    from: string,
    to: string,
    stepIndex: number,
    opts?: Partial<Omit<GeoSegment, 'id' | 'from' | 'to' | 'stepIndex'>>
  ) => {
    segments.push({
      id: `seg-${stepIndex}-${from}-${to}-${segments.length}`,
      from,
      to,
      stepIndex,
      ...opts,
    });
  };

  for (const step of steps) {
    const p = step.params || {};
    const idx = step.index;

    switch (step.commandType) {
      case 'TRIANGLE': {
        const [v0, v1, v2] = (p.vertices as string[]) || ['A', 'B', 'C'];
        const isAcute = p.kind === 'acute';
        const isObtuse = p.kind === 'obtuse';
        const sideLengths: Record<string, number> = p.sideLengths || {};

        const getSide = (a: string, b: string): number | undefined =>
          sideLengths[`${a}${b}`] ?? sideLengths[`${b}${a}`];

        const baseLen = getSide(v1, v2);
        const sideA = getSide(v0, v1);
        const sideB = getSide(v0, v2);

        const hasAll3Sides = baseLen !== undefined && sideA !== undefined && sideB !== undefined;
        const invalidTriangle =
          Boolean(p.triangleInequalityError) ||
          (hasAll3Sides &&
            !(
              baseLen! > 0 &&
              sideA! > 0 &&
              sideB! > 0 &&
              baseLen! + sideA! > sideB! + 1e-9 &&
              baseLen! + sideB! > sideA! + 1e-9 &&
              sideA! + sideB! > baseLen! + 1e-9
            ));

        if (invalidTriangle) {
          const edges = [
            { a: v1, b: v2, len: baseLen ?? 6 },
            { a: v0, b: v1, len: sideA ?? 2 },
            { a: v0, b: v2, len: sideB ?? 2 },
          ].sort((x, y) => y.len - x.len);
          const longest = edges[0];
          const r1Seg = edges[1];
          const r2Seg = edges[2];
          const maxL = Math.max(0.6, longest.len);
          const leftPt = longest.a;
          const rightPt = longest.b;
          const rLeft = r1Seg.a === leftPt || r1Seg.b === leftPt ? r1Seg.len : r2Seg.len;
          const rRight = r1Seg.a === leftPt || r1Seg.b === leftPt ? r2Seg.len : r1Seg.len;
          const pL = ensureFreePoint(leftPt, { x: -maxL / 2, y: -1.2 }, idx);
          const pR = ensureFreePoint(rightPt, { x: pL.x + maxL, y: pL.y }, idx);
          const actualL = Math.max(0.6, dist(pL, pR));
          const ratio = actualL / maxL;
          addSeg(leftPt, rightPt, idx, { colorHint: 'base', lengthLabel: `${longest.len} cm` });
          circles.push(
            {
              id: `cir-${idx}-ineq-L`,
              center: leftPt,
              radius: Math.max(0.25, rLeft * ratio),
              radiusLabel: `${rLeft} cm`,
              stepIndex: idx,
            },
            {
              id: `cir-${idx}-ineq-R`,
              center: rightPt,
              radius: Math.max(0.25, rRight * ratio),
              radiusLabel: `${rRight} cm`,
              stepIndex: idx,
            }
          );
          break;
        }

        const verts = [v0, v1, v2];
        const existing = verts.filter((v) => Boolean(points[v]));
        const missing = verts.find((v) => !points[v]);

        if (existing.length === 2 && missing) {
          const [e1, e2] = existing;
          const pE1 = points[e1].pos;
          const pE2 = points[e2].pos;
          const actualBase = Math.max(0.5, dist(pE1, pE2));
          const midE = midpoint(pE1, pE2);
          const uBase = normalize(sub(pE2, pE1));
          let outN = perp(uBase);
          const oppPtName =
            (p.oppositeOf as string | undefined) ||
            Object.keys(points).find(
              (k) => !k.startsWith('_') && k !== e1 && k !== e2 && hasSegment(e1, k) && hasSegment(e2, k)
            );
          if (oppPtName && points[oppPtName]) {
            const toOpp = sub(points[oppPtName].pos, midE);
            const sameSide = Boolean(p.sameSide);
            if (sameSide ? dot(outN, toOpp) < 0 : dot(outN, toOpp) > 0) {
              outN = scale(outN, -1);
            }
          }
          const sBaseCm = getSide(e1, e2);
          const s1Cm = getSide(missing, e1);
          const s2Cm = getSide(missing, e2);
          let pMissing: Vec2;
          if (
            sBaseCm &&
            s1Cm &&
            s2Cm &&
            sBaseCm + s1Cm > s2Cm &&
            sBaseCm + s2Cm > s1Cm &&
            s1Cm + s2Cm > sBaseCm
          ) {
            const ratio = actualBase / sBaseCm;
            const aLen = s1Cm * ratio;
            const bLen = s2Cm * ratio;
            const xOff = (actualBase * actualBase + aLen * aLen - bLen * bLen) / (2 * actualBase);
            const h = Math.sqrt(Math.max(0.05, aLen * aLen - xOff * xOff));
            pMissing = add(add(pE1, scale(uBase, xOff)), scale(outN, h));
          } else {
            const shift = isObtuse ? 0.35 : isAcute ? -0.3 : -0.4;
            const heightFactor = isObtuse ? 0.44 : 0.72;
            pMissing = add(
              add(midE, scale(uBase, actualBase * shift * 0.25)),
              scale(outN, actualBase * heightFactor)
            );
          }
          setDependentPoint(missing, pMissing, idx, false);
        } else if (
          baseLen &&
          sideA &&
          sideB &&
          baseLen + sideA > sideB &&
          baseLen + sideB > sideA &&
          sideA + sideB > baseLen
        ) {
          const p1 = ensureFreePoint(v1, { x: -baseLen / 2, y: -1.4 }, idx);
          const p2 = ensureFreePoint(v2, { x: p1.x + baseLen, y: p1.y }, idx);
          const actualBase = Math.max(0.5, dist(p1, p2));
          const ratio = actualBase / baseLen;
          const aLen = sideA * ratio;
          const bLen = sideB * ratio;
          const cosVal = Math.max(
            -0.98,
            Math.min(0.98, (actualBase * actualBase + aLen * aLen - bLen * bLen) / (2 * actualBase * aLen))
          );
          const angle = Math.acos(cosVal);
          const baseDir = normalize(sub(p2, p1));
          const p0 = add(p1, scale(rotate(baseDir, angle), aLen));
          setDependentPoint(v0, p0, idx, false);
        } else {
          const order = p.sideOrder as { shorter: [string, string]; longer: [string, string] } | undefined;
          const isPair = (pair: [string, string], a: string, b: string) =>
            (pair[0] === a && pair[1] === b) || (pair[0] === b && pair[1] === a);
          const wantRightShorter = Boolean(order && isPair(order.shorter, v0, v2) && isPair(order.longer, v0, v1));
          const defaultX0 = isObtuse
            ? wantRightShorter
              ? 0.45
              : -0.45
            : wantRightShorter
            ? isAcute
              ? 0.8
              : 1.1
            : isAcute
            ? -0.6
            : -1.1;
          const defaultY0 = isObtuse ? 0.85 : isAcute ? 2.8 : 2.6;
          if (isObtuse && p.obtuseAt === v1) {
            ensureFreePoint(v0, { x: -2.9, y: 2.3 }, idx);
            ensureFreePoint(v1, { x: -1.6, y: -1.5 }, idx);
            ensureFreePoint(v2, { x: 3.0, y: -1.5 }, idx);
          } else if (isObtuse && p.obtuseAt === v2) {
            ensureFreePoint(v0, { x: 2.9, y: 2.3 }, idx);
            ensureFreePoint(v1, { x: -3.0, y: -1.5 }, idx);
            ensureFreePoint(v2, { x: 1.6, y: -1.5 }, idx);
          } else {
            ensureFreePoint(v0, { x: defaultX0, y: defaultY0 }, idx);
            ensureFreePoint(v1, { x: isObtuse ? -3.4 : -3.2, y: -1.6 }, idx);
            ensureFreePoint(v2, { x: isObtuse ? 3.4 : 3.1, y: -1.6 }, idx);
          }
        }

        if (!hasSegment(v0, v1)) addSeg(v0, v1, idx, { colorHint: 'base', lengthLabel: sideA ? `${sideA} cm` : undefined });
        if (!hasSegment(v1, v2)) addSeg(v1, v2, idx, { colorHint: 'base', lengthLabel: baseLen ? `${baseLen} cm` : undefined });
        if (!hasSegment(v2, v0)) addSeg(v2, v0, idx, { colorHint: 'base', lengthLabel: sideB ? `${sideB} cm` : undefined });
        break;
      }

      case 'RIGHT_TRIANGLE': {
        const verts = (p.vertices as string[]) || ['A', 'B', 'C'];
        const rightAt = (p.rightAt as string) || verts[0];
        const others = verts.filter((v) => v !== rightAt);
        const leg1 = others[0] || 'B';
        const leg2 = others[1] || 'C';
        const sideLengths: Record<string, number> = p.sideLengths || {};
        const getSide = (a: string, b: string): number | undefined =>
          sideLengths[`${a}${b}`] ?? sideLengths[`${b}${a}`];
        const l1Cm = getSide(rightAt, leg1);
        const l2Cm = getSide(rightAt, leg2);
        const hypCm = getSide(leg1, leg2);

        if (p.triangleInequalityError) {
          const edges = [
            { a: leg1, b: leg2, len: hypCm ?? 6 },
            { a: rightAt, b: leg1, len: l1Cm ?? 2 },
            { a: rightAt, b: leg2, len: l2Cm ?? 2 },
          ].sort((x, y) => y.len - x.len);
          const longest = edges[0];
          const r1Seg = edges[1];
          const r2Seg = edges[2];
          const maxL = Math.max(0.6, longest.len);
          const leftPt = longest.a;
          const rightPt = longest.b;
          const rLeft = r1Seg.a === leftPt || r1Seg.b === leftPt ? r1Seg.len : r2Seg.len;
          const rRight = r1Seg.a === leftPt || r1Seg.b === leftPt ? r2Seg.len : r1Seg.len;
          const pL = ensureFreePoint(leftPt, { x: -maxL / 2, y: -1.2 }, idx);
          const pR = ensureFreePoint(rightPt, { x: pL.x + maxL, y: pL.y }, idx);
          const actualL = Math.max(0.6, dist(pL, pR));
          const ratio = actualL / maxL;
          addSeg(leftPt, rightPt, idx, { colorHint: 'base', lengthLabel: `${longest.len} cm` });
          circles.push(
            {
              id: `cir-${idx}-ineq-L`,
              center: leftPt,
              radius: Math.max(0.25, rLeft * ratio),
              radiusLabel: `${rLeft} cm`,
              stepIndex: idx,
            },
            {
              id: `cir-${idx}-ineq-R`,
              center: rightPt,
              radius: Math.max(0.25, rRight * ratio),
              radiusLabel: `${rRight} cm`,
              stepIndex: idx,
            }
          );
          break;
        }

        const order = p.sideOrder as { shorter: [string, string]; longer: [string, string] } | undefined;
        const isPair = (pair: [string, string], a: string, b: string) =>
          (pair[0] === a && pair[1] === b) || (pair[0] === b && pair[1] === a);
        const wantLeg2Shorter = Boolean(order && isPair(order.shorter, rightAt, leg2) && isPair(order.longer, rightAt, leg1));
        const angleAtLeg1 = p.angles?.[leg1];
        const angleAtLeg2 = p.angles?.[leg2];
        const sameSide = Boolean(p.sameSide);
        const findOppositeVertex = (e1: string, e2: string) =>
          (p.oppositeOf as string | undefined) ||
          Object.keys(points).find(
            (k) => !k.startsWith('_') && k !== e1 && k !== e2 && hasSegment(e1, k) && hasSegment(e2, k)
          );

        if (!points[rightAt] && points[leg1] && points[leg2]) {
          // Second right triangle sharing hypotenuse leg1-leg2 (e.g. △ABC vuông tại B and △ADC vuông tại D)
          const p1 = points[leg1].pos;
          const p2 = points[leg2].pos;
          const M = midpoint(p1, p2);
          const hypLen = Math.max(0.6, dist(p1, p2));
          const R = hypLen / 2;
          const u = normalize(sub(p2, p1));
          let outN = perp(u);
          const oppName = findOppositeVertex(leg1, leg2);
          if (oppName && points[oppName]) {
            const toOpp = sub(points[oppName].pos, M);
            if (sameSide ? dot(outN, toOpp) < 0 : dot(outN, toOpp) > 0) {
              outN = scale(outN, -1);
            }
          }
          let alpha = degToRad(36);
          if (p.isosceles) {
            alpha = Math.PI / 4;
          } else if (l1Cm && hypCm && hypCm > l1Cm) {
            alpha = Math.acos(Math.min(0.95, Math.max(0.15, l1Cm / hypCm)));
          } else if (l2Cm && hypCm && hypCm > l2Cm) {
            alpha = Math.asin(Math.min(0.95, Math.max(0.15, l2Cm / hypCm)));
          } else if (l1Cm && l2Cm && l1Cm > 0) {
            alpha = Math.atan2(l2Cm, l1Cm);
          } else if (typeof angleAtLeg1 === 'number' && angleAtLeg1 > 10 && angleAtLeg1 < 80) {
            alpha = degToRad(angleAtLeg1);
          } else if (typeof angleAtLeg2 === 'number' && angleAtLeg2 > 10 && angleAtLeg2 < 80) {
            alpha = degToRad(90 - angleAtLeg2);
          }
          const pRight = add(M, add(scale(u, -R * Math.cos(2 * alpha)), scale(outN, R * Math.sin(2 * alpha))));
          setDependentPoint(rightAt, pRight, idx, false);
        } else if (points[rightAt] && points[leg2] && !points[leg1]) {
          // Sharing rightAt and leg2
          const pRight = points[rightAt].pos;
          const pLeg2 = points[leg2].pos;
          const dir2 = normalize(sub(pLeg2, pRight));
          let perpDir = perp(dir2);
          const oppName = findOppositeVertex(rightAt, leg2);
          if (oppName && points[oppName]) {
            const toOpp = sub(points[oppName].pos, midpoint(pRight, pLeg2));
            if (sameSide ? dot(perpDir, toOpp) < 0 : dot(perpDir, toOpp) > 0) {
              perpDir = scale(perpDir, -1);
            }
          }
          const leg2Len = Math.max(0.8, dist(pRight, pLeg2));
          let defaultLeg1Len = p.isosceles ? leg2Len : wantLeg2Shorter ? leg2Len * 1.45 : leg2Len * 0.72;
          if (l1Cm && l2Cm && l2Cm > 0) {
            defaultLeg1Len = leg2Len * (l1Cm / l2Cm);
          } else if (l2Cm && hypCm && hypCm > l2Cm) {
            defaultLeg1Len = leg2Len * (Math.sqrt(hypCm * hypCm - l2Cm * l2Cm) / l2Cm);
          }
          const pLeg1 = add(pRight, scale(perpDir, defaultLeg1Len));
          setDependentPoint(leg1, pLeg1, idx, false);
        } else if (points[rightAt] && points[leg1] && !points[leg2]) {
          // Sharing rightAt and leg1
          const pRight = points[rightAt].pos;
          const pLeg1 = points[leg1].pos;
          const dir1 = normalize(sub(pLeg1, pRight));
          let perpDir = { x: dir1.y, y: -dir1.x };
          const oppName = findOppositeVertex(rightAt, leg1);
          if (oppName && points[oppName]) {
            const toOpp = sub(points[oppName].pos, midpoint(pRight, pLeg1));
            if (sameSide ? dot(perpDir, toOpp) < 0 : dot(perpDir, toOpp) > 0) {
              perpDir = scale(perpDir, -1);
            }
          }
          const leg1Len = Math.max(0.8, dist(pRight, pLeg1));
          let defaultLeg2Len = p.isosceles ? leg1Len : wantLeg2Shorter ? leg1Len * 0.68 : leg1Len * 1.45;
          if (l1Cm && l2Cm && l1Cm > 0) {
            defaultLeg2Len = leg1Len * (l2Cm / l1Cm);
          } else if (l1Cm && hypCm && hypCm > l1Cm) {
            defaultLeg2Len = leg1Len * (Math.sqrt(hypCm * hypCm - l1Cm * l1Cm) / l1Cm);
          }
          const pLeg2 = add(pRight, scale(perpDir, defaultLeg2Len));
          setDependentPoint(leg2, pLeg2, idx, false);
        } else {
          const pRight = ensureFreePoint(rightAt, { x: -2.6, y: -1.5 }, idx);
          const pLeg1 = ensureFreePoint(leg1, { x: -2.6, y: l1Cm ? -1.5 + Math.max(1.8, Math.min(4.8, l1Cm)) : 2.4 }, idx);

          const dir1 = normalize(sub(pLeg1, pRight));
          // Rotate clockwise 90 deg so leg2 extends to the right
          const perpDir = { x: dir1.y, y: -dir1.x };
          const leg1Len = Math.max(0.8, dist(pRight, pLeg1));
          let defaultLeg2Len = p.isosceles ? leg1Len : wantLeg2Shorter ? leg1Len * 0.68 : leg1Len * 1.45;
          if (l1Cm && l2Cm && l1Cm > 0) {
            defaultLeg2Len = leg1Len * (l2Cm / l1Cm);
          } else if (l1Cm && hypCm && hypCm > l1Cm) {
            const derivedL2 = Math.sqrt(hypCm * hypCm - l1Cm * l1Cm);
            defaultLeg2Len = leg1Len * (derivedL2 / l1Cm);
          } else if (l2Cm && hypCm && hypCm > l2Cm) {
            const derivedL1 = Math.sqrt(hypCm * hypCm - l2Cm * l2Cm);
            defaultLeg2Len = leg1Len * (l2Cm / derivedL1);
          } else if (typeof angleAtLeg1 === 'number' && angleAtLeg1 > 10 && angleAtLeg1 < 80) {
            defaultLeg2Len = leg1Len * Math.tan(degToRad(angleAtLeg1));
          } else if (typeof angleAtLeg2 === 'number' && angleAtLeg2 > 10 && angleAtLeg2 < 80) {
            defaultLeg2Len = leg1Len / Math.tan(degToRad(angleAtLeg2));
          }

          let pLeg2: Vec2;
          if (freePointOverrides[leg2]) {
            // Project user drag onto the perpendicular ray so right angle at rightAt stays exact!
            const projLen = dot(sub(freePointOverrides[leg2], pRight), perpDir);
            const safeLen = Math.abs(projLen) < 0.7 ? (projLen >= 0 ? 0.7 : -0.7) : projLen;
            pLeg2 = add(pRight, scale(perpDir, safeLen));
          } else {
            pLeg2 = add(pRight, scale(perpDir, defaultLeg2Len));
          }

          setDependentPoint(leg2, pLeg2, idx, true, {
            type: 'perp_from',
            origin: rightAt,
            ref: leg1,
          });
        }

        if (!hasSegment(rightAt, leg1)) addSeg(rightAt, leg1, idx, { colorHint: 'base', lengthLabel: l1Cm ? `${l1Cm} cm` : undefined });
        if (!hasSegment(rightAt, leg2)) addSeg(rightAt, leg2, idx, { colorHint: 'base', lengthLabel: l2Cm ? `${l2Cm} cm` : undefined });
        if (!hasSegment(leg1, leg2)) addSeg(leg1, leg2, idx, { colorHint: 'base', lengthLabel: hypCm ? `${hypCm} cm` : undefined });

        rightAngles.push({
          id: `ra-${idx}-${rightAt}`,
          vertex: rightAt,
          p1: leg1,
          p2: leg2,
          stepIndex: idx,
        });

        if (p.isosceles) {
          eqSegGroup = (eqSegGroup % 3) + 1;
          equalSegments.push(
            { id: `eqs-${idx}-1`, p1: rightAt, p2: leg1, group: eqSegGroup, stepIndex: idx },
            { id: `eqs-${idx}-2`, p1: rightAt, p2: leg2, group: eqSegGroup, stepIndex: idx }
          );
        }

        if (typeof angleAtLeg1 === 'number') {
          eqAngGroup = (eqAngGroup % 2) + 1;
          equalAngles.push({
            id: `ang-${idx}-${leg1}`,
            vertex: leg1,
            p1: rightAt,
            p2: leg2,
            group: eqAngGroup,
            label: `${angleAtLeg1}°`,
            stepIndex: idx,
          });
        }
        if (typeof angleAtLeg2 === 'number') {
          eqAngGroup = (eqAngGroup % 2) + 1;
          equalAngles.push({
            id: `ang-${idx}-${leg2}`,
            vertex: leg2,
            p1: rightAt,
            p2: leg1,
            group: eqAngGroup,
            label: `${angleAtLeg2}°`,
            stepIndex: idx,
          });
        }
        break;
      }

      case 'ISOSCELES_TRIANGLE': {
        const verts = (p.vertices as string[]) || ['A', 'B', 'C'];
        const apex = (p.apex as string) || verts[0];
        const others = verts.filter((v) => v !== apex);
        const b1 = others[0] || 'B';
        const b2 = others[1] || 'C';
        const apexDeg = p.angles?.[apex];
        const baseDeg = p.angles?.[b1] ?? p.angles?.[b2];
        const sameSide = Boolean(p.sameSide);
        const findOpp = (e1: string, e2: string) =>
          (p.oppositeOf as string | undefined) ||
          Object.keys(points).find(
            (k) => !k.startsWith('_') && k !== e1 && k !== e2 && hasSegment(e1, k) && hasSegment(e2, k)
          );

        if (p.triangleInequalityError) {
          const sideLengths: Record<string, number> = p.sideLengths || {};
          const getSide = (a: string, b: string): number | undefined =>
            sideLengths[`${a}${b}`] ?? sideLengths[`${b}${a}`];
          const edges = [
            { a: b1, b: b2, len: getSide(b1, b2) ?? 6 },
            { a: apex, b: b1, len: getSide(apex, b1) ?? 2 },
            { a: apex, b: b2, len: getSide(apex, b2) ?? 2 },
          ].sort((x, y) => y.len - x.len);
          const longest = edges[0];
          const r1Seg = edges[1];
          const r2Seg = edges[2];
          const maxL = Math.max(0.6, longest.len);
          const leftPt = longest.a;
          const rightPt = longest.b;
          const rLeft = r1Seg.a === leftPt || r1Seg.b === leftPt ? r1Seg.len : r2Seg.len;
          const rRight = r1Seg.a === leftPt || r1Seg.b === leftPt ? r2Seg.len : r1Seg.len;
          const pL = ensureFreePoint(leftPt, { x: -maxL / 2, y: -1.2 }, idx);
          const pR = ensureFreePoint(rightPt, { x: pL.x + maxL, y: pL.y }, idx);
          const ratio = Math.max(0.6, dist(pL, pR)) / maxL;
          addSeg(leftPt, rightPt, idx, { colorHint: 'base', lengthLabel: `${longest.len} cm` });
          circles.push(
            { id: `cir-${idx}-ineq-L`, center: leftPt, radius: Math.max(0.25, rLeft * ratio), radiusLabel: `${rLeft} cm`, stepIndex: idx },
            { id: `cir-${idx}-ineq-R`, center: rightPt, radius: Math.max(0.25, rRight * ratio), radiusLabel: `${rRight} cm`, stepIndex: idx }
          );
          break;
        }

        if (points[apex] && (points[b1] || points[b2]) && !(points[b1] && points[b2])) {
          // Shared apex and one leg (e.g. sharing leg AB)
          const knownLeg = points[b1] ? b1 : b2;
          const missingLeg = points[b1] ? b2 : b1;
          const pApex = points[apex].pos;
          const pLeg = points[knownLeg].pos;
          const legVec = sub(pLeg, pApex);
          let outN = perp(normalize(legVec));
          const oppName = findOpp(apex, knownLeg);
          if (oppName && points[oppName]) {
            const toOpp = sub(points[oppName].pos, midpoint(pApex, pLeg));
            if (sameSide ? dot(outN, toOpp) < 0 : dot(outN, toOpp) > 0) {
              outN = scale(outN, -1);
            }
          }
          const rotSign = dot(rotate(legVec, Math.PI / 4), outN) >= 0 ? 1 : -1;
          const theta =
            typeof apexDeg === 'number' && apexDeg > 15 && apexDeg < 165
              ? degToRad(apexDeg)
              : typeof baseDeg === 'number' && baseDeg > 10 && baseDeg < 85
              ? degToRad(180 - 2 * baseDeg)
              : degToRad(48);
          setDependentPoint(missingLeg, add(pApex, rotate(legVec, rotSign * theta)), idx, false);
        } else if (!points[apex] && points[b1] && points[b2]) {
          // Shared base b1-b2
          const pB1 = points[b1].pos;
          const pB2 = points[b2].pos;
          const mid = midpoint(pB1, pB2);
          const baseDir = normalize(sub(pB2, pB1));
          let upDir = perp(baseDir);
          const oppName = findOpp(b1, b2);
          if (oppName && points[oppName]) {
            const toOpp = sub(points[oppName].pos, mid);
            if (sameSide ? dot(upDir, toOpp) < 0 : dot(upDir, toOpp) > 0) {
              upDir = scale(upDir, -1);
            }
          }
          const baseLen = Math.max(0.6, dist(pB1, pB2));
          let apexHeight = Math.max(1.8, baseLen * 0.85);
          if (typeof apexDeg === 'number' && apexDeg > 15 && apexDeg < 165) {
            apexHeight = (baseLen / 2) / Math.tan(degToRad(apexDeg / 2));
          } else if (typeof baseDeg === 'number' && baseDeg > 10 && baseDeg < 85) {
            apexHeight = (baseLen / 2) * Math.tan(degToRad(baseDeg));
          }
          setDependentPoint(apex, add(mid, scale(upDir, apexHeight)), idx, false);
        } else {
          const pB1 = ensureFreePoint(b1, { x: -2.8, y: -1.7 }, idx);
          const pB2 = ensureFreePoint(b2, { x: 2.8, y: -1.7 }, idx);

          const mid = midpoint(pB1, pB2);
          const baseDir = normalize(sub(pB2, pB1));
          const upDir = perp(baseDir); // points +y when b1 is left of b2

          const baseLen = dist(pB1, pB2);
          let apexHeight = Math.max(2.5, baseLen * 0.85);
          if (typeof apexDeg === 'number' && apexDeg > 15 && apexDeg < 165) {
            apexHeight = (baseLen / 2) / Math.tan(degToRad(apexDeg / 2));
          } else if (typeof baseDeg === 'number' && baseDeg > 10 && baseDeg < 85) {
            apexHeight = (baseLen / 2) * Math.tan(degToRad(baseDeg));
          }
          if (freePointOverrides[apex]) {
            const h = dot(sub(freePointOverrides[apex], mid), upDir);
            apexHeight = Math.abs(h) < 0.7 ? (h >= 0 ? 0.7 : -0.7) : h;
          }
          const pApex = add(mid, scale(upDir, apexHeight));
          setDependentPoint(apex, pApex, idx, true, {
            type: 'isosceles_apex',
            base1: b1,
            base2: b2,
          });
        }

        if (!hasSegment(apex, b1)) addSeg(apex, b1, idx, { colorHint: 'base' });
        if (!hasSegment(apex, b2)) addSeg(apex, b2, idx, { colorHint: 'base' });
        if (!hasSegment(b1, b2)) addSeg(b1, b2, idx, { colorHint: 'base' });

        eqSegGroup = (eqSegGroup % 3) + 1;
        equalSegments.push(
          { id: `eqs-${idx}-iso1`, p1: apex, p2: b1, group: eqSegGroup, stepIndex: idx },
          { id: `eqs-${idx}-iso2`, p1: apex, p2: b2, group: eqSegGroup, stepIndex: idx }
        );
        if (typeof apexDeg === 'number') {
          eqAngGroup = (eqAngGroup % 3) + 1;
          equalAngles.push({
            id: `ang-${idx}-iso-apex`,
            vertex: apex,
            p1: b1,
            p2: b2,
            group: eqAngGroup,
            label: `${apexDeg}°`,
            stepIndex: idx,
          });
        }
        if (typeof p.angles?.[b1] === 'number') {
          eqAngGroup = (eqAngGroup % 3) + 1;
          equalAngles.push({
            id: `ang-${idx}-iso-b1`,
            vertex: b1,
            p1: apex,
            p2: b2,
            group: eqAngGroup,
            label: `${p.angles[b1]}°`,
            stepIndex: idx,
          });
        }
        if (typeof p.angles?.[b2] === 'number') {
          eqAngGroup = (eqAngGroup % 3) + 1;
          equalAngles.push({
            id: `ang-${idx}-iso-b2`,
            vertex: b2,
            p1: apex,
            p2: b1,
            group: eqAngGroup,
            label: `${p.angles[b2]}°`,
            stepIndex: idx,
          });
        }
        break;
      }

      case 'EQUILATERAL_TRIANGLE': {
        const [v0, v1, v2] = (p.vertices as string[]) || ['A', 'B', 'C'];
        const verts = [v0, v1, v2];
        const existing = verts.filter((v) => Boolean(points[v]));
        const missing = verts.find((v) => !points[v]);

        if (existing.length === 2 && missing) {
          const [e1, e2] = existing;
          const pE1 = points[e1].pos;
          const pE2 = points[e2].pos;
          const midE = midpoint(pE1, pE2);
          let outN = perp(normalize(sub(pE2, pE1)));
          const oppName =
            (p.oppositeOf as string | undefined) ||
            Object.keys(points).find(
              (k) => !k.startsWith('_') && k !== e1 && k !== e2 && hasSegment(e1, k) && hasSegment(e2, k)
            );
          if (oppName && points[oppName]) {
            const toOpp = sub(points[oppName].pos, midE);
            if (p.sameSide ? dot(outN, toOpp) < 0 : dot(outN, toOpp) > 0) {
              outN = scale(outN, -1);
            }
          }
          const sideLen = Math.max(0.6, dist(pE1, pE2));
          setDependentPoint(missing, add(midE, scale(outN, (sideLen * Math.sqrt(3)) / 2)), idx, false);
        } else {
          const p1 = ensureFreePoint(v1, { x: -2.6, y: -1.5 }, idx);
          const p2 = ensureFreePoint(v2, { x: 2.6, y: -1.5 }, idx);
          const vec = sub(p2, p1);
          const p0 = add(p1, rotate(vec, Math.PI / 3));
          setDependentPoint(v0, p0, idx, false);
        }

        if (!hasSegment(v0, v1)) addSeg(v0, v1, idx, { colorHint: 'base' });
        if (!hasSegment(v1, v2)) addSeg(v1, v2, idx, { colorHint: 'base' });
        if (!hasSegment(v2, v0)) addSeg(v2, v0, idx, { colorHint: 'base' });

        eqSegGroup = (eqSegGroup % 3) + 1;
        equalSegments.push(
          { id: `eqs-${idx}-eq1`, p1: v0, p2: v1, group: eqSegGroup, stepIndex: idx },
          { id: `eqs-${idx}-eq2`, p1: v1, p2: v2, group: eqSegGroup, stepIndex: idx },
          { id: `eqs-${idx}-eq3`, p1: v2, p2: v0, group: eqSegGroup, stepIndex: idx }
        );
        break;
      }

      case 'ANGLE_TRIANGLE': {
        const [v0, v1, v2] = (p.vertices as string[]) || ['A', 'B', 'C'];
        const angles: Record<string, number> = p.angles || {};
        const a0 = typeof angles[v0] === 'number' && angles[v0] > 5 && angles[v0] < 170 ? angles[v0] : undefined;
        const a1 = typeof angles[v1] === 'number' && angles[v1] > 5 && angles[v1] < 170 ? angles[v1] : undefined;
        const a2 = typeof angles[v2] === 'number' && angles[v2] > 5 && angles[v2] < 170 ? angles[v2] : undefined;

        const verts = [v0, v1, v2];
        const existing = verts.filter((v) => Boolean(points[v]));
        const missing = verts.find((v) => !points[v]);

        if (existing.length === 2 && missing) {
          const [e1, e2] = existing;
          const pE1 = points[e1].pos;
          const pE2 = points[e2].pos;
          const midE = midpoint(pE1, pE2);
          const uBase = normalize(sub(pE2, pE1));
          let outN = perp(uBase);
          const oppName =
            (p.oppositeOf as string | undefined) ||
            Object.keys(points).find(
              (k) => !k.startsWith('_') && k !== e1 && k !== e2 && hasSegment(e1, k) && hasSegment(e2, k)
            );
          if (oppName && points[oppName]) {
            const toOpp = sub(points[oppName].pos, midE);
            if (p.sameSide ? dot(outN, toOpp) < 0 : dot(outN, toOpp) > 0) {
              outN = scale(outN, -1);
            }
          }
          const getAng = (v: string) =>
            typeof angles[v] === 'number' && angles[v] > 5 && angles[v] < 170 ? angles[v] : undefined;
          const ae1 = getAng(e1);
          const ae2 = getAng(e2);
          const am = getAng(missing);
          let deg1 = 55;
          let deg2 = 45;
          if (ae1 !== undefined && ae2 !== undefined && ae1 + ae2 < 175) {
            deg1 = ae1;
            deg2 = ae2;
          } else if (am !== undefined && ae1 !== undefined && am + ae1 < 175) {
            deg1 = ae1;
            deg2 = 180 - am - ae1;
          } else if (am !== undefined && ae2 !== undefined && am + ae2 < 175) {
            deg2 = ae2;
            deg1 = 180 - am - ae2;
          } else if (am !== undefined) {
            const rem = 180 - am;
            deg1 = rem * 0.56;
            deg2 = rem - deg1;
          } else if (ae1 !== undefined) {
            deg1 = ae1;
            deg2 = Math.min(48, Math.max(15, (180 - ae1) * 0.42));
          } else if (ae2 !== undefined) {
            deg2 = ae2;
            deg1 = Math.min(54, Math.max(15, (180 - ae2) * 0.45));
          }
          const sideSign = cross(uBase, outN) >= 0 ? 1 : -1;
          const ray1Dir = rotate(uBase, sideSign * degToRad(deg1));
          const ray2Dir = rotate(scale(uBase, -1), -sideSign * degToRad(deg2));
          const hit =
            lineIntersection(pE1, add(pE1, ray1Dir), pE2, add(pE2, ray2Dir)) ||
            add(midE, scale(outN, dist(pE1, pE2) * 0.72));
          setDependentPoint(missing, hit, idx, false);
        } else {
          const p1 = ensureFreePoint(v1, { x: -3.0, y: -1.5 }, idx);
          const p2 = ensureFreePoint(v2, { x: 3.0, y: -1.5 }, idx);

          let deg1 = 55;
          let deg2 = 45;
          if (a1 !== undefined && a2 !== undefined && a1 + a2 < 175) {
            deg1 = a1;
            deg2 = a2;
          } else if (a0 !== undefined && a1 !== undefined && a0 + a1 < 175) {
            deg1 = a1;
            deg2 = 180 - a0 - a1;
          } else if (a0 !== undefined && a2 !== undefined && a0 + a2 < 175) {
            deg2 = a2;
            deg1 = 180 - a0 - a2;
          } else if (a0 !== undefined) {
            // Exact ∠v0 = a0 with asymmetric scalene base angles so the triangle is general (not accidentally isosceles)
            const rem = 180 - a0;
            deg1 = rem * 0.56;
            deg2 = rem - deg1;
          } else if (a1 !== undefined) {
            deg1 = a1;
            deg2 = Math.min(48, Math.max(15, (180 - a1) * 0.42));
          } else if (a2 !== undefined) {
            deg2 = a2;
            deg1 = Math.min(54, Math.max(15, (180 - a2) * 0.45));
          }

          const baseDir = normalize(sub(p2, p1));
          const ray1Dir = rotate(baseDir, degToRad(deg1));
          const ray2Dir = rotate(scale(baseDir, -1), -degToRad(deg2));
          const apexPos = lineIntersection(p1, add(p1, ray1Dir), p2, add(p2, ray2Dir)) || { x: 0, y: 2.5 };

          setDependentPoint(v0, apexPos, idx, false);
        }

        if (!hasSegment(v0, v1)) addSeg(v0, v1, idx, { colorHint: 'base' });
        if (!hasSegment(v1, v2)) addSeg(v1, v2, idx, { colorHint: 'base' });
        if (!hasSegment(v2, v0)) addSeg(v2, v0, idx, { colorHint: 'base' });

        if (a1 !== undefined) {
          eqAngGroup = (eqAngGroup % 3) + 1;
          equalAngles.push({
            id: `ang-${idx}-${v1}`,
            vertex: v1,
            p1: v0,
            p2: v2,
            group: eqAngGroup,
            label: `${a1}°`,
            stepIndex: idx,
          });
        }
        if (a2 !== undefined) {
          eqAngGroup = (eqAngGroup % 3) + 1;
          equalAngles.push({
            id: `ang-${idx}-${v2}`,
            vertex: v2,
            p1: v0,
            p2: v1,
            group: eqAngGroup,
            label: `${a2}°`,
            stepIndex: idx,
          });
        }
        if (a0 !== undefined) {
          eqAngGroup = (eqAngGroup % 3) + 1;
          equalAngles.push({
            id: `ang-${idx}-${v0}`,
            vertex: v0,
            p1: v1,
            p2: v2,
            group: eqAngGroup,
            label: `${a0}°`,
            stepIndex: idx,
          });
        }
        break;
      }

      case 'SEGMENT': {
        const from = (p.from as string) || 'A';
        const to = (p.to as string) || 'B';
        const lenCm = Number(p.lengthCm) || 5;
        const pFrom = ensureFreePoint(from, { x: -lenCm / 2, y: 0 }, idx);
        const pTo = ensureFreePoint(to, { x: pFrom.x + lenCm, y: pFrom.y }, idx);
        if (!points[to]) setDependentPoint(to, pTo, idx, true);
        addSeg(from, to, idx, {
          colorHint: 'base',
          lengthLabel: p.lengthCm ? `${p.lengthCm} cm` : undefined,
        });
        break;
      }

      case 'ANGLE_DEF': {
        const ray1 = (p.ray1 as string) || 'x';
        const vertex = (p.vertex as string) || 'O';
        const ray2 = (p.ray2 as string) || 'y';
        const degrees = Number(p.degrees) || 60;
        const exactLabel = p.exactLabel !== false;
        const kind = (p.kind as string | undefined)?.toLowerCase();
        const isRight = Boolean(p.isRight) || kind === 'vuông' || (exactLabel && degrees === 90);
        const isStraight = kind === 'bẹt' || degrees === 180;

        const pO = ensureFreePoint(vertex, { x: -2.2, y: -1.4 }, idx);
        const pX = ensureFreePoint(ray1, { x: pO.x + 5.0, y: pO.y }, idx);
        const dir1 = normalize(sub(pX, pO));
        const dir2 = rotate(dir1, degToRad(degrees));
        const defaultPY = add(pO, scale(dir2, 5.0));

        if (!exactLabel && !isRight && !isStraight) {
          // Free angle without specific degree: let student drag ray2 to resize angle dynamically
          ensureFreePoint(ray2, defaultPY, idx);
        } else {
          setDependentPoint(ray2, defaultPY, idx, false);
        }

        addSeg(vertex, ray1, idx, { isRay: true, colorHint: 'base' });
        addSeg(vertex, ray2, idx, { isRay: true, colorHint: 'base' });

        if (isRight) {
          rightAngles.push({
            id: `ra-${idx}-${vertex}`,
            vertex,
            p1: ray1,
            p2: ray2,
            stepIndex: idx,
          });
        } else if (exactLabel) {
          eqAngGroup = (eqAngGroup % 3) + 1;
          equalAngles.push({
            id: `ang-${idx}-${vertex}`,
            vertex,
            p1: ray1,
            p2: ray2,
            group: eqAngGroup,
            label: `${degrees}°`,
            stepIndex: idx,
          });
        }
        break;
      }

      case 'ADJACENT_SUPPLEMENTARY_ANGLES': {
        const ray1 = (p.ray1 as string) || 'x';
        const vertex = (p.vertex as string) || 'O';
        const sharedRay = (p.sharedRay as string) || 'y';
        const ray2 = (p.ray2 as string) || 'z';
        const deg1 = Math.max(10, Math.min(170, Number(p.deg1) || 120));
        const deg2 = 180 - deg1;
        const exactLabel = Boolean(p.exactLabel);
        const explicitRay = (p.explicitRay as 'first' | 'second' | undefined) || 'first';

        const pO = ensureFreePoint(vertex, { x: 0, y: -1.4 }, idx);
        const pRay1 = ensureFreePoint(ray1, { x: pO.x - 4.4, y: pO.y }, idx);
        const dir1 = normalize(sub(pRay1, pO));
        const dir2 = scale(dir1, -1);
        const pRay2 = add(pO, scale(dir2, 4.4));

        // Put sharedRay in the upper half-plane (+y) relative to line ray1-O-ray2
        const rotSign = dir1.x <= 0 ? -1 : 1;
        const sharedDir = rotate(dir1, rotSign * degToRad(deg1));
        const pShared = add(pO, scale(sharedDir, 4.4));

        setDependentPoint(ray2, pRay2, idx, false);
        setDependentPoint(sharedRay, pShared, idx, false);

        addSeg(vertex, ray1, idx, { isRay: true, colorHint: 'base' });
        addSeg(vertex, ray2, idx, { isRay: true, colorHint: 'base' });
        addSeg(vertex, sharedRay, idx, { isRay: true, colorHint: 'base' });

        if (Math.abs(deg1 - 90) < 1e-3 && exactLabel) {
          rightAngles.push({
            id: `ra-${idx}-${vertex}-${sharedRay}`,
            vertex,
            p1: ray1,
            p2: sharedRay,
            stepIndex: idx,
          });
        } else if (exactLabel) {
          eqAngGroup = (eqAngGroup % 3) + 1;
          if (explicitRay === 'second') {
            equalAngles.push({
              id: `ang-${idx}-${vertex}-2`,
              vertex,
              p1: sharedRay,
              p2: ray2,
              group: eqAngGroup,
              label: `${deg2}°`,
              stepIndex: idx,
            });
          } else {
            equalAngles.push({
              id: `ang-${idx}-${vertex}-1`,
              vertex,
              p1: ray1,
              p2: sharedRay,
              group: eqAngGroup,
              label: `${deg1}°`,
              stepIndex: idx,
            });
          }
        }
        break;
      }

      case 'RAY_ANGLE': {
        const vertex = (p.vertex as string) || 'O';
        const refRay = (p.refRay as string) || 'x';
        const newRay = (p.newRay as string) || 'z';
        const betweenRay = p.betweenRay as string | undefined;
        const sameSideAs = p.sameSideAs as string | undefined;
        const oppositeSideAs = p.oppositeSideAs as string | undefined;
        const isOpposite = Boolean(p.isOpposite) || Number(p.degrees) === 180;
        const degrees = isOpposite ? 180 : Math.max(5, Math.min(179, Number(p.degrees) || 45));
        const exactLabel = p.exactLabel !== false;
        const isRight = Boolean(p.isRight) || (!isOpposite && exactLabel && Math.abs(degrees - 90) < 1e-3);

        const pO = getPt(vertex, { x: -2.2, y: -1.4 }, idx);
        const pRef = getPt(refRay, add(pO, { x: 5.0, y: 0 }), idx);
        if (!hasSegment(vertex, refRay) && !segments.some((s) => s.isRay && s.from === vertex && s.to === refRay)) {
          addSeg(vertex, refRay, idx, { isRay: true, colorHint: 'base' });
        }

        const refDir = normalize(sub(pRef, pO));
        let sign = 1;
        const sideRefName = betweenRay || sameSideAs;
        if (sideRefName && points[sideRefName]) {
          const sideDir = normalize(sub(points[sideRefName].pos, pO));
          sign = cross(refDir, sideDir) >= 0 ? 1 : -1;
        } else if (oppositeSideAs && points[oppositeSideAs]) {
          const oppDir = normalize(sub(points[oppositeSideAs].pos, pO));
          sign = cross(refDir, oppDir) >= 0 ? -1 : 1;
        }

        const newDir = isOpposite ? scale(refDir, -1) : rotate(refDir, sign * degToRad(degrees));
        const rayLen = isOpposite ? Math.max(3.2, Math.min(4.8, dist(pO, pRef) * 0.7)) : 5.0;
        const pNew = add(pO, scale(newDir, rayLen));
        setDependentPoint(newRay, pNew, idx, false);
        addSeg(vertex, newRay, idx, { isRay: true, colorHint: isOpposite ? 'aux' : 'base' });

        if (isRight) {
          rightAngles.push({
            id: `ra-${idx}-${vertex}-${newRay}`,
            vertex,
            p1: refRay,
            p2: newRay,
            stepIndex: idx,
          });
        } else if (!isOpposite && exactLabel) {
          eqAngGroup = (eqAngGroup % 3) + 1;
          equalAngles.push({
            id: `ang-${idx}-${vertex}-${newRay}`,
            vertex,
            p1: refRay,
            p2: newRay,
            group: eqAngGroup,
            label: `${degrees}°`,
            stepIndex: idx,
          });
        }
        break;
      }

      case 'LINE_AND_POINT': {
        const lineName = (p.lineName as string) || 'd';
        const pt = p.point as string | undefined;
        const aL = `_pt_${lineName}_L`;
        const aR = `_pt_${lineName}_R`;
        if (!segments.some((s) => s.isLine && s.lineName === lineName)) {
          const anchor = ensureFreePoint(`_anchor_${lineName}`, { x: 0, y: -1.2 }, idx);
          setDependentPoint(aL, { x: anchor.x - 4.4, y: anchor.y }, idx, false);
          setDependentPoint(aR, { x: anchor.x + 4.4, y: anchor.y }, idx, false);
          addSeg(aL, aR, idx, { isLine: true, lineName, colorHint: 'base' });
        }
        if (pt) {
          ensureFreePoint(pt, { x: -0.6, y: 1.8 }, idx);
        }
        break;
      }

      case 'LINES_RELATION': {
        const line1 = (p.line1 as string) || 'a';
        const line2 = p.line2 as string | undefined;
        const refLine = (p.refLine as string) || 'c';
        const relation = (p.relation as 'perp' | 'parallel') || 'perp';
        const slot = Number(p.slot) || 1;

        if (relation === 'perp') {
          const cB = `_pt_${refLine}_B`;
          const cT = `_pt_${refLine}_T`;
          if (!segments.some((s) => s.isLine && s.lineName === refLine)) {
            setDependentPoint(cB, { x: -2.2, y: -3.0 }, idx, false);
            setDependentPoint(cT, { x: -2.2, y: 3.0 }, idx, false);
            addSeg(cB, cT, idx, { isLine: true, lineName: refLine, colorHint: 'base' });
          }
          const cX = points[cB]?.pos.x ?? -2.2;
          const addPerpLine = (lname: string, yPos: number) => {
            const lL = `_pt_${lname}_L`;
            const lR = `_pt_${lname}_R`;
            setDependentPoint(lL, { x: -4.0, y: yPos }, idx, false);
            setDependentPoint(lR, { x: 3.8, y: yPos }, idx, false);
            addSeg(lL, lR, idx, { isLine: true, lineName: lname, colorHint: 'parallel' });
            const interName = `_inter_${lname}_${refLine}`;
            setDependentPoint(interName, { x: cX, y: yPos }, idx, false);
            rightAngles.push({
              id: `ra-${idx}-${lname}-${refLine}`,
              vertex: interName,
              p1: cT,
              p2: lR,
              stepIndex: idx,
            });
          };
          if (line2) {
            addPerpLine(line1, 1.4);
            addPerpLine(line2, -1.4);
          } else {
            addPerpLine(line1, slot === 2 ? -1.4 : 1.4);
          }
        } else {
          if (line2) {
            const drawHLine = (lname: string, yPos: number, hint: 'base' | 'parallel') => {
              const lL = `_pt_${lname}_L`;
              const lR = `_pt_${lname}_R`;
              setDependentPoint(lL, { x: -4.4, y: yPos }, idx, false);
              setDependentPoint(lR, { x: 4.4, y: yPos }, idx, false);
              addSeg(lL, lR, idx, { isLine: true, lineName: lname, colorHint: hint });
              return { lL, lR };
            };
            const s1 = drawHLine(line1, 1.8, 'parallel');
            const sRef = drawHLine(refLine, 0.0, 'base');
            const s2 = drawHLine(line2, -1.8, 'parallel');
            parGroup = (parGroup % 2) + 1;
            parallelArrows.push(
              { id: `par-${idx}-1`, p1: s1.lL, p2: s1.lR, group: parGroup, stepIndex: idx },
              { id: `par-${idx}-ref`, p1: sRef.lL, p2: sRef.lR, group: parGroup, stepIndex: idx },
              { id: `par-${idx}-2`, p1: s2.lL, p2: s2.lR, group: parGroup, stepIndex: idx }
            );
          } else {
            const lL = `_pt_${line1}_L`;
            const lR = `_pt_${line1}_R`;
            const yPos = slot === 2 ? 0.0 : -1.4;
            setDependentPoint(lL, { x: -4.4, y: yPos }, idx, false);
            setDependentPoint(lR, { x: 4.4, y: yPos }, idx, false);
            addSeg(lL, lR, idx, { isLine: true, lineName: line1, colorHint: 'parallel' });
            const refL = `_pt_${refLine}_L`;
            const refR = `_pt_${refLine}_R`;
            parGroup = (parGroup % 2) + 1;
            if (points[refL] && points[refR]) {
              parallelArrows.push(
                { id: `par-${idx}-ref`, p1: refL, p2: refR, group: parGroup, stepIndex: idx },
                { id: `par-${idx}-new`, p1: lL, p2: lR, group: parGroup, stepIndex: idx }
              );
            }
          }
        }
        break;
      }

      case 'PARALLEL_LINES': {
        const line1 = (p.line1 as string) || 'a';
        const line2 = (p.line2 as string) || 'b';
        const line3 = p.line3 as string | undefined;
        const aL = `_pt_${line1}_L`;
        const aR = `_pt_${line1}_R`;
        const bL = `_pt_${line2}_L`;
        const bR = `_pt_${line2}_R`;

        const anchor1 = ensureFreePoint(`_anchor_${line1}`, { x: 0, y: line3 ? 2.0 : 1.4 }, idx);
        const anchor2 = ensureFreePoint(`_anchor_${line2}`, { x: 0, y: line3 ? 0.0 : -1.4 }, idx);

        setDependentPoint(aL, { x: anchor1.x - 4.4, y: anchor1.y }, idx, false);
        setDependentPoint(aR, { x: anchor1.x + 4.4, y: anchor1.y }, idx, false);
        setDependentPoint(bL, { x: anchor2.x - 4.4, y: anchor2.y }, idx, false);
        setDependentPoint(bR, { x: anchor2.x + 4.4, y: anchor2.y }, idx, false);

        addSeg(aL, aR, idx, { isLine: true, lineName: line1, colorHint: 'parallel' });
        addSeg(bL, bR, idx, { isLine: true, lineName: line2, colorHint: 'parallel' });

        parGroup = (parGroup % 2) + 1;
        parallelArrows.push(
          { id: `par-${idx}-1`, p1: aL, p2: aR, group: parGroup, stepIndex: idx },
          { id: `par-${idx}-2`, p1: bL, p2: bR, group: parGroup, stepIndex: idx }
        );

        if (line3) {
          const cL = `_pt_${line3}_L`;
          const cR = `_pt_${line3}_R`;
          const anchor3 = ensureFreePoint(`_anchor_${line3}`, { x: 0, y: -2.0 }, idx);
          setDependentPoint(cL, { x: anchor3.x - 4.4, y: anchor3.y }, idx, false);
          setDependentPoint(cR, { x: anchor3.x + 4.4, y: anchor3.y }, idx, false);
          addSeg(cL, cR, idx, { isLine: true, lineName: line3, colorHint: 'parallel' });
          parallelArrows.push({ id: `par-${idx}-3`, p1: cL, p2: cR, group: parGroup, stepIndex: idx });
        }
        break;
      }

      case 'PARALLEL_RAYS': {
        const p1Name = (p.p1 as string) || 'A';
        const ray1 = (p.ray1 as string) || 'x';
        const p2Name = (p.p2 as string) || 'B';
        const ray2 = (p.ray2 as string) || 'y';
        const p3Name = p.p3 as string | undefined;
        const ray3 = p.ray3 as string | undefined;
        const opposite = Boolean(p.opposite);

        const hasZigzag = steps.some((s) => s.commandType === 'ZIGZAG_ANGLES' || s.commandType === 'PARALLEL_RAY');

        const pA = ensureFreePoint(p1Name, hasZigzag ? { x: -2.4, y: 1.8 } : { x: -2.0, y: 1.6 }, idx);
        const pB = ensureFreePoint(p2Name, hasZigzag ? { x: -2.4, y: -1.8 } : { x: -0.7, y: -1.6 }, idx);
        const dirRight = { x: 1, y: 0 };
        const dir2 = opposite ? { x: -1, y: 0 } : dirRight;

        setDependentPoint(ray1, add(pA, scale(dirRight, 4.8)), idx, false);
        setDependentPoint(ray2, add(pB, scale(dir2, 4.8)), idx, false);

        addSeg(p1Name, ray1, idx, { isRay: true, colorHint: 'parallel' });
        addSeg(p2Name, ray2, idx, { isRay: true, colorHint: 'parallel' });
        if (!hasZigzag && !hasSegment(p1Name, p2Name)) {
          addSeg(p1Name, p2Name, idx, { colorHint: 'base' });
        }

        parGroup = (parGroup % 2) + 1;
        parallelArrows.push(
          { id: `par-${idx}-r1`, p1: p1Name, p2: ray1, group: parGroup, stepIndex: idx },
          { id: `par-${idx}-r2`, p1: p2Name, p2: ray2, group: parGroup, stepIndex: idx }
        );

        if (p3Name && ray3) {
          const pC = ensureFreePoint(p3Name, { x: -1.3, y: 0.0 }, idx);
          setDependentPoint(ray3, add(pC, scale(dirRight, 4.6)), idx, false);
          addSeg(p3Name, ray3, idx, { isRay: true, colorHint: 'parallel' });
          parallelArrows.push({ id: `par-${idx}-r3`, p1: p3Name, p2: ray3, group: parGroup, stepIndex: idx });
        }
        break;
      }

      case 'PARALLEL_RAY': {
        const pt = (p.point as string) || 'C';
        const ray = (p.ray as string) || 'z';
        const refP1 = (p.refP1 as string) || (p.parallelToP as string) || 'A';
        const refRay1 = (p.refRay1 as string) || (p.parallelToRay as string) || 'x';
        const refP2 = (p.refP2 as string) || 'B';
        const refRay2 = (p.refRay2 as string) || 'y';
        const opposite = Boolean(p.opposite);

        const pA = getPt(refP1, { x: -2.4, y: 1.8 }, idx);
        const pRay1 = getPt(refRay1, add(pA, { x: 4.8, y: 0 }), idx);
        const dir1 = normalize(sub(pRay1, pA));

        if (!points[pt]) {
          // Look ahead for ZIGZAG_ANGLES to position bend point C at exact given angles!
          const zz = steps.find((s) => s.commandType === 'ZIGZAG_ANGLES' && s.params.bendPoint === pt);
          let posC: Vec2 | null = null;
          if (zz && points[refP2] && points[refRay2]) {
            const pB = points[refP2].pos;
            const dir2 = normalize(sub(points[refRay2].pos, pB));
            const d1 = Math.max(10, Math.min(85, Number(zz.params.deg1) || 40));
            const d2 = Math.max(10, Math.min(85, Number(zz.params.deg2) || 50));
            const uAC = rotate(dir1, pA.y >= pB.y ? -degToRad(d1) : degToRad(d1));
            const uBC = rotate(dir2, pA.y >= pB.y ? degToRad(d2) : -degToRad(d2));
            posC = lineIntersection(pA, add(pA, uAC), pB, add(pB, uBC));
          }
          if (!posC) {
            const pB = points[refP2]?.pos || { x: -2.4, y: -1.8 };
            posC = add(midpoint(pA, pB), scale(dir1, 2.0));
          }
          setDependentPoint(pt, posC, idx, false);
        }

        const pC = points[pt].pos;
        const rayDir = opposite ? scale(dir1, -1) : dir1;
        setDependentPoint(ray, add(pC, scale(rayDir, 3.6)), idx, false);

        if (points[refP1] && !hasSegment(refP1, pt)) {
          addSeg(refP1, pt, idx, { colorHint: 'base' });
        }
        if (points[refP2] && !hasSegment(refP2, pt)) {
          addSeg(refP2, pt, idx, { colorHint: 'base' });
        }
        addSeg(pt, ray, idx, { isRay: true, dashed: true, colorHint: 'parallel' });

        parGroup = (parGroup % 2) + 1;
        parallelArrows.push({ id: `par-${idx}-aux`, p1: pt, p2: ray, group: parGroup, stepIndex: idx });
        break;
      }

      case 'ZIGZAG_ANGLES': {
        const pt = (p.bendPoint as string) || 'C';
        const p1Name = (p.p1 as string) || 'A';
        const ray1 = (p.ray1 as string) || 'x';
        const p2Name = (p.p2 as string) || 'B';
        const ray2 = (p.ray2 as string) || 'y';
        const d1 = Math.max(10, Math.min(85, Number(p.deg1) || 40));
        const d2 = Math.max(10, Math.min(85, Number(p.deg2) || 50));

        const pA = getPt(p1Name, { x: -2.4, y: 1.8 }, idx);
        const pB = getPt(p2Name, { x: -2.4, y: -1.8 }, idx);
        const pR1 = getPt(ray1, add(pA, { x: 4.8, y: 0 }), idx);
        const pR2 = getPt(ray2, add(pB, { x: 4.8, y: 0 }), idx);
        const dir1 = normalize(sub(pR1, pA));
        const dir2 = normalize(sub(pR2, pB));

        if (!points[pt]) {
          const uAC = rotate(dir1, pA.y >= pB.y ? -degToRad(d1) : degToRad(d1));
          const uBC = rotate(dir2, pA.y >= pB.y ? degToRad(d2) : -degToRad(d2));
          const hit = lineIntersection(pA, add(pA, uAC), pB, add(pB, uBC)) || add(midpoint(pA, pB), scale(dir1, 2.0));
          setDependentPoint(pt, hit, idx, false);
        }

        if (!hasSegment(p1Name, pt)) addSeg(p1Name, pt, idx, { colorHint: 'base' });
        if (!hasSegment(p2Name, pt)) addSeg(p2Name, pt, idx, { colorHint: 'base' });

        eqAngGroup = (eqAngGroup % 2) + 1;
        equalAngles.push({
          id: `ang-${idx}-zz1`,
          vertex: p1Name,
          p1: ray1,
          p2: pt,
          group: eqAngGroup,
          label: `${d1}°`,
          stepIndex: idx,
        });
        eqAngGroup = (eqAngGroup % 2) + 1;
        equalAngles.push({
          id: `ang-${idx}-zz2`,
          vertex: p2Name,
          p1: ray2,
          p2: pt,
          group: eqAngGroup,
          label: `${d2}°`,
          stepIndex: idx,
        });
        break;
      }

      case 'INTERSECTING_LINES_ANGLE': {
        const l1a = (p.line1A as string) || 'x';
        const l1b = (p.line1B as string) || 'y';
        const l2a = (p.line2A as string) || 'z';
        const l2b = (p.line2B as string) || 't';
        const origin = (p.origin as string) || 'O';
        const degrees = Math.max(10, Math.min(170, Number(p.degrees) || 60));
        const angleRay1 = (p.angleRay1 as string) || l1a;
        const angleRay2 = (p.angleRay2 as string) || l2a;

        const pO = ensureFreePoint(origin, { x: 0, y: 0 }, idx);
        const arm = 3.8;
        const u1a = { x: -1, y: 0 };
        const u1b = { x: 1, y: 0 };

        const refU1 = angleRay1 === l1b ? u1b : u1a;
        // Rotate into upper half-plane (+y)
        const uRay2 = refU1.x < 0 ? rotate(refU1, -degToRad(degrees)) : rotate(refU1, degToRad(degrees));
        const u2a = angleRay2 === l2a ? uRay2 : scale(uRay2, -1);
        const u2b = scale(u2a, -1);

        setDependentPoint(l1a, add(pO, scale(u1a, arm)), idx, false);
        setDependentPoint(l1b, add(pO, scale(u1b, arm)), idx, false);
        setDependentPoint(l2a, add(pO, scale(u2a, arm)), idx, false);
        setDependentPoint(l2b, add(pO, scale(u2b, arm)), idx, false);

        addSeg(l1a, l1b, idx, { isLine: true, colorHint: 'base' });
        addSeg(l2a, l2b, idx, { isLine: true, colorHint: 'base' });

        if (p.exactLabel !== false) {
          eqAngGroup = (eqAngGroup % 2) + 1;
          equalAngles.push({
            id: `ang-${idx}-il1`,
            vertex: origin,
            p1: angleRay1,
            p2: angleRay2,
            group: eqAngGroup,
            label: `${degrees}°`,
            stepIndex: idx,
          });
        }
        break;
      }

      case 'TRANSVERSAL': {
        const line1 = (p.line1 as string) || 'a';
        const line2 = (p.line2 as string) || 'b';
        const line3 = p.line3 as string | undefined;
        const transversal = (p.transversal as string) || 'c';
        const p1Name = (p.p1 as string) || 'A';
        const p2Name = (p.p2 as string) || 'B';
        const p3Name = p.p3 as string | undefined;

        // Look ahead for ANGLE_MARK degree so transversal tilts to exact angle automatically!
        const angleStep = steps.find((s) => s.commandType === 'ANGLE_MARK');
        const degrees = Number(angleStep?.params?.degrees) || 65;

        const aL = `_pt_${line1}_L`;
        const aR = `_pt_${line1}_R`;
        const bL = `_pt_${line2}_L`;
        const bR = `_pt_${line2}_R`;

        const pA = ensureFreePoint(p1Name, { x: 0.65, y: points[aL]?.pos.y ?? (line3 ? 2.0 : 1.4) }, idx);
        const y2 = points[bL]?.pos.y ?? (line3 ? 0.0 : -1.4);
        const dy = pA.y - y2;
        const rad = degToRad(Math.max(20, Math.min(160, degrees)));
        const dx = Math.abs(dy) / Math.tan(rad);
        const defaultB = { x: pA.x - dx, y: y2 };
        const pB = ensureFreePoint(p2Name, defaultB, idx);

        // Keep lines a and b aligned with dragged A and B so A ∈ a and B ∈ b always hold!
        const hadParallelSegs = segments.some((s) => s.from === aL && s.to === aR);
        setDependentPoint(aL, { x: pA.x - 4.4, y: pA.y }, points[aL]?.stepIndex ?? idx, false);
        setDependentPoint(aR, { x: pA.x + 4.4, y: pA.y }, points[aR]?.stepIndex ?? idx, false);
        setDependentPoint(bL, { x: pB.x - 4.4, y: pB.y }, points[bL]?.stepIndex ?? idx, false);
        setDependentPoint(bR, { x: pB.x + 4.4, y: pB.y }, points[bR]?.stepIndex ?? idx, false);

        if (!hadParallelSegs) {
          addSeg(aL, aR, idx, { isLine: true, lineName: line1, colorHint: 'parallel' });
          addSeg(bL, bR, idx, { isLine: true, lineName: line2, colorHint: 'parallel' });
          parGroup = (parGroup % 2) + 1;
          parallelArrows.push(
            { id: `par-${idx}-t1`, p1: aL, p2: aR, group: parGroup, stepIndex: idx },
            { id: `par-${idx}-t2`, p1: bL, p2: bR, group: parGroup, stepIndex: idx }
          );
        }

        let botAnchor = pB;
        if (line3 && p3Name) {
          const cL = `_pt_${line3}_L`;
          const cR = `_pt_${line3}_R`;
          const y3 = points[cL]?.pos.y ?? (pB.y - 2.0);
          const dyAB = pB.y - pA.y;
          const t3 = Math.abs(dyAB) > EPS ? (y3 - pA.y) / dyAB : 2.0;
          const posC = { x: pA.x + t3 * (pB.x - pA.x), y: y3 };
          setDependentPoint(p3Name, posC, idx, false);
          const hadC = segments.some((s) => s.from === cL && s.to === cR);
          setDependentPoint(cL, { x: posC.x - 4.4, y: posC.y }, points[cL]?.stepIndex ?? idx, false);
          setDependentPoint(cR, { x: posC.x + 4.4, y: posC.y }, points[cR]?.stepIndex ?? idx, false);
          if (!hadC) {
            addSeg(cL, cR, idx, { isLine: true, lineName: line3, colorHint: 'parallel' });
            parallelArrows.push({ id: `par-${idx}-t3`, p1: cL, p2: cR, group: parGroup, stepIndex: idx });
          }
          botAnchor = posC;
        }

        const transDir = normalize(sub(pA, pB));
        const cTop = `_pt_${transversal}_T`;
        const cBot = `_pt_${transversal}_B`;
        setDependentPoint(cTop, add(pA, scale(transDir, 2.0)), idx, false);
        setDependentPoint(cBot, add(botAnchor, scale(transDir, -2.0)), idx, false);

        addSeg(cBot, cTop, idx, { isLine: true, lineName: transversal, colorHint: 'base' });
        break;
      }

      case 'ANGLE_MARK': {
        if (p.mode === 'triangle' && Array.isArray(p.triangleAngles)) {
          for (const ta of p.triangleAngles) {
            if (!points[ta.vertex] || !points[ta.p1] || !points[ta.p2]) continue;
            eqAngGroup = (eqAngGroup % 2) + 1;
            equalAngles.push({
              id: `ang-${idx}-tri-${ta.vertex}`,
              vertex: ta.vertex,
              p1: ta.p1,
              p2: ta.p2,
              group: eqAngGroup,
              label: `${ta.degrees}°`,
              stepIndex: idx,
            });
          }
          break;
        }
        const line1 = (p.line1 as string) || 'a';
        const line2 = (p.line2 as string) || 'b';
        const transversal = (p.transversal as string) || 'c';
        const p1Name = (p.p1 as string) || 'A';
        const p2Name = (p.p2 as string) || 'B';
        const degrees = Number(p.degrees) || 65;
        const angleLabel = (p.angleLabel as string) || 'Â₁';
        const partnerLabel = (p.partnerLabel as string) || 'B̂₁';
        const relation = (p.relation as string) || 'so_le_trong';

        const aL = `_pt_${line1}_L`;
        const bL = `_pt_${line2}_L`;
        const bR = `_pt_${line2}_R`;
        const cBot = `_pt_${transversal}_B`;

        if (!points[p1Name] || !points[p2Name]) break;

        eqAngGroup = (eqAngGroup % 2) + 1;
        equalAngles.push({
          id: `ang-${idx}-A1`,
          vertex: p1Name,
          p1: aL,
          p2: p2Name,
          group: eqAngGroup,
          label: `${angleLabel} = ${degrees}°`,
          stepIndex: idx,
        });

        // Mark position of partner angle & optional supplementary angle WITHOUT revealing their unknown degree measures
        if (relation === 'trong_cung_phia') {
          equalAngles.push({
            id: `ang-${idx}-B1`,
            vertex: p2Name,
            p1: bL,
            p2: p1Name,
            group: (eqAngGroup % 2) + 1,
            label: partnerLabel,
            stepIndex: idx,
          });
          if (p.showSupplementary) {
            equalAngles.push({
              id: `ang-${idx}-B2-supp`,
              vertex: p2Name,
              p1: bR,
              p2: p1Name,
              group: eqAngGroup,
              label: '?',
              stepIndex: idx,
            });
          }
        } else if (relation === 'dong_vi' && points[cBot]) {
          equalAngles.push({
            id: `ang-${idx}-B1`,
            vertex: p2Name,
            p1: bL,
            p2: cBot,
            group: eqAngGroup,
            label: partnerLabel,
            stepIndex: idx,
          });
          if (p.showSupplementary) {
            equalAngles.push({
              id: `ang-${idx}-B2-supp`,
              vertex: p2Name,
              p1: bR,
              p2: cBot,
              group: (eqAngGroup % 2) + 1,
              label: '?',
              stepIndex: idx,
            });
          }
        } else {
          // Alternate interior (so le trong) at B
          equalAngles.push({
            id: `ang-${idx}-B1`,
            vertex: p2Name,
            p1: bR,
            p2: p1Name,
            group: eqAngGroup,
            label: partnerLabel,
            stepIndex: idx,
          });
          if (p.showSupplementary) {
            equalAngles.push({
              id: `ang-${idx}-B2-supp`,
              vertex: p2Name,
              p1: bL,
              p2: p1Name,
              group: (eqAngGroup % 2) + 1,
              label: '?',
              stepIndex: idx,
            });
          }
        }
        break;
      }

      case 'PARALLEL_TRANSVERSAL': {
        const line1 = (p.line1 as string) || 'a';
        const line2 = (p.line2 as string) || 'b';
        const line3 = p.line3 as string | undefined;
        const transversal = (p.transversal as string) || 'c';
        const p1Name = (p.p1 as string) || 'A';
        const p2Name = (p.p2 as string) || 'B';
        const p3Name = p.p3 as string | undefined;
        const degrees = Number(p.degrees) || 65;
        const angleLabel = (p.angleLabel as string) || 'Â₁';
        const partnerLabel = (p.partnerLabel as string) || 'B̂₁';

        const aL = `_pt_${line1}_L`;
        const aR = `_pt_${line1}_R`;
        const bL = `_pt_${line2}_L`;
        const bR = `_pt_${line2}_R`;
        const cTop = `_pt_${transversal}_T`;
        const cBot = `_pt_${transversal}_B`;

        const pA = ensureFreePoint(p1Name, { x: line3 ? 1.1 : 0.65, y: points[aL]?.pos.y ?? (line3 ? 2.0 : 1.4) }, idx);
        const dirH = { x: 1, y: 0 };
        const rad = degToRad(degrees);
        const transDir = { x: -Math.cos(rad), y: -Math.sin(rad) };
        const y2 = points[bL]?.pos.y ?? (line3 ? 0.0 : -1.4);
        const t2 = Math.abs(transDir.y) > EPS ? (y2 - pA.y) / transDir.y : 3.2;
        const defaultB = add(pA, scale(transDir, t2));
        const pB = ensureFreePoint(p2Name, defaultB, idx);

        const hadAB = segments.some((s) => s.from === aL && s.to === aR);
        setDependentPoint(aL, add({ x: pA.x, y: pA.y }, scale(dirH, -4.4)), points[aL]?.stepIndex ?? idx, false);
        setDependentPoint(aR, add({ x: pA.x, y: pA.y }, scale(dirH, 4.4)), points[aR]?.stepIndex ?? idx, false);
        setDependentPoint(bL, add({ x: pB.x, y: pB.y }, scale(dirH, -4.4)), points[bL]?.stepIndex ?? idx, false);
        setDependentPoint(bR, add({ x: pB.x, y: pB.y }, scale(dirH, 4.4)), points[bR]?.stepIndex ?? idx, false);

        if (!hadAB) {
          addSeg(aL, aR, idx, { isLine: true, lineName: line1, colorHint: 'parallel' });
          addSeg(bL, bR, idx, { isLine: true, lineName: line2, colorHint: 'parallel' });
          parGroup = (parGroup % 2) + 1;
          parallelArrows.push(
            { id: `par-${idx}-1`, p1: aL, p2: aR, group: parGroup, stepIndex: idx },
            { id: `par-${idx}-2`, p1: bL, p2: bR, group: parGroup, stepIndex: idx }
          );
        }

        let botAnchor = pB;
        if (line3 && p3Name) {
          const l3L = `_pt_${line3}_L`;
          const l3R = `_pt_${line3}_R`;
          const y3 = points[l3L]?.pos.y ?? (pB.y - 2.0);
          const dyAB = pB.y - pA.y;
          const t3 = Math.abs(dyAB) > EPS ? (y3 - pA.y) / dyAB : 2.0;
          const posC = { x: pA.x + t3 * (pB.x - pA.x), y: y3 };
          setDependentPoint(p3Name, posC, idx, false);
          const hadC = segments.some((s) => s.from === l3L && s.to === l3R);
          setDependentPoint(l3L, add(posC, scale(dirH, -4.4)), points[l3L]?.stepIndex ?? idx, false);
          setDependentPoint(l3R, add(posC, scale(dirH, 4.4)), points[l3R]?.stepIndex ?? idx, false);
          if (!hadC) {
            addSeg(l3L, l3R, idx, { isLine: true, lineName: line3, colorHint: 'parallel' });
            parallelArrows.push({ id: `par-${idx}-3`, p1: l3L, p2: l3R, group: parGroup, stepIndex: idx });
          }
          botAnchor = posC;
        }

        const actualTransDir = normalize(sub(pA, pB));
        setDependentPoint(cTop, add(pA, scale(actualTransDir, 2.0)), idx, false);
        setDependentPoint(cBot, add(botAnchor, scale(actualTransDir, -2.0)), idx, false);
        addSeg(cBot, cTop, idx, { isLine: true, lineName: transversal, colorHint: 'base' });

        eqAngGroup = (eqAngGroup % 2) + 1;
        equalAngles.push(
          {
            id: `ang-${idx}-A1`,
            vertex: p1Name,
            p1: aL,
            p2: p2Name,
            group: eqAngGroup,
            label: `${angleLabel} = ${degrees}°`,
            stepIndex: idx,
          },
          {
            id: `ang-${idx}-B1`,
            vertex: p2Name,
            p1: bR,
            p2: p1Name,
            group: eqAngGroup,
            label: partnerLabel,
            stepIndex: idx,
          }
        );
        if (p.showSupplementary) {
          equalAngles.push({
            id: `ang-${idx}-B2`,
            vertex: p2Name,
            p1: bL,
            p2: p1Name,
            group: (eqAngGroup % 2) + 1,
            label: '?',
            stepIndex: idx,
          });
        }
        break;
      }

      case 'MIDPOINT': {
        const pt = (p.point as string) || 'M';
        const p1Name = (p.p1 as string) || 'B';
        const p2Name = (p.p2 as string) || 'C';
        const a = getPt(p1Name, { x: -2, y: -1 }, idx);
        const b = getPt(p2Name, { x: 2, y: -1 }, idx);
        const m = midpoint(a, b);
        setDependentPoint(pt, m, idx, false);
        if (!hasSegment(p1Name, p2Name)) {
          addSeg(p1Name, p2Name, idx, { colorHint: 'base' });
        }
        eqSegGroup = (eqSegGroup % 3) + 1;
        equalSegments.push(
          { id: `eqs-${idx}-m1`, p1: p1Name, p2: pt, group: eqSegGroup, stepIndex: idx },
          { id: `eqs-${idx}-m2`, p1: pt, p2: p2Name, group: eqSegGroup, stepIndex: idx }
        );
        break;
      }

      case 'MEDIAN': {
        const vertex = (p.vertex as string) || 'A';
        const pt = (p.point as string) || 'M';
        const p1Name = (p.p1 as string) || 'B';
        const p2Name = (p.p2 as string) || 'C';
        getPt(vertex, { x: 0, y: 2.5 }, idx);
        const a = getPt(p1Name, { x: -2.6, y: -1.5 }, idx);
        const b = getPt(p2Name, { x: 2.6, y: -1.5 }, idx);
        const m = midpoint(a, b);
        setDependentPoint(pt, m, idx, false);
        if (!hasSegment(p1Name, p2Name)) {
          addSeg(p1Name, p2Name, idx, { colorHint: 'base' });
        }
        addSeg(vertex, pt, idx, { colorHint: 'aux' });
        eqSegGroup = (eqSegGroup % 3) + 1;
        equalSegments.push(
          { id: `eqs-${idx}-med1`, p1: p1Name, p2: pt, group: eqSegGroup, stepIndex: idx },
          { id: `eqs-${idx}-med2`, p1: pt, p2: p2Name, group: eqSegGroup, stepIndex: idx }
        );
        break;
      }

      case 'ANGLE_BISECTOR': {
        const pt = (p.point as string) || 'D';
        const ray1 = (p.ray1 as string) || 'B';
        const vertex = (p.vertex as string) || 'A';
        const ray2 = (p.ray2 as string) || 'C';
        const cutP1 = p.cutP1 as string | undefined;
        const cutP2 = p.cutP2 as string | undefined;
        const isPointOnBisector = Boolean(p.isPointOnBisector);

        const pV = getPt(vertex, { x: 0, y: 2 }, idx);
        const pR1 = getPt(ray1, { x: -2.5, y: -1.5 }, idx);
        const pR2 = getPt(ray2, { x: 2.5, y: -1.5 }, idx);

        const u1 = normalize(sub(pR1, pV));
        const u2 = normalize(sub(pR2, pV));
        const sumU = add(u1, u2);
        const bisDir = length(sumU) < 1e-4 ? perp(u1) : normalize(sumU);

        let pTarget: Vec2 | null = null;
        if (cutP1 && cutP2 && points[cutP1] && points[cutP2]) {
          pTarget = lineIntersection(pV, add(pV, bisDir), points[cutP1].pos, points[cutP2].pos);
        }
        if (!pTarget) {
          if (isPointOnBisector) {
            const defaultDist = Math.max(2.4, Math.min(3.6, Math.min(dist(pV, pR1), dist(pV, pR2)) * 0.72));
            const override = freePointOverrides[pt];
            const t = override ? Math.max(0.8, dot(sub(override, pV), bisDir)) : defaultDist;
            pTarget = add(pV, scale(bisDir, t));
          } else {
            pTarget = add(pV, scale(bisDir, 4.2));
          }
        }

        setDependentPoint(pt, pTarget, idx, isPointOnBisector && !(cutP1 && cutP2));
        addSeg(vertex, pt, idx, { isRay: !(cutP1 && cutP2), colorHint: 'bisector' });

        eqAngGroup = (eqAngGroup % 3) + 1;
        equalAngles.push(
          { id: `ang-${idx}-b1`, vertex, p1: ray1, p2: pt, group: eqAngGroup, stepIndex: idx },
          { id: `ang-${idx}-b2`, vertex, p1: pt, p2: ray2, group: eqAngGroup, stepIndex: idx }
        );
        break;
      }

      case 'BISECTOR_INTERSECTION': {
        const pt = (p.point as string) || 'I';
        const r1a = (p.ray1a as string) || 'x';
        const v1 = (p.vertex1 as string) || 'A';
        const r1b = (p.ray1b as string) || 'B';
        const r2a = (p.ray2a as string) || 'y';
        const v2 = (p.vertex2 as string) || 'B';
        const r2b = (p.ray2b as string) || 'A';

        const pV1 = getPt(v1, { x: -2.0, y: 1.6 }, idx);
        const p1a = getPt(r1a, { x: 2.6, y: 1.6 }, idx);
        const p1b = getPt(r1b, { x: -0.7, y: -1.6 }, idx);

        const pV2 = getPt(v2, { x: -0.7, y: -1.6 }, idx);
        const p2a = getPt(r2a, { x: 3.9, y: -1.6 }, idx);
        const p2b = getPt(r2b, { x: -2.0, y: 1.6 }, idx);

        const bis1 = normalize(add(normalize(sub(p1a, pV1)), normalize(sub(p1b, pV1))));
        const bis2 = normalize(add(normalize(sub(p2a, pV2)), normalize(sub(p2b, pV2))));

        const hit = lineIntersection(pV1, add(pV1, bis1), pV2, add(pV2, bis2)) || midpoint(pV1, pV2);
        setDependentPoint(pt, hit, idx, false);

        addSeg(v1, pt, idx, { colorHint: 'bisector' });
        addSeg(v2, pt, idx, { colorHint: 'bisector' });

        eqAngGroup = (eqAngGroup % 2) + 1;
        equalAngles.push(
          { id: `ang-${idx}-bi1a`, vertex: v1, p1: r1a, p2: pt, group: eqAngGroup, stepIndex: idx },
          { id: `ang-${idx}-bi1b`, vertex: v1, p1: pt, p2: r1b, group: eqAngGroup, stepIndex: idx }
        );
        eqAngGroup = (eqAngGroup % 2) + 1;
        equalAngles.push(
          { id: `ang-${idx}-bi2a`, vertex: v2, p1: r2a, p2: pt, group: eqAngGroup, stepIndex: idx },
          { id: `ang-${idx}-bi2b`, vertex: v2, p1: pt, p2: r2b, group: eqAngGroup, stepIndex: idx }
        );
        break;
      }

      case 'PERPENDICULAR': {
        const rawFoot = (p.foot as string) || 'H';
        const from = (p.from as string) || 'A';
        const lineP1 = (p.lineP1 as string) || 'B';
        const lineP2 = (p.lineP2 as string) || 'C';
        const cutP1 = p.cutP1 as string | undefined;
        const cutP2 = p.cutP2 as string | undefined;
        const foot2 = p.foot2 as string | undefined;
        const cut2P1 = p.cut2P1 as string | undefined;
        const cut2P2 = p.cut2P2 as string | undefined;
        const lineName = p.lineName as string | undefined;
        const placeFromOnLine = Boolean(p.placeFromOnLine);
        const foot = rawFoot === from ? `_perp_${idx}` : rawFoot;

        const pL1 = getPt(lineP1, { x: -2.5, y: -1.5 }, idx);
        const pL2 = getPt(lineP2, { x: 2.5, y: -1.5 }, idx);
        if (placeFromOnLine && !points[from]) {
          const lineMid = midpoint(pL1, pL2);
          const lineDir = normalize(sub(pL2, pL1));
          setDependentPoint(from, add(lineMid, scale(lineDir, -0.7)), idx, false);
        }
        const pFrom = getPt(from, { x: 0, y: 2 }, idx);

        const proj = projectPointOnLine(pFrom, pL1, pL2);
        const isAtLinePoint = from === lineP1 || from === lineP2 || dist(pFrom, proj) < 1e-3;
        const perpDir = perp(normalize(sub(pL2, pL1)));

        if (cutP1 && cutP2 && points[cutP1] && points[cutP2]) {
          const hit = lineIntersection(pFrom, add(pFrom, perpDir), points[cutP1].pos, points[cutP2].pos);
          const targetPos = hit || (isAtLinePoint ? add(pFrom, scale(perpDir, 3.2)) : proj);
          setDependentPoint(foot, targetPos, idx, false);

          let hit2Pos: Vec2 | null = null;
          if (foot2 && cut2P1 && cut2P2 && points[cut2P1] && points[cut2P2]) {
            hit2Pos = lineIntersection(pFrom, add(pFrom, perpDir), points[cut2P1].pos, points[cut2P2].pos);
            if (hit2Pos) {
              setDependentPoint(foot2, hit2Pos, idx, false);
            }
          }

          if (lineName) {
            const lDir = dist(pFrom, targetPos) > EPS ? normalize(sub(targetPos, pFrom)) : perpDir;
            const lEnd1 = `_pt_${lineName}_L`;
            const lEnd2 = `_pt_${lineName}_R`;
            setDependentPoint(lEnd1, add(pFrom, scale(lDir, -2.5)), idx, false);
            setDependentPoint(lEnd2, add(targetPos, scale(lDir, 2.2)), idx, false);
            addSeg(lEnd1, lEnd2, idx, { isLine: true, lineName, colorHint: 'perp' });
          } else if (hit2Pos && foot2) {
            const ptsAlong = [
              { name: from, t: dot(sub(pFrom, pFrom), perpDir) },
              { name: foot, t: dot(sub(targetPos, pFrom), perpDir) },
              { name: foot2, t: dot(sub(hit2Pos, pFrom), perpDir) },
            ].sort((a, b) => a.t - b.t);
            addSeg(ptsAlong[0].name, ptsAlong[2].name, idx, { colorHint: 'perp' });
          } else {
            addSeg(from, foot, idx, { colorHint: 'perp' });
          }

          if (isAtLinePoint) {
            const refEnd = from === lineP1 ? lineP2 : dist(pFrom, pL1) > dist(pFrom, pL2) ? lineP1 : lineP2;
            rightAngles.push({
              id: `ra-${idx}-${from}`,
              vertex: from,
              p1: foot,
              p2: refEnd,
              stepIndex: idx,
            });
          } else {
            const refEnd = dist(proj, pL1) > dist(proj, pL2) ? lineP1 : lineP2;
            const projName = `_proj_${idx}`;
            setDependentPoint(projName, proj, idx, false);
            rightAngles.push({
              id: `ra-${idx}-${projName}`,
              vertex: projName,
              p1: dist(pFrom, proj) > 1e-2 ? from : foot,
              p2: refEnd,
              stepIndex: idx,
            });
          }
        } else if (lineName) {
          const basePos = isAtLinePoint ? pFrom : proj;
          const uLine = isAtLinePoint ? perpDir : normalize(sub(pFrom, proj));
          const lEnd1 = `_pt_${lineName}_L`;
          const lEnd2 = `_pt_${lineName}_R`;
          if (isAtLinePoint) {
            setDependentPoint(lEnd1, add(basePos, scale(uLine, -3.4)), idx, false);
            setDependentPoint(lEnd2, add(basePos, scale(uLine, 3.4)), idx, false);
            setDependentPoint(foot, add(basePos, scale(uLine, 3.0)), idx, false);
            addSeg(lEnd1, lEnd2, idx, { isLine: true, lineName, colorHint: 'perp' });
            const refEnd = from === lineP1 ? lineP2 : from === lineP2 ? lineP1 : dist(basePos, pL1) > dist(basePos, pL2) ? lineP1 : lineP2;
            rightAngles.push({
              id: `ra-${idx}-${from}`,
              vertex: from,
              p1: lEnd2,
              p2: refEnd,
              stepIndex: idx,
            });
          } else {
            setDependentPoint(foot, proj, idx, false);
            setDependentPoint(lEnd1, add(proj, scale(uLine, -2.2)), idx, false);
            setDependentPoint(lEnd2, add(pFrom, scale(uLine, 2.2)), idx, false);
            addSeg(lEnd1, lEnd2, idx, { isLine: true, lineName, colorHint: 'perp' });
            const isTargetInfiniteLine = segments.some(
              (s) => s.isLine && ((s.from === lineP1 && s.to === lineP2) || (s.from === lineP2 && s.to === lineP1))
            );
            const lineVec = sub(pL2, pL1);
            const lineLenSq = dot(lineVec, lineVec);
            if (!isTargetInfiniteLine && lineLenSq > EPS) {
              const tFoot = dot(sub(proj, pL1), lineVec) / lineLenSq;
              if (tFoot < -1e-3 && !hasSegment(lineP1, foot)) {
                addSeg(lineP1, foot, idx, { dashed: true, colorHint: 'aux' });
              } else if (tFoot > 1 + 1e-3 && !hasSegment(lineP2, foot)) {
                addSeg(lineP2, foot, idx, { dashed: true, colorHint: 'aux' });
              }
            }
            const refEnd = dist(proj, pL1) > dist(proj, pL2) ? lineP1 : lineP2;
            rightAngles.push({
              id: `ra-${idx}-${foot}`,
              vertex: foot,
              p1: from,
              p2: refEnd,
              stepIndex: idx,
            });
          }
        } else if (isAtLinePoint) {
          const targetPos = add(pFrom, scale(perpDir, 3.2));
          setDependentPoint(foot, targetPos, idx, false);
          addSeg(from, foot, idx, { isRay: true, colorHint: 'perp' });
          const refEnd = from === lineP1 ? lineP2 : lineP1;
          rightAngles.push({
            id: `ra-${idx}-${from}`,
            vertex: from,
            p1: foot,
            p2: refEnd,
            stepIndex: idx,
          });
        } else {
          setDependentPoint(foot, proj, idx, false);
          addSeg(from, foot, idx, { colorHint: 'perp' });
          // If foot falls on the extension of segment lineP1-lineP2 (e.g. obtuse triangle altitude), draw dashed extension
          const isTargetInfiniteLine = segments.some(
            (s) => s.isLine && ((s.from === lineP1 && s.to === lineP2) || (s.from === lineP2 && s.to === lineP1))
          );
          const lineVec = sub(pL2, pL1);
          const lineLenSq = dot(lineVec, lineVec);
          if (!isTargetInfiniteLine && lineLenSq > EPS) {
            const tFoot = dot(sub(proj, pL1), lineVec) / lineLenSq;
            if (tFoot < -1e-3 && !hasSegment(lineP1, foot)) {
              addSeg(lineP1, foot, idx, { dashed: true, colorHint: 'aux' });
            } else if (tFoot > 1 + 1e-3 && !hasSegment(lineP2, foot)) {
              addSeg(lineP2, foot, idx, { dashed: true, colorHint: 'aux' });
            }
          }
          // Pick farther endpoint on lineP1-lineP2 for crisp right-angle square
          const refEnd = dist(proj, pL1) > dist(proj, pL2) ? lineP1 : lineP2;
          rightAngles.push({
            id: `ra-${idx}-${foot}`,
            vertex: foot,
            p1: from,
            p2: refEnd,
            stepIndex: idx,
          });
        }
        break;
      }

      case 'PERPENDICULAR_BISECTOR': {
        const lineName = (p.lineName as string) || 'd';
        const p1Name = (p.p1 as string) || 'A';
        const p2Name = (p.p2 as string) || 'B';
        const a = getPt(p1Name, { x: -2, y: 0 }, idx);
        const b = getPt(p2Name, { x: 2, y: 0 }, idx);

        const mid = midpoint(a, b);
        const dir = normalize(sub(b, a));
        const normal = perp(dir);

        let span = 3.2;
        const hitsToPlace: { ptName: string; pos: Vec2 }[] = [];
        if (p.intersectPoint && p.cutP1 && p.cutP2 && points[p.cutP1] && points[p.cutP2]) {
          const hit = lineIntersection(mid, add(mid, normal), points[p.cutP1].pos, points[p.cutP2].pos);
          if (hit) {
            hitsToPlace.push({ ptName: p.intersectPoint, pos: hit });
            span = Math.max(span, dist(mid, hit) + 1.2);
          }
        }
        if (p.intersectPoint2 && p.cut2P1 && p.cut2P2 && points[p.cut2P1] && points[p.cut2P2]) {
          const hit2 = lineIntersection(mid, add(mid, normal), points[p.cut2P1].pos, points[p.cut2P2].pos);
          if (hit2) {
            hitsToPlace.push({ ptName: p.intersectPoint2, pos: hit2 });
            span = Math.max(span, dist(mid, hit2) + 1.2);
          }
        }

        const midName = `_mid_${lineName}_${idx}`;
        const end1Name = `_pb_${lineName}_1_${idx}`;
        const end2Name = `_pb_${lineName}_2_${idx}`;
        setDependentPoint(midName, mid, idx, false);
        setDependentPoint(end1Name, add(mid, scale(normal, span)), idx, false);
        setDependentPoint(end2Name, add(mid, scale(normal, -span)), idx, false);

        if (!hasSegment(p1Name, p2Name)) {
          addSeg(p1Name, p2Name, idx, { colorHint: 'base' });
        }
        addSeg(end1Name, end2Name, idx, { isLine: true, lineName, dashed: true, colorHint: 'perp' });

        rightAngles.push({
          id: `ra-${idx}-pb`,
          vertex: midName,
          p1: end1Name,
          p2: p2Name,
          stepIndex: idx,
        });

        eqSegGroup = (eqSegGroup % 3) + 1;
        equalSegments.push(
          { id: `eqs-${idx}-pb1`, p1: p1Name, p2: midName, group: eqSegGroup, stepIndex: idx },
          { id: `eqs-${idx}-pb2`, p1: midName, p2: p2Name, group: eqSegGroup, stepIndex: idx }
        );

        for (const h of hitsToPlace) {
          setDependentPoint(h.ptName, h.pos, idx, false);
        }
        break;
      }

      case 'PERP_BISECTOR_INTERSECTION': {
        const pt = (p.point as string) || 'O';
        const s1a = (p.seg1P1 as string) || 'A';
        const s1b = (p.seg1P2 as string) || 'B';
        const s2a = (p.seg2P1 as string) || 'A';
        const s2b = (p.seg2P2 as string) || 'C';

        const p1a = getPt(s1a, { x: -0.6, y: 2.6 }, idx);
        const p1b = getPt(s1b, { x: -3.2, y: -1.6 }, idx);
        const p2a = getPt(s2a, { x: -0.6, y: 2.6 }, idx);
        const p2b = getPt(s2b, { x: 3.1, y: -1.6 }, idx);

        const m1 = midpoint(p1a, p1b);
        const n1 = perp(normalize(sub(p1b, p1a)));
        const m2 = midpoint(p2a, p2b);
        const n2 = perp(normalize(sub(p2b, p2a)));

        const hit = lineIntersection(m1, add(m1, n1), m2, add(m2, n2)) || midpoint(m1, m2);
        setDependentPoint(pt, hit, idx, false);

        const span1 = Math.max(2.8, dist(m1, hit) + 1.4);
        const span2 = Math.max(2.8, dist(m2, hit) + 1.4);

        const mid1Name = `_mid_pbi1_${idx}`;
        const e1aName = `_pbi1a_${idx}`;
        const e1bName = `_pbi1b_${idx}`;
        setDependentPoint(mid1Name, m1, idx, false);
        setDependentPoint(e1aName, add(m1, scale(n1, span1)), idx, false);
        setDependentPoint(e1bName, add(m1, scale(n1, -span1)), idx, false);

        const mid2Name = `_mid_pbi2_${idx}`;
        const e2aName = `_pbi2a_${idx}`;
        const e2bName = `_pbi2b_${idx}`;
        setDependentPoint(mid2Name, m2, idx, false);
        setDependentPoint(e2aName, add(m2, scale(n2, span2)), idx, false);
        setDependentPoint(e2bName, add(m2, scale(n2, -span2)), idx, false);

        if (!hasSegment(s1a, s1b)) addSeg(s1a, s1b, idx, { colorHint: 'base' });
        if (!hasSegment(s2a, s2b)) addSeg(s2a, s2b, idx, { colorHint: 'base' });

        addSeg(e1aName, e1bName, idx, { isLine: true, dashed: true, colorHint: 'perp' });
        addSeg(e2aName, e2bName, idx, { isLine: true, dashed: true, colorHint: 'perp' });

        rightAngles.push(
          { id: `ra-${idx}-pbi1`, vertex: mid1Name, p1: e1aName, p2: s1b, stepIndex: idx },
          { id: `ra-${idx}-pbi2`, vertex: mid2Name, p1: e2aName, p2: s2b, stepIndex: idx }
        );

        eqSegGroup = (eqSegGroup % 3) + 1;
        equalSegments.push(
          { id: `eqs-${idx}-pbi1a`, p1: s1a, p2: mid1Name, group: eqSegGroup, stepIndex: idx },
          { id: `eqs-${idx}-pbi1b`, p1: mid1Name, p2: s1b, group: eqSegGroup, stepIndex: idx }
        );
        eqSegGroup = (eqSegGroup % 3) + 1;
        equalSegments.push(
          { id: `eqs-${idx}-pbi2a`, p1: s2a, p2: mid2Name, group: eqSegGroup, stepIndex: idx },
          { id: `eqs-${idx}-pbi2b`, p1: mid2Name, p2: s2b, group: eqSegGroup, stepIndex: idx }
        );
        break;
      }

      case 'EXTERNAL_TRIANGLE': {
        const baseP1 = (p.baseP1 as string) || 'A';
        const baseP2 = (p.baseP2 as string) || 'B';
        const newPt = (p.newPoint as string) || 'D';
        const refOpp = (p.refOpposite as string) || 'C';
        const outward = p.outward !== false;
        const kind = (p.kind as string) || 'equilateral';
        const rightAt = p.rightAt as string | undefined;

        const p1 = getPt(baseP1, { x: -1, y: 2 }, idx);
        const p2 = getPt(baseP2, { x: -3, y: -1.5 }, idx);
        const pRef = points[refOpp]?.pos || { x: 3, y: -1.5 };

        const v = sub(p2, p1);
        const sideLen = Math.max(0.6, length(v));
        const mid = midpoint(p1, p2);
        let outN = perp(normalize(v));
        const toRef = sub(pRef, mid);
        if (outward ? dot(outN, toRef) > 0 : dot(outN, toRef) < 0) {
          outN = scale(outN, -1);
        }

        let pNew: Vec2;
        if (kind === 'right_isosceles') {
          if (rightAt === baseP1) {
            pNew = add(p1, scale(outN, sideLen));
          } else if (rightAt === baseP2) {
            pNew = add(p2, scale(outN, sideLen));
          } else {
            pNew = add(mid, scale(outN, sideLen / 2));
          }
        } else {
          pNew = add(mid, scale(outN, (sideLen * Math.sqrt(3)) / 2));
        }

        setDependentPoint(newPt, pNew, idx, false);
        addSeg(baseP1, newPt, idx, { colorHint: 'aux' });
        addSeg(baseP2, newPt, idx, { colorHint: 'aux' });

        if (kind === 'equilateral') {
          eqSegGroup = (eqSegGroup % 3) + 1;
          equalSegments.push(
            { id: `eqs-${idx}-ext1`, p1: baseP1, p2: newPt, group: eqSegGroup, stepIndex: idx },
            { id: `eqs-${idx}-ext2`, p1: baseP2, p2: newPt, group: eqSegGroup, stepIndex: idx }
          );
        } else {
          const rVert = rightAt || newPt;
          if (rVert === baseP1) {
            rightAngles.push({ id: `ra-${idx}-ext`, vertex: baseP1, p1: baseP2, p2: newPt, stepIndex: idx });
            eqSegGroup = (eqSegGroup % 3) + 1;
            equalSegments.push(
              { id: `eqs-${idx}-ext1`, p1: baseP1, p2: baseP2, group: eqSegGroup, stepIndex: idx },
              { id: `eqs-${idx}-ext2`, p1: baseP1, p2: newPt, group: eqSegGroup, stepIndex: idx }
            );
          } else if (rVert === baseP2) {
            rightAngles.push({ id: `ra-${idx}-ext`, vertex: baseP2, p1: baseP1, p2: newPt, stepIndex: idx });
            eqSegGroup = (eqSegGroup % 3) + 1;
            equalSegments.push(
              { id: `eqs-${idx}-ext1`, p1: baseP2, p2: baseP1, group: eqSegGroup, stepIndex: idx },
              { id: `eqs-${idx}-ext2`, p1: baseP2, p2: newPt, group: eqSegGroup, stepIndex: idx }
            );
          } else {
            rightAngles.push({ id: `ra-${idx}-ext`, vertex: newPt, p1: baseP1, p2: baseP2, stepIndex: idx });
            eqSegGroup = (eqSegGroup % 3) + 1;
            equalSegments.push(
              { id: `eqs-${idx}-ext1`, p1: newPt, p2: baseP1, group: eqSegGroup, stepIndex: idx },
              { id: `eqs-${idx}-ext2`, p1: newPt, p2: baseP2, group: eqSegGroup, stepIndex: idx }
            );
          }
        }
        break;
      }

      case 'PARALLEL_THROUGH': {
        const pt = (p.point as string) || 'E';
        const pt2 = p.point2 as string | undefined;
        const through = (p.through as string) || 'M';
        const par1 = (p.parallelP1 as string) || 'B';
        const par2 = (p.parallelP2 as string) || 'C';
        const cutP1 = p.cutP1 as string | undefined;
        const cutP2 = p.cutP2 as string | undefined;
        const cut2P1 = p.cut2P1 as string | undefined;
        const cut2P2 = p.cut2P2 as string | undefined;
        const lineName = p.lineName as string | undefined;
        const rayName = p.rayName as string | undefined;

        const pThrough = getPt(through, { x: -1, y: 0.5 }, idx);
        const pPar1 = getPt(par1, { x: -3, y: -1.5 }, idx);
        const pPar2 = getPt(par2, { x: 3, y: -1.5 }, idx);
        const dir = normalize(sub(pPar2, pPar1));

        let pTarget: Vec2 | null = null;
        if (cutP1 && cutP2 && points[cutP1] && points[cutP2]) {
          pTarget = lineIntersection(pThrough, add(pThrough, dir), points[cutP1].pos, points[cutP2].pos);
        }
        if (!pTarget) {
          pTarget = add(pThrough, scale(dir, 3.6));
        }

        setDependentPoint(pt, pTarget, idx, false);

        if (pt2 && cut2P1 && cut2P2 && points[cut2P1] && points[cut2P2]) {
          const pTarget2 =
            lineIntersection(pThrough, add(pThrough, dir), points[cut2P1].pos, points[cut2P2].pos) ||
            add(pThrough, scale(dir, -3.6));
          setDependentPoint(pt2, pTarget2, idx, false);
          addSeg(pt, pt2, idx, { isLine: Boolean(lineName), lineName, colorHint: 'parallel' });
          parGroup = (parGroup % 2) + 1;
          parallelArrows.push(
            { id: `par-${idx}-src`, p1: par1, p2: par2, group: parGroup, stepIndex: idx },
            { id: `par-${idx}-dst`, p1: pt, p2: pt2, group: parGroup, stepIndex: idx }
          );
        } else if (lineName) {
          const segDir = dist(pThrough, pTarget) > EPS ? normalize(sub(pTarget, pThrough)) : dir;
          const end1 = `_pt_${lineName}_L`;
          const end2 = `_pt_${lineName}_R`;
          setDependentPoint(end1, add(pThrough, scale(segDir, -3.6)), idx, false);
          setDependentPoint(end2, add(pThrough, scale(segDir, 4.4)), idx, false);
          addSeg(end1, end2, idx, { isLine: true, lineName, colorHint: 'parallel' });
          parGroup = (parGroup % 2) + 1;
          parallelArrows.push(
            { id: `par-${idx}-src`, p1: par1, p2: par2, group: parGroup, stepIndex: idx },
            { id: `par-${idx}-dst`, p1: end1, p2: end2, group: parGroup, stepIndex: idx }
          );
        } else if (rayName) {
          const rayTip = rayName.startsWith(through) && rayName.length > 1 ? rayName.slice(1) : undefined;
          const segDir = dist(pThrough, pTarget) > EPS ? normalize(sub(pTarget, pThrough)) : dir;
          if (rayTip && rayTip !== pt && !points[rayTip]) {
            setDependentPoint(rayTip, add(pTarget, scale(segDir, 1.8)), idx, false);
          }
          addSeg(through, pt, idx, { isRay: true, colorHint: 'parallel' });
          parGroup = (parGroup % 2) + 1;
          parallelArrows.push(
            { id: `par-${idx}-src`, p1: par1, p2: par2, group: parGroup, stepIndex: idx },
            { id: `par-${idx}-dst`, p1: through, p2: pt, group: parGroup, stepIndex: idx }
          );
        } else {
          addSeg(through, pt, idx, { colorHint: 'parallel' });
          parGroup = (parGroup % 2) + 1;
          parallelArrows.push(
            { id: `par-${idx}-src`, p1: par1, p2: par2, group: parGroup, stepIndex: idx },
            { id: `par-${idx}-dst`, p1: through, p2: pt, group: parGroup, stepIndex: idx }
          );
        }
        break;
      }

      case 'INTERSECTION': {
        const pt = (p.point as string) || 'O';
        const l1a = (p.line1P1 as string) || 'A';
        const l1b = (p.line1P2 as string) || 'B';
        const l2a = (p.line2P1 as string) || 'C';
        const l2b = (p.line2P2 as string) || 'D';

        const p1a = getPt(l1a, { x: -2, y: -1 }, idx);
        const p1b = getPt(l1b, { x: 2, y: 2 }, idx);
        const p2a = getPt(l2a, { x: -2, y: 2 }, idx);
        const p2b = getPt(l2b, { x: 2, y: -1 }, idx);

        const hasExistingLineOrRay = (a: string, b: string) =>
          hasSegment(a, b) ||
          segments.some(
            (s) =>
              s.colorHint !== 'conclusion' &&
              ((s.isLine && ((s.from === a && s.to === b) || (s.from === b && s.to === a))) ||
                (s.isRay && ((s.from === a && s.to === b) || (s.from === b && s.to === a))))
          );

        if (!hasExistingLineOrRay(l1a, l1b)) addSeg(l1a, l1b, idx, { colorHint: 'aux' });
        if (!hasExistingLineOrRay(l2a, l2b)) addSeg(l2a, l2b, idx, { colorHint: 'aux' });

        const hit = lineIntersection(p1a, p1b, p2a, p2b) || midpoint(p1a, p2a);
        setDependentPoint(pt, hit, idx, false);

        // Extend segments smoothly with dashed lines if the intersection falls outside either segment (e.g., O = EH ∩ FK)
        const ensureExtensionToHit = (aName: string, bName: string, pA: Vec2, pB: Vec2) => {
          const alreadyInfinite = segments.some(
            (s) => s.isLine && ((s.from === aName && s.to === bName) || (s.from === bName && s.to === aName))
          );
          if (alreadyInfinite) return;
          const isRayAB = segments.some((s) => s.isRay && s.from === aName && s.to === bName);
          const isRayBA = segments.some((s) => s.isRay && s.from === bName && s.to === aName);
          const ab = sub(pB, pA);
          const lenSq = dot(ab, ab);
          if (lenSq < EPS) return;
          const t = dot(sub(hit, pA), ab) / lenSq;
          if (t < -1e-3 && !isRayBA) {
            if (!hasSegment(aName, pt)) addSeg(aName, pt, idx, { dashed: true, colorHint: 'aux' });
          } else if (t > 1 + 1e-3 && !isRayAB) {
            if (!hasSegment(bName, pt)) addSeg(bName, pt, idx, { dashed: true, colorHint: 'aux' });
          }
        };
        ensureExtensionToHit(l1a, l1b, p1a, p1b);
        ensureExtensionToHit(l2a, l2b, p2a, p2b);
        const l3a = p.line3P1 as string | undefined;
        const l3b = p.line3P2 as string | undefined;
        if (l3a && l3b && points[l3a] && points[l3b]) {
          if (!hasExistingLineOrRay(l3a, l3b)) addSeg(l3a, l3b, idx, { colorHint: 'aux' });
          ensureExtensionToHit(l3a, l3b, points[l3a].pos, points[l3b].pos);
        }
        break;
      }

      case 'POINT_ON_SEGMENT_EQUAL': {
        const pt = (p.point as string) || 'E';
        const start = (p.start as string) || 'B';
        const end = (p.end as string) || 'C';
        const mult = Number(p.mult) || 1;

        const pStart = getPt(start, { x: -2, y: -1 }, idx);
        const pEnd = getPt(end, { x: 2, y: -1 }, idx);
        const dir = normalize(sub(pEnd, pStart));

        let d = Number(p.lengthCm) || 2;
        if (p.equalP1 && p.equalP2 && points[p.equalP1] && points[p.equalP2]) {
          d = dist(points[p.equalP1].pos, points[p.equalP2].pos) * mult;
        }

        const pNew = add(pStart, scale(dir, d));
        setDependentPoint(pt, pNew, idx, false);

        const isRayStartEnd = segments.some((s) => s.isRay && s.from === start && s.to === end);
        // If the point lies beyond segment start-end along ray start->end (and not already an infinite ray), extend with dashed line
        const segLen = dist(pStart, pEnd);
        if (d > segLen + 1e-3 && !isRayStartEnd && !hasSegment(end, pt)) {
          addSeg(end, pt, idx, { dashed: true, colorHint: 'aux' });
        }

        if (p.equalP1 && p.equalP2 && Math.abs(mult - 1) < 1e-3) {
          eqSegGroup = (eqSegGroup % 3) + 1;
          equalSegments.push(
            { id: `eqs-${idx}-ps1`, p1: start, p2: pt, group: eqSegGroup, stepIndex: idx },
            { id: `eqs-${idx}-ps2`, p1: p.equalP1, p2: p.equalP2, group: eqSegGroup, stepIndex: idx }
          );
        } else if (p.lengthCm) {
          addSeg(start, pt, idx, { lengthLabel: `${p.lengthCm} cm`, colorHint: 'aux' });
        }
        break;
      }

      case 'POINT_ON_SEGMENT': {
        const pt = (p.point as string) || 'M';
        const start = (p.start as string) || 'B';
        const end = (p.end as string) || 'C';
        const ratio = typeof p.ratio === 'number' ? Math.max(0.15, Math.min(0.85, p.ratio)) : 0.3;

        const hasRayOrLine = segments.some(
          (s) =>
            (s.isRay && s.from === start && s.to === end) ||
            (s.isLine && ((s.from === start && s.to === end) || (s.from === end && s.to === start)))
        );
        if (!hasSegment(start, end) && !hasRayOrLine) {
          addSeg(start, end, idx, { colorHint: 'base' });
        }

        if (points[pt] && !points[pt].isFree) {
          break;
        }

        const pStart = getPt(start, { x: -2.5, y: -1.5 }, idx);
        const pEnd = getPt(end, { x: 2.5, y: -1.5 }, idx);
        const segVec = sub(pEnd, pStart);
        const segLenSq = dot(segVec, segVec);

        let pos: Vec2;
        if (freePointOverrides[pt] && segLenSq > EPS) {
          const tRaw = dot(sub(freePointOverrides[pt], pStart), segVec) / segLenSq;
          const t = Math.max(0.08, Math.min(0.92, tRaw));
          pos = add(pStart, scale(segVec, t));
        } else {
          pos = add(pStart, scale(segVec, ratio));
        }

        setDependentPoint(pt, pos, idx, true, { type: 'free' });
        break;
      }

      case 'POINT_ON_LINE_DISTANCE': {
        const pt = (p.point as string) || 'M';
        const lineName = (p.lineName as string) || 'd';
        const anchorName = (p.anchorPoint as string | undefined) || (p.defaultAnchor as string | undefined);
        const mult = Number(p.mult) || 1;
        const isFreeOnLine = Boolean(p.isFreeOnLine);

        // Locate the referenced named line inside previously drawn segments
        const lineSeg =
          segments.find((s) => s.isLine && s.lineName === lineName && points[s.from] && points[s.to]) ||
          segments.find((s) => s.isLine && points[s.from] && points[s.to]);

        let lineBase = { x: 0, y: 0 };
        let lineDir = { x: 0, y: 1 };
        if (lineSeg && points[lineSeg.from] && points[lineSeg.to]) {
          const pA = points[lineSeg.from].pos;
          const pB = points[lineSeg.to].pos;
          lineBase = midpoint(pA, pB);
          lineDir = normalize(sub(pB, pA));
          if (lineDir.y < -EPS || (Math.abs(lineDir.y) <= EPS && lineDir.x < 0)) {
            lineDir = scale(lineDir, -1);
          }
        }

        let pAnchor = lineBase;
        if (anchorName) {
          if (points[anchorName]) {
            pAnchor = projectPointOnLine(points[anchorName].pos, lineBase, add(lineBase, lineDir));
          } else {
            setDependentPoint(anchorName, lineBase, idx, false);
          }
        }

        if (isFreeOnLine) {
          const distanceOrder = p.distanceOrder as 'shorter' | 'longer' | undefined;
          const sideHint = p.sideHint as 'positive' | 'negative' | undefined;
          const offsets = [2.4, -2.4, 1.3, -1.3];
          let t = offsets[(Number(p.onLineIndex) || 0) % offsets.length];
          if (distanceOrder) {
            const baseDist = distanceOrder === 'shorter' ? 1.5 : 3.2;
            t = sideHint === 'negative' ? -baseDist : baseDist;
          } else if (sideHint) {
            t = sideHint === 'positive' ? 2.2 : -2.0;
          }
          if (freePointOverrides[pt]) {
            t = dot(sub(freePointOverrides[pt], pAnchor), lineDir);
            if (Math.abs(t) < 0.4) t = t >= 0 ? 0.6 : -0.6;
          }
          const pNew = add(pAnchor, scale(lineDir, t));
          setDependentPoint(pt, pNew, idx, true, { type: 'free' });
        } else {
          let d = Number(p.lengthCm) || 3;
          if (p.equalP1 && p.equalP2 && points[p.equalP1] && points[p.equalP2]) {
            d = dist(points[p.equalP1].pos, points[p.equalP2].pos) * mult;
          }
          let sign = 1;
          if (freePointOverrides[pt]) {
            sign = dot(sub(freePointOverrides[pt], pAnchor), lineDir) >= 0 ? 1 : -1;
          }
          const pNew = add(pAnchor, scale(lineDir, sign * d));
          setDependentPoint(pt, pNew, idx, false);

          if (anchorName) {
            if (p.equalP1 && p.equalP2 && Math.abs(mult - 1) < 1e-3) {
              eqSegGroup = (eqSegGroup % 3) + 1;
              equalSegments.push(
                { id: `eqs-${idx}-pl1`, p1: anchorName, p2: pt, group: eqSegGroup, stepIndex: idx },
                { id: `eqs-${idx}-pl2`, p1: p.equalP1, p2: p.equalP2, group: eqSegGroup, stepIndex: idx }
              );
            } else if (p.lengthCm) {
              addSeg(anchorName, pt, idx, { lengthLabel: `${p.lengthCm} cm`, colorHint: 'aux' });
            }
          }
        }
        break;
      }

      case 'INTERIOR_POINT': {
        const pt = (p.point as string) || 'O';
        const verts = (p.vertices as string[]) || ['A', 'B', 'C'];
        const coords = verts.map((v) => points[v]?.pos).filter(Boolean) as Vec2[];
        let defaultPos: Vec2 = { x: 0.25, y: 0.1 };
        if (coords.length >= 3) {
          const cx = coords.reduce((acc, c) => acc + c.x, 0) / coords.length;
          const cy = coords.reduce((acc, c) => acc + c.y, 0) / coords.length;
          defaultPos = { x: cx + 0.18, y: cy - 0.12 };
        }
        ensureFreePoint(pt, defaultPos, idx);
        break;
      }

      case 'OPPOSITE_RAY_EQUAL': {
        const pt = (p.point as string) || 'D';
        const origin = (p.origin as string) || 'M';
        const ref = (p.ref as string) || 'A';
        const mult = Number(p.mult) || 1;

        const pOrigin = getPt(origin, { x: 0, y: -1 }, idx);
        const pRef = getPt(ref, { x: 0, y: 2 }, idx);
        const oppDir = normalize(sub(pOrigin, pRef));
        const isFreeOnRay = Boolean(p.isFreeOnRay || (!p.lengthCm && !p.equalP1 && !p.equalP2));

        const hasRefRayOrLine = segments.some(
          (s) => (s.isRay && s.from === origin && s.to === ref) || (s.isLine && ((s.from === origin && s.to === ref) || (s.from === ref && s.to === origin)))
        );
        if (!hasSegment(ref, origin) && !hasRefRayOrLine) {
          addSeg(ref, origin, idx, { colorHint: 'aux' });
        }

        if (isFreeOnRay) {
          const defaultDist = Math.max(1.4, Math.min(2.8, dist(pOrigin, pRef) * 0.42));
          let d = defaultDist;
          if (freePointOverrides[pt]) {
            const proj = dot(sub(freePointOverrides[pt], pOrigin), oppDir);
            d = Math.max(0.6, Math.min(8.0, proj));
          }
          const pNew = add(pOrigin, scale(oppDir, d));
          setDependentPoint(pt, pNew, idx, true, { type: 'free' });
          addSeg(origin, pt, idx, { colorHint: 'aux' });
        } else {
          let d = dist(pOrigin, pRef);
          if (p.lengthCm) {
            d = Number(p.lengthCm);
          } else if (p.equalP1 && p.equalP2 && points[p.equalP1] && points[p.equalP2]) {
            d = dist(points[p.equalP1].pos, points[p.equalP2].pos) * mult;
          }

          const pNew = add(pOrigin, scale(oppDir, d));
          setDependentPoint(pt, pNew, idx, false);
          addSeg(origin, pt, idx, {
            colorHint: 'aux',
            lengthLabel: p.lengthCm ? `${p.lengthCm} cm` : undefined,
          });

          if (p.equalP1 && p.equalP2 && Math.abs(mult - 1) < 1e-3) {
            eqSegGroup = (eqSegGroup % 3) + 1;
            equalSegments.push(
              { id: `eqs-${idx}-opp1`, p1: origin, p2: pt, group: eqSegGroup, stepIndex: idx },
              {
                id: `eqs-${idx}-opp2`,
                p1: p.equalP1,
                p2: p.equalP2,
                group: eqSegGroup,
                stepIndex: idx,
              }
            );
          }
        }
        break;
      }

      case 'CIRCLE': {
        const center = (p.center as string) || 'O';
        const pCenter = getPt(center, { x: 0, y: 0 }, idx);
        let radius = Number(p.radiusCm) || 2.5;
        let radiusLabel = p.radiusCm ? `R = ${p.radiusCm} cm` : undefined;
        if (p.radiusSeg && p.radiusSeg.length === 2) {
          const rA = points[p.radiusSeg[0]]?.pos;
          const rB = points[p.radiusSeg[1]]?.pos;
          if (rA && rB) {
            radius = Math.max(0.4, dist(rA, rB));
            radiusLabel = `R = ${p.radiusSeg}`;
          }
        } else if (p.throughPoint && points[p.throughPoint]) {
          radius = Math.max(0.4, dist(pCenter, points[p.throughPoint].pos));
          radiusLabel = `R = ${center}${p.throughPoint}`;
        }
        circles.push({
          id: `cir-${idx}-${center}`,
          center,
          radius,
          radiusLabel,
          stepIndex: idx,
        });
        break;
      }

      case 'CONNECT': {
        const from = (p.from as string) || 'A';
        const to = (p.to as string) || 'M';
        const isRay = Boolean(p.isRay);
        getPt(from, isRay ? { x: -2.2, y: -1.4 } : { x: -1, y: 1 }, idx);
        getPt(to, isRay ? { x: 2.8, y: -1.4 } : { x: 1, y: -1 }, idx);
        addSeg(from, to, idx, { isRay, colorHint: isRay ? 'base' : 'aux' });
        break;
      }

      case 'CONCLUSION': {
        // Automatically draw any segments, triangles, angles, or collinear lines referenced in the conclusion
        // using a distinct rose-pink dashed style ('conclusion') so students can visually inspect what must be proved/calculated.
        const rawSources = [
          step.originalSentence || '',
          ...(Array.isArray(step.klItems) ? step.klItems : []),
          ...(Array.isArray(p.goals) ? p.goals : []),
        ].filter(Boolean);

        const cleanedSources = rawSources.map((src) =>
          src
            .replace(/^(?:(?:câu|ý)\s+)?(?:[a-e]|[1-9]\d?)\s*[).:]\s*/i, '')
            .replace(
              /^(?:(?:từ\s+đó\s+)?(?:hãy\s+)?(?:chứng\s+minh(?:\s+rằng)?|chứng\s+tỏ(?:\s+rằng)?|c\s*\.?\s*m\s*\.?\s*r|c\s*\/?\s*m\s*r|c\s*\.?\s*m|c\s*\/\s*m|cmr|cm|tính(?:\s+số\s+đo)?|so\s+sánh|tìm|xác\s+định|cho\s+biết))\s*:?\s*/i,
              ''
            )
            .trim()
        );
        const goalText = cleanedSources.join(' ; ');
        const goalStripped = stripAngleHats(goalText);
        const isCalcStep = /^(?:(?:câu|ý)\s+)?(?:(?:[a-e]|[1-9]\d?)\s*[).:]\s*)?(?:từ\s+đó\s+)?(?:hãy\s+)?(?:tính|tìm|xác\s+định)/i.test(
          step.originalSentence || ''
        );

        const isCollinearlyCovered = (aName: string, bName: string): boolean => {
          if (hasSegment(aName, bName)) return true;
          const pa = points[aName]?.pos;
          const pb = points[bName]?.pos;
          if (!pa || !pb) return false;
          return segments.some((s) => {
            if (s.colorHint === 'conclusion') return false;
            const u = points[s.from]?.pos;
            const v = points[s.to]?.pos;
            if (!u || !v) return false;
            if (s.isLine) {
              const uv = sub(v, u);
              const uvLen = length(uv);
              if (uvLen < EPS) return false;
              return (
                Math.abs(cross(sub(pa, u), uv)) / uvLen < 1e-2 &&
                Math.abs(cross(sub(pb, u), uv)) / uvLen < 1e-2
              );
            }
            if (s.isRay) {
              const uv = sub(v, u);
              const uvLen = length(uv);
              if (uvLen < EPS) return false;
              const onLineA = Math.abs(cross(sub(pa, u), uv)) / uvLen < 1e-2;
              const onLineB = Math.abs(cross(sub(pb, u), uv)) / uvLen < 1e-2;
              const tA = dot(sub(pa, u), uv) / (uvLen * uvLen);
              const tB = dot(sub(pb, u), uv) / (uvLen * uvLen);
              return onLineA && onLineB && tA >= -1e-2 && tB >= -1e-2;
            }
            return isPointOnSegment(pa, u, v, 1e-2) && isPointOnSegment(pb, u, v, 1e-2);
          });
        };

        const addConclusionSeg = (aName: string, bName: string, allowOverSubsegment = true) => {
          if (aName === bName || !points[aName] || !points[bName]) return;
          // If an exact non-conclusion segment already connects aName and bName, conclusionHighlights will recolor & glow it
          if (hasSegment(aName, bName)) return;
          if (!allowOverSubsegment && isCollinearlyCovered(aName, bName)) return;
          const alreadyConclusion = segments.some(
            (s) =>
              s.colorHint === 'conclusion' &&
              ((s.from === aName && s.to === bName) || (s.from === bName && s.to === aName))
          );
          if (alreadyConclusion) return;
          addSeg(aName, bName, idx, { dashed: true, colorHint: 'conclusion' });
        };

        // 1. Triangles named in conclusion (e.g. △OEF cân, △EBI = △FCI, tam giác ABC đều)
        const triMatches = goalStripped.matchAll(/(?:△|Δ|tam\s+giác)\s*([A-Z])([A-Z])([A-Z])/gi);
        for (const tm of triMatches) {
          const [v1, v2, v3] = [tm[1].toUpperCase(), tm[2].toUpperCase(), tm[3].toUpperCase()];
          if (v1 !== v2 && v2 !== v3 && v3 !== v1 && points[v1] && points[v2] && points[v3]) {
            const key = [v1, v2, v3].sort().join('');
            const hasPoly = conclusionPolygons.some(
              (poly) => poly.stepIndex === idx && [...poly.vertices].sort().join('') === key
            );
            if (!hasPoly) {
              conclusionPolygons.push({
                id: `poly-${idx}-${v1}${v2}${v3}`,
                vertices: [v1, v2, v3],
                stepIndex: idx,
              });
            }
            addConclusionSeg(v1, v2, true);
            addConclusionSeg(v2, v3, true);
            addConclusionSeg(v3, v1, true);
          }
        }

        // 2. 3-letter angles named in conclusion (e.g. BÂE = CÂF, tính góc AOB, xÔy, or bare QAH = RAH without △)
        const angleTriples: [string, string, string][] = [];
        const nfdGoal = goalText.normalize('NFD');
        for (const m of nfdGoal.matchAll(/([A-Za-z])([A-Z])\u0302([A-Za-z])/g)) {
          angleTriples.push([m[1], m[2], m[3]]);
        }
        for (const m of goalStripped.matchAll(/(?:góc|∠)\s*([A-Za-z])([A-Z])([A-Za-z])(?![A-Za-z])/gi)) {
          angleTriples.push([m[1], m[2], m[3]]);
        }
        // Bare 3-letter angle equality/comparison like "QAH = RAH" (explicitly excluding △ABC = △DEF)
        for (const m of goalStripped.matchAll(
          /(?<![△ΔA-Za-z])([A-Z])([A-Z])([A-Z])\s*(?:=|<|>|\+|≠)\s*([A-Z])([A-Z])([A-Z])(?![A-Za-z])/g
        )) {
          const before = goalStripped.slice(Math.max(0, (m.index ?? 0) - 12), m.index ?? 0);
          if (/(?:△|Δ|tam\s+giác)\s*$/i.test(before)) continue;
          angleTriples.push([m[1], m[2], m[3]]);
          angleTriples.push([m[4], m[5], m[6]]);
        }
        for (const [r1, v, r2] of angleTriples) {
          if (r1 !== v && r2 !== v && r1 !== r2 && points[r1] && points[v] && points[r2]) {
            addConclusionSeg(v, r1, false);
            addConclusionSeg(v, r2, false);
            const alreadyMarked = equalAngles.some(
              (a) => a.vertex === v && ((a.p1 === r1 && a.p2 === r2) || (a.p1 === r2 && a.p2 === r1))
            );
            if (!alreadyMarked) {
              equalAngles.push({
                id: `ang-kl-${idx}-${v}-${r1}-${r2}-${equalAngles.length}`,
                vertex: v,
                p1: r1,
                p2: r2,
                group: 1,
                label: isCalcStep ? '?' : undefined,
                stepIndex: idx,
                isConclusion: true,
              });
            }
          }
        }

        // 3. Collinear 3-point claims (e.g. "A, M, D thẳng hàng")
        for (const cm of goalStripped.matchAll(/([A-Z])\s*,\s*([A-Z])\s*(?:,|và)\s*([A-Z])\s+thẳng\s+hàng/gi)) {
          const pts3 = [cm[1].toUpperCase(), cm[2].toUpperCase(), cm[3].toUpperCase()];
          if (pts3.every((name) => Boolean(points[name]))) {
            const pairs3: [string, string][] = [
              [pts3[0], pts3[1]],
              [pts3[1], pts3[2]],
              [pts3[0], pts3[2]],
            ];
            let bestPair = pairs3[0];
            let bestD = -1;
            for (const pair of pairs3) {
              const d = dist(points[pair[0]].pos, points[pair[1]].pos);
              if (d > bestD) {
                bestD = d;
                bestPair = pair;
              }
            }
            addConclusionSeg(bestPair[0], bestPair[1], true);
          }
        }

        // 4. 2-letter segments mentioned in conclusion (e.g. AE = AF, EH = FK, DE // BC, AB ⊥ CD, tính MN)
        for (const sm of goalStripped.matchAll(/(?<![A-Za-z])([A-Z])([A-Z])(?![A-Za-z])/g)) {
          const tok = sm[0];
          const a = sm[1];
          const b = sm[2];
          if (tok === 'GT' || tok === 'KL' || tok === 'CM' || tok === 'CMR') continue;
          addConclusionSeg(a, b, true);
        }
        break;
      }

      default:
        break;
    }
  }

  // Extract highlighted point/segment/triangle tokens if active step is a CONCLUSION
  const highlightSet = new Set<string>();
  const activeStep = steps.find((s) => s.index === activeStepIndex);
  if (activeStep && activeStep.commandType === 'CONCLUSION') {
    const rawParts = [
      activeStep.originalSentence || '',
      ...(Array.isArray(activeStep.klItems) ? activeStep.klItems : []),
      ...(Array.isArray(activeStep.params?.goals) ? activeStep.params.goals : []),
    ];
    for (const part of rawParts) {
      const cleaned = stripAngleHats(
        part
          .replace(/^(?:(?:câu|ý)\s+)?(?:[a-e]|[1-9]\d?)\s*[).:]\s*/i, '')
          .replace(
            /^(?:(?:từ\s+đó\s+)?(?:hãy\s+)?(?:chứng\s+minh(?:\s+rằng)?|chứng\s+tỏ(?:\s+rằng)?|c\s*\.?\s*m\s*\.?\s*r|c\s*\/?\s*m\s*r|c\s*\.?\s*m|c\s*\/\s*m|cmr|cm|tính(?:\s+số\s+đo)?|so\s+sánh|tìm|xác\s+định|cho\s+biết))\s*:?\s*/i,
            ''
          )
      );
      const tokens = cleaned.match(/(?<![A-Za-z])[A-Z]{2,3}(?![A-Za-z])/g) || [];
      tokens.forEach((tok) => {
        if (tok !== 'CM' && tok !== 'CMR' && tok !== 'GT' && tok !== 'KL') {
          highlightSet.add(tok);
        }
      });
      // Also include extreme segment of 3-point collinear claims
      for (const cm of cleaned.matchAll(/([A-Z])\s*,\s*([A-Z])\s*(?:,|và)\s*([A-Z])\s+thẳng\s+hàng/gi)) {
        const pts3 = [cm[1].toUpperCase(), cm[2].toUpperCase(), cm[3].toUpperCase()];
        if (pts3.every((name) => Boolean(points[name]))) {
          highlightSet.add(`${pts3[0]}${pts3[1]}`);
          highlightSet.add(`${pts3[1]}${pts3[2]}`);
          highlightSet.add(`${pts3[0]}${pts3[2]}`);
        }
      }
    }
  }
  const conclusionHighlights = Array.from(highlightSet);

  return {
    points,
    segments,
    circles,
    rightAngles,
    equalSegments,
    equalAngles,
    parallelArrows,
    conclusionHighlights,
    conclusionPolygons,
  };
}
