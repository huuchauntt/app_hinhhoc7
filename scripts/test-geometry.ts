import { evaluateGeometryScene } from '../src/engine/geometryEngine';
import { parseGeometryRuleBased } from '../src/engine/ruleParser';
import { SAMPLE_PROBLEMS } from '../src/engine/sampleProblems';
import { ComputedScene } from '../src/types/geometry';

const TOL = 1e-2;

interface Point2D {
  x: number;
  y: number;
}

const getPos = (scene: ComputedScene, name: string): Point2D => {
  const pt = scene.points[name];
  if (!pt) {
    throw new Error(`Thiếu điểm "${name}" trong cảnh hình học`);
  }
  return pt.pos;
};

const dist = (a: Point2D, b: Point2D): number => Math.hypot(a.x - b.x, a.y - b.y);
const sub = (a: Point2D, b: Point2D): Point2D => ({ x: a.x - b.x, y: a.y - b.y });
const dot = (a: Point2D, b: Point2D): number => a.x * b.x + a.y * b.y;
const cross = (a: Point2D, b: Point2D): number => a.x * b.y - a.y * b.x;

const assertApprox = (actual: number, expected: number, label: string, tol = TOL) => {
  if (!Number.isFinite(actual) || !Number.isFinite(expected) || Math.abs(actual - expected) > tol) {
    throw new Error(`${label}: kỳ vọng ${expected.toFixed(4)}, thực tế ${actual.toFixed(4)} (sai số > ${tol})`);
  }
};

const assertPerp = (
  scene: ComputedScene,
  aName: string,
  bName: string,
  cName: string,
  dName: string,
  label: string,
  tol = TOL
) => {
  const v1 = sub(getPos(scene, bName), getPos(scene, aName));
  const v2 = sub(getPos(scene, dName), getPos(scene, cName));
  const l1 = Math.hypot(v1.x, v1.y);
  const l2 = Math.hypot(v2.x, v2.y);
  if (l1 < 1e-4 || l2 < 1e-4) {
    throw new Error(`${label}: đoạn thẳng suy biến (độ dài ≈ 0)`);
  }
  const cosAngle = Math.abs(dot(v1, v2)) / (l1 * l2);
  if (cosAngle > tol) {
    throw new Error(`${label}: không vuông góc (|cos| = ${cosAngle.toFixed(4)} > ${tol})`);
  }
};

const assertParallel = (
  scene: ComputedScene,
  aName: string,
  bName: string,
  cName: string,
  dName: string,
  label: string,
  tol = TOL
) => {
  const v1 = sub(getPos(scene, bName), getPos(scene, aName));
  const v2 = sub(getPos(scene, dName), getPos(scene, cName));
  const l1 = Math.hypot(v1.x, v1.y);
  const l2 = Math.hypot(v2.x, v2.y);
  if (l1 < 1e-4 || l2 < 1e-4) {
    throw new Error(`${label}: đoạn thẳng suy biến (độ dài ≈ 0)`);
  }
  const sinAngle = Math.abs(cross(v1, v2)) / (l1 * l2);
  if (sinAngle > tol) {
    throw new Error(`${label}: không song song (|sin| = ${sinAngle.toFixed(4)} > ${tol})`);
  }
};

const assertCollinear = (
  scene: ComputedScene,
  aName: string,
  pName: string,
  bName: string,
  label: string,
  tol = TOL
) => {
  const a = getPos(scene, aName);
  const p = getPos(scene, pName);
  const b = getPos(scene, bName);
  const ab = sub(b, a);
  const abLen = Math.hypot(ab.x, ab.y);
  if (abLen < 1e-4) {
    throw new Error(`${label}: đoạn ${aName}${bName} suy biến`);
  }
  const perpDist = Math.abs(cross(sub(p, a), ab)) / abLen;
  if (perpDist > tol) {
    throw new Error(`${label}: điểm ${pName} không nằm trên đường thẳng ${aName}${bName} (khoảng cách = ${perpDist.toFixed(4)})`);
  }
};

interface TestCase {
  name: string;
  text: string;
  requiredPoints: string[];
  expectValidationWarning?: string;
  verify?: (scene: ComputedScene) => void;
}

const runCase = (tc: TestCase): { passed: boolean; error?: string } => {
  try {
    const parsed = parseGeometryRuleBased(tc.text);
    const unrecognized = parsed.unrecognizedClauses || [];
    if (unrecognized.length > 0) {
      throw new Error(`unrecognizedClauses không rỗng: ${JSON.stringify(unrecognized)}`);
    }
    if (parsed.steps.length === 0) {
      throw new Error('Không sinh ra bước dựng hình nào');
    }

    if (tc.expectValidationWarning) {
      if (
        !parsed.validationWarning ||
        !parsed.validationWarning.toLowerCase().includes(tc.expectValidationWarning.toLowerCase())
      ) {
        throw new Error(
          `Thiếu validationWarning chứa "${tc.expectValidationWarning}" (thực tế: "${parsed.validationWarning || ''}")`
        );
      }
    } else if (parsed.validationWarning) {
      throw new Error(`Không mong đợi validationWarning nhưng nhận được: "${parsed.validationWarning}"`);
    }

    const scene = evaluateGeometryScene(parsed.steps, {}, parsed.steps.length);

    for (const [ptName, pt] of Object.entries(scene.points)) {
      if (!Number.isFinite(pt.pos.x) || !Number.isFinite(pt.pos.y)) {
        throw new Error(`Tọa độ điểm "${ptName}" không hợp lệ: (${pt.pos.x}, ${pt.pos.y})`);
      }
    }

    const missingPoints = tc.requiredPoints.filter((name) => !scene.points[name]);
    if (missingPoints.length > 0) {
      throw new Error(`Thiếu điểm bắt buộc: [${missingPoints.join(', ')}] (hiện có: [${Object.keys(scene.points).join(', ')}])`);
    }

    if (tc.verify) {
      tc.verify(scene);
    }

    return { passed: true };
  } catch (err) {
    return { passed: false, error: err instanceof Error ? err.message : String(err) };
  }
};

