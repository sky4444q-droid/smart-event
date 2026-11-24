'use client';
import { useState } from 'react';
import { Field, Msg, useAsync } from './ui';
import { sb, q } from '@/lib/db';
import { ADVISOR_ROLE, OWNER_TYPES, PROJECT_TYPES, roleLabel } from '@/lib/fmt';

/** สร้าง/แก้ไขโครงการ (เจ้าหน้าที่) */
export function ProjectForm({ p, onCancel, onSaved }: { p?: any; onCancel: () => void; onSaved: (msg: string) => void }) {
  const [f, setF] = useState<any>(p ? {
    title: p.title, description: p.description || '', created_by: p.created_by || '', owner_type: p.owner_type || '',
    project_type: p.project_type || '', budget_amount: p.budget_amount ?? 0, fiscal_year: p.fiscal_year ?? '',
  } : { title: '', description: '', created_by: '', owner_type: '', project_type: '', budget_amount: '', fiscal_year: new Date().getFullYear() + 543 });
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const holders = useAsync(() => q<any[]>(sb.from('users').select('user_id,full_name,role').in('role', ['นักศึกษา', 'อาจารย์']).order('role').order('full_name')), []);
  // อาจารย์ฝ่ายกิจการนักศึกษาที่ดูแลโครงการนี้ (เก็บในตารางผู้เข้าร่วม บทบาท "อาจารย์ที่ดูแล")
  const staffList = useAsync(() => q<any[]>(sb.from('users').select('user_id,full_name,role').in('role', ['เจ้าหน้าที่', 'ผู้อนุมัติ']).order('full_name')), []);
  const current = useAsync(async () => p ? q<any[]>(sb.from('project_participants').select('student_id').eq('project_id', p.project_id).eq('role_in_project', ADVISOR_ROLE)) : [], [p?.project_id]);
  const [advisors, setAdvisors] = useState<string[] | null>(null);
  const chosen = advisors ?? (current.data || []).map((x) => x.student_id);
  const set = (k: string) => (e: any) => setF({ ...f, [k]: e.target.value });

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!f.title.trim()) return setErr('กรุณาใส่ชื่อโครงการ');
    if (!f.created_by) return setErr('กรุณาเลือกผู้รับผิดชอบ');
    if (Number(f.budget_amount) < 0) return setErr('งบประมาณต้องไม่ติดลบ');
    const row = {
      title: f.title.trim(), description: f.description || null, created_by: f.created_by,
      owner_type: f.owner_type || null, project_type: f.project_type || null,
      budget_amount: Number(f.budget_amount) || 0, fiscal_year: f.fiscal_year ? Number(f.fiscal_year) : null,
    };
    setBusy(true); setErr('');
    try {
      let pid = p?.project_id;
      if (p) await q(sb.from('projects').update(row).eq('project_id', p.project_id));
      else pid = (await q<any[]>(sb.from('projects').insert(row).select('project_id')))[0]?.project_id;
      if (pid && advisors) {
        const before = (current.data || []).map((x) => x.student_id);
        const add = advisors.filter((a) => !before.includes(a));
        const drop = before.filter((a) => !advisors.includes(a));
        if (add.length) await q(sb.from('project_participants').insert(add.map((a) => ({ project_id: pid, student_id: a, role_in_project: ADVISOR_ROLE }))));
        if (drop.length) await q(sb.from('project_participants').delete().eq('project_id', pid).eq('role_in_project', ADVISOR_ROLE).in('student_id', drop));
      }
      onSaved(`บันทึกโครงการ ${row.title} แล้ว`);
    } catch (x: any) { setErr(x.message); }
    setBusy(false);
  }

  return (
    <form onSubmit={save} noValidate style={{ display: 'grid', gap: 12 }}>
      <div className="grid">
        <Field label="ชื่อโครงการ" wide><input value={f.title} onChange={set('title')} placeholder="เช่น โครงการอาสาพาน้องทาสี" /></Field>
        <Field label="รายละเอียด" wide><textarea value={f.description} onChange={set('description')} /></Field>
        <Field label="ผู้รับผิดชอบ" hint="งานชมรม = นักศึกษา, งานคณะหรือมหาวิทยาลัย = อาจารย์ที่ดูแล" wide>
          <select value={f.created_by} onChange={set('created_by')}><option value="">เลือกผู้รับผิดชอบ</option>
            {(holders.data || []).map((u) => <option key={u.user_id} value={u.user_id}>{u.full_name} ({u.role})</option>)}</select></Field>
        <Field label="เจ้าของงาน"><select value={f.owner_type} onChange={set('owner_type')}><option value="">ไม่ระบุ</option>{OWNER_TYPES.map((t) => <option key={t}>{t}</option>)}</select></Field>
        <Field label="ประเภทงาน"><select value={f.project_type} onChange={set('project_type')}><option value="">ไม่ระบุ</option>{PROJECT_TYPES.map((t) => <option key={t}>{t}</option>)}</select></Field>
        <fieldset className="pick wide">
          <legend>อาจารย์ฝ่ายกิจการนักศึกษาที่ดูแล <span className="hint">(เห็นงบและบิลของโครงการนี้)</span></legend>
          <div className="chips">
            {(staffList.data || []).map((u) => {
              const on = chosen.includes(u.user_id);
              return (
                <label key={u.user_id} className={'chip-opt' + (on ? ' on' : '')}>
                  <input type="checkbox" checked={on} onChange={() => setAdvisors(on ? chosen.filter((x) => x !== u.user_id) : [...chosen, u.user_id])} />
                  <span>{u.full_name}<small>{roleLabel(u.role)}</small></span>
                </label>
              );
            })}
          </div>
        </fieldset>
        <Field label="งบที่ได้รับ (บาท)"><input type="number" min={0} value={f.budget_amount} onChange={set('budget_amount')} /></Field>
        <Field label="ปีงบประมาณ"><input type="number" value={f.fiscal_year} onChange={set('fiscal_year')} /></Field>
      </div>
      <Msg text={err || holders.error} />
      <div className="row spread"><button type="button" className="btn ghost" onClick={onCancel}>ยกเลิก</button>
        <button className="btn" disabled={busy}>{busy ? 'กำลังบันทึก' : 'บันทึก'}</button></div>
    </form>
  );
}
