'use client';
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import Shell from '@/components/Shell';
import { Msg } from '@/components/ui';
import { sb, q } from '@/lib/db';
import { useSession, User } from '@/lib/session';
import { answer, logChat, suggestionsFor, Reply } from '@/lib/chat';

type Turn = { id: string; question: string; reply: Reply; logId?: string; helpful?: boolean | null };

export default function ChatPage() {
  const { user } = useSession();
  return (
    <Shell title="">
      {user && <Chat user={user} />}
    </Shell>
  );
}

function Chat({ user }: { user: User }) {
  const [turns, setTurns] = useState<Turn[]>([]);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const log = useRef<HTMLDivElement>(null);

  // ประวัติล่าสุดของตัวเอง (หัวหน้าฝ่ายอ่านได้ทุกคน จึงกรองเฉพาะของตัวเองไว้ด้วย)
  useEffect(() => {
    q<any[]>(sb.from('chat_logs').select('log_id,question,answer,intent,is_helpful,created_at')
      .eq('user_id', user.user_id).order('created_at', { ascending: false }).limit(10))
      .then((rows) => setTurns(rows.reverse().map((r) => {
        const [first, ...rest] = String(r.answer).split('\n');
        return { id: r.log_id, logId: r.log_id, question: r.question, helpful: r.is_helpful, reply: { intent: r.intent, text: first, lines: rest } };
      })))
      .catch(() => {});
  }, [user.user_id]);

  // เลื่อนกล่องแชทลงไปที่ข้อความล่าสุดเสมอ
  useEffect(() => {
    const el = log.current; if (!el) return;
    requestAnimationFrame(() => el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' }));
  }, [turns, busy]);

  async function ask(question: string) {
    const qn = question.trim();
    if (!qn || busy) return;
    setBusy(true); setErr(''); setText('');
    const t0 = performance.now();
    try {
      const reply = await answer(qn, user);
      const id = `t${Date.now()}`;
      setTurns((x) => [...x, { id, question: qn, reply }]);
      const logId = await logChat(user, qn, reply, performance.now() - t0).catch(() => undefined);
      if (logId) setTurns((x) => x.map((t) => (t.id === id ? { ...t, logId } : t)));
    } catch (e: any) {
      setErr(e.message || 'ตอบไม่ได้ ลองใหม่อีกครั้ง');
    }
    setBusy(false);
  }

  async function rate(t: Turn, helpful: boolean) {
    if (!t.logId) return;
    setTurns((x) => x.map((y) => (y.id === t.id ? { ...y, helpful } : y)));
    await sb.from('chat_logs').update({ is_helpful: helpful }).eq('log_id', t.logId);
  }

  return (
    <div className="chat">
      <header className="chat-head">
        <div className="orb" aria-hidden="true"><span /></div>
        <div>
          <h1>ถามระบบ</h1>
          <p>ตอบจากฐานข้อมูลจริง เฉพาะเรื่องงบ การจอง ห้องว่าง อุปกรณ์ และใบคำร้องที่คุณมีสิทธิ์เห็น</p>
        </div>
      </header>
      <div className="chat-log" aria-live="polite" ref={log}>
        {turns.length === 0 && !busy && (
          <div className="chat-empty">
            <p className="chat-hello">สวัสดี คุณ{user.full_name}</p>
            <p className="meta">วันนี้อยากรู้อะไร ลองพิมพ์ถาม หรือกดคำถามตัวอย่างด้านล่าง</p>
          </div>
        )}
        {turns.map((t) => (
          <div key={t.id} className="turn">
            <div className="bubble me">{t.question}</div>
            <div className={'bubble bot' + (t.reply.intent === 'นอกขอบเขต' || t.reply.intent === 'ไม่มีสิทธิ์' ? ' warn' : '')}>
              <p>{t.reply.text}</p>
              {!!t.reply.lines?.length && <ul>{t.reply.lines.map((l, i) => <li key={i}>{l}</li>)}</ul>}
              {t.reply.link && <Link className="link" href={t.reply.link.href}>{t.reply.link.label}</Link>}
              {t.logId && (
                <div className="rate" role="group" aria-label="คำตอบนี้มีประโยชน์ไหม">
                  <button type="button" aria-pressed={t.helpful === true} onClick={() => rate(t, true)}>ตรงคำถาม</button>
                  <button type="button" aria-pressed={t.helpful === false} onClick={() => rate(t, false)}>ไม่ตรง</button>
                </div>
              )}
            </div>
          </div>
        ))}
        {busy && <div className="bubble bot typing" aria-label="กำลังค้นข้อมูล"><i /><i /><i /></div>}
      </div>

      <Msg text={err} />
      <div className="chat-dock">
      <div className="act-chips chat-suggest" role="group" aria-label="คำถามตัวอย่าง">
        {suggestionsFor(user.role).map((s) => <button key={s} type="button" disabled={busy} onClick={() => ask(s)}>{s}</button>)}
      </div>
      <form className="chat-input" onSubmit={(e) => { e.preventDefault(); ask(text); }}>
        <label className="sr-only" htmlFor="chat-q">พิมพ์คำถาม</label>
        <input id="chat-q" value={text} maxLength={300} onChange={(e) => setText(e.target.value)} placeholder="เช่น งบโครงการ-001 เหลือเท่าไหร่" autoComplete="off" />
        <button className="send" disabled={busy || !text.trim()} aria-label="ส่งคำถาม">
          <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M12 19V5M5 12l7-7 7 7" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" /></svg>
        </button>
      </form>
      </div>
    </div>
  );
}
