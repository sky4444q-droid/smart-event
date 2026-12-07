'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { ReactNode, useEffect, useState } from 'react';
import { useSession } from '@/lib/session';
import { canApprove, isStaff, roleLabel } from '@/lib/fmt';
import Icon from './Icon';
import { sb } from '@/lib/db';

type Item = { href: string; label: string; short?: string; icon: string };

export function menuFor(role?: string, hasProjects = false): Item[] {
  if (isStaff(role)) return [
    { href: '/admin/', label: 'ภาพรวม', icon: 'home' },
    { href: '/admin/bookings/', label: canApprove(role) ? 'อนุมัติการจอง' : 'รายการจอง', short: 'การจอง', icon: 'check' },
    { href: '/projects/', label: 'โครงการ', icon: 'folder' },
    { href: '/admin/report/', label: 'รายงานงบ', icon: 'chart' },
    { href: '/admin/venues/', label: 'สถานที่', icon: 'pin' },
    { href: '/admin/equipments/', label: 'อุปกรณ์', icon: 'box' },
    { href: '/chat/', label: 'ถามระบบ', icon: 'chat' },
  ];
  if (role === 'อาจารย์') return [
    { href: '/requests/', label: 'ใบคำร้องนักศึกษา', short: 'ใบคำร้อง', icon: 'inbox' },
    // แสดงเฉพาะอาจารย์ที่เป็นผู้รับผิดชอบงานของคณะหรือมหาวิทยาลัย
    ...(hasProjects ? [{ href: '/projects/', label: 'งานที่ฉันดูแล', short: 'งานที่ดูแล', icon: 'folder' }] : []),
    { href: '/book/', label: 'จองสถานที่', short: 'จองห้อง', icon: 'calendar' },
    { href: '/my-bookings/', label: 'การจองของฉัน', short: 'การจอง', icon: 'list' },
    { href: '/borrow/', label: 'ยืมอุปกรณ์', icon: 'box' },
    { href: '/chat/', label: 'ถามระบบ', icon: 'chat' },
  ];
  return [
    { href: '/home/', label: 'หน้าหลัก', icon: 'home' },
    { href: '/book/', label: 'จองสถานที่', short: 'จองห้อง', icon: 'calendar' },
    { href: '/my-bookings/', label: 'การจองของฉัน', short: 'การจอง', icon: 'list' },
    { href: '/requests/', label: 'ใบคำร้อง', icon: 'file' },
    { href: '/projects/', label: 'โครงการ', icon: 'folder' },
    { href: '/borrow/', label: 'ยืมอุปกรณ์', icon: 'box' },
    { href: '/certificates/', label: 'เกียรติบัตร', icon: 'award' },
    { href: '/chat/', label: 'ถามระบบ', icon: 'chat' },
  ];
}
export const homeFor = (role?: string) => menuFor(role)[0].href;

const isActive = (path: string, href: string) => path === href || path + '/' === href;

/** โครงหน้าที่ต้องล็อกอิน: แถบบน + เมนูตามบทบาท (มือถือใช้แถบล่าง) */
export default function Shell({ title, lead, allow, children }:
  { title: string; lead?: string; allow?: (role: string) => boolean; children: ReactNode }) {
  const { user, ready, logout } = useSession();
  const path = usePathname();
  const [more, setMore] = useState(false);
  const [hasProjects, setHasProjects] = useState(false);
  useEffect(() => {
    if (user?.role !== 'อาจารย์') return;
    sb.from('projects').select('project_id', { count: 'exact', head: true }).eq('created_by', user.user_id)
      .then(({ count }) => setHasProjects((count || 0) > 0));
  }, [user?.user_id, user?.role]);

  // โหลดหน้าใหม่ทั้งหน้า (ไม่สลับหน้าในเบราว์เซอร์) กันหน้าเวอร์ชันเก่าค้างหลังเว็บอัปเดต
  useEffect(() => { if (ready && !user) window.location.replace('/'); }, [ready, user]);
  useEffect(() => { setMore(false); }, [path]);
  if (!ready || !user) return <main aria-busy="true"><Skeleton rows={3} /></main>;

  const menu = menuFor(user.role, hasProjects);
  const bottom = menu.slice(0, 4);
  const rest = menu.slice(4);
  const restActive = rest.some((m) => isActive(path, m.href));
  const allowed = !allow || allow(user.role);
  const out = async () => { await logout(); window.location.replace('/'); };

  return (
    <>
      <header className="top">
        <div className="top-in">
          <Link href={homeFor(user.role)} className="brand">ระบบจัดการโครงการ</Link>
          <div className="who">
            <span className="who-name">{user.full_name}</span>
            <span className="who-role">{roleLabel(user.role)}</span>
            <button className="chip desk-only" onClick={out}><Icon name="logout" size={16} />ออกจากระบบ</button>
          </div>
        </div>
        <nav className="menu desk-only" aria-label="เมนูหลัก">
          <div className="menu-in">
            {menu.map((m) => (
              <Link key={m.href} href={m.href} aria-current={isActive(path, m.href) ? 'page' : undefined}>
                <Icon name={m.icon} size={18} />{m.label}</Link>
            ))}
          </div>
        </nav>
      </header>

      <main>
        {title && <h1 className="page-title">{title}</h1>}
        {lead && <p className="lead">{lead}</p>}
        {allowed ? children : <div className="msg err">บัญชีนี้ไม่มีสิทธิ์ใช้หน้านี้</div>}
      </main>

      {/* แถบเมนูล่างบนมือถือ: ไม่เกิน 5 ปุ่ม */}
      <nav className="tabbar mobile-only" aria-label="เมนูหลัก">
        {bottom.map((m) => (
          <Link key={m.href} href={m.href} aria-current={isActive(path, m.href) ? 'page' : undefined}>
            <Icon name={m.icon} /><span>{m.short || m.label}</span></Link>
        ))}
        <button type="button" aria-expanded={more} aria-current={restActive ? 'page' : undefined} onClick={() => setMore(!more)}>
          <Icon name="more" /><span>เพิ่มเติม</span></button>
      </nav>
      {more && (
        <div className="sheet-back mobile-only" onClick={() => setMore(false)}>
          <div className="sheet" role="dialog" aria-label="เมนูเพิ่มเติม" onClick={(e) => e.stopPropagation()}>
            {rest.map((m) => (
              <Link key={m.href} href={m.href} aria-current={isActive(path, m.href) ? 'page' : undefined}>
                <Icon name={m.icon} />{m.label}</Link>
            ))}
            <button type="button" onClick={out}><Icon name="logout" />ออกจากระบบ</button>
          </div>
        </div>
      )}
    </>
  );
}

/** โครงร่างระหว่างโหลด แทนข้อความว่างๆ */
export function Skeleton({ rows = 3 }: { rows?: number }) {
  return (
    <div className="list" aria-busy="true" aria-label="กำลังโหลด">
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="card sk"><span className="sk-line w60" /><span className="sk-line w40" /><span className="sk-line w80" /></div>
      ))}
    </div>
  );
}
