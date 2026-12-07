// ตรรกะของหน้าแชท: แยกประเภทคำถามด้วยคำสำคัญ แล้วดึงคำตอบจากฐานข้อมูล
// ทุกคำสั่งใช้สิทธิ์ของผู้ใช้ที่ล็อกอินอยู่ (RLS) จึงเห็นได้แค่ข้อมูลที่ตัวเองเกี่ยวข้อง
// คำถามนอกเรื่อง หรือเรื่องที่บทบาทนี้ไม่มีสิทธิ์ ระบบจะไม่ตอบ
import { sb, q } from './db';
import { withTitles } from './projects';
import { User } from './session';
import { canApprove, isStaff, money, span, iso, today, thaiDate, roleLabel } from './fmt';

export type Reply = {
  intent: string;
  text: string;
  lines?: string[];
  link?: { href: string; label: string };
  project_id?: string | null;
};

type Intent = 'งบคงเหลือ' | 'สถานะการจอง' | 'ห้องว่าง' | 'อุปกรณ์คงเหลือ' | 'สถานะใบคำร้อง' | 'เกียรติบัตร' | 'วิธีใช้งาน';

// ลำดับมีผล: เช็คเรื่องที่เฉพาะเจาะจงก่อน
const RULES: [Intent, RegExp][] = [
  ['เกียรติบัตร', /เกียรติบัตร|ใบประกาศ|certificate/i],
  ['สถานะใบคำร้อง', /ใบลา|ลาป่วย|ลากิจ|คำร้อง|เช็คเวลา|ใบรับรองแพทย์|รับทราบ/],
  ['ห้องว่าง', /(ห้อง|สถานที่|ลาน|พื้นที่).*ว่าง|ว่าง.*(ห้อง|สถานที่)/],
  ['อุปกรณ์คงเหลือ', /อุปกรณ์|ไมค์|ไมโครโฟน|ลำโพง|โปรเจก|โปรเจค|เก้าอี้|ยืม/],
  ['สถานะการจอง', /จอง|อนุมัติ/],
  ['งบคงเหลือ', /งบ|เงิน|บิล|ค่าใช้จ่าย|ใช้ไป|ใบเสร็จ/],
  ['วิธีใช้งาน', /^(สวัสดี|หวัดดี|hi|hello)|ถามอะไรได้|ทำอะไรได้|ใช้งานยังไง|วิธีใช้|ใช้ยังไง|ช่วยอะไรได้/i],
];

/** เรื่องที่แต่ละบทบาทถามได้ */
export function allowedFor(role: string): Intent[] {
  if (role === 'นักศึกษา') return ['งบคงเหลือ', 'สถานะการจอง', 'ห้องว่าง', 'อุปกรณ์คงเหลือ', 'สถานะใบคำร้อง', 'เกียรติบัตร', 'วิธีใช้งาน'];
  if (role === 'อาจารย์') return ['สถานะใบคำร้อง', 'งบคงเหลือ', 'สถานะการจอง', 'ห้องว่าง', 'อุปกรณ์คงเหลือ', 'วิธีใช้งาน'];
  if (isStaff(role)) return ['งบคงเหลือ', 'สถานะการจอง', 'ห้องว่าง', 'อุปกรณ์คงเหลือ', 'วิธีใช้งาน'];
  return ['วิธีใช้งาน'];
}

/** คำถามตัวอย่างที่แสดงเป็นปุ่มให้กด */
export function suggestionsFor(role: string): string[] {
  if (role === 'นักศึกษา') return ['งบโครงการของฉันเหลือเท่าไหร่', 'การจองของฉันอนุมัติหรือยัง', 'วันนี้ห้องไหนว่าง', 'ไมโครโฟนเหลือกี่ตัว', 'ใบลาของฉันถึงไหนแล้ว', 'ฉันมีเกียรติบัตรอะไรบ้าง'];
  if (role === 'อาจารย์') return ['มีใบคำร้องรอรับทราบกี่ใบ', 'งานที่ฉันดูแลเหลืองบเท่าไหร่', 'พรุ่งนี้ห้องไหนว่าง', 'การจองของฉันอนุมัติหรือยัง'];
  return ['มีการจองรออนุมัติกี่รายการ', 'โครงการไหนงบใกล้หมด', 'วันนี้ห้องไหนว่าง', 'อุปกรณ์เหลืออะไรบ้าง'];
}

