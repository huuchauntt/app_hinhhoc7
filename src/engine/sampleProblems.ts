export interface SampleProblem {
  id: string;
  title: string;
  topic: string;
  text: string;
}

export const SAMPLE_PROBLEMS: SampleProblem[] = [
  {
    id: 'tam-giac-can-trung-diem',
    title: 'Tam giác cân & Đường vuông góc',
    topic: 'Tam giác cân',
    text: 'Cho △ABC cân tại A. Gọi M là trung điểm của cạnh BC. Kẻ MH ⊥ AB tại H, MK ⊥ AC tại K. Nối A với M. Chứng minh △ABM = △ACM và MH = MK.',
  },
  {
    id: 'song-song-cat-tuyen',
    title: 'Hai đường thẳng song song & Cát tuyến',
    topic: 'Góc so le trong & Kề bù',
    text: 'Cho hai đường thẳng song song a và b. Đường thẳng c cắt a tại A và cắt b tại B. Biết Â₁ = 65° (góc so le trong với B̂₁). Tính số đo B̂₁ và góc kề bù với B̂₁.',
  },
  {
    id: 'tam-giac-vuong-phan-giac',
    title: 'Tam giác vuông & Tia phân giác',
    topic: 'Tam giác bằng nhau',
    text: 'Cho △ABC vuông tại A. Vẽ tia phân giác BD của AB̂C (D ∈ AC). Kẻ DE ⊥ BC tại E. Nối A và E. Chứng minh BA = BE và BD là đường trung trực của AE.',
  },
  {
    id: 'tia-doi-song-song',
    title: 'Trung điểm, Tia đối & Song song',
    topic: 'Hai đường thẳng song song',
    text: 'Cho △ABC nhọn. Gọi M là trung điểm của đoạn thẳng BC. Trên tia đối của tia MA lấy điểm D sao cho MD = MA. Nối B với D và C với D. Chứng minh △ABM = △DCM, AB // CD và BD = AC.',
  },
  {
    id: 'tam-giac-goc-phan-giac-song-song',
    title: 'Tổng 3 góc, Phân giác & Song song',
    topic: 'Tổng ba góc & Song song',
    text: 'Cho △ABC có B̂ = 60°, Ĉ = 40°. Vẽ tia phân giác AD của BÂC (D ∈ BC). Qua D kẻ đường thẳng song song với AB cắt AC tại E. Tính số đo BÂC, BÂD và AD̂E.',
  },
  {
    id: 'trung-truc-duong-tron-ngoai-tiep',
    title: 'Đường trung trực & Đường tròn ngoại tiếp',
    topic: 'Ba đường trung trực',
    text: 'Cho △ABC nhọn (AB < AC). Đường trung trực của AB và đường trung trực của AC cắt nhau tại O. Vẽ đường tròn tâm O bán kính OA. Chứng minh OA = OB = OC và đường tròn (O; OA) đi qua ba đỉnh A, B, C.',
  },
  {
    id: 'mau-latex',
    title: 'Đề chứa mã LaTeX (Thử chuẩn hóa)',
    topic: 'Chuẩn hóa LaTeX',
    text: 'Cho \\(\\triangle ABC\\) vuông tại \\(A\\) có \\(\\widehat{B} = 60^\\circ\\). Gọi \\(M\\) là trung điểm của \\(BC\\). Trên tia đối của tia \\(MA\\) lấy điểm \\(D\\) sao cho \\(MD = MA\\). Nối \\(C\\) với \\(D\\). Chứng minh \\(\\triangle ABM = \\triangle DCM\\), \\(AB \\parallel CD\\), \\(CD \\perp AC\\) và tính \\(\\widehat{ACB}\\).',
  },
];

export const MATH_KEYBOARD_KEYS: { label: string; insert: string; title: string; combinePrev?: boolean }[] = [
  { label: '△', insert: '△', title: 'Tam giác' },
  { label: '◌̂', insert: '\u0302', title: 'Gắn dấu mũ góc lên chữ cái vừa gõ (ví dụ: B + ◌̂ → B̂)', combinePrev: true },
  { label: 'Â', insert: 'Â', title: 'Góc A (Â)' },
  { label: 'B̂', insert: 'B̂', title: 'Góc B (B̂)' },
  { label: 'Ĉ', insert: 'Ĉ', title: 'Góc C (Ĉ)' },
  { label: '°', insert: '°', title: 'Độ' },
  { label: '⊥', insert: ' ⊥ ', title: 'Vuông góc' },
  { label: '//', insert: ' // ', title: 'Song song' },
  { label: '∈', insert: ' ∈ ', title: 'Thuộc' },
  { label: '∩', insert: ' ∩ ', title: 'Giao điểm' },
  { label: '=', insert: ' = ', title: 'Bằng' },
  { label: '≠', insert: ' ≠ ', title: 'Khác' },
  { label: '⇒', insert: ' ⇒ ', title: 'Suy ra' },
  { label: '₁', insert: '₁', title: 'Chỉ số dưới 1' },
  { label: '₂', insert: '₂', title: 'Chỉ số dưới 2' },
  { label: 'cm', insert: 'cm', title: 'Xăng-ti-mét' },
];

export const QUICK_TEMPLATES: { label: string; text: string }[] = [
  { label: '△ vuông', text: 'Cho △ABC vuông tại A.' },
  { label: '△ cân', text: 'Cho △ABC cân tại A.' },
  { label: 'a // b', text: 'Cho hai đường thẳng song song a và b. Đường thẳng c cắt a tại A và cắt b tại B. Biết Â₁ = 65° (góc so le trong với B̂₁).' },
  { label: 'Trung điểm', text: 'Gọi M là trung điểm của cạnh BC.' },
  { label: 'Phân giác', text: 'Vẽ tia phân giác AD của BÂC (D ∈ BC).' },
  { label: 'Vuông góc', text: 'Kẻ AH ⊥ BC tại H.' },
  { label: 'Trung trực', text: 'Vẽ đường trung trực d của đoạn thẳng AB.' },
  { label: 'Song song', text: 'Qua M kẻ đường thẳng song song với BC cắt AC tại E.' },
  { label: 'Tia đối', text: 'Trên tia đối của tia MA lấy điểm D sao cho MD = MA.' },
  { label: 'Giao điểm', text: 'Gọi O là giao điểm của BD và CE.' },
  { label: 'Kết luận', text: 'Chứng minh △ABM = △ACM.' },
];