// Nhóm 1 (7 đề): Toàn bộ SAMPLE_PROBLEMS
const sampleChecks: Record<string, { requiredPoints: string[]; verify?: (scene: ComputedScene) => void }> = {
  'tam-giac-can-trung-diem': {
    requiredPoints: ['A', 'B', 'C', 'M', 'H', 'K'],
    verify: (s) => {
      assertApprox(dist(getPos(s, 'A'), getPos(s, 'B')), dist(getPos(s, 'A'), getPos(s, 'C')), 'AB ≈ AC');
      assertApprox(dist(getPos(s, 'B'), getPos(s, 'M')), dist(getPos(s, 'C'), getPos(s, 'M')), 'BM ≈ CM');
      assertPerp(s, 'M', 'H', 'A', 'B', 'MH ⊥ AB');
      assertPerp(s, 'M', 'K', 'A', 'C', 'MK ⊥ AC');
      assertApprox(dist(getPos(s, 'M'), getPos(s, 'H')), dist(getPos(s, 'M'), getPos(s, 'K')), 'MH ≈ MK');
    },
  },
  'song-song-cat-tuyen': {
    requiredPoints: ['A', 'B'],
  },
  'tam-giac-vuong-phan-giac': {
    requiredPoints: ['A', 'B', 'C', 'D', 'E'],
    verify: (s) => {
      assertPerp(s, 'A', 'B', 'A', 'C', 'AB ⊥ AC');
      assertPerp(s, 'D', 'E', 'B', 'C', 'DE ⊥ BC');
      assertApprox(dist(getPos(s, 'B'), getPos(s, 'A')), dist(getPos(s, 'B'), getPos(s, 'E')), 'BA ≈ BE');
    },
  },
  'tia-doi-song-song': {
    requiredPoints: ['A', 'B', 'C', 'M', 'D'],
    verify: (s) => {
      assertApprox(dist(getPos(s, 'B'), getPos(s, 'M')), dist(getPos(s, 'C'), getPos(s, 'M')), 'BM ≈ CM');
      assertApprox(dist(getPos(s, 'M'), getPos(s, 'D')), dist(getPos(s, 'M'), getPos(s, 'A')), 'MD ≈ MA');
      assertApprox(dist(getPos(s, 'B'), getPos(s, 'D')), dist(getPos(s, 'A'), getPos(s, 'C')), 'BD ≈ AC');
    },
  },
  'tam-giac-goc-phan-giac-song-song': {
    requiredPoints: ['A', 'B', 'C', 'D', 'E'],
    verify: (s) => {
      assertParallel(s, 'D', 'E', 'A', 'B', 'DE // AB');
    },
  },
  'trung-truc-duong-tron-ngoai-tiep': {
    requiredPoints: ['A', 'B', 'C', 'O'],
    verify: (s) => {
      const oa = dist(getPos(s, 'O'), getPos(s, 'A'));
      const ob = dist(getPos(s, 'O'), getPos(s, 'B'));
      const oc = dist(getPos(s, 'O'), getPos(s, 'C'));
      assertApprox(oa, ob, 'OA ≈ OB');
      assertApprox(ob, oc, 'OB ≈ OC');
    },
  },
};

const group1Cases: TestCase[] = [
  ...SAMPLE_PROBLEMS.map((sample, idx) => {
    const check = sampleChecks[sample.id] || { requiredPoints: [] };
    return {
      name: `[Nhóm 1 - Đề ${idx + 1}] ${sample.title}`,
      text: sample.text,
      requiredPoints: check.requiredPoints,
      verify: check.verify,
    };
  }),
  {
    name: '[Nhóm 1 - Đề 7] Đề chứa mã LaTeX (Thử chuẩn hóa)',
    text: 'Cho \\(\\triangle ABC\\) vuông tại \\(A\\) có \\(\\widehat{B} = 60^\\circ\\). Gọi \\(M\\) là trung điểm của \\(BC\\). Trên tia đối của tia \\(MA\\) lấy điểm \\(D\\) sao cho \\(MD = MA\\). Nối \\(C\\) với \\(D\\). Chứng minh \\(\\triangle ABM = \\triangle DCM\\), \\(AB \\parallel CD\\), \\(CD \\perp AC\\) và tính \\(\\widehat{ACB}\\).',
    requiredPoints: ['A', 'B', 'C', 'M', 'D'],
    verify: (s) => {
      assertPerp(s, 'A', 'B', 'A', 'C', 'AB ⊥ AC');
      assertApprox(dist(getPos(s, 'B'), getPos(s, 'M')), dist(getPos(s, 'C'), getPos(s, 'M')), 'BM ≈ CM');
      assertApprox(dist(getPos(s, 'M'), getPos(s, 'D')), dist(getPos(s, 'M'), getPos(s, 'A')), 'MD ≈ MA');
      assertPerp(s, 'C', 'D', 'A', 'C', 'CD ⊥ AC');
    },
  },
];

