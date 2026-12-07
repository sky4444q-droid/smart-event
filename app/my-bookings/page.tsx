'use client';
import { Suspense, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import Shell, { Skeleton } from '@/components/Shell';
import { ConfirmButton, Empty, Msg, useAsync } from '@/components/ui';
import { BookingCard, BOOKING_SELECT } from '@/components/booking';
import { sb, q } from '@/lib/db';
import { withTitles } from '@/lib/projects';
import { useSession } from '@/lib/session';
import { ACTIVE } from '@/lib/fmt';

function MyBookings() {
  const { user } = useSession();
  const params = useSearchParams();
  const fresh = params.get('new');
  const [msg, setMsg] = useState(fresh ? `ส่งคำขอ ${fresh} แล้ว รอฝ่ายกิจการนักศึกษาอนุมัติ` : '');
  const [err, setErr] = useState('');

  const list = useAsync(() => q<any[]>(sb.from('bookings').select(BOOKING_SELECT)
    .eq('user_id', user!.user_id).order('start_time', { ascending: false })).then(withTitles), [user?.user_id]);

  async function cancel(id: string) {
    try {
      await q(sb.from('bookings').update({ status: 'ยกเลิก' }).eq('booking_id', id));
      setMsg(`ยกเลิก ${id} แล้ว`); setErr(''); list.reload();
    } catch (x: any) { setErr(x.message); }
  }

  return (
    <>
      <Msg text={msg} kind="good" /><Msg text={err || list.error} />
      <div className="list">
        {list.loading && !list.data && <Skeleton />}
        {list.data?.length === 0 && <Empty action={{ href: '/book/', label: 'จองสถานที่' }}>ยังไม่มีการจอง</Empty>}
        {list.data?.map((b) => (
          <BookingCard key={b.booking_id} b={b}>
            {ACTIVE.includes(b.status) && new Date(b.start_time) > new Date() &&
              <ConfirmButton confirmText="กดอีกครั้งเพื่อยืนยันยกเลิก" onConfirm={() => cancel(b.booking_id)}>ยกเลิกการจอง</ConfirmButton>}
          </BookingCard>
        ))}
      </div>
    </>
  );
}

export default function Page() {
  return (
    <Shell title="การจองของฉัน" lead="การจองสถานที่และการยืมอุปกรณ์ทั้งหมดของบัญชีนี้">
      <Suspense><MyBookings /></Suspense>
    </Shell>
  );
}
