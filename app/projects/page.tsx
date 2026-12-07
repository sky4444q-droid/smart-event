'use client';
import Link from 'next/link';
import { useState } from 'react';
import Shell, { Skeleton } from '@/components/Shell';
import { BudgetBar, Empty, Field, Modal, Msg, useAsync } from '@/components/ui';
import { ProjectForm } from '@/components/ProjectForm';
import { sb, q } from '@/lib/db';
import { useSession } from '@/lib/session';
import { OWNER_TYPES, PROJECT_TYPES, isStaff, seesAll, money } from '@/lib/fmt';

export default function ProjectsPage() {
  const { user } = useSession();
  const staff = isStaff(user?.role);
  const [owner, setOwner] = useState('');
  const [ptype, setPtype] = useState('');
  const [text, setText] = useState('');
  const [creating, setCreating] = useState(false);
  const [msg, setMsg] = useState('');

  const list = useAsync(async () => {
    if (!user) return [];
    // รายชื่อโครงการมาจากตาราง projects (RLS กรองให้แล้ว) ส่วนงบมาจากวิวที่เปิดให้เฉพาะทีมงาน
    const [projects, budgets] = await Promise.all([
      q<any[]>(sb.from('projects').select('project_id,title,owner_type,project_type,fiscal_year,owner:users(full_name)').order('project_id')),
      q<any[]>(sb.from('v_project_budget_summary').select('project_id,total_budget,total_spent,remaining_budget')),
    ]);
    const money = new Map(budgets.map((b) => [b.project_id, b]));
    return projects.map((p) => ({ ...p, project_title: p.title, creator_name: p.owner?.full_name, money: money.get(p.project_id) || null }));
  }, [user?.user_id, staff]);

  const rows = (list.data || []).filter((p) => (!owner || p.owner_type === owner) && (!ptype || p.project_type === ptype)
    && (!text || p.project_title.toLowerCase().includes(text.toLowerCase())));

  return (
    <Shell title={seesAll(user?.role) ? 'โครงการทั้งหมด' : staff ? 'ชมรมและงานที่ฉันดูแล' : user?.role === 'อาจารย์' ? 'งานที่ฉันดูแล' : 'โครงการ'}
      lead={seesAll(user?.role) ? 'สร้างโครงการ ตั้งงบ และดูการใช้เงินของทุกโครงการ' : staff ? 'เห็นเฉพาะชมรมและงานที่คุณเป็นอาจารย์ที่ดูแล' : user?.role === 'อาจารย์' ? 'งานของคณะหรือมหาวิทยาลัยที่คุณเป็นผู้รับผิดชอบ' : 'โครงการที่คุณรับผิดชอบหรือเข้าร่วม'}>
      {seesAll(user?.role) && <button className="btn" onClick={() => setCreating(true)}>สร้างโครงการ</button>}
      <div className="panel" style={{ marginTop: staff ? 12 : 0 }}><div className="grid three">
        <Field label="ค้นหา"><input value={text} onChange={(e) => setText(e.target.value)} placeholder="ชื่อโครงการ" /></Field>
        <Field label="เจ้าของงาน"><select value={owner} onChange={(e) => setOwner(e.target.value)}><option value="">ทั้งหมด</option>{OWNER_TYPES.map((t) => <option key={t}>{t}</option>)}</select></Field>
        <Field label="ประเภทงาน"><select value={ptype} onChange={(e) => setPtype(e.target.value)}><option value="">ทั้งหมด</option>{PROJECT_TYPES.map((t) => <option key={t}>{t}</option>)}</select></Field>
      </div></div>
      <Msg text={msg} kind="good" /><Msg text={list.error} />
      <div className="list two">
        {list.loading && !list.data && <Skeleton rows={4} />}
        {list.data && rows.length === 0 && <Empty>{list.data.length ? 'ไม่พบโครงการตามตัวกรอง' : 'ยังไม่มีโครงการที่คุณถืองบหรือเข้าร่วม'}</Empty>}
        {rows.map((p) => (
          <Link key={p.project_id} href={'/project/?id=' + encodeURIComponent(p.project_id)} className="card" style={{ textDecoration: 'none' }}>
            <h3>{p.project_title}</h3>
            <p className="meta">{[p.owner_type, p.project_type, p.fiscal_year && `ปีงบ ${p.fiscal_year}`, p.creator_name && `ผู้รับผิดชอบ ${p.creator_name}`].filter(Boolean).join(' · ')}</p>
            {p.money ? <>
              <BudgetBar budget={Number(p.money.total_budget)} spent={Number(p.money.total_spent)} />
              <p className="meta">ใช้ไป {money(p.money.total_spent)} จาก {money(p.money.total_budget)} · {Number(p.money.remaining_budget) < 0 ? <b style={{ color: 'var(--no)' }}>เกินงบ {money(-p.money.remaining_budget)}</b> : `เหลือ ${money(p.money.remaining_budget)}`}</p>
            </> : <p className="meta">งบประมาณเปิดให้เฉพาะผู้รับผิดชอบ คณะกรรมการ และอาจารย์ที่ปรึกษา</p>}
          </Link>
        ))}
      </div>
      <Modal open={creating} onClose={() => setCreating(false)} title="สร้างโครงการ">
        <ProjectForm onCancel={() => setCreating(false)} onSaved={(m) => { setCreating(false); setMsg(m); list.reload(); }} />
      </Modal>
    </Shell>
  );
}
