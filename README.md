# NeuroBuddy

A short AI check-in for patients that prepares a structured report for a doctor.
Student project, GLA University. It is a preliminary screening demo, not a medical device.

**Stack:** React + Tailwind CSS, Node.js + Express, SQLite, Google Gemini.

## What it does

- **Patient:** sign up, chat with Gemini, get a severity (Low, Medium, High, Critical), print the report, see past check-ins.
- **Doctor:** log in, see reports with the most critical first, filter and search, read the conversation, add a note, mark as reviewed.
- **Safety:** crisis phrases are also checked by fixed rules, so a crisis is always marked Critical and shows helplines, whatever Gemini answers.
- **Backup:** if Gemini is missing, slow or out of quota, a built-in keyword engine takes over. Each report says which one wrote it.

## Run it on your computer

Needs Node.js 24.

1. `npm install`
2. Copy `.env.example` to `.env`. Add your Gemini key and choose a doctor password.
3. `npm run build`
4. `npm start`, then open http://localhost:3000

While changing code, run `npm run dev:api` and `npm run dev:web` in two terminals and open http://localhost:5173.

Run the tests with `npm test`.

## Deploy on Render (free)

1. Push this folder to a GitHub repository.
2. On https://dashboard.render.com choose **New > Blueprint** and pick the repository. Render reads `render.yaml`.
3. Enter `GEMINI_API_KEY` and `DOCTOR_PASSWORD` when asked, then deploy.
4. Log in as the doctor with `doctor@neurobuddy.app` and the password you entered.

Good to know about the free plan:

- It sleeps after 15 minutes without visitors, and the next visit takes about a minute. Open the site shortly before a demo.
- SQLite data is erased whenever the service sleeps, restarts or redeploys. The sample patients come back on their own; new accounts do not.

## Code map

| File | Purpose |
| --- | --- |
| `server/app.js` | API routes, login, access control |
| `server/ai.js` | Gemini prompts and calls |
| `server/rules.js` | Crisis detection and the backup engine |
| `server/db.js` | SQLite tables and sample data |
| `src/Patient.jsx` | Patient portal |
| `src/Doctor.jsx` | Doctor portal |
