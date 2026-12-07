// วันเวลาทั้งหมดแสดงเป็นเวลาไทย

export const ACTIVE = ['รออนุมัติ', 'อนุมัติแล้ว'];
export const STAFF_ROLES = ['เจ้าหน้าที่', 'ผู้อนุมัติ', 'ผู้ดูแลระบบ'];
/** ชื่อบทบาทที่แสดงบนหน้าเว็บ (ค่าในฐานข้อมูลยังเป็นคำเดิม) */
export const ROLE_LABEL: Record<string, string> = {
  'เจ้าหน้าที่': 'ฝ่ายกิจการนักศึกษา',
  'ผู้อนุมัติ': 'ฝ่ายกิจการนักศึกษา (อนุมัติห้องได้)',
  'ผู้ดูแลระบบ': 'หัวหน้าฝ่ายกิจการนักศึกษา',
  'อาจารย์': 'อาจารย์ผู้สอน',
};
/** อนุมัติ/ไม่อนุมัติการจองได้: ฝ่ายกิจการนักศึกษาที่มีสิทธิ์อนุมัติ และผู้ดูแลระบบ */
/** เห็นงบและโครงการทั้งหมด (คนอื่นเห็นเฉพาะที่ตัวเองดูแลหรืออยู่ในโครงการ) */
export const seesAll = (r?: string) => r === 'ผู้ดูแลระบบ';
export const ADVISOR_ROLE = 'อาจารย์ที่ดูแล';
export const canApprove = (r?: string) => r === 'ผู้อนุมัติ'; // หัวหน้าฝ่ายเห็นทุกอย่างแต่ไม่อนุมัติห้อง
export const roleLabel = (r?: string) => (r && ROLE_LABEL[r]) || r || '';
export const isStaff = (role?: string) => !!role && STAFF_ROLES.includes(role);

export const OWNER_TYPES = ['ชมรม', 'คณะ', 'สโมสรนักศึกษา', 'มหาวิทยาลัย'];
export const PROJECT_TYPES = ['จิตอาสา', 'วิชาการ', 'กีฬาและนันทนาการ', 'เวิร์กชอป', 'ประกวดนวัตกรรม', 'บันเทิง', 'ตลาด'];
export const EXPENSE_CATEGORIES = ['ค่ายานพาหนะ', 'ค่าอาหารและเครื่องดื่ม', 'ค่าประชาสัมพันธ์', 'ค่าตอบแทนทีมงาน', 'ค่าเช่าอุปกรณ์', 'ค่าเช่าสถานที่', 'อื่นๆ'];
export const VENUE_TYPES = ['ห้อง', 'พื้นที่กิจกรรม', 'ล็อกร้านค้า'];
export const EQUIPMENT_STATUS = ['พร้อมใช้งาน', 'ส่งซ่อม', 'งดใช้งาน'];
export const REQUEST_TYPES = ['ลาป่วย', 'ลากิจ', 'เช็คเวลากิจกรรม'];
export const PARTICIPANT_ROLES = ['ผู้เข้าร่วมกิจกรรม', 'อาสาสมัครผู้เข้าร่วม', 'สตาฟดำเนินงาน', 'คณะกรรมการ'];
/** ตำแหน่งที่เห็นงบและบิลของโครงการได้ (นอกจากผู้รับผิดชอบและหัวหน้าฝ่าย) */
export const MONEY_ROLES = ['คณะกรรมการ', 'อาจารย์ที่ดูแล'];

/** สีของป้ายสถานะ */
export const TAG: Record<string, string> = {
  'รออนุมัติ': 'wait', 'อนุมัติแล้ว': 'ok', 'ไม่อนุมัติ': 'no', 'ยกเลิก': 'off',
  'รอรับทราบ': 'wait', 'ขอเอกสารเพิ่ม': 'no', 'รับทราบแล้ว': 'ok',
  'ยังไม่จ่าย': 'wait', 'จ่ายแล้ว': 'ok',
  'พร้อมใช้งาน': 'ok', 'ส่งซ่อม': 'wait', 'งดใช้งาน': 'off',
};

export const iso = (date: string, hm: string) => `${date}T${hm}:00+07:00`;
export const toMin = (hm: string) => { const [h, m] = hm.split(':').map(Number); return h * 60 + m; };
export const hmOf = (m: number) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;

export function bkk(ts: string) {
  const s = new Date(ts).toLocaleString('sv-SE', { timeZone: 'Asia/Bangkok' });
  return { date: s.slice(0, 10), hm: s.slice(11, 16), min: toMin(s.slice(11, 16)) };
}
export function thaiDate(date: string) {
  return new Date(date + 'T12:00:00+07:00').toLocaleDateString('th-TH', {
    weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Bangkok',
  });
}
export function span(start: string, end: string) {
  const s = bkk(start), e = bkk(end);
  if (s.date === e.date) return `${thaiDate(s.date)} ${s.hm}–${e.hm} น.`;
  return `${thaiDate(s.date)} ${s.hm} – ${thaiDate(e.date)} ${e.hm} น.`;
}
/** ช่วงวันลา (ไม่สนเวลา) */
export function dateSpan(start: string, end: string) {
  const s = bkk(start).date, e = bkk(end).date;
  return s === e ? thaiDate(s) : `${thaiDate(s)} – ${thaiDate(e)}`;
}
export function today(offsetDays = 0) {
  return new Date(Date.now() + offsetDays * 86400000).toLocaleString('sv-SE', { timeZone: 'Asia/Bangkok' }).slice(0, 10);
}
export const money = (n: any) => Number(n || 0).toLocaleString('th-TH', { maximumFractionDigits: 2 }) + ' บาท';

export function timeOptions(from: number, to: number) {
  const out: string[] = [];
  for (let m = from; m <= to; m += 30) out.push(hmOf(m));
  return out;
}
