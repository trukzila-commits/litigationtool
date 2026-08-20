'use strict';
const { DatabaseSync } = require('node:sqlite');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');

const DB_PATH = process.env.VAKALATDESK_DB || path.join(__dirname, 'data', 'vakalatdesk.db');
fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });

const db = new DatabaseSync(DB_PATH);
db.exec(`PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;`);

function hashPassword(password, salt) {
  return crypto.scryptSync(String(password), salt, 64).toString('hex');
}
function makeSalt() {
  return crypto.randomBytes(16).toString('hex');
}

db.exec(`
CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY,
  value TEXT
);

CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  username TEXT UNIQUE NOT NULL,
  role TEXT NOT NULL DEFAULT 'member',
  email TEXT,
  phone TEXT,
  color TEXT,
  title TEXT,
  active INTEGER NOT NULL DEFAULT 1,
  password_hash TEXT NOT NULL,
  salt TEXT NOT NULL,
  created_at TEXT DEFAULT (datetime('now','localtime')),
  updated_at TEXT DEFAULT (datetime('now','localtime'))
);

CREATE TABLE IF NOT EXISTS clients (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  entity_type TEXT DEFAULT 'Individual',
  gstin TEXT,
  pan TEXT,
  phone TEXT,
  email TEXT,
  city TEXT,
  address TEXT,
  remarks TEXT,
  created_by INTEGER REFERENCES users(id),
  created_at TEXT DEFAULT (datetime('now','localtime')),
  updated_at TEXT DEFAULT (datetime('now','localtime'))
);

CREATE TABLE IF NOT EXISTS cases (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  case_no TEXT NOT NULL,
  case_type TEXT NOT NULL DEFAULT 'GST',
  title TEXT NOT NULL,
  client_name TEXT,
  client_id INTEGER REFERENCES clients(id),
  party_name TEXT,
  authority TEXT,
  forum TEXT,
  assessment_year TEXT,
  financial_year TEXT,
  gstin TEXT,
  pan TEXT,
  status TEXT NOT NULL DEFAULT 'Open',
  assigned_to INTEGER REFERENCES users(id),
  next_hearing_date TEXT,
  city TEXT,
  remarks TEXT,
  created_by INTEGER REFERENCES users(id),
  created_at TEXT DEFAULT (datetime('now','localtime')),
  updated_at TEXT DEFAULT (datetime('now','localtime'))
);

CREATE TABLE IF NOT EXISTS documents (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  case_id INTEGER NOT NULL REFERENCES cases(id) ON DELETE CASCADE,
  doc_type TEXT NOT NULL DEFAULT 'Notice',
  title TEXT NOT NULL,
  doc_date TEXT,
  filed_on TEXT,
  received_from TEXT,
  remarks TEXT,
  created_by INTEGER REFERENCES users(id),
  created_at TEXT DEFAULT (datetime('now','localtime'))
);

CREATE TABLE IF NOT EXISTS hearings (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  case_id INTEGER NOT NULL REFERENCES cases(id) ON DELETE CASCADE,
  hearing_date TEXT NOT NULL,
  forum TEXT,
  before_officer TEXT,
  purpose TEXT,
  outcome TEXT,
  next_hearing_date TEXT,
  attended_by INTEGER REFERENCES users(id),
  remarks TEXT,
  created_by INTEGER REFERENCES users(id),
  created_at TEXT DEFAULT (datetime('now','localtime'))
);

CREATE TABLE IF NOT EXISTS tasks (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT NOT NULL,
  description TEXT,
  category TEXT DEFAULT 'General',
  case_id INTEGER REFERENCES cases(id),
  assigned_to INTEGER REFERENCES users(id),
  assigned_by INTEGER REFERENCES users(id),
  allotted_date TEXT,
  due_date TEXT,
  priority TEXT NOT NULL DEFAULT 'Medium',
  status TEXT NOT NULL DEFAULT 'To Do',
  points INTEGER DEFAULT 0,
  tags TEXT,
  est_hours REAL,
  logged_hours REAL,
  completed_at TEXT,
  completed_by INTEGER REFERENCES users(id),
  created_by INTEGER REFERENCES users(id),
  created_at TEXT DEFAULT (datetime('now','localtime')),
  updated_at TEXT DEFAULT (datetime('now','localtime'))
);

CREATE TABLE IF NOT EXISTS task_checklist (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  task_id INTEGER NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
  item TEXT NOT NULL,
  done INTEGER NOT NULL DEFAULT 0,
  done_by INTEGER REFERENCES users(id),
  done_at TEXT
);

CREATE TABLE IF NOT EXISTS task_comments (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  task_id INTEGER NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
  user_id INTEGER REFERENCES users(id),
  text TEXT NOT NULL,
  created_at TEXT DEFAULT (datetime('now','localtime'))
);

CREATE TABLE IF NOT EXISTS visits (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  dept_name TEXT NOT NULL,
  visit_date TEXT NOT NULL,
  officer_name TEXT,
  officer_post TEXT,
  purpose TEXT,
  plan_of_action TEXT,
  status TEXT NOT NULL DEFAULT 'Planned',
  remarks TEXT,
  created_by INTEGER REFERENCES users(id),
  created_at TEXT DEFAULT (datetime('now','localtime')),
  updated_at TEXT DEFAULT (datetime('now','localtime'))
);

CREATE TABLE IF NOT EXISTS visit_members (
  visit_id INTEGER NOT NULL REFERENCES visits(id) ON DELETE CASCADE,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  PRIMARY KEY (visit_id, user_id)
);

CREATE TABLE IF NOT EXISTS visit_cases (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  visit_id INTEGER NOT NULL REFERENCES visits(id) ON DELETE CASCADE,
  case_id INTEGER NOT NULL REFERENCES cases(id) ON DELETE CASCADE,
  coverage TEXT,
  outcome TEXT,
  status TEXT DEFAULT 'Covered'
);

CREATE TABLE IF NOT EXISTS visit_steps (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  visit_id INTEGER NOT NULL REFERENCES visits(id) ON DELETE CASCADE,
  step TEXT NOT NULL,
  done INTEGER NOT NULL DEFAULT 0,
  done_by INTEGER REFERENCES users(id),
  done_at TEXT
);

CREATE TABLE IF NOT EXISTS case_steps (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  case_id INTEGER NOT NULL REFERENCES cases(id) ON DELETE CASCADE,
  step TEXT NOT NULL,
  done INTEGER NOT NULL DEFAULT 0,
  done_by INTEGER REFERENCES users(id),
  done_at TEXT
);

CREATE TABLE IF NOT EXISTS activity_log (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER REFERENCES users(id),
  action TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id INTEGER,
  details TEXT,
  created_at TEXT DEFAULT (datetime('now','localtime'))
);

CREATE TABLE IF NOT EXISTS points_log (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users(id),
  task_id INTEGER REFERENCES tasks(id),
  visit_id INTEGER REFERENCES visits(id),
  points INTEGER NOT NULL,
  reason TEXT,
  created_at TEXT DEFAULT (datetime('now','localtime'))
);

CREATE TABLE IF NOT EXISTS sessions (
  token TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id),
  created_at TEXT DEFAULT (datetime('now','localtime')),
  expires_at TEXT
);

CREATE TABLE IF NOT EXISTS offices (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  city TEXT,
  address TEXT,
  notes TEXT,
  created_by INTEGER REFERENCES users(id),
  created_at TEXT DEFAULT (datetime('now','localtime')),
  updated_at TEXT DEFAULT (datetime('now','localtime'))
);

CREATE TABLE IF NOT EXISTS officers (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  office_id INTEGER REFERENCES offices(id),
  name TEXT NOT NULL,
  post TEXT,
  phone TEXT,
  email TEXT,
  active INTEGER NOT NULL DEFAULT 1,
  notes TEXT,
  created_by INTEGER REFERENCES users(id),
  created_at TEXT DEFAULT (datetime('now','localtime')),
  updated_at TEXT DEFAULT (datetime('now','localtime'))
);
`);