const TOPIC_WORDS: Record<Intent, string> = {
  'งบคงเหลือ': 'งบโครงการ', 'สถานะการจอง': 'การจองห้อง', 'ห้องว่าง': 'ห้องว่าง', 'อุปกรณ์คงเหลือ': 'อุปกรณ์คงเหลือ',
  'สถานะใบคำร้อง': 'ใบลาและใบคำร้อง', 'เกียรติบัตร': 'เกียรติบัตร', 'วิธีใช้งาน': 'วิธีใช้งาน',
};

export function detect(question: string): Intent | null {
  const s = question.trim();
  for (const [intent, re] of RULES) if (re.test(s)) return intent;
  return null;
}

/** ความจำของแชท: เรื่องที่คุยค้างในหน้านี้ + โครงการล่าสุดที่ผู้ใช้คนนี้เคยถาม (จาก chat_logs ของตัวเองเท่านั้น) */
export type Memory = { lastIntent?: Intent | null; lastProject?: string | null };

// คำถามต่อเนื่อง เช่น "แล้วพรุ่งนี้ล่ะ" "โครงการ-002 ล่ะ" "อันนี้ล่ะ" ใช้เรื่องเดิมที่เพิ่งคุย
const FOLLOW = /^(แล้ว)?\s*(โครงการ\s*-?\s*\d{1,3}|พรุ่งนี้|มะรืน|วันนี้|อันนี้|อันนั้น|อันเดิม|โครงการนี้|โครงการเดิม)?\s*(ล่ะ|หละ|ละ)?\s*[?？]?$/;
const REFERS = /โครงการนี้|โครงการเดิม|อันนี้|อันนั้น|อันเดิม|ของมัน|ตัวนี้/;

export async function answer(question: string, user: User, mem: Memory = {}): Promise<Reply> {
  const text = question.trim().slice(0, 300);
  let intent = detect(text);
  if (!intent && mem.lastIntent && text.length <= 40 && FOLLOW.test(text) && /\S/.test(text.replace(/แล้ว|ล่ะ|หละ|ละ|[?？\s]/g, ''))) {
    intent = mem.lastIntent;
  }
  const allowed = allowedFor(user.role);
  const topics = allowed.filter((i) => i !== 'วิธีใช้งาน').map((i) => TOPIC_WORDS[i]).join(', ');

  if (!intent) {
    return {
      intent: 'นอกขอบเขต',
      text: `ขอโทษครับ ผมตอบได้เฉพาะเรื่องในระบบนี้ที่เกี่ยวกับคุณ คือ ${topics}`,
      lines: ['ลองกดคำถามตัวอย่างด้านล่างได้เลย'],
    };
  }
  if (!allowed.includes(intent)) {
    return {
      intent: 'ไม่มีสิทธิ์',
      text: `เรื่อง${TOPIC_WORDS[intent]}ไม่อยู่ในสิทธิ์ของ${roleLabel(user.role)} ผมตอบได้เฉพาะ ${topics}`,
    };
  }

  switch (intent) {
    case 'งบคงเหลือ': return budget(text, user, REFERS.test(text) ? mem.lastProject : null);
    case 'สถานะการจอง': return bookings(user);
    case 'ห้องว่าง': return freeRooms(text);
    case 'อุปกรณ์คงเหลือ': return equipment(text);
    case 'สถานะใบคำร้อง': return requests(user);
    case 'เกียรติบัตร': return certificates(user);
    default: return help(user, topics);
  }
}

/* ---------- แต่ละเรื่อง ---------- */

