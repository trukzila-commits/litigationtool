'use strict';
const express = require('express');
const crypto = require('crypto');
const path = require('path');
const fs = require('fs');
const db = require('./db');

const APP = {
  name: 'VakalatDesk Pro',
  version: '2.0.0',
  credits: {
    text: 'Crafted & Built by Dheeraj Bafna',
    instagram1: '@dheeraj.bafna',
    instagram2: '@dheerajmethod',
    email: 'dheeraj.kumar.bafna@gmail.com'
  }
};

const app = express();
const PORT = process.env.PORT || 3001;
app.use(express.json({ limit: '10mb' }));
app.use(express.static(path.join(__dirname, 'public'), { index: false }));

const PRIORITY_BASE = { 'Urgent': 50, 'High': 30, 'Medium': 20, 'Low': 10 };
const VISIT_COMPLETE_POINTS = 25;
const VISIT_COVERAGE_POINTS = 5;
const VALID_STATUS = ['To Do', 'In Progress', 'Blocked', 'Done'];
const VALID_PRIORITY = ['Low', 'Medium', 'High', 'Urgent'];
const CASE_TYPES = ['GST', 'Income Tax', 'Other'];
const CASE_STATUS = ['Open', 'In Progress', 'Adjourned', 'Reserved', 'Won', 'Partly Allowed', 'Dismissed', 'Pending Compliance', 'Closed'];
const VISIT_STATUS = ['Planned', 'In Progress', 'Completed', 'Cancelled'];

function today() {
  return new Date().toLocaleDateString('en-CA');
}
function valDate(v) {
  return /^\d{4}-\d{2}-\d{2}$/.test(v || '') ? v : null;
}
function nowDatetime() {
  return db.now();
}
function uid() {
  return crypto.randomBytes(24).toString('hex');
}

const sseClients = new Set();
function broadcast(payload) {
  const data = `data: ${JSON.stringify(payload)}\n\n`;
  for (const res of sseClients) {
    try { res.write(data); } catch (e) {}
  }
}

function logActivity(userId, action, entityType, entityId, details) {
  db.prepare(`INSERT INTO activity_log (user_id, action, entity_type, entity_id, details) VALUES (?,?,?,?,?)`)
    .run(userId || null, action, entityType, entityId || null, details || null);
  broadcast({ type: 'activity', action, entityType, entityId, details, userId, at: nowDatetime() });
}

function auth(req, res, next) {
  const h = req.headers.authorization || '';
  let token = h.startsWith('Bearer ') ? h.slice(7) : null;
  if (!token && req.query && req.query.token) token = req.query.token;
  if (!token) return res.status(401).json({ error: 'Not authenticated' });
  const s = db.prepare(`SELECT s.user_id, s.expires_at, u.name, u.role, u.active FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token = ?`).get(token);
  if (!s || (s.expires_at && new Date(s.expires_at) < new Date())) return res.status(401).json({ error: 'Session expired' });
  if (!s.active) return res.status(403).json({ error: 'Account deactivated' });
  req.userId = s.user_id;
  req.userName = s.name;
  req.userRole = s.role;
  req.token = token;
  next();
}
function admin(req, res, next) {
  if (req.userRole !== 'admin') return res.status(403).json({ error: 'Admin access required' });
  next();
}

function publicUser(u) {
  return {
    id: u.id, name: u.name, username: u.username, role: u.role, email: u.email, phone: u.phone,
    color: u.color, title: u.title, active: u.active, created_at: u.created_at
  };
}

function levelFor(xp) {
  let level = 1, need = 0;
  while (xp >= need + 150 * level) { need += 150 * level; level++; }
  return { level, current: xp - need, need: 150 * level, next: need + 150 * level };
}
const LEVEL_TITLES = ['Rookie', 'Associate', 'Litigator', 'Senior Associate', 'Advocate', 'Counsel', 'Senior Counsel', 'Principal Counsel', 'Banner Advocate', 'Legal Legend'];

function userStats() {
  const rows = db.prepare(`
    SELECT u.*,
      (SELECT COALESCE(SUM(p.points),0) FROM points_log p WHERE p.user_id = u.id) AS total_points,
      (SELECT COUNT(*) FROM tasks t WHERE t.completed_by = u.id AND t.status = 'Done') AS completed,
      (SELECT COUNT(*) FROM tasks t WHERE t.completed_by = u.id AND t.status='Done' AND t.due_date IS NOT NULL AND t.due_date != '' AND date(t.completed_at) <= t.due_date) AS on_time,
      (SELECT COUNT(*) FROM visit_members vm WHERE vm.user_id = u.id) AS visits,
      (SELECT COUNT(*) FROM tasks t WHERE t.assigned_to = u.id AND t.status != 'Done') AS open_tasks
    FROM users u ORDER BY total_points DESC`).all();
  const byId = {};
  for (const r of rows) {
    const lv = levelFor(r.total_points || 0);
    r.level = lv.level;
    r.level_title = LEVEL_TITLES[Math.min(lv.level - 1, LEVEL_TITLES.length - 1)];
    r.xp_progress = lv.current;
    r.xp_need = lv.need;
    r.rate = r.completed ? Math.round((r.on_time / r.completed) * 100) : 0;
    byId[r.id] = r;
  }
  return { rows, byId };
}

function computeBadges(u) {
  const stats = {
    completed: db.prepare(`SELECT COUNT(*) c FROM tasks WHERE completed_by = ? AND status='Done'`).get(u.id).c,
    onTime: db.prepare(`SELECT COUNT(*) c FROM tasks WHERE completed_by=? AND status='Done' AND due_date IS NOT NULL AND due_date!='' AND date(completed_at)<=due_date`).get(u.id).c,
    sameDay: db.prepare(`SELECT COUNT(*) c FROM tasks WHERE completed_by=? AND status='Done' AND allotted_date IS NOT NULL AND allotted_date!='' AND date(completed_at)=allotted_date`).get(u.id).c,
    visits: db.prepare(`SELECT COUNT(*) c FROM visit_members WHERE user_id=?`).get(u.id).c,
    closedCases: db.prepare(`SELECT COUNT(*) c FROM activity_log WHERE user_id=? AND entity_type='case' AND action IN ('closed','status')`).get(u.id).c,
    categories: db.prepare(`SELECT COUNT(DISTINCT category) c FROM tasks WHERE completed_by=? AND status='Done'`).get(u.id).c,
    checklistDone: db.prepare(`SELECT COUNT(*) c FROM tasks t JOIN task_checklist tc ON tc.task_id=t.id WHERE t.completed_by=? AND t.status='Done' AND tc.done=1`).get(u.id).c
  };
  let streak = 0;
  const days = db.prepare(`SELECT DISTINCT date(created_at) d FROM activity_log WHERE user_id=? ORDER BY d DESC`).all(u.id);
  if (days.length) {
    const set = new Set(days.map(d => d.d));
    let d = new Date();
    let cursor = d.toLocaleDateString('en-CA');
    while (set.has(cursor)) { streak++; d.setDate(d.getDate() - 1); cursor = d.toLocaleDateString('en-CA'); }
  }
  stats.streak = streak;
  const defs = [
    { id: 'first_assignment', icon: 'fa-flag-checkered', name: 'First Assignment', desc: 'Complete your first task', test: stats.completed >= 1 },
    { id: 'task_tiger', icon: 'fa-paw', name: 'Task Tiger', desc: 'Complete 15 tasks', test: stats.completed >= 15 },
    { id: 'on_time_pro', icon: 'fa-clock', name: 'On-Time Pro', desc: 'Complete 10 tasks on or before due date', test: stats.onTime >= 10 },
    { id: 'speedster', icon: 'fa-bolt', name: 'Speedster', desc: 'Complete 5 tasks on the day they are allotted', test: stats.sameDay >= 5 },
    { id: 'streak_3', icon: 'fa-fire', name: 'On Fire', desc: 'Work on tasks 3 days in a row', test: stats.streak >= 3 },
    { id: 'court_crusader', icon: 'fa-building-columns', name: 'Court Crusader', desc: 'Attend 5 department visits', test: stats.visits >= 5 },
    { id: 'case_cracker', icon: 'fa-gavel', name: 'Case Cracker', desc: 'Drive 3 cases to closure', test: stats.closedCases >= 3 },
    { id: 'deadline_dodger', icon: 'fa-hourglass-half', name: 'Deadline Dodger', desc: 'Complete 3 tasks exactly on due date', test: stats.onTime >= 3 && stats.sameDay >= 1 },
    { id: 'all_rounder', icon: 'fa-layer-group', name: 'All-Rounder', desc: 'Complete tasks in 3 different categories', test: stats.categories >= 3 },
    { id: 'checklist_master', icon: 'fa-list-check', name: 'Checklist Master', desc: 'Complete 5 tasks with fully checked checklists', test: stats.checklistDone >= 5 }
  ];
  return { stats, badges: defs.map(d => ({ ...d, achieved: d.test })) };
}

function parseTaskFilters(q) {
  const w = [];
  const p = [];
  if (q.status) { const list = String(q.status).split(','); w.push(`t.status IN (${list.map(() => '?').join(',')})`); p.push(...list); }
  if (q.priority) { const list = String(q.priority).split(','); w.push(`t.priority IN (${list.map(() => '?').join(',')})`); p.push(...list); }
  if (q.assignee) { const list = String(q.assignee).split(','); w.push(`t.assigned_to IN (${list.map(() => '?').join(',')})`); p.push(...list); }
  if (q.category) { w.push(`t.category = ?`); p.push(q.category); }
  if (q.case_id) { w.push(`t.case_id = ?`); p.push(Number(q.case_id)); }
  if (q.due_from) { w.push(`t.due_date >= ?`); p.push(q.due_from); }
  if (q.due_to) { w.push(`t.due_date <= ?`); p.push(q.due_to); }
  if (q.allotted_from) { w.push(`t.allotted_date >= ?`); p.push(q.allotted_from); }
  if (q.allotted_to) { w.push(`t.allotted_date <= ?`); p.push(q.allotted_to); }
  if (q.overdue === '1') { w.push(`t.due_date < ? AND t.status != 'Done'`); p.push(today()); }
  if (q.mine === '1') { w.push(`t.assigned_to = ?`); p.push(Number(q.mineUser || q.assignee) || 0); }
  if (q.q) { w.push(`(t.title LIKE ? OR t.description LIKE ? OR t.tags LIKE ? OR COALESCE(c.case_no,'') LIKE ? OR COALESCE(c.title,'') LIKE ?)`); const like = `%${q.q}%`; p.push(like, like, like, like, like); }
  return { where: w.length ? 'WHERE ' + w.join(' AND ') : '', params: p };
}

/* ---------------- AUTH ---------------- */
app.post('/api/auth/login', (req, res) => {
  const { username, password } = req.body || {};
  const u = db.prepare(`SELECT * FROM users WHERE username = ? AND active = 1`).get(String(username || '').toLowerCase().trim());
  if (!u) return res.status(401).json({ error: 'Invalid username or password' });
  const hash = db.hashPassword(password || '', u.salt);
  if (hash !== u.password_hash) return res.status(401).json({ error: 'Invalid username or password' });
  const token = uid();
  const expires = new Date(Date.now() + 30 * 24 * 3600 * 1000).toISOString();
  db.prepare(`INSERT INTO sessions (token, user_id, expires_at) VALUES (?,?,?)`).run(token, u.id, expires);
  logActivity(u.id, 'login', 'user', u.id, `${u.name} logged in`);
  res.json({ token, user: publicUser(u) });
});
app.post('/api/auth/logout', auth, (req, res) => {
  db.prepare(`DELETE FROM sessions WHERE token = ?`).run(req.token);
  logActivity(req.userId, 'logout', 'user', req.userId, `${req.userName} logged out`);
  res.json({ ok: true });
});
app.get('/api/auth/me', auth, (req, res) => {
  const u = db.prepare(`SELECT * FROM users WHERE id = ?`).get(req.userId);
  if (!u) return res.status(401).json({ error: 'User not found' });
  res.json({ user: publicUser(u) });
});
app.get('/api/meta', (req, res) => {
  const s = db.prepare(`SELECT key, value FROM settings`).all();
  const kv = Object.fromEntries(s.map(r => [r.key, r.value]));
  res.json({
    brand: { name: kv.brand_name || APP.name, tagline: kv.brand_tagline, team: kv.team_name },
    credits: APP.credits,
    version: APP.version,
    defaultAdmin: db.prepare(`SELECT COUNT(*) c FROM users`).get().c <= 1
  });
});

