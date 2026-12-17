import { useState } from 'react';
import { api } from './api.js';
import { ErrorNote, Logo } from './ui.jsx';

export default function Login({ onLogin, expired }) {
  const [signup, setSignup] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      onLogin(await api(signup ? '/signup' : '/login', Object.fromEntries(new FormData(event.target))));
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  }

  return (
    <div className="grid min-h-dvh lg:grid-cols-2">
      <div className="flex flex-col justify-between gap-8 bg-teal-900 px-6 py-8 text-white sm:px-12 lg:py-12">
        <span className="self-start rounded-xl bg-white px-3 py-2"><Logo /></span>
        <div className="max-w-md">
          <h1 className="text-3xl font-bold text-balance sm:text-4xl">Tell us how you feel. Your doctor gets a clear report.</h1>
          <p className="mt-4 text-lg text-teal-100">
            A short chat covers the first questions a doctor would ask, so your appointment can start with what matters.
          </p>
        </div>
        <p className="hidden text-sm text-teal-200 lg:block">
          In crisis? Call Tele-MANAS on <a className="font-semibold underline" href="tel:14416">14416</a>, free and open 24 hours.
        </p>
      </div>

      <div className="flex items-center justify-center px-4 py-8 sm:px-8">
        <form onSubmit={submit} className="w-full max-w-md space-y-4">
          <h2 className="text-2xl font-bold text-slate-900">{signup ? 'Create a patient account' : 'Log in'}</h2>
          {expired && !error && <p className="rounded-xl bg-yellow-50 px-4 py-3 text-yellow-900">Your session ended. Please log in again.</p>}

          {signup && (
            <label className="block font-medium">Full name
              <input className="field" name="name" autoComplete="name" maxLength={80} required />
            </label>
          )}
          <label className="block font-medium">Email
            <input className="field" name="email" type="email" autoComplete="email" required />
          </label>
          <label className="block font-medium">Password
            <input className="field" name="password" type="password" required
              minLength={signup ? 8 : undefined} autoComplete={signup ? 'new-password' : 'current-password'} />
            {signup && <span className="mt-1 block text-sm font-normal text-slate-500">At least 8 characters</span>}
          </label>

          {signup && (
            <>
              <div className="grid grid-cols-2 gap-3">
                <label className="block font-medium">Age
                  <input className="field" name="age" type="number" min={13} max={120} required />
                </label>
                <label className="block font-medium">Gender
                  <select className="field" name="gender" defaultValue="" required>
                    <option value="" disabled>Choose</option>
                    <option>Female</option>
                    <option>Male</option>
                    <option>Other</option>
                    <option>Prefer not to say</option>
                  </select>
                </label>
              </div>
              <label className="block font-medium">Past conditions <span className="font-normal text-slate-500">(optional)</span>
                <input className="field" name="history" maxLength={500} />
              </label>
              <p className="rounded-xl bg-white px-4 py-3 text-sm text-slate-600">
                This is a student project. Your chat is sent to Google Gemini and shown to the demo doctor, so please use made-up details.
              </p>
            </>
          )}

          <ErrorNote>{error}</ErrorNote>
          <button className="btn w-full" disabled={busy}>
            {busy ? 'Please wait…' : signup ? 'Create account' : 'Log in'}
          </button>
          <p className="text-center text-slate-600">
            {signup ? 'Already have an account?' : 'New patient?'}{' '}
            <button type="button" className="font-semibold text-teal-800 underline underline-offset-2"
              onClick={() => { setSignup(!signup); setError(''); }}>
              {signup ? 'Log in' : 'Create an account'}
            </button>
          </p>
        </form>
      </div>
    </div>
  );
}
