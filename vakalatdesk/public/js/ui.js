'use strict';
const PRIORITIES = ['Low', 'Medium', 'High', 'Urgent'];
const TASK_STATUSES = ['To Do', 'In Progress', 'Blocked', 'Done'];
const CASE_STATUSES = ['Open', 'In Progress', 'Adjourned', 'Reserved', 'Won', 'Partly Allowed', 'Dismissed', 'Pending Compliance', 'Closed'];
const VISIT_STATUSES = ['Planned', 'In Progress', 'Completed', 'Cancelled'];
const CATEGORIES = ['Filing', 'Drafting', 'Research', 'Compliance', 'Hearing', 'Visit', 'Client Follow-up', 'General'];
const CASE_TYPES = ['GST', 'Income Tax', 'Other'];
const CASE_AUTHORITIES = ['ACIT', 'JCIT', 'CIT(Appeals)', 'ITAT', 'GST Dept', 'Superintendent', 'Commissioner', 'High Court', 'Tribunal', 'Other'];

const CHECKLIST_TEMPLATES = {
  'Filing': ['Read notice / order', 'Gather supporting documents', 'Draft filing', 'Senior review', 'File & save acknowledgement', 'Diary & inform client'],
  'Drafting': ['Identify key issues', 'Outline structure', 'Draft initial version', 'Cite case laws', 'Review & finalize', 'Share with concerned person'],
  'Research': ['Define research question', 'Find primary source', 'Collect case laws', 'Summarize findings', 'Cite references', 'Share summary'],
  'Compliance': ['Identify compliance head', 'Check due date', 'Gather data', 'Prepare statement', 'Review', 'Submit & preserve proof'],
  'Hearing': ['Check cause list', 'Read latest order', 'Prepare brief', 'Carry file bundle', 'Attend / coordinate', 'Note outcome & next date'],
  'Visit': ['Confirm visit date & time', 'Carry file bundle', 'Prepare plan of action', 'Meet officer', 'Record coverage & remarks', 'Update tracker after visit'],
  'Client Follow-up': ['Identify follow-up point', 'Call / email client', 'Record response', 'Update task status'],
  'General': ['Understand requirement', 'Plan approach', 'Execute', 'Verify & close']
};

function esc(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
function fmtDate(d) {
  if (!d) return '—';
  const m = String(d).match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return esc(d);
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  return `${m[3]} ${months[+m[2] - 1]} ${m[1]}`;
}
function fmtDateTime(d) {
  if (!d) return '—';
  const m = String(d).match(/^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})/);
  if (!m) return fmtDate(d);
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  return `${m[3]} ${months[+m[2] - 1]} ${m[1]}, ${m[4]}:${m[5]}`;
}
function todayStr() { return new Date().toLocaleDateString('en-CA'); }
function daysBetween(a, b) { return Math.round((new Date(b) - new Date(a)) / 86400000); }
function dueState(task) {
  if (task.status === 'Done') return 'done';
  if (!task.due_date) return 'none';
  const d = daysBetween(todayStr(), task.due_date);
  if (d < 0) return 'overdue';
  if (d === 0) return 'today';
  if (d <= 2) return 'soon';
  return 'ok';
}
function dueBadge(task) {
  const s = dueState(task);
  if (s === 'overdue') return `<span class="badge st-blocked">Overdue</span>`;
  if (s === 'today') return `<span class="badge st-inprogress">Due Today</span>`;
  if (s === 'soon') return `<span class="badge pri-medium">Due ${fmtDate(task.due_date)}</span>`;
  if (s === 'ok') return `<span class="chip"><i class="fa-regular fa-calendar"></i>${fmtDate(task.due_date)}</span>`;
  return `<span class="chip"><i class="fa-regular fa-calendar"></i>No due date</span>`;
}
function statusBadge(status) {
  const map = {
    'To Do': 'st-todo', 'In Progress': 'st-inprogress', 'Blocked': 'st-blocked', 'Done': 'st-done',
    'Planned': 'vis-planned', 'Completed': 'vis-completed', 'Cancelled': 'vis-cancelled',
    'Open': 'cs-open', 'Adjourned': 'cs-adjourned', 'Reserved': 'cs-reserved', 'Won': 'cs-won',
    'Partly Allowed': 'cs-allowed', 'Dismissed': 'cs-dismissed', 'Pending Compliance': 'cs-compliance', 'Closed': 'cs-closed'
  };
  return `<span class="badge ${map[status] || 'st-todo'}">${esc(status)}</span>`;
}
function priorityBadge(p) {
  const map = { 'Urgent': 'pri-urgent', 'High': 'pri-high', 'Medium': 'pri-medium', 'Low': 'pri-low' };
  return `<span class="badge ${map[p] || 'pri-medium'}">${esc(p)}</span>`;
}
function initials(name) {
  return String(name || '?').split(' ').filter(Boolean).slice(0, 2).map(w => w[0]).join('').toUpperCase();
}
function avatar(user, cls = '') {
  return `<span class="avatar ${cls}" style="background:${user.color || '#6366f1'}" title="${esc(user.name || '')}">${initials(user.name || user.username)}</span>`;
}
function debounce(fn, ms) {
  let t;
  return function (...a) { clearTimeout(t); t = setTimeout(() => fn.apply(this, a), ms); };
}