/* ---------------- USERS ---------------- */
app.get('/api/users', auth, (req, res) => {
  const { rows } = userStats();
  res.json({ users: rows.map(r => ({ ...publicUser(r), total_points: r.total_points, completed: r.completed, on_time: r.on_time, visits: r.visits, open_tasks: r.open_tasks, level: r.level, level_title: r.level_title, xp_progress: r.xp_progress, xp_need: r.xp_need, rate: r.rate })) });
});
app.post('/api/users', auth, admin, (req, res) => {
  const { name, username, password, role, email, phone, color, title } = req.body || {};
  if (!name || !username || !password) return res.status(400).json({ error: 'name, username and password are required' });
  const exists = db.prepare(`SELECT id FROM users WHERE username = ?`).get(String(username).toLowerCase().trim());
  if (exists) return res.status(400).json({ error: 'Username already taken' });
  const salt = db.makeSalt();
  const r = db.prepare(`INSERT INTO users (name, username, role, email, phone, color, title, password_hash, salt) VALUES (?,?,?,?,?,?,?,?,?)`)
    .run(name, String(username).toLowerCase().trim(), role === 'admin' ? 'admin' : 'member', email || null, phone || null, color || '#6366f1', title || null, db.hashPassword(password, salt), salt);
  logActivity(req.userId, 'created', 'user', r.lastInsertRowid, `Team member ${name} added`);
  res.json({ user: publicUser(db.prepare(`SELECT * FROM users WHERE id = ?`).get(r.lastInsertRowid)) });
});
app.put('/api/users/:id', auth, admin, (req, res) => {
  const u = db.prepare(`SELECT * FROM users WHERE id = ?`).get(Number(req.params.id));
  if (!u) return res.status(404).json({ error: 'User not found' });
  const b = req.body || {};
  if (b.active !== undefined && b.active === 0 && req.userId === u.id) return res.status(400).json({ error: 'You cannot deactivate yourself' });
  db.prepare(`UPDATE users SET name=?, role=?, email=?, phone=?, color=?, title=?, active=?, updated_at=? WHERE id=?`)
    .run(b.name || u.name, b.role || u.role, b.email ?? u.email, b.phone ?? u.phone, b.color || u.color, b.title ?? u.title, b.active === undefined ? u.active : b.active, nowDatetime(), u.id);
  if (b.password) {
    const salt = db.makeSalt();
    db.prepare(`UPDATE users SET password_hash=?, salt=? WHERE id=?`).run(db.hashPassword(b.password, salt), salt, u.id);
  }
  logActivity(req.userId, 'updated', 'user', u.id, `Updated profile of ${b.name || u.name}`);
  res.json({ user: publicUser(db.prepare(`SELECT * FROM users WHERE id = ?`).get(u.id)) });
});
app.put('/api/me', auth, (req, res) => {
  const b = req.body || {};
  const u = db.prepare(`SELECT * FROM users WHERE id = ?`).get(req.userId);
  db.prepare(`UPDATE users SET name=?, email=?, phone=?, color=?, title=?, updated_at=? WHERE id=?`)
    .run(b.name || u.name, b.email ?? u.email, b.phone ?? u.phone, b.color || u.color, b.title ?? u.title, nowDatetime(), u.id);
  if (b.password) {
    const salt = db.makeSalt();
    db.prepare(`UPDATE users SET password_hash=?, salt=? WHERE id=?`).run(db.hashPassword(b.password, salt), salt, u.id);
  }
  logActivity(req.userId, 'updated', 'user', u.id, 'Updated own profile');
  res.json({ user: publicUser(db.prepare(`SELECT * FROM users WHERE id = ?`).get(u.id)) });
});

/* ---------------- CASES ---------------- */
app.get('/api/cases', auth, (req, res) => {
  const w = [];
  const p = [];
  if (req.query.status) { w.push(`c.status = ?`); p.push(req.query.status); }
  if (req.query.case_type) { w.push(`c.case_type = ?`); p.push(req.query.case_type); }
  if (req.query.assignee) { w.push(`c.assigned_to = ?`); p.push(Number(req.query.assignee)); }
  if (req.query.q) { const like = `%${req.query.q}%`; w.push(`(c.case_no LIKE ? OR c.title LIKE ? OR c.client_name LIKE ? OR c.party_name LIKE ? OR c.authority LIKE ? OR c.gstin LIKE ? OR c.pan LIKE ? OR COALESCE(cl.name,'') LIKE ?)`); p.push(like, like, like, like, like, like, like, like); }
  const where = w.length ? 'WHERE ' + w.join(' AND ') : '';
  const rows = db.prepare(`
    SELECT c.*, u.name AS assignee_name, u.color AS assignee_color, cl.name AS client_ref_name,
      (SELECT COUNT(*) FROM tasks t WHERE t.case_id = c.id AND t.status != 'Done') AS open_tasks,
      (SELECT COUNT(*) FROM tasks t WHERE t.case_id = c.id AND t.status = 'Done') AS done_tasks
    FROM cases c LEFT JOIN users u ON u.id = c.assigned_to LEFT JOIN clients cl ON cl.id = c.client_id ${where} ORDER BY c.updated_at DESC`).all(...p);
  res.json({ cases: rows });
});
app.get('/api/cases/:id', auth, (req, res) => {
  const c = db.prepare(`SELECT c.*, u.name AS assignee_name, u.color AS assignee_color, cl.name AS client_ref_name FROM cases c LEFT JOIN users u ON u.id=c.assigned_to LEFT JOIN clients cl ON cl.id=c.client_id WHERE c.id=?`).get(Number(req.params.id));
  if (!c) return res.status(404).json({ error: 'Case not found' });
  const tasks = db.prepare(`SELECT * FROM tasks WHERE case_id=? ORDER BY CASE priority WHEN 'Urgent' THEN 0 WHEN 'High' THEN 1 WHEN 'Medium' THEN 2 ELSE 3 END, due_date ASC`).all(c.id);
  const visits = db.prepare(`SELECT vc.*, v.dept_name, v.visit_date, v.officer_name, v.officer_post, v.status AS visit_status FROM visit_cases vc JOIN visits v ON v.id = vc.visit_id WHERE vc.case_id=? ORDER BY v.visit_date DESC`).all(c.id);
  const steps = db.prepare(`SELECT cs.*, u.name AS done_by_name FROM case_steps cs LEFT JOIN users u ON u.id=cs.done_by WHERE cs.case_id=? ORDER BY cs.id`).all(c.id);
  const documents = db.prepare(`SELECT d.*, u.name AS added_by_name FROM documents d LEFT JOIN users u ON u.id=d.created_by WHERE d.case_id=? ORDER BY d.doc_date DESC, d.id DESC`).all(c.id);
  const hearings = db.prepare(`SELECT h.*, u.name AS attended_by_name FROM hearings h LEFT JOIN users u ON u.id=h.attended_by WHERE h.case_id=? ORDER BY h.hearing_date DESC`).all(c.id);
  res.json({ ...c, tasks, visits, steps, documents, hearings });
});
app.post('/api/cases', auth, (req, res) => {
  const b = req.body || {};
  if (!b.case_no || !b.title) return res.status(400).json({ error: 'case_no and title are required' });
  const r = db.prepare(`INSERT INTO cases (case_no, case_type, title, client_name, client_id, party_name, authority, forum, assessment_year, financial_year, gstin, pan, status, assigned_to, next_hearing_date, city, remarks, created_by) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`)
    .run(b.case_no, b.case_type || 'GST', b.title, b.client_name || null, b.client_id || null, b.party_name || null, b.authority || null, b.forum || null, b.assessment_year || null, b.financial_year || null, b.gstin || null, b.pan || null, b.status || 'Open', b.assigned_to || null, valDate(b.next_hearing_date) || null, b.city || null, b.remarks || null, req.userId);
  logActivity(req.userId, 'created', 'case', r.lastInsertRowid, `${b.case_no} - ${b.title}`);
  broadcast({ type: 'case', id: r.lastInsertRowid });
  res.json({ id: r.lastInsertRowid });
});
app.put('/api/cases/:id', auth, (req, res) => {
  const c = db.prepare(`SELECT * FROM cases WHERE id=?`).get(Number(req.params.id));
  if (!c) return res.status(404).json({ error: 'Case not found' });
  const b = req.body || {};
  const oldStatus = c.status;
  db.prepare(`UPDATE cases SET case_no=?, case_type=?, title=?, client_name=?, client_id=?, party_name=?, authority=?, forum=?, assessment_year=?, financial_year=?, gstin=?, pan=?, status=?, assigned_to=?, next_hearing_date=?, city=?, remarks=?, updated_at=? WHERE id=?`)
    .run(b.case_no || c.case_no, b.case_type || c.case_type, b.title || c.title, b.client_name ?? c.client_name, b.client_id === undefined ? c.client_id : b.client_id, b.party_name ?? c.party_name, b.authority ?? c.authority, b.forum ?? c.forum, b.assessment_year ?? c.assessment_year, b.financial_year ?? c.financial_year, b.gstin ?? c.gstin, b.pan ?? c.pan, b.status || c.status, b.assigned_to ?? c.assigned_to, valDate(b.next_hearing_date) ?? c.next_hearing_date, b.city ?? c.city, b.remarks ?? c.remarks, nowDatetime(), c.id);
  if (b.status && b.status !== oldStatus) logActivity(req.userId, 'status', 'case', c.id, `Case ${c.case_no} status → ${b.status}`);
  else logActivity(req.userId, 'updated', 'case', c.id, `Updated case ${c.case_no}`);
  res.json({ id: c.id });
});

/* ---------------- CASE STEPS (case plan of action checklist) ---------------- */
app.post('/api/cases/:id/steps', auth, (req, res) => {
  const step = String(req.body.step || '').trim();
  if (!step) return res.status(400).json({ error: 'step is required' });
  const r = db.prepare(`INSERT INTO case_steps (case_id, step) VALUES (?,?)`).run(Number(req.params.id), step);
  logActivity(req.userId, 'checklist', 'case', Number(req.params.id), `Added case plan step "${step}"`);
  res.json({ id: r.lastInsertRowid });
});
app.put('/api/cases/:id/steps/:sid', auth, (req, res) => {
  const s = db.prepare(`SELECT * FROM case_steps WHERE id=?`).get(Number(req.params.sid));
  if (!s) return res.status(404).json({ error: 'Step not found' });
  const done = req.body.done ? 1 : 0;
  db.prepare(`UPDATE case_steps SET done=?, done_by=?, done_at=? WHERE id=?`)
    .run(done, done ? req.userId : null, done ? nowDatetime() : null, s.id);
  logActivity(req.userId, done ? 'checked' : 'unchecked', 'case', s.case_id, `${done ? 'Checked' : 'Unchecked'} case plan step "${s.step}"`);
  res.json({ id: s.id, done });
});
app.delete('/api/cases/:id/steps/:sid', auth, (req, res) => {
  db.prepare(`DELETE FROM case_steps WHERE id=?`).run(Number(req.params.sid));
  res.json({ ok: true });
});

