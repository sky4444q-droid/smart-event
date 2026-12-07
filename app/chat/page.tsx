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
    <Shell title="ถามระบบ" lead="ถามเรื่องงบ การจอง ห้องว่าง อุปกรณ์ หรือใบคำร้องของคุณ ระบบตอบจากข้อมูลจริงเฉพาะส่วนที่คุณมีสิทธิ์เห็น">
      {user && <Chat user={user} />}
    </Shell>
  );
}

function Chat({ user }: { user: User }) {
  const [turns, setTurns] = useState<Turn[]>([]);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const end = useRef<HTMLDivElement>(null);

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

  useEffect(() => { end.current?.scrollIntoView({ behavior: 'smooth', block: 'end' }); }, [turns.length, busy]);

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
      <div className="chat-log" aria-live="polite">
        {turns.length === 0 && !busy && (
          <div className="bubble bot"><p>สวัสดีครับ คุณ{user.full_name} ถามเรื่องในระบบที่เกี่ยวกับคุณได้เลย หรือกดคำถามตัวอย่างด้านล่าง</p></div>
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
        {busy && <div className="bubble bot" aria-busy="true"><p>กำลังค้นข้อมูล…</p></div>}
        <div ref={end} />
      </div>

      <Msg text={err} />
      <div className="act-chips chat-suggest" role="group" aria-label="คำถามตัวอย่าง">
        {suggestionsFor(user.role).map((s) => <button key={s} type="button" disabled={busy} onClick={() => ask(s)}>{s}</button>)}
      </div>
      <form className="chat-input" onSubmit={(e) => { e.preventDefault(); ask(text); }}>
        <label className="sr-only" htmlFor="chat-q">พิมพ์คำถาม</label>
        <input id="chat-q" value={text} maxLength={300} onChange={(e) => setText(e.target.value)} placeholder="เช่น งบโครงการ-001 เหลือเท่าไหร่" autoComplete="off" />
        <button className="btn" disabled={busy || !text.trim()}>ส่ง</button>
      </form>
    </div>
  );
}
