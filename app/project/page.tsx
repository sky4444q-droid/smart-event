'use client';
import { Suspense, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import Shell, { Skeleton } from '@/components/Shell';
import { BudgetBar, ConfirmButton, Empty, Field, FileLink, Modal, Msg, Tag, useAsync } from '@/components/ui';
import { ProjectForm } from '@/components/ProjectForm';
import { sb, q, uploadFile } from '@/lib/db';
import { useSession } from '@/lib/session';
import { EXPENSE_CATEGORIES, PARTICIPANT_ROLES, bkk, isStaff, roleLabel, money, span, thaiDate } from '@/lib/fmt';

function ProjectDetail() {
  const id = useSearchParams().get('id') || '';
  const { user } = useSession();
  const staff = isStaff(user?.role);
  const [editing, setEditing] = useState(false);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  const data = useAsync(async () => {
    // งบอ่านผ่านวิวที่เช็คสิทธิ์ (ทีมงาน อาจารย์ที่ดูแล หัวหน้าฝ่าย) ผู้เข้าร่วมทั่วไปจะได้ค่าว่าง
    const [p, money, expenses, bookings, people, certs] = await Promise.all([
      q<any>(sb.from('projects').select('project_id,title,description,created_by,owner_type,project_type,fiscal_year,owner:users(full_name,role)').eq('project_id', id).maybeSingle()),
      q<any[]>(sb.from('v_project_budget_summary').select('total_budget,total_spent').eq('project_id', id)),
      q<any[]>(sb.from('expenses').select('*').eq('project_id', id).order('created_at', { ascending: false })),
      q<any[]>(sb.from('bookings').select('booking_id,start_time,end_time,status,cost,venues(name)').eq('project_id', id).order('start_time', { ascending: false })),
      q<any[]>(sb.from('project_participants').select('participant_id,role_in_project,joined_at,student_id,users(full_name,student_code)').eq('project_id', id).order('joined_at')),
      q<any[]>(sb.from('certificates').select('certificate_id,student_id,issued_date,certificate_url,users(full_name)').eq('project_id', id)),
    ]);
    return { p: p && { ...p, budget_amount: money[0]?.total_budget ?? null }, team: money.length > 0, expenses, bookings, people, certs };
  }, [id]);

  const d = data.data;
  if (data.loading && !d) return <Skeleton rows={4} />;
  if (data.error) return <Msg text={data.error} />;
  if (!d?.p) return <Empty>ไม่พบโครงการนี้ <Link href="/projects/" className="link">กลับไปหน้าโครงการ</Link></Empty>;

  const p = d.p;
  const holder = user?.user_id === p.created_by;
  const canEdit = holder || staff;
  const spent = d.expenses.reduce((s, e) => s + Number(e.amount), 0);
  const budget = Number(p.budget_amount);
  const ok = (m: string) => { setMsg(m); setErr(''); data.reload(); };
  const fail = (x: any) => { setErr(x.message); setMsg(''); };

  return (
    <>
      <div className="row spread">
        <div>
          <h1 className="page-title">{p.title}</h1>
          <p className="lead">{[p.owner_type, p.project_type, p.fiscal_year && `ปีงบ ${p.fiscal_year}`, p.owner && `ผู้รับผิดชอบ ${p.owner.full_name} (${roleLabel(p.owner.role)})`].filter(Boolean).join(' · ')}</p>
        </div>
        {staff && <button className="btn ghost small" onClick={() => setEditing(true)}>แก้ไขโครงการ / งบ</button>}
      </div>
      {p.description && <p style={{ marginBottom: 12 }}>{p.description}</p>}

      {d.team ? <HpBar budget={budget} spent={spent} />
        : <div className="note">งบประมาณและบิลของโครงการนี้เปิดให้เฉพาะผู้รับผิดชอบ คณะกรรมการ อาจารย์ที่ปรึกษา และหัวหน้าฝ่ายกิจการนักศึกษา</div>}
      <Msg text={msg} kind="good" /><Msg text={err} />

      {/* บิลที่ใช้จ่าย (เฉพาะทีมงาน) */}
      {d.team && <div className="section">
        <div className="row spread"><h2>บิลที่ใช้ไป</h2><span className="meta">{d.expenses.length} บิล</span></div>
        {d.team && <ExpenseForm projectId={id} onDone={() => ok('อัปบิลแล้ว ระบบหักงบให้แล้ว')} />}
        <div className="bills">
          {d.expenses.length === 0 && <Empty>ยังไม่มีบิล งบยังเต็มหลอด</Empty>}
          {d.expenses.map((e) => (
            <div key={e.expense_id} className="bill">
              <div className="bill-main">
                <b>{e.description || e.category}</b>
                <span className="meta">{e.category} · {thaiDate(bkk(e.created_at).date)}{e.is_onsite && ' · จ่ายหน้างาน'}</span>
              </div>
              <div className="bill-side">
                <b className="num">−{money(e.amount)}</b>
                {e.receipt_url ? <FileLink url={e.receipt_url}>ดูบิล</FileLink> : <span className="tag no">ไม่มีบิล</span>}
              </div>
            </div>
          ))}
        </div>
      </div>}

      {/* การจอง */}
      <div className="section">
        <h2>สถานที่และอุปกรณ์ที่จอง</h2>
        <div className="list">
          {d.bookings.length === 0 && <Empty>ยังไม่มีการจอง</Empty>}
          {d.bookings.map((b) => (
            <div key={b.booking_id} className="card row spread">
              <div><b>{b.venues?.name || 'ยืมอุปกรณ์'}</b><div className="meta">{span(b.start_time, b.end_time)}{Number(b.cost) > 0 && ` · ${money(b.cost)}`}</div></div>
              <Tag s={b.status} />
            </div>
          ))}
        </div>
      </div>

      {/* ผู้เข้าร่วม + เกียรติบัตร */}
      <div className="section">
        <h2>ผู้เข้าร่วมและเกียรติบัตร</h2>
        {canEdit && <AddParticipant projectId={id} onDone={(n) => ok(`เพิ่ม ${n} แล้ว`)} onError={fail} />}
        <div className="list">
          {d.people.length === 0 && <Empty>ยังไม่มีผู้เข้าร่วม</Empty>}
          {d.people.map((m) => {
            const cert = d.certs.find((c) => c.student_id === m.student_id);
            return (
              <div key={m.participant_id} className="card">
                <div className="row spread">
                  <div><b>{m.users?.full_name}</b><div className="meta">{[m.users?.student_code, m.role_in_project].filter(Boolean).join(' · ')}</div></div>
                  {canEdit && m.role_in_project !== 'อาจารย์ที่ดูแล' && (
                    <select aria-label={`ตำแหน่งของ ${m.users?.full_name}`} value={m.role_in_project} className="role-pick"
                      onChange={async (e) => {
                        try { await q(sb.from('project_participants').update({ role_in_project: e.target.value }).eq('participant_id', m.participant_id)); ok(`ตั้ง ${m.users?.full_name} เป็น${e.target.value}แล้ว`); } catch (x) { fail(x); }
                      }}>
                      {PARTICIPANT_ROLES.map((r) => <option key={r}>{r}</option>)}
                    </select>
                  )}
                  {cert ? <FileLink url={cert.certificate_url}>เกียรติบัตร</FileLink>
                    : (d.team || m.student_id === user?.user_id) && <span className="tag off">ยังไม่มีเกียรติบัตร</span>}
                </div>
                {(staff || canEdit) && (
                  <div className="row actions">
                    {staff && !cert && (
                      <label className="btn small">ออกเกียรติบัตร (อัปโหลดไฟล์)
                        <input type="file" accept=".pdf,image/*" hidden onChange={async (e) => {
                          const f = e.target.files?.[0]; if (!f) return;
                          try {
                            const url = await uploadFile(f, 'certificates');
                            await q(sb.from('certificates').insert({ student_id: m.student_id, project_id: id, certificate_url: url }));
                            ok(`ออกเกียรติบัตรให้ ${m.users?.full_name} แล้ว`);
                          } catch (x) { fail(x); }
                        }} />
                      </label>
                    )}
                    {canEdit && <ConfirmButton confirmText="กดอีกครั้งเพื่อนำออก" onConfirm={async () => {
                      try { await q(sb.from('project_participants').delete().eq('participant_id', m.participant_id)); ok(`นำ ${m.users?.full_name} ออกแล้ว`); } catch (x) { fail(x); }
                    }}>นำออก</ConfirmButton>}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      <Modal open={editing} onClose={() => setEditing(false)} title="แก้ไขโครงการ">
        <ProjectForm p={p} onCancel={() => setEditing(false)} onSaved={(m) => { setEditing(false); ok(m); }} />
      </Modal>
    </>
  );
}

/** หลอดงบแบบหลอดพลัง: เต็มเมื่อยังไม่ใช้ ลดลงเรื่อยๆ ตามบิล เปลี่ยนสีเมื่อใกล้หมด */
function HpBar({ budget, spent }: { budget: number; spent: number }) {
  const left = budget - spent;
  const pct = budget > 0 ? Math.max(0, Math.min(100, (left / budget) * 100)) : 0;
  const tone = left < 0 ? 'out' : pct <= 20 ? 'low' : pct <= 50 ? 'mid' : 'full';
  return (
    <section className={'hp ' + tone} aria-label="งบประมาณคงเหลือ">
      <div className="hp-top">
        <div><span className="hp-lbl">งบคงเหลือ</span><b className="hp-left">{left < 0 ? 'เกินงบ ' + money(-left) : money(left)}</b></div>
        <div className="hp-total">จากงบ {money(budget)}</div>
      </div>
      <div className="hp-track" role="meter" aria-valuemin={0} aria-valuemax={budget} aria-valuenow={Math.max(0, left)}>
        <span className="hp-fill" style={{ width: pct + '%' }} />
        {[25, 50, 75].map((t) => <i key={t} style={{ left: t + '%' }} />)}
      </div>
      <div className="hp-foot"><span>ใช้ไป {money(spent)}</span><span>{Math.round(pct)}%</span></div>
    </section>
  );
}

function ExpenseForm({ projectId, onDone }: { projectId: string; onDone: () => void }) {
  const [f, setF] = useState({ description: '', category: EXPENSE_CATEGORIES[0], amount: '', is_onsite: false });
  const [file, setFile] = useState<File | null>(null);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState(false);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!f.description.trim()) return setErr('กรุณาระบุว่าซื้ออะไร');
    if (!file) return setErr('กรุณาแนบรูปบิลหรือใบเสร็จ');
    if (!(Number(f.amount) > 0)) return setErr('กรุณาใส่ยอดเงินมากกว่า 0');
    setBusy(true); setErr('');
    try {
      const receipt_url = file ? await uploadFile(file, 'receipts') : null;
      await q(sb.from('expenses').insert({ project_id: projectId, description: f.description.trim(), category: f.category, amount: Number(f.amount), is_onsite: f.is_onsite, receipt_url }));
      setF({ description: '', category: EXPENSE_CATEGORIES[0], amount: '', is_onsite: false }); setFile(null); setOpen(false);
      onDone();
    } catch (x: any) { setErr(x.message); }
    setBusy(false);
  }

  if (!open) return <button className="btn" style={{ margin: '4px 0 10px' }} onClick={() => setOpen(true)}>+ อัปบิล (ถ่ายรูปใบเสร็จ)</button>;
  return (
    <form className="panel" onSubmit={save} noValidate>
      <div className="grid">
        <Field label="ซื้ออะไร" wide><input value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} placeholder="เช่น น้ำดื่ม 10 แพ็ค" /></Field>
        <Field label="หมวด"><select value={f.category} onChange={(e) => setF({ ...f, category: e.target.value })}>{EXPENSE_CATEGORIES.map((c) => <option key={c}>{c}</option>)}</select></Field>
        <Field label="ยอดเงิน (บาท)"><input type="number" min={0} step="0.01" inputMode="decimal" value={f.amount} onChange={(e) => setF({ ...f, amount: e.target.value })} /></Field>
        <Field label="รูปบิล / ใบเสร็จ" wide><input type="file" accept="image/*,.pdf" capture="environment" onChange={(e) => setFile(e.target.files?.[0] || null)} /></Field>
        <label className="check wide"><input type="checkbox" checked={f.is_onsite} onChange={(e) => setF({ ...f, is_onsite: e.target.checked })} />จ่ายหน้างาน</label>
      </div>
      <Msg text={err} />
      <div className="row actions"><button className="btn" disabled={busy}>{busy ? 'กำลังอัป' : 'อัปบิล'}</button>
        <button type="button" className="btn ghost" onClick={() => setOpen(false)}>ยกเลิก</button></div>
    </form>
  );
}

function AddParticipant({ projectId, onDone, onError }: any) {
  const [code, setCode] = useState('');
  const [role, setRole] = useState(PARTICIPANT_ROLES[0]);
  return (
    <form className="row" style={{ margin: '8px 0' }} onSubmit={async (e) => {
      e.preventDefault();
      try {
        const u = (await q<any[]>(sb.from('users').select('user_id,full_name').eq('student_code', code.trim())))[0];
        if (!u) throw new Error('ไม่พบนักศึกษารหัสนี้');
        await q(sb.from('project_participants').insert({ project_id: projectId, student_id: u.user_id, role_in_project: role }));
        setCode(''); onDone(u.full_name);
      } catch (x) { onError(x); }
    }}>
      <input aria-label="รหัสนักศึกษา" placeholder="รหัสนักศึกษา" value={code} onChange={(e) => setCode(e.target.value)} inputMode="numeric"
        style={{ flex: '1 1 140px', minHeight: 44, padding: '9px 11px', border: '1px solid var(--line)', borderRadius: 10 }} />
      <select aria-label="บทบาทในโครงการ" value={role} onChange={(e) => setRole(e.target.value)} style={{ minHeight: 44, padding: '9px 11px', border: '1px solid var(--line)', borderRadius: 10 }}>
        {PARTICIPANT_ROLES.map((r) => <option key={r}>{r}</option>)}</select>
      <button className="btn small">เพิ่มผู้เข้าร่วม</button>
    </form>
  );
}

export default function Page() {
  return (
    <Shell title="">
      <Suspense><ProjectDetail /></Suspense>
    </Shell>
  );
}
