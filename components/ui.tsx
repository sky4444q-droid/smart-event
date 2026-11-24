'use client';
import { ReactNode, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { TAG } from '@/lib/fmt';
import { signedUrl } from '@/lib/db';

export function Tag({ s }: { s?: string | null }) {
  if (!s) return null;
  return <span className={'tag ' + (TAG[s] || 'off')}>{s}</span>;
}

export function Msg({ text, kind = 'err' }: { text?: string; kind?: 'err' | 'good' }) {
  if (!text) return null;
  return <div className={'msg ' + kind} role={kind === 'err' ? 'alert' : 'status'}>{text}</div>;
}

export function Empty({ children, action }: { children: ReactNode; action?: { href: string; label: string } }) {
  return (
    <div className="empty">
      <p>{children}</p>
      {action && <Link href={action.href} className="btn small" style={{ marginTop: 10 }}>{action.label}</Link>}
    </div>
  );
}

export function Field({ label, hint, wide, children }: { label: string; hint?: string; wide?: boolean; children: ReactNode }) {
  return (
    <label className={'field' + (wide ? ' wide' : '')}>
      <span className="lbl">{label}{hint && <span className="hint"> {hint}</span>}</span>
      {children}
    </label>
  );
}

/** ปุ่มที่ต้องกดสองครั้ง ใช้กับการกระทำที่ย้อนไม่ได้ */
export function ConfirmButton({ onConfirm, children, confirmText, className = 'btn danger small' }:
  { onConfirm: () => Promise<void> | void; children: ReactNode; confirmText: string; className?: string }) {
  const [sure, setSure] = useState(false);
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (!sure) return; const t = setTimeout(() => setSure(false), 4000); return () => clearTimeout(t); }, [sure]);
  return (
    <button type="button" className={className} disabled={busy} onClick={async () => {
      if (!sure) { setSure(true); return; }
      setBusy(true);
      try { await onConfirm(); } finally { setBusy(false); setSure(false); }
    }}>{sure ? confirmText : children}</button>
  );
}

export function Modal({ open, onClose, title, children }: { open: boolean; onClose: () => void; title: string; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current; if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);
  return (
    <dialog ref={ref} onClose={onClose} aria-label={title}>
      <div className="dlg">
        <h2>{title}</h2>
        {open && children}
      </div>
    </dialog>
  );
}

export function FileLink({ url, children = 'ดูไฟล์' }: { url?: string | null; children?: ReactNode }) {
  const [busy, setBusy] = useState(false);
  if (!url) return null;
  return (
    <button type="button" className="link linkbtn" disabled={busy} onClick={async () => {
      const w = window.open('', '_blank');
      setBusy(true);
      try { const u = await signedUrl(url); if (w) w.location.href = u; else window.location.href = u; }
      catch (e: any) { w?.close(); alert(e.message); }
      setBusy(false);
    }}>{busy ? 'กำลังเปิด' : children}</button>
  );
}

/** แถบความคืบหน้าการใช้งบ */
export function BudgetBar({ budget, spent }: { budget: number; spent: number }) {
  const pct = budget > 0 ? Math.min(100, (spent / budget) * 100) : spent > 0 ? 100 : 0;
  const over = spent > budget;
  return (
    <div className="bbar" role="img" aria-label={`ใช้ไป ${Math.round(pct)} เปอร์เซ็นต์ของงบ`}>
      <span className={over ? 'over' : pct >= 80 ? 'near' : ''} style={{ width: pct + '%' }} />
    </div>
  );
}

export function useAsync<T>(fn: () => Promise<T>, deps: any[]) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [tick, setTick] = useState(0);
  useEffect(() => {
    let alive = true;
    setLoading(true);
    fn().then((d) => { if (alive) { setData(d); setError(''); } })
      .catch((e) => { if (alive) setError(e.message); })
      .finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, tick]);
  return { data, error, loading, reload: () => setTick((t) => t + 1), setData };
}
