'use strict';
Pages.tasks = {
  state: { view: 'list', filters: {}, users: [], cases: [], q: '' },
  async loadRefs() {
    if (!this.state.users.length) this.state.users = (await Api.get('/users')).users;
    if (!this.state.cases.length) this.state.cases = (await Api.get('/cases')).cases;
  },
  async render(el, params) {
    await this.loadRefs();
    el.innerHTML = `
      <div class="card" style="margin-bottom:16px">
        <div class="filters-bar">
          <div style="position:relative">
            <i class="fa-solid fa-magnifying-glass" style="position:absolute;left:11px;top:10px;color:#94a3b8;font-size:12px"></i>
            <input class="input" id="f-q" placeholder="Search tasks, cases, tags..." style="padding-left:32px;width:230px" value="${UI.esc(this.state.q)}">
          </div>
          <select class="select" id="f-status"><option value="">All Status</option>${UI.optionsHtml(UI.TASK_STATUSES, this.state.filters.status)}</select>
          <select class="select" id="f-priority"><option value="">All Priority</option>${UI.optionsHtml(UI.PRIORITIES, this.state.filters.priority)}</select>
          <select class="select" id="f-assignee">${UI.userOptionsHtml(this.state.users, this.state.filters.assignee, 'All Assignees')}</select>
          <button class="btn ${this.state.filters.assignee === String(Api.me.id) ? 'btn-primary' : 'btn-ghost'} btn-sm" id="f-mine"><i class="fa-solid fa-user"></i>Mine</button>
          <select class="select" id="f-category"><option value="">All Categories</option>${UI.optionsHtml(UI.CATEGORIES, this.state.filters.category)}</select>
          <select class="select" id="f-case"><option value="">All Cases</option>${this.state.cases.map(c => `<option value="${c.id}" ${+this.state.filters.case_id === +c.id ? 'selected' : ''}>${UI.esc(c.case_no)}</option>`).join('')}</select>
          <input type="date" class="input" id="f-from" value="${this.state.filters.due_from || ''}" style="width:140px">
          <input type="date" class="input" id="f-to" value="${this.state.filters.due_to || ''}" style="width:140px">
          <label class="chip" style="cursor:pointer"><input type="checkbox" id="f-overdue" ${this.state.filters.overdue ? 'checked' : ''} style="accent-color:#ef4444"> Overdue</label>
          <button class="btn btn-ghost btn-sm" id="f-reset"><i class="fa-solid fa-rotate-left"></i>Reset</button>
          <div style="flex:1"></div>
          <button class="btn btn-primary" id="btn-new-task"><i class="fa-solid fa-plus"></i>New Task</button>
          <button class="btn btn-ghost" id="btn-export" title="Export filtered tasks to CSV"><i class="fa-solid fa-file-csv"></i>Export</button>
          <button class="btn btn-ghost" id="btn-print" title="Print priority to-do list"><i class="fa-solid fa-print"></i>Print</button>
        </div>
        <div class="tabbar" style="margin:0;padding:0 8px">
          <div class="tab ${this.state.view === 'list' ? 'active' : ''}" data-view="list"><i class="fa-solid fa-table-list"></i> List</div>
          <div class="tab ${this.state.view === 'board' ? 'active' : ''}" data-view="board"><i class="fa-solid fa-table-columns"></i> Board</div>
          <div class="tab ${this.state.view === 'print' ? 'active' : ''}" data-view="print"><i class="fa-solid fa-print"></i> Print View</div>
        </div>
      </div>
      <div id="task-body"></div>`;

    el.querySelector('#f-q').addEventListener('input', UI.debounce(async e => { this.state.q = e.target.value; this.state.filters.q = e.target.value; await this.renderBody(el); }, 300));
    for (const id of ['f-status', 'f-priority', 'f-assignee', 'f-category', 'f-case']) {
      el.querySelector('#' + id).addEventListener('change', async e => { this.state.filters[({ 'f-status': 'status', 'f-priority': 'priority', 'f-assignee': 'assignee', 'f-category': 'category', 'f-case': 'case_id' })[id]] = e.target.value; await this.renderBody(el); });
    }
    el.querySelector('#f-from').addEventListener('change', async e => { this.state.filters.due_from = e.target.value; await this.renderBody(el); });
    el.querySelector('#f-to').addEventListener('change', async e => { this.state.filters.due_to = e.target.value; await this.renderBody(el); });
    el.querySelector('#f-overdue').addEventListener('change', async e => { this.state.filters.overdue = e.target.checked ? '1' : ''; await this.renderBody(el); });
    el.querySelector('#f-reset').addEventListener('click', () => { this.state.q = ''; this.state.filters = {}; location.hash = '#/tasks'; });
    el.querySelector('#f-mine').addEventListener('click', async () => {
      const meId = String(Api.me.id);
      this.state.filters.assignee = this.state.filters.assignee === meId ? '' : meId;
      await this.render(el, params);
    });
    el.querySelector('#btn-new-task').addEventListener('click', () => this.openTaskModal());
    el.querySelector('#btn-print').addEventListener('click', () => this.openPrintModal());
    el.querySelector('#btn-export').addEventListener('click', async () => {
      const data = await Api.get('/tasks?' + this.buildQuery());
      const headers = ['Task', 'Description', 'Category', 'Case No', 'Case Title', 'Assigned To', 'Assigned By', 'Allotted Date', 'Due Date', 'Priority', 'Status', 'Points', 'Tags', 'Checklist', 'Completed At', 'Created At'];
      const rows = data.tasks.map(t => [t.title, t.description, t.category, t.case_no, t.case_title, t.assignee_name, t.assigned_by_name, t.allotted_date, t.due_date, t.priority, t.status, t.points, t.tags, `${t.checklist_done}/${t.checklist_total}`, t.completed_at, t.created_at]);
      UI.downloadCsv(`tasks-${UI.todayStr()}.csv`, headers, rows);
      UI.Toast.success(`Exported ${rows.length} tasks`);
    });
    el.querySelectorAll('[data-view]').forEach(t => t.addEventListener('click', async () => { this.state.view = t.dataset.view; await this.render(el, params); }));

    await this.renderBody(el);
  },
  buildQuery() {
    const f = { ...this.state.filters };
    if (this.state.q) f.q = this.state.q;
    const sp = new URLSearchParams();
    for (const [k, v] of Object.entries(f)) if (v !== '' && v != null) sp.set(k, v);
    return sp.toString();
  },
  async renderBody(el) {
    const body = el.querySelector('#task-body');
    const data = await Api.get('/tasks?' + this.buildQuery());
    if (this.state.view === 'board') this.renderBoard(body, data.tasks);
    else if (this.state.view === 'print') this.renderPrintView(body, data.tasks);
    else this.renderList(body, data.tasks);
  },
  statusSelect(task, cls = '') {
    return `<select class="select ${cls}" data-status="${task.id}" style="padding:3px 6px;font-size:11.5px;width:110px;border-radius:6px">${UI.TASK_STATUSES.map(s => `<option value="${s}" ${task.status === s ? 'selected' : ''}>${s}</option>`).join('')}</select>`;
  },
  renderList(body, tasks) {
    if (!tasks.length) {
      body.innerHTML = `<div class="card"><div class="empty-state"><i class="fa-solid fa-clipboard-list"></i><div>No tasks match your filters.<br><small>Try clearing filters or create a new task.</small></div></div></div>`;
      return;
    }
    body.innerHTML = `<div class="card" style="overflow-x:auto">
      <div class="bulk-bar" id="bulk-bar" style="display:none">
        <span id="bulk-count" style="font-weight:800;color:#1e293b;white-space:nowrap">0 selected</span>
        <select class="select" id="bulk-status" style="min-width:120px;padding:5px 8px;font-size:12px"><option value="">Set status...</option>${UI.optionsHtml(UI.TASK_STATUSES, '')}</select>
        <button class="btn btn-sm btn-brand" id="bulk-status-go"><i class="fa-solid fa-check"></i>Apply</button>
        <select class="select" id="bulk-assign" style="min-width:130px;padding:5px 8px;font-size:12px">${UI.userOptionsHtml(this.state.users, '', 'Assign to...')}</select>
        <button class="btn btn-sm btn-brand" id="bulk-assign-go"><i class="fa-solid fa-user-plus"></i>Assign</button>
        <button class="btn btn-sm btn-danger" id="bulk-delete"><i class="fa-solid fa-trash-can"></i>Delete</button>
        <div style="flex:1"></div>
        <button class="btn btn-sm btn-ghost" id="bulk-clear"><i class="fa-solid fa-xmark"></i>Clear</button>
      </div>
      <table class="table">
        <thead><tr><th style="width:32px"><input type="checkbox" id="sel-all" style="accent-color:#6366f1"></th><th>Task</th><th>Assigned</th><th>Allotted</th><th>Due</th><th>Priority</th><th>Checklist</th><th>Status</th><th></th></tr></thead>
        <tbody>
          ${tasks.map(t => `<tr>
            <td><input type="checkbox" class="sel-row" data-id="${t.id}" style="accent-color:#6366f1"></td>
            <td style="min-width:260px">
              <div style="font-weight:600;cursor:pointer;color:#1e293b" data-open="${t.id}">${UI.esc(t.title)}</div>
              <div style="font-size:11px;color:#94a3b8;margin-top:2px;display:flex;gap:6px;flex-wrap:wrap">
                ${t.case_no ? `<span class="chip" style="cursor:pointer" data-opencase="${t.case_id}"><i class="fa-solid fa-folder"></i>${UI.esc(t.case_no)}</span>` : ''}
                <span class="chip"><i class="fa-solid fa-tag"></i>${UI.esc(t.category || 'General')}</span>
                ${t.assigned_by_name ? `<span class="chip"><i class="fa-solid fa-user-pen"></i>by ${UI.esc(t.assigned_by_name)}</span>` : ''}
              </div>
            </td>
            <td>${t.assigned_to ? `${UI.avatar({ name: t.assignee_name, color: t.assignee_color })} <span style="font-size:12px;font-weight:600">${UI.esc(t.assignee_name)}</span>` : '<span class="chip">Unassigned</span>'}</td>
            <td style="white-space:nowrap;font-size:12.5px">${UI.fmtDate(t.allotted_date)}</td>
            <td style="white-space:nowrap">${UI.dueBadge(t)}</td>
            <td>${UI.priorityBadge(t.priority)}</td>
            <td>${UI.checklistProgress(t)}</td>
            <td>${this.statusSelect(t)}</td>
            <td style="text-align:right;white-space:nowrap">
              <button class="btn btn-xs btn-ghost" data-open="${t.id}" title="Open"><i class="fa-solid fa-up-right-from-square"></i></button>
              ${t.status !== 'Done' ? `<button class="btn btn-xs btn-ghost" data-done="${t.id}" title="Mark done + points"><i class="fa-solid fa-check" style="color:#16a34a"></i></button>` : ''}
            </td>
          </tr>`).join('')}
        </tbody>
      </table>
    </div>`;

    const sel = new Set();
    const bar = body.querySelector('#bulk-bar');
    const count = body.querySelector('#bulk-count');
    const selAll = body.querySelector('#sel-all');
    const refreshBulk = () => {
      bar.style.display = sel.size ? 'flex' : 'none';
      count.textContent = sel.size + ' selected';
      selAll.checked = sel.size === tasks.length && tasks.length > 0;
    };
    selAll.addEventListener('change', () => {
      if (selAll.checked) { tasks.forEach(t => sel.add(t.id)); }
      else sel.clear();
      body.querySelectorAll('.sel-row').forEach(cb => cb.checked = selAll.checked);
      refreshBulk();
    });
    body.querySelectorAll('.sel-row').forEach(cb => cb.addEventListener('change', () => {
      if (cb.checked) sel.add(+cb.dataset.id);
      else sel.delete(+cb.dataset.id);
      refreshBulk();
    }));
    const ids = () => Array.from(sel);
    body.querySelector('#bulk-status-go').addEventListener('click', async () => {
      const status = body.querySelector('#bulk-status').value;
      if (!status) return UI.Toast.error('Choose a status first');
      if (!(await UI.confirmBox(`Set ${ids().length} task(s) to <b>${UI.esc(status)}</b>?`, 'Apply'))) return;
      try {
        const r = await Api.post('/tasks/bulk/status', { ids: ids(), status });
        const n = ids().length;
        sel.clear(); refreshBulk();
        UI.Toast.success(`Bulk updated task(s) → ${status}`);
        if (status === 'Done' && r.earned) { UI.confetti(); UI.Toast.points(`+${r.earned} points earned!`); }
        Pages.tasks.refresh();
      } catch (e) { UI.Toast.error(e.message); }
    });
    body.querySelector('#bulk-assign-go').addEventListener('click', async () => {
      const assignee = body.querySelector('#bulk-assign').value;
      if (!ids().length) return UI.Toast.error('Select tasks first');
      if (!(await UI.confirmBox(`Assign ${ids().length} task(s)?`, 'Assign'))) return;
      try {
        await Api.post('/tasks/bulk/assign', { ids: ids(), assignee: assignee || null });
        sel.clear(); refreshBulk();
        UI.Toast.success('Tasks assigned');
        Pages.tasks.refresh();
      } catch (e) { UI.Toast.error(e.message); }
    });
    body.querySelector('#bulk-delete').addEventListener('click', async () => {
      if (!(await UI.confirmBox(`Delete <b>${ids().length}</b> task(s)? This cannot be undone.`, 'Delete tasks'))) return;
      try {
        await Api.post('/tasks/bulk/delete', { ids: ids() });
        sel.clear(); refreshBulk();
        UI.Toast.success('Tasks deleted');
        Pages.tasks.refresh();
      } catch (e) { UI.Toast.error(e.message); }
    });
    body.querySelector('#bulk-clear').addEventListener('click', () => { sel.clear(); body.querySelectorAll('.sel-row').forEach(cb => cb.checked = false); refreshBulk(); });

    this.attachListEvents(body);
  },
  attachListEvents(body) {
    body.querySelectorAll('[data-open]').forEach(b => b.addEventListener('click', () => this.openDetail(b.dataset.open)));
    body.querySelectorAll('[data-opencase]').forEach(b => b.addEventListener('click', () => { location.hash = '#/cases/' + b.dataset.opencase; }));
    body.querySelectorAll('[data-done]').forEach(b => b.addEventListener('click', async () => {
      try {
        const r = await Api.post(`/tasks/${b.dataset.done}/status`, { status: 'Done' });
        UI.confetti();
        UI.Toast.points(`<b>Task completed!</b> +${r.earned} points to ${UI.esc(Api.me.name.split(' ')[0])}`);
        Pages.tasks.refresh();
      } catch (e) { UI.Toast.error(e.message); }
    }));
    body.querySelectorAll('[data-status]').forEach(s => s.addEventListener('change', async () => {
      try {
        const r = await Api.post(`/tasks/${s.dataset.status}/status`, { status: s.value });
        if (r.status === 'Done') { UI.confetti(); if (r.earned) UI.Toast.points(`+${r.earned} points earned`); }
        Pages.tasks.refresh();
      } catch (e) { UI.Toast.error(e.message); s.value = ''; Pages.tasks.refresh(); }
    }));
  },
  renderBoard(body, tasks) {
    const cols = UI.TASK_STATUSES.map(st => {
      const list = tasks.filter(t => t.status === st);
      return `<div class="kanban-col" data-col="${st}">
        <div class="kanban-col-head">${st === 'Done' ? '<i class="fa-solid fa-circle-check" style="color:#16a34a"></i>' : ''}${st} <span class="badge st-todo" style="margin-left:auto">${list.length}</span></div>
        ${list.length ? list.map(t => `<div class="kanban-card" draggable="true" data-drag="${t.id}">
          <div style="display:flex;gap:6px;margin-bottom:6px">${UI.priorityBadge(t.priority)}${t.status !== 'Done' ? UI.dueBadge(t) : '<span class="badge st-done">Done</span>'}</div>
          <div class="kc-title" data-open="${t.id}">${UI.esc(t.title)}</div>
          <div style="display:flex;align-items:center;gap:6px;margin-top:8px">
            ${t.assigned_to ? UI.avatar({ name: t.assignee_name, color: t.assignee_color }, 'avatar-sm') : '<span class="avatar avatar-sm" style="background:#cbd5e1">?</span>'}
            ${t.case_no ? `<span class="chip" style="font-size:10px"><i class="fa-solid fa-folder"></i>${UI.esc(t.case_no)}</span>` : ''}
            ${UI.checklistProgress(t)}
            <div style="margin-left:auto">${this.statusSelect(t)}</div>
          </div>
        </div>`).join('') : '<div style="text-align:center;color:#94a3b8;font-size:12px;padding:20px 0">Drop here</div>'}
      </div>`;
    }).join('');
    body.innerHTML = `<div class="kanban">${cols}</div>`;
    body.querySelectorAll('[data-open]').forEach(b => b.addEventListener('click', () => this.openDetail(b.dataset.open)));
    body.querySelectorAll('[data-status]').forEach(s => s.addEventListener('change', async () => {
      try {
        const r = await Api.post(`/tasks/${s.dataset.status}/status`, { status: s.value });
        if (r.status === 'Done') { UI.confetti(); if (r.earned) UI.Toast.points(`+${r.earned} points!`); }
        this.refresh();
      } catch (e) { UI.Toast.error(e.message); this.refresh(); }
    }));
    let dragEl = null;
    body.querySelectorAll('[data-drag]').forEach(c => {
      c.addEventListener('dragstart', e => { dragEl = c; e.dataTransfer.effectAllowed = 'move'; });
      c.addEventListener('dragend', () => { dragEl = null; });
    });
    body.querySelectorAll('[data-col]').forEach(col => {
      col.addEventListener('dragover', e => { e.preventDefault(); });
      col.addEventListener('drop', async e => {
        e.preventDefault();
        if (!dragEl) return;
        const target = col.dataset.col;
        const id = dragEl.dataset.drag;
        const cur = tasks.find(t => t.id == id);
        if (cur.status !== target) {
          try {
            const r = await Api.post(`/tasks/${id}/status`, { status: target });
            if (target === 'Done') { UI.confetti(); if (r.earned) UI.Toast.points(`+${r.earned} points!`); }
          } catch (err) { UI.Toast.error(err.message); }
        }
        this.refresh();
      });
    });
  },
  renderPrintView(body, tasks) {
    const groups = {};
    for (const t of tasks) (groups[t.status] = groups[t.status] || []).push(t);
    body.innerHTML = `
      <div class="no-print" style="margin-bottom:12px;display:flex;gap:10px;align-items:center">
        <div style="flex:1"></div>
        <button class="btn btn-brand" id="pv-print"><i class="fa-solid fa-print"></i> Print This List</button>
      </div>
      <div id="print-paper">
      ${UI.TASK_STATUSES.map(st => {
        const list = groups[st] || [];
        if (!list.length) return '';
        return `<div class="card card-pad" style="margin-bottom:14px;page-break-inside:avoid">
          <div class="card-title" style="margin-bottom:8px">${st} (${list.length})</div>
          <table class="table"><thead><tr><th>#</th><th>Task</th><th>Case</th><th>Priority</th><th>Allotted</th><th>Due</th><th>Assigned</th><th>Done?</th></tr></thead><tbody>
          ${list.map((t, i) => `<tr><td>${i + 1}</td><td><b>${UI.esc(t.title)}</b>${t.description ? `<br><small style="color:#94a3b8">${UI.esc(t.description.slice(0, 90))}</small>` : ''}</td><td>${t.case_no ? UI.esc(t.case_no) : '—'}</td><td>${UI.priorityBadge(t.priority)}</td><td>${UI.fmtDate(t.allotted_date)}</td><td>${UI.fmtDate(t.due_date)}</td><td>${t.assignee_name ? UI.esc(t.assignee_name) : '—'}</td><td>⬜</td></tr>`).join('')}
          </tbody></table>
        </div>`;
      }).join('')}
      ${tasks.length ? '' : '<div class="empty-state"><i class="fa-solid fa-file-circle-xmark"></i><div>Nothing to print for current filters.</div></div>'}
      </div>`;
    body.querySelector('#pv-print').addEventListener('click', () => {
      const paper = body.querySelector('#print-paper').innerHTML;
      const win = window.open('', '_blank');
      const css = Array.from(document.querySelectorAll('style, link[rel=stylesheet]')).map(s => s.outerHTML).join('\n');
      win.document.write(`<html><head><title>To-Do List · ${new Date().toLocaleDateString()}</title>${css}</head><body style="background:#fff"><div style="padding:10px 0">${paper}</div></body></html>`);
      win.document.close();
      setTimeout(() => win.print(), 400);
    });
  },
  openTaskModal(task) {
    const users = this.state.users;
    const cases = this.state.cases;
    const isEdit = !!(task && task.id);
    const checklistRows = task && task.checklist && task.checklist.length ? task.checklist.map(c => `<div class="checkline" data-exist="${c.id}"><input type="checkbox" ${c.done ? 'checked' : ''} disabled style="accent-color:#6366f1"><div style="flex:1" class="${c.done ? 'done-item' : ''}">${UI.esc(c.item)}</div><button class="btn btn-xs btn-ghost" data-rmexist="${c.id}" title="Remove item"><i class="fa-solid fa-xmark"></i></button></div>`) : '';
    const open = UI.openModal({
      title: isEdit ? 'Edit Task' : 'Create New Task', icon: 'fa-plus', width: 'modal-lg',
      body: `
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:14px">
          ${UI.field('Task Title *', `<input class="input" id="tm-title" placeholder="e.g. Draft reply to SCN u/s 73" value="${UI.esc(task ? task.title : '')}">`)}
          ${UI.field('Category', `<select class="select" id="tm-category">${UI.optionsHtml(UI.CATEGORIES, task ? task.category : 'Filing')}</select>`)}
          ${UI.field('Case', `<select class="select" id="tm-case"><option value="">No case linked</option>${cases.map(c => `<option value="${c.id}" ${+task.case_id === +c.id ? 'selected' : ''}>${UI.esc(c.case_no)} — ${UI.esc(c.title)}</option>`).join('')}</select>`)}
          ${UI.field('Assign To', `<select class="select" id="tm-assignee">${UI.userOptionsHtml(users, task ? task.assigned_to : Api.me.id, 'Unassigned')}</select>`)}
          ${UI.field('Allotted Date', `<input type="date" class="input" id="tm-allotted" value="${task ? task.allotted_date : UI.todayStr()}">`)}
          ${UI.field('Due Date (expected)', `<input type="date" class="input" id="tm-due" value="${task ? task.due_date : ''}">`)}
          ${UI.field('Priority', `<select class="select" id="tm-priority">${UI.optionsHtml(UI.PRIORITIES, task ? task.priority : 'Medium')}</select>`)}
          ${UI.field('Status', `<select class="select" id="tm-status">${UI.optionsHtml(UI.TASK_STATUSES, task ? task.status : 'To Do')}</select>`)}
          ${UI.field('Tags (comma separated)', `<input class="input" id="tm-tags" placeholder="GST, SCN, Reply" value="${UI.esc(task ? task.tags : '')}">`)}
          ${UI.field('Estimated Hours', `<input type="number" class="input" id="tm-est" min="0" step="0.5" placeholder="e.g. 3" value="${task && task.est_hours != null && task.est_hours !== '' ? task.est_hours : ''}">`)}
          ${UI.field('Logged Hours', `<input type="number" class="input" id="tm-logged" min="0" step="0.5" placeholder="e.g. 2" value="${task && task.logged_hours != null && task.logged_hours !== '' ? task.logged_hours : ''}">`)}
          <div style="grid-column:1/-1">${UI.field('Description', `<textarea class="textarea" id="tm-desc" rows="2" placeholder="What needs to be done?">${UI.esc(task ? task.description : '')}</textarea>`)}</div>
        </div>
        <div class="field">
          <label class="label">Checklist ${isEdit ? '' : `<span style="float:right"><select class="select" id="tm-tpl" style="padding:3px 8px;font-size:11px;width:150px"><option value="">+ Load template...</option>${UI.optionsHtml(UI.CATEGORIES)}</select></span>`}</label>
          <div id="tm-checklist">${checklistRows || ''}</div>
          <button class="btn btn-xs btn-ghost" id="tm-additem" style="margin-top:6px"><i class="fa-solid fa-plus"></i>Add checklist item</button>
        </div>`,
      foot: `<button class="btn btn-ghost" data-close>Cancel</button><button class="btn btn-primary" id="tm-save"><i class="fa-solid fa-floppy-disk"></i>${isEdit ? 'Save Changes' : 'Create Task'}</button>`
    });
    const list = open.querySelector('#tm-checklist');
    const removedExisting = [];
    const addItem = (val) => {
      const d = document.createElement('div');
      d.className = 'checkline';
      d.innerHTML = `<input type="text" class="input" value="${UI.esc(val || '')}" data-citem="0" data-tpl="1"><button class="btn btn-xs btn-ghost" data-rmitem><i class="fa-solid fa-xmark"></i></button>`;
      list.appendChild(d);
      d.querySelector('[data-rmitem]').addEventListener('click', () => d.remove());
    };
    if (!isEdit && !checklistRows) addItem('');
    open.querySelector('#tm-additem').addEventListener('click', () => addItem(''));
    open.querySelectorAll('[data-rmitem]').forEach(b => b.addEventListener('click', e => e.target.closest('.checkline').remove()));
    open.querySelectorAll('[data-rmexist]').forEach(b => b.addEventListener('click', e => {
      removedExisting.push(b.dataset.rmexist);
      e.target.closest('.checkline').remove();
    }));
    const tpl = open.querySelector('#tm-tpl');
    if (tpl) tpl.addEventListener('change', () => {
      const t = UI.CHECKLIST_TEMPLATES[tpl.value];
      if (t && !list.querySelector('input').value) list.innerHTML = '';
      if (t) t.forEach(i => addItem(i));
    });
    open.querySelector('#tm-category').addEventListener('change', e => {
      const t = UI.CHECKLIST_TEMPLATES[e.target.value];
      if (t && !list.querySelector('input').value) { list.innerHTML = ''; t.forEach(i => addItem(i)); }
    });
    open.querySelector('#tm-save').addEventListener('click', async () => {
      const title = open.querySelector('#tm-title').value.trim();
      if (!title) return UI.Toast.error('Task title is required');
      const items = Array.from(list.querySelectorAll('input[data-citem]')).map(i => i.value.trim()).filter(Boolean);
      const removeChecklist = isEdit ? removedExisting : null;
      const body = {
        title,
        description: open.querySelector('#tm-desc').value,
        category: open.querySelector('#tm-category').value,
        case_id: open.querySelector('#tm-case').value || null,
        assigned_to: open.querySelector('#tm-assignee').value || null,
        allotted_date: open.querySelector('#tm-allotted').value || UI.todayStr(),
        due_date: open.querySelector('#tm-due').value || null,
        priority: open.querySelector('#tm-priority').value,
        status: open.querySelector('#tm-status').value,
        tags: open.querySelector('#tm-tags').value,
        est_hours: open.querySelector('#tm-est').value || null,
        logged_hours: open.querySelector('#tm-logged').value || null,
        checklist: items,
        remove_checklist: removeChecklist
      };
      try {
        if (isEdit) await Api.put('/tasks/' + task.id, body);
        else await Api.post('/tasks', body);
        UI.closeModal();
        UI.Toast.success(isEdit ? 'Task updated' : 'Task created');
        Pages.tasks.refresh();
      } catch (e) { UI.Toast.error(e.message); }
    });
  },
  async openDetail(id) {
    await this.loadRefs();
    const t = await Api.get('/tasks/' + id);
    const users = this.state.users;
    const open = UI.openModal({
      title: 'Task Details', icon: 'fa-clipboard-check', width: 'modal-xl',
      body: `
        <div style="display:flex;gap:12px;align-items:flex-start;flex-wrap:wrap">
          <div style="flex:1;min-width:260px">
            <h3 style="margin:0 0 6px;font-size:18px;font-weight:800">${UI.esc(t.title)}</h3>
            <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:8px">
              ${UI.priorityBadge(t.priority)} ${UI.statusBadge(t.status)} ${UI.checklistProgress(t)}
              ${t.category ? `<span class="chip"><i class="fa-solid fa-tag"></i>${UI.esc(t.category)}</span>` : ''}
              ${t.tags ? t.tags.split(',').map(x => x.trim()).filter(Boolean).map(x => `<span class="chip">#${UI.esc(x)}</span>`).join('') : ''}
            </div>
            ${t.description ? `<p style="color:#475569;font-size:13.5px;background:#f8fafc;border-radius:10px;padding:12px;margin:0 0 12px">${UI.esc(t.description)}</p>` : ''}
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap">
            <button class="btn btn-ghost btn-sm" id="td-edit"><i class="fa-solid fa-pen"></i>Edit</button>
            ${t.status !== 'Done' ? `<button class="btn btn-primary btn-sm" id="td-done"><i class="fa-solid fa-check"></i>Mark Done (+pts)</button>` : '<button class="btn btn-ghost btn-sm" id="td-reopen"><i class="fa-solid fa-rotate-left"></i>Reopen</button>'}
            <button class="btn btn-danger btn-sm" id="td-delete"><i class="fa-solid fa-trash-can"></i>Delete</button>
          </div>
        </div>
        <div class="detail-grid" style="margin:14px 0">
          <div class="dg"><b>Assigned To</b><span>${t.assigned_to ? `${UI.avatar({ name: t.assignee_name, color: t.assignee_color })} ${UI.esc(t.assignee_name)}` : 'Unassigned'}</span></div>
          <div class="dg"><b>Assigned By</b><span>${t.assigned_by ? UI.esc(t.assigned_by_name) : '—'}</span></div>
          <div class="dg"><b>Allotted Date</b><span>${UI.fmtDate(t.allotted_date)}</span></div>
          <div class="dg"><b>Due Date (expected)</b><span>${UI.fmtDate(t.due_date)}</span></div>
          <div class="dg"><b>Linked Case</b><span>${t.case_id ? `<a href="#/cases/${t.case_id}" style="color:#6366f1;font-weight:700">${UI.esc(t.case_no)} · ${UI.esc(t.case_title)}</a>` : 'None'}</span></div>
          <div class="dg"><b>Completed At</b><span>${UI.fmtDateTime(t.completed_at)}</span></div>
          <div class="dg"><b>Points Earned</b><span style="color:#b45309">${t.points || 0} pts</span></div>
          <div class="dg"><b>Est / Logged Hours</b><span>${t.est_hours != null ? t.est_hours : '—'} / ${t.logged_hours != null ? t.logged_hours : '—'} hrs</span></div>
        </div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:16px;margin-top:8px">
          <div class="card card-pad">
            <div class="card-title" style="margin-bottom:10px"><i class="fa-solid fa-list-check" style="color:#6366f1"></i>Checklist (${t.checklist.filter(c => c.done).length}/${t.checklist.length})</div>
            <div id="td-checklist"></div>
            <div style="display:flex;gap:6px;margin-top:8px"><input class="input" id="td-newitem" placeholder="Add item..." style="font-size:12.5px"><button class="btn btn-sm btn-ghost" id="td-additem"><i class="fa-solid fa-plus"></i></button></div>
          </div>
          <div class="card card-pad">
            <div class="card-title" style="margin-bottom:10px"><i class="fa-solid fa-comments" style="color:#f59e0b"></i>Comments & Notes</div>
            <div id="td-comments" style="max-height:220px;overflow-y:auto"></div>
            <div style="display:flex;gap:6px;margin-top:8px"><input class="input" id="td-newcomment" placeholder="Add a comment..." style="font-size:12.5px"><button class="btn btn-sm btn-ghost" id="td-addcomment"><i class="fa-solid fa-paper-plane"></i></button></div>
          </div>
        </div>
        <div class="card card-pad" style="margin-top:16px">
          <div class="card-title" style="margin-bottom:8px"><i class="fa-solid fa-clock-rotate-left" style="color:#94a3b8"></i>History</div>
          <div id="td-history" style="max-height:150px;overflow-y:auto"></div>
        </div>`
    });

    const renderCheck = () => {
      const box = open.querySelector('#td-checklist');
      box.innerHTML = t.checklist.map(c => `
        <div class="checkline">
          <input type="checkbox" ${c.done ? 'checked' : ''} data-chk="${c.id}">
          <div style="flex:1"><span class="${c.done ? 'done-item' : ''}">${UI.esc(c.item)}</span>
          ${c.done ? `<small style="color:#94a3b8"> · by ${UI.esc(c.done_by_name || '')} ${c.done_at ? UI.fmtDateTime(c.done_at) : ''}</small>` : ''}</div>
          <button class="btn btn-xs btn-ghost" data-rmchk="${c.id}" title="Remove"><i class="fa-solid fa-xmark"></i></button>
        </div>`).join('');
      box.querySelectorAll('[data-chk]').forEach(cb => cb.addEventListener('change', async () => {
        await Api.put(`/tasks/${t.id}/checklist/${cb.dataset.chk}`, { done: cb.checked });
        const fresh = await Api.get('/tasks/' + t.id);
        t.checklist = fresh.checklist;
        renderCheck();
        this.refresh();
      }));
      box.querySelectorAll('[data-rmchk]').forEach(b => b.addEventListener('click', async () => {
        if (!(await UI.confirmBox('Remove this checklist item?', 'Remove'))) return;
        await Api.del(`/tasks/${t.id}/checklist/${b.dataset.rmchk}`);
        t.checklist = t.checklist.filter(c => c.id != b.dataset.rmchk);
        renderCheck();
      }));
    };
    renderCheck();
    open.querySelector('#td-additem').addEventListener('click', async () => {
      const v = open.querySelector('#td-newitem').value.trim();
      if (!v) return;
      const r = await Api.post(`/tasks/${t.id}/checklist`, { item: v });
      t.checklist.push({ id: r.id, item: v, done: 0, done_by_name: '' });
      open.querySelector('#td-newitem').value = '';
      renderCheck();
    });

    const renderComments = () => {
      const box = open.querySelector('#td-comments');
      box.innerHTML = t.comments.length ? t.comments.map(c => `
        <div style="display:flex;gap:8px;padding:7px 0;border-bottom:1px dashed #eef2f7">
          ${UI.avatar({ name: c.user_name, color: c.user_color }, 'avatar-sm')}
          <div style="flex:1;font-size:12.5px"><b>${UI.esc(c.user_name)}</b> <small style="color:#94a3b8">${UI.fmtDateTime(c.created_at)}</small><div style="color:#334155;margin-top:2px">${UI.esc(c.text)}</div></div>
        </div>`).join('') : '<div style="color:#94a3b8;font-size:12.5px;text-align:center;padding:14px">No comments yet</div>';
    };
    renderComments();
    open.querySelector('#td-addcomment').addEventListener('click', async () => {
      const v = open.querySelector('#td-newcomment').value.trim();
      if (!v) return;
      await Api.post(`/tasks/${t.id}/comments`, { text: v });
      const fresh = await Api.get('/tasks/' + t.id);
      t.comments = fresh.comments;
      open.querySelector('#td-newcomment').value = '';
      renderComments();
    });

    const renderHistory = () => {
      const box = open.querySelector('#td-history');
      box.innerHTML = t.history.length ? t.history.map(h => `
        <div style="font-size:12px;padding:4px 0;border-bottom:1px dashed #eef2f7"><span class="chip" style="font-size:10px">${UI.esc(h.action)}</span> ${UI.esc(h.details)} <small style="color:#94a3b8">${UI.fmtDateTime(h.created_at)}</small></div>`).join('') : '<div style="color:#94a3b8;font-size:12.5px;text-align:center;padding:14px">No history yet</div>';
    };
    renderHistory();

    open.querySelector('#td-edit').addEventListener('click', () => { UI.closeModal(); this.openTaskModal(t); });
    open.querySelector('#td-delete')?.addEventListener('click', async () => {
      if (!(await UI.confirmBox(`Delete task "<b>${UI.esc(t.title)}</b>"? Its checklist, comments and points will also be removed.`, 'Delete task'))) return;
      try {
        await Api.del('/tasks/' + t.id);
        UI.closeModal();
        UI.Toast.success('Task deleted');
        this.refresh();
      } catch (e) { UI.Toast.error(e.message); }
    });
    open.querySelector('#td-done')?.addEventListener('click', async () => {
      const r = await Api.post(`/tasks/${t.id}/status`, { status: 'Done' });
      UI.confetti();
      UI.Toast.points(`Task completed! +${r.earned} points to ${UI.esc(Api.me.name.split(' ')[0])}`);
      UI.closeModal();
      this.refresh();
    });
    open.querySelector('#td-reopen')?.addEventListener('click', async () => {
      await Api.post(`/tasks/${t.id}/status`, { status: 'In Progress' });
      UI.closeModal();
      this.refresh();
    });
  },
  async openPrintModal() {
    await this.loadRefs();
    const users = this.state.users;
    const open = UI.openModal({
      title: 'Print Priority To-Do List', icon: 'fa-print',
      body: `
        <p style="font-size:12.5px;color:#64748b;margin-top:0">Generate a clean printable to-do sheet, ordered by priority, with checkboxes and a remarks column for field use.</p>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px">
          ${UI.field('Assignee', `<select class="select" id="pt-assignee">${UI.userOptionsHtml(users, '', 'All team members')}</select>`)}
          ${UI.field('Minimum Priority', `<select class="select" id="pt-priority"><option value="">All priorities</option><option value="Urgent">Urgent only</option><option value="High">High & above</option><option value="Medium">Medium & above</option></select>`)}
          ${UI.field('Due Up To', `<input type="date" class="input" id="pt-due">`)}
          ${UI.field('Status', `<select class="select" id="pt-status"><option value="">All open</option><option value="To Do">To Do</option><option value="In Progress">In Progress</option><option value="Blocked">Blocked</option></select>`)}
        </div>`,
      foot: `<button class="btn btn-ghost" data-close>Cancel</button><button class="btn btn-brand" id="pt-go"><i class="fa-solid fa-file-lines"></i>Generate Print Sheet</button>`
    });
    open.querySelector('#pt-go').addEventListener('click', () => {
      const q = new URLSearchParams();
      const a = open.querySelector('#pt-assignee').value, pr = open.querySelector('#pt-priority').value, d = open.querySelector('#pt-due').value, st = open.querySelector('#pt-status').value;
      if (a) q.set('assignee', a);
      if (pr) q.set('priority', pr);
      if (d) q.set('due_to', d);
      if (st) q.set('status', st);
      UI.closeModal();
      location.hash = '#/print/todo' + (q.toString() ? '?' + q.toString() : '');
    });
  },
  async refresh() {
    const el = document.querySelector('#view');
    if (location.hash.startsWith('#/tasks')) await this.render(el, {});
  }
};