async function budget(text: string, user: User, rememberedProject?: string | null): Promise<Reply> {
  const m = text.match(/โครงการ\s*-?\s*(\d{1,3})/);
  const pid = m ? `โครงการ-${m[1].padStart(3, '0')}` : rememberedProject || null;
  let r = sb.from('v_project_budget_summary').select('project_id,project_title,total_budget,total_spent,remaining_budget');
  if (pid) r = r.eq('project_id', pid);
  const rows = await q<any[]>(r.order('remaining_budget', { ascending: true }));
  const intent = 'งบคงเหลือ';

  if (pid && rows.length === 0) {
    return { intent, text: `ไม่พบ ${pid} ในโครงการที่คุณเกี่ยวข้อง งบเปิดให้เฉพาะผู้รับผิดชอบ คณะกรรมการ อาจารย์ที่ปรึกษา และหัวหน้าฝ่าย` };
  }
  if (rows.length === 0) return { intent, text: 'คุณยังไม่มีโครงการที่เกี่ยวข้อง จึงยังไม่มีงบให้ดู' };

  const line = (p: any) => {
    const pct = Number(p.total_budget) > 0 ? Math.round((Number(p.remaining_budget) / Number(p.total_budget)) * 100) : 0;
    return `${p.project_id} ${p.project_title}: เหลือ ${money(p.remaining_budget)} จาก ${money(p.total_budget)} (${pct}%)`;
  };
  if (rows.length === 1) {
    const p = rows[0];
    return { intent, project_id: p.project_id, text: line(p), lines: [`ใช้ไปแล้ว ${money(p.total_spent)}`], link: { href: `/project/?id=${encodeURIComponent(p.project_id)}`, label: 'เปิดหน้าโครงการ' } };
  }
  const left = rows.reduce((s, p) => s + Number(p.remaining_budget || 0), 0);
  return {
    intent,
    text: `คุณเกี่ยวข้องกับ ${rows.length} โครงการ งบเหลือรวม ${money(left)} โครงการที่งบเหลือน้อยที่สุด:`,
    lines: rows.slice(0, 5).map(line),
    link: { href: '/projects/', label: 'ดูโครงการทั้งหมด' },
  };
}

async function bookings(user: User): Promise<Reply> {
  const intent = 'สถานะการจอง';
  const cols = 'booking_id,start_time,end_time,status,venues(name),users(full_name)';
  if (isStaff(user.role)) {
    const rows = await q<any[]>(sb.from('bookings').select(cols).eq('status', 'รออนุมัติ').order('start_time').limit(5));
    const { count } = await sb.from('bookings').select('booking_id', { count: 'exact', head: true }).eq('status', 'รออนุมัติ');
    if (!count) return { intent, text: 'ตอนนี้ไม่มีการจองที่รออนุมัติ' };
    return {
      intent,
      text: `มีการจองรออนุมัติ ${count} รายการ ที่ใกล้ถึงวันที่สุด:`,
      lines: rows.map((b) => `${b.venues?.name} · ${span(b.start_time, b.end_time)} · ${b.users?.full_name}`),
      link: { href: '/admin/bookings/', label: canApprove(user.role) ? 'ไปหน้าอนุมัติการจอง' : 'ดูรายการจอง' },
    };
  }
  const rows = await q<any[]>(sb.from('bookings').select(cols).eq('user_id', user.user_id).order('start_time', { ascending: false }).limit(5));
  if (rows.length === 0) return { intent, text: 'คุณยังไม่มีการจอง', link: { href: '/book/', label: 'จองสถานที่' } };
  return {
    intent,
    text: 'การจองล่าสุดของคุณ:',
    lines: rows.map((b) => `${b.venues?.name} · ${span(b.start_time, b.end_time)} · ${b.status}`),
    link: { href: '/my-bookings/', label: 'ดูการจองของฉัน' },
  };
}

