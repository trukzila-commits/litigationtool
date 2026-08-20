'use strict';
Pages.cases = {
  state: { filters: {}, users: [], q: '' },
  async loadRefs() {
    if (!this.state.users.length) this.state.users = (await Api.get('/users')).users;
  },
  async render(el, params) {
    await this.loadRefs();
    const caseId = params && params.id;
    el.innerHTML = `
      <div class="card" style="margin-bottom:16px">
        <div class="filters-bar">
          <div style="position:relative">
            <i class="fa-solid fa-magnifying-glass" style="position:absolute;left:11px;top:10px;color:#94a3b8;font-size:12px"></i>
            <input class="input" id="c-q" placeholder="Search case no, client, PAN, GSTIN..." style="padding-left:32px;width:260px">
          </div>
          <select class="select" id="c-type"><option value="">All Types</option>${UI.optionsHtml(UI.CASE_TYPES, this.state.filters.case_type)}</select>
          <select class="select" id="c-status"><option value="">All Status</option>${UI.optionsHtml(UI.CASE_STATUSES, this.state.filters.status)}</select>
          <select class="select" id="c-assignee">${UI.userOptionsHtml(this.state.users, this.state.filters.assignee, 'All Assignees')}</select>
          <button class="btn btn-ghost btn-sm" id="c-reset"><i class="fa-solid fa-rotate-left"></i>Reset</button>
          <div style="flex:1"></div>
          <button class="btn btn-ghost" id="c-export" title="Export filtered cases to CSV"><i class="fa-solid fa-file-csv"></i>Export</button>
          <button class="btn btn-primary" id="c-new"><i class="fa-solid fa-plus"></i>New Case</button>
        </div>
      </div>
      <div id="case-body"></div>`;
    el.querySelector('#c-q').addEventListener('input', UI.debounce(async e => { this.state.q = e.target.value; await this.renderBody(); }, 300));
    for (const id of ['c-type', 'c-status', 'c-assignee']) {
      el.querySelector('#' + id).addEventListener('change', async e => { this.state.filters[({ 'c-type': 'case_type', 'c-status': 'status', 'c-assignee': 'assignee' })[id]] = e.target.value; await this.renderBody(); });
    }
    el.querySelector('#c-reset').addEventListener('click', () => { this.state.q = ''; this.state.filters = {}; location.hash = '#/cases'; });
    el.querySelector('#c-new').addEventListener('click', () => this.openCaseModal());
    el.querySelector('#c-export').addEventListener('click', async () => {
      const data = await Api.get('/cases?' + this.buildQuery());
      const headers = ['Case No', 'Type', 'Title', 'Client', 'Party / Assessee', 'Authority', 'Forum', 'Assessment Year', 'Financial Year', 'GSTIN', 'PAN', 'Status', 'Assigned To', 'City', 'Open Tasks', 'Done Tasks', 'Remarks', 'Created At', 'Updated At'];
      const rows = data.cases.map(c => [c.case_no, c.case_type, c.title, c.client_name, c.party_name, c.authority, c.forum, c.assessment_year, c.financial_year, c.gstin, c.pan, c.status, c.assignee_name, c.city, c.open_tasks, c.done_tasks, c.remarks, c.created_at, c.updated_at]);
      UI.downloadCsv(`cases-${UI.todayStr()}.csv`, headers, rows);
      UI.Toast.success(`Exported ${rows.length} cases`);
    });
    if (caseId) {
      el.querySelector('#c-q').value = '';
      this.state.filters = {};
      await this.renderBody();
      this.openDetail(caseId);
    } else {
      await this.renderBody();
    }
  },
  buildQuery() {
    const f = { ...this.state.filters };
    if (this.state.q) f.q = this.state.q;
    const sp = new URLSearchParams();
    for (const [k, v] of Object.entries(f)) if (v) sp.set(k, v);
    return sp.toString();
  },
  async renderBody() {
    const body = document.querySelector('#case-body');
    const data = await Api.get('/cases?' + this.buildQuery());
    if (!data.cases.length) {
      body.innerHTML = `<div class="card"><div class="empty-state"><i class="fa-solid fa-gavel"></i><div>No cases match your filters.</div></div></div>`;
      return;
    }
    body.innerHTML = `<div class="card" style="overflow-x:auto">
      <table class="table">
        <thead><tr><th>Case No</th><th>Case / Client</th><th>Type</th><th>Authority</th><th>AY / GSTIN</th><th>Assigned</th><th>Tasks</th><th>Status</th><th></th></tr></thead>
        <tbody>${data.cases.map(c => `<tr style="cursor:pointer" data-open="${c.id}">
          <td style="white-space:nowrap"><b>${UI.esc(c.case_no)}</b></td>
          <td style="min-width:220px"><div style="font-weight:600">${UI.esc(c.title)}</div><small style="color:#94a3b8">${UI.esc(c.client_name || '')}</small>${c.next_hearing_date ? `<div style="margin-top:3px"><span class="chip" style="color:#b45309;background:#fef3c7"><i class="fa-regular fa-calendar"></i>Hearing ${UI.fmtDate(c.next_hearing_date)}</span></div>` : ''}</td>
          <td><span class="badge ${c.case_type === 'GST' ? 'vis-planned' : 'cs-reserved'}">${UI.esc(c.case_type)}</span></td>
          <td style="font-size:12px">${UI.esc(c.authority || '—')}${c.forum ? `<br><small style="color:#94a3b8">${UI.esc(c.forum)}</small>` : ''}</td>
          <td style="font-size:11.5px;white-space:nowrap">${c.assessment_year ? `AY ${UI.esc(c.assessment_year)}` : ''}${c.gstin ? `<br><small style="color:#94a3b8">${UI.esc(c.gstin)}</small>` : c.pan ? `<br><small style="color:#94a3b8">${UI.esc(c.pan)}</small>` : ''}</td>
          <td>${c.assigned_to ? `${UI.avatar({ name: c.assignee_name, color: c.assignee_color })} <span style="font-size:12px;font-weight:600">${UI.esc(c.assignee_name)}</span>` : '<span class="chip">Unassigned</span>'}</td>
          <td><span class="chip"><i class="fa-solid fa-list-check"></i>${c.open_tasks} open / ${c.done_tasks} done</span></td>
          <td>${UI.statusBadge(c.status)}</td>
          <td><button class="btn btn-xs btn-ghost" data-open="${c.id}"><i class="fa-solid fa-up-right-from-square"></i></button></td>
        </tr>`).join('')}</tbody>
      </table></div>`;
    body.querySelectorAll('[data-open]').forEach(b => b.addEventListener('click', () => this.openDetail(b.dataset.open)));
  },
  openCaseModal(caseData) {
    const users = this.state.users;
    const c = caseData || {};
    const open = UI.openModal({
      title: caseData ? 'Edit Case' : 'New Case', icon: 'fa-gavel', width: 'modal-lg',
      body: `
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:14px">
          ${UI.field('Case Number *', `<input class="input" id="cm-no" value="${UI.esc(c.case_no || '')}" placeholder="e.g. GST-ORD-2024/0142">`)}
          ${UI.field('Case Type', `<select class="select" id="cm-type">${UI.optionsHtml(UI.CASE_TYPES, c.case_type || 'GST')}</select>`)}
          ${UI.field('Case Title *', `<input class="input" id="cm-title" value="${UI.esc(c.title || '')}" placeholder="e.g. GST Demand Order u/s 73">`)}
          ${UI.field('Client Name', `<input class="input" id="cm-client" value="${UI.esc(c.client_name || '')}">`)}
          ${UI.field('Party / Assessee', `<input class="input" id="cm-party" value="${UI.esc(c.party_name || '')}">`)}
          ${UI.field('Authority / Officer', `<select class="select" id="cm-authority">${UI.optionsHtml(UI.CASE_AUTHORITIES, c.authority || '')}</select>`)}
          ${UI.field('Forum / Office', `<input class="input" id="cm-forum" value="${UI.esc(c.forum || '')}" placeholder="e.g. CGST Range-3, New Delhi">`)}
          ${UI.field('Status', `<select class="select" id="cm-status">${UI.optionsHtml(UI.CASE_STATUSES, c.status || 'Open')}</select>`)}
          ${UI.field('Next Hearing Date', `<input type="date" class="input" id="cm-hearing" value="${c.next_hearing_date || ''}">`)}
          ${UI.field('Assessment Year', `<input class="input" id="cm-ay" value="${UI.esc(c.assessment_year || '')}" placeholder="e.g. 2022-23">`)}
          ${UI.field('Financial Year', `<input class="input" id="cm-fy" value="${UI.esc(c.financial_year || '')}">`)}
          ${UI.field('GSTIN', `<input class="input" id="cm-gstin" value="${UI.esc(c.gstin || '')}">`)}
          ${UI.field('PAN', `<input class="input" id="cm-pan" value="${UI.esc(c.pan || '')}">`)}
          ${UI.field('Assign To', `<select class="select" id="cm-assignee">${UI.userOptionsHtml(users, c.assigned_to, 'Unassigned')}</select>`)}
          ${UI.field('City', `<input class="input" id="cm-city" value="${UI.esc(c.city || '')}">`)}
          <div style="grid-column:1/-1">${UI.field('Remarks / Notes', `<textarea class="textarea" id="cm-remarks" rows="3">${UI.esc(c.remarks || '')}</textarea>`)}</div>
        </div>`,
      foot: `<button class="btn btn-ghost" data-close>Cancel</button><button class="btn btn-primary" id="cm-save"><i class="fa-solid fa-floppy-disk"></i>${caseData ? 'Save Changes' : 'Create Case'}</button>`
    });
    open.querySelector('#cm-save').addEventListener('click', async () => {
      const no = open.querySelector('#cm-no').value.trim();
      const title = open.querySelector('#cm-title').value.trim();
      if (!no || !title) return UI.Toast.error('Case number and title are required');
      const body = {
        case_no: no, case_type: open.querySelector('#cm-type').value, title,
        client_name: open.querySelector('#cm-client').value, client_id: c.client_id || null, party_name: open.querySelector('#cm-party').value,
        authority: open.querySelector('#cm-authority').value, forum: open.querySelector('#cm-forum').value,
        status: open.querySelector('#cm-status').value, next_hearing_date: open.querySelector('#cm-hearing').value || null,
        assessment_year: open.querySelector('#cm-ay').value,
        financial_year: open.querySelector('#cm-fy').value, gstin: open.querySelector('#cm-gstin').value,
        pan: open.querySelector('#cm-pan').value, assigned_to: open.querySelector('#cm-assignee').value || null,
        city: open.querySelector('#cm-city').value, remarks: open.querySelector('#cm-remarks').value
      };
      try {
        if (caseData) await Api.put('/cases/' + caseData.id, body);
        else await Api.post('/cases', body);
        UI.closeModal();
        UI.Toast.success(caseData ? 'Case updated' : 'Case created');
        Pages.cases.renderBody();
      } catch (e) { UI.Toast.error(e.message); }
    });
  },
  async openDetail(id) {
    await this.loadRefs();
    const c = await Api.get('/cases/' + id);
    const open = UI.openModal({
      title: 'Case Details', icon: 'fa-gavel', width: 'modal-xl',
      body: `
        <div style="display:flex;gap:12px;align-items:flex-start;flex-wrap:wrap">
          <div style="flex:1;min-width:260px">
            <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap"><h3 style="margin:0;font-size:18px;font-weight:800">${UI.esc(c.case_no)}</h3>${UI.statusBadge(c.status)}<span class="badge ${c.case_type === 'GST' ? 'vis-planned' : 'cs-reserved'}">${UI.esc(c.case_type)}</span></div>
            <div style="font-size:15px;font-weight:600;margin:6px 0 10px">${UI.esc(c.title)}</div>
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap">
            <button class="btn btn-ghost btn-sm" id="cd-edit"><i class="fa-solid fa-pen"></i>Edit</button>
            <button class="btn btn-brand btn-sm" id="cd-task"><i class="fa-solid fa-plus"></i>Add Task</button>
            <button class="btn btn-ghost btn-sm" id="cd-doc"><i class="fa-solid fa-folder-open"></i>Add Document</button>
            <button class="btn btn-ghost btn-sm" id="cd-hearing"><i class="fa-solid fa-gavel"></i>Record Hearing</button>
            <button class="btn btn-danger btn-sm" id="cd-delete"><i class="fa-solid fa-trash-can"></i>Delete</button>
          </div>
        </div>
        <div class="detail-grid" style="margin:14px 0">
          <div class="dg"><b>Client</b><span>${UI.esc(c.client_name || '—')}</span></div>
          <div class="dg"><b>Party / Assessee</b><span>${UI.esc(c.party_name || '—')}</span></div>
          <div class="dg"><b>Authority</b><span>${UI.esc(c.authority || '—')}</span></div>
          <div class="dg"><b>Forum</b><span>${UI.esc(c.forum || '—')}</span></div>
          <div class="dg"><b>Assessment Year</b><span>${UI.esc(c.assessment_year || '—')}</span></div>
          <div class="dg"><b>Financial Year</b><span>${UI.esc(c.financial_year || '—')}</span></div>
          <div class="dg"><b>GSTIN</b><span>${UI.esc(c.gstin || '—')}</span></div>
          <div class="dg"><b>PAN</b><span>${UI.esc(c.pan || '—')}</span></div>
          <div class="dg"><b>Assigned To</b><span>${c.assigned_to ? `${UI.avatar({ name: c.assignee_name, color: c.assignee_color })} ${UI.esc(c.assignee_name)}` : 'Unassigned'}</span></div>
          <div class="dg"><b>Next Hearing Date</b><span>${c.next_hearing_date ? UI.fmtDate(c.next_hearing_date) : '—'}</span></div>
          <div class="dg"><b>City</b><span>${UI.esc(c.city || '—')}</span></div>
        </div>
        ${c.remarks ? `<p style="background:#fffbeb;border:1px solid #fef3c7;border-radius:10px;padding:10px 12px;font-size:13px;color:#92400e">${UI.esc(c.remarks)}</p>` : ''}
        <div class="card card-pad" style="margin:14px 0">
          <div class="card-title" style="margin-bottom:8px"><i class="fa-solid fa-route" style="color:#16a34a"></i>Case Plan of Action (<span id="cd-step-count">${(c.steps || []).filter(s => s.done).length}/${(c.steps || []).length}</span>)</div>
          <div id="cd-steps"></div>
          <div style="display:flex;gap:6px;margin-top:8px"><input class="input" id="cd-newstep" placeholder="Add a plan step (e.g. Gather documents, file reply, follow up on order)..." style="font-size:12.5px"><button class="btn btn-sm btn-ghost" id="cd-addstep"><i class="fa-solid fa-plus"></i></button></div>
        </div>
        <div class="tabbar" style="margin-top:4px">
          <div class="tab active" data-ctab="tasks"><i class="fa-solid fa-list-check"></i> Tasks (${c.tasks.length})</div>
          <div class="tab" data-ctab="visits"><i class="fa-solid fa-building-columns"></i> Dept Visits (${c.visits.length})</div>
          <div class="tab" data-ctab="docs"><i class="fa-solid fa-folder-open"></i> Documents (${c.documents.length})</div>
          <div class="tab" data-ctab="hearings"><i class="fa-solid fa-gavel"></i> Hearings (${c.hearings.length})</div>
        </div>
        <div id="cd-tab-body"></div>`
    });

    const renderSteps = () => {
      const box = open.querySelector('#cd-steps');
      const cnt = open.querySelector('#cd-step-count');
      if (cnt) cnt.textContent = `${c.steps.filter(s => s.done).length}/${c.steps.length}`;
      if (!c.steps.length) { box.innerHTML = `<div style="color:#94a3b8;font-size:12.5px;text-align:center;padding:10px">No plan steps yet — add the next actions for this case.</div>`; return; }
      box.innerHTML = c.steps.map(s => `
        <div class="checkline">
          <input type="checkbox" ${s.done ? 'checked' : ''} data-step="${s.id}">
          <div style="flex:1"><span class="${s.done ? 'done-item' : ''}">${UI.esc(s.step)}</span>
          ${s.done ? `<small style="color:#94a3b8"> · by ${UI.esc(s.done_by_name || '')} ${s.done_at ? UI.fmtDateTime(s.done_at) : ''}</small>` : ''}</div>
          <button class="btn btn-xs btn-ghost" data-rmstep="${s.id}" title="Remove"><i class="fa-solid fa-xmark"></i></button>
        </div>`).join('');
      box.querySelectorAll('[data-step]').forEach(cb => cb.addEventListener('change', async () => {
        await Api.put(`/cases/${c.id}/steps/${cb.dataset.step}`, { done: cb.checked });
        const fresh = await Api.get('/cases/' + c.id);
        c.steps = fresh.steps;
        renderSteps();
      }));
      box.querySelectorAll('[data-rmstep]').forEach(b => b.addEventListener('click', async () => {
        if (!(await UI.confirmBox('Remove this plan step?'))) return;
        await Api.del(`/cases/${c.id}/steps/${b.dataset.rmstep}`);
        c.steps = c.steps.filter(s => s.id != b.dataset.rmstep);
        renderSteps();
      }));
    };
    renderSteps();
    open.querySelector('#cd-addstep').addEventListener('click', async () => {
      const val = open.querySelector('#cd-newstep').value.trim();
      if (!val) return;
      const r = await Api.post(`/cases/${c.id}/steps`, { step: val });
      c.steps.push({ id: r.id, step: val, done: 0, done_by_name: '' });
      open.querySelector('#cd-newstep').value = '';
      renderSteps();
    });

    const renderTasks = () => {
      const box = open.querySelector('#cd-tab-body');
      if (!c.tasks.length) { box.innerHTML = `<div class="empty-state"><i class="fa-solid fa-clipboard-list"></i><div>No tasks for this case yet.</div></div>`; return; }
      box.innerHTML = `<div class="card" style="overflow-x:auto"><table class="table"><thead><tr><th>Task</th><th>Assigned</th><th>Due</th><th>Priority</th><th>Status</th></tr></thead><tbody>
        ${c.tasks.map(t => `<tr style="cursor:pointer" data-otask="${t.id}"><td><b>${UI.esc(t.title)}</b></td><td>${t.assigned_to ? UI.esc((this.state.users.find(u => u.id === t.assigned_to) || {}).name || '') : '—'}</td><td style="white-space:nowrap">${UI.fmtDate(t.due_date)}</td><td>${UI.priorityBadge(t.priority)}</td><td>${UI.statusBadge(t.status)}</td></tr>`).join('')}
      </tbody></table></div>`;
      box.querySelectorAll('[data-otask]').forEach(r => r.addEventListener('click', () => { UI.closeModal(); Pages.tasks.openDetail(r.dataset.otask); }));
    };
    const renderVisits = () => {
      const box = open.querySelector('#cd-tab-body');
      if (!c.visits.length) { box.innerHTML = `<div class="empty-state"><i class="fa-solid fa-building-columns"></i><div>No department visits recorded for this case.</div></div>`; return; }
      box.innerHTML = `<div class="card" style="overflow-x:auto"><table class="table"><thead><tr><th>Visit Date</th><th>Department</th><th>Officer</th><th>Post</th><th>Coverage</th><th>Outcome</th></tr></thead><tbody>
        ${c.visits.map(v => `<tr><td style="white-space:nowrap">${UI.fmtDate(v.visit_date)}</td><td><b>${UI.esc(v.dept_name)}</b></td><td>${UI.esc(v.officer_name || '—')}</td><td>${UI.esc(v.officer_post || '—')}</td><td style="font-size:12px;max-width:220px">${UI.esc(v.coverage || '')}</td><td style="font-size:12px;max-width:220px">${UI.esc(v.outcome || '')}</td></tr>`).join('')}
      </tbody></table></div>`;
    };
    const renderDocs = () => {
      const box = open.querySelector('#cd-tab-body');
      if (!c.documents.length) box.innerHTML = `<div class="empty-state"><i class="fa-solid fa-folder-open"></i><div>No documents recorded yet. Keep every notice, reply and order in one place.</div></div>`;
      else box.innerHTML = `<div class="card" style="overflow-x:auto"><table class="table"><thead><tr><th>Type</th><th>Title</th><th>Doc Date</th><th>Filed On</th><th>Received From</th><th>Remarks</th><th>Added By</th><th></th></tr></thead><tbody>
        ${c.documents.map(d => `<tr><td><span class="chip" style="font-size:10px">${UI.esc(d.doc_type)}</span></td><td><b>${UI.esc(d.title)}</b></td><td style="white-space:nowrap">${UI.fmtDate(d.doc_date)}</td><td style="white-space:nowrap">${UI.fmtDate(d.filed_on)}</td><td style="font-size:12px">${UI.esc(d.received_from || '—')}</td><td style="font-size:12px;max-width:200px">${UI.esc(d.remarks || '')}</td><td style="font-size:12px">${UI.esc(d.added_by_name || '—')}</td><td><button class="btn btn-xs btn-ghost" data-rmdoc="${d.id}" title="Delete"><i class="fa-solid fa-trash-can"></i></button></td></tr>`).join('')}
      </tbody></table></div>`;
      box.querySelectorAll('[data-rmdoc]').forEach(b => b.addEventListener('click', async () => {
        if (!(await UI.confirmBox('Delete this document record?'))) return;
        await Api.del('/documents/' + b.dataset.rmdoc);
        c.documents = c.documents.filter(x => x.id != b.dataset.rmdoc);
        renderDocs();
        const t = open.querySelector('[data-ctab="docs"]');
        if (t) t.innerHTML = `<i class="fa-solid fa-folder-open"></i> Documents (${c.documents.length})`;
      }));
    };
    const renderHearings = () => {
      const box = open.querySelector('#cd-tab-body');
      if (!c.hearings.length) box.innerHTML = `<div class="empty-state"><i class="fa-solid fa-gavel"></i><div>No hearings recorded yet.</div></div>`;
      else box.innerHTML = `<div class="card" style="overflow-x:auto"><table class="table"><thead><tr><th>Date</th><th>Forum</th><th>Before</th><th>Purpose</th><th>Outcome</th><th>Next Hearing</th><th>Attended By</th><th></th></tr></thead><tbody>
        ${c.hearings.map(h => `<tr><td style="white-space:nowrap"><b>${UI.fmtDate(h.hearing_date)}</b></td><td style="font-size:12px">${UI.esc(h.forum || '—')}</td><td style="font-size:12px">${UI.esc(h.before_officer || '—')}</td><td style="font-size:12px;max-width:180px">${UI.esc(h.purpose || '')}</td><td style="font-size:12px;max-width:200px">${UI.esc(h.outcome || '')}</td><td style="white-space:nowrap">${UI.fmtDate(h.next_hearing_date)}</td><td style="font-size:12px">${UI.esc(h.attended_by_name || '—')}</td><td><button class="btn btn-xs btn-ghost" data-rmhear="${h.id}" title="Delete"><i class="fa-solid fa-trash-can"></i></button></td></tr>`).join('')}
      </tbody></table></div>`;
      box.querySelectorAll('[data-rmhear]').forEach(b => b.addEventListener('click', async () => {
        if (!(await UI.confirmBox('Delete this hearing record?'))) return;
        await Api.del('/hearings/' + b.dataset.rmhear);
        c.hearings = c.hearings.filter(x => x.id != b.dataset.rmhear);
        renderHearings();
        const t = open.querySelector('[data-ctab="hearings"]');
        if (t) t.innerHTML = `<i class="fa-solid fa-gavel"></i> Hearings (${c.hearings.length})`;
      }));
    };
    renderTasks();
    open.querySelectorAll('[data-ctab]').forEach(t => t.addEventListener('click', () => {
      open.querySelectorAll('[data-ctab]').forEach(x => x.classList.remove('active'));
      t.classList.add('active');
      if (t.dataset.ctab === 'tasks') renderTasks();
      else if (t.dataset.ctab === 'visits') renderVisits();
      else if (t.dataset.ctab === 'docs') renderDocs();
      else renderHearings();
    }));

    open.querySelector('#cd-edit').addEventListener('click', () => { UI.closeModal(); this.openCaseModal(c); });
    open.querySelector('#cd-task').addEventListener('click', () => {
      UI.closeModal();
      Pages.tasks.openTaskModal({ case_id: c.id });
    });
    open.querySelector('#cd-doc').addEventListener('click', () => {
      const m = UI.openModal({
        title: 'Add Document', icon: 'fa-folder-open',
        body: `
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px">
            ${UI.field('Document Type', `<select class="select" id="dm-type"><option>Notice</option><option>Reply</option><option>Order</option><option>Appeal</option><option>Submission</option><option>Letter</option><option>Invoice</option><option>Receipt</option><option>Other</option></select>`)}
            ${UI.field('Title *', `<input class="input" id="dm-title" placeholder="e.g. Reply to SCN u/s 73">`)}
            ${UI.field('Document Date', `<input type="date" class="input" id="dm-date">`)}
            ${UI.field('Filed On', `<input type="date" class="input" id="dm-filed">`)}
            ${UI.field('Received From', `<input class="input" id="dm-from" placeholder="e.g. GST Portal / Client">`)}
            <div style="grid-column:1/-1">${UI.field('Remarks', `<textarea class="textarea" id="dm-remarks" rows="2"></textarea>`)}</div>
          </div>`,
        foot: `<button class="btn btn-ghost" data-close>Cancel</button><button class="btn btn-primary" id="dm-save"><i class="fa-solid fa-floppy-disk"></i>Save Document</button>`
      });
      m.querySelector('#dm-save').addEventListener('click', async () => {
        const title = m.querySelector('#dm-title').value.trim();
        if (!title) return UI.Toast.error('Document title is required');
        try {
          await Api.post(`/cases/${c.id}/documents`, {
            doc_type: m.querySelector('#dm-type').value, title,
            doc_date: m.querySelector('#dm-date').value || null, filed_on: m.querySelector('#dm-filed').value || null,
            received_from: m.querySelector('#dm-from').value, remarks: m.querySelector('#dm-remarks').value
          });
          UI.closeModal();
          UI.Toast.success('Document added');
          const fresh = await Api.get('/cases/' + c.id);
          c.documents = fresh.documents;
          renderDocs();
          const t = open.querySelector('[data-ctab="docs"]');
          if (t) t.innerHTML = `<i class="fa-solid fa-folder-open"></i> Documents (${c.documents.length})`;
          open.querySelector('[data-ctab="docs"]').click();
        } catch (e) { UI.Toast.error(e.message); }
      });
    });
    open.querySelector('#cd-hearing').addEventListener('click', () => {
      const m = UI.openModal({
        title: 'Record Hearing', icon: 'fa-gavel',
        body: `
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px">
            ${UI.field('Hearing Date *', `<input type="date" class="input" id="hm-date" value="${UI.todayStr()}">`)}
            ${UI.field('Forum / Office', `<input class="input" id="hm-forum" value="${UI.esc(c.forum || '')}">`)}
            ${UI.field('Before Officer / Bench', `<input class="input" id="hm-before" placeholder="e.g. Sh. R.K. Sharma">`)}
            ${UI.field('Attended By', `<select class="select" id="hm-by"><option value="">—</option>${this.state.users.map(u => `<option value="${u.id}" ${+u.id === Api.me.id ? 'selected' : ''}>${UI.esc(u.name)}</option>`).join('')}</select>`)}
            ${UI.field('Purpose', `<input class="input" id="hm-purpose" placeholder="e.g. Final arguments / Adjournment">`)}
            ${UI.field('Next Hearing Date', `<input type="date" class="input" id="hm-next">`)}
            <div style="grid-column:1/-1">${UI.field('Outcome', `<textarea class="textarea" id="hm-outcome" rows="2" placeholder="What happened at the hearing..."></textarea>`)}</div>
            <div style="grid-column:1/-1">${UI.field('Remarks', `<textarea class="textarea" id="hm-remarks" rows="2"></textarea>`)}</div>
          </div>`,
        foot: `<button class="btn btn-ghost" data-close>Cancel</button><button class="btn btn-primary" id="hm-save"><i class="fa-solid fa-floppy-disk"></i>Save Hearing</button>`
      });
      m.querySelector('#hm-save').addEventListener('click', async () => {
        const date = m.querySelector('#hm-date').value;
        if (!date) return UI.Toast.error('Hearing date is required');
        try {
          const nxt = m.querySelector('#hm-next').value;
          await Api.post(`/cases/${c.id}/hearings`, {
            hearing_date: date, forum: m.querySelector('#hm-forum').value, before_officer: m.querySelector('#hm-before').value,
            purpose: m.querySelector('#hm-purpose').value, outcome: m.querySelector('#hm-outcome').value,
            next_hearing_date: nxt || null, attended_by: m.querySelector('#hm-by').value || null,
            remarks: m.querySelector('#hm-remarks').value
          });
          if (nxt) await Api.put('/cases/' + c.id, { next_hearing_date: nxt });
          UI.closeModal();
          UI.Toast.success('Hearing recorded');
          const fresh = await Api.get('/cases/' + c.id);
          c.hearings = fresh.hearings;
          renderHearings();
          const t = open.querySelector('[data-ctab="hearings"]');
          if (t) t.innerHTML = `<i class="fa-solid fa-gavel"></i> Hearings (${c.hearings.length})`;
          open.querySelector('[data-ctab="hearings"]').click();
        } catch (e) { UI.Toast.error(e.message); }
      });
    });
    open.querySelector('#cd-delete')?.addEventListener('click', async () => {
      if (!(await UI.confirmBox(`Delete case "<b>${UI.esc(c.case_no)}</b>"? All its tasks and visit coverage will also be removed.`, 'Delete case'))) return;
      try {
        await Api.del('/cases/' + c.id);
        UI.closeModal();
        UI.Toast.success('Case deleted');
        location.hash = '#/cases';
      } catch (e) { UI.Toast.error(e.message); }
    });
  }
};
