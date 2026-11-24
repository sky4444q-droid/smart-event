'use client';
import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import Shell, { Skeleton } from '@/components/Shell';
import { Field, Msg, Modal, useAsync } from '@/components/ui';
import Icon from '@/components/Icon';
import MonthCalendar from '@/components/MonthCalendar';
import { EquipmentPicker, Stock, Cart, loadStock, cartItems } from '@/components/booking';
import { sb, q } from '@/lib/db';
import { useSession } from '@/lib/session';
import { isStaff, bkk, iso, toMin, today, thaiDate, timeOptions, money } from '@/lib/fmt';

/** เลื่อนวัน (YYYY-MM-DD) ไป n วัน ตามเวลาไทย */
const shiftDay = (d: string, n: number) =>
  new Date(new Date(d + 'T12:00:00+07:00').getTime() + n * 86400000).toLocaleString('sv-SE', { timeZone: 'Asia/Bangkok' }).slice(0, 10);

const START_TIMES = timeOptions(6 * 60, 22 * 60 + 30);
const END_TIMES = timeOptions(6 * 60 + 30, 23 * 60);

/** โครงการที่ผู้ใช้เกี่ยวข้อง: ถืองบหรือเข้าร่วม (ฝ่ายกิจการนักศึกษาเห็นทุกโครงการ) */
async function myProjects(user: any): Promise<any[]> {
  if (!user) return [];
  const cols = 'project_id,title,owner_type';
  if (isStaff(user.role)) return q<any[]>(sb.from('projects').select(cols).order('project_id'));
  const [own, joined] = await Promise.all([
    q<any[]>(sb.from('projects').select(cols).eq('created_by', user.user_id)),
    q<any[]>(sb.from('project_participants').select('projects(' + cols + ')').eq('student_id', user.user_id)),
  ]);
  const all = [...own, ...joined.map((x) => x.projects).filter(Boolean)];
  return all.filter((p, i) => all.findIndex((x) => x.project_id === p.project_id) === i);
}

const KINDS = [
  { k: 'space', label: 'ห้องและพื้นที่กิจกรรม', icon: 'pin', match: (t: string) => t !== 'ล็อกร้านค้า' },
  { k: 'booth', label: 'ล็อกร้านค้า', icon: 'store', match: (t: string) => t === 'ล็อกร้านค้า' },
];