async function freeRooms(text: string): Promise<Reply> {
  const intent = 'ห้องว่าง';
  const date = /มะรืน/.test(text) ? today(2) : /พรุ่งนี้/.test(text) ? today(1) : today();
  const [venues, busy] = await Promise.all([
    q<any[]>(sb.from('venues').select('venue_id,name,venue_type').eq('is_active', true).neq('venue_type', 'ล็อกร้านค้า').order('name')),
    q<any[]>(sb.rpc('fn_busy_slots', { p_from: iso(date, '00:00'), p_to: iso(date, '23:59') })),
  ]);
  const busyIds = new Set(busy.map((b) => b.venue_id));
  const free = venues.filter((v) => !busyIds.has(v.venue_id));
  const part = venues.filter((v) => busyIds.has(v.venue_id));
  return {
    intent,
    text: `${thaiDate(date)} ว่างทั้งวัน ${free.length} ห้อง มีคนจองบางช่วง ${part.length} ห้อง`,
    lines: free.slice(0, 8).map((v) => `ว่างทั้งวัน: ${v.name}`).concat(free.length > 8 ? [`และอีก ${free.length - 8} ห้อง`] : []),
    link: { href: '/book/', label: 'ดูช่วงเวลาและจองห้อง' },
  };
}

async function equipment(text: string): Promise<Reply> {
  const intent = 'อุปกรณ์คงเหลือ';
  const d = today();
  const stock = await q<any[]>(sb.rpc('fn_equipment_available_list', { p_start: iso(d, '08:00'), p_end: iso(d, '20:00') }));
  // รวมชุดที่ชื่อเดียวกัน เช่น "ไมโครโฟนไร้สาย ชุดที่ 1, 5, 9" เป็นรายการเดียว
  const groups = new Map<string, { free: number; total: number }>();
  for (const e of stock) {
    if (e.status !== 'พร้อมใช้งาน') continue;
    const name = String(e.equipment_name).replace(/\s*ชุดที่\s*\d+$/, '');
    const g = groups.get(name) || { free: 0, total: 0 };
    g.free += Number(e.available_quantity || 0); g.total += Number(e.total_quantity || 0);
    groups.set(name, g);
  }
  const keys: [RegExp, string][] = [[/ไมค์|ไมโครโฟน/, 'ไมโครโฟน'], [/ลำโพง/, 'ลำโพง'], [/โปรเจก|โปรเจค/, 'โปรเจกเตอร์'], [/เก้าอี้/, 'เก้าอี้']];
  const want = keys.find(([re]) => re.test(text))?.[1];
  let list = [...groups.entries()];
  if (want) list = list.filter(([n]) => n.includes(want));
  if (list.length === 0) return { intent, text: want ? `ไม่พบ${want}ในระบบ` : 'ยังไม่มีอุปกรณ์ที่พร้อมใช้งาน' };
  return {
    intent,
    text: `อุปกรณ์ที่ยืมได้วันนี้ (${thaiDate(d)} 08:00-20:00):`,
    lines: list.map(([n, g]) => `${n}: ว่าง ${g.free} จาก ${g.total}`),
    link: { href: '/borrow/', label: 'ไปหน้ายืมอุปกรณ์' },
  };
}

