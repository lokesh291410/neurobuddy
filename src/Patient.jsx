import { useEffect, useRef, useState } from 'react';
import { api } from './api.js';
import { Badge, ErrorNote, formatDate, Helplines, Loading, ReportBody, useLoad } from './ui.jsx';

const QUESTION_COUNT = 6;

export default function Patient({ page, id, user }) {
  if (page === 'chat') return <Chat />;
  if (page === 'report') return <Report id={id} />;
  return <Home user={user} />;
}

function Home({ user }) {
  const { data, error } = useLoad('/assessments');
  if (error) return <ErrorNote>{error}</ErrorNote>;
  if (!data) return <Loading />;
  const open = data.some((a) => a.status === 'in_progress');
  const done = data.filter((a) => a.status === 'completed');

  return (
    <div className="mx-auto max-w-2xl space-y-8">
      <section className="panel">
        <h1 className="text-2xl font-bold text-slate-900">Hello, {user.name.split(' ')[0]}</h1>
        <p className="mt-2 text-slate-600">
          Answer about {QUESTION_COUNT} short questions in your own words, in English or Hindi. You will see a summary, and your doctor gets the full report.
        </p>
        <a href="#/chat" className="btn mt-5">{open ? 'Continue your check-in' : 'Start a check-in'}</a>
      </section>

      <section>
        <h2 className="text-lg font-bold text-slate-900">Past check-ins</h2>
        {done.length === 0 ? (
          <p className="mt-2 text-slate-600">Your finished check-ins will appear here.</p>
        ) : (
          <ul className="mt-3 space-y-2">
            {done.map((a) => (
              <li key={a.id}>
                <a href={`#/report/${a.id}`} className="flex items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white px-5 py-4 hover:border-teal-700">
                  <span>
                    <span className="block font-semibold">{formatDate(a.completed_at)}</span>
                    <span className="text-sm text-slate-500">{a.reviewed_at ? 'Reviewed by a doctor' : 'Waiting for doctor review'}</span>
                  </span>
                  <Badge severity={a.severity} />
                </a>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

function Chat() {
  const [chat, setChat] = useState(null);
  const [draft, setDraft] = useState('');
  const [waiting, setWaiting] = useState(''); // '', 'reply' or 'report'
  const [error, setError] = useState('');
  const started = useRef(false);
  const end = useRef(null);
  const input = useRef(null);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    api('/assessments', {}).then(setChat, (err) => setError(err.message));
  }, []);

  useEffect(() => {
    end.current?.scrollIntoView({ block: 'end' });
    if (!waiting) input.current?.focus({ preventScroll: true });
  }, [chat, waiting]);

  if (!chat) return error ? <ErrorNote>{error}</ErrorNote> : <Loading />;
  const answers = chat.messages.filter((m) => m.role === 'user').length;

  async function send(event) {
    event?.preventDefault();
    const content = draft.trim();
    if (!content || waiting) return;
    const before = chat;
    setChat({ ...chat, messages: [...chat.messages, { role: 'user', content }] });
    setDraft('');
    setError('');
    setWaiting('reply');
    try {
      const { reply, crisis } = await api(`/assessments/${chat.id}/messages`, { content });
      setChat({ ...before, crisis, messages: [...before.messages, { role: 'user', content }, { role: 'bot', content: reply }] });
    } catch (err) {
      setChat(before);
      setDraft(content);
      setError(err.message);
    }
    setWaiting('');
  }

  async function finish() {
    setError('');
    setWaiting('report');
    try {
      const report = await api(`/assessments/${chat.id}/finish`, {});
      window.location.replace(`#/report/${report.id}`);
    } catch (err) {
      setError(err.message);
      setWaiting('');
    }
  }

  const enough = answers >= QUESTION_COUNT;
  return (
    <div className="mx-auto flex h-[calc(100dvh-7.5rem)] min-h-96 max-w-2xl flex-col sm:h-[calc(100dvh-9rem)]">
      <div className="flex items-center justify-between gap-3 pb-3">
        <p className="text-sm text-slate-600" aria-live="polite">
          {enough ? 'All questions answered' : `${answers} of about ${QUESTION_COUNT} answered`}
        </p>
        <button className={`${enough ? 'btn' : 'btn-quiet'} text-sm`} disabled={!answers || Boolean(waiting)} onClick={finish}>
          {waiting === 'report' ? 'Writing report…' : 'Finish and see report'}
        </button>
      </div>

      {chat.crisis && <div className="pb-3"><Helplines /></div>}

      <div className="flex-1 space-y-3 overflow-y-auto rounded-2xl border border-slate-200 bg-white p-4 sm:p-5" aria-live="polite">
        {chat.messages.map((m, i) => (
          <p key={i} className={`w-fit max-w-[85%] rounded-2xl px-4 py-2.5 leading-relaxed whitespace-pre-wrap wrap-break-word ${
            m.role === 'user' ? 'ml-auto rounded-br-md bg-teal-800 text-white' : 'rounded-bl-md bg-slate-100'}`}>
            {m.content}
          </p>
        ))}
        {waiting === 'reply' && <p className="w-fit animate-pulse rounded-2xl rounded-bl-md bg-slate-100 px-4 py-2.5 text-slate-500">NeuroBuddy is typing…</p>}
        <div ref={end} />
      </div>

      {error && <div className="pt-3"><ErrorNote>{error}</ErrorNote></div>}

      <form onSubmit={send} className="flex items-end gap-2 pt-3">
        <textarea ref={input} className="field mt-0 max-h-32 min-h-12 flex-1 resize-none" rows={1} maxLength={1000}
          aria-label="Your answer" placeholder="Type your answer" value={draft} disabled={Boolean(waiting)}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); send(); } }} />
        <button className="btn h-12" disabled={!draft.trim() || Boolean(waiting)}>Send</button>
      </form>
    </div>
  );
}

function Report({ id }) {
  const { data, error } = useLoad(`/assessments`);
  if (error) return <ErrorNote>{error}</ErrorNote>;
  if (!data) return <Loading />;
  const report = data.find((a) => a.id === Number(id) && a.status === 'completed');
  if (!report) return <ErrorNote>Report not found.</ErrorNote>;

  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <a href="#/" className="no-print font-semibold text-teal-800">← Back to home</a>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold text-slate-900">Your check-in report</h1>
        <button className="btn-quiet no-print text-sm" onClick={() => window.print()}>Print or save as PDF</button>
      </div>
      {report.severity === 'Critical' && <Helplines />}
      <ReportBody report={report} />
    </div>
  );
}
