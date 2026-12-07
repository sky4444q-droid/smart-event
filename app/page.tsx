'use client';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useSession } from '@/lib/session';
import { homeFor } from '@/components/Shell';
import { Msg } from '@/components/ui';

const DEMO = [
  { role: 'นักศึกษา', email: 'user_3@university.ac.th' },
  { role: 'อาจารย์ผู้สอน', email: 'teacher_1@university.ac.th' },
  { role: 'ฝ่ายกิจการนักศึกษา', email: 'user_2@university.ac.th' },
  { role: 'ฝ่ายกิจการนักศึกษา (อนุมัติห้องได้)', email: 'user_1@university.ac.th' },
  { role: 'หัวหน้าฝ่ายกิจการนักศึกษา', email: 'user_4@university.ac.th' },
];

export default function LoginPage() {
  const { user, ready, login } = useSession();
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [pass, setPass] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => { if (ready && user) router.replace(homeFor(user.role)); }, [ready, user, router]);


  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!email || !pass) return setErr('กรุณากรอกอีเมลและรหัสผ่าน');
    setBusy(true); setErr('');
    try { await login(email, pass); } catch (x: any) { setErr(x.message); }
    setBusy(false);
  }

  return (
    <div className="auth">
      <div className="aurora" aria-hidden="true"><i /><i /><i /></div>
      <section className="auth-intro">
        <p className="auth-brand"><span className="mark" aria-hidden="true" />Smart Event</p>
        <h1 className="auth-title">งานกิจกรรมทั้งหมด<br />จบในที่เดียว</h1>
        <p className="auth-sub">จองห้อง ยืมอุปกรณ์ ส่งใบลาตามวิชา และดูงบโครงการแบบเรียลไทม์ ทุกคนเห็นเฉพาะส่วนที่ตัวเองเกี่ยวข้อง</p>
        <ul className="auth-points">
          <li><b>จองห้อง</b><span>เห็นช่วงว่างทันที จองชนกันไม่ได้</span></li>
          <li><b>ใบคำร้อง</b><span>ส่งถึงอาจารย์ประจำวิชาให้อัตโนมัติ</span></li>
          <li><b>งบโครงการ</b><span>หลอดงบลดลงทุกครั้งที่อัปบิล</span></li>
        </ul>
      </section>
      <section className="auth-card">
        <h2>เข้าสู่ระบบ</h2>
        <p className="meta">ใช้อีเมลมหาวิทยาลัยของคุณ</p>
        <form onSubmit={submit} noValidate>
          <label className="field"><span className="lbl">อีเมล</span>
            <input type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="name@university.ac.th" /></label>
          <label className="field"><span className="lbl">รหัสผ่าน</span>
            <input type="password" autoComplete="current-password" value={pass} onChange={(e) => setPass(e.target.value)} /></label>
          <Msg text={err} />
          <button className="btn btn-lg" disabled={busy}>{busy ? 'กำลังเข้าสู่ระบบ…' : 'เข้าสู่ระบบ'}</button>
        </form>
        {/* บัญชีทดลองสำหรับเดโม ลบส่วนนี้ออกก่อนใช้งานจริง */}
        <div className="demo">
          <p>บัญชีทดลอง กดเพื่อกรอกอีเมล แล้วใส่รหัสผ่านเอง</p>
          <div className="demo-list">
            {DEMO.map((d) => (
              <button key={d.email} type="button" onClick={() => { setEmail(d.email); setPass(''); }}>
                <b>{d.role}</b><span>{d.email}</span></button>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}
