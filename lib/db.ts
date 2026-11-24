import { createClient } from '@supabase/supabase-js';

// ค่าเชื่อมต่อ Supabase (แก้ได้ในไฟล์ .env.local)
export const SB_URL = process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://wgrmsjfuvsddarykdoos.supabase.co';
export const SB_KEY = process.env.NEXT_PUBLIC_SUPABASE_KEY || 'sb_publishable_EHB7IbAZ7kjlP63ldxWwBA_HBXwFNQM';

export const sb = createClient(SB_URL, SB_KEY, { auth: { persistSession: true, autoRefreshToken: true, storageKey: 'smart-event.auth' } });

/** แปลง error จากฐานข้อมูลเป็นข้อความไทยที่อ่านรู้เรื่อง */
export function thaiError(e: any): string {
  if (!e) return 'เกิดข้อผิดพลาด';
  if (e.code === '23P01') return 'สถานที่นี้ถูกจองแล้วในช่วงเวลาที่เลือก';
  if (e.code === '23505') return 'ข้อมูลนี้มีอยู่แล้วในระบบ';
  if (e.code === '23514') return 'ข้อมูลไม่ตรงเงื่อนไขที่ระบบกำหนด';
  if (String(e.message || '').includes('Failed to fetch')) return 'เชื่อมต่อฐานข้อมูลไม่ได้ ตรวจสอบอินเทอร์เน็ตแล้วลองใหม่';
  return e.message || String(e);
}

/** รอผลจาก supabase แล้วโยน error เป็นภาษาไทย */
export async function q<T = any>(req: PromiseLike<{ data: any; error: any }>): Promise<T> {
  const { data, error } = await req;
  if (error) throw new Error(thaiError(error));
  return data as T;
}

/** อัปโหลดไฟล์ (รูปบิล ใบรับรองแพทย์ เกียรติบัตร) เข้าที่เก็บแบบส่วนตัว แล้วคืนตำแหน่งไฟล์ */
export async function uploadFile(file: File, folder: string): Promise<string> {
  if (file.size > 10 * 1024 * 1024) throw new Error('ไฟล์ใหญ่เกิน 10 MB');
  const ext = (file.name.split('.').pop() || 'bin').toLowerCase().replace(/[^a-z0-9]/g, '');
  const path = `${folder}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
  const { error } = await sb.storage.from('uploads').upload(path, file, { contentType: file.type || undefined });
  if (error) throw new Error('อัปโหลดไฟล์ไม่สำเร็จ: ' + error.message);
  return path;
}

/** แปลงตำแหน่งไฟล์ (หรือลิงก์แบบเก่า) เป็นลิงก์ชั่วคราว 10 นาที เปิดได้เฉพาะคนที่ล็อกอิน */
export async function signedUrl(stored: string): Promise<string> {
  const marker = '/storage/v1/object/public/uploads/';
  let path = stored;
  if (/^https?:/.test(stored)) {
    const i = stored.indexOf(marker);
    if (i < 0) return stored; // ลิงก์ภายนอก
    path = decodeURIComponent(stored.slice(i + marker.length));
  }
  const { data, error } = await sb.storage.from('uploads').createSignedUrl(path, 600);
  if (error) throw new Error('เปิดไฟล์ไม่ได้: ' + error.message);
  return data.signedUrl;
}