/* ---------------- TASKS ---------------- */
function taskRow(row) {
  return {
    ...row,
    checklist_total: row.checklist_total || 0,
    checklist_done: row.checklist_done || 0
  };
}
app.get('/api/tasks', auth, (req, res) => {
  const f = parseTaskFilters(req.query);
  const rows = db.prepare(`
    SELECT t.*, u.name AS assignee_name, u.color AS assignee_color, a.name AS assigned_by_name,
      c.case_no, c.title AS case_title, c.case_type AS case_type,
      (SELECT COUNT(*) FROM task_checklist tc WHERE tc.task_id = t.id) AS checklist_total,
      (SELECT COUNT(*) FROM task_checklist tc WHERE tc.task_id = t.id AND tc.done = 1) AS checklist_done
    FROM tasks t
    LEFT JOIN users u ON u.id = t.assigned_to
    LEFT JOIN users a ON a.id = t.assigned_by
    LEFT JOIN cases c ON c.id = t.case_id
    ${f.where}
    ORDER BY CASE t.priority WHEN 'Urgent' THEN 0 WHEN 'High' THEN 1 WHEN 'Medium' THEN 2 ELSE 3 END,
      CASE WHEN t.status='Done' THEN 1 ELSE 0 END,
      CASE WHEN t.due_date IS NULL OR t.due_date='' THEN 1 ELSE 0 END, t.due_date ASC, t.id DESC`).all(...f.params);
  res.json({ tasks: rows.map(taskRow) });
});
app.post('/api/tasks', auth, (req, res) => {
  const b = req.body || {};
  if (!b.title) return res.status(400).json({ error: 'title is required' });
  const r = db.prepare(`INSERT INTO tasks (title, description, category, case_id, assigned_to, assigned_by, allotted_date, due_date, priority, status, tags, est_hours, logged_hours, created_by) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)`)
    .run(b.title, b.description || null, b.category || 'General', b.case_id || null, b.assigned_to || null, b.assigned_to ? req.userId : null, valDate(b.allotted_date) || today(), valDate(b.due_date) || null, b.priority || 'Medium', b.status || 'To Do', b.tags || null, b.est_hours ? Number(b.est_hours) : null, b.logged_hours ? Number(b.logged_hours) : null, req.userId);
  const tid = r.lastInsertRowid;
  const items = Array.isArray(b.checklist) ? b.checklist : [];
  const ins = db.prepare(`INSERT INTO task_checklist (task_id, item) VALUES (?,?)`);
  for (const it of items) if (it && it.trim()) ins.run(tid, it.trim());
  const who = b.assigned_to ? db.prepare(`SELECT name FROM users WHERE id=?`).get(b.assigned_to)?.name : null;
  logActivity(req.userId, 'created', 'task', tid, `Task "${b.title}" ${who ? 'assigned to ' + who : ''}`);
  if (b.assigned_to && b.assigned_to !== req.userId) {
    broadcast({ type: 'assign', taskId: tid, to: b.assigned_to, from: req.userName, title: b.title });
  }
  res.json({ id: tid });
});
/* ---------------- BULK TASK ACTIONS ---------------- */
app.post('/api/tasks/bulk/status', auth, (req, res) => {
  const b = req.body || {};
  const ids = Array.isArray(b.ids) ? b.ids.map(Number).filter(Number.isInteger) : [];
  const status = b.status;
  if (!ids.length || !VALID_STATUS.includes(status)) return res.status(400).json({ error: 'ids and a valid status are required' });
  const update = db.prepare(`UPDATE tasks SET status=?, updated_at=? WHERE id=?`);
  const doneUpdate = db.prepare(`UPDATE tasks SET status='Done', completed_at=?, completed_by=?, updated_at=? WHERE id=?`);
  const insPts = db.prepare(`INSERT INTO points_log (user_id, task_id, points, reason) VALUES (?,?,?,?)`);
  let totalEarned = 0, doneCount = 0;
  for (const id of ids) {
    const t = db.prepare(`SELECT * FROM tasks WHERE id=?`).get(id);
    if (!t) continue;
    if (status === 'Done' && t.status !== 'Done') {
      const onTime = !t.due_date || today() <= t.due_date;
      const earned = (PRIORITY_BASE[t.priority] || 10) + (onTime ? 10 : 0);
      doneUpdate.run(nowDatetime(), req.userId, nowDatetime(), id);
      insPts.run(req.userId, id, earned, `Completed task: ${t.title}`);
      totalEarned += earned; doneCount++;
      logActivity(req.userId, 'completed', 'task', id, `Completed "${t.title}" (+${earned} pts)`);
      broadcast({ type: 'points', userId: req.userId, points: earned, taskId: id, title: t.title });
    } else if (t.status === 'Done' && status !== 'Done') {
      db.prepare(`DELETE FROM points_log WHERE task_id=?`).run(id);
      db.prepare(`UPDATE tasks SET status=?, completed_at=NULL, completed_by=NULL, points=0, updated_at=? WHERE id=?`).run(status, nowDatetime(), id);
    } else {
      update.run(status, nowDatetime(), id);
    }
  }
  logActivity(req.userId, 'bulk', 'task', 0, `Bulk updated ${ids.length} task(s) → ${status}`);
  res.json({ ok: true, done: doneCount, earned: totalEarned });
});
app.post('/api/tasks/bulk/assign', auth, (req, res) => {
  const b = req.body || {};
  const ids = Array.isArray(b.ids) ? b.ids.map(Number).filter(Number.isInteger) : [];
  const assignee = Number(b.assignee) || null;
  if (!ids.length) return res.status(400).json({ error: 'ids are required' });
  if (assignee) {
    const u = db.prepare(`SELECT name FROM users WHERE id=?`).get(assignee);
    if (!u) return res.status(404).json({ error: 'Assignee not found' });
    db.prepare(`UPDATE tasks SET assigned_to=?, updated_at=? WHERE id=?`).run(assignee, nowDatetime(), ids[0]);
    for (const id of ids.slice(1)) db.prepare(`UPDATE tasks SET assigned_to=?, updated_at=? WHERE id=?`).run(assignee, nowDatetime(), id);
    logActivity(req.userId, 'bulk', 'task', 0, `Bulk assigned ${ids.length} task(s) to ${u.name}`);
    for (const id of ids) broadcast({ type: 'assign', taskId: id, to: assignee, from: req.userName, title: 'Bulk assignment' });
  } else {
    db.prepare(`UPDATE tasks SET assigned_to=NULL, updated_at=? WHERE id IN (${ids.map(() => '?').join(',')})`).run(nowDatetime(), ...ids);
    logActivity(req.userId, 'bulk', 'task', 0, `Bulk unassigned ${ids.length} task(s)`);
  }
  res.json({ ok: true });
});
app.post('/api/tasks/bulk/delete', auth, (req, res) => {
  const b = req.body || {};
  const ids = Array.isArray(b.ids) ? b.ids.map(Number).filter(Number.isInteger) : [];
  if (!ids.length) return res.status(400).json({ error: 'ids are required' });
  for (const id of ids) {
    db.prepare(`DELETE FROM task_checklist WHERE task_id=?`).run(id);
    db.prepare(`DELETE FROM task_comments WHERE task_id=?`).run(id);
    db.prepare(`DELETE FROM points_log WHERE task_id=?`).run(id);
    db.prepare(`DELETE FROM tasks WHERE id=?`).run(id);
  }
  logActivity(req.userId, 'bulk', 'task', 0, `Bulk deleted ${ids.length} task(s)`);
  res.json({ ok: true });
});

app.get('/api/tasks/:id', auth, (req, res) => {
  const t = db.prepare(`SELECT t.*, u.name AS assignee_name, u.color AS assignee_color, a.name AS assigned_by_name, c.case_no, c.title AS case_title FROM tasks t LEFT JOIN users u ON u.id=t.assigned_to LEFT JOIN users a ON a.id=t.assigned_by LEFT JOIN cases c ON c.id=t.case_id WHERE t.id=?`).get(Number(req.params.id));
  if (!t) return res.status(404).json({ error: 'Task not found' });
  const checklist = db.prepare(`SELECT tc.*, u.name AS done_by_name FROM task_checklist tc LEFT JOIN users u ON u.id=tc.done_by WHERE tc.task_id=? ORDER BY tc.id`).all(t.id);
  const comments = db.prepare(`SELECT tc.*, u.name AS user_name, u.color AS user_color FROM task_comments tc LEFT JOIN users u ON u.id=tc.user_id WHERE tc.task_id=? ORDER BY tc.id`).all(t.id);
  const history = db.prepare(`SELECT * FROM activity_log WHERE entity_type='task' AND entity_id=? ORDER BY id DESC LIMIT 30`).all(t.id);
  res.json({ ...t, checklist, comments, history });
});
app.put('/api/tasks/:id', auth, (req, res) => {
  const t = db.prepare(`SELECT * FROM tasks WHERE id=?`).get(Number(req.params.id));
  if (!t) return res.status(404).json({ error: 'Task not found' });
  const b = req.body || {};
  const newStatus = b.status || t.status;
  db.prepare(`UPDATE tasks SET title=?, description=?, category=?, case_id=?, assigned_to=?, allotted_date=?, due_date=?, priority=?, tags=?, est_hours=?, logged_hours=?, updated_at=? WHERE id=?`)
    .run(b.title || t.title, b.description ?? t.description, b.category || t.category, b.case_id ?? t.case_id, b.assigned_to ?? t.assigned_to, valDate(b.allotted_date) ?? t.allotted_date, valDate(b.due_date) ?? t.due_date, b.priority || t.priority, b.tags ?? t.tags, b.est_hours === undefined ? t.est_hours : (b.est_hours === '' || b.est_hours === null ? null : Number(b.est_hours)), b.logged_hours === undefined ? t.logged_hours : (b.logged_hours === '' || b.logged_hours === null ? null : Number(b.logged_hours)), nowDatetime(), t.id);
  let earned = 0;
  if (newStatus === 'Done' && t.status !== 'Done') {
    const onTime = !t.due_date || today() <= t.due_date;
    earned = (PRIORITY_BASE[t.priority] || 10) + (onTime ? 10 : 0);
    db.prepare(`UPDATE tasks SET status='Done', completed_at=?, completed_by=?, points=?, updated_at=? WHERE id=?`)
      .run(nowDatetime(), req.userId, earned, nowDatetime(), t.id);
    db.prepare(`INSERT INTO points_log (user_id, task_id, points, reason) VALUES (?,?,?,?)`).run(req.userId, t.id, earned, `Completed task: ${t.title}`);
    logActivity(req.userId, 'completed', 'task', t.id, `Completed "${t.title}" (+${earned} pts)`);
    broadcast({ type: 'points', userId: req.userId, points: earned, taskId: t.id, title: t.title });
  } else if (newStatus !== 'Done' && t.status === 'Done') {
    db.prepare(`UPDATE tasks SET status=?, completed_at=NULL, completed_by=NULL, points=0, updated_at=? WHERE id=?`).run(newStatus, nowDatetime(), t.id);
    db.prepare(`DELETE FROM points_log WHERE task_id=?`).run(t.id);
    logActivity(req.userId, 'updated', 'task', t.id, `Reopened task "${t.title}"`);
  }
  if (b.assigned_to && b.assigned_to !== t.assigned_to) {
    const who = db.prepare(`SELECT name FROM users WHERE id=?`).get(b.assigned_to)?.name;
    logActivity(req.userId, 'assigned', 'task', t.id, `Task "${t.title}" reassigned to ${who}`);
    broadcast({ type: 'assign', taskId: t.id, to: b.assigned_to, from: req.userName, title: t.title });
  } else if (!earned && !(newStatus !== 'Done' && t.status === 'Done')) {
    logActivity(req.userId, 'updated', 'task', t.id, `Updated task "${t.title}"`);
  }
  if (Array.isArray(b.checklist)) {
    const ins = db.prepare(`INSERT INTO task_checklist (task_id, item) VALUES (?,?)`);
    for (const it of b.checklist) if (it && it.trim()) ins.run(t.id, it.trim());
  }
  if (Array.isArray(b.remove_checklist)) {
    const del = db.prepare(`DELETE FROM task_checklist WHERE id=? AND task_id=?`);
    for (const id of b.remove_checklist) del.run(Number(id), t.id);
  }
  res.json({ id: t.id, earned });
});
app.post('/api/tasks/:id/status', auth, (req, res) => {
  const t = db.prepare(`SELECT * FROM tasks WHERE id=?`).get(Number(req.params.id));
  if (!t) return res.status(404).json({ error: 'Task not found' });
  const newStatus = req.body.status;
  if (!VALID_STATUS.includes(newStatus)) return res.status(400).json({ error: 'Invalid status' });
  let award = 0, earned = 0;
  if (newStatus === 'Done' && t.status !== 'Done') {
    const onTime = !t.due_date || today() <= t.due_date;
    earned = (PRIORITY_BASE[t.priority] || 10) + (onTime ? 10 : 0);
    db.prepare(`UPDATE tasks SET status='Done', completed_at=?, completed_by=?, points=?, updated_at=? WHERE id=?`)
      .run(nowDatetime(), req.userId, earned, nowDatetime(), t.id);
    db.prepare(`INSERT INTO points_log (user_id, task_id, points, reason) VALUES (?,?,?,?)`).run(req.userId, t.id, earned, `Completed task: ${t.title}`);
    logActivity(req.userId, 'completed', 'task', t.id, `Completed "${t.title}" (+${earned} pts)`);
    broadcast({ type: 'points', userId: req.userId, points: earned, taskId: t.id, title: t.title });
    award = earned;
  } else if (t.status === 'Done' && newStatus !== 'Done') {
    db.prepare(`UPDATE tasks SET status=?, completed_at=NULL, completed_by=NULL, points=0, updated_at=? WHERE id=?`).run(newStatus, nowDatetime(), t.id);
    db.prepare(`DELETE FROM points_log WHERE task_id=?`).run(t.id);
    logActivity(req.userId, 'updated', 'task', t.id, `Reopened task "${t.title}"`);
  } else {
    db.prepare(`UPDATE tasks SET status=?, updated_at=? WHERE id=?`).run(newStatus, nowDatetime(), t.id);
    logActivity(req.userId, 'status', 'task', t.id, `Task "${t.title}" → ${newStatus}`);
  }
  const updated = db.prepare(`SELECT * FROM tasks WHERE id=?`).get(t.id);
  res.json({ id: t.id, status: updated.status, earned });
});
app.post('/api/tasks/:id/checklist', auth, (req, res) => {
  const item = String(req.body.item || '').trim();
  if (!item) return res.status(400).json({ error: 'item is required' });
  const r = db.prepare(`INSERT INTO task_checklist (task_id, item) VALUES (?,?)`).run(Number(req.params.id), item);
  logActivity(req.userId, 'checklist', 'task', Number(req.params.id), `Added checklist item "${item}"`);
  res.json({ id: r.lastInsertRowid });
});
app.put('/api/tasks/:id/checklist/:cid', auth, (req, res) => {
  const c = db.prepare(`SELECT * FROM task_checklist WHERE id=?`).get(Number(req.params.cid));
  if (!c) return res.status(404).json({ error: 'Checklist item not found' });
  const done = req.body.done ? 1 : 0;
  db.prepare(`UPDATE task_checklist SET done=?, done_by=?, done_at=? WHERE id=?`)
    .run(done, done ? req.userId : null, done ? nowDatetime() : null, c.id);
  logActivity(req.userId, done ? 'checked' : 'unchecked', 'task', c.task_id, `${done ? 'Checked' : 'Unchecked'} "${c.item}"`);
  res.json({ id: c.id, done });
});
app.delete('/api/tasks/:id/checklist/:cid', auth, (req, res) => {
  db.prepare(`DELETE FROM task_checklist WHERE id=?`).run(Number(req.params.cid));
  res.json({ ok: true });
});
app.post('/api/tasks/:id/comments', auth, (req, res) => {
  const text = String(req.body.text || '').trim();
  if (!text) return res.status(400).json({ error: 'text is required' });
  const r = db.prepare(`INSERT INTO task_comments (task_id, user_id, text) VALUES (?,?,?)`).run(Number(req.params.id), req.userId, text);
  logActivity(req.userId, 'commented', 'task', Number(req.params.id), `Commented: ${text.slice(0, 80)}`);
  broadcast({ type: 'comment', taskId: Number(req.params.id) });
  res.json({ id: r.lastInsertRowid });
});
app.delete('/api/tasks/:id/comments/:cid', auth, (req, res) => {
  db.prepare(`DELETE FROM task_comments WHERE id=?`).run(Number(req.params.cid));
  res.json({ ok: true });
});
app.delete('/api/tasks/:id', auth, (req, res) => {
  const t = db.prepare(`SELECT * FROM tasks WHERE id=?`).get(Number(req.params.id));
  if (!t) return res.status(404).json({ error: 'Task not found' });
  db.prepare(`DELETE FROM task_checklist WHERE task_id=?`).run(t.id);
  db.prepare(`DELETE FROM task_comments WHERE task_id=?`).run(t.id);
  db.prepare(`DELETE FROM points_log WHERE task_id=?`).run(t.id);
  db.prepare(`DELETE FROM tasks WHERE id=?`).run(t.id);
  logActivity(req.userId, 'deleted', 'task', t.id, `Deleted task "${t.title}"`);
  broadcast({ type: 'task', id: t.id });
  res.json({ ok: true });
});
app.delete('/api/cases/:id', auth, (req, res) => {
  const c = db.prepare(`SELECT * FROM cases WHERE id=?`).get(Number(req.params.id));
  if (!c) return res.status(404).json({ error: 'Case not found' });
  const taskIds = db.prepare(`SELECT id FROM tasks WHERE case_id=?`).all(c.id).map(r => r.id);
  for (const tid of taskIds) {
    db.prepare(`DELETE FROM task_checklist WHERE task_id=?`).run(tid);
    db.prepare(`DELETE FROM task_comments WHERE task_id=?`).run(tid);
    db.prepare(`DELETE FROM points_log WHERE task_id=?`).run(tid);
  }
  db.prepare(`DELETE FROM tasks WHERE case_id=?`).run(c.id);
  db.prepare(`DELETE FROM visit_cases WHERE case_id=?`).run(c.id);
  db.prepare(`DELETE FROM case_steps WHERE case_id=?`).run(c.id);
  db.prepare(`DELETE FROM documents WHERE case_id=?`).run(c.id);
  db.prepare(`DELETE FROM hearings WHERE case_id=?`).run(c.id);
  db.prepare(`DELETE FROM cases WHERE id=?`).run(c.id);
  logActivity(req.userId, 'deleted', 'case', c.id, `Deleted case ${c.case_no} - ${c.title}`);
  broadcast({ type: 'case', id: c.id });
  res.json({ ok: true });
});
app.delete('/api/visits/:id', auth, (req, res) => {
  const v = db.prepare(`SELECT * FROM visits WHERE id=?`).get(Number(req.params.id));
  if (!v) return res.status(404).json({ error: 'Visit not found' });
  db.prepare(`DELETE FROM visit_members WHERE visit_id=?`).run(v.id);
  db.prepare(`DELETE FROM visit_cases WHERE visit_id=?`).run(v.id);
  db.prepare(`DELETE FROM visit_steps WHERE visit_id=?`).run(v.id);
  db.prepare(`DELETE FROM points_log WHERE visit_id=?`).run(v.id);
  db.prepare(`DELETE FROM visits WHERE id=?`).run(v.id);
  logActivity(req.userId, 'deleted', 'visit', v.id, `Deleted visit ${v.dept_name}`);
  broadcast({ type: 'visit', id: v.id });
  res.json({ ok: true });
});

