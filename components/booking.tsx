'use client';
import { ReactNode, useState } from 'react';
import { sb, q } from '@/lib/db';
import { span, money } from '@/lib/fmt';
import { Tag } from './ui';

export type Stock = { equipment_id: string; equipment_name: string; status: string; total_quantity: number; available_quantity: number };
export type Cart = Record<string, number>;

export const loadStock = (start: string, end: string) =>
  q<Stock[]>(sb.rpc('fn_equipment_available_list', { p_start: start, p_end: end }));

export const cartItems = (cart: Cart) =>
  Object.entries(cart).filter(([, n]) => n > 0).map(([equipment_id, quantity]) => ({ equipment_id, quantity }));

/** รายการอุปกรณ์พร้อมปุ่ม + − */
export function EquipmentPicker({ stock, cart, setCart }: { stock: Stock[] | null; cart: Cart; setCart: (c: Cart) => void }) {
  const [find, setFind] = useState('');
  if (!stock) return <div className="items"><div className="empty">กำลังโหลด</div></div>;
  if (!stock.length) return <div className="items"><div className="empty">ยังไม่มีอุปกรณ์ในระบบ</div></div>;
  const shown = stock.filter((it) => it.equipment_name.toLowerCase().includes(find.trim().toLowerCase()));
  const picked = Object.values(cart).reduce((a, n) => a + (n > 0 ? 1 : 0), 0);
  return (
    <div className="eq">
      <div className="eq-search">
        <input type="search" value={find} onChange={(e) => setFind(e.target.value)} placeholder="ค้นหาอุปกรณ์ เช่น ไมค์ ลำโพง" aria-label="ค้นหาอุปกรณ์" />
        {picked > 0 && <span className="eq-count">เลือกแล้ว {picked} รายการ</span>}
      </div>
    <div className="items">
      {shown.length === 0 && <div className="empty">ไม่พบอุปกรณ์ชื่อ &quot;{find}&quot;</div>}
      {shown.map((it) => {
        const ok = it.status === 'พร้อมใช้งาน' && it.available_quantity > 0;
        const n = Math.min(cart[it.equipment_id] || 0, ok ? it.available_quantity : 0);
        const set = (v: number) => setCart({ ...cart, [it.equipment_id]: v });
        return (
          <div key={it.equipment_id} className={'item' + (ok ? '' : ' none')}>
            <div className="nm">{it.equipment_name}
              <small>{it.status !== 'พร้อมใช้งาน' ? it.status : `ว่าง ${it.available_quantity} ชิ้น`}</small></div>
            <div className="step">
              <button type="button" aria-label={'ลด ' + it.equipment_name} disabled={!n} onClick={() => set(n - 1)}>−</button>
              <output>{n}</output>
              <button type="button" aria-label={'เพิ่ม ' + it.equipment_name} disabled={!ok || n >= it.available_quantity} onClick={() => set(n + 1)}>+</button>
            </div>
          </div>
        );
      })}
    </div>
    </div>
  );
}

export const BOOKING_SELECT = 'booking_id,user_id,start_time,end_time,status,purpose,attendees,cost,request_id,payment_status,' +
  'venues(name,venue_type),projects(title),users(full_name),booking_equipments(quantity,equipments(name))';

export function BookingCard({ b, showUser, children }: { b: any; showUser?: boolean; children?: ReactNode }) {
  const eq = (b.booking_equipments || []).map((x: any) => `${x.equipments?.name} × ${x.quantity}`).join(', ');
  return (
    <article className="card">
      <div className="row spread"><h3>{b.venues?.name || 'ยืมอุปกรณ์'}</h3><Tag s={b.status} /></div>
      <p className="meta">{span(b.start_time, b.end_time)}</p>
      <dl className="kv">
        <dt>เลขที่</dt><dd>{b.booking_id}</dd>
        {showUser && b.users && <><dt>ผู้จอง</dt><dd>{b.users.full_name}</dd></>}
        <dt>โครงการ</dt><dd>{b.projects?.title || 'จองส่วนตัว'}</dd>
        {b.purpose && <><dt>ใช้ทำ</dt><dd>{b.purpose}</dd></>}
        {b.attendees && <><dt>จำนวนคน</dt><dd>{b.attendees}</dd></>}
        {eq && <><dt>อุปกรณ์</dt><dd>{eq}</dd></>}
        {Number(b.cost) > 0 && <><dt>ค่าใช้จ่าย</dt><dd>{money(b.cost)}
          {b.request_id && ` (ส่งคำขอซื้อ ${b.request_id})`}{b.payment_status && <> · <Tag s={b.payment_status} /></>}</dd></>}
      </dl>
      {children && <div className="row actions">{children}</div>}
    </article>
  );
}
