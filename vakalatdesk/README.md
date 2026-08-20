# VakalatDesk Pro

**GST & Income Tax Litigation Command Center** for your team — track work, allocate tasks,
monitor progress, plan department visits and keep the whole firm fired up with a
gamified leaderboard.

Built & branded for **Dheeraj Bafna** · `@dheeraj.bafna` · `@dheerajmethod` ·
`dheeraj.kumar.bafna@gmail.com`

---

## Why VakalatDesk Pro?

A complete server-hosted case-management tool designed specifically for a
GST / Income Tax litigation practice:

- **Tasks & Work Allocation** — every task carries an assignee, assigned-by, allotted
  date, expected due date, priority, category, linked case and a status. Everything is
  traceable to a team member.
- **Department Visits** — plan visits with officer name **and** post, purpose, plan of
  action, team members attending, live status, and **casewise coverage** with coverage
  notes, outcome and remarks for every case taken to the visit.
- **Cases Register** — GST & Income Tax matters with authority, forum, assessment year,
  GSTIN / PAN, status and linked tasks.
- **Printable To-Do Lists** — generate clean, priority-ordered to-do sheets (with
  checkboxes and a remarks column) for field use — perfect for hearings and dept visits.
- **Realtime** — all open screens update live as your team works (Server-Sent Events),
  plus auto-refresh on the dashboard.
- **Everything logged** — every action (create, assign, complete, status change, visit
  coverage, comment) is recorded with the member name and timestamp in the Activity Log.
- **Checklists everywhere** — reusable litigation checklists (filing, drafting,
  research, hearing, visit...) on every task.
- **Filters** — slice tasks by status, priority, assignee, category, case, date range,
  overdue flag or free-text; same for cases and visits.
- **Gamified** — points for completed tasks (+10 on-time bonus), levels, streaks,
  badges and a live leaderboard to keep the team excited.
- **Reports** — member performance, on-time rates, case & visit analytics.

---

## Setup (very easy)

Requires **Node.js v22.5 or newer** (uses Node's built-in SQLite — no database to install).

```bash
# 1. Go into the project folder
cd vakalatdesk

# 2. Install the single dependency
npm install

# 3. Start the server
npm start
```

That's it. The SQLite database is created automatically in `data/vakalatdesk.db`.

Open the tool in your browser:

```
http://localhost:3001
```

### Default admin login

| Field    | Value      |
|----------|------------|
| Username | `dheeraj`  |
| Password | `admin123` |

> **Change the admin password after first login** (via Settings → Team → Edit), then
> add your team members under **Team → Add Team Member**. Each member gets their own
> login, and every action is recorded against their name.

### Running as a background service

```bash
# Use a process manager on your server, e.g. systemd / pm2:
# pm2 start server.js --name vakalatdesk
# or nohup node server.js > app.log 2>&1 &
```

Point your server / domain to port `3001` (or set `PORT=3000` etc. before starting).

---

## Using the tool

- **Dashboard** — your focus tasks in priority order, upcoming dept visits, team stats,
  charts, live activity feed and the weekly leaderboard.
- **Tasks & Work** — create/edit tasks, load checklist templates, filter heavily,
  switch between List / Board (drag & drop) / Print views. Completing a task awards
  points automatically.
- **Cases** — add and manage matters, link tasks, track department visit coverage per
  case.
- **Dept Visits** — plan a visit (officer, post, purpose, plan of action, members),
  then during/after the visit mark cases as Covered / Partially Covered / Pending and
  record coverage notes + outcomes. Remarks travel with the visit.
- **Leaderboard** — Today / Week / Month / All Time rankings, levels and rewards.
- **Team** — member cards with points, on-time rate, visit count and earned badges.
- **Reports** — member performance tables and charts.
- **Activity Log** — filterable, searchable audit trail of every action.
- **Settings** — change the brand name/tagline, export/import full backups.

### Points & levels

- Urgent task done = **50 pts**, High = 30, Medium = 20, Low = 10
- Finish **on or before the due date** = **+10 bonus**
- Levels: Rookie (0) → Associate (150) → Litigator (450) → Senior Associate (900) →
  Advocate (1500) → Counsel (2250) → Senior Counsel (3150) → Principal Counsel (4200) →
  Legal Legend (5400)
- Badges: First Assignment, Task Tiger, On-Time Pro, Speedster, On Fire (streak),
  Court Crusader, Case Cracker, Deadline Dodger, All-Rounder, Checklist Master.

---

## Branding & credits (non-editable)

The credits footer is **injected by the server on every page load** and cannot be
edited, removed or renamed from the interface:

- Crafted & Built by Dheeraj Bafna
- Instagram: `@dheeraj.bafna` · `@dheerajmethod`
- Email: `dheeraj.kumar.bafna@gmail.com`

The credits also appear on the login screen, in the sidebar footer, in **Settings → About**,
and in the `/api/meta` response. Brand name and tagline are editable in Settings, but the
credit block is always preserved.

---

## Backups

**Settings → Data Management → Export Backup** downloads a full JSON snapshot of every
case, task, visit, activity log and point. Keep a copy regularly; **Import Backup**
restores a snapshot (replaces current data).

---

## Data & privacy

- Data lives in a local SQLite file (`data/vakalatdesk.db`) on your own server — no
  third-party hosting, no account required.
- The frontend uses CDN-hosted libraries (Tailwind, Font Awesome, Chart.js). If your
  server is offline, download those into `public/` and remove the CDN tags.
- Passwords are hashed (scrypt + salt). Sessions last 30 days.
- Roles: **admin** (manage team, settings, backups) and **member**.

## Project layout

```
vakalatdesk/
├── server.js          # Express API, auth, gamification, SSE realtime, credits
├── db.js              # SQLite schema + demo seed data
├── public/
│   ├── index.html     # app shell (login + layout)
│   ├── css/style.css  # design system + print styles
│   └── js/            # api client, ui kit, router, page modules
└── data/              # auto-created database
```

## Demo data

The tool starts with realistic demo cases, tasks, visits and points so you can explore
every feature immediately. To start clean, open **Settings → Data Management → Export**
(take a backup if you want the demo), then either delete rows via the UI as you go, or
reset the database file while the server is stopped and restart it fresh.
