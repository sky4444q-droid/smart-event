'use client';
import { useState } from 'react';
import Shell from '@/components/Shell';
import { Empty, Field, Modal, Msg, useAsync } from '@/components/ui';
import { sb, q } from '@/lib/db';
import { OWNER_TYPES, VENUE_TYPES, isStaff, money } from '@/lib/fmt';

const BLANK = { name: '', venue_type: 'ห้อง', location_detail: '', capacity: '', rental_fee: '0', open_time: '08:00', close_time: '20:00', is_active: true, project_id: '', available_from: '', available_to: '', allowed_owner_type: '', personal_ok: false };

export default function AdminVenues() {
  const [edit, setEdit] = useState<any>(null);
  const [msg, setMsg] = useState('');
  const data = useAsync(async () => {
    const [venues, equips, projects] = await Promise.all([
      q<any[]>(sb.from('venues').select('*,venue_equipments(equipment_id,quantity,equipments(name))').order('venue_id')),
      q<any[]>(sb.from('equipments').select('equipment_id,name,total_quantity').order('equipment_id')),
      q<any[]>(sb.from('projects').select('project_id,title').order('project_id')),
    ]);
    return { venues, equips, projects };
  }, []);

  return (
    <Shell title="สถานที่" lead="เพิ่ม แก้ไข หรือปิดการจองสถานที่ และกำหนดอุปกรณ์ที่ติดอยู่ในห้อง" allow={isStaff}>
      <button className="btn" onClick={() => setEdit({ ...BLANK, venue_equipments: [] })}>เพิ่มสถานที่</button>
      <Msg text={msg} kind="good" /><Msg text={data.error} />
      <div className="list two">
        {data.data?.venues.length === 0 && <Empty>ยังไม่มีสถานที่</Empty>}
        {data.data?.venues.map((v) => (
          <article key={v.venue_id} className={'card' + (v.is_active ? '' : ' dim')}>
            <div className="row spread"><h3>{v.name}</h3><span className={'tag ' + (v.is_active ? 'ok' : 'off')}>{v.is_active ? 'เปิดจอง' : 'ปิดจอง'}</span></div>
            <p className="meta">{[v.venue_type, v.location_detail, v.capacity && `จุ ${v.capacity} คน`, `${v.open_time.slice(0, 5)}–${v.close_time.slice(0, 5)} น.`,
              Number(v.rental_fee) > 0 && `ค่าเช่า ${money(v.rental_fee)}`, v.allowed_owner_type && `เฉพาะ${v.allowed_owner_type}`, v.personal_ok && 'จองส่วนตัวได้'].filter(Boolean).join(' · ')}</p>
            {v.venue_equipments?.length > 0 && <p className="meta">ในห้อง: {v.venue_equipments.map((x: any) => `${x.equipments?.name} × ${x.quantity}`).join(', ')}</p>}
            <button className="btn ghost small actions" onClick={() => setEdit({
              ...v, capacity: v.capacity ?? '', project_id: v.project_id ?? '', allowed_owner_type: v.allowed_owner_type ?? '', available_from: v.available_from ?? '', available_to: v.available_to ?? '',
              open_time: v.open_time.slice(0, 5), close_time: v.close_time.slice(0, 5), location_detail: v.location_detail ?? '',
            })}>แก้ไข</button>
          </article>
        ))}
      </div>
      <Modal open={!!edit} onClose={() => setEdit(null)} title={edit?.venue_id ? 'แก้ไขสถานที่' : 'เพิ่มสถานที่'}>
        {edit && data.data && <VenueForm v={edit} equips={data.data.equips} projects={data.data.projects}
          onCancel={() => setEdit(null)} onSaved={(m: string) => { setEdit(null); setMsg(m); data.reload(); }} />}
      </Modal>
    </Shell>
  );
}

