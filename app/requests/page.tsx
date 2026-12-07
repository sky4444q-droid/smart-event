'use client';
import { useState } from 'react';
import Shell, { Skeleton } from '@/components/Shell';
import Icon from '@/components/Icon';
import { Empty, Field, FileLink, Msg, Tag, useAsync } from '@/components/ui';
import { sb, q, uploadFile } from '@/lib/db';
import { withTitles } from '@/lib/projects';
import { useSession } from '@/lib/session';
import { REQUEST_TYPES, dateSpan, span, iso, toMin, today, timeOptions, bkk, thaiDate } from '@/lib/fmt';

const SELECT = 'request_id,request_type,start_time,end_time,reason,evidence_url,status,teacher_note,acknowledged_at,created_at,project_id,course_code,' +
  'student:users!student_requests_student_id_fkey(full_name,student_code,major),' +
  'teacher:users!student_requests_teacher_id_fkey(full_name),courses(course_name)';

const DOC_ASKS = ['ขอใบรับรองแพทย์', 'ขอใบเสร็จร้านขายยาหรือรูปยาที่ซื้อ', 'ขอหนังสือรับรองจากผู้ปกครอง', 'ขอหลักฐานการเข้าร่วมกิจกรรม'];

const when = (r: any) => r.request_type === 'เช็คเวลากิจกรรม' ? span(r.start_time, r.end_time) : dateSpan(r.start_time, r.end_time);

export default function RequestsPage() {
  const { user } = useSession();
  const teacher = user?.role === 'อาจารย์';
  return (
    <Shell
      title={teacher ? 'ใบคำร้องนักศึกษา' : 'ใบคำร้อง'}
      lead={teacher ? 'ใบลาและใบเช็คเวลากิจกรรมที่นักศึกษาส่งถึงคุณ' : 'ส่งใบลาหรือใบเช็คเวลากิจกรรมให้อาจารย์ประจำวิชากดรับทราบ'}
      allow={(r) => r === 'นักศึกษา' || r === 'อาจารย์'}>
      {user && (teacher ? <TeacherInbox userId={user.user_id} /> : <StudentRequests userId={user.user_id} />)}
    </Shell>
  );
}

/* ---------- ฝั่งนักศึกษา ---------- */
function StudentRequests({ userId }: { userId: string }) {
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');
  const data = useAsync(async () => {
    const [list, courses, projects] = await Promise.all([
      q<any[]>(sb.from('student_requests').select(SELECT).eq('student_id', userId).order('created_at', { ascending: false })).then(withTitles),
      q<any[]>(sb.from('courses').select('course_code,course_name,teacher_id,teacher:users!courses_teacher_id_fkey(full_name)').order('course_code')),
      // โครงการที่นักศึกษามีชื่ออยู่ (ทุกตำแหน่ง) คืนแค่รหัสกับชื่อ ไว้เลือกในใบเช็คเวลากิจกรรม
      q<any[]>(sb.rpc('fn_my_activity_projects')),
    ]);
    return { list, courses, projects };
  }, [userId]);

  async function attach(r: any, file: File) {
    try {
      const url = await uploadFile(file, 'requests');
      await q(sb.from('student_requests').update({ evidence_url: url }).eq('request_id', r.request_id));
      setMsg(`แนบเอกสารใน ${r.request_id} แล้ว ส่งกลับไปให้อาจารย์รับทราบอีกครั้ง`); setErr(''); data.reload();
    } catch (x: any) { setErr(x.message); }
  }

  return (
    <>
      {data.data && <NewRequest userId={userId} courses={data.data.courses} projects={data.data.projects}
        onDone={(id) => { setMsg(`ส่ง ${id} แล้ว รออาจารย์รับทราบ`); setErr(''); data.reload(); }} />}
      <Msg text={msg} kind="good" /><Msg text={err || data.error} />
      <div className="section"><h2>ใบคำร้องของฉัน</h2>
        <div className="list two">
          {data.loading && !data.data && <Skeleton rows={2} />}
          {data.data?.list.length === 0 && <Empty>ยังไม่มีใบคำร้อง ส่งใบแรกได้จากฟอร์มด้านบน</Empty>}
          {data.data?.list.map((r) => (
            <RequestCard key={r.request_id} r={r}>
              {r.status !== 'รับทราบแล้ว' && (
                <label className={'btn small ' + (r.status === 'ขอเอกสารเพิ่ม' ? '' : 'ghost')}>
                  {r.evidence_url ? 'แนบไฟล์ใหม่' : 'แนบเอกสาร'}
                  <input type="file" accept="image/*,.pdf" hidden onChange={(e) => e.target.files?.[0] && attach(r, e.target.files[0])} />
                </label>
              )}
            </RequestCard>
          ))}
        </div>
      </div>
    </>
  );
}

