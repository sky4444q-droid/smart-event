'use client';
import { useState } from 'react';
import Shell, { Skeleton } from '@/components/Shell';
import { ConfirmButton, Empty, Field, Msg, useAsync } from '@/components/ui';
import { BookingCard, BOOKING_SELECT } from '@/components/booking';
import { sb, q } from '@/lib/db';
import { withTitles } from '@/lib/projects';
import { canApprove, isStaff } from '@/lib/fmt';
import { useSession } from '@/lib/session';

const FILTERS = ['รออนุมัติ', 'อนุมัติแล้ว', 'ไม่อนุมัติ', 'ยกเลิก', 'ทั้งหมด'];

export default function AdminBookings() {
  const { user } = useSession();
  const approver = canApprove(user?.role);
  const [status, setStatus] = useState('รออนุมัติ');
  const [when, setWhen] = useState('upcoming');
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  const list = useAsync(() => {
    let r = sb.from('bookings').select(BOOKING_SELECT).order('start_time', { ascending: when === 'upcoming' });
    if (status !== 'ทั้งหมด') r = r.eq('status', status);
    if (when === 'upcoming') r = r.gte('end_time', new Date().toISOString());
    if (when === 'past') r = r.lt('end_time', new Date().toISOString());
    return q<any[]>(r.limit(200)).then(withTitles);
  }, [status, when]);

  async function update(id: string, patch: any, done: string) {
    try { await q(sb.from('bookings').update(patch).eq('booking_id', id)); setMsg(done); setErr(''); list.reload(); }
    catch (x: any) { setErr(x.message); setMsg(''); }
  }

  return (
    <Shell title={approver ? 'อนุมัติการจอง' : 'รายการจอง'} lead={approver ? 'ตรวจและอนุมัติคำขอจองสถานที่และยืมอุปกรณ์' : 'ดูคำขอจองทั้งหมด การอนุมัติทำได้เฉพาะผู้มีสิทธิ์อนุมัติห้อง'} allow={isStaff}>
      <div className="panel"><div className="grid">
        <Field label="สถานะ"><select value={status} onChange={(e) => setStatus(e.target.value)}>{FILTERS.map((f) => <option key={f}>{f}</option>)}</select></Field>
        <Field label="ช่วงเวลา"><select value={when} onChange={(e) => setWhen(e.target.value)}>
          <option value="upcoming">ที่ยังไม่ถึง</option><option value="past">ที่ผ่านไปแล้ว</option><option value="all">ทั้งหมด</option></select></Field>
      </div></div>
      <Msg text={msg} kind="good" /><Msg text={err || list.error} />
      <div className="list two">
        {list.loading && !list.data && <Skeleton />}
        {list.data?.length === 0 && <Empty>ไม่มีรายการ</Empty>}
        {list.data?.map((b) => (
          <BookingCard key={b.booking_id} b={b} showUser>
            {b.status === 'รออนุมัติ' && !approver && <span className="tag wait">รอผู้มีสิทธิ์อนุมัติ</span>}
            {b.status === 'รออนุมัติ' && approver && <>
              <button className="btn ok small" onClick={() => update(b.booking_id, { status: 'อนุมัติแล้ว' }, `อนุมัติ ${b.booking_id} แล้ว`)}>อนุมัติ</button>
              <ConfirmButton confirmText="กดอีกครั้งเพื่อไม่อนุมัติ" onConfirm={() => update(b.booking_id, { status: 'ไม่อนุมัติ' }, `ไม่อนุมัติ ${b.booking_id}`)}>ไม่อนุมัติ</ConfirmButton>
            </>}
            {b.status === 'อนุมัติแล้ว' && new Date(b.end_time) > new Date() &&
              <ConfirmButton confirmText="กดอีกครั้งเพื่อยกเลิก" onConfirm={() => update(b.booking_id, { status: 'ยกเลิก' }, `ยกเลิก ${b.booking_id} แล้ว`)}>ยกเลิกการจอง</ConfirmButton>}
            {b.payment_status === 'ยังไม่จ่าย' && b.status !== 'ยกเลิก' && b.status !== 'ไม่อนุมัติ' &&
              <button className="btn ghost small" onClick={() => update(b.booking_id, { payment_status: 'จ่ายแล้ว' }, `บันทึกว่า ${b.booking_id} จ่ายแล้ว`)}>บันทึกว่าจ่ายแล้ว</button>}
          </BookingCard>
        ))}
      </div>
    </Shell>
  );
}