/* ---------------- VISITS ---------------- */
app.get('/api/visits', auth, (req, res) => {
  const w = [];
  const p = [];
  if (req.query.status) { w.push(`v.status = ?`); p.push(req.query.status); }
  if (req.query.from) { w.push(`v.visit_date >= ?`); p.push(req.query.from); }
  if (req.query.to) { w.push(`v.visit_date <= ?`); p.push(req.query.to); }
  if (req.query.member) { w.push(`v.id IN (SELECT vm.visit_id FROM visit_members vm WHERE vm.user_id = ?)`); p.push(Number(req.query.member)); }
  if (req.query.q) { const like = `%${req.query.q}%`; w.push(`(v.dept_name LIKE ? OR v.officer_name LIKE ? OR v.officer_post LIKE ? OR v.purpose LIKE ?)`); p.push(like, like, like, like); }
  const where = w.length ? 'WHERE ' + w.join(' AND ') : '';
  const rows = db.prepare(`
    SELECT v.*,
      (SELECT COUNT(*) FROM visit_cases vc WHERE vc.visit_id = v.id) AS case_count,
      (SELECT COUNT(*) FROM visit_cases vc WHERE vc.visit_id = v.id AND vc.status='Covered') AS covered_count,
      (SELECT GROUP_CONCAT(u.name, ', ') FROM visit_members vm JOIN users u ON u.id=vm.user_id WHERE vm.visit_id=v.id) AS members
    FROM visits v ${where} ORDER BY v.visit_date ASC`).all(...p);
  res.json({ visits: rows });
});
app.post('/api/visits', auth, (req, res) => {
  const b = req.body || {};
  if (!b.dept_name || !b.visit_date) return res.status(400).json({ error: 'dept_name and visit_date are required' });
  const r = db.prepare(`INSERT INTO visits (dept_name, visit_date, officer_name, officer_post, purpose, plan_of_action, status, remarks, created_by) VALUES (?,?,?,?,?,?,?,?,?)`)
    .run(b.dept_name, b.visit_date, b.officer_name || null, b.officer_post || null, b.purpose || null, b.plan_of_action || null, b.status || 'Planned', b.remarks || null, req.userId);
  const vid = r.lastInsertRowid;
  const insM = db.prepare(`INSERT OR IGNORE INTO visit_members (visit_id, user_id) VALUES (?,?)`);
  for (const m of (b.members || [])) insM.run(vid, Number(m));
  logActivity(req.userId, 'created', 'visit', vid, `Visit planned: ${b.dept_name} on ${b.visit_date}`);
  broadcast({ type: 'visit', id: vid });
  res.json({ id: vid });
});
app.get('/api/visits/:id', auth, (req, res) => {
  const v = db.prepare(`SELECT * FROM visits WHERE id=?`).get(Number(req.params.id));
  if (!v) return res.status(404).json({ error: 'Visit not found' });
  const members = db.prepare(`SELECT u.id, u.name, u.color, u.email, u.phone FROM visit_members vm JOIN users u ON u.id=vm.user_id WHERE vm.visit_id=?`).all(v.id);
  const cases = db.prepare(`SELECT vc.*, c.case_no, c.title AS case_title, c.case_type, c.authority, c.client_name FROM visit_cases vc JOIN cases c ON c.id=vc.case_id WHERE vc.visit_id=? ORDER BY c.case_no`).all(v.id);
  const steps = db.prepare(`SELECT vs.*, u.name AS done_by_name FROM visit_steps vs LEFT JOIN users u ON u.id=vs.done_by WHERE vs.visit_id=? ORDER BY vs.id`).all(v.id);
  const history = db.prepare(`SELECT * FROM activity_log WHERE entity_type='visit' AND entity_id=? ORDER BY id DESC LIMIT 20`).all(v.id);
  res.json({ ...v, members, cases, steps, history });
});
app.put('/api/visits/:id', auth, (req, res) => {
  const v = db.prepare(`SELECT * FROM visits WHERE id=?`).get(Number(req.params.id));
  if (!v) return res.status(404).json({ error: 'Visit not found' });
  const b = req.body || {};
  const newStatus = b.status || v.status;
  db.prepare(`UPDATE visits SET dept_name=?, visit_date=?, officer_name=?, officer_post=?, purpose=?, plan_of_action=?, status=?, remarks=?, updated_at=? WHERE id=?`)
    .run(b.dept_name || v.dept_name, b.visit_date || v.visit_date, b.officer_name ?? v.officer_name, b.officer_post ?? v.officer_post, b.purpose ?? v.purpose, b.plan_of_action ?? v.plan_of_action, newStatus, b.remarks ?? v.remarks, nowDatetime(), v.id);
  if (b.members) {
    db.prepare(`DELETE FROM visit_members WHERE visit_id=?`).run(v.id);
    const insM = db.prepare(`INSERT OR IGNORE INTO visit_members (visit_id, user_id) VALUES (?,?)`);
    for (const m of b.members) {
      const uid = Number(typeof m === 'object' && m !== null ? m.id ?? m.user_id : m);
      if (Number.isInteger(uid) && uid > 0) insM.run(v.id, uid);
    }
  }
  if (newStatus !== v.status) {
    if (newStatus === 'Completed') {
      const covered = db.prepare(`SELECT COUNT(*) c FROM visit_cases WHERE visit_id=? AND status='Covered'`).get(v.id).c;
      const earned = VISIT_COMPLETE_POINTS + covered * VISIT_COVERAGE_POINTS;
      db.prepare(`INSERT INTO points_log (user_id, points, reason, visit_id) VALUES (?,?,?,?)`).run(req.userId, earned, `Completed visit: ${v.dept_name} (${covered} case(s) covered)`, v.id);
      broadcast({ type: 'points', userId: req.userId, points: earned, taskId: null, title: v.dept_name });
      logActivity(req.userId, 'status', 'visit', v.id, `Visit ${v.dept_name} → ${newStatus} (+${earned} pts)`);
    } else {
      if (v.status === 'Completed') {
        db.prepare(`DELETE FROM points_log WHERE visit_id=?`).run(v.id);
        logActivity(req.userId, 'status', 'visit', v.id, `Visit ${v.dept_name} reverted from Completed (points removed)`);
      } else {
        logActivity(req.userId, 'status', 'visit', v.id, `Visit ${v.dept_name} → ${newStatus}`);
      }
    }
  } else {
    logActivity(req.userId, 'updated', 'visit', v.id, `Updated visit ${v.dept_name}`);
  }
  res.json({ id: v.id });
});
app.post('/api/visits/:id/members', auth, (req, res) => {
  const m = Number(req.body.user_id);
  db.prepare(`INSERT OR IGNORE INTO visit_members (visit_id, user_id) VALUES (?,?)`).run(Number(req.params.id), m);
  logActivity(req.userId, 'updated', 'visit', Number(req.params.id), 'Team member added to visit');
  res.json({ ok: true });
});
app.delete('/api/visits/:id/members/:uid', auth, (req, res) => {
  db.prepare(`DELETE FROM visit_members WHERE visit_id=? AND user_id=?`).run(Number(req.params.id), Number(req.params.uid));
  res.json({ ok: true });
});
app.post('/api/visits/:id/cases', auth, (req, res) => {
  const b = req.body || {};
  const r = db.prepare(`INSERT INTO visit_cases (visit_id, case_id, coverage, outcome, status) VALUES (?,?,?,?,?)`)
    .run(Number(req.params.id), Number(b.case_id), b.coverage || null, b.outcome || null, b.status || 'Covered');
  logActivity(req.userId, 'coverage', 'visit', Number(req.params.id), `Added case coverage to visit`);
  res.json({ id: r.lastInsertRowid });
});
app.put('/api/visits/:id/cases/:vcid', auth, (req, res) => {
  const b = req.body || {};
  db.prepare(`UPDATE visit_cases SET coverage=?, outcome=?, status=? WHERE id=?`)
    .run(b.coverage ?? null, b.outcome ?? null, b.status || 'Covered', Number(req.params.vcid));
  logActivity(req.userId, 'coverage', 'visit', Number(req.params.id), 'Updated case coverage');
  res.json({ ok: true });
});
app.delete('/api/visits/:id/cases/:vcid', auth, (req, res) => {
  db.prepare(`DELETE FROM visit_cases WHERE id=?`).run(Number(req.params.vcid));
  res.json({ ok: true });
});

