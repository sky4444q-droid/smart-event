// โครงการที่ผู้ใช้ "เกี่ยวข้อง" จริงๆ เท่านั้น: เป็นผู้รับผิดชอบ หรือมีชื่ออยู่ในโครงการ (ทุกตำแหน่ง รวมอาจารย์ที่ดูแล)
// หัวหน้าฝ่ายกิจการนักศึกษาเห็นทุกโครงการ เพราะดูแลงบทั้งหมด
// หมายเหตุ: อาจารย์อ่านชื่อโครงการจากใบเช็คเวลากิจกรรมได้ (ไว้ตรวจใบคำร้อง) แต่จะไม่ถูกนับเป็นโครงการของอาจารย์
import { sb, q } from './db';
import { seesAll } from './fmt';

export async function relatedProjects(user: { user_id: string; role: string } | null, cols = 'project_id,title,owner_type,project_type,fiscal_year,owner:users(full_name)'): Promise<any[]> {
  if (!user) return [];
  if (seesAll(user.role)) return q<any[]>(sb.from('projects').select(cols).order('project_id'));
  const [own, joined] = await Promise.all([
    q<any[]>(sb.from('projects').select('project_id').eq('created_by', user.user_id)),
    q<any[]>(sb.from('project_participants').select('project_id').eq('student_id', user.user_id)),
  ]);
  const ids = [...new Set([...own, ...joined].map((x) => x.project_id))];
  if (!ids.length) return [];
  return q<any[]>(sb.from('projects').select(cols).in('project_id', ids).order('project_id'));
}