export default function BookPage() {
  const { user } = useSession();
  const router = useRouter();
  const [date, setDate] = useState(today(1));
  const [s, setS] = useState('10:00');
  const [e, setE] = useState('12:00');
  const [people, setPeople] = useState('');
  const [kind, setKind] = useState('space');
  const [showCal, setShowCal] = useState(false);
  useEffect(() => { if (new URLSearchParams(window.location.search).get('kind') === 'booth') setKind('booth'); }, []);
  const [pick, setPick] = useState<any>(null);

  const base = useAsync(async () => {
    const [venues, projects] = await Promise.all([
      q<any[]>(sb.from('venues').select('*').eq('is_active', true).order('venue_id')),
      myProjects(user),
    ]);
    return { venues, projects };
  }, [user?.user_id]);

  const slotErr = !date ? 'กรุณาเลือกวันที่' : toMin(e) <= toMin(s) ? 'เวลาสิ้นสุดต้องหลังเวลาเริ่ม'
    : new Date(iso(date, s)) <= new Date() ? 'เวลานี้ผ่านไปแล้ว เลือกเวลาที่ยังมาไม่ถึง' : '';

  const day = useAsync(async () => {
    if (!date) return [];
    // ดึงแค่ช่วงเวลาที่ไม่ว่าง ไม่เห็นว่าใครจองหรือจองให้โครงการไหน
    return q<any[]>(sb.rpc('fn_busy_slots', { p_from: iso(date, '00:00'), p_to: iso(date, '23:59') }));
  }, [date]);

  const all = useMemo(() => {
    if (!base.data || !day.data || slotErr) return [];
    const sMin = toMin(s), eMin = toMin(e), n = parseInt(people, 10) || 0;
    return base.data.venues.map((v) => {
      const open = toMin(v.open_time.slice(0, 5)), close = toMin(v.close_time.slice(0, 5));
      const busy = day.data!.filter((b) => b.venue_id === v.venue_id).map((b) => {
        const bs = bkk(b.start_time), be = bkk(b.end_time);
        return { s: bs.date < date ? 0 : bs.min, e: be.date > date ? 1440 : be.min, status: b.status };
      });
      let why = '';
      if ((v.available_from && date < v.available_from) || (v.available_to && date > v.available_to)) why = 'ไม่เปิดจองวันนี้';
      else if (sMin < open || eMin > close) why = `เปิด ${v.open_time.slice(0, 5)}–${v.close_time.slice(0, 5)} น.`;
      else if (busy.some((b) => b.s < eMin && b.e > sMin)) why = 'มีคนจองช่วงนี้แล้ว';
      else if (n && v.capacity && n > v.capacity) why = `จุได้แค่ ${v.capacity} คน`;
      return { v, open, close, busy, why };
    });
  }, [base.data, day.data, s, e, people, date, slotErr]);

  const cur = KINDS.find((x) => x.k === kind)!;
  const rows = all.filter((r) => cur.match(r.v.venue_type));
  const free = rows.filter((r) => !r.why).sort((a, b) => (a.v.capacity || 1e9) - (b.v.capacity || 1e9));
  const taken = rows.filter((r) => r.why);

  return (
    <Shell title="">
      <section className="finder">
        <h1 className="finder-title">จองห้อง จองพื้นที่ ให้โครงการของคุณ</h1>
        <div className="finder-box">
          <div className="seg" role="group" aria-label="เลือกวัน">
            <button type="button" onClick={() => setDate(shiftDay(date, -1))} disabled={!date || date <= today()}>‹ วันก่อน</button>
            <button type="button" aria-pressed={date === today()} onClick={() => setDate(today())}>วันนี้</button>
            <button type="button" onClick={() => setDate(shiftDay(date || today(), 1))}>วันถัดไป ›</button>
            <button type="button" aria-expanded={showCal} onClick={() => setShowCal(!showCal)}><Icon name="calendar" size={18} />ดูทั้งเดือน</button>
          </div>
          <p className="finder-date">{date ? thaiDate(date) : 'ยังไม่ได้เลือกวัน'}</p>
          {showCal && <div className="finder-cal"><MonthCalendar value={date} min={today()} onChange={(d) => { setDate(d); setShowCal(false); }} /></div>}
          <div className="finder-row">
            <Field label="ตั้งแต่"><select value={s} onChange={(x) => setS(x.target.value)}>{START_TIMES.map((t) => <option key={t}>{t}</option>)}</select></Field>
            <span className="finder-to" aria-hidden="true">ถึง</span>
            <Field label="ถึง"><select value={e} onChange={(x) => setE(x.target.value)}>{END_TIMES.map((t) => <option key={t}>{t}</option>)}</select></Field>
            <Field label="กี่คน" hint="(ไม่บังคับ)"><input type="number" min={1} inputMode="numeric" placeholder="เช่น 30" value={people} onChange={(x) => setPeople(x.target.value)} /></Field>
          </div>
        </div>
      </section>

      <div className="kinds" role="tablist" aria-label="ประเภทสถานที่">
        {KINDS.map((x) => {
          const n = all.filter((r) => x.match(r.v.venue_type) && !r.why).length;
          return (
            <button key={x.k} role="tab" aria-selected={kind === x.k} onClick={() => setKind(x.k)}>
              <Icon name={x.icon} size={18} />{x.label}{base.data && day.data && !slotErr && <span className="count">{n}</span>}
            </button>
          );
        })}
      </div>

      <Msg text={slotErr || base.error || day.error} />
      {!slotErr && (!base.data || !day.data) && !base.error && !day.error && <Skeleton />}

      {!slotErr && base.data && day.data && (
        <div aria-live="polite">
          <p className="result-line"><b>ว่าง {free.length} แห่ง</b> ช่วง {s}–{e} น.</p>
          {free.length === 0 && <div className="empty"><p>ช่วงเวลานี้ไม่มีที่ว่าง ลองเปลี่ยนเวลาหรือวันดูครับ</p></div>}
          <div className="venues">
            {free.map((r) => <VenueCard key={r.v.venue_id} r={r} s={s} e={e} onPick={() => setPick(r.v)}
              locked={!!r.v.allowed_owner_type && !base.data!.projects.some((p) => p.owner_type === r.v.allowed_owner_type)} />)}
          </div>
          {taken.length > 0 && (
            <details className="taken">
              <summary>ไม่ว่างในช่วงนี้ {taken.length} แห่ง</summary>
              <div className="venues">{taken.map((r) => <VenueCard key={r.v.venue_id} r={r} s={s} e={e} />)}</div>
            </details>
          )}
        </div>
      )}

      <Modal open={!!pick} onClose={() => setPick(null)} title="รายละเอียดการจอง">
        {pick && base.data && user && (
          <BookingForm venue={pick} date={date} s={s} e={e} people={parseInt(people, 10) || null}
            projects={base.data.projects} userId={user.user_id} userName={user.full_name}
            onCancel={() => setPick(null)}
            onDone={(b: any) => { setPick(null); router.push('/my-bookings/?new=' + encodeURIComponent(b.booking_id)); }} />
        )}
      </Modal>
    </Shell>
  );
}