// Nhóm 2 (11 bài tập lớp 7 thực tế)
const group2Cases: TestCase[] = [
  {
    name: '[Nhóm 2 - Bài 18] ΔAMN cân tại A, E ∈ MN, F ∈ NM, ME = NF, EH ⊥ AM, FK ⊥ AN',
    text: 'Cho ΔAMN cân tại A. Trên tia MN lấy điểm E, trên tia NM lấy điểm F sao cho ME = NF. a) CM: AE = AF. b) Kẻ EH ⊥ AM, FK ⊥ AN (H ∈ AM, K ∈ AN). CM: EH = FK. c) Gọi O là giao điểm của EH và FK. CM: ΔOEF cân.',
    requiredPoints: ['A', 'M', 'N', 'E', 'F', 'H', 'K', 'O'],
    verify: (s) => {
      assertApprox(dist(getPos(s, 'M'), getPos(s, 'E')), dist(getPos(s, 'N'), getPos(s, 'F')), 'ME ≈ NF');
      assertApprox(dist(getPos(s, 'A'), getPos(s, 'E')), dist(getPos(s, 'A'), getPos(s, 'F')), 'AE ≈ AF');
      assertApprox(dist(getPos(s, 'E'), getPos(s, 'H')), dist(getPos(s, 'F'), getPos(s, 'K')), 'EH ≈ FK');
    },
  },
  {
    name: '[Nhóm 2 - Bài 19] Dựng ngoài ΔABC hai tam giác vuông cân ΔABE và ΔACD',
    text: 'Cho ΔABC nhọn, dựng ở phía ngoài ΔABC hai tam giác vuông cân: ΔABE và ΔACD. CMR: EC = BD; EC ⊥ BD.',
    requiredPoints: ['A', 'B', 'C', 'E', 'D'],
    verify: (s) => {
      assertApprox(dist(getPos(s, 'A'), getPos(s, 'B')), dist(getPos(s, 'A'), getPos(s, 'E')), 'AB ≈ AE');
      assertApprox(dist(getPos(s, 'A'), getPos(s, 'C')), dist(getPos(s, 'A'), getPos(s, 'D')), 'AC ≈ AD');
      assertApprox(dist(getPos(s, 'E'), getPos(s, 'C')), dist(getPos(s, 'B'), getPos(s, 'D')), 'EC ≈ BD');
      assertPerp(s, 'E', 'C', 'B', 'D', 'EC ⊥ BD');
    },
  },
  {
    name: '[Nhóm 2 - Bài 20] Tam giác có Â = 60°, hai phân giác BD và CE cắt nhau tại I',
    text: 'Cho tam giác ABC có góc A = 60°. Tia phân giác của góc B cắt AC tại D, tia phân giác của góc C cắt AB tại E. Các tia phân giác đó cắt nhau tại I. Chứng minh ID = IE.',
    requiredPoints: ['A', 'B', 'C', 'D', 'E', 'I'],
    verify: (s) => {
      assertApprox(dist(getPos(s, 'I'), getPos(s, 'D')), dist(getPos(s, 'I'), getPos(s, 'E')), 'ID ≈ IE');
    },
  },
  {
    name: '[Nhóm 2 - Bài 21] Tam giác cân ABC, D và E là trung điểm AB và AC, K = BE ∩ CD',
    text: 'Cho tam giác cân ABC cân A (AB = AC). Gọi D, E lần lượt là trung điểm của AB và AC. a) Chứng minh ΔABE = ΔACD. b) Chứng minh BE = CD. c) Gọi K là giao điểm của BE và CD. Chứng minh ΔKBC cân tại K. d) Chứng minh AK là tia phân giác của ∠BAC.',
    requiredPoints: ['A', 'B', 'C', 'D', 'E', 'K'],
    verify: (s) => {
      assertApprox(dist(getPos(s, 'B'), getPos(s, 'E')), dist(getPos(s, 'C'), getPos(s, 'D')), 'BE ≈ CD');
      assertApprox(dist(getPos(s, 'K'), getPos(s, 'B')), dist(getPos(s, 'K'), getPos(s, 'C')), 'KB ≈ KC');
    },
  },
  {
    name: '[Nhóm 2 - Bài 22] Tia đối của tia BC và CB lấy Q, R sao cho BQ = CR',
    text: 'Cho tam giác ABC cân tại A. Trên tia đối của tia BC và CB lấy theo thứ tự hai điểm Q và R sao cho BQ = CR. a) Chứng minh AQ = AR. b) Gọi H là trung điểm của BC. Chứng minh: ∠QAH = ∠RAH.',
    requiredPoints: ['A', 'B', 'C', 'Q', 'R', 'H'],
    verify: (s) => {
      assertApprox(dist(getPos(s, 'B'), getPos(s, 'Q')), dist(getPos(s, 'C'), getPos(s, 'R')), 'BQ ≈ CR');
      assertApprox(dist(getPos(s, 'A'), getPos(s, 'Q')), dist(getPos(s, 'A'), getPos(s, 'R')), 'AQ ≈ AR');
    },
  },
  {
    name: '[Nhóm 2 - Bài 23] ΔABC cân tại A, AI ⊥ BC, I ∈ BC, AE = AF',
    text: 'Cho tam giác ABC cân tại A. Kẻ AI ⊥ BC, I ∈ BC. a) C mr: I là trung điểm của BC. b) Lấy điểm E thuộc AB và điểm F thuộc AC sao cho AE = AF. Chứng minh rằng: ΔIEF là tam giác cân. c) Chứng minh rằng: ΔEBI = ΔFCI.',
    requiredPoints: ['A', 'B', 'C', 'I', 'E', 'F'],
    verify: (s) => {
      assertApprox(dist(getPos(s, 'B'), getPos(s, 'I')), dist(getPos(s, 'C'), getPos(s, 'I')), 'BI ≈ CI');
      assertApprox(dist(getPos(s, 'A'), getPos(s, 'E')), dist(getPos(s, 'A'), getPos(s, 'F')), 'AE ≈ AF');
      assertApprox(dist(getPos(s, 'I'), getPos(s, 'E')), dist(getPos(s, 'I'), getPos(s, 'F')), 'IE ≈ IF');
    },
  },
  {
    name: '[Nhóm 2 - Bài 24] Điểm N trên phân giác xOy, NA ⊥ Ox, NB ⊥ Oy, BN cắt Ox tại D, AN cắt Oy tại E',
    text: 'Cho góc nhọn xOy và N là một điểm thuộc tia phân giác của góc xOy. Kẻ NA vuông góc với Ox (A ∈ Ox), NB vuông góc với Oy (B ∈ Oy). a) Chứng minh: NA = NB. b) Tam giác OAB là tam giác gì? Vì sao? c) Đường thẳng BN cắt Ox tại D, đường thẳng AN cắt Oy tại E. Chứng minh: ND = NE. d) Chứng minh ON ⊥ DE.',
    requiredPoints: ['O', 'x', 'y', 'N', 'A', 'B', 'D', 'E'],
    verify: (s) => {
      assertApprox(dist(getPos(s, 'N'), getPos(s, 'A')), dist(getPos(s, 'N'), getPos(s, 'B')), 'NA ≈ NB');
      assertApprox(dist(getPos(s, 'N'), getPos(s, 'D')), dist(getPos(s, 'N'), getPos(s, 'E')), 'ND ≈ NE');
      assertPerp(s, 'O', 'N', 'D', 'E', 'ON ⊥ DE');
    },
  },
  {
    name: '[Nhóm 2 - Bài 25] ΔABC cân tại A, BD ⊥ AC, CE ⊥ AB, giao tại I, 3) AI cắt BC tại H',
    text: 'Cho tam giác ABC cân tại A, Kẻ BD vuông góc với AC, CE vuông góc với AB. BD và CE cắt nhau tại I. 1) Chứng minh ΔBDC = ΔCEB. 2) So sánh góc IBE và góc ICD. 3) AI cắt BC tại H. Chứng minh AI ⊥ BC tại H.',
    requiredPoints: ['A', 'B', 'C', 'D', 'E', 'I', 'H'],
    verify: (s) => {
      assertApprox(dist(getPos(s, 'I'), getPos(s, 'B')), dist(getPos(s, 'I'), getPos(s, 'C')), 'IB ≈ IC');
      assertApprox(dist(getPos(s, 'B'), getPos(s, 'H')), dist(getPos(s, 'C'), getPos(s, 'H')), 'BH ≈ CH');
      assertPerp(s, 'A', 'I', 'B', 'C', 'AI ⊥ BC');
    },
  },
  {
    name: '[Nhóm 2 - Bài 26] ΔABC cân tại A, AH ⊥ BC, HE ⊥ AB, HD ⊥ AC',
    text: 'Cho tam giác ABC cân tại A, Kẻ AH ⊥ BC (H ∈ BC). 1) Chứng minh ∠BAH = ∠CAH. 2) Cho AH = 3 cm, BC = 8 cm. Tính độ dài AC. 3) Kẻ HE ⊥ AB, HD ⊥ AC. Chứng minh AE = AD. 4) Chứng minh ED // BC.',
    requiredPoints: ['A', 'B', 'C', 'H', 'E', 'D'],
    verify: (s) => {
      assertApprox(dist(getPos(s, 'A'), getPos(s, 'E')), dist(getPos(s, 'A'), getPos(s, 'D')), 'AE ≈ AD');
      assertParallel(s, 'E', 'D', 'B', 'C', 'ED // BC');
    },
  },
  {
    name: '[Nhóm 2 - Bài 27] ΔABC cân tại A, AI ⊥ BC tại I, I ∈ BC, AE = AF, P = AI ∩ EF',
    text: 'Cho tam giác ABC cân tại A. Kẻ AI vuông góc với BC tại I, I ∈ BC. Lấy điểm E thuộc AB và điểm F thuộc AC sao cho AE = AF, Gọi P là giao điểm của AI và EF. Chứng minh rằng: a) BI = CI. b) ΔIEF là tam giác cân. c) EF song song với BC.',
    requiredPoints: ['A', 'B', 'C', 'I', 'E', 'F', 'P'],
    verify: (s) => {
      assertApprox(dist(getPos(s, 'B'), getPos(s, 'I')), dist(getPos(s, 'C'), getPos(s, 'I')), 'BI ≈ CI');
      assertCollinear(s, 'E', 'P', 'F', 'P ∈ EF');
      assertCollinear(s, 'A', 'P', 'I', 'P ∈ AI');
    },
  },
  {
    name: '[Nhóm 2 - Bài 28] ΔABC cân tại A, AI ⊥ BC, I ∈ BC, AE = AF, ΔIEF cân',
    text: 'Cho tam giác ABC cân tại A. Kẻ AI ⊥ BC, I ∈ BC. a) Chứng minh rằng: I là trung điểm của BC. b) Lấy điểm E thuộc AB và điểm F thuộc AC sao cho AE = AF. Chứng minh rằng: ΔIEF là tam giác cân. c) Chứng minh rằng: ΔEBI = ΔFCI.',
    requiredPoints: ['A', 'B', 'C', 'I', 'E', 'F'],
    verify: (s) => {
      assertApprox(dist(getPos(s, 'B'), getPos(s, 'I')), dist(getPos(s, 'C'), getPos(s, 'I')), 'BI ≈ CI');
      assertApprox(dist(getPos(s, 'I'), getPos(s, 'E')), dist(getPos(s, 'I'), getPos(s, 'F')), 'IE ≈ IF');
    },
  },
];