const caseCols = db.prepare(`PRAGMA table_info(cases)`).all().map(c => c.name);
if (!caseCols.includes('next_hearing_date')) {
  db.exec(`ALTER TABLE cases ADD COLUMN next_hearing_date TEXT`);
}
if (!caseCols.includes('client_id')) {
  db.exec(`ALTER TABLE cases ADD COLUMN client_id INTEGER REFERENCES clients(id)`);
}
const taskCols = db.prepare(`PRAGMA table_info(tasks)`).all().map(c => c.name);
if (!taskCols.includes('est_hours')) {
  db.exec(`ALTER TABLE tasks ADD COLUMN est_hours REAL`);
}
if (!taskCols.includes('logged_hours')) {
  db.exec(`ALTER TABLE tasks ADD COLUMN logged_hours REAL`);
}
const ptsCols = db.prepare(`PRAGMA table_info(points_log)`).all().map(c => c.name);
if (!ptsCols.includes('visit_id')) {
  db.exec(`ALTER TABLE points_log ADD COLUMN visit_id INTEGER REFERENCES visits(id)`);
}

const now = () => new Date().toLocaleString('en-CA', { hour12: false }).replace(',', '');

function seed() {
  const row = db.prepare('SELECT COUNT(*) AS c FROM users').get();
  if (row.c > 0) return;

  const set = db.prepare(`INSERT OR IGNORE INTO settings (key, value) VALUES (?, ?)`);
  set.run('brand_name', 'VakalatDesk Pro');
  set.run('brand_tagline', 'GST & Income Tax Litigation Command Center');
  set.run('team_name', 'Bafna & Associates');
  set.run('credits_instagram_1', '@dheeraj.bafna');
  set.run('credits_instagram_2', '@dheerajmethod');
  set.run('credits_email', 'dheeraj.kumar.bafna@gmail.com');

  const colors = ['#6366f1', '#f59e0b', '#10b981', '#ec4899', '#06b6d4', '#8b5cf6', '#ef4444', '#14b8a6'];
  const sAdmin = makeSalt();
  const sDemo = makeSalt();
  const insUser = db.prepare(`INSERT INTO users (name, username, role, email, phone, color, title, active, password_hash, salt) VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?, ?)`);
  const dheeraj = insUser.run('Dheeraj Bafna', 'dheeraj', 'admin', 'dheeraj.kumar.bafna@gmail.com', '+91 98765 43210', '#7c3aed', 'Founder & Principal Advocate', hashPassword('admin123', sAdmin), sAdmin);
  const priya = insUser.run('Priya Sharma', 'priya', 'member', 'priya@bafnaassociates.in', '+91 98111 22334', '#6366f1', 'Senior Associate', hashPassword('demo123', sDemo), sDemo);
  const rohit = insUser.run('Rohit Verma', 'rohit', 'member', 'rohit@bafnaassociates.in', '+91 98999 88776', '#f59e0b', 'Associate', hashPassword('demo123', sDemo), sDemo);
  const amit = insUser.run('Amit Patel', 'amit', 'member', 'amit@bafnaassociates.in', '+91 97655 44332', '#10b981', 'Junior Associate', hashPassword('demo123', sDemo), sDemo);
  const users = { d: dheeraj.lastInsertRowid, p: priya.lastInsertRowid, r: rohit.lastInsertRowid, a: amit.lastInsertRowid };

  const insCase = db.prepare(`INSERT INTO cases (case_no, case_type, title, client_name, party_name, authority, forum, assessment_year, financial_year, gstin, pan, status, assigned_to, next_hearing_date, city, remarks, created_by) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`);
  const c1 = insCase.run('GST-ORD-2024/0142', 'GST', 'GST Demand Order u/s 73(9) CGST Act', 'M/s Sharma Textiles', 'M/s Sharma Textiles', 'Superintendent', 'CGST Range-3, New Delhi', '2021-22', 'FY 2021-22', '07AAHCS2345F1Z5', '', 'In Progress', users.p, '2026-08-24', 'Delhi', 'Demand of Rs. 4.2 lakh with penalty. Reply drafted, adjudication hearing next.', users.d).lastInsertRowid;
  const c2 = insCase.run('IT-APP-2023/0881', 'Income Tax', 'Appeal against Assessment Order u/s 143(3)', 'Ramesh Kumar', 'Ramesh Kumar', 'CIT(Appeals)-12', 'Office of CIT(A)-12, New Delhi', '2020-21', 'FY 2019-20', '', 'AFZPK5566D', 'Adjourned', users.r, '2026-09-15', 'Delhi', 'Disallowance u/s 69A. Hearing adjourned to next month.', users.d).lastInsertRowid;
  const c3 = insCase.run('GST-ORD-2024/0201', 'GST', 'Adjudication Proceeding for ITC Reversal', 'M/s Verma Trading Co.', 'M/s Verma Trading Co.', 'Joint Commissioner', 'GST Adjudication Cell, Gurugram', '2022-23', 'FY 2022-23', '06AAICV3321K1Z9', '', 'Open', users.a, '2026-08-28', 'Gurugram', 'Show Cause Notice u/s 73. Need to file reply in 15 days.', users.d).lastInsertRowid;
  const c4 = insCase.run('ITAT-2024/0310', 'Income Tax', 'ITAT Appeal - Addition on Notional Rent', 'Sangeeta Agarwal', 'Sangeeta Agarwal', 'ITAT', 'ITAT Delhi Bench "B"', '2018-19', 'FY 2017-18', '', 'ADAPS4455M', 'Reserved', users.r, null, 'Delhi', 'Arguments concluded. Judgment reserved.', users.d).lastInsertRowid;
  const c5 = insCase.run('GST-DEM-2025/0009', 'GST', 'GSTR-9C Reconciliation Notice', 'M/s Bafna Distributors', 'M/s Bafna Distributors', 'AC (Audit)', 'DGST Audit Cell, New Delhi', '2023-24', 'FY 2022-23', '07AAFCB7788L1Z1', '', 'Pending Compliance', users.p, '2026-08-29', 'Delhi', 'Reconciliation of turnover mismatch of Rs. 1.8 lakh.', users.d).lastInsertRowid;
  const c6 = insCase.run('IT-APP-2024/0450', 'Income Tax', 'Assessment - Capital Gains on Property Sale', 'Kapil Mittal', 'Kapil Mittal', 'ACIT', 'ACIT Range-4, Noida', '2023-24', 'FY 2022-23', '', 'ALZPM6688H', 'Open', users.a, '2026-09-02', 'Noida', 'Section 50C stamp duty valuation matter. Gather sale deed + circle rates.', users.d).lastInsertRowid;
  const cases = { c1, c2, c3, c4, c5, c6 };

  const insTask = db.prepare(`INSERT INTO tasks (title, description, category, case_id, assigned_to, assigned_by, allotted_date, due_date, priority, status, tags, completed_at, completed_by, created_by) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)`);
  const t1 = insTask.run('Draft reply to SCN u/s 73', 'Prepare detailed reply with supporting ledger extract and invoices.', 'Filing', c1, users.p, users.d, '2026-08-01', '2026-08-12', 'Urgent', 'Done', 'GST,SCN,Reply', '2026-08-10 18:22:00', users.p, users.d).lastInsertRowid;
  const t2 = insTask.run('Attach ITC reversal working & invoices', 'Compile ITC reversal working sheet and matched invoices.', 'Compliance', c1, users.p, users.d, '2026-08-05', '2026-08-14', 'High', 'In Progress', 'Compliance', null, null, users.d).lastInsertRowid;
  const t3 = insTask.run('Diary entry for adjudication hearing', 'Update diary and remind client with hearing date.', 'Client Follow-up', c1, users.a, users.p, '2026-08-08', '2026-08-16', 'Medium', 'To Do', 'Hearing,Client', null, null, users.p).lastInsertRowid;
  const t4 = insTask.run('Collect evidence for Sec 69A disallowance', 'Collect bank statements and capital source proof for appeal.', 'Research', c2, users.r, users.d, '2026-07-28', '2026-08-02', 'High', 'Done', 'Evidence', '2026-08-01 12:05:00', users.r, users.d).lastInsertRowid;
  const t5 = insTask.run('Vet appeal grounds & draft written submission', 'Review grounds of appeal, prepare written submission for next hearing.', 'Drafting', c2, users.r, users.d, '2026-08-06', '2026-08-15', 'High', 'In Progress', 'Drafting', null, null, users.d).lastInsertRowid;
  const t6 = insTask.run('File reply to SCN before due date', 'File reply online on GST portal and keep acknowledgement.', 'Filing', c3, users.a, users.d, '2026-08-03', '2026-08-09', 'Urgent', 'Done', 'GST,SCN', '2026-08-09 09:41:00', users.a, users.d).lastInsertRowid;
  const t7 = insTask.run('Track status of ITAT order', 'Check cause list and e-court for reserved judgment.', 'Hearing', c4, users.r, users.d, '2026-08-10', '2026-08-20', 'Low', 'To Do', 'ITAT', null, null, users.d).lastInsertRowid;
  const t8 = insTask.run('Prepare GSTR-9C reconciliation statement', 'Prepare annexure explaining turnover difference.', 'Compliance', c5, users.p, users.d, '2026-08-02', '2026-08-06', 'High', 'Blocked', 'Compliance', null, null, users.d).lastInsertRowid;
  const t9 = insTask.run('Collect sale deed & circle rate documents', 'Request documents from client and verify dates.', 'Client Follow-up', c6, users.a, users.r, '2026-08-09', '2026-08-18', 'Medium', 'To Do', 'Documents', null, null, users.r).lastInsertRowid;
  const t10 = insTask.run('Research latest case laws on Sec 50C', 'Collect High Court decisions favourable on stamp duty.', 'Research', c6, users.r, users.d, '2026-08-11', '2026-08-21', 'Medium', 'To Do', 'Case Laws', null, null, users.d).lastInsertRowid;
  const t11 = insTask.run('Update master case tracker & client status sheet', 'Sync all case statuses in tracker and notify clients.', 'General', null, users.p, users.d, '2026-08-12', '2026-08-19', 'Medium', 'To Do', 'Tracker', null, null, users.d).lastInsertRowid;

  const insCheck = db.prepare(`INSERT INTO task_checklist (task_id, item, done, done_by, done_at) VALUES (?,?,?,?,?)`);
  insCheck.run(t1, 'Read SCN & identify demand heads', 1, users.p, '2026-08-02 11:10:00');
  insCheck.run(t1, 'Gather ledgers & invoices', 1, users.p, '2026-08-04 16:00:00');
  insCheck.run(t1, 'Draft reply points', 1, users.p, '2026-08-08 10:30:00');
  insCheck.run(t1, 'Senior review', 1, users.r, '2026-08-09 17:45:00');
  insCheck.run(t1, 'File & keep acknowledgement', 1, users.p, '2026-08-10 18:20:00');
  insCheck.run(t5, 'Review assessment order para-wise', 0, null, null);
  insCheck.run(t5, 'Draft grounds', 0, null, null);
  insCheck.run(t5, 'Cite case laws', 0, null, null);
  insCheck.run(t8, 'Download GSTR-9 & 9C', 0, null, null);
  insCheck.run(t8, 'Map turnover difference', 0, null, null);

  const insStep = db.prepare(`INSERT INTO case_steps (case_id, step, done, done_by, done_at) VALUES (?,?,?,?,?)`);
  insStep.run(c1, 'Review reply acknowledgement with client', 0, null, null);
  insStep.run(c1, 'Prepare documents for adjudication hearing on 24 Aug', 0, null, null);
  insStep.run(c5, 'Download GSTR-9 and GSTR-9C reports', 0, null, null);
  insStep.run(c5, 'Prepare annexure explaining turnover difference', 0, null, null);

  const insComment = db.prepare(`INSERT INTO task_comments (task_id, user_id, text) VALUES (?,?,?)`);
  insComment.run(t1, users.p, 'Reply filed on portal. ARN ARN240812345678.');
  insComment.run(t2, users.p, 'Waiting for ledger confirmation from accounts team.');
  insComment.run(t5, users.r, 'Will share draft grounds by Friday for review.');

  const insVisit = db.prepare(`INSERT INTO visits (dept_name, visit_date, officer_name, officer_post, purpose, plan_of_action, status, remarks, created_by) VALUES (?,?,?,?,?,?,?,?,?)`);
  const v1 = insVisit.run('CGST Range-3, New Delhi', '2026-08-06', 'Sh. R.K. Sharma', 'Superintendent', 'Discuss adjudication status & reply acceptance for M/s Sharma Textiles', '1. Meet AO, 2. Submit reply copy, 3. Get hearing date fixed', 'Completed', 'Officer accepted reply. Hearing fixed for 24 Aug.', users.d).lastInsertRowid;
  const v2 = insVisit.run('Office of CIT(A)-12, New Delhi', '2026-08-25', 'Ms. Neha Gupta', 'CIT(Appeals)-12', 'Urge disposal of appeal for Ramesh Kumar', '1. Confirm appeal file location, 2. Submit written submission, 3. Request early date', 'Planned', 'Client has been informed of the visit date.', users.d).lastInsertRowid;
  const v3 = insVisit.run('DGST Audit Cell, New Delhi', '2026-08-29', 'Sh. S. Nair', 'Assistant Commissioner (Audit)', 'GSTR-9C reconciliation discussion for M/s Bafna Distributors', '1. Carry reconciliation statement, 2. Explain mismatch, 3. Get notice disposed', 'Planned', 'Documents being prepared by team.', users.p).lastInsertRowid;

  db.prepare(`INSERT INTO visit_members (visit_id, user_id) VALUES (?,?)`).run(v1, users.p);
  db.prepare(`INSERT INTO visit_members (visit_id, user_id) VALUES (?,?)`).run(v1, users.d);
  db.prepare(`INSERT INTO visit_members (visit_id, user_id) VALUES (?,?)`).run(v2, users.r);
  db.prepare(`INSERT INTO visit_members (visit_id, user_id) VALUES (?,?)`).run(v2, users.d);
  db.prepare(`INSERT INTO visit_members (visit_id, user_id) VALUES (?,?)`).run(v3, users.p);
  db.prepare(`INSERT INTO visit_members (visit_id, user_id) VALUES (?,?)`).run(v3, users.a);

  const insVC = db.prepare(`INSERT INTO visit_cases (visit_id, case_id, coverage, outcome, status) VALUES (?,?,?,?,?)`);
  insVC.run(v1, c1, 'Submitted reply, discussed demand breakup with officer.', 'Hearing fixed for 24 Aug 2026. Demand likely to reduce.', 'Covered');
  insVC.run(v2, c2, '', '', 'Pending');

  const insPts = db.prepare(`INSERT INTO points_log (user_id, task_id, points, reason) VALUES (?,?,?,?)`);
  insPts.run(users.p, t1, 50, 'Completed task: Draft reply to SCN u/s 73');
  insPts.run(users.r, t4, 30, 'Completed task: Collect evidence for Sec 69A disallowance');
  insPts.run(users.a, t6, 50, 'Completed task: File reply to SCN before due date');

  const insLog = db.prepare(`INSERT INTO activity_log (user_id, action, entity_type, entity_id, details) VALUES (?,?,?,?,?)`);
  insLog.run(users.p, 'completed', 'task', t1, 'Draft reply to SCN u/s 73');
  insLog.run(users.r, 'completed', 'task', t4, 'Collect evidence for Sec 69A disallowance');
  insLog.run(users.a, 'completed', 'task', t6, 'File reply to SCN before due date');
  insLog.run(users.d, 'created', 'visit', v2, 'Visit planned: Office of CIT(A)-12, New Delhi');
  insLog.run(users.d, 'created', 'case', c6, 'Kapil Mittal - Assessment on Capital Gains');
}

