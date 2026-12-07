// โครงการที่ผู้ใช้เป็น "ทีมบริหาร" เท่านั้น: ผู้รับผิดชอบ, คณะกรรมการ, อาจารย์ที่ดูแล
// สตาฟ อาสาสมัคร ผู้เข้าร่วม ไม่เห็นโครงการ (ฐานข้อมูลบังคับด้วย RLS อีกชั้น)
// หัวหน้าฝ่ายกิจการนักศึกษาเห็นทุกโครงการ เพราะดูแลงบทั้งหมด
// หมายเหตุ: อาจารย์อ่านชื่อโครงการจากใบเช็คเวลากิจกรรมได้ (ไว้ตรวจใบคำร้อง) แต่จะไม่ถูกนับเป็นโครงการของอาจารย์
import { sb, q } from './db';
import { seesAll, MONEY_ROLES } from './fmt';

export async function relatedProjects(user: { user_id: string; role: string } | null, cols = 'project_id,title,owner_type,project_type,fiscal_year,owner:users(full_name)'): Promise<any[]> {
  if (!user) return [];
  if (seesAll(user.role)) return q<any[]>(sb.from('projects').select(cols).order('project_id'));
  const [own, joined] = await Promise.all([
    q<any[]>(sb.from('projects').select('project_id').eq('created_by', user.user_id)),
    q<any[]>(sb.from('project_participants').select('project_id').eq('student_id', user.user_id).in('role_in_project', MONEY_ROLES)),
  ]);
  const ids = [...new Set([...own, ...joined].map((x) => x.project_id))];
  if (!ids.length) return [];
  return q<any[]>(sb.from('projects').select(cols).in('project_id', ids).order('project_id'));
}

/** ชื่อโครงการสำหรับแสดงประกอบรายการของผู้ใช้เอง (ใบคำร้อง เกียรติบัตร การจอง) โดยไม่ต้องมีสิทธิ์เปิดดูโครงการ */
export async function projectTitles(): Promise<Map<string, string>> {
  const rows = await q<{ project_id: string; title: string }[]>(sb.rpc('fn_project_titles'));
  return new Map(rows.map((r) => [r.project_id, r.title]));
}
/** เติมชื่อโครงการให้แถวที่มี project_id */
export async function withTitles<T extends { project_id?: string | null }>(rows: T[]): Promise<(T & { projects: { title: string } | null })[]> {
  const needs = rows.some((r) => r.project_id);
  const titles = needs ? await projectTitles() : new Map();
  return rows.map((r) => ({ ...r, projects: r.project_id && titles.has(r.project_id) ? { title: titles.get(r.project_id) } : null }));
}