/* ---------------- VISIT STEPS (plan-of-action checklist) ---------------- */
app.post('/api/visits/:id/steps', auth, (req, res) => {
  const step = String(req.body.step || '').trim();
  if (!step) return res.status(400).json({ error: 'step is required' });
  const r = db.prepare(`INSERT INTO visit_steps (visit_id, step) VALUES (?,?)`).run(Number(req.params.id), step);
  logActivity(req.userId, 'checklist', 'visit', Number(req.params.id), `Added plan step "${step}"`);
  res.json({ id: r.lastInsertRowid });
});
app.put('/api/visits/:id/steps/:sid', auth, (req, res) => {
  const s = db.prepare(`SELECT * FROM visit_steps WHERE id=?`).get(Number(req.params.sid));
  if (!s) return res.status(404).json({ error: 'Step not found' });
  const done = req.body.done ? 1 : 0;
  db.prepare(`UPDATE visit_steps SET done=?, done_by=?, done_at=? WHERE id=?`)
    .run(done, done ? req.userId : null, done ? nowDatetime() : null, s.id);
  logActivity(req.userId, done ? 'checked' : 'unchecked', 'visit', s.visit_id, `${done ? 'Checked' : 'Unchecked'} plan step "${s.step}"`);
  res.json({ id: s.id, done });
});
app.delete('/api/visits/:id/steps/:sid', auth, (req, res) => {
  db.prepare(`DELETE FROM visit_steps WHERE id=?`).run(Number(req.params.sid));
  res.json({ ok: true });
});

/* ---------------- CLIENTS REGISTER ---------------- */
app.get('/api/clients', auth, (req, res) => {
  const w = [];
  const p = [];
  if (req.query.city) { w.push(`cl.city = ?`); p.push(req.query.city); }
  if (req.query.entity_type) { w.push(`cl.entity_type = ?`); p.push(req.query.entity_type); }
  if (req.query.q) { const like = `%${req.query.q}%`; w.push(`(cl.name LIKE ? OR cl.gstin LIKE ? OR cl.pan LIKE ? OR cl.phone LIKE ? OR cl.email LIKE ?)`); p.push(like, like, like, like, like); }
  const where = w.length ? 'WHERE ' + w.join(' AND ') : '';
  const rows = db.prepare(`
    SELECT cl.*,
      (SELECT COUNT(*) FROM cases c WHERE c.client_id = cl.id AND c.status NOT IN ('Won','Partly Allowed','Dismissed','Closed')) AS active_cases,
      (SELECT COUNT(*) FROM cases c WHERE c.client_id = cl.id) AS total_cases,
      (SELECT COUNT(*) FROM tasks t JOIN cases c ON c.id = t.case_id WHERE c.client_id = cl.id AND t.status != 'Done') AS open_tasks
    FROM clients cl ${where} ORDER BY cl.name ASC`).all(...p);
  res.json({ clients: rows });
});
app.get('/api/clients/:id', auth, (req, res) => {
  const cl = db.prepare(`SELECT * FROM clients WHERE id=?`).get(Number(req.params.id));
  if (!cl) return res.status(404).json({ error: 'Client not found' });
  const cases = db.prepare(`SELECT c.*, u.name AS assignee_name, u.color AS assignee_color,
      (SELECT COUNT(*) FROM tasks t WHERE t.case_id = c.id AND t.status != 'Done') AS open_tasks
    FROM cases c LEFT JOIN users u ON u.id = c.assigned_to WHERE c.client_id = ? ORDER BY c.updated_at DESC`).all(cl.id);
  const tasks = db.prepare(`SELECT t.*, c.case_no FROM tasks t JOIN cases c ON c.id = t.case_id WHERE c.client_id = ? AND t.status != 'Done' ORDER BY CASE t.priority WHEN 'Urgent' THEN 0 WHEN 'High' THEN 1 WHEN 'Medium' THEN 2 ELSE 3 END, t.due_date ASC LIMIT 30`).all(cl.id);
  res.json({ ...cl, cases, tasks });
});
app.post('/api/clients', auth, (req, res) => {
  const b = req.body || {};
  if (!b.name) return res.status(400).json({ error: 'Client name is required' });
  const r = db.prepare(`INSERT INTO clients (name, entity_type, gstin, pan, phone, email, city, address, remarks, created_by) VALUES (?,?,?,?,?,?,?,?,?,?)`)
    .run(b.name, b.entity_type || 'Individual', b.gstin || null, b.pan || null, b.phone || null, b.email || null, b.city || null, b.address || null, b.remarks || null, req.userId);
  logActivity(req.userId, 'created', 'client', r.lastInsertRowid, `Client ${b.name} added to register`);
  broadcast({ type: 'client', id: r.lastInsertRowid });
  res.json({ id: r.lastInsertRowid });
});
app.put('/api/clients/:id', auth, (req, res) => {
  const cl = db.prepare(`SELECT * FROM clients WHERE id=?`).get(Number(req.params.id));
  if (!cl) return res.status(404).json({ error: 'Client not found' });
  const b = req.body || {};
  db.prepare(`UPDATE clients SET name=?, entity_type=?, gstin=?, pan=?, phone=?, email=?, city=?, address=?, remarks=?, updated_at=? WHERE id=?`)
    .run(b.name || cl.name, b.entity_type || cl.entity_type, b.gstin ?? cl.gstin, b.pan ?? cl.pan, b.phone ?? cl.phone, b.email ?? cl.email, b.city ?? cl.city, b.address ?? cl.address, b.remarks ?? cl.remarks, nowDatetime(), cl.id);
  logActivity(req.userId, 'updated', 'client', cl.id, `Updated client ${b.name || cl.name}`);
  res.json({ id: cl.id });
});
app.delete('/api/clients/:id', auth, (req, res) => {
  const cl = db.prepare(`SELECT * FROM clients WHERE id=?`).get(Number(req.params.id));
  if (!cl) return res.status(404).json({ error: 'Client not found' });
  db.prepare(`UPDATE cases SET client_id = NULL WHERE client_id = ?`).run(cl.id);
  db.prepare(`DELETE FROM clients WHERE id=?`).run(cl.id);
  logActivity(req.userId, 'deleted', 'client', cl.id, `Deleted client ${cl.name}`);
  res.json({ ok: true });
});

/* ---------------- OFFICES & OFFICERS DIRECTORY ---------------- */
app.get('/api/offices', auth, (req, res) => {
  const w = [];
  const p = [];
  if (req.query.q) { const like = `%${req.query.q}%`; w.push(`(o.name LIKE ? OR o.city LIKE ? OR o.address LIKE ?)`); p.push(like, like, like); }
  const where = w.length ? 'WHERE ' + w.join(' AND ') : '';
  const rows = db.prepare(`
    SELECT o.*,
      (SELECT COUNT(*) FROM officers ofc WHERE ofc.office_id = o.id AND ofc.active = 1) AS officer_count,
      (SELECT COUNT(*) FROM visits v WHERE v.dept_name = o.name AND v.status != 'Cancelled') AS visit_count,
      (SELECT COUNT(DISTINCT c.id) FROM cases c WHERE c.forum = o.name OR c.authority IN (SELECT DISTINCT ofc.post FROM officers ofc WHERE ofc.office_id = o.id)) AS case_count
    FROM offices o ${where} ORDER BY o.name ASC`).all(...p);
  res.json({ offices: rows });
});
app.post('/api/offices', auth, (req, res) => {
  const b = req.body || {};
  if (!b.name) return res.status(400).json({ error: 'Office name is required' });
  const r = db.prepare(`INSERT INTO offices (name, city, address, notes, created_by) VALUES (?,?,?,?,?)`)
    .run(b.name, b.city || null, b.address || null, b.notes || null, req.userId);
  logActivity(req.userId, 'created', 'office', r.lastInsertRowid, `Office ${b.name} added to directory`);
  broadcast({ type: 'office', id: r.lastInsertRowid });
  res.json({ id: r.lastInsertRowid });
});
app.put('/api/offices/:id', auth, (req, res) => {
  const o = db.prepare(`SELECT * FROM offices WHERE id=?`).get(Number(req.params.id));
  if (!o) return res.status(404).json({ error: 'Office not found' });
  const b = req.body || {};
  db.prepare(`UPDATE offices SET name=?, city=?, address=?, notes=?, updated_at=? WHERE id=?`)
    .run(b.name || o.name, b.city ?? o.city, b.address ?? o.address, b.notes ?? o.notes, nowDatetime(), o.id);
  logActivity(req.userId, 'updated', 'office', o.id, `Updated office ${b.name || o.name}`);
  res.json({ id: o.id });
});
app.delete('/api/offices/:id', auth, (req, res) => {
  const o = db.prepare(`SELECT * FROM offices WHERE id=?`).get(Number(req.params.id));
  if (!o) return res.status(404).json({ error: 'Office not found' });
  db.prepare(`UPDATE officers SET office_id = NULL WHERE office_id = ?`).run(o.id);
  db.prepare(`DELETE FROM offices WHERE id=?`).run(o.id);
  logActivity(req.userId, 'deleted', 'office', o.id, `Deleted office ${o.name}`);
  res.json({ ok: true });
});

app.get('/api/officers', auth, (req, res) => {
  const w = [];
  const p = [];
  if (req.query.office_id) { w.push(`ofc.office_id = ?`); p.push(Number(req.query.office_id)); }
  if (req.query.active) { w.push(`ofc.active = ?`); p.push(Number(req.query.active)); }
  if (req.query.q) { const like = `%${req.query.q}%`; w.push(`(ofc.name LIKE ? OR ofc.post LIKE ? OR ofc.phone LIKE ? OR ofc.email LIKE ? OR COALESCE(o.name,'') LIKE ?)`); p.push(like, like, like, like, like); }
  const where = w.length ? 'WHERE ' + w.join(' AND ') : '';
  const rows = db.prepare(`
    SELECT ofc.*, o.name AS office_name,
      (SELECT COUNT(*) FROM visits v WHERE v.officer_name = ofc.name AND v.status != 'Cancelled') AS visit_count
    FROM officers ofc LEFT JOIN offices o ON o.id = ofc.office_id ${where} ORDER BY ofc.name ASC`).all(...p);
  res.json({ officers: rows });
});
app.post('/api/officers', auth, (req, res) => {
  const b = req.body || {};
  if (!b.name) return res.status(400).json({ error: 'Officer name is required' });
  const r = db.prepare(`INSERT INTO officers (office_id, name, post, phone, email, active, notes, created_by) VALUES (?,?,?,?,?,?,?,?)`)
    .run(b.office_id || null, b.name, b.post || null, b.phone || null, b.email || null, b.active === undefined ? 1 : (b.active ? 1 : 0), b.notes || null, req.userId);
  logActivity(req.userId, 'created', 'officer', r.lastInsertRowid, `Officer ${b.name} (${b.post || 'post'}) added to directory`);
  broadcast({ type: 'officer', id: r.lastInsertRowid });
  res.json({ id: r.lastInsertRowid });
});
app.put('/api/officers/:id', auth, (req, res) => {
  const ofc = db.prepare(`SELECT * FROM officers WHERE id=?`).get(Number(req.params.id));
  if (!ofc) return res.status(404).json({ error: 'Officer not found' });
  const b = req.body || {};
  db.prepare(`UPDATE officers SET office_id=?, name=?, post=?, phone=?, email=?, active=?, notes=?, updated_at=? WHERE id=?`)
    .run(b.office_id === undefined ? ofc.office_id : (b.office_id || null), b.name || ofc.name, b.post ?? ofc.post, b.phone ?? ofc.phone, b.email ?? ofc.email, b.active === undefined ? ofc.active : (b.active ? 1 : 0), b.notes ?? ofc.notes, nowDatetime(), ofc.id);
  logActivity(req.userId, 'updated', 'officer', ofc.id, `Updated officer ${b.name || ofc.name}`);
  res.json({ id: ofc.id });
});
app.delete('/api/officers/:id', auth, (req, res) => {
  const ofc = db.prepare(`SELECT * FROM officers WHERE id=?`).get(Number(req.params.id));
  if (!ofc) return res.status(404).json({ error: 'Officer not found' });
  db.prepare(`DELETE FROM officers WHERE id=?`).run(ofc.id);
  logActivity(req.userId, 'deleted', 'officer', ofc.id, `Deleted officer ${ofc.name}`);
  res.json({ ok: true });
});

