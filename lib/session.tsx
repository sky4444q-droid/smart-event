'use client';
import { createContext, useContext, useEffect, useState, ReactNode } from 'react';
import { sb, q } from './db';

export type User = { user_id: string; full_name: string; role: string; email: string; student_code: string | null; major: string | null };
type Ctx = { user: User | null; ready: boolean; login: (email: string, pass: string) => Promise<void>; logout: () => Promise<void> };

const SessionCtx = createContext<Ctx>({ user: null, ready: false, login: async () => {}, logout: async () => {} });

/** ล็อกอินผ่าน Supabase Auth (รหัสผ่านถูกเข้ารหัสที่ฝั่ง Supabase) แล้วดึงข้อมูลผู้ใช้จากตาราง users */
async function profileOf(authId: string | undefined): Promise<User | null> {
  if (!authId) return null;
  // อ่านโปรไฟล์ตัวเองผ่านฟังก์ชันในฐานข้อมูล (อีเมลของคนอื่นถูกปิดไว้ อ่านตรงจากตารางไม่ได้)
  const rows = await q<User[]>(sb.rpc('fn_my_profile'));
  return rows[0] || null;
}

export function SessionProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    sb.auth.getSession()
      .then(({ data }) => profileOf(data.session?.user.id))
      .then(setUser).catch(() => setUser(null)).finally(() => setReady(true));
    const { data: sub } = sb.auth.onAuthStateChange((event, session) => {
      if (event === 'SIGNED_OUT') setUser(null);
      if (event === 'SIGNED_IN' || event === 'USER_UPDATED') {
        // เลื่อนออกจาก callback ตามคำแนะนำของ supabase-js เพื่อไม่ให้ค้าง
        setTimeout(() => { profileOf(session?.user.id).then(setUser).catch(() => setUser(null)); }, 0);
      }
    });
    return () => sub.subscription.unsubscribe();
  }, []);

  async function login(email: string, pass: string) {
    const { data, error } = await sb.auth.signInWithPassword({ email: email.trim().toLowerCase(), password: pass });
    if (error) throw new Error(error.message.includes('Invalid login') ? 'อีเมลหรือรหัสผ่านไม่ถูกต้อง' : error.message);
    const p = await profileOf(data.user?.id);
    if (!p) { await sb.auth.signOut(); throw new Error('บัญชีนี้ยังไม่ได้ผูกกับผู้ใช้ในระบบ ติดต่อเจ้าหน้าที่'); }
    setUser(p);
  }
  async function logout() {
    await sb.auth.signOut();
    setUser(null);
  }
  return <SessionCtx.Provider value={{ user, ready, login, logout }}>{children}</SessionCtx.Provider>;
}

export const useSession = () => useContext(SessionCtx);