function NewRequest({ userId, courses, projects, onDone }: any) {
  const [type, setType] = useState('ลาป่วย');
  const [picked, setPicked] = useState<string[]>([]);
  const [from, setFrom] = useState(today());
  const [to, setTo] = useState(today());
  const [s, setS] = useState('09:00');
  const [e, setE] = useState('12:00');
  const [project, setProject] = useState('');
  const [reason, setReason] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const activity = type === 'เช็คเวลากิจกรรม';

  async function submit(ev: React.FormEvent) {
    ev.preventDefault();
    if (!picked.length) return setErr('กรุณาเลือกวิชาอย่างน้อย 1 วิชา');
    if (activity && !project) return setErr('กรุณาเลือกโครงการที่ไปทำกิจกรรม');
    if (activity && toMin(e) <= toMin(s)) return setErr('เวลาสิ้นสุดต้องหลังเวลาเริ่ม');
    if (!activity && to < from) return setErr('วันสิ้นสุดต้องไม่ก่อนวันเริ่ม');
    if (!reason.trim()) return setErr(activity ? 'กรุณาระบุรายละเอียดกิจกรรม' : 'กรุณาระบุเหตุผลการลา');
    setBusy(true); setErr('');
    try {
      const evidence_url = file ? await uploadFile(file, 'requests') : null;
      // ส่ง 1 ใบต่อ 1 วิชา ระบบส่งถึงอาจารย์ผู้สอนวิชานั้นให้เอง
      const rows = courses.filter((c: any) => picked.includes(c.course_code)).map((c: any) => ({
        student_id: userId, teacher_id: c.teacher_id, course_code: c.course_code, request_type: type, reason: reason.trim(), evidence_url,
        project_id: activity ? project : null,
        start_time: activity ? iso(from, s) : iso(from, '00:00'),
        end_time: activity ? iso(from, e) : iso(to, '23:59'),
      }));
      const saved = await q<any[]>(sb.from('student_requests').insert(rows).select('request_id'));
      setReason(''); setFile(null); setPicked([]);
      onDone(saved.map((x) => x.request_id).join(', '));
    } catch (x: any) { setErr(x.message); }
    setBusy(false);
  }

  return (
    <form className="panel" onSubmit={submit} noValidate>
      <h2>ส่งใบคำร้องใหม่</h2>
      <div className="grid" style={{ marginTop: 10 }}>
        <Field label="ประเภท"><select value={type} onChange={(x) => setType(x.target.value)}>{REQUEST_TYPES.map((t) => <option key={t}>{t}</option>)}</select></Field>
        <fieldset className="pick wide">
          <legend>วิชาที่ขาดเรียน <span className="hint">(เลือกได้หลายวิชา ระบบส่งถึงอาจารย์ผู้สอนให้เอง)</span></legend>
          <div className="chips">
            {courses.length === 0 && <span className="meta">ยังไม่มีรายวิชาในระบบ</span>}
            {courses.map((c: any) => {
              const on = picked.includes(c.course_code);
              return (
                <label key={c.course_code} className={'chip-opt' + (on ? ' on' : '')}>
                  <input type="checkbox" checked={on} onChange={() => setPicked(on ? picked.filter((x) => x !== c.course_code) : [...picked, c.course_code])} />
                  <span><b>{c.course_code}</b> {c.course_name}{c.teacher && <small>{c.teacher.full_name}</small>}</span>
                </label>
              );
            })}
          </div>
        </fieldset>
        {activity ? <>
          <Field label="โครงการ" wide><select value={project} onChange={(x) => setProject(x.target.value)}>
            <option value="">เลือกโครงการ</option>{projects.map((p: any) => <option key={p.project_id} value={p.project_id}>{p.title}</option>)}</select></Field>
          <Field label="วันที่" wide><input type="date" value={from} onChange={(x) => setFrom(x.target.value)} /></Field>
          <Field label="ตั้งแต่"><select value={s} onChange={(x) => setS(x.target.value)}>{timeOptions(360, 1350).map((t) => <option key={t}>{t}</option>)}</select></Field>
          <Field label="ถึง"><select value={e} onChange={(x) => setE(x.target.value)}>{timeOptions(390, 1380).map((t) => <option key={t}>{t}</option>)}</select></Field>
        </> : <>
          <Field label="ลาวันที่"><input type="date" value={from} onChange={(x) => { setFrom(x.target.value); if (to < x.target.value) setTo(x.target.value); }} /></Field>
          <Field label="ถึงวันที่"><input type="date" value={to} min={from} onChange={(x) => setTo(x.target.value)} /></Field>
        </>}
        <Field label={activity ? 'รายละเอียดกิจกรรม' : 'เหตุผล'} wide>
          <textarea value={reason} onChange={(x) => setReason(x.target.value)} placeholder={activity ? 'เช่น เป็นสตาฟงานเปิดบ้านวิชาการ' : 'เช่น มีไข้ ไปพบแพทย์'} /></Field>
        <Field label="แนบเอกสาร" hint={type === 'ลาป่วย' ? '(ใบรับรองแพทย์ ส่งทีหลังได้)' : '(ไม่บังคับ)'} wide>
          <input type="file" accept="image/*,.pdf" onChange={(x) => setFile(x.target.files?.[0] || null)} /></Field>
      </div>
      <Msg text={err} />
      <button className="btn actions" disabled={busy}>{busy ? 'กำลังส่ง' : picked.length > 1 ? `ส่งใบคำร้อง ${picked.length} วิชา` : 'ส่งใบคำร้อง'}</button>
    </form>
  );
}