/* ---------------- CASE DOCUMENTS REGISTER ---------------- */
app.post('/api/cases/:id/documents', auth, (req, res) => {
  const b = req.body || {};
  if (!b.title) return res.status(400).json({ error: 'Document title is required' });
  const r = db.prepare(`INSERT INTO documents (case_id, doc_type, title, doc_date, filed_on, received_from, remarks, created_by) VALUES (?,?,?,?,?,?,?,?)`)
    .run(Number(req.params.id), b.doc_type || 'Notice', b.title, valDate(b.doc_date) || null, valDate(b.filed_on) || null, b.received_from || null, b.remarks || null, req.userId);
  logActivity(req.userId, 'created', 'document', r.lastInsertRowid, `Document "${b.title}" added to case #${req.params.id}`);
  res.json({ id: r.lastInsertRowid });
});
app.put('/api/documents/:id', auth, (req, res) => {
  const d = db.prepare(`SELECT * FROM documents WHERE id=?`).get(Number(req.params.id));
  if (!d) return res.status(404).json({ error: 'Document not found' });
  const b = req.body || {};
  db.prepare(`UPDATE documents SET doc_type=?, title=?, doc_date=?, filed_on=?, received_from=?, remarks=? WHERE id=?`)
    .run(b.doc_type || d.doc_type, b.title || d.title, valDate(b.doc_date) ?? d.doc_date, valDate(b.filed_on) ?? d.filed_on, b.received_from ?? d.received_from, b.remarks ?? d.remarks, d.id);
  logActivity(req.userId, 'updated', 'document', d.id, `Updated document "${b.title || d.title}"`);
  res.json({ id: d.id });
});
app.delete('/api/documents/:id', auth, (req, res) => {
  const d = db.prepare(`SELECT * FROM documents WHERE id=?`).get(Number(req.params.id));
  if (!d) return res.status(404).json({ error: 'Document not found' });
  db.prepare(`DELETE FROM documents WHERE id=?`).run(d.id);
  logActivity(req.userId, 'deleted', 'document', d.id, `Deleted document "${d.title}"`);
  res.json({ ok: true });
});

/* ---------------- HEARINGS DIARY ---------------- */
app.post('/api/cases/:id/hearings', auth, (req, res) => {
  const b = req.body || {};
  if (!b.hearing_date) return res.status(400).json({ error: 'hearing_date is required' });
  const r = db.prepare(`INSERT INTO hearings (case_id, hearing_date, forum, before_officer, purpose, outcome, next_hearing_date, attended_by, remarks, created_by) VALUES (?,?,?,?,?,?,?,?,?,?)`)
    .run(Number(req.params.id), b.hearing_date, b.forum || null, b.before_officer || null, b.purpose || null, b.outcome || null, valDate(b.next_hearing_date) || null, b.attended_by || null, b.remarks || null, req.userId);
  logActivity(req.userId, 'created', 'hearing', r.lastInsertRowid, `Hearing recorded for case #${req.params.id}`);
  res.json({ id: r.lastInsertRowid });
});
app.put('/api/hearings/:id', auth, (req, res) => {
  const h = db.prepare(`SELECT * FROM hearings WHERE id=?`).get(Number(req.params.id));
  if (!h) return res.status(404).json({ error: 'Hearing not found' });
  const b = req.body || {};
  db.prepare(`UPDATE hearings SET hearing_date=?, forum=?, before_officer=?, purpose=?, outcome=?, next_hearing_date=?, attended_by=?, remarks=? WHERE id=?`)
    .run(b.hearing_date || h.hearing_date, b.forum ?? h.forum, b.before_officer ?? h.before_officer, b.purpose ?? h.purpose, b.outcome ?? h.outcome, valDate(b.next_hearing_date) ?? h.next_hearing_date, b.attended_by ?? h.attended_by, b.remarks ?? h.remarks, h.id);
  logActivity(req.userId, 'updated', 'hearing', h.id, 'Updated hearing record');
  res.json({ id: h.id });
});
app.delete('/api/hearings/:id', auth, (req, res) => {
  const h = db.prepare(`SELECT * FROM hearings WHERE id=?`).get(Number(req.params.id));
  if (!h) return res.status(404).json({ error: 'Hearing not found' });
  db.prepare(`DELETE FROM hearings WHERE id=?`).run(h.id);
  logActivity(req.userId, 'deleted', 'hearing', h.id, 'Deleted hearing record');
  res.json({ ok: true });
});


/* ---------------- DASHBOARD / ACTIVITY / LEADERBOARD / BADGES ---------------- */
app.get('/api/dashboard', auth, (req, res) => {
  const t = today();
  const mineOpen = db.prepare(`SELECT COUNT(*) c FROM tasks WHERE assigned_to=? AND status != 'Done'`).get(req.userId).c;
  const mineDueToday = db.prepare(`SELECT COUNT(*) c FROM tasks WHERE assigned_to=? AND status != 'Done' AND due_date=?`).get(req.userId, t).c;
  const mineOverdue = db.prepare(`SELECT COUNT(*) c FROM tasks WHERE assigned_to=? AND status != 'Done' AND due_date < ? AND due_date != ''`).get(req.userId, t).c;
  const teamOpen = db.prepare(`SELECT COUNT(*) c FROM tasks WHERE status != 'Done'`).get().c;
  const teamOverdue = db.prepare(`SELECT COUNT(*) c FROM tasks WHERE status != 'Done' AND due_date < ? AND due_date != ''`).get(t).c;
  const activeCases = db.prepare(`SELECT COUNT(*) c FROM cases WHERE status NOT IN ('Won','Partly Allowed','Dismissed','Closed')`).get().c;
  const visitsPlanned = db.prepare(`SELECT COUNT(*) c FROM visits WHERE visit_date >= ? AND status IN ('Planned','In Progress')`).get(t).c;
  const weekAgo = new Date(Date.now() - 6 * 86400000).toLocaleDateString('en-CA');
  const doneWeek = db.prepare(`SELECT COUNT(*) c FROM tasks WHERE status='Done' AND date(completed_at) >= ?`).get(weekAgo).c;
  const myPoints = db.prepare(`SELECT COALESCE(SUM(points),0) s FROM points_log WHERE user_id=?`).get(req.userId).s;
  const statusDist = db.prepare(`SELECT status, COUNT(*) c FROM tasks GROUP BY status`).all();
  const priorityDist = db.prepare(`SELECT priority, COUNT(*) c FROM tasks GROUP BY priority`).all();
  const caseStatusDist = db.prepare(`SELECT status, COUNT(*) c FROM cases GROUP BY status`).all();
  const last7 = [];
  for (let i = 6; i >= 0; i--) {
    const d = new Date(Date.now() - i * 86400000).toLocaleDateString('en-CA');
    const c = db.prepare(`SELECT COUNT(*) c FROM tasks WHERE status='Done' AND date(completed_at)=?`).get(d).c;
    last7.push({ date: d, count: c });
  }
  const upcoming = db.prepare(`SELECT * FROM visits WHERE visit_date >= ? AND status != 'Cancelled' ORDER BY visit_date ASC LIMIT 5`).all(t);
  const myTasks = db.prepare(`SELECT t.*, c.case_no FROM tasks t LEFT JOIN cases c ON c.id=t.case_id WHERE t.assigned_to=? AND t.status != 'Done' ORDER BY CASE t.priority WHEN 'Urgent' THEN 0 WHEN 'High' THEN 1 WHEN 'Medium' THEN 2 ELSE 3 END, CASE WHEN t.due_date IS NULL OR t.due_date='' THEN 1 ELSE 0 END, t.due_date ASC LIMIT 8`).all(req.userId);
  const feed = db.prepare(`SELECT a.*, u.name AS user_name, u.color AS user_color FROM activity_log a LEFT JOIN users u ON u.id=a.user_id ORDER BY a.id DESC LIMIT 12`).all();
  const lb = db.prepare(`SELECT u.id, u.name, u.color, COALESCE(SUM(p.points),0) pts, COUNT(DISTINCT p.task_id) done FROM points_log p JOIN users u ON u.id=p.user_id WHERE date(p.created_at) >= ? GROUP BY u.id ORDER BY pts DESC LIMIT 5`).all(weekAgo);
  res.json({
    mine: { open: mineOpen, dueToday: mineDueToday, overdue: mineOverdue, points: myPoints },
    team: { open: teamOpen, overdue: teamOverdue, activeCases, visitsPlanned, doneWeek },
    charts: { statusDist, priorityDist, caseStatusDist, last7 },
    upcoming, myTasks, feed, leaderboard: lb
  });
});

app.get('/api/activity', auth, (req, res) => {
  const w = [];
  const p = [];
  if (req.query.user) { w.push(`a.user_id = ?`); p.push(Number(req.query.user)); }
  if (req.query.entity) { w.push(`a.entity_type = ?`); p.push(req.query.entity); }
  if (req.query.q) { const like = `%${req.query.q}%`; w.push(`(a.details LIKE ? OR a.action LIKE ? OR COALESCE(u.name,'') LIKE ?)`); p.push(like, like, like); }
  if (req.query.from) { w.push(`date(a.created_at) >= ?`); p.push(req.query.from); }
  if (req.query.to) { w.push(`date(a.created_at) <= ?`); p.push(req.query.to); }
  const where = w.length ? 'WHERE ' + w.join(' AND ') : '';
  const limit = Math.min(Number(req.query.limit) || 100, 500);
  const rows = db.prepare(`SELECT a.*, u.name AS user_name, u.color AS user_color FROM activity_log a LEFT JOIN users u ON u.id=a.user_id ${where} ORDER BY a.id DESC LIMIT ${limit}`).all(...p);
  res.json({ activity: rows });
});

app.get('/api/leaderboard', auth, (req, res) => {
  const period = req.query.period || 'week';
  let from;
  const t = today();
  if (period === 'today') from = t;
  else if (period === 'week') from = new Date(Date.now() - 6 * 86400000).toLocaleDateString('en-CA');
  else if (period === 'month') from = t.slice(0, 8) + '01';
  else from = null;
  let rows;
  if (from) {
    rows = db.prepare(`SELECT u.id, u.name, u.color, u.title, COALESCE(SUM(p.points),0) pts, COUNT(DISTINCT p.task_id) done, COALESCE((SELECT SUM(points) FROM points_log WHERE user_id=u.id),0) total FROM points_log p JOIN users u ON u.id=p.user_id WHERE date(p.created_at) >= ? GROUP BY u.id ORDER BY pts DESC`).all(from);
  } else {
    rows = db.prepare(`SELECT u.id, u.name, u.color, u.title, COALESCE(SUM(p.points),0) pts, COUNT(DISTINCT p.task_id) done, COALESCE(SUM(p.points),0) total FROM points_log p JOIN users u ON u.id=p.user_id GROUP BY u.id ORDER BY pts DESC`).all();
  }
  const all = userStats().byId;
  rows = rows.map((r, i) => ({ ...r, rank: i + 1, level: all[r.id] ? all[r.id].level : 1, level_title: all[r.id] ? all[r.id].level_title : 'Rookie', xp_progress: all[r.id] ? all[r.id].xp_progress : 0, xp_need: all[r.id] ? all[r.id].xp_need : 150, total: all[r.id] ? all[r.id].total_points : r.total }));
  res.json({ period, rows });
});

