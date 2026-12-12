import 'dotenv/config';
import express from 'express';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const FALLBACK_MODELS = ['gemini-4-hydrogen', 'gemini-3.5-flash-lite'];

const SYSTEM_PROMPT = `Bạn là chuyên gia Toán Hình học lớp 7 (chương trình GDPT Việt Nam) và kỹ sư biên dịch lệnh GeoGebra.
Nhiệm vụ: Phân tích đề bài Hình học lớp 7 thành danh sách các bước dựng hình tuần tự chuẩn JSON.
Ký hiệu góc theo chuẩn SGK Toán Việt Nam bằng dấu mũ trên đầu chữ cái (ví dụ: Â₁, B̂₁, B̂, Ĉ, AB̂C, xÔy).

QUY TẮC BẮT BUỘC:
1. Chỉ dùng đúng các commandType sau:
   - TRIANGLE: tam giác thường/nhọn/tù (có thể kèm độ dài 3 cạnh hoặc bất đẳng thức cạnh). params: { vertices: ["A","B","C"], kind?: "acute"|"obtuse"|"general", sideLengths?: { AB: 3, AC: 4, BC: 5 }, sideOrder?: { shorter: ["A","B"], longer: ["A","C"] } }
   - RIGHT_TRIANGLE: tam giác vuông tại đỉnh. params: { vertices: ["A","B","C"], rightAt: "A", isosceles?: boolean, angles?: { B: 60 }, sideLengths?: { AB: 3, AC: 4 }, sideOrder?: { shorter: ["A","B"], longer: ["A","C"] } }
   - ISOSCELES_TRIANGLE: tam giác cân tại đỉnh. params: { vertices: ["A","B","C"], apex: "A", angles?: { A: 50 } }
   - EQUILATERAL_TRIANGLE: tam giác đều. params: { vertices: ["A","B","C"] }
   - ANGLE_TRIANGLE: tam giác biết số đo góc. params: { vertices: ["A","B","C"], angles: { B: 55, C: 45 } }
   - SEGMENT: đoạn thẳng có hoặc không có độ dài. params: { from: "A", to: "B", lengthCm?: 6 }
   - ANGLE_DEF: dựng góc theo số đo độ hoặc góc cho trước không có số đo cụ thể (nhọn/tù/vuông/bẹt/khác góc bẹt), hoặc cặp tia đối nhau. params: { ray1: "x", vertex: "O", ray2: "y", degrees: 58, kind?: "nhọn"|"tù"|"vuông"|"bẹt", isRight?: boolean, exactLabel?: boolean } (nếu đề KHÔNG cho số đo độ cụ thể thì BẮT BUỘC đặt exactLabel: false).
   - ADJACENT_SUPPLEMENTARY_ANGLES: hai góc kề bù xOy và yOz. params: { ray1: "x", vertex: "O", sharedRay: "y", ray2: "z", deg1?: 60, exactLabel?: boolean }
   - RAY_ANGLE: dựng thêm tia mới từ đỉnh góc đã có (tia đối, tia nằm giữa, tia cùng/ngược phía tạo góc k°). params: { vertex: "O", refRay: "x", newRay: "z", degrees: 40, betweenRay?: "y", sameSideAs?: "y", oppositeSideAs?: "y", isOpposite?: boolean, isRight?: boolean, exactLabel?: boolean }
   - INTERSECTING_LINES_ANGLE: hai đường thẳng xy và zt cắt nhau tại O sao cho góc xOz = 60°. params: { line1A: "x", line1B: "y", line2A: "z", line2B: "t", origin: "O", angleRay1: "x", angleRay2: "z", degrees: 60, exactLabel?: true }
   - PARALLEL_LINES: vẽ 2 hoặc 3 đường thẳng song song a // b (// c). params: { line1: "a", line2: "b", line3?: "c" }
   - LINE_AND_POINT: vẽ đường thẳng d và điểm M nằm ngoài d. params: { lineName: "d", point?: "M" }
   - LINES_RELATION: hai đường thẳng phân biệt a, b cùng vuông góc hoặc song song với đường thẳng c. params: { line1: "a", line2?: "b", refLine: "c", relation: "perp"|"parallel" }
   - PARALLEL_RAYS: vẽ 2 hoặc 3 tia song song Ax // By. params: { p1: "A", ray1: "x", p2: "B", ray2: "y", p3?: "C", ray3?: "z", opposite?: boolean }
   - PARALLEL_RAY: kẻ tia phụ Cz song song với tia Ax (bài toán chữ M). params: { point: "C", ray: "z", parallelToP: "A", parallelToRay: "x", refP1: "A", refRay1: "x", refP2: "B", refRay2: "y", opposite?: boolean }
   - ZIGZAG_ANGLES: hai góc tạo bởi điểm gấp khúc C với hai tia song song Ax // By (xÂC = 40°, yB̂C = 50°). params: { bendPoint: "C", p1: "A", ray1: "x", deg1: 40, label1: "xÂC", p2: "B", ray2: "y", deg2: 50, label2: "yB̂C" }
   - TRANSVERSAL: kẻ cát tuyến d cắt a, b (, c) lần lượt tại A, B (, C). params: { line1: "a", line2: "b", line3?: "c", transversal: "d", p1: "A", p2: "B", p3?: "C" }
   - ANGLE_MARK: đánh dấu số đo góc trên cát tuyến (so le trong / đồng vị / kề bù) hoặc trên đỉnh tam giác. params: { p1: "A", p2: "B", angleLabel: "Â₁", partnerLabel: "B̂₁", relation: "so_le_trong"|"dong_vi"|"trong_cung_phia", degrees: 65, showSupplementary?: true }
   - PARALLEL_TRANSVERSAL: gộp đường thẳng song song + cát tuyến + góc. params: { line1: "a", line2: "b", line3?: "c", transversal: "d", p1: "A", p2: "B", p3?: "C", angleLabel?: "Â₁", partnerLabel?: "B̂₁", degrees: 65 }
   - MIDPOINT: trung điểm M của đoạn BC. params: { point: "M", p1: "B", p2: "C" }
   - MEDIAN: đường trung tuyến AM của tam giác. params: { vertex: "A", point: "M", p1: "B", p2: "C" }
   - ANGLE_BISECTOR: tia phân giác của góc (cắt cạnh đối diện tại điểm mới, hoặc lấy điểm N nằm trên tia phân giác với isPointOnBisector: true). params: { point: "D", ray1: "B", vertex: "A", ray2: "C", cutP1?: "B", cutP2?: "C", isPointOnBisector?: boolean }
   - BISECTOR_INTERSECTION: hai tia phân giác của 2 góc cắt nhau tại điểm I. params: { point: "I", ray1a: "x", vertex1: "A", ray1b: "B", ray2a: "y", vertex2: "B", ray2b: "A" }
   - PERPENDICULAR: kẻ đường vuông góc (hoặc đường thẳng chữ thường a, b ⊥ cạnh/đường thẳng) từ điểm đến cạnh/đường thẳng. params: { foot: "H", from: "A", lineP1: "B", lineP2: "C", lineName?: string, placeFromOnLine?: boolean, cutP1?: string, cutP2?: string, foot2?: string, cut2P1?: string, cut2P2?: string }
   - PERPENDICULAR_BISECTOR: đường trung trực của đoạn thẳng. params: { lineName: "d", p1: "A", p2: "B", cutP1?: string, cutP2?: string, intersectPoint?: string, cut2P1?: string, cut2P2?: string, intersectPoint2?: string }
   - PERP_BISECTOR_INTERSECTION: giao điểm O của hai đường trung trực (tâm ngoại tiếp). params: { point: "O", seg1P1: "A", seg1P2: "B", seg2P1: "A", seg2P2: "C" }
   - PARALLEL_THROUGH: qua 1 điểm kẻ đường thẳng song song với cạnh (có thể cắt 1 hoặc 2 cạnh khác). params: { point: "E", through: "M", parallelP1: "B", parallelP2: "C", lineName?: string, cutP1?: "A", cutP2?: "C", point2?: "D", cut2P1?: "A", cut2P2?: "B" }
   - INTERSECTION: giao điểm của 2 đường/đoạn thẳng. params: { point: "O", line1P1: "A", line1P2: "B", line2P1: "C", line2P2: "D" }
   - EXTERNAL_TRIANGLE: dựng về phía ngoài (hoặc trong) △ABC tam giác đều hoặc tam giác vuông cân trên một cạnh (ví dụ △ABD trên cạnh AB). params: { baseP1: "A", baseP2: "B", newPoint: "D", refOpposite: "C", outward: true, kind: "equilateral"|"right_isosceles", rightAt?: "A"|"B"|"D" }
   - POINT_ON_LINE_DISTANCE: lấy điểm trên đường thẳng chữ thường (d, a, b) theo khoảng cách, độ dài bằng đoạn khác hoặc điều kiện thứ tự (HB < HC). params: { point: "M", lineName: "d", anchorPoint?: "H", equalP1?: "A", equalP2?: "M", lengthCm?: 4, isFreeOnLine?: boolean, distanceOrder?: "shorter"|"longer", sideHint?: "positive"|"negative" }
   - POINT_ON_SEGMENT_EQUAL: trên cạnh/tia lấy điểm bằng đoạn cho trước, tỉ số (ví dụ AC = 2AB -> mult: 2) hoặc độ dài cm. params: { point: "E", start: "B", end: "C", equalP1?: "B", equalP2?: "A", lengthCm?: 2, mult?: number }
   - POINT_ON_SEGMENT: lấy 1 điểm bất kỳ thuộc cạnh/đoạn thẳng. params: { point: "M", start: "B", end: "C", ratio?: 0.38 }
   - INTERIOR_POINT: lấy điểm nằm trong tam giác. params: { point: "O", vertices: ["A","B","C"] }
   - OPPOSITE_RAY_EQUAL: trên tia đối của tia MA lấy điểm D (tự do với isFreeOnRay: true, hoặc bằng đoạn MD = MA / tỉ số mult / độ dài cm). Với 2 tia đối (ví dụ "Trên tia đối của tia BC và CB lấy Q và R sao cho BQ = CR"), tách thành 2 bước: bước 1 lấy Q với isFreeOnRay: true, bước 2 lấy R với equalP1: "B", equalP2: "Q". params: { point: "D", origin: "M", ref: "A", isFreeOnRay?: boolean, equalP1?: "M", equalP2?: "A", lengthCm?: number, mult?: number }
   - CIRCLE: đường tròn tâm O bán kính R hoặc đi qua điểm. params: { center: "O", radiusCm?: 3, throughPoint?: "A" }
   - CONNECT: nối 2 điểm hoặc kẻ 1 tia. params: { from: "A", to: "M", isRay?: boolean }
   - CONCLUSION: câu yêu cầu Chứng minh / Chứng tỏ / Tính / So sánh / Câu hỏi phân loại (ví dụ "Tam giác OAB là tam giác gì? Vì sao?"). params: { goals: ["..."], partLabel?: "a"|"b"|"c" }
2. Tách câu ghép chứa 2 thao tác dựng hình thành 2 bước riêng biệt (ví dụ "Kẻ MH ⊥ AB tại H, MK ⊥ AC tại K" -> 2 bước PERPENDICULAR).
3. Viết geogebraCode ngắn gọn, rõ ràng kiểu GeoGebra Việt hóa, ví dụ: TamGiacCan(A, B, C, canTai=A), SongSong(a, b), CatTuyen(c, a, b, A, B), TrungDiem(M, B, C), VuongGoc(H, M, A, B), KetLuan("...").
4. Viết pedagogicalNote súc tích (1-2 câu) giải thích cách dựng bằng thước/compa/êke cho học sinh lớp 7.
5. Cung cấp gtItem (ngắn gọn dạng ký hiệu Toán 7 có dấu mũ góc như Â₁, B̂₁, AB̂C) cho các bước giả thiết và klItems (mảng chuỗi) cho bước CONCLUSION.
6. Cung cấp mảng quizzes gồm 2-4 câu trắc nghiệm nhanh dựa chính xác trên giả thiết đề bài.
7. ĐẶC BIỆT QUAN TRỌNG với bài toán chia nhiều ý a), b), c), d)...: Nếu trong ý b), c), d) có thêm giả thiết dựng hình bổ sung (ví dụ: "b) Lấy điểm E thuộc AB và điểm F thuộc AC sao cho AE = AF. Chứng minh △IEF cân", hoặc "c) Gọi K là giao điểm của BE và CF. Chứng minh..."), BẮT BUỘC phải tách các câu giả thiết bổ sung đó thành các bước dựng hình riêng biệt (POINT_ON_SEGMENT, POINT_ON_SEGMENT_EQUAL, PERPENDICULAR, INTERSECTION, PARALLEL_THROUGH...) đặt TRƯỚC bước CONCLUSION của ý đó, tuyệt đối KHÔNG gộp giả thiết vẽ hình vào CONCLUSION. Với CONCLUSION của ý a/b/c, có thể thêm partLabel: "a"|"b"|"c" vào params.`;