function seedExtras() {
  const hasClients = db.prepare(`SELECT COUNT(*) AS c FROM clients`).get();
  if (hasClients.c > 0) return;

  const uMap = {};
  for (const r of db.prepare(`SELECT id, username FROM users`).all()) uMap[r.username] = r.id;
  const users = { d: uMap.dheeraj, p: uMap.priya, r: uMap.rohit, a: uMap.amit };
  const cases = {};
  for (const r of db.prepare(`SELECT id, case_no FROM cases`).all()) cases[r.case_no] = r.id;

  const insClient = db.prepare(`INSERT INTO clients (name, entity_type, gstin, pan, phone, email, city, address, remarks, created_by) VALUES (?,?,?,?,?,?,?,?,?,?)`);
  const cl1 = insClient.run('M/s Sharma Textiles', 'Firm', '07AAHCS2345F1Z5', 'AAHCS2345F', '+91 98100 11122', 'accounts@sharmatextiles.in', 'Delhi', 'B-14, Karol Bagh, New Delhi', 'Long-standing client. Pending GST demand matter.', users.d).lastInsertRowid;
  const cl2 = insClient.run('Ramesh Kumar', 'Individual', '', 'AFZPK5566D', '+91 98991 23344', 'ramesh.k@gmail.com', 'Delhi', 'C-221, Janakpuri, New Delhi', 'Income tax appeal client.', users.d).lastInsertRowid;
  const cl3 = insClient.run('M/s Verma Trading Co.', 'Firm', '06AAICV3321K1Z9', '', '+91 98910 77665', 'vermaco@gmail.com', 'Gurugram', 'D-9, Sector 21, Gurugram', 'New client - SCN u/s 73 matter.', users.d).lastInsertRowid;
  const cl4 = insClient.run('Sangeeta Agarwal', 'Individual', '', 'ADAPS4455M', '+91 98111 33445', 'sangeeta.agarwal@gmail.com', 'Delhi', 'E-302, Rohini, New Delhi', 'ITAT matter client.', users.d).lastInsertRowid;
  const cl5 = insClient.run('M/s Bafna Distributors', 'Firm', '07AAFCB7788L1Z1', '', '+91 98911 88776', 'info@bafnadistributors.in', 'Delhi', 'G-45, Chandni Chowk, New Delhi', 'GSTR-9C reconciliation notice matter.', users.d).lastInsertRowid;
  const cl6 = insClient.run('Kapil Mittal', 'Individual', '', 'ALZPM6688H', '+91 99771 55668', 'kapil.mittal@gmail.com', 'Noida', 'F-101, Sector 62, Noida', 'Capital gains assessment matter.', users.d).lastInsertRowid;

  if (cases['GST-ORD-2024/0142']) db.prepare(`UPDATE cases SET client_id=? WHERE id=?`).run(cl1, cases['GST-ORD-2024/0142']);
  if (cases['IT-APP-2023/0881']) db.prepare(`UPDATE cases SET client_id=? WHERE id=?`).run(cl2, cases['IT-APP-2023/0881']);
  if (cases['GST-ORD-2024/0201']) db.prepare(`UPDATE cases SET client_id=? WHERE id=?`).run(cl3, cases['GST-ORD-2024/0201']);
  if (cases['ITAT-2024/0310']) db.prepare(`UPDATE cases SET client_id=? WHERE id=?`).run(cl4, cases['ITAT-2024/0310']);
  if (cases['GST-DEM-2025/0009']) db.prepare(`UPDATE cases SET client_id=? WHERE id=?`).run(cl5, cases['GST-DEM-2025/0009']);
  if (cases['IT-APP-2024/0450']) db.prepare(`UPDATE cases SET client_id=? WHERE id=?`).run(cl6, cases['IT-APP-2024/0450']);

  const insDoc = db.prepare(`INSERT INTO documents (case_id, doc_type, title, doc_date, filed_on, received_from, remarks, created_by) VALUES (?,?,?,?,?,?,?,?)`);
  const d1 = cases['GST-ORD-2024/0142'];
  if (d1) {
    insDoc.run(d1, 'Notice', 'SCN u/s 73(1) CGST Act', '2026-07-15', '2026-07-16', 'GST Portal', 'Show cause notice for demand of Rs. 4.2 lakh.', users.d);
    insDoc.run(d1, 'Reply', 'Reply to SCN u/s 73', '2026-08-10', '2026-08-10', 'GST Portal', 'Reply filed. ARN ARN240812345678.', users.p);
    insDoc.run(d1, 'Order', 'Adjudication Order - Draft', '2026-08-18', '', 'Range Office', 'To be reviewed before next hearing.', users.d);
  }
  const d2 = cases['IT-APP-2023/0881'];
  if (d2) {
    insDoc.run(d2, 'Order', 'Assessment Order u/s 143(3)', '2026-03-18', '2026-03-20', 'Assessee', 'Disallowance u/s 69A.', users.d);
    insDoc.run(d2, 'Appeal', 'Form 35 Appeal', '2026-04-22', '2026-04-22', 'CIT(A)', 'Appeal filed against assessment order.', users.r);
  }
  const d3 = cases['ITAT-2024/0310'];
  if (d3) {
    insDoc.run(d3, 'Submission', 'Written Submission before ITAT', '2026-07-30', '2026-07-30', 'ITAT Registry', 'Arguments concluded.', users.r);
  }

  const insHear = db.prepare(`INSERT INTO hearings (case_id, hearing_date, forum, before_officer, purpose, outcome, next_hearing_date, attended_by, remarks, created_by) VALUES (?,?,?,?,?,?,?,?,?,?)`);
  if (d1) {
    insHear.run(d1, '2026-08-24', 'CGST Range-3, New Delhi', 'Sh. R.K. Sharma', 'Adjudication hearing on SCN reply', 'Reply submitted. Officer to verify invoices.', '2026-08-24', users.p, 'Officer accepted reply copy.', users.d);
  }
  if (cases['IT-APP-2023/0881']) {
    const cid = cases['IT-APP-2023/0881'];
    insHear.run(cid, '2026-07-15', 'Office of CIT(A)-12', 'Ms. Neha Gupta', 'First hearing', 'Adjourned - assessee to file written submission.', '2026-09-15', users.r, 'Seeking early disposal.', users.d);
  }
  if (cases['ITAT-2024/0310']) {
    const cid = cases['ITAT-2024/0310'];
    insHear.run(cid, '2026-07-28', 'ITAT Delhi Bench "B"', 'Hon. Member', 'Final arguments', 'Arguments concluded. Judgment reserved.', '', users.r, 'Judgment awaited.', users.d);
  }

  db.prepare(`UPDATE tasks SET est_hours=4, logged_hours=3.5 WHERE title LIKE 'Draft reply to SCN%'`).run();
  db.prepare(`UPDATE tasks SET est_hours=2, logged_hours=2 WHERE title LIKE 'Attach ITC%'`).run();
  db.prepare(`UPDATE tasks SET est_hours=3, logged_hours=1 WHERE title LIKE 'Vet appeal%'`).run();

  const insLog = db.prepare(`INSERT INTO activity_log (user_id, action, entity_type, entity_id, details) VALUES (?,?,?,?,?)`);
  insLog.run(users.d, 'created', 'client', cl1, 'Client M/s Sharma Textiles added to register');
  insLog.run(users.d, 'created', 'client', cl6, 'Client Kapil Mittal added to register');
  insLog.run(users.d, 'created', 'document', d1 || 0, 'Added document to case GST-ORD-2024/0142');
  insLog.run(users.d, 'created', 'hearing', 0, 'Recorded hearing for case GST-ORD-2024/0142');
}