/** การ์ดสถานที่ + แถบเวลาของวัน (ช่องว่าง / มีคนจอง / ช่วงที่เลือก) */
function VenueCard({ r, s, e, onPick, locked }: { r: any; s: string; e: string; onPick?: () => void; locked?: boolean }) {
  const span = r.close - r.open;
  const pct = (m: number) => Math.max(0, Math.min(100, ((m - r.open) / span) * 100));
  const ticks: number[] = [];
  for (let m = Math.ceil(r.open / 120) * 120; m <= r.close; m += 120) ticks.push(m);
  const fee = Number(r.v.rental_fee) || 0;
  return (
    <article className={'venue' + (r.why ? ' off' : '')}>
      <div className="venue-head">
        <h3>{r.v.name}</h3>
        {r.why ? <span className="tag off">{r.why}</span> : <span className="tag ok">ว่าง</span>}
      </div>
      {r.v.location_detail && <p className="meta">{r.v.location_detail}</p>}
      <div className="facts">
        {r.v.capacity && <span><Icon name="users" size={16} />{r.v.capacity} คน</span>}
        <span><Icon name="coin" size={16} />{fee > 0 ? money(fee) : 'ไม่มีค่าเช่า'}</span>
        <span><Icon name="clock" size={16} />{r.v.open_time.slice(0, 5)}–{r.v.close_time.slice(0, 5)}</span>
      </div>
      <div className="day" role="img" aria-label={`ตารางวันนี้ มีการจอง ${r.busy.length} รายการ`}>
        <div className="day-bar">
          {r.busy.map((b: any, i: number) => <span key={i} className={'day-busy' + (b.status === 'รออนุมัติ' ? ' wait' : '')} style={{ left: pct(b.s) + '%', width: pct(b.e) - pct(b.s) + '%' }} />)}
          <span className={'day-pick' + (r.why ? ' clash' : '')} style={{ left: pct(toMin(s)) + '%', width: pct(toMin(e)) - pct(toMin(s)) + '%' }} />
        </div>
        <div className="day-ticks">{ticks.map((m) => <span key={m} style={{ left: pct(m) + '%' }}>{String(m / 60).padStart(2, '0')}</span>)}</div>
      </div>
      {onPick && (locked
        ? <button className="btn venue-btn" disabled title={`จองได้เฉพาะสมาชิก${r.v.allowed_owner_type}`}>เฉพาะสมาชิก{r.v.allowed_owner_type}</button>
        : <button className="btn venue-btn" onClick={onPick}>จองช่วง {s}–{e}</button>)}
    </article>
  );
}

const ACTIVITIES = ['ซ้อมเต้น', 'ซ้อมดนตรี', 'ซ้อมละคร', 'ประชุม', 'จัดกิจกรรม', 'อื่นๆ'];

