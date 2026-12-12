import React, { useEffect } from 'react';
import { BookOpen, CheckCircle2, HelpCircle, Layers, Lightbulb, MousePointerClick, X } from 'lucide-react';
import { soundEngine } from '../utils/sound';

interface UserGuideModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const UserGuideModal: React.FC<UserGuideModalProps> = ({ isOpen, onClose }) => {
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        soundEngine.playClick();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleClose = () => {
    soundEngine.playClick();
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-[2px] p-3 sm:p-4"
      onClick={handleClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="user-guide-title"
    >
      <div
        className="w-full max-w-2xl bg-white border border-slate-200 rounded-2xl shadow-xl overflow-hidden flex flex-col max-h-[90vh]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="shrink-0 px-4 py-3 sm:px-5 sm:py-3.5 border-b border-slate-200 bg-sky-50/60 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-sky-600 text-white flex items-center justify-center shrink-0">
              <HelpCircle className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2 id="user-guide-title" className="text-sm sm:text-base font-bold text-slate-900 truncate">
                Hướng dẫn sử dụng GeoSmart 7A9
              </h2>
              <p className="text-xs text-slate-600 truncate">
                Vẽ và học Hình học lớp 7 trực quan theo từng bước
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleClose}
            aria-label="Đóng hướng dẫn"
            className="min-w-[36px] min-h-[36px] rounded-lg border border-slate-200 bg-white text-slate-600 hover:text-slate-900 hover:bg-slate-100 inline-flex items-center justify-center transition-colors shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="max-h-[82vh] overflow-y-auto px-4 py-3.5 sm:px-5 sm:py-4 space-y-3 text-xs sm:text-[13px] leading-relaxed text-slate-700">
          {/* Bước 1 */}
          <section className="rounded-xl border border-slate-200 bg-slate-50/50 p-3 sm:p-3.5 space-y-1.5">
            <div className="flex items-center gap-2 text-slate-900 font-semibold text-sm">
              <span className="w-6 h-6 rounded-md bg-sky-100 text-sky-700 inline-flex items-center justify-center shrink-0">
                <BookOpen className="w-3.5 h-3.5" />
              </span>
              <h3>Bước 1 – Nhập hoặc chọn đề bài</h3>
            </div>
            <ul className="space-y-1 pl-8 list-disc marker:text-sky-600">
              <li>
                Chọn nhanh trong danh sách đề mẫu, tự gõ/dán đề, hoặc bấm nút{' '}
                <strong className="text-slate-900">Đọc</strong> để đọc đề bằng giọng nói (nói{' '}
                <em className="text-slate-900">“chấm”</em> để ngắt câu).
              </li>
              <li>
                Dùng <strong className="text-slate-900">Bàn phím ký hiệu</strong> (
                <code className="font-mono text-sky-800 bg-sky-50 px-1 rounded">△ ∠ ⊥ // ∈ ∉ ° &lt; &gt;</code>) và{' '}
                <strong className="text-slate-900">Chèn mẫu câu</strong> để nhập nhanh.
              </li>
            </ul>
          </section>

          {/* Bước 2 */}
          <section className="rounded-xl border border-slate-200 bg-slate-50/50 p-3 sm:p-3.5 space-y-1.5">
            <div className="flex items-center gap-2 text-slate-900 font-semibold text-sm">
              <span className="w-6 h-6 rounded-md bg-sky-100 text-sky-700 inline-flex items-center justify-center shrink-0">
                <Layers className="w-3.5 h-3.5" />
              </span>
              <h3>Bước 2 – Xem vẽ hình từng bước &amp; Chú thích</h3>
            </div>
            <ul className="space-y-1 pl-8 list-disc marker:text-sky-600">
              <li>
                Bấm <strong className="text-slate-900">Phân tích &amp; Vẽ hình</strong>, sau đó chọn từng bước{' '}
                <strong className="text-slate-900">B1, B2, ... KL</strong> hoặc bấm{' '}
                <strong className="text-slate-900">Lùi / Bước tiếp / Tự động</strong> (trên máy tính có thể dùng phím{' '}
                <code className="font-mono text-slate-800 bg-white border border-slate-200 px-1 rounded">←</code>,{' '}
                <code className="font-mono text-slate-800 bg-white border border-slate-200 px-1 rounded">→</code>,{' '}
                <code className="font-mono text-slate-800 bg-white border border-slate-200 px-1 rounded">Space</code>).
              </li>
              <li>
                Đọc khung <strong className="text-slate-900">Chú thích</strong> để hiểu vì sao vẽ nét đó.
              </li>
            </ul>
          </section>

          {/* Bước 3 */}
          <section className="rounded-xl border border-slate-200 bg-slate-50/50 p-3 sm:p-3.5 space-y-2">
            <div className="flex items-center gap-2 text-slate-900 font-semibold text-sm">
              <span className="w-6 h-6 rounded-md bg-sky-100 text-sky-700 inline-flex items-center justify-center shrink-0">
                <MousePointerClick className="w-3.5 h-3.5" />
              </span>
              <h3>Bước 3 – Tương tác trên hình vẽ &amp; Quy ước màu sắc</h3>
            </div>
            <ul className="space-y-1.5 pl-8 list-disc marker:text-sky-600">
              <li>
                Kéo <strong className="text-sky-700">đỉnh màu xanh</strong> để thay đổi hình dạng mà vẫn giữ nguyên tính chất hình học; kéo nền để di chuyển, dùng nút{' '}
                <strong className="text-slate-900">+ / - / Đặt lại</strong> để thu phóng.
              </li>
              <li>
                <span>Quy ước màu trên hình:</span>
                <div className="mt-1.5 grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-xs">
                  <div className="flex items-center gap-2 bg-white border border-slate-200 rounded-lg px-2.5 py-1.5">
                    <span className="w-4 h-1 rounded-full bg-orange-600 shrink-0" />
                    <span>
                      <strong className="text-orange-700">Nét cam:</strong> bước đang chọn
                    </span>
                  </div>
                  <div className="flex items-center gap-2 bg-white border border-slate-200 rounded-lg px-2.5 py-1.5">
                    <span className="w-4 h-0.5 border-t-2 border-dashed border-pink-600 shrink-0" />
                    <span>
                      <strong className="text-pink-700">Hồng nét đứt:</strong> cần chứng minh/tính
                    </span>
                  </div>
                  <div className="flex items-center gap-2 bg-white border border-slate-200 rounded-lg px-2.5 py-1.5">
                    <span className="w-3 h-3 border-t-2 border-r-2 border-red-600 shrink-0" />
                    <span>
                      <strong className="text-red-700">Vuông đỏ:</strong> góc vuông 90°
                    </span>
                  </div>
                  <div className="flex items-center gap-2 bg-white border border-slate-200 rounded-lg px-2.5 py-1.5">
                    <span className="w-3.5 h-1 rounded-full bg-violet-600 shrink-0" />
                    <span>
                      <strong className="text-violet-700">Vạch tím:</strong> đoạn/góc bằng nhau
                    </span>
                  </div>
                </div>
              </li>
            </ul>
          </section>

          {/* Bước 4 */}
          <section className="rounded-xl border border-slate-200 bg-slate-50/50 p-3 sm:p-3.5 space-y-1.5">
            <div className="flex items-center gap-2 text-slate-900 font-semibold text-sm">
              <span className="w-6 h-6 rounded-md bg-sky-100 text-sky-700 inline-flex items-center justify-center shrink-0">
                <CheckCircle2 className="w-3.5 h-3.5" />
              </span>
              <h3>Bước 4 – Ôn tập với GT–KL và Kiểm tra</h3>
            </div>
            <p className="pl-8">
              Mở tab <strong className="text-slate-900">GT–KL</strong> để xem tóm tắt Giả thiết – Kết luận; mở tab{' '}
              <strong className="text-slate-900">Kiểm tra</strong> để làm câu hỏi trắc nghiệm củng cố.
            </p>
          </section>

          {/* Mẹo nhỏ */}
          <section className="rounded-xl border border-amber-200 bg-amber-50/70 p-3 sm:p-3.5 space-y-1 text-amber-950">
            <div className="flex items-center gap-2 font-semibold text-sm text-amber-900">
              <Lightbulb className="w-4 h-4 text-amber-600 shrink-0" />
              <h3>Mẹo nhỏ khi tự nhập đề</h3>
            </div>
            <p className="pl-6">
              Ngắt từng ý bằng dấu chấm <code className="font-mono font-bold px-1 bg-white/80 rounded">.</code> rõ ràng và ghi rõ tên điểm mới (ví dụ:{' '}
              <em>“Kẻ AH ⊥ BC tại H”</em>, <em>“Vẽ tia phân giác AD của ∠BAC (D ∈ BC)”</em>). Nếu máy báo chưa hiểu một cụm nào đó, hãy tách thành câu đơn ngắn hơn.
            </p>
          </section>
        </div>

        {/* Footer */}
        <div className="shrink-0 px-4 py-3 sm:px-5 border-t border-slate-200 bg-slate-50 flex justify-end">
          <button
            type="button"
            onClick={handleClose}
            className="w-full sm:w-auto min-h-[42px] px-5 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-sm font-semibold transition-colors touch-manipulation"
          >
            Đã hiểu, bắt đầu học!
          </button>
        </div>
      </div>
    </div>
  );
};
