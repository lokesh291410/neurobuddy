import { useCallback, useEffect, useState } from 'react';
import { api } from './api.js';

// Colours follow the project report: green, yellow, orange, red.
export const SEVERITY = {
  Critical: { badge: 'bg-red-100 text-red-800', dot: 'bg-red-600' },
  High: { badge: 'bg-orange-100 text-orange-900', dot: 'bg-orange-500' },
  Medium: { badge: 'bg-yellow-100 text-yellow-900', dot: 'bg-yellow-400' },
  Low: { badge: 'bg-green-100 text-green-800', dot: 'bg-green-600' },
};

export const formatDate = (iso) =>
  new Date(iso).toLocaleString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' });

export function useLoad(path) {
  const [state, setState] = useState({});
  const reload = useCallback(() => {
    let current = true;
    api(path).then(
      (data) => current && setState({ path, data }),
      (err) => current && setState({ path, error: err.message }),
    );
    return () => { current = false; };
  }, [path]);
  useEffect(reload, [reload]);
  return { ...(state.path === path ? state : {}), reload };
}

export function Logo() {
  return (
    <span className="flex items-center gap-2.5 text-lg font-bold text-slate-900">
      <svg viewBox="0 0 32 32" className="size-8" aria-hidden="true">
        <rect width="32" height="32" rx="9" fill="#115e59" />
        <path d="M7 17h4l3-7 4 13 3-6h4" fill="none" stroke="white" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      NeuroBuddy
    </span>
  );
}

export function Badge({ severity }) {
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-sm font-semibold ${SEVERITY[severity].badge}`}>
      <span className={`size-2 rounded-full ${SEVERITY[severity].dot}`} />
      {severity}
    </span>
  );
}

export const ErrorNote = ({ children }) =>
  children ? <p role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-red-800">{children}</p> : null;

export const Loading = () => <p className="py-10 text-center text-slate-500">Loading…</p>;

export function Helplines() {
  return (
    <div role="alert" className="rounded-2xl border border-red-200 bg-red-50 p-5 text-red-900">
      <p className="text-lg font-bold">You do not have to face this alone</p>
      <p className="mt-1">Please talk to someone now, and stay with a person you trust. This app cannot contact anyone for you.</p>
      <div className="mt-3 flex flex-wrap gap-2">
        <a className="rounded-xl bg-red-700 px-4 py-2.5 font-semibold text-white hover:bg-red-800" href="tel:14416">Call Tele-MANAS: 14416</a>
        <a className="rounded-xl border border-red-300 bg-white px-4 py-2.5 font-semibold text-red-800 hover:bg-red-100" href="tel:112">Emergency: 112</a>
      </div>
    </div>
  );
}

const ENGINE = {
  gemini: 'Written by Gemini AI',
  rules: 'Written by the built-in keyword engine',
  sample: 'Invented sample data',
};

const mood = (s) => (s <= -0.6 ? 'Very negative' : s < -0.15 ? 'Negative' : s <= 0.15 ? 'Neutral' : s < 0.6 ? 'Positive' : 'Very positive');

export function ReportBody({ report }) {
  return (
    <section className="panel space-y-6">
      <div className="flex flex-wrap items-center gap-x-8 gap-y-4">
        <div>
          <p className="mb-1 text-sm text-slate-500">Severity</p>
          <Badge severity={report.severity} />
        </div>
        <div className="min-w-44 flex-1">
          <p className="mb-1 text-sm text-slate-500">
            Risk score <strong className="text-slate-900">{report.risk_score}/100</strong>
          </p>
          <div className="h-2.5 overflow-hidden rounded-full bg-slate-100">
            <div className={`h-full rounded-full ${SEVERITY[report.severity].dot}`} style={{ width: `${report.risk_score}%` }} />
          </div>
        </div>
        <div>
          <p className="mb-1 text-sm text-slate-500">Overall tone</p>
          <p className="font-semibold">{mood(report.sentiment)}</p>
        </div>
      </div>

      <div>
        <h2 className="font-bold text-slate-900">Summary</h2>
        <p className="mt-1 max-w-prose leading-relaxed">{report.summary}</p>
      </div>

      <div>
        <h2 className="font-bold text-slate-900">Reported symptoms</h2>
        {report.symptoms.length ? (
          <ul className="mt-2 flex flex-wrap gap-2">
            {report.symptoms.map((s) => <li key={s} className="rounded-lg bg-slate-100 px-3 py-1">{s}</li>)}
          </ul>
        ) : <p className="mt-1">None found.</p>}
      </div>

      <div>
        <h2 className="font-bold text-slate-900">Suggested next steps for the doctor</h2>
        <ul className="mt-1 list-disc space-y-1 pl-5">
          {report.recommendations.map((r) => <li key={r}>{r}</li>)}
        </ul>
      </div>

      <p className="border-t border-slate-200 pt-4 text-sm text-slate-500">
        {ENGINE[report.engine]}, {formatDate(report.completed_at)}. This is a preliminary screening, not a diagnosis.
      </p>
    </section>
  );
}