function seedOffices() {
  const hasOffices = db.prepare(`SELECT COUNT(*) AS c FROM offices`).get();
  if (hasOffices.c > 0) return;
  const uMap = {};
  for (const r of db.prepare(`SELECT id, username FROM users`).all()) uMap[r.username] = r.id;
  const dheeraj = uMap.dheeraj;

  const insOffice = db.prepare(`INSERT INTO offices (name, city, address, notes, created_by) VALUES (?,?,?,?,?)`);
  const o1 = insOffice.run('CGST Range-3, New Delhi', 'New Delhi', 'Mayur Bhawan, New Delhi', 'GST adjudication range covering Karol Bagh.', dheeraj).lastInsertRowid;
  const o2 = insOffice.run('Office of CIT(Appeals)-12, New Delhi', 'New Delhi', 'E-2, ARA Centre, Jhandewalan, New Delhi', 'Income tax first appeal office.', dheeraj).lastInsertRowid;
  const o3 = insOffice.run('DGST Audit Cell, New Delhi', 'New Delhi', 'Vyapar Bhawan, New Delhi', 'GST audit & GSTR-9C reconciliations.', dheeraj).lastInsertRowid;
  const o4 = insOffice.run('GST Adjudication Cell, Gurugram', 'Gurugram', 'Mini Secretariat, Gurugram', 'GST adjudication for Gurugram jurisdiction.', dheeraj).lastInsertRowid;
  const o5 = insOffice.run('ITAT Delhi Bench "B"', 'New Delhi', '3rd Floor, ARA Centre, Jhandewalan, New Delhi', 'Income Tax Appellate Tribunal.', dheeraj).lastInsertRowid;
  const o6 = insOffice.run('ACIT Range-4, Noida', 'Noida', 'Room 408, Aayakar Bhawan, Noida', 'Income tax assessment range for Noida.', dheeraj).lastInsertRowid;

  const insOfficer = db.prepare(`INSERT INTO officers (office_id, name, post, phone, email, active, notes, created_by) VALUES (?,?,?,?,?,1,?,?)`);
  insOfficer.run(o1, 'Sh. R.K. Sharma', 'Superintendent', '+91 98100 11223', 'rk.sharma@gst.gov.in', 'Handles adjudication for Range-3.', dheeraj);
  insOfficer.run(o1, 'Ms. Pooja Verma', 'Inspector', '+91 98100 11224', '', 'Front office / counter enquiries.', dheeraj);
  insOfficer.run(o2, 'Ms. Neha Gupta', 'CIT(Appeals)-12', '+91 98900 44556', '', 'Disposal of first appeals.', dheeraj);
  insOfficer.run(o3, 'Sh. S. Nair', 'Assistant Commissioner (Audit)', '+91 98990 77887', '', 'GSTR-9C reconciliation & audit notices.', dheeraj);
  insOfficer.run(o4, 'Sh. Anil Yadav', 'Joint Commissioner', '+91 98900 22113', '', 'Adjudication orders u/s 73/74.', dheeraj);
  insOfficer.run(o5, 'Hon. Member (Bench B)', 'ITAT Member', '', '', 'Reserved judgments.', dheeraj);
  insOfficer.run(o6, 'Sh. Vikram Singh', 'ACIT Range-4', '+91 98900 33445', '', 'Assessments under Section 143(3).', dheeraj);

  const insLog = db.prepare(`INSERT INTO activity_log (user_id, action, entity_type, entity_id, details) VALUES (?,?,?,?,?)`);
  insLog.run(dheeraj, 'created', 'office', o1, 'Office CGST Range-3, New Delhi added to directory');
  insLog.run(dheeraj, 'created', 'officer', 1, 'Officer Sh. R.K. Sharma added to directory');
}

seed();
seedExtras();
seedOffices();

module.exports = db;
module.exports.hashPassword = hashPassword;
module.exports.makeSalt = makeSalt;
module.exports.now = now;
