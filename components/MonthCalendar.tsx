'use client';
import { useState } from 'react';

const DOW = ['อา', 'จ', 'อ', 'พ', 'พฤ', 'ศ', 'ส'];
const pad = (n: number) => String(n).padStart(2, '0');
const ymd = (y: number, m: number, d: number) => `${y}-${pad(m + 1)}-${pad(d)}`;

/** ปฏิทินรายเดือน กดเลือกวัน เลื่อนดูเดือนก่อน/ถัดไปได้ วันที่ผ่านไปแล้วกดไม่ได้ */
export default function MonthCalendar({ value, onChange, min }: { value: string; onChange: (d: string) => void; min?: string }) {
  const [view, setView] = useState(() => { const [y, m] = (value || min || '').split('-').map(Number); return { y, m: m - 1 }; });
  const first = new Date(view.y, view.m, 1).getDay();
  const days = new Date(view.y, view.m + 1, 0).getDate();
  const label = new Date(view.y, view.m, 15).toLocaleDateString('th-TH', { month: 'long', year: 'numeric' });
  const move = (k: number) => setView(({ y, m }) => { const d = new Date(y, m + k, 1); return { y: d.getFullYear(), m: d.getMonth() }; });
  const minMonth = min ? min.slice(0, 7) : '';
  const cells: (number | null)[] = [...Array(first).fill(null), ...Array.from({ length: days }, (_, i) => i + 1)];

  return (
    <div className="cal">
      <div className="cal-head">
        <button type="button" onClick={() => move(-1)} disabled={!!minMonth && ymd(view.y, view.m, 1).slice(0, 7) <= minMonth} aria-label="เดือนก่อน">‹</button>
        <b>{label}</b>
        <button type="button" onClick={() => move(1)} aria-label="เดือนถัดไป">›</button>
      </div>
      <div className="cal-grid" role="grid">
        {DOW.map((d) => <span key={d} className="cal-dow">{d}</span>)}
        {cells.map((d, i) => {
          if (!d) return <span key={'e' + i} />;
          const key = ymd(view.y, view.m, d);
          const past = !!min && key < min;
          return (
            <button key={key} type="button" className={'cal-day' + (key === value ? ' on' : '') + (key === min ? ' today' : '')}
              disabled={past} aria-pressed={key === value} onClick={() => onChange(key)}>{d}</button>
          );
        })}
      </div>
    </div>
  );
}