// Nhóm 3 (5 đề phức tạp)
const group3Cases: TestCase[] = [
  {
    name: '[Nhóm 3 - Đề 1] Hai góc kề bù xOy và yOz + hai tia phân giác Om, On',
    text: 'Cho hai góc kề bù xOy và yOz biết góc xOy = 120°. Vẽ hai tia phân giác Om, On lần lượt của ∠xOy và ∠yOz. Chứng minh Om ⊥ On.',
    requiredPoints: ['O', 'x', 'y', 'z', 'm', 'n'],
    verify: (s) => {
      assertCollinear(s, 'x', 'O', 'z', 'Ox và Oz đối nhau');
      assertPerp(s, 'O', 'm', 'O', 'n', 'Om ⊥ On');
    },
  },
  {
    name: '[Nhóm 3 - Đề 2] Trực tâm: đường cao MK và NH cắt nhau tại I',
    text: 'Cho tam giác MNP nhọn. Kẻ các đường cao MK và NH cắt nhau tại I. Chứng minh PI ⊥ MN.',
    requiredPoints: ['M', 'N', 'P', 'K', 'H', 'I'],
    verify: (s) => {
      assertPerp(s, 'M', 'K', 'N', 'P', 'MK ⊥ NP');
      assertPerp(s, 'N', 'H', 'M', 'P', 'NH ⊥ MP');
      assertPerp(s, 'P', 'I', 'M', 'N', 'PI ⊥ MN');
    },
  },
  {
    name: '[Nhóm 3 - Đề 3] Trọng tâm: đường trung tuyến BM và CN cắt nhau tại G',
    text: 'Cho tam giác ABC. Vẽ các đường trung tuyến BM và CN cắt nhau tại G. Chứng minh G là trọng tâm của tam giác ABC.',
    requiredPoints: ['A', 'B', 'C', 'M', 'N', 'G'],
    verify: (s) => {
      assertApprox(dist(getPos(s, 'A'), getPos(s, 'M')), dist(getPos(s, 'C'), getPos(s, 'M')), 'AM ≈ CM');
      assertApprox(dist(getPos(s, 'A'), getPos(s, 'N')), dist(getPos(s, 'B'), getPos(s, 'N')), 'AN ≈ BN');
      assertApprox(dist(getPos(s, 'B'), getPos(s, 'G')), 2 * dist(getPos(s, 'G'), getPos(s, 'M')), 'BG ≈ 2GM');
    },
  },
  {
    name: '[Nhóm 3 - Đề 4] Đường thẳng qua A song song Oy cắt Oz tại B',
    text: 'Cho góc xOz = 60°, vẽ tia Oy nằm trong góc xOz sao cho góc xOy = 30°. Trên tia Ox lấy điểm A. Qua A kẻ đường thẳng song song với Oy cắt Oz tại B.',
    requiredPoints: ['O', 'x', 'y', 'z', 'A', 'B'],
    verify: (s) => {
      assertParallel(s, 'A', 'B', 'O', 'y', 'AB // Oy');
      assertCollinear(s, 'O', 'B', 'z', 'B ∈ Oz');
    },
  },
  {
    name: '[Nhóm 3 - Đề 5] Lấy điểm M trên đường trung trực d cách I 4cm',
    text: 'Cho đoạn thẳng AB dài 6cm, I là trung điểm của AB. Vẽ đường trung trực d của đoạn thẳng AB. Trên đường thẳng d lấy điểm M sao cho IM = 4cm. Nối M với A và M với B.',
    requiredPoints: ['A', 'B', 'I', 'M'],
    verify: (s) => {
      assertApprox(dist(getPos(s, 'A'), getPos(s, 'I')), dist(getPos(s, 'B'), getPos(s, 'I')), 'AI ≈ BI');
      assertPerp(s, 'I', 'M', 'A', 'B', 'IM ⊥ AB');
      assertApprox(dist(getPos(s, 'M'), getPos(s, 'A')), dist(getPos(s, 'M'), getPos(s, 'B')), 'MA ≈ MB');
    },
  },
];