function VenueForm({ v, equips, projects, onCancel, onSaved }: any) {
  const [f, setF] = useState<any>(v);
  const [inRoom, setInRoom] = useState<Record<string, number>>(
    Object.fromEntries((v.venue_equipments || []).map((x: any) => [x.equipment_id, x.quantity])));
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (k: string) => (e: any) => setF({ ...f, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value });

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!f.name.trim()) return setErr('กรุณาใส่ชื่อสถานที่');
    if (f.open_time >= f.close_time) return setErr('เวลาปิดต้องหลังเวลาเปิด');
    setBusy(true); setErr('');
    const row = {
      name: f.name.trim(), venue_type: f.venue_type, location_detail: f.location_detail || null,
      capacity: f.capacity ? Number(f.capacity) : null, rental_fee: Number(f.rental_fee) || 0,
      open_time: f.open_time, close_time: f.close_time, is_active: f.is_active,
      project_id: f.project_id || null, available_from: f.available_from || null, available_to: f.available_to || null,
      allowed_owner_type: f.allowed_owner_type || null, personal_ok: !!f.personal_ok,
    };
    try {
      const saved = f.venue_id
        ? (await q<any[]>(sb.from('venues').update(row).eq('venue_id', f.venue_id).select()))[0]
        : (await q<any[]>(sb.from('venues').insert(row).select()))[0];
      const keep = Object.entries(inRoom).filter(([, n]) => n > 0);
      const drop = (v.venue_equipments || []).map((x: any) => x.equipment_id).filter((id: string) => !inRoom[id]);
      if (drop.length) await q(sb.from('venue_equipments').delete().eq('venue_id', saved.venue_id).in('equipment_id', drop));
      if (keep.length) await q(sb.from('venue_equipments').upsert(keep.map(([equipment_id, quantity]) => ({ venue_id: saved.venue_id, equipment_id, quantity }))));
      onSaved(`บันทึก ${saved.name} แล้ว`);
    } catch (x: any) { setErr(x.message); }
    setBusy(false);
  }

  return (
    <form onSubmit={save} noValidate style={{ display: 'grid', gap: 12 }}>
      <div className="grid">
        <Field label="ชื่อสถานที่" wide><input value={f.name} onChange={set('name')} /></Field>
        <Field label="ประเภท"><select value={f.venue_type} onChange={set('venue_type')}>{VENUE_TYPES.map((t) => <option key={t}>{t}</option>)}</select></Field>
        <Field label="จุได้ (คน)" hint="(ไม่บังคับ)"><input type="number" min={1} value={f.capacity} onChange={set('capacity')} /></Field>
        <Field label="ที่ตั้ง" wide><input value={f.location_detail} onChange={set('location_detail')} placeholder="เช่น อาคาร A ชั้น 5" /></Field>
        <Field label="เปิด"><input type="time" value={f.open_time} onChange={set('open_time')} /></Field>
        <Field label="ปิด"><input type="time" value={f.close_time} onChange={set('close_time')} /></Field>
        <Field label="ใครจองได้" wide><select value={f.personal_ok ? 'personal' : f.allowed_owner_type}
          onChange={(e) => setF({ ...f, personal_ok: e.target.value === 'personal', allowed_owner_type: e.target.value === 'personal' ? '' : e.target.value })}>
          <option value="">ทุกโครงการ (ต้องเลือกโครงการ)</option>
          <option value="personal">นักศึกษาทั่วไป จองส่วนตัวได้ ไม่ต้องมีโครงการ</option>
          {OWNER_TYPES.map((t) => <option key={t} value={t}>เฉพาะโครงการของ{t}</option>)}</select></Field>
        <Field label="ค่าเช่า (บาท)" wide hint="ล็อกร้านค้า: ผู้จองจ่าย / ห้อง: ส่งคำขอซื้อให้การเงิน"><input type="number" min={0} value={f.rental_fee} onChange={set('rental_fee')} /></Field>
      </div>
      <details open={!!f.project_id}><summary>ผูกกับงานตลาดหรืองานเฉพาะ</summary>
        <div className="grid" style={{ marginTop: 6 }}>
          <Field label="โครงการ" wide><select value={f.project_id} onChange={set('project_id')}><option value="">ไม่ผูก</option>{projects.map((p: any) => <option key={p.project_id} value={p.project_id}>{p.title}</option>)}</select></Field>
          <Field label="เปิดจองตั้งแต่"><input type="date" value={f.available_from} onChange={set('available_from')} /></Field>
          <Field label="ถึง"><input type="date" value={f.available_to} onChange={set('available_to')} /></Field>
        </div>
      </details>
      <details><summary>อุปกรณ์ที่ติดอยู่ในห้อง</summary>
        <div className="items" style={{ marginTop: 6 }}>
          {equips.map((e: any) => (
            <div key={e.equipment_id} className="item">
              <div className="nm">{e.name}<small>มีทั้งหมด {e.total_quantity}</small></div>
              <input type="number" min={0} max={e.total_quantity} aria-label={'จำนวน ' + e.name} style={{ width: 80, minHeight: 38, padding: '4px 8px', border: '1px solid var(--line)', borderRadius: 8 }}
                value={inRoom[e.equipment_id] || ''} onChange={(x) => setInRoom({ ...inRoom, [e.equipment_id]: Number(x.target.value) || 0 })} />
            </div>
          ))}
        </div>
      </details>
      <label className="check"><input type="checkbox" checked={f.is_active} onChange={set('is_active')} />เปิดให้จอง</label>
      <Msg text={err} />
      <div className="row spread">
        <button type="button" className="btn ghost" onClick={onCancel}>ยกเลิก</button>
        <button className="btn" disabled={busy}>{busy ? 'กำลังบันทึก' : 'บันทึก'}</button>
      </div>
    </form>
  );
}