function RequestCard({ r, showStudent, children }: { r: any; showStudent?: boolean; children?: React.ReactNode }) {
  return (
    <article className="card">
      <div className="row spread"><h3>{r.request_type}{showStudent && ` · ${r.student?.full_name}`}</h3><Tag s={r.status} /></div>
      <p className="meta">{when(r)}</p>
      <dl className="kv">
        <dt>เลขที่</dt><dd>{r.request_id}</dd>
        {showStudent ? <><dt>รหัส</dt><dd>{r.student?.student_code} {r.student?.major && `· ${r.student.major}`}</dd></>
          : <><dt>ถึง</dt><dd>{r.teacher?.full_name}</dd></>}
        {r.course_code && <><dt>วิชา</dt><dd>{r.course_code}{r.courses && ` ${r.courses.course_name}`}</dd></>}
        {r.projects && <><dt>โครงการ</dt><dd>{r.projects.title}</dd></>}
        {r.reason && <><dt>{r.request_type === 'เช็คเวลากิจกรรม' ? 'กิจกรรม' : 'เหตุผล'}</dt><dd>{r.reason}</dd></>}
        <dt>เอกสาร</dt><dd>{r.evidence_url ? <span className="tag ok">แนบแล้ว</span> : <span className="tag off">ยังไม่แนบ</span>}</dd>
        <dt>ส่งเมื่อ</dt><dd>{thaiDate(bkk(r.created_at).date)}</dd>
      </dl>
      {r.teacher_note && <div className="note">อาจารย์: {r.teacher_note}
        {r.evidence_url && r.status === 'รอรับทราบ' && <b> · นักศึกษาส่งเอกสารเพิ่มแล้ว</b>}</div>}
      {r.evidence_url && (
        <FileLink url={r.evidence_url}><span className="doc-btn"><Icon name="file" size={18} />ดูเอกสารที่แนบมา</span></FileLink>
      )}
      {children && <div className="row actions">{children}</div>}
    </article>
  );
}

