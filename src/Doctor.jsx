import { useState } from 'react';
import { api } from './api.js';
import { Badge, ErrorNote, formatDate, Loading, ReportBody, SEVERITY, useLoad } from './ui.jsx';

export default function Doctor({ page, id }) {
  return page === 'report' ? <Detail key={id} id={id} /> : <Dashboard />;
}

// Median, so one check-in left open overnight does not distort it. Samples are excluded.
function typicalMinutes(reports) {
  const times = reports
    .filter((r) => !r.is_sample)
    .map((r) => (new Date(r.completed_at) - new Date(r.created_at)) / 60_000)
    .sort((a, b) => a - b);
  if (!times.length) return '–';
  const value = times[Math.floor(times.length / 2)];
  return value < 1 ? 'Under 1 min' : `${Math.round(value)} min`;
}

const Sample = () => <span className="rounded-md bg-slate-100 px-1.5 py-0.5 text-xs font-medium text-slate-600">Sample</span>;

function Dashboard() {
  const { data, error, reload } = useLoad('/doctor/reports');
  const [filter, setFilter] = useState('All');
  const [search, setSearch] = useState('');
  if (error) return <ErrorNote>{error}</ErrorNote>;
  if (!data) return <Loading />;

  const count = (severity) => data.filter((r) => r.severity === severity).length;
  const rows = data.filter((r) =>
    (filter === 'All' || r.severity === filter) && r.patient_name.toLowerCase().includes(search.trim().toLowerCase()));
  const stats = [
    ['Waiting for review', data.filter((r) => !r.reviewed_at).length],
    ['Critical', count('Critical')],
    ['All reports', data.length],
    ['Typical check-in time', typicalMinutes(data)],
  ];

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-2xl font-bold text-slate-900">Patient reports</h1>
        <button className="btn-quiet text-sm" onClick={reload}>Refresh</button>
      </div>

      <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {stats.map(([label, value]) => (
          <div key={label} className="flex flex-col-reverse justify-end rounded-2xl border border-slate-200 bg-white px-5 py-4">
            <dt className="text-sm text-slate-600">{label}</dt>
            <dd className="text-2xl font-bold text-slate-900">{value}</dd>
          </div>
        ))}
      </dl>

      <div className="flex flex-wrap items-center gap-2">
        {['All', ...Object.keys(SEVERITY)].map((s) => (
          <button key={s} aria-pressed={filter === s} onClick={() => setFilter(s)}
            className={`rounded-full border px-3.5 py-1.5 text-sm font-semibold ${
              filter === s ? 'border-teal-800 bg-teal-800 text-white' : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'}`}>
            {s} {s === 'All' ? data.length : count(s)}
          </button>
        ))}
        <input className="field mt-0 w-full py-2 sm:ml-auto sm:w-56" type="search" aria-label="Search by patient name"
          placeholder="Search by name" value={search} onChange={(e) => setSearch(e.target.value)} />
      </div>

      {rows.length === 0 ? <p className="panel text-slate-600">No reports match this filter.</p> : (
        <ul className="divide-y divide-slate-200 overflow-hidden rounded-2xl border border-slate-200 bg-white">
          {rows.map((r) => (
            <li key={r.id}>
              <a href={`#/report/${r.id}`} className="grid grid-cols-[1fr_auto] items-center gap-x-4 gap-y-1 px-5 py-4 -outline-offset-2 hover:bg-slate-50 md:grid-cols-[1.2fr_2fr_7rem_8rem]">
                <span className="min-w-0">
                  <span className="flex items-center gap-2 font-semibold text-slate-900">
                    <span className="truncate">{r.patient_name}</span>{r.is_sample ? <Sample /> : null}
                  </span>
                  <span className="text-sm text-slate-500">{formatDate(r.completed_at)}</span>
                </span>
                <span className="order-3 col-span-2 truncate text-sm text-slate-600 md:order-none md:col-span-1">
                  {r.symptoms.join(', ') || 'No symptoms found'}
                </span>
                <span className="justify-self-end md:justify-self-start"><Badge severity={r.severity} /></span>
                <span className={`order-4 col-span-2 text-sm md:order-none md:col-span-1 ${r.reviewed_at ? 'text-slate-500' : 'font-semibold text-teal-800'}`}>
                  {r.reviewed_at ? 'Reviewed' : 'Needs review'}
                </span>
              </a>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function Detail({ id }) {
  const { data: r, error, reload } = useLoad(`/doctor/reports/${id}`);
  if (error) return <ErrorNote>{error}</ErrorNote>;
  if (!r) return <Loading />;

  return (
    <div className="space-y-5">
      <a href="#/" className="no-print font-semibold text-teal-800">← All reports</a>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold text-slate-900">{r.patient_name}{r.is_sample ? <Sample /> : null}</h1>
          <p className="text-slate-600">{r.age} years, {r.gender}. Past conditions: {r.history}</p>
        </div>
        <button className="btn-quiet no-print text-sm" onClick={() => window.print()}>Print or save as PDF</button>
      </div>

      <div className="grid items-start gap-5 lg:grid-cols-[1.6fr_1fr]">
        <div className="space-y-5">
          <ReportBody report={r} />
          <section className="panel">
            <h2 className="font-bold text-slate-900">Full conversation</h2>
            <dl className="mt-3 space-y-3">
              {r.messages.map((m, i) => (
                <div key={i} className={m.role === 'user' ? 'border-l-4 border-teal-700 pl-3' : 'border-l-4 border-slate-200 pl-3'}>
                  <dt className="text-sm text-slate-500">{m.role === 'user' ? 'Patient' : 'NeuroBuddy'}</dt>
                  <dd className="whitespace-pre-wrap wrap-break-word">{m.content}</dd>
                </div>
              ))}
            </dl>
          </section>
        </div>

        <div className="space-y-5">
          <Review report={r} onSaved={reload} />
          <section className="panel">
            <h2 className="font-bold text-slate-900">Patient history</h2>
            <ul className="mt-3 space-y-2">
              {r.timeline.map((t) => (
                <li key={t.id} className="flex items-center justify-between gap-3">
                  {t.id === r.id
                    ? <span className="text-sm font-semibold">{formatDate(t.completed_at)}</span>
                    : <a className="text-sm text-teal-800 underline underline-offset-2" href={`#/report/${t.id}`}>{formatDate(t.completed_at)}</a>}
                  <Badge severity={t.severity} />
                </li>
              ))}
            </ul>
          </section>
        </div>
      </div>
    </div>
  );
}

function Review({ report, onSaved }) {
  const [note, setNote] = useState(report.doctor_note || '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const unchanged = report.reviewed_at && note.trim() === (report.doctor_note || '');

  async function save(event) {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      await api(`/doctor/reports/${report.id}/review`, { note });
      onSaved();
    } catch (err) {
      setError(err.message);
    }
    setBusy(false);
  }

  return (
    <form onSubmit={save} className="panel space-y-3">
      <label className="block font-bold text-slate-900">Doctor’s note
        <textarea className="field font-normal" rows={4} maxLength={2000} value={note} onChange={(e) => setNote(e.target.value)} />
      </label>
      <p className="text-sm text-slate-500">
        {report.reviewed_at ? `Reviewed ${formatDate(report.reviewed_at)}.` : 'Not reviewed yet.'} Patients cannot see this note.
      </p>
      <ErrorNote>{error}</ErrorNote>
      <button className="btn no-print w-full" disabled={busy || unchanged}>
        {busy ? 'Saving…' : report.reviewed_at ? (unchanged ? 'Saved' : 'Update note') : 'Mark as reviewed'}
      </button>
    </form>
  );
}
