'use client';
import { useState } from 'react';
import Shell from '@/components/Shell';
import { Field, Modal, Msg, Tag, useAsync } from '@/components/ui';
import { sb, q } from '@/lib/db';
import { EQUIPMENT_STATUS, isStaff } from '@/lib/fmt';

export default function AdminEquipments() {
  const [edit, setEdit] = useState<any>(null);
  const [msg, setMsg] = useState('');
  const list = useAsync(() => q<any[]>(sb.from('v_equipment_availability').select('*').order('equipment_id')), []);

  return (
    <Shell title="อุปกรณ์" lead="จำนวนที่ให้ยืมได้ = ทั้งหมด − ที่ติดอยู่ในห้อง" allow={isStaff}>
      <button className="btn" onClick={() => setEdit({ name: '', total_quantity: 1, status: 'พร้อมใช้งาน' })}>เพิ่มอุปกรณ์</button>
      <Msg text={msg} kind="good" /><Msg text={list.error} />
      <div className="tbl-wrap" style={{ marginTop: 12 }}>
        <table>
          <thead><tr><th>อุปกรณ์</th><th className="num">ทั้งหมด</th><th className="num">ติดในห้อง</th><th className="num">ให้ยืมได้</th><th>สถานะ</th><th></th></tr></thead>
          <tbody>
            {list.data?.map((e) => (
              <tr key={e.equipment_id}>
                <td>{e.equipment_name}</td><td className="num">{e.total_quantity}</td><td className="num">{e.allocated_quantity}</td>
                <td className="num"><b>{e.available_quantity}</b></td><td><Tag s={e.status} /></td>
                <td><button className="btn ghost small" onClick={() => setEdit({ equipment_id: e.equipment_id, name: e.equipment_name, total_quantity: e.total_quantity, status: e.status })}>แก้ไข</button></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <Modal open={!!edit} onClose={() => setEdit(null)} title={edit?.equipment_id ? 'แก้ไขอุปกรณ์' : 'เพิ่มอุปกรณ์'}>
        {edit && <EquipForm e={edit} onCancel={() => setEdit(null)} onSaved={(m: string) => { setEdit(null); setMsg(m); list.reload(); }} />}
      </Modal>
    </Shell>
  );
}

function EquipForm({ e, onCancel, onSaved }: any) {
  const [f, setF] = useState(e);
  const [err, setErr] = useState('');
  async function save(ev: React.FormEvent) {
    ev.preventDefault();
    if (!f.name.trim()) return setErr('กรุณาใส่ชื่ออุปกรณ์');
    const row = { name: f.name.trim(), total_quantity: Number(f.total_quantity) || 0, status: f.status };
    try {
      if (f.equipment_id) await q(sb.from('equipments').update(row).eq('equipment_id', f.equipment_id));
      else await q(sb.from('equipments').insert(row));
      onSaved(`บันทึก ${row.name} แล้ว`);
    } catch (x: any) { setErr(x.message); }
  }
  return (
    <form onSubmit={save} noValidate style={{ display: 'grid', gap: 12 }}>
      <div className="grid">
        <Field label="ชื่ออุปกรณ์" wide><input value={f.name} onChange={(x) => setF({ ...f, name: x.target.value })} /></Field>
        <Field label="จำนวนทั้งหมด"><input type="number" min={0} value={f.total_quantity} onChange={(x) => setF({ ...f, total_quantity: x.target.value })} /></Field>
        <Field label="สถานะ"><select value={f.status} onChange={(x) => setF({ ...f, status: x.target.value })}>{EQUIPMENT_STATUS.map((s) => <option key={s}>{s}</option>)}</select></Field>
      </div>
      <Msg text={err} />
      <div className="row spread"><button type="button" className="btn ghost" onClick={onCancel}>ยกเลิก</button><button className="btn">บันทึก</button></div>
    </form>
  );
}