app.get('/api/badges/:id', auth, (req, res) => {
  const u = db.prepare(`SELECT * FROM users WHERE id=?`).get(Number(req.params.id));
  if (!u) return res.status(404).json({ error: 'User not found' });
  res.json(computeBadges(u));
});

app.get('/api/points', auth, (req, res) => {
  const uid = Number(req.query.user) || req.userId;
  const rows = db.prepare(`
    SELECT p.*, t.title AS task_title, t.status AS task_status, v.dept_name AS visit_dept
    FROM points_log p
    LEFT JOIN tasks t ON t.id = p.task_id
    LEFT JOIN visits v ON v.id = p.visit_id
    WHERE p.user_id = ?
    ORDER BY p.id DESC LIMIT 200`).all(uid);
  const total = db.prepare(`SELECT COALESCE(SUM(points),0) s FROM points_log WHERE user_id=?`).get(uid).s;
  const byDay = db.prepare(`SELECT date(created_at) d, SUM(points) s, COUNT(*) c FROM points_log WHERE user_id=? GROUP BY date(created_at) ORDER BY d DESC LIMIT 14`).all(uid);
  res.json({ points: rows, total, byDay });
});

/* ---------------- REPORTS ---------------- */
app.get('/api/reports/tasks', auth, (req, res) => {
  const { rows } = userStats();
  const out = rows.map(u => {
    const assigned = db.prepare(`SELECT COUNT(*) c FROM tasks WHERE assigned_to=?`).get(u.id).c;
    const completed = db.prepare(`SELECT COUNT(*) c FROM tasks WHERE completed_by=? AND status='Done'`).get(u.id).c;
    const onTime = db.prepare(`SELECT COUNT(*) c FROM tasks WHERE completed_by=? AND status='Done' AND due_date IS NOT NULL AND due_date!='' AND date(completed_at)<=due_date`).get(u.id).c;
    return { id: u.id, name: u.name, color: u.color, assigned, completed, onTime, points: u.total_points || 0, rate: assigned ? Math.round((completed / assigned) * 100) : 0, onTimeRate: completed ? Math.round((onTime / completed) * 100) : 0 };
  });
  const byCat = db.prepare(`SELECT category, COUNT(*) c FROM tasks GROUP BY category ORDER BY c DESC`).all();
  const byPriority = db.prepare(`SELECT priority, COUNT(*) c FROM tasks GROUP BY priority`).all();
  res.json({ users: out, byCat, byPriority });
});

app.get('/api/reports/cases', auth, (req, res) => {
  const byStatus = db.prepare(`SELECT status, COUNT(*) c FROM cases GROUP BY status ORDER BY c DESC`).all();
  const byType = db.prepare(`SELECT case_type, COUNT(*) c FROM cases GROUP BY case_type`).all();
  const byAssignee = db.prepare(`SELECT COALESCE(u.name,'Unassigned') name, COUNT(*) c FROM cases c LEFT JOIN users u ON u.id=c.assigned_to GROUP BY COALESCE(u.name,'Unassigned') ORDER BY c DESC`).all();
  res.json({ byStatus, byType, byAssignee });
});

app.get('/api/reports/visits', auth, (req, res) => {
  const from = req.query.from || null;
  const to = req.query.to || null;
  const c = [];
  const p = [];
  if (from) { c.push(`visit_date >= ?`); p.push(from); }
  if (to) { c.push(`visit_date <= ?`); p.push(to); }
  const where = c.length ? 'WHERE ' + c.join(' AND ') : '';
  const byStatus = db.prepare(`SELECT status, COUNT(*) c FROM visits ${where} GROUP BY status`).all(...p);
  const perMember = db.prepare(`SELECT u.name, u.color, COUNT(vm.visit_id) c FROM visit_members vm JOIN users u ON u.id=vm.user_id JOIN visits v ON v.id=vm.visit_id ${where} GROUP BY u.id ORDER BY c DESC`).all(...p);
  const byDept = db.prepare(`SELECT dept_name, COUNT(*) c FROM visits ${where} GROUP BY dept_name ORDER BY c DESC`).all(...p);
  res.json({ byStatus, perMember, byDept });
});

app.get('/api/reports/clients', auth, (req, res) => {
  const rows = db.prepare(`
    SELECT cl.id, cl.name, cl.city, cl.entity_type,
      (SELECT COUNT(*) FROM cases c WHERE c.client_id = cl.id) AS total_cases,
      (SELECT COUNT(*) FROM cases c WHERE c.client_id = cl.id AND c.status NOT IN ('Won','Partly Allowed','Dismissed','Closed')) AS active_cases,
      (SELECT COUNT(*) FROM tasks t JOIN cases c ON c.id = t.case_id WHERE c.client_id = cl.id AND t.status != 'Done') AS open_tasks,
      (SELECT COUNT(*) FROM tasks t JOIN cases c ON c.id = t.case_id WHERE c.client_id = cl.id AND t.status = 'Done') AS done_tasks,
      (SELECT COUNT(*) FROM visit_cases vc JOIN visits v ON v.id = vc.visit_id JOIN cases c ON c.id = vc.case_id WHERE c.client_id = cl.id) AS visit_coverages
    FROM clients cl ORDER BY active_cases DESC, open_tasks DESC`).all();
  res.json({ clients: rows });
});

app.get('/api/reports/officers', auth, (req, res) => {
  const rows = db.prepare(`
    SELECT ofc.id, ofc.name, ofc.post, ofc.office_id, o.name AS office_name,
      (SELECT COUNT(*) FROM visits v WHERE v.officer_name = ofc.name AND v.status != 'Cancelled') AS total_visits,
      (SELECT COUNT(*) FROM visits v WHERE v.officer_name = ofc.name AND v.status = 'Completed') AS completed_visits,
      (SELECT COUNT(*) FROM visits v JOIN visit_cases vc ON vc.visit_id = v.id WHERE v.officer_name = ofc.name AND vc.status = 'Covered') AS covered_cases,
      (SELECT COUNT(*) FROM visits v JOIN visit_cases vc ON vc.visit_id = v.id WHERE v.officer_name = ofc.name AND vc.status = 'Pending') AS pending_cases
    FROM officers ofc LEFT JOIN offices o ON o.id = ofc.office_id
    ORDER BY total_visits DESC, ofc.name ASC`).all();
  res.json({ officers: rows });
});

app.get('/api/reports/aging', auth, (req, res) => {
  const t = today();
  const rows = db.prepare(`
    SELECT t.*, u.name AS assignee_name, u.color AS assignee_color, c.case_no
    FROM tasks t LEFT JOIN users u ON u.id=t.assigned_to LEFT JOIN cases c ON c.id=t.case_id
    WHERE t.status != 'Done' ORDER BY t.allotted_date ASC`).all();
  const age = x => {
    const a = x.allotted_date || x.created_at.slice(0, 10) || t;
    return Math.max(0, Math.round((new Date(t) - new Date(a)) / 86400000));
  };
  const buckets = [
    { key: '0-7', label: '0-7 days', min: 0, max: 7 },
    { key: '8-14', label: '8-14 days', min: 8, max: 14 },
    { key: '15-30', label: '15-30 days', min: 15, max: 30 },
    { key: '30+', label: 'Over 30 days', min: 31, max: Infinity }
  ];
  const byBucket = buckets.map(b => {
    const list = rows.filter(r => {
      const a = age(r);
      return a >= b.min && a <= b.max;
    });
    return { key: b.key, label: b.label, count: list.length, tasks: list };
  });
  const oldest = rows.slice().sort((a, b2) => age(b2) - age(a)).slice(0, 10);
  const byAssignee = [];
  const map = {};
  for (const r of rows) {
    const k = r.assignee_name || 'Unassigned';
    (map[k] = map[k] || { name: k, color: r.assignee_color, open: 0, overdue: 0, oldestDays: 0 });
    map[k].open++;
    if (r.due_date && r.due_date < t) map[k].overdue++;
    map[k].oldestDays = Math.max(map[k].oldestDays, age(r));
  }
  for (const k of Object.keys(map)) byAssignee.push(map[k]);
  byAssignee.sort((a, b2) => b2.oldestDays - a.oldestDays);
  res.json({ byBucket, oldest, byAssignee });
});

/* ---------------- NOTIFICATIONS / CALENDAR / SEARCH ---------------- */
app.get('/api/notifications', auth, (req, res) => {
  const t = today();
  const mine = db.prepare(`
    SELECT t.id, t.title, t.priority, t.due_date, t.status, c.case_no
    FROM tasks t LEFT JOIN cases c ON c.id = t.case_id
    WHERE t.assigned_to = ? AND t.status != 'Done'
    ORDER BY CASE t.priority WHEN 'Urgent' THEN 0 WHEN 'High' THEN 1 WHEN 'Medium' THEN 2 ELSE 3 END,
      CASE WHEN t.due_date IS NULL OR t.due_date = '' THEN 1 ELSE 0 END, t.due_date, t.id DESC
    LIMIT 40`).all(req.userId);
  const dueToday = mine.filter(x => x.due_date === t);
  const overdue = mine.filter(x => x.due_date && x.due_date < t);
  const recentAssigns = db.prepare(`
    SELECT a.*, u.name AS by_name FROM activity_log a LEFT JOIN users u ON u.id = a.user_id
    WHERE a.entity_type = 'task' AND a.action IN ('created', 'assigned') AND a.user_id != ?
    ORDER BY a.id DESC LIMIT 8`).all(req.userId);
  const points = db.prepare(`
    SELECT p.*, u.name AS user_name, u.color AS user_color, t.title AS task_title
    FROM points_log p JOIN users u ON u.id = p.user_id LEFT JOIN tasks t ON t.id = p.task_id
    WHERE date(p.created_at) = ? AND p.user_id != ? ORDER BY p.id DESC LIMIT 8`).all(t, req.userId);
  const allDueToday = db.prepare(`SELECT COUNT(*) c FROM tasks WHERE status != 'Done' AND due_date = ?`).get(t).c;
  res.json({ mine, dueToday, overdue, recentAssigns, points, allDueToday });
});

app.get('/api/calendar', auth, (req, res) => {
  const month = /^\d{4}-\d{2}$/.test(req.query.month || '') ? req.query.month : today().slice(0, 7);
  const tasks = db.prepare(`
    SELECT t.id, t.title, t.due_date, t.allotted_date, t.priority, t.status, t.case_id, t.assigned_to,
      c.case_no, u.name AS assignee_name, u.color AS assignee_color
    FROM tasks t LEFT JOIN users u ON u.id = t.assigned_to LEFT JOIN cases c ON c.id = t.case_id
    WHERE t.due_date LIKE ? OR t.allotted_date LIKE ?
    ORDER BY t.due_date`).all(`${month}%`, `${month}%`);
  const visits = db.prepare(`
    SELECT v.*, (SELECT COUNT(*) FROM visit_cases vc WHERE vc.visit_id = v.id) AS case_count,
      (SELECT COUNT(*) FROM visit_cases vc WHERE vc.visit_id = v.id AND vc.status = 'Covered') AS covered_count
    FROM visits v WHERE v.visit_date LIKE ? ORDER BY v.visit_date`).all(`${month}%`);
  const cases = db.prepare(`
    SELECT c.id, c.case_no, c.title, c.case_type, c.status, c.next_hearing_date, u.name AS assignee_name
    FROM cases c LEFT JOIN users u ON u.id = c.assigned_to
    WHERE c.next_hearing_date LIKE ? ORDER BY c.next_hearing_date`).all(`${month}%`);
  const hearings = db.prepare(`
    SELECT h.*, c.case_no, c.title AS case_title, u.name AS attended_by_name
    FROM hearings h JOIN cases c ON c.id = h.case_id LEFT JOIN users u ON u.id = h.attended_by
    WHERE h.hearing_date LIKE ? ORDER BY h.hearing_date`).all(`${month}%`);
  res.json({ month, tasks, visits, cases, hearings });
});