const Toast = {
  wrap() {
    if (!document.getElementById('toast-wrap')) {
      const d = document.createElement('div');
      d.id = 'toast-wrap';
      d.className = 'toast-wrap';
      document.body.appendChild(d);
    }
    return document.getElementById('toast-wrap');
  },
  show(msg, type = 'info', ms = 3500) {
    const t = document.createElement('div');
    t.className = `toast ${type}`;
    const icons = { success: 'fa-circle-check', error: 'fa-circle-xmark', info: 'fa-circle-info', points: 'fa-star' };
    t.innerHTML = `<i class="fa-solid ${icons[type] || icons.info}"></i><div>${msg}</div>`;
    this.wrap().appendChild(t);
    setTimeout(() => { t.style.opacity = '0'; t.style.transition = 'opacity .3s'; setTimeout(() => t.remove(), 350); }, ms);
  },
  success(m) { this.show(m, 'success'); },
  error(m) { this.show(m, 'error', 5000); },
  info(m) { this.show(m, 'info'); },
  points(m) { this.show(m, 'points', 5000); }
};

function openModal({ title, icon, body, foot, width = '' }) {
  closeModal();
  const ov = document.createElement('div');
  ov.className = 'modal-overlay';
  ov.dataset.modal = '1';
  ov.innerHTML = `<div class="modal ${width}">
    <div class="modal-head"><h3><i class="fa-solid ${icon || 'fa-window-maximize'}"></i> ${esc(title)}</h3><button class="btn btn-sm btn-ghost" data-close style="margin-left:auto">Close</button></div>
    <div class="modal-body">${body}</div>
    ${foot ? `<div class="modal-foot">${foot}</div>` : ''}
  </div>`;
  ov.addEventListener('mousedown', e => { if (e.target === ov) closeModal(); });
  document.body.appendChild(ov);
  ov.querySelector('[data-close]')?.addEventListener('click', closeModal);
  return ov;
}
function closeModal() {
  document.querySelectorAll('[data-modal]').forEach(el => el.remove());
}

function confirmBox(msg, okText = 'Yes, confirm') {
  return new Promise(resolve => {
    const ov = openModal({
      title: 'Please confirm', icon: 'fa-triangle-exclamation', width: '',
      body: `<p style="margin:0;color:#334155;font-size:14px">${msg}</p>`,
      foot: `<button class="btn btn-ghost" data-cancel>Cancel</button><button class="btn btn-danger" data-ok>${esc(okText)}</button>`
    });
    ov.querySelector('[data-cancel]').addEventListener('click', () => { closeModal(); resolve(false); });
    ov.querySelector('[data-ok]').addEventListener('click', () => { closeModal(); resolve(true); });
  });
}

