'use client';
import Shell, { Skeleton } from '@/components/Shell';
import { Empty, FileLink, Msg, useAsync } from '@/components/ui';
import { sb, q } from '@/lib/db';
import { withTitles } from '@/lib/projects';
import { useSession } from '@/lib/session';
import { thaiDate } from '@/lib/fmt';

export default function Certificates() {
  const { user } = useSession();
  const list = useAsync(() => q<any[]>(sb.from('certificates').select('certificate_id,project_id,issued_date,certificate_url')
    .eq('student_id', user!.user_id).order('issued_date', { ascending: false })).then(withTitles), [user?.user_id]);

  return (
    <Shell title="เกียรติบัตรของฉัน" lead="เกียรติบัตรจากโครงการที่เข้าร่วม ฝ่ายกิจการนักศึกษาจะออกให้หลังจบโครงการ" allow={(r) => r === 'นักศึกษา'}>
      <Msg text={list.error} />
      <div className="list two">
        {list.loading && !list.data && <Skeleton />}
        {list.data?.length === 0 && <Empty>ยังไม่มีเกียรติบัตร</Empty>}
        {list.data?.map((c) => (
          <article key={c.certificate_id} className="card row spread">
            <div><h3>{c.projects?.title}</h3><p className="meta">ออกให้เมื่อ {c.issued_date ? thaiDate(c.issued_date) : '–'}</p></div>
            <FileLink url={c.certificate_url}>เปิดเกียรติบัตร</FileLink>
          </article>
        ))}
      </div>
    </Shell>
  );
}
