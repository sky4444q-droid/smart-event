'use client';
import Link from 'next/link';
import { useState } from 'react';
import Shell, { Skeleton } from '@/components/Shell';
import { ConfirmButton, Empty, Field, Msg, Tag, useAsync } from '@/components/ui';
import { sb, q } from '@/lib/db';
import { useSession } from '@/lib/session';
import { bkk, isStaff, money, thaiDate } from '@/lib/fmt';

const STAGES = ['', 'ผู้รับผิดชอบส่งคำขอ', 'ฝ่ายกิจการนักศึกษาตรวจแล้ว', 'ผู้อนุมัติอนุมัติ'];

export default function Purchases() {
  const { user } = useSession();
  const [status, setStatus] = useState('รออนุมัติ');
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');
  const canFinal = user?.role === 'ผู้อนุมัติ' || user?.role === 'ผู้ดูแลระบบ';

  const list = useAsync(() => {
    let r = sb.from('purchase_requests').select('*,projects(title),users(full_name)').order('created_at', { ascending: false });
    if (status) r = r.eq('status', status);
    return q<any[]>(r.limit(200));
  }, [status]);

  async function update(id: string, patch: any, done: string) {
    try { await q(sb.from('purchase_requests').update(patch).eq('request_id', id)); setMsg(done); setErr(''); list.reload(); }
    catch (x: any) { setErr(x.message); }
  }

  return (
    <Shell title="คำขอซื้อ" lead="ขั้นที่ 1 ผู้รับผิดชอบส่ง → ขั้นที่ 2 ฝ่ายกิจการนักศึกษาตรวจ → ขั้นที่ 3 ผู้อนุมัติอนุมัติ" allow={isStaff}>
      <div className="panel"><Field label="สถานะ"><select value={status} onChange={(e) => setStatus(e.target.value)}>
        <option value="รออนุมัติ">รออนุมัติ</option><option value="อนุมัติแล้ว">อนุมัติแล้ว</option><option value="ไม่อนุมัติ">ไม่อนุมัติ</option><option value="">ทั้งหมด</option></select></Field></div>
      <Msg text={msg} kind="good" /><Msg text={err || list.error} />
      <div className="list two">
        {list.loading && !list.data && <Skeleton />}
        {list.data?.length === 0 && <Empty>ไม่มีคำขอซื้อในสถานะนี้</Empty>}
        {list.data?.map((r) => (
          <article key={r.request_id} className="card">
            <div className="row spread"><h3>{money(r.total_amount)}</h3><Tag s={r.status} /></div>
            <dl className="kv">
              <dt>เลขที่</dt><dd>{r.request_id}</dd>
              <dt>โครงการ</dt><dd><Link className="link" href={'/project/?id=' + encodeURIComponent(r.project_id)}>{r.projects?.title}</Link></dd>
              <dt>ผู้ขอ</dt><dd>{r.users?.full_name}</dd>
              <dt>ขั้นตอน</dt><dd>ขั้นที่ {r.approval_stage}: {STAGES[r.approval_stage] || ''}</dd>
              <dt>ส่งเมื่อ</dt><dd>{thaiDate(bkk(r.created_at).date)}</dd>
            </dl>
            {r.status === 'รออนุมัติ' && (
              <div className="row actions">
                {r.approval_stage < 2 && <button className="btn ok small" onClick={() => update(r.request_id, { approval_stage: 2 }, `ตรวจ ${r.request_id} แล้ว ส่งต่อให้ผู้อนุมัติ`)}>ตรวจแล้ว ส่งต่อ</button>}
                {r.approval_stage >= 2 && canFinal && <button className="btn ok small" onClick={() => update(r.request_id, { approval_stage: 3, status: 'อนุมัติแล้ว' }, `อนุมัติ ${r.request_id} แล้ว`)}>อนุมัติ</button>}
                {r.approval_stage >= 2 && !canFinal && <span className="meta">รอผู้อนุมัติ</span>}
                <ConfirmButton confirmText="กดอีกครั้งเพื่อไม่อนุมัติ" onConfirm={() => update(r.request_id, { status: 'ไม่อนุมัติ' }, `ไม่อนุมัติ ${r.request_id}`)}>ไม่อนุมัติ</ConfirmButton>
              </div>
            )}
          </article>
        ))}
      </div>
    </Shell>
  );
}