function field(label, inner) {
  return `<div class="field"><label class="label">${esc(label)}</label>${inner}</div>`;
}
function optionsHtml(list, selected, placeholder) {
  return `<option value="">${placeholder || '—'}</option>` + list.map(o => `<option value="${esc(o)}" ${o === selected ? 'selected' : ''}>${esc(o)}</option>`).join('');
}
function userOptionsHtml(users, selectedId, placeholder = 'Unassigned') {
  return `<option value="">${placeholder}</option>` + users.map(u => `<option value="${u.id}" ${+selectedId === +u.id ? 'selected' : ''}>${esc(u.name)}</option>`).join('');
}

function confetti() {
  const colors = ['#f5b942', '#6366f1', '#10b981', '#ec4899', '#f59e0b'];
  const c = document.createElement('canvas');
  c.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:500';
  c.width = innerWidth; c.height = innerHeight;
  document.body.appendChild(c);
  const ctx = c.getContext('2d');
  const parts = Array.from({ length: 120 }, () => ({ x: Math.random() * c.width, y: -20 - Math.random() * c.height * .4, vx: (Math.random() - .5) * 4, vy: 2 + Math.random() * 4, s: 5 + Math.random() * 6, c: colors[Math.random() * colors.length | 0], r: Math.random() * Math.PI, vr: (Math.random() - .5) * .2 }));
  let frame = 0;
  const tick = () => {
    ctx.clearRect(0, 0, c.width, c.height);
    let alive = false;
    for (const p of parts) {
      p.x += p.vx; p.y += p.vy; p.vy += 0.06; p.r += p.vr;
      if (p.y < c.height + 20) alive = true;
      ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.r); ctx.fillStyle = p.c; ctx.fillRect(-p.s / 2, -p.s / 2, p.s, p.s * .6); ctx.restore();
    }
    frame++;
    if (alive && frame < 220) requestAnimationFrame(tick);
    else c.remove();
  };
  requestAnimationFrame(tick);
}

function exportPdf(el) {
  const printWin = window.open('', '_blank');
  if (!printWin) { window.print(); return; }
  const styles = Array.from(document.querySelectorAll('style, link[rel=stylesheet]')).map(s => s.outerHTML).join('\n');
  printWin.document.write(`<html><head><title>Print</title>${styles}</head><body><div class="print-area">${el.outerHTML}</div><script>window.onload=function(){window.print();}<\/script></body></html>`);
  printWin.document.close();
}

function csvCell(v) {
  if (v == null) return '';
  let s = String(v);
  if (/[",\n\r]/.test(s)) s = '"' + s.replace(/"/g, '""') + '"';
  return s;
}
function downloadCsv(filename, headers, rows) {
  const sep = ',';
  const lines = [headers.map(csvCell).join(sep)];
  for (const r of rows) lines.push(r.map(csvCell).join(sep));
  const blob = new Blob(['\ufeff' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  a.click();
  URL.revokeObjectURL(a.href);
}

window.UI = {
  esc, fmtDate, fmtDateTime, todayStr, daysBetween, dueState, dueBadge, statusBadge, priorityBadge,
  initials, avatar, debounce, openModal, closeModal, confirmBox, field, optionsHtml, userOptionsHtml,
  confetti, exportPdf, downloadCsv, CHECKLIST_TEMPLATES, CATEGORIES, PRIORITIES, TASK_STATUSES, CASE_STATUSES,
  VISIT_STATUSES, CASE_TYPES, CASE_AUTHORITIES, Toast, progressBar(p, cls = '') {
    return `<div class="progress ${cls}"><div style="width:${Math.max(0, Math.min(100, p))}%"></div></div>`;
  },
  checklistProgress(t) {
    if (!t.checklist_total) return '';
    const pct = Math.round((t.checklist_done / t.checklist_total) * 100);
    return `<div class="chip" title="Checklist"><i class="fa-solid fa-list-check"></i>${t.checklist_done}/${t.checklist_total}</div>`;
  }
};