// Nhóm 4 (7 đề): 6 dạng hình học SGK Toán 7 mới nâng cấp
const group4Cases: TestCase[] = [
  {
    name: '[Nhóm 4 - Bài 10 & 32] Điểm M ngoài đường thẳng d, a // d qua M, MH ⊥ d tại H, B ∈ d',
    text: 'Cho điểm M nằm ngoài đường thẳng d. Vẽ đường thẳng a đi qua M và song song với d. Kẻ MH ⊥ d tại H, lấy điểm B trên d.',
    requiredPoints: ['M', 'H', 'B', '_pt_d_L', '_pt_d_R', '_pt_a_L', '_pt_a_R'],
    verify: (s) => {
      assertPerp(s, 'M', 'H', '_pt_d_L', '_pt_d_R', 'MH ⊥ d');
      assertParallel(s, '_pt_a_L', '_pt_a_R', '_pt_d_L', '_pt_d_R', 'a // d');
      assertCollinear(s, '_pt_a_L', 'M', '_pt_a_R', 'M ∈ a');
      assertCollinear(s, '_pt_d_L', 'H', '_pt_d_R', 'H ∈ d');
      assertCollinear(s, '_pt_d_L', 'B', '_pt_d_R', 'B ∈ d');
      if (dist(getPos(s, 'B'), getPos(s, 'H')) < 0.4) {
        throw new Error('Điểm B trùng với chân đường vuông góc H');
      }
    },
  },
  {
    name: '[Nhóm 4 - Đường thẳng a, b, c] Hai đường thẳng phân biệt a, b cùng vuông góc với c',
    text: 'Cho hai đường thẳng phân biệt a, b cùng vuông góc với đường thẳng c.',
    requiredPoints: ['_pt_a_L', '_pt_a_R', '_pt_b_L', '_pt_b_R', '_pt_c_B', '_pt_c_T'],
    verify: (s) => {
      assertPerp(s, '_pt_a_L', '_pt_a_R', '_pt_c_B', '_pt_c_T', 'a ⊥ c');
      assertPerp(s, '_pt_b_L', '_pt_b_R', '_pt_c_B', '_pt_c_T', 'b ⊥ c');
      assertParallel(s, '_pt_a_L', '_pt_a_R', '_pt_b_L', '_pt_b_R', 'a // b');
    },
  },
  {
    name: '[Nhóm 4 - Bài 12] Tia đối Cx của tia CB tạo góc ngoài tam giác ABC',
    text: 'Cho tam giác ABC và Cx là tia đối của tia CB.',
    requiredPoints: ['A', 'B', 'C', 'x'],
    verify: (s) => {
      assertCollinear(s, 'B', 'C', 'x', 'B, C, x thẳng hàng');
      const vCB = sub(getPos(s, 'B'), getPos(s, 'C'));
      const vCx = sub(getPos(s, 'x'), getPos(s, 'C'));
      if (dot(vCB, vCx) >= 0) {
        throw new Error('Tia Cx không ngược hướng với tia CB');
      }
    },
  },
  {
    name: '[Nhóm 4 - Chung cạnh] Hai tam giác vuông △ABC (tại B) và △ADC (tại D) chung cạnh huyền AC',
    text: 'Cho △ABC vuông tại B và △ADC vuông tại D.',
    requiredPoints: ['A', 'B', 'C', 'D'],
    verify: (s) => {
      assertPerp(s, 'B', 'A', 'B', 'C', 'AB ⊥ BC');
      assertPerp(s, 'D', 'A', 'D', 'C', 'AD ⊥ CD');
      const pA = getPos(s, 'A');
      const pC = getPos(s, 'C');
      const pB = getPos(s, 'B');
      const pD = getPos(s, 'D');
      if (cross(sub(pC, pA), sub(pB, pA)) * cross(sub(pC, pA), sub(pD, pA)) >= 0) {
        throw new Error('B và D phải nằm khác phía đối với cạnh chung AC');
      }
    },
  },
  {
    name: '[Nhóm 4 - 3 đường đồng quy] Ba đường trung tuyến AM, BN, CP cắt nhau tại trọng tâm G',
    text: 'Cho tam giác ABC. Vẽ ba đường trung tuyến AM, BN, CP cắt nhau tại G.',
    requiredPoints: ['A', 'B', 'C', 'M', 'N', 'P', 'G'],
    verify: (s) => {
      assertApprox(dist(getPos(s, 'B'), getPos(s, 'M')), dist(getPos(s, 'C'), getPos(s, 'M')), 'BM ≈ CM');
      assertApprox(dist(getPos(s, 'A'), getPos(s, 'N')), dist(getPos(s, 'C'), getPos(s, 'N')), 'AN ≈ CN');
      assertApprox(dist(getPos(s, 'A'), getPos(s, 'P')), dist(getPos(s, 'B'), getPos(s, 'P')), 'AP ≈ BP');
      assertCollinear(s, 'A', 'G', 'M', 'G ∈ AM');
      assertCollinear(s, 'B', 'G', 'N', 'G ∈ BN');
      assertCollinear(s, 'C', 'G', 'P', 'G ∈ CP');
    },
  },
  {
    name: '[Nhóm 4 - 3 đường đồng quy] Ba đường cao AD, BE, CF cắt nhau tại trực tâm H',
    text: 'Cho tam giác ABC nhọn. Kẻ ba đường cao AD, BE, CF cắt nhau tại H.',
    requiredPoints: ['A', 'B', 'C', 'D', 'E', 'F', 'H'],
    verify: (s) => {
      assertPerp(s, 'A', 'D', 'B', 'C', 'AD ⊥ BC');
      assertPerp(s, 'B', 'E', 'A', 'C', 'BE ⊥ AC');
      assertPerp(s, 'C', 'F', 'A', 'B', 'CF ⊥ AB');
      assertCollinear(s, 'A', 'H', 'D', 'H ∈ AD');
      assertCollinear(s, 'B', 'H', 'E', 'H ∈ BE');
      assertCollinear(s, 'C', 'H', 'F', 'H ∈ CF');
    },
  },
  {
    name: '[Nhóm 4 - Bài 33] Kiểm tra bất đẳng thức tam giác (3cm, 4cm, 8cm)',
    text: 'Vẽ tam giác ABC biết AB = 3cm, AC = 4cm, BC = 8cm.',
    requiredPoints: ['B', 'C'],
    expectValidationWarning: 'bất đẳng thức tam giác',
    verify: (s) => {
      if (s.points['A']) {
        throw new Error('Không được dựng đỉnh A giả khi vi phạm bất đẳng thức tam giác');
      }
      if (s.circles.length !== 2) {
        throw new Error(`Cần vẽ 2 cung/đường tròn minh họa không cắt nhau (thực tế: ${s.circles.length})`);
      }
    },
  },
];

