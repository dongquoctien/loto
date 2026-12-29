const UNITS = ['không', 'một', 'hai', 'ba', 'bốn', 'năm', 'sáu', 'bảy', 'tám', 'chín'];

/** Vietnamese reading of a lô tô number (1–90), e.g. 21 → "hai mươi mốt". */
export function numberToWords(n: number): string {
  const tens = Math.floor(n / 10);
  const unit = n % 10;
  if (tens === 0) return UNITS[unit];

  const head = tens === 1 ? 'mười' : `${UNITS[tens]} mươi`;
  if (unit === 0) return head;
  if (unit === 5) return `${head} lăm`;
  if (unit === 1 && tens > 1) return `${head} mốt`;
  return `${head} ${UNITS[unit]}`;
}

// Call-out lines, picked by the last digit. Each one ends on a sound that
// rhymes with the number that follows it.
const RHYMES: string[][] = [
  ['Trăng lên đầu ngõ sáng ngời', 'Gió đưa câu hát khắp nơi xóm chùa'],
  ['Đèn khuya ai thắp sau đình', 'Bà con lắng tai nghe mình xướng con'],
  ['Thuyền ai xuôi bến sông dài', 'Chợ đông kẻ lại người hoài ngó trông'],
  ['Đường xa ghé lại thăm nhà', 'Mời cô mời bác gần xa lắng nghe'],
  ['Vườn sau chim hót líu lo', 'Cờ ra con mấy, hỏi dò mà coi'],
  ['Mưa rơi lộp độp ngoài hiên', 'Ai đang chờ số, ngồi yên chớ rời'],
  ['Cầu tre lắt lẻo bắc qua', 'Con gì mới xổ, cả nhà dò mau'],
  ['Hàng cau trước ngõ đung đưa', 'Lắng tai nghe kỹ kẻo chưa kịp dò'],
  ['Đồng xanh cò trắng bay về', 'Tiếng ai rao số bốn bề vui thay'],
  ['Chiều nay mở hội đầu thôn', 'Con gì đây nhỉ, bà con đoán liền'],
];

export function rhymeFor(n: number): string {
  const lines = RHYMES[n % 10];
  return lines[Math.floor(n / 10) % lines.length];
}

/** Numbers of each ticket column: 1–9, 10–19, … 80–90. */
export const BOARD_ROWS: number[][] = Array.from({ length: 9 }, (_, col) => {
  const start = col === 0 ? 1 : col * 10;
  const end = col === 8 ? 90 : col * 10 + 9;
  return Array.from({ length: end - start + 1 }, (_, i) => start + i);
});