const RESPONSE_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    steps: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          originalSentence: { type: Type.STRING },
          commandType: { type: Type.STRING },
          geogebraCode: { type: Type.STRING },
          paramsJson: {
            type: Type.STRING,
            description: 'Chuỗi JSON hợp lệ chứa object params cho lệnh dựng hình tương ứng',
          },
          pedagogicalNote: { type: Type.STRING },
          gtItem: { type: Type.STRING },
          klItems: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
          },
        },
        required: ['originalSentence', 'commandType', 'geogebraCode', 'paramsJson', 'pedagogicalNote'],
      },
    },
    quizzes: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          stepIndex: { type: Type.INTEGER },
          question: { type: Type.STRING },
          options: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
          },
          correctIndex: { type: Type.INTEGER },
          explanation: { type: Type.STRING },
        },
        required: ['stepIndex', 'question', 'options', 'correctIndex', 'explanation'],
      },
    },
  },
  required: ['steps'],
};

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      geminiConfigured: Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY.trim().length > 0),
    });
  });

  app.post('/api/parse-geometry', async (req, res) => {
    const problemText = typeof req.body?.problemText === 'string' ? req.body.problemText.trim() : '';
    if (!problemText) {
      res.status(400).json({ error: 'Vui lòng nhập đề bài Hình học trước khi phân tích.' });
      return;
    }
    if (problemText.length > 4000) {
      res.status(400).json({ error: 'Đề bài quá dài (tối đa 4000 ký tự).' });
      return;
    }

    const apiKey = process.env.GEMINI_API_KEY?.trim();
    if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
      res.status(503).json({
        error: 'Chưa cấu hình GEMINI_API_KEY trong Settings > Secrets của ứng dụng.',
        attemptedModels: [],
      });
      return;
    }

    const ai = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });

    const errors: string[] = [];

    for (const modelName of FALLBACK_MODELS) {
      for (let attempt = 0; attempt < 2; attempt++) {
        try {
          const response = await ai.models.generateContent({
            model: modelName,
            contents: `Hãy phân tích đề bài Hình học lớp 7 sau thành các bước dựng hình JSON:\n\n${problemText}`,
            config: {
              systemInstruction: SYSTEM_PROMPT,
              responseMimeType: 'application/json',
              responseSchema: RESPONSE_SCHEMA,
              ...(modelName === 'gemini-4-hydrogen'
                ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } }
                : {}),
            },
          });

          const rawText = (response.text ?? '').trim();
          if (!rawText) {
            errors.push(`${modelName}: Phản hồi rỗng`);
            break;
          }

          const parsed = JSON.parse(rawText);
          if (!Array.isArray(parsed.steps) || parsed.steps.length === 0) {
            errors.push(`${modelName}: Không trích xuất được bước dựng hình`);
            break;
          }

          const steps = parsed.steps.map((s: any, idx: number) => {
            let params: Record<string, any> = {};
            try {
              params = typeof s.paramsJson === 'string' ? JSON.parse(s.paramsJson) : s.params || {};
            } catch {
              params = {};
            }
            return {
              id: `ai-step-${idx + 1}`,
              index: idx + 1,
              originalSentence: String(s.originalSentence || '').trim(),
              commandType: String(s.commandType || 'CONNECT').trim(),
              geogebraCode: String(s.geogebraCode || '').trim(),
              params,
              pedagogicalNote: String(s.pedagogicalNote || '').trim(),
              gtItem: s.gtItem ? String(s.gtItem).trim() : undefined,
              klItems: Array.isArray(s.klItems) ? s.klItems.map(String).filter(Boolean) : undefined,
            };
          });

          const quizzes = Array.isArray(parsed.quizzes)
            ? parsed.quizzes
                .filter(
                  (q: any) =>
                    q &&
                    typeof q.question === 'string' &&
                    Array.isArray(q.options) &&
                    q.options.length >= 2 &&
                    typeof q.correctIndex === 'number'
                )
                .map((q: any, idx: number) => ({
                  id: `ai-quiz-${idx + 1}`,
                  stepIndex: Number(q.stepIndex) || 1,
                  question: q.question,
                  options: q.options.map(String),
                  correctIndex: Math.max(0, Math.min(q.options.length - 1, Number(q.correctIndex) || 0)),
                  explanation: String(q.explanation || ''),
                }))
            : [];

          res.json({
            steps,
            quizzes,
            modelUsed: modelName,
          });
          return;
        } catch (err: any) {
          const msg = err?.message || String(err);
          const isTransient = /503|high demand|overloaded|unavailable/i.test(msg);
          if (isTransient && attempt === 0) {
            await new Promise((r) => setTimeout(r, 700));
            continue;
          }
          const shortReason = isTransient
            ? 'máy chủ Google AI đang quá tải tạm thời (503)'
            : /429|RESOURCE_EXHAUSTED/i.test(msg)
            ? 'vượt hạn mức lượt gọi API (429)'
            : /403|PERMISSION_DENIED|API_KEY_INVALID/i.test(msg)
            ? 'khóa API chưa hợp lệ hoặc thiếu quyền (403)'
            : msg.slice(0, 120);
          errors.push(`${modelName}: ${shortReason}`);
          break;
        }
      }
    }

    res.status(503).json({
      error: errors[0]?.includes('503')
        ? 'Máy chủ Gemini AI đang quá tải tạm thời (503), vui lòng thử lại sau ít phút'
        : `Không thể gọi Gemini API (${errors.join(' | ')})`,
      attemptedModels: FALLBACK_MODELS,
    });
  });

  const httpServer = http.createServer(app);

  if (process.env.NODE_ENV === 'production') {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const hmrDisabled = process.env.DISABLE_HMR === 'true';
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: !hmrDisabled,
        ws: { server: httpServer },
        watch: hmrDisabled ? null : undefined,
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`Hỗ Trợ Hình Học 7A9 server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