const group5Cases: TestCase[] = [
  {
    name: '[Nhóm 5 - Đường thẳng vuông góc qua điểm] Qua A, B vẽ a, b ⊥ AB và lấy M ∈ a, N ∈ b sao cho AM = BN',
    text: 'Cho đoạn thẳng AB. Qua A vẽ đường thẳng a ⊥ AB, trên a lấy điểm M, qua B vẽ đường thẳng b ⊥ AB và lấy điểm N thuộc đường thẳng b sao cho AM = BN.',
    requiredPoints: ['A', 'B', 'M', 'N', '_pt_a_L', '_pt_a_R', '_pt_b_L', '_pt_b_R'],
    verify: (s) => {
      assertPerp(s, '_pt_a_L', '_pt_a_R', 'A', 'B', 'a ⊥ AB');
      assertPerp(s, '_pt_b_L', '_pt_b_R', 'A', 'B', 'b ⊥ AB');
      assertCollinear(s, '_pt_a_L', 'A', '_pt_a_R', 'A ∈ a');
      assertCollinear(s, '_pt_a_L', 'M', '_pt_a_R', 'M ∈ a');
      assertCollinear(s, '_pt_b_L', 'B', '_pt_b_R', 'B ∈ b');
      assertCollinear(s, '_pt_b_L', 'N', '_pt_b_R', 'N ∈ b');
      assertApprox(dist(getPos(s, 'A'), getPos(s, 'M')), dist(getPos(s, 'B'), getPos(s, 'N')), 'AM ≈ BN');
    },
  },
  {
    name: '[Nhóm 5 - 3 đường song song & cát tuyến] Ba đường thẳng a // b // c và cát tuyến d tạo góc 50°',
    text: 'Cho ba đường thẳng song song a, b, c. Đường thẳng d cắt a, b, c lần lượt tại A, B, C sao cho góc tạo bởi d và a bằng 50°.',
    requiredPoints: ['A', 'B', 'C', '_pt_a_L', '_pt_a_R', '_pt_b_L', '_pt_b_R', '_pt_c_L', '_pt_c_R'],
    verify: (s) => {
      assertParallel(s, '_pt_a_L', '_pt_a_R', '_pt_b_L', '_pt_b_R', 'a // b');
      assertParallel(s, '_pt_b_L', '_pt_b_R', '_pt_c_L', '_pt_c_R', 'b // c');
      assertCollinear(s, '_pt_a_L', 'A', '_pt_a_R', 'A ∈ a');
      assertCollinear(s, '_pt_b_L', 'B', '_pt_b_R', 'B ∈ b');
      assertCollinear(s, '_pt_c_L', 'C', '_pt_c_R', 'C ∈ c');
      assertCollinear(s, 'A', 'B', 'C', 'A, B, C thẳng hàng trên cát tuyến d');
      const va = sub(getPos(s, '_pt_a_R'), getPos(s, '_pt_a_L'));
      const vd = sub(getPos(s, 'A'), getPos(s, 'C'));
      const cosA = Math.abs(dot(va, vd)) / (Math.hypot(va.x, va.y) * Math.hypot(vd.x, vd.y));
      assertApprox((Math.acos(Math.min(1, cosA)) * 180) / Math.PI, 50, 'Góc tạo bởi d và a bằng 50°', 0.5);
    },
  },
  {
    name: '[Nhóm 5 - Lần lượt trên các cạnh] Trên AB, BC, CA lần lượt lấy D, E, F sao cho AD = BE = CF',
    text: 'Cho tam giác đều ABC. Trên các cạnh AB, BC, CA lần lượt lấy các điểm D, E, F sao cho AD = BE = CF.',
    requiredPoints: ['A', 'B', 'C', 'D', 'E', 'F'],
    verify: (s) => {
      assertCollinear(s, 'A', 'D', 'B', 'D ∈ AB');
      assertCollinear(s, 'B', 'E', 'C', 'E ∈ BC');
      assertCollinear(s, 'C', 'F', 'A', 'F ∈ CA');
      const dAD = dist(getPos(s, 'A'), getPos(s, 'D'));
      const dBE = dist(getPos(s, 'B'), getPos(s, 'E'));
      const dCF = dist(getPos(s, 'C'), getPos(s, 'F'));
      assertApprox(dAD, dBE, 'AD ≈ BE');
      assertApprox(dBE, dCF, 'BE ≈ CF');
    },
  },
  {
    name: '[Nhóm 5 - Hai điểm khác phía trên trung trực] Lấy C, D trên trung trực d khác phía đối với AB',
    text: 'Vẽ đường trung trực d của đoạn thẳng AB tại M. Lấy điểm C và điểm D nằm trên đường thẳng d (C, D khác M và nằm khác phía đối với AB).',
    requiredPoints: ['A', 'B', 'M', 'C', 'D'],
    verify: (s) => {
      const lineD = s.segments.find((seg) => seg.isLine && seg.lineName === 'd');
      if (!lineD) {
        throw new Error('Thiếu đường thẳng trung trực d');
      }
      assertApprox(dist(getPos(s, 'A'), getPos(s, 'M')), dist(getPos(s, 'B'), getPos(s, 'M')), 'MA ≈ MB');
      assertCollinear(s, lineD.from, 'C', lineD.to, 'C ∈ d');
      assertCollinear(s, lineD.from, 'D', lineD.to, 'D ∈ d');
      assertPerp(s, 'C', 'D', 'A', 'B', 'd ⊥ AB');
      const pA = getPos(s, 'A');
      const pB = getPos(s, 'B');
      const pC = getPos(s, 'C');
      const pD = getPos(s, 'D');
      if (cross(sub(pB, pA), sub(pC, pA)) * cross(sub(pB, pA), sub(pD, pA)) >= 0) {
        throw new Error('C và D phải nằm khác phía đối với AB');
      }
    },
  },
  {
    name: '[Nhóm 5 - Thứ tự khoảng cách trên đường thẳng] Kẻ AH ⊥ d tại H và lấy B, C ∈ d sao cho HB < HC',
    text: 'Cho điểm A nằm ngoài đường thẳng d, kẻ AH ⊥ d tại H. Trên đường thẳng d lấy hai điểm B và C sao cho HB < HC.',
    requiredPoints: ['A', 'H', 'B', 'C', '_pt_d_L', '_pt_d_R'],
    verify: (s) => {
      assertCollinear(s, '_pt_d_L', 'H', '_pt_d_R', 'H ∈ d');
      assertCollinear(s, '_pt_d_L', 'B', '_pt_d_R', 'B ∈ d');
      assertCollinear(s, '_pt_d_L', 'C', '_pt_d_R', 'C ∈ d');
      assertPerp(s, 'A', 'H', '_pt_d_L', '_pt_d_R', 'AH ⊥ d');
      const hb = dist(getPos(s, 'H'), getPos(s, 'B'));
      const hc = dist(getPos(s, 'H'), getPos(s, 'C'));
      if (!(hb + 1e-2 < hc)) {
        throw new Error(`HB (${hb.toFixed(2)}) phải nhỏ hơn HC (${hc.toFixed(2)})`);
      }
    },
  },
  {
    name: '[Nhóm 5 - Tam giác tù & 3 đường cao không tên] Góc B tù, các đường thẳng chứa 3 đường cao cắt nhau tại trực tâm H',
    text: 'Cho △ABC có góc B tù, các đường thẳng chứa ba đường cao cắt nhau tại trực tâm H.',
    requiredPoints: ['A', 'B', 'C', 'H'],
    verify: (s) => {
      const pA = getPos(s, 'A');
      const pB = getPos(s, 'B');
      const pC = getPos(s, 'C');
      if (dot(sub(pA, pB), sub(pC, pB)) >= 0) {
        throw new Error('Góc B phải là góc tù');
      }
      assertPerp(s, 'A', 'H', 'B', 'C', 'AH ⊥ BC');
      assertPerp(s, 'B', 'H', 'A', 'C', 'BH ⊥ AC');
      assertPerp(s, 'C', 'H', 'A', 'B', 'CH ⊥ AB');
    },
  },
  {
    name: '[Nhóm 5 - Chân đường đồng quy trong ngoặc (trọng tâm)] Ba đường trung tuyến AM, BN, CP (M ∈ BC, N ∈ AC, P ∈ AB)',
    text: 'Cho △ABC. Vẽ ba đường trung tuyến AM, BN, CP cắt nhau tại trọng tâm G (M ∈ BC, N ∈ AC, P ∈ AB).',
    requiredPoints: ['A', 'B', 'C', 'M', 'N', 'P', 'G'],
    verify: (s) => {
      assertCollinear(s, 'B', 'M', 'C', 'M ∈ BC');
      assertCollinear(s, 'A', 'N', 'C', 'N ∈ AC');
      assertCollinear(s, 'A', 'P', 'B', 'P ∈ AB');
      assertApprox(dist(getPos(s, 'B'), getPos(s, 'M')), dist(getPos(s, 'C'), getPos(s, 'M')), 'BM ≈ CM');
      assertApprox(dist(getPos(s, 'A'), getPos(s, 'N')), dist(getPos(s, 'C'), getPos(s, 'N')), 'AN ≈ CN');
      assertApprox(dist(getPos(s, 'A'), getPos(s, 'P')), dist(getPos(s, 'B'), getPos(s, 'P')), 'AP ≈ BP');
      assertCollinear(s, 'A', 'G', 'M', 'G ∈ AM');
      assertCollinear(s, 'B', 'G', 'N', 'G ∈ BN');
      assertCollinear(s, 'C', 'G', 'P', 'G ∈ CP');
    },
  },
  {
    name: '[Nhóm 5 - Chân đường đồng quy trong ngoặc (trực tâm)] Ba đường cao AD, BE, CF (D ∈ BC, E ∈ AC, F ∈ AB)',
    text: 'Cho △ABC nhọn. Kẻ ba đường cao AD, BE, CF cắt nhau tại trực tâm H (D ∈ BC, E ∈ AC, F ∈ AB).',
    requiredPoints: ['A', 'B', 'C', 'D', 'E', 'F', 'H'],
    verify: (s) => {
      assertCollinear(s, 'B', 'D', 'C', 'D ∈ BC');
      assertCollinear(s, 'A', 'E', 'C', 'E ∈ AC');
      assertCollinear(s, 'A', 'F', 'B', 'F ∈ AB');
      assertPerp(s, 'A', 'D', 'B', 'C', 'AD ⊥ BC');
      assertPerp(s, 'B', 'E', 'A', 'C', 'BE ⊥ AC');
      assertPerp(s, 'C', 'F', 'A', 'B', 'CF ⊥ AB');
      assertCollinear(s, 'A', 'H', 'D', 'H ∈ AD');
      assertCollinear(s, 'B', 'H', 'E', 'H ∈ BE');
      assertCollinear(s, 'C', 'H', 'F', 'H ∈ CF');
    },
  },
  {
    name: '[Nhóm 5 - Bài 26 (tam giác tù)] ∠A = 120°, AD ⊥ BC, BE ⊥ AC, CF ⊥ AB, Gọi H là giao điểm các đường thẳng chứa ba đường cao',
    text: 'Cho △ABC có ∠A = 120°. Vẽ các đường cao AD ⊥ BC (D ∈ BC), BE ⊥ AC (E thuộc đường thẳng AC) và CF ⊥ AB (F thuộc đường thẳng AB). Gọi H là giao điểm của các đường thẳng chứa ba đường cao.',
    requiredPoints: ['A', 'B', 'C', 'D', 'E', 'F', 'H'],
    verify: (s) => {
      assertPerp(s, 'A', 'D', 'B', 'C', 'AD ⊥ BC');
      assertPerp(s, 'B', 'E', 'A', 'C', 'BE ⊥ AC');
      assertPerp(s, 'C', 'F', 'A', 'B', 'CF ⊥ AB');
      assertCollinear(s, 'B', 'D', 'C', 'D ∈ BC');
      assertCollinear(s, 'A', 'E', 'C', 'E ∈ AC');
      assertCollinear(s, 'A', 'F', 'B', 'F ∈ AB');
      assertCollinear(s, 'A', 'H', 'D', 'H ∈ đường thẳng AD');
      assertCollinear(s, 'B', 'H', 'E', 'H ∈ đường thẳng BE');
      assertCollinear(s, 'C', 'H', 'F', 'H ∈ đường thẳng CF');
    },
  },
];

const allCases: TestCase[] = [...group1Cases, ...group2Cases, ...group3Cases, ...group4Cases, ...group5Cases];

let passedCount = 0;
let failedCount = 0;

console.log(`=== CHẠY BỘ KIỂM THỬ HÌNH HỌC (${allCases.length} ĐỀ) ===\n`);

for (const tc of allCases) {
  const result = runCase(tc);
  if (result.passed) {
    passedCount++;
    console.log(`PASS  ${tc.name}`);
  } else {
    failedCount++;
    console.error(`FAIL  ${tc.name}\n      -> ${result.error}`);
  }
}

console.log(`\n=== KẾT QUẢ: ${passedCount}/${allCases.length} PASS, ${failedCount} FAIL ===`);

if (failedCount > 0) {
  process.exit(1);
}
