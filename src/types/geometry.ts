export interface Vec2 {
  x: number;
  y: number;
}

export type CommandType =
  | 'TRIANGLE'
  | 'RIGHT_TRIANGLE'
  | 'ISOSCELES_TRIANGLE'
  | 'EQUILATERAL_TRIANGLE'
  | 'ANGLE_TRIANGLE'
  | 'SEGMENT'
  | 'ANGLE_DEF'
  | 'ADJACENT_SUPPLEMENTARY_ANGLES'
  | 'RAY_ANGLE'
  | 'LINE_AND_POINT'
  | 'LINES_RELATION'
  | 'PARALLEL_LINES'
  | 'PARALLEL_RAYS'
  | 'PARALLEL_RAY'
  | 'ZIGZAG_ANGLES'
  | 'INTERSECTING_LINES_ANGLE'
  | 'TRANSVERSAL'
  | 'ANGLE_MARK'
  | 'PARALLEL_TRANSVERSAL'
  | 'MIDPOINT'
  | 'ANGLE_BISECTOR'
  | 'BISECTOR_INTERSECTION'
  | 'PERPENDICULAR'
  | 'PERPENDICULAR_BISECTOR'
  | 'PERP_BISECTOR_INTERSECTION'
  | 'PARALLEL_THROUGH'
  | 'INTERSECTION'
  | 'EXTERNAL_TRIANGLE'
  | 'POINT_ON_SEGMENT'
  | 'POINT_ON_SEGMENT_EQUAL'
  | 'POINT_ON_LINE_DISTANCE'
  | 'OPPOSITE_RAY_EQUAL'
  | 'INTERIOR_POINT'
  | 'MEDIAN'
  | 'CIRCLE'
  | 'CONNECT'
  | 'CONCLUSION';

export interface QuizQuestion {
  id: string;
  stepIndex: number;
  question: string;
  options: string[];
  correctIndex: number;
  explanation: string;
}

export interface GeometryStep {
  id: string;
  index: number;
  originalSentence: string;
  commandType: CommandType;
  geogebraCode: string;
  params: Record<string, any>;
  pedagogicalNote: string;
  gtItem?: string;
  klItems?: string[];
}

export interface ParseResult {
  normalizedText: string;
  steps: GeometryStep[];
  quizzes: QuizQuestion[];
  source: 'rule-based' | 'gemini';
  modelUsed?: string;
  fallbackNotice?: string;
  unrecognizedClauses?: string[];
  validationWarning?: string;
}

export type ParserMode = 'hybrid' | 'rule-based' | 'gemini';
export type DisplayMode = 'cumulative' | 'isolate';
export type RightTab = 'gtkl' | 'quiz' | 'json';
export type ViewportMode = 'pc' | 'mobile';

export interface GeoPoint {
  name: string;
  pos: Vec2;
  isFree: boolean;
  constraint?:
    | { type: 'free' }
    | { type: 'perp_from'; origin: string; ref: string }
    | { type: 'isosceles_apex'; base1: string; base2: string }
    | { type: 'parallel_anchor'; refPoint: string };
  stepIndex: number;
  labelOffset?: Vec2;
}

export interface GeoSegment {
  id: string;
  from: string;
  to: string;
  stepIndex: number;
  dashed?: boolean;
  lengthLabel?: string;
  isRay?: boolean;
  isLine?: boolean;
  lineName?: string;
  colorHint?: 'base' | 'aux' | 'parallel' | 'perp' | 'bisector' | 'conclusion';
}

export interface GeoPolygon {
  id: string;
  vertices: [string, string, string];
  stepIndex: number;
}

export interface GeoCircle {
  id: string;
  center: string;
  radius: number; // world units
  radiusLabel?: string;
  stepIndex: number;
}

export interface RightAngleMark {
  id: string;
  vertex: string;
  p1: string;
  p2: string;
  stepIndex: number;
}

export interface EqualSegmentMark {
  id: string;
  p1: string;
  p2: string;
  group: number; // 1, 2, 3 ticks
  stepIndex: number;
}

export interface EqualAngleMark {
  id: string;
  vertex: string;
  p1: string;
  p2: string;
  group: number; // 1, 2 arcs
  label?: string;
  stepIndex: number;
  isConclusion?: boolean;
}

export interface ParallelArrowMark {
  id: string;
  p1: string;
  p2: string;
  group: number;
  stepIndex: number;
}

export interface ComputedScene {
  points: Record<string, GeoPoint>;
  segments: GeoSegment[];
  circles: GeoCircle[];
  rightAngles: RightAngleMark[];
  equalSegments: EqualSegmentMark[];
  equalAngles: EqualAngleMark[];
  parallelArrows: ParallelArrowMark[];
  conclusionHighlights: string[]; // point/segment names mentioned in active conclusion
  conclusionPolygons: GeoPolygon[]; // triangles mentioned in conclusion steps
}
