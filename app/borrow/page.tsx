'use client';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import Shell from '@/components/Shell';
import { Field, Msg, useAsync } from '@/components/ui';
import { EquipmentPicker, Stock, Cart, loadStock, cartItems } from '@/components/booking';
import { sb, q } from '@/lib/db';
import { relatedProjects } from '@/lib/projects';
import { useSession } from '@/lib/session';
import { iso, toMin, today, timeOptions } from '@/lib/fmt';

export default function BorrowPage() {
  const { user } = useSession();
  const router = useRouter();
  const [date, setDate] = useState(today(1));
  const [s, setS] = useState('09:00');
  const [e, setE] = useState('17:00');
  const [cart, setCart] = useState<Cart>({});
  const [stock, setStock] = useState<Stock[] | null>(null);
  const [project, setProject] = useState('');
  const [purpose, setPurpose] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  const projects = useAsync(() => relatedProjects(user, 'project_id,title'), [user?.user_id]);
  const slotErr = !date ? 'กรุณาเลือกวันที่' : toMin(e) <= toMin(s) ? 'เวลาคืนของต้องหลังเวลารับของ'
    : new Date(iso(date, s)) <= new Date() ? 'เลือกเวลาที่ยังมาไม่ถึง' : '';

  useEffect(() => {
    if (slotErr) { setStock([]); return; }
    setStock(null);
    loadStock(iso(date, s), iso(date, e)).then(setStock).catch((x) => setErr(x.message));
  }, [date, s, e, slotErr]);

  async function submit(ev: React.FormEvent) {
    ev.preventDefault();
    const items = cartItems(cart);
    if (slotErr) return setErr(slotErr);
    if (!items.length) return setErr('กรุณาเลือกอุปกรณ์อย่างน้อย 1 รายการ');
    if (!project) return setErr('กรุณาเลือกโครงการ');
    if (!purpose.trim()) return setErr('กรุณาระบุว่ายืมไปทำอะไร');
    setBusy(true); setErr('');
    try {
      const b = await q(sb.rpc('fn_create_booking', {
        p_user_id: user!.user_id, p_project_id: project, p_venue_id: null,
        p_start: iso(date, s), p_end: iso(date, e), p_purpose: purpose, p_items: items,
      }));
      router.push('/my-bookings/?new=' + encodeURIComponent(b.booking_id));
    } catch (x: any) { setErr(x.message); }
    setBusy(false);
  }

  return (
    <Shell title="ยืมอุปกรณ์" lead="ถ้าจะยืมไปใช้ในห้องที่จอง ให้เลือกอุปกรณ์ตอนจองสถานที่ได้เลย">
      <form className="panel" onSubmit={submit} noValidate>
        <div className="grid four">
          <Field label="วันที่" wide><input type="date" value={date} min={today()} onChange={(x) => setDate(x.target.value)} /></Field>
          <Field label="รับของ"><select value={s} onChange={(x) => setS(x.target.value)}>{timeOptions(360, 1350).map((t) => <option key={t}>{t}</option>)}</select></Field>
          <Field label="คืนของ"><select value={e} onChange={(x) => setE(x.target.value)}>{timeOptions(390, 1380).map((t) => <option key={t}>{t}</option>)}</select></Field>
        </div>
        <div className="field" style={{ marginTop: 12 }}>
          <span className="lbl">อุปกรณ์ที่ว่างในช่วงเวลานี้</span>
          <EquipmentPicker stock={stock} cart={cart} setCart={setCart} />
        </div>
        <div className="grid" style={{ marginTop: 12 }}>
          <Field label="โครงการ" wide><select value={project} onChange={(x) => setProject(x.target.value)}>
            <option value="">เลือกโครงการ</option>{(projects.data || []).map((p) => <option key={p.project_id} value={p.project_id}>{p.title}</option>)}</select></Field>
          <Field label="ยืมไปทำอะไร" wide><textarea value={purpose} onChange={(x) => setPurpose(x.target.value)} placeholder="เช่น ใช้ซ้อมการแสดงเปิดค่าย" /></Field>
        </div>
        <Msg text={err || slotErr} />
        <button className="btn actions" disabled={busy}>{busy ? 'กำลังส่ง' : 'ส่งคำขอยืม'}</button>
      </form>
    </Shell>
  );
}
