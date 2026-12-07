'use client';
import Link from 'next/link';
import { useState } from 'react';
import Shell from '@/components/Shell';
import Icon from '@/components/Icon';
import { Empty, FileLink, Msg, useAsync } from '@/components/ui';
import { sb, q } from '@/lib/db';
import { withTitles } from '@/lib/projects';
import { useSession } from '@/lib/session';
import { canApprove, roleLabel, isStaff, money, span, today, thaiDate, bkk } from '@/lib/fmt';

const count = async (table: string, f: (r: any) => any) => {
  const { count: n, error } = await f(sb.from(table).select('*', { count: 'exact', head: true }));
  if (error) throw new Error(error.message);
  return n || 0;
};

/** หน้าแรกของฝ่ายกิจการนักศึกษา: งานที่ต้องทำวันนี้ + งบของทุกโครงการ */
export default function AdminHome() {
  const { user } = useSession();
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  const data = useAsync(async () => {
    const now = new Date().toISOString();
    const weekAgo = new Date(Date.now() - 7 * 86400000).toISOString();
    const [pendingCount, newBills, pending, budgets, bills] = await Promise.all([
      count('bookings', (r) => r.eq('status', 'รออนุมัติ').gte('end_time', now)),
      count('expenses', (r) => r.gte('created_at', weekAgo)),
      q<any[]>(sb.from('bookings').select('booking_id,project_id,start_time,end_time,purpose,venues(name),users(full_name)')
        .eq('status', 'รออนุมัติ').gte('end_time', now).order('start_time').limit(5)).then(withTitles),
      q<any[]>(sb.from('v_project_budget_summary').select('project_id,project_title,owner_type,total_budget,total_spent,remaining_budget')),
      q<any[]>(sb.from('expenses').select('expense_id,project_id,description,category,amount,receipt_url,created_at,projects(title)')
        .order('created_at', { ascending: false }).limit(5)),
    ]);
    const ranked = budgets
      .map((b) => ({ ...b, pct: Number(b.total_budget) > 0 ? (Number(b.remaining_budget) / Number(b.total_budget)) * 100 : 0 }))
      .sort((a, b) => a.pct - b.pct);
    const low = ranked.filter((b) => b.pct <= 20).length;
    return { pendingCount, newBills, pending, ranked: ranked.slice(0, 5), low, bills };
  }, []);
  const d = data.data;

  async function decide(id: string, status: string) {
    try {
      await q(sb.from('bookings').update({ status }).eq('booking_id', id));
      setMsg(`${status === 'อนุมัติแล้ว' ? 'อนุมัติ' : 'ไม่อนุมัติ'} ${id} แล้ว`); setErr(''); data.reload();
    } catch (x: any) { setErr(x.message); }
  }

  const tiles = [
    { href: '/admin/bookings/', icon: 'check', label: canApprove(user?.role) ? 'อนุมัติการจอง' : 'รายการจอง', badge: d?.pendingCount || 0 },
    { href: '/projects/', icon: 'folder', label: 'โครงการและงบ' },
    { href: '/admin/report/', icon: 'chart', label: 'รายงานงบ', badge: d?.low || 0, urgent: true },
    { href: '/admin/venues/', icon: 'pin', label: 'สถานที่' },
    { href: '/admin/equipments/', icon: 'box', label: 'อุปกรณ์' },
  ];

  return (
    <Shell title="" allow={isStaff}>
      <section className="hero">
        <p className="hero-date">{thaiDate(today())}</p>
        <h1 className="hero-name">สวัสดี {user?.full_name}</h1>
        <p className="hero-sub">{roleLabel(user?.role)}</p>
        <div className="hero-stats">
          <Link href="/admin/bookings/"><b>{d?.pendingCount ?? '–'}</b><span>การจองรออนุมัติ</span></Link>
          <a href="#bills"><b>{d?.newBills ?? '–'}</b><span>บิลใหม่ใน 7 วัน</span></a>
          <Link href="/admin/report/"><b>{d?.low ?? '–'}</b><span>โครงการงบใกล้หมด</span></Link>
        </div>
      </section>

      <nav className="tiles tiles-5" aria-label="งานของฝ่าย">
        {tiles.map((t) => (
          <Link key={t.href} href={t.href} className="tile">
            <span className="tile-ico"><Icon name={t.icon} size={24} /></span>
            <span className="tile-label">{t.label}</span>
            {!!t.badge && <span className={'tile-badge' + (t.urgent ? ' urgent' : '')}>{t.badge}</span>}
          </Link>
        ))}
      </nav>

      <Msg text={msg} kind="good" /><Msg text={err || data.error} />

      <div className="dash">
        <section className="dash-box">
          <div className="dash-head"><h2>รออนุมัติ</h2><Link href="/admin/bookings/" className="link">ดูทั้งหมด</Link></div>
          {d?.pending.length === 0 && <Empty>ไม่มีการจองค้าง เคลียร์หมดแล้ว</Empty>}
          {d?.pending.map((b) => (
            <div key={b.booking_id} className="todo">
              <div className="todo-main">
                <b>{b.venues?.name || 'ยืมอุปกรณ์'}</b>
                <span className="meta">{span(b.start_time, b.end_time)}</span>
                <span className="meta">{b.users?.full_name} · {b.projects?.title || b.purpose}</span>
              </div>
              {canApprove(user?.role) ? (
                <div className="todo-act">
                  <button className="btn ok small" onClick={() => decide(b.booking_id, 'อนุมัติแล้ว')}>อนุมัติ</button>
                  <button className="btn ghost small" onClick={() => decide(b.booking_id, 'ไม่อนุมัติ')}>ไม่อนุมัติ</button>
                </div>
              ) : <span className="tag wait">รอผู้มีสิทธิ์อนุมัติ</span>}
            </div>
          ))}
        </section>

        <section className="dash-box">
          <div className="dash-head"><h2>งบที่ต้องจับตา</h2><Link href="/admin/report/" className="link">รายงานงบ</Link></div>
          {d?.ranked.map((p) => {
            const pct = Math.max(0, Math.min(100, p.pct));
            const tone = p.pct < 0 ? 'out' : p.pct <= 20 ? 'low' : p.pct <= 50 ? 'mid' : 'full';
            return (
              <Link key={p.project_id} href={'/project/?id=' + encodeURIComponent(p.project_id)} className={'mini-hp ' + tone}>
                <div className="mini-top"><b>{p.project_title}</b>
                  <span className="num">{Number(p.remaining_budget) < 0 ? `เกิน ${money(-p.remaining_budget)}` : `เหลือ ${money(p.remaining_budget)}`}</span></div>
                <div className="mini-track"><span style={{ width: pct + '%' }} /></div>
              </Link>
            );
          })}
        </section>

        <section className="dash-box dash-wide" id="bills">
          <div className="dash-head"><h2>บิลที่อัปเข้ามาล่าสุด</h2></div>
          {d?.bills.length === 0 && <Empty>ยังไม่มีบิล</Empty>}
          <div className="bills">
            {d?.bills.map((e) => (
              <div key={e.expense_id} className="bill">
                <div className="bill-main">
                  <b>{e.description || e.category}</b>
                  <span className="meta">
                    <Link href={'/project/?id=' + encodeURIComponent(e.project_id)} className="link">{e.projects?.title}</Link> · {thaiDate(bkk(e.created_at).date)}
                  </span>
                </div>
                <div className="bill-side">
                  <b className="num">−{money(e.amount)}</b>
                  {e.receipt_url ? <FileLink url={e.receipt_url}>ดูบิล</FileLink> : <span className="tag no">ไม่มีบิล</span>}
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>
    </Shell>
  );
}