async function requests(user: User): Promise<Reply> {
  const intent = 'สถานะใบคำร้อง';
  const cols = 'request_id,request_type,status,course_code,created_at,student:users!student_requests_student_id_fkey(full_name)';
  if (user.role === 'อาจารย์') {
    const rows = await q<any[]>(sb.from('student_requests').select(cols).eq('teacher_id', user.user_id).neq('status', 'รับทราบแล้ว').order('created_at', { ascending: false }));
    const wait = rows.filter((r) => r.status === 'รอรับทราบ').length;
    const ask = rows.length - wait;
    if (rows.length === 0) return { intent, text: 'ไม่มีใบคำร้องที่ค้างอยู่', link: { href: '/requests/', label: 'ดูใบคำร้องทั้งหมด' } };
    return {
      intent,
      text: `มีใบคำร้องรอรับทราบ ${wait} ใบ และรอนักศึกษาส่งเอกสารเพิ่ม ${ask} ใบ`,
      lines: rows.slice(0, 5).map((r) => `${r.request_id} · ${r.request_type}${r.course_code ? ` ${r.course_code}` : ''} · ${r.student?.full_name} · ${r.status}`),
      link: { href: '/requests/', label: 'ไปหน้าใบคำร้อง' },
    };
  }
  const rows = await q<any[]>(sb.from('student_requests').select(cols).eq('student_id', user.user_id).order('created_at', { ascending: false }).limit(5));
  if (rows.length === 0) return { intent, text: 'คุณยังไม่มีใบคำร้อง', link: { href: '/requests/', label: 'ส่งใบคำร้อง' } };
  return {
    intent,
    text: 'ใบคำร้องล่าสุดของคุณ:',
    lines: rows.map((r) => `${r.request_id} · ${r.request_type}${r.course_code ? ` ${r.course_code}` : ''} · ${r.status}`),
    link: { href: '/requests/', label: 'ไปหน้าใบคำร้อง' },
  };
}

async function certificates(user: User): Promise<Reply> {
  const intent = 'เกียรติบัตร';
  const rows = await q<any[]>(sb.from('certificates').select('certificate_id,project_id,issued_date').eq('student_id', user.user_id).order('issued_date', { ascending: false })).then(withTitles);
  if (rows.length === 0) return { intent, text: 'คุณยังไม่มีเกียรติบัตร' };
  return {
    intent,
    text: `คุณมีเกียรติบัตร ${rows.length} ใบ`,
    lines: rows.slice(0, 5).map((c) => `${c.projects?.title || c.certificate_id}${c.issued_date ? ` · ${thaiDate(String(c.issued_date).slice(0, 10))}` : ''}`),
    link: { href: '/certificates/', label: 'ดูและดาวน์โหลดเกียรติบัตร' },
  };
}

function help(user: User, topics: string): Reply {
  return {
    intent: 'วิธีใช้งาน',
    text: `สวัสดีครับ คุณ${user.full_name} ผมตอบได้เรื่อง ${topics} โดยดูเฉพาะข้อมูลที่คุณเกี่ยวข้อง`,
    lines: ['ถามเป็นประโยคธรรมดาได้เลย หรือกดคำถามตัวอย่างด้านล่าง', 'ถ้าถามงบโครงการเดียว ใส่รหัสด้วย เช่น “งบโครงการ-001 เหลือเท่าไหร่”'],
  };
}

/** บันทึกการถามตอบลงตาราง chat_logs (บทบาทถูกกำหนดโดยฐานข้อมูล ไม่ได้มาจากเว็บ) */
export async function logChat(user: User, question: string, reply: Reply, ms: number) {
  const answerText = [reply.text, ...(reply.lines || [])].join('\n');
  const rows = await q<any[]>(sb.from('chat_logs').insert({
    user_id: user.user_id, question: question.trim().slice(0, 300), answer: answerText,
    intent: reply.intent, project_id: reply.project_id || null, response_ms: Math.max(0, Math.round(ms)),
  }).select('log_id'));
  return rows[0]?.log_id as string | undefined;
}

/** อ่านความจำระยะยาวของผู้ใช้คนนี้ จากบันทึกของตัวเองเท่านั้น (กรอง user_id ซ้ำกับ RLS) */
export async function loadMemory(user: User): Promise<{ lastProject: string | null; lastTopic: string | null; lastAt: string | null; count: number }> {
  const rows = await q<any[]>(sb.from('chat_logs').select('intent,project_id,created_at')
    .eq('user_id', user.user_id).not('intent', 'in', '("นอกขอบเขต","ไม่มีสิทธิ์","วิธีใช้งาน")')
    .order('created_at', { ascending: false }).limit(30));
  return {
    lastProject: rows.find((r) => r.project_id)?.project_id || null,
    lastTopic: rows[0]?.intent || null,
    lastAt: rows[0]?.created_at || null,
    count: rows.length,
  };
}
