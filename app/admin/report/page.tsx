'use client';
import Link from 'next/link';
import { useState } from 'react';
import Shell from '@/components/Shell';
import { BudgetBar, Field, Msg, useAsync } from '@/components/ui';
import { sb, q } from '@/lib/db';
import { OWNER_TYPES, PROJECT_TYPES, isStaff, seesAll, money } from '@/lib/fmt';
import { useSession } from '@/lib/session';

export default function Report() {
  const { user } = useSession();
  const [owner, setOwner] = useState('');
  const [ptype, setPtype] = useState('');
  const [year, setYear] = useState('');
  const [over, setOver] = useState(false);

  const data = useAsync(async () => {
    const [rows, booth] = await Promise.all([
      q<any[]>(sb.from('v_project_budget_summary').select('*').order('project_id')),
      q<any[]>(sb.from('v_booth_rental_income').select('*')),
    ]);
    return { rows, booth };
  }, []);

  const years = [...new Set((data.data?.rows || []).map((r) => r.fiscal_year).filter(Boolean))].sort();
  const rows = (data.data?.rows || []).filter((r) => (!owner || r.owner_type === owner) && (!ptype || r.project_type === ptype)
    && (!year || String(r.fiscal_year) === year) && (!over || Number(r.remaining_budget) < 0));
  const sum = (k: string) => rows.reduce((s, r) => s + Number(r[k] || 0), 0);
  const income = (id: string) => data.data?.booth.find((b) => b.project_id === id);

  function exportCsv() {
    const head = ['รหัส', 'โครงการ', 'เจ้าของงาน', 'ประเภทงาน', 'ปีงบ', 'ผู้รับผิดชอบ', 'งบ', 'ใช้ไป', 'คงเหลือ'];
    const lines = rows.map((r) => [r.project_id, r.project_title, r.owner_type, r.project_type, r.fiscal_year, r.creator_name, r.total_budget, r.total_spent, r.remaining_budget]
      .map((v) => `"${String(v ?? '').replace(/"/g, '""')}"`).join(','));
    const blob = new Blob(['﻿' + [head.join(','), ...lines].join('\n')], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'budget-report.csv'; a.click();
  }

  return (
    <Shell title="รายงานงบประมาณ" lead={seesAll(user?.role) ? 'งบทุกโครงการ กรองตามแท็กเพื่อปิดยอดงบ' : 'เฉพาะชมรมและงานที่คุณดูแล'} allow={isStaff}>
      <div className="panel"><div className="grid four">
        <Field label="เจ้าของงาน"><select value={owner} onChange={(e) => setOwner(e.target.value)}><option value="">ทั้งหมด</option>{OWNER_TYPES.map((t) => <option key={t}>{t}</option>)}</select></Field>
        <Field label="ประเภทงาน"><select value={ptype} onChange={(e) => setPtype(e.target.value)}><option value="">ทั้งหมด</option>{PROJECT_TYPES.map((t) => <option key={t}>{t}</option>)}</select></Field>
        <Field label="ปีงบ"><select value={year} onChange={(e) => setYear(e.target.value)}><option value="">ทุกปี</option>{years.map((y) => <option key={y}>{y}</option>)}</select></Field>
        <label className="check" style={{ alignSelf: 'end' }}><input type="checkbox" checked={over} onChange={(e) => setOver(e.target.checked)} />เฉพาะที่เกินงบ</label>
      </div></div>
      <Msg text={data.error} />

      <div className="stats" style={{ marginTop: 12 }}>
        <div className="stat"><b>{rows.length}</b><span>โครงการ</span></div>
        <div className="stat"><b>{money(sum('total_budget'))}</b><span>งบรวม</span></div>
        <div className="stat"><b>{money(sum('total_spent'))}</b><span>ใช้ไปแล้ว</span></div>
        <div className="stat"><b style={{ color: sum('remaining_budget') < 0 ? 'var(--no)' : undefined }}>{money(sum('remaining_budget'))}</b><span>คงเหลือรวม</span></div>
      </div>

      <div className="row spread section"><h2>รายโครงการ</h2><button className="btn ghost small" onClick={exportCsv} disabled={!rows.length}>ดาวน์โหลด CSV</button></div>
      <div className="tbl-wrap" style={{ marginTop: 8 }}>
        <table>
          <thead><tr><th>โครงการ</th><th>แท็ก</th><th className="num">งบ</th><th className="num">ใช้ไป</th><th style={{ minWidth: 120 }}>การใช้งบ</th><th className="num">คงเหลือ</th></tr></thead>
          <tbody>
            {rows.map((r) => {
              const inc = income(r.project_id);
              return (
                <tr key={r.project_id}>
                  <td><Link className="link" href={'/project/?id=' + encodeURIComponent(r.project_id)}>{r.project_title}</Link>
                    <div className="meta">{r.creator_name}{inc && ` · ค่าล็อกร้านค้าได้รับ ${money(inc.paid_amount)}`}</div></td>
                  <td className="meta">{[r.owner_type, r.project_type].filter(Boolean).join(', ') || '–'}</td>
                  <td className="num">{money(r.total_budget)}</td>
                  <td className="num">{money(r.total_spent)}</td>
                  <td><BudgetBar budget={Number(r.total_budget)} spent={Number(r.total_spent)} /></td>
                  <td className="num" style={{ color: Number(r.remaining_budget) < 0 ? 'var(--no)' : undefined, fontWeight: 600 }}>{money(r.remaining_budget)}</td>
                </tr>
              );
            })}
            {data.data && rows.length === 0 && <tr><td colSpan={6} className="empty">ไม่มีโครงการตามตัวกรอง</td></tr>}
          </tbody>
          {rows.length > 0 && <tfoot><tr><td colSpan={2}>รวม {rows.length} โครงการ</td><td className="num">{money(sum('total_budget'))}</td><td className="num">{money(sum('total_spent'))}</td><td></td><td className="num">{money(sum('remaining_budget'))}</td></tr></tfoot>}
        </table>
      </div>
    </Shell>
  );
}