function BookingForm({ venue, date: d0, s: s0, e: e0, people, projects, userId, userName, onCancel, onDone }: any) {
  const need = venue.allowed_owner_type as string | null;
  const personal = !!venue.personal_ok && !venue.project_id;
  // พื้นที่กิจกรรมและห้องที่ใช้ได้ทั่วไป ต้องบอกว่าใครจอง ทำอะไร
  const detailMode = personal || venue.venue_type === 'พื้นที่กิจกรรม';
  const choices = need ? projects.filter((p: any) => p.owner_type === need) : projects;
  const usesProject = !venue.project_id && !personal;
  const [date, setDate] = useState(d0);
  const [pickDay, setPickDay] = useState(false);
  const [s, setS] = useState(s0);
  const [e, setE] = useState(e0);
  const [project, setProject] = useState(choices.length === 1 ? choices[0].project_id : '');
  const [who, setWho] = useState('');
  const [act, setAct] = useState('');
  const [detail, setDetail] = useState('');
  const [note, setNote] = useState('');
  const [cart, setCart] = useState<Cart>({});
  const [stock, setStock] = useState<Stock[] | null>(null);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const fee = Number(venue.rental_fee) || 0;
  const booth = venue.venue_type === 'ล็อกร้านค้า';
  const open = toMin(venue.open_time.slice(0, 5)), close = toMin(venue.close_time.slice(0, 5));
  const timeErr = new Date(iso(date, s)) <= new Date() ? 'เวลานี้ผ่านไปแล้ว' : toMin(e) <= toMin(s) ? 'เวลาสิ้นสุดต้องหลังเวลาเริ่ม'
    : toMin(s) < open || toMin(e) > close ? `ที่นี่เปิด ${venue.open_time.slice(0, 5)}–${venue.close_time.slice(0, 5)} น.` : '';
  const projectLabel = need === 'ชมรม' ? 'ชมรมไหน' : need ? `${need}ไหน` : 'จองให้โครงการหรืองานไหน';
  const title = choices.find((p: any) => p.project_id === project)?.title;

  useEffect(() => {
    if (timeErr) return;
    setStock(null);
    loadStock(iso(date, s), iso(date, e)).then(setStock).catch((x) => setErr(x.message));
  }, [date, s, e, timeErr]);

  async function submit(ev: React.FormEvent) {
    ev.preventDefault();
    if (timeErr) return setErr(timeErr);
    if (usesProject && !project) return setErr(need === 'ชมรม' ? 'กรุณาเลือกชมรม' : 'กรุณาเลือกโครงการหรืองาน');
    if (detailMode && !who.trim() && !title) return setErr(need ? `กรุณาใส่ชื่อ${need}` : 'กรุณาใส่ชื่อผู้จองหรือชื่อกลุ่ม');
    if (detailMode && !act) return setErr('กรุณาเลือกว่าจองไปทำกิจกรรมอะไร');
    if (detailMode && act === 'อื่นๆ' && !detail.trim()) return setErr('กรุณาบอกรายละเอียดกิจกรรม');
    const purpose = detailMode
      ? [`${need ? need : 'ผู้จอง'}: ${who.trim() || title}`, `กิจกรรม: ${act}`, detail.trim() && `รายละเอียด: ${detail.trim()}`, note.trim() && `หมายเหตุ: ${note.trim()}`].filter(Boolean).join(' · ')
      : note.trim() || 'จองในนามโครงการ';
    setBusy(true); setErr('');
    try {
      const b = await q(sb.rpc('fn_create_booking', {
        p_user_id: userId, p_project_id: usesProject ? project : null, p_venue_id: venue.venue_id,
        p_start: iso(date, s), p_end: iso(date, e), p_purpose: purpose, p_attendees: people, p_cost: 0, p_items: cartItems(cart),
      }));
      onDone(b);
    } catch (x: any) { setErr(x.message); }
    setBusy(false);
  }

  return (
    <form onSubmit={submit} noValidate style={{ display: 'grid', gap: 12 }}>
      <div className="sum"><b>{venue.name}</b>{people ? `${people} คน` : ''}
        {fee > 0 && <><br />ค่าเช่า {money(fee)} {booth || !usesProject ? '(ผู้จองชำระเอง)' : '(ระบบส่งคำขอซื้อให้ฝ่ายการเงิน)'}</>}</div>

      <div className="day-row">
        <div><span className="lbl">วันที่</span><b>{thaiDate(date)}</b></div>
        <button type="button" className="btn ghost small" aria-expanded={pickDay} onClick={() => setPickDay(!pickDay)}>{pickDay ? 'ปิดปฏิทิน' : 'เปลี่ยนวัน'}</button>
      </div>
      {pickDay && <MonthCalendar value={date} min={today()} onChange={(d) => { setDate(d); setPickDay(false); }} />}
      <div className="grid">
        <Field label="ตั้งแต่"><select value={s} onChange={(x) => setS(x.target.value)}>{START_TIMES.map((t) => <option key={t}>{t}</option>)}</select></Field>
        <Field label="ถึง"><select value={e} onChange={(x) => setE(x.target.value)}>{END_TIMES.map((t) => <option key={t}>{t}</option>)}</select></Field>
      </div>
      {timeErr && <Msg text={timeErr} />}

      {usesProject && (choices.length > 0 ? (
        <fieldset className="pick">
          <legend>{projectLabel}</legend>
          {choices.map((p: any) => (
            <label key={p.project_id} className={'pick-item' + (project === p.project_id ? ' on' : '')}>
              <input type="radio" name="project" value={p.project_id} checked={project === p.project_id} onChange={() => setProject(p.project_id)} />
              <span>{p.title}{p.owner_type && need !== p.owner_type && <small>{p.owner_type}</small>}</span>
            </label>
          ))}
        </fieldset>
) : <Msg text={need ? `คุณยังไม่ได้เป็นสมาชิก${need} จึงจองที่นี่ไม่ได้` : 'คุณยังไม่มีโครงการที่ถืองบหรือเข้าร่วม ติดต่อฝ่ายกิจการนักศึกษาให้เพิ่มเข้าโครงการก่อน'} />)}

      {detailMode && <>
        {need ? (
          <Field label={`ชื่อ${need}`}>
            <input value={who} onChange={(x) => setWho(x.target.value)} list="my-groups" placeholder={`เช่น ${need}ดนตรีสากล`} />
            <datalist id="my-groups">{choices.map((p: any) => <option key={p.project_id} value={p.title} />)}</datalist>
          </Field>
        ) : (
          <Field label="ผู้จอง / ชื่อกลุ่ม">
            <input value={who} onChange={(x) => setWho(x.target.value)} placeholder={`เช่น ${userName} หรือ กลุ่มโคฟเวอร์แดนซ์`} /></Field>
        )}
        <fieldset className="pick">
          <legend>จองไปทำอะไร</legend>
          <div className="act-chips">
            {ACTIVITIES.map((a) => (
              <button key={a} type="button" aria-pressed={act === a} onClick={() => setAct(a)}>{a}</button>
            ))}
          </div>
        </fieldset>
        <Field label="รายละเอียด" hint={act === 'อื่นๆ' ? '' : '(ไม่บังคับ)'}>
          <input value={detail} onChange={(x) => setDetail(x.target.value)} placeholder="เช่น ซ้อมโคฟเวอร์แดนซ์งานรับน้อง, ซ้อมละครโปรเจกต์วิชา ART101" /></Field>
      </>}

      <details><summary>ยืมอุปกรณ์ไปใช้ด้วย</summary><div style={{ marginTop: 6 }}><EquipmentPicker stock={stock} cart={cart} setCart={setCart} /></div></details>
      {!detailMode && (
        <details><summary>หมายเหตุถึงฝ่ายกิจการนักศึกษา (ไม่บังคับ)</summary>
          <Field label="หมายเหตุ"><input value={note} onChange={(x) => setNote(x.target.value)} placeholder="เช่น ขอเปิดห้องก่อน 15 นาที" /></Field>
        </details>
      )}
      <Msg text={err} />
      <div className="row spread">
        <button type="button" className="btn ghost" onClick={onCancel}>ย้อนกลับ</button>
        <button className="btn" disabled={busy || (usesProject && choices.length === 0)}>{busy ? 'กำลังส่ง' : 'ยืนยันการจอง'}</button>
      </div>
    </form>
  );
}