app.get('/api/search', auth, (req, res) => {
  const q = String(req.query.q || '').trim();
  if (q.length < 2) return res.json({ q, tasks: [], cases: [], visits: [] });
  const like = `%${q}%`;
  const tasks = db.prepare(`
    SELECT t.id, t.title, t.priority, t.status, t.due_date, c.case_no, u.name AS assignee_name
    FROM tasks t LEFT JOIN users u ON u.id = t.assigned_to LEFT JOIN cases c ON c.id = t.case_id
    WHERE t.title LIKE ? OR t.description LIKE ? OR t.tags LIKE ? OR COALESCE(c.case_no,'') LIKE ?
      OR COALESCE(c.title,'') LIKE ? OR COALESCE(u.name,'') LIKE ?
    ORDER BY t.updated_at DESC LIMIT 12`).all(like, like, like, like, like, like);
  const cases = db.prepare(`
    SELECT c.id, c.case_no, c.title, c.case_type, c.status, u.name AS assignee_name
    FROM cases c LEFT JOIN users u ON u.id = c.assigned_to
    WHERE c.case_no LIKE ? OR c.title LIKE ? OR c.client_name LIKE ? OR c.party_name LIKE ?
      OR c.gstin LIKE ? OR c.pan LIKE ?
    ORDER BY c.updated_at DESC LIMIT 12`).all(like, like, like, like, like, like);
  const visits = db.prepare(`
    SELECT v.id, v.dept_name, v.visit_date, v.officer_name, v.officer_post, v.status
    FROM visits v WHERE v.dept_name LIKE ? OR v.officer_name LIKE ? OR v.purpose LIKE ? OR v.remarks LIKE ?
    ORDER BY v.visit_date DESC LIMIT 8`).all(like, like, like, like);
  const clients = db.prepare(`
    SELECT cl.id, cl.name, cl.gstin, cl.pan, cl.city
    FROM clients cl WHERE cl.name LIKE ? OR cl.gstin LIKE ? OR cl.pan LIKE ? OR cl.phone LIKE ? OR cl.email LIKE ?
    ORDER BY cl.name ASC LIMIT 8`).all(like, like, like, like, like);
  res.json({ q, tasks, cases, visits, clients });
});

/* ---------------- BULK CSV IMPORTS ---------------- */
function parseCsv(text) {
  const rows = [];
  let row = [], cur = '', inQ = false;
  const s = String(text || '').replace(/^\uFEFF/, '');
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (inQ) {
      if (ch === '"') {
        if (s[i + 1] === '"') { cur += '"'; i++; }
        else inQ = false;
      } else cur += ch;
    } else if (ch === '"') inQ = true;
    else if (ch === ',') { row.push(cur); cur = ''; }
    else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && s[i + 1] === '\n') i++;
      row.push(cur); cur = '';
      if (row.some(c => c.trim() !== '')) rows.push(row);
      row = [];
    } else cur += ch;
  }
  row.push(cur);
  if (row.some(c => c.trim() !== '')) rows.push(row);
  return rows;
}
function rowsToObjects(rows) {
  if (!rows.length) return [];
  const headers = rows[0].map(h => h.trim());
  return rows.slice(1).map(r => {
    const o = {};
    headers.forEach((h, i) => { if (h) o[h] = (r[i] || '').trim(); });
    return o;
  });
}
app.post('/api/import/csv', auth, admin, (req, res) => {
  const { entity, csv } = req.body || {};
  if (!entity || !csv) return res.status(400).json({ error: 'entity and csv are required' });
  const objs = rowsToObjects(parseCsv(csv));
  if (!objs.length) return res.status(400).json({ error: 'No data rows found' });
  let created = 0, skipped = 0;
  const note = (name) => `Bulk imported ${created} ${name}(s) from CSV${skipped ? ` (${skipped} skipped)` : ''}`;
  if (entity === 'tasks') {
    const ins = db.prepare(`INSERT INTO tasks (title, description, category, case_id, assigned_to, allotted_date, due_date, priority, status, tags, created_by) VALUES (?,?,?,?,?,?,?,?,?,?,?)`);
    const byCase = db.prepare(`SELECT id FROM cases WHERE case_no = ?`).get;
    for (const o of objs) {
      if (!o.title) { skipped++; continue; }
      const c = o.case_no ? byCase(String(o.case_no).trim()) : null;
      let assignee = null;
      if (o.assigned_to) { const u = db.prepare(`SELECT id FROM users WHERE name = ? OR username = ?`).get(String(o.assigned_to).trim(), String(o.assigned_to).trim()); assignee = u ? u.id : null; }
      ins.run(String(o.title), o.description || null, o.category || 'General', c ? c.id : null, assignee, valDate(o.allotted_date) || null, valDate(o.due_date) || null, o.priority && VALID_PRIORITY.includes(o.priority) ? o.priority : 'Medium', o.status && VALID_STATUS.includes(o.status) ? o.status : 'To Do', o.tags || null, req.userId);
      created++;
    }
  } else if (entity === 'cases') {
    const ins = db.prepare(`INSERT INTO cases (case_no, case_type, title, client_name, party_name, authority, forum, assessment_year, financial_year, gstin, pan, status, next_hearing_date, city, remarks, created_by) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`);
    for (const o of objs) {
      if (!o.case_no || !o.title) { skipped++; continue; }
      ins.run(String(o.case_no), o.case_type && CASE_TYPES.includes(o.case_type) ? o.case_type : 'GST', String(o.title), o.client_name || null, o.party_name || null, o.authority || null, o.forum || null, o.assessment_year || null, o.financial_year || null, o.gstin || null, o.pan || null, o.status && CASE_STATUS.includes(o.status) ? o.status : 'Open', valDate(o.next_hearing_date) || null, o.city || null, o.remarks || null, req.userId);
      created++;
    }
  } else if (entity === 'clients') {
    const ins = db.prepare(`INSERT INTO clients (name, entity_type, gstin, pan, phone, email, city, address, remarks, created_by) VALUES (?,?,?,?,?,?,?,?,?,?)`);
    for (const o of objs) {
      if (!o.name) { skipped++; continue; }
      ins.run(String(o.name), o.entity_type || 'Individual', o.gstin || null, o.pan || null, o.phone || null, o.email || null, o.city || null, o.address || null, o.remarks || null, req.userId);
      created++;
    }
  } else {
    return res.status(400).json({ error: 'entity must be tasks, cases or clients' });
  }
  logActivity(req.userId, 'imported', 'settings', 0, note(entity === 'cases' ? 'case' : entity === 'clients' ? 'client' : 'task'));
  res.json({ ok: true, created, skipped });
});

app.get('/api/import/templates/:entity', auth, (req, res) => {
  const templates = {
    tasks: 'title,description,category,case_no,assigned_to,allotted_date,due_date,priority,status,tags\nDraft reply to SCN u/s 73,Prepare reply with ledger,Compliance,GST-ORD-2024/0142,Priya Sharma,2026-08-20,2026-08-25,High,To Do,GST,SCN',
    cases: 'case_no,case_type,title,client_name,party_name,authority,forum,assessment_year,financial_year,gstin,pan,status,next_hearing_date,city,remarks\nGST-ORD-2026/0001,GST,Adjudication Proceeding,M/s Example Co.,M/s Example Co.,Superintendent,CGST Range-3 New Delhi,2024-25,FY 2023-24,07ABCDE1234F1Z5,,Open,2026-09-01,Delhi,Reply due',
    clients: 'name,entity_type,gstin,pan,phone,email,city,address,remarks\nM/s Example Co.,Firm,07ABCDE1234F1Z5,ABCDE1234F,+91 98000 00000,accounts@example.in,Delhi,Address line,Long-standing client'
  };
  const t = templates[req.params.entity];
  if (!t) return res.status(404).json({ error: 'Unknown template' });
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="${req.params.entity}-import-template.csv"`);
  res.send('\ufeff' + t);
});

/* ---------------- SETTINGS / DATA ---------------- */
app.get('/api/settings', auth, (req, res) => {
  const s = db.prepare(`SELECT key, value FROM settings`).all();
  const kv = Object.fromEntries(s.map(r => [r.key, r.value]));
  const counts = {
    users: db.prepare(`SELECT COUNT(*) c FROM users`).get().c,
    clients: db.prepare(`SELECT COUNT(*) c FROM clients`).get().c,
    cases: db.prepare(`SELECT COUNT(*) c FROM cases`).get().c,
    tasks: db.prepare(`SELECT COUNT(*) c FROM tasks`).get().c,
    visits: db.prepare(`SELECT COUNT(*) c FROM visits`).get().c,
    documents: db.prepare(`SELECT COUNT(*) c FROM documents`).get().c,
    hearings: db.prepare(`SELECT COUNT(*) c FROM hearings`).get().c,
    activity: db.prepare(`SELECT COUNT(*) c FROM activity_log`).get().c
  };
  res.json({ settings: kv, credits: APP.credits, counts, version: APP.version });
});
app.put('/api/settings', auth, admin, (req, res) => {
  const b = req.body || {};
  const set = db.prepare(`INSERT OR REPLACE INTO settings (key, value) VALUES (?,?)`);
  for (const key of ['brand_name', 'brand_tagline', 'team_name']) {
    if (b[key] !== undefined && b[key] !== null) set.run(key, String(b[key]));
  }
  logActivity(req.userId, 'updated', 'settings', 0, 'Updated brand settings');
  res.json({ ok: true });
});

app.get('/api/export', auth, admin, (req, res) => {
  const tables = ['settings', 'users', 'clients', 'cases', 'tasks', 'task_checklist', 'task_comments', 'visits', 'visit_members', 'visit_cases', 'visit_steps', 'case_steps', 'documents', 'hearings', 'offices', 'officers', 'activity_log', 'points_log'];
  const data = {};
  for (const tbl of tables) data[tbl] = db.prepare(`SELECT * FROM ${tbl}`).all();
  res.setHeader('Content-Disposition', `attachment; filename="vakalatdesk-backup-${today()}.json"`);
  res.json({ app: APP.name, version: APP.version, exported_at: nowDatetime(), data });
});

app.post('/api/import', auth, admin, (req, res) => {
  const body = req.body || {};
  const data = body.data;
  if (!data || typeof data !== 'object') return res.status(400).json({ error: 'Invalid backup file' });
  const tables = ['points_log', 'activity_log', 'hearings', 'documents', 'visit_cases', 'visit_steps', 'case_steps', 'visit_members', 'visits', 'task_comments', 'task_checklist', 'tasks', 'cases', 'clients', 'offices', 'officers', 'users', 'sessions', 'settings'];
  db.exec('PRAGMA foreign_keys = OFF');
  try {
    for (const tbl of tables) db.exec(`DELETE FROM ${tbl}`);
    for (const tbl of ['settings', 'users', 'clients', 'cases', 'tasks', 'task_checklist', 'task_comments', 'visits', 'visit_members', 'visit_cases', 'visit_steps', 'case_steps', 'documents', 'hearings', 'offices', 'officers', 'activity_log', 'points_log']) {
      const rows = data[tbl] || [];
      if (!rows.length) continue;
      const cols = Object.keys(rows[0]);
      const ins = db.prepare(`INSERT INTO ${tbl} (${cols.join(',')}) VALUES (${cols.map(() => '?').join(',')})`);
      for (const r of rows) ins.run(...cols.map(c => r[c] ?? null));
    }
    logActivity(req.userId, 'imported', 'settings', 0, 'Data restored from backup');
  } finally {
    db.exec('PRAGMA foreign_keys = ON');
  }
  res.json({ ok: true });
});

/* ---------------- SSE REALTIME ---------------- */
app.get('/api/stream', auth, (req, res) => {
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  res.write(`event: hello\ndata: {"ok":true}\n\n`);
  sseClients.add(res);
  req.on('close', () => sseClients.delete(res));
});

/* ---------------- CREDITS & INDEX SERVING ---------------- */
const indexHtml = fs.readFileSync(path.join(__dirname, 'public', 'index.html'), 'utf8');
const creditsHtml = `<div class="credits-bar">
  <span><i class="fa-solid fa-copyright"></i> ${APP.credits.text}</span>
  <span><i class="fa-brands fa-instagram"></i> ${APP.credits.instagram1} &nbsp;·&nbsp; ${APP.credits.instagram2}</span>
  <span><i class="fa-solid fa-envelope"></i> ${APP.credits.email}</span>
</div>`;
const servedIndex = indexHtml.replace('<!--__CREDITS__-->', creditsHtml);

app.get('/', (req, res) => res.type('html').send(servedIndex));
app.get('/index.html', (req, res) => res.type('html').send(servedIndex));

app.use('/api', (req, res) => res.status(404).json({ error: 'Not found' }));

app.listen(PORT, () => {
  console.log(`VakalatDesk Pro v${APP.version} running on http://localhost:${PORT}`);
  console.log(`Default admin login -> username: dheeraj  password: admin123`);
});