/* ---------- ฝั่งอาจารย์ ---------- */
function TeacherInbox({ userId }: { userId: string }) {
  const [status, setStatus] = useState('รอรับทราบ');
  const [type, setType] = useState('');
  const [asking, setAsking] = useState<string | null>(null);
  const [note, setNote] = useState('ขอใบรับรองแพทย์ด้วย');
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  const list = useAsync(() => {
    let r = sb.from('student_requests').select(SELECT).eq('teacher_id', userId).order('created_at', { ascending: false });
    if (status) r = r.eq('status', status);
    if (type) r = r.eq('request_type', type);
    return q<any[]>(r).then(withTitles);
  }, [userId, status, type]);

  async function update(id: string, patch: any, done: string) {
    try { await q(sb.from('student_requests').update(patch).eq('request_id', id)); setMsg(done); setErr(''); setAsking(null); list.reload(); }
    catch (x: any) { setErr(x.message); }
  }

  return (
    <>
      <div className="panel"><div className="grid">
        <Field label="สถานะ"><select value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="รอรับทราบ">รอรับทราบ</option><option value="ขอเอกสารเพิ่ม">ขอเอกสารเพิ่ม</option><option value="รับทราบแล้ว">รับทราบแล้ว</option><option value="">ทั้งหมด</option></select></Field>
        <Field label="ประเภท"><select value={type} onChange={(e) => setType(e.target.value)}><option value="">ทุกประเภท</option>{REQUEST_TYPES.map((t) => <option key={t}>{t}</option>)}</select></Field>
      </div></div>
      <Msg text={msg} kind="good" /><Msg text={err || list.error} />
      <div className="list two">
        {list.loading && !list.data && <Skeleton rows={2} />}
        {list.data?.length === 0 && <Empty>ไม่มีใบคำร้องในสถานะนี้</Empty>}
        {list.data?.map((r) => (
          <RequestCard key={r.request_id} r={r} showStudent>
            {r.status === 'ขอเอกสารเพิ่ม' && asking !== r.request_id && <>
              <span className="meta" style={{ width: '100%' }}>รอนักศึกษาส่งเอกสาร ถ้าไม่ต้องการแล้วกดรับทราบได้เลย</span>
              <button className="btn ghost small" onClick={() => update(r.request_id, { status: 'รับทราบแล้ว' }, `รับทราบ ${r.request_id} แล้ว`)}>รับทราบโดยไม่ต้องรอเอกสาร</button>
            </>}
            {r.status === 'รอรับทราบ' && asking !== r.request_id && <>
              <button className="btn ok small" onClick={() => update(r.request_id, { status: 'รับทราบแล้ว' }, `รับทราบ ${r.request_id} แล้ว`)}>รับทราบ</button>
              <button className="btn ghost small" onClick={() => { setAsking(r.request_id); setNote(r.request_type === 'ลาป่วย' ? DOC_ASKS[0] : ''); }}>ขอหลักฐานเพิ่ม</button>
            </>}
            {asking === r.request_id && (
              <div style={{ width: '100%', display: 'grid', gap: 8 }}>
                <div className="act-chips" role="group" aria-label="เลือกเอกสารที่ต้องการ">
                  {DOC_ASKS.map((d) => <button key={d} type="button" aria-pressed={note === d} onClick={() => setNote(d)}>{d}</button>)}
                </div>
                <Field label="ข้อความถึงนักศึกษา"><input value={note} onChange={(e) => setNote(e.target.value)} placeholder="หรือพิมพ์เอง" /></Field>
                <div className="row">
                  <button className="btn small" disabled={!note.trim()} onClick={() => update(r.request_id, { status: 'ขอเอกสารเพิ่ม', teacher_note: note.trim() }, `ส่งคำขอเอกสารถึง ${r.student?.full_name} แล้ว`)}>ส่งคำขอ</button>
                  <button className="btn ghost small" onClick={() => setAsking(null)}>ยกเลิก</button>
                </div>
              </div>
            )}
          </RequestCard>
        ))}
      </div>
    </>
  );
}
