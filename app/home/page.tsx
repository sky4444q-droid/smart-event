'use client';
import Link from 'next/link';
import Shell from '@/components/Shell';
import Icon from '@/components/Icon';
import { Msg, useAsync } from '@/components/ui';
import { sb } from '@/lib/db';
import { useSession } from '@/lib/session';
import { today, thaiDate } from '@/lib/fmt';

const count = async (table: string, f: (r: any) => any) => {
  const { count: n, error } = await f(sb.from(table).select('*', { count: 'exact', head: true }));
  if (error) throw new Error(error.message);
  return n || 0;
};

/** หน้าหลักของนักศึกษา: ปุ่มใหญ่ไปทุกบริการ */
export default function Home() {
  const { user } = useSession();
  const data = useAsync(async () => {
    if (!user) return null;
    const now = new Date().toISOString();
    const [pending, upcoming, needDocs, waiting, certs] = await Promise.all([
      count('bookings', (r) => r.eq('user_id', user.user_id).eq('status', 'รออนุมัติ').gte('end_time', now)),
      count('bookings', (r) => r.eq('user_id', user.user_id).eq('status', 'อนุมัติแล้ว').gte('end_time', now)),
      count('student_requests', (r) => r.eq('student_id', user.user_id).eq('status', 'ขอเอกสารเพิ่ม')),
      count('student_requests', (r) => r.eq('student_id', user.user_id).eq('status', 'รอรับทราบ')),
      count('certificates', (r) => r.eq('student_id', user.user_id)),
    ]);
    return { pending, upcoming, needDocs, waiting, certs };
  }, [user?.user_id]);
  const d = data.data;

  const tiles = [
    { href: '/book/', icon: 'calendar', label: 'จองสถานที่' },
    { href: '/borrow/', icon: 'box', label: 'ยืมอุปกรณ์' },
    { href: '/my-bookings/', icon: 'list', label: 'การจองของฉัน', badge: d?.pending ? `รอ ${d.pending}` : '' },
    { href: '/book/?kind=booth', icon: 'store', label: 'จองล็อกร้านค้า' },
    { href: '/requests/', icon: 'leave', label: 'ใบลา' },
    { href: '/requests/', icon: 'badge', label: 'ใบเช็คเวลากิจกรรม' },
    { href: '/requests/', icon: 'file', label: 'ใบคำร้องของฉัน', badge: d?.needDocs ? `แนบเอกสาร ${d.needDocs}` : '', urgent: !!d?.needDocs },
    { href: '/projects/', icon: 'wallet', label: 'โครงการและงบ' },
    { href: '/certificates/', icon: 'award', label: 'เกียรติบัตร', badge: d?.certs ? String(d.certs) : '' },
  ];

  return (
    <Shell title="">
      <section className="hero">
        <svg className="hero-art" viewBox="0 0 400 160" preserveAspectRatio="xMaxYMax slice" aria-hidden="true">
          <g fill="#ffffff" opacity=".09">
            <rect x="210" y="40" width="54" height="120" rx="3" /><rect x="270" y="10" width="64" height="150" rx="3" />
            <rect x="340" y="56" width="60" height="104" rx="3" /><rect x="150" y="80" width="54" height="80" rx="3" />
          </g>
          <g fill="#ffffff" opacity=".14">
            {Array.from({ length: 6 }, (_, r) => Array.from({ length: 4 }, (_, c) => (
              <rect key={r + '-' + c} x={280 + c * 13} y={24 + r * 20} width="7" height="10" rx="1" />
            )))}
          </g>
        </svg>
        <p className="hero-date">{thaiDate(today())}</p>
        <h1 className="hero-name">สวัสดี {user?.full_name}</h1>
        <p className="hero-sub">{[user?.student_code, user?.major].filter(Boolean).join(' · ')}</p>
        <div className="hero-stats">
          <Link href="/my-bookings/"><b>{d?.upcoming ?? '–'}</b><span>การจองที่อนุมัติแล้ว</span></Link>
          <Link href="/my-bookings/"><b>{d?.pending ?? '–'}</b><span>รออนุมัติ</span></Link>
          <Link href="/requests/"><b>{d ? d.waiting + d.needDocs : '–'}</b><span>ใบคำร้องค้างอยู่</span></Link>
        </div>
      </section>

      <Msg text={data.error} />
      {d?.needDocs ? <Link href="/requests/" className="alert-strip">อาจารย์ขอเอกสารเพิ่ม {d.needDocs} ใบ แตะเพื่อแนบไฟล์</Link> : null}

      <nav className="tiles" aria-label="บริการ">
        {tiles.map((t) => (
          <Link key={t.label} href={t.href} className="tile">
            <span className="tile-ico"><Icon name={t.icon} size={24} /></span>
            <span className="tile-label">{t.label}</span>
            {t.badge && <span className={'tile-badge' + (t.urgent ? ' urgent' : '')}>{t.badge}</span>}
          </Link>
        ))}
      </nav>
    </Shell>
  );
}
