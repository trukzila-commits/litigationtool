'use strict';
Pages.visits = {
  state: { filters: {}, users: [], cases: [], q: '' },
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
            <input class="input" id="v-q" placeholder="Search dept, officer, purpose..." style="padding-left:32px;width:230px">
          </div>
          <select class="select" id="v-status"><option value="">All Status</option>${UI.optionsHtml(UI.VISIT_STATUSES, this.state.filters.status)}</select>
          <select class="select" id="v-member">${UI.userOptionsHtml(this.state.users, this.state.filters.member, 'All Members')}</select>
          <input type="date" class="input" id="v-from" value="${this.state.filters.from || ''}" style="width:140px">
          <input type="date" class="input" id="v-to" value="${this.state.filters.to || ''}" style="width:140px">
          <button class="btn btn-ghost btn-sm" id="v-reset"><i class="fa-solid fa-rotate-left"></i>Reset</button>
          <div style="flex:1"></div>
          <button class="btn btn-ghost" id="v-print" title="Print visit plan-of-action sheet"><i class="fa-solid fa-print"></i>Print Sheet</button>
          <button class="btn btn-ghost" id="v-export" title="Export filtered visits to CSV"><i class="fa-solid fa-file-csv"></i>Export</button>
          <button class="btn btn-primary" id="v-new"><i class="fa-solid fa-plus"></i>Plan Visit</button>
        </div>
      </div>
      <div id="visit-body"></div>`;
    el.querySelector('#v-q').addEventListener('input', UI.debounce(async e => { this.state.q = e.target.value; await this.renderBody(); }, 300));
    for (const id of ['v-status', 'v-member']) {
      el.querySelector('#' + id).addEventListener('change', async e => { this.state.filters[({ 'v-status': 'status', 'v-member': 'member' })[id]] = e.target.value; await this.renderBody(); });
    }
    el.querySelector('#v-from').addEventListener('change', async e => { this.state.filters.from = e.target.value; await this.renderBody(); });
    el.querySelector('#v-to').addEventListener('change', async e => { this.state.filters.to = e.target.value; await this.renderBody(); });
    el.querySelector('#v-reset').addEventListener('click', () => { this.state.q = ''; this.state.filters = {}; location.hash = '#/visits'; });
    el.querySelector('#v-new').addEventListener('click', () => this.openVisitModal());
    el.querySelector('#v-export').addEventListener('click', async () => {
      const data = await Api.get('/visits?' + this.buildQuery());
      const headers = ['Date', 'Department', 'Officer Name', 'Officer Post', 'Purpose', 'Plan of Action', 'Status', 'Remarks', 'Members', 'Cases', 'Covered', 'Created At'];
      const rows = data.visits.map(v => [v.visit_date, v.dept_name, v.officer_name, v.officer_post, v.purpose, v.plan_of_action, v.status, v.remarks, v.members, v.case_count, v.covered_count, v.created_at]);
      UI.downloadCsv(`visits-${UI.todayStr()}.csv`, headers, rows);
      UI.Toast.success(`Exported ${rows.length} visits`);
    });
    el.querySelector('#v-print').addEventListener('click', () => this.openPrintSheetModal());
    await this.renderBody();
  },
  buildQuery() {
    const f = { ...this.state.filters };
    if (this.state.q) f.q = this.state.q;
    const sp = new URLSearchParams();
    for (const [k, v] of Object.entries(f)) if (v) sp.set(k, v);
    return sp.toString();
  },
  async renderBody() {
    const body = document.querySelector('#visit-body');
    if (!body) return;
    const data = await Api.get('/visits?' + this.buildQuery());
    const today = UI.todayStr();
    if (!data.visits.length) {
      body.innerHTML = `<div class="card"><div class="empty-state"><i class="fa-solid fa-building-columns"></i><div>No department visits found.</div></div></div>`;
      return;
    }
    body.innerHTML = `<div class="card" style="overflow-x:auto">
      <table class="table">
        <thead><tr><th>Date</th><th>Department</th><th>Officer</th><th>Post</th><th>Purpose</th><th>Members</th><th>Cases</th><th>Status</th><th>Remarks</th><th></th></tr></thead>
        <tbody>${data.visits.map(v => {
          const soon = v.visit_date >= today && v.status !== 'Completed' && v.status !== 'Cancelled';
          return `<tr style="cursor:pointer" data-open="${v.id}" class="${soon ? '' : ''}">
            <td style="white-space:nowrap;font-weight:600">${UI.fmtDate(v.visit_date)}${soon ? '<br><span class="badge st-inprogress" style="font-size:9.5px">Upcoming</span>' : ''}</td>
            <td style="min-width:150px"><b>${UI.esc(v.dept_name)}</b></td>
            <td style="white-space:nowrap">${UI.esc(v.officer_name || '—')}</td>
            <td style="white-space:nowrap">${UI.esc(v.officer_post || '—')}</td>
            <td style="font-size:12px;max-width:220px">${UI.esc(v.purpose || '')}</td>
            <td style="font-size:12px;max-width:160px">${UI.esc(v.members || '')}</td>
            <td><span class="chip" title="${v.covered_count}/${v.case_count} covered"><i class="fa-solid fa-folder-open"></i>${v.covered_count}/${v.case_count}</span></td>
            <td>${UI.statusBadge(v.status)}</td>
            <td style="font-size:12px;max-width:180px">${UI.esc(v.remarks || '')}</td>
            <td><button class="btn btn-xs btn-ghost" data-open="${v.id}"><i class="fa-solid fa-up-right-from-square"></i></button></td>
          </tr>`;
        }).join('')}</tbody>
      </table></div>`;
    body.querySelectorAll('[data-open]').forEach(b => b.addEventListener('click', () => this.openDetail(b.dataset.open)));
  },
  openVisitModal(v) {
    const users = this.state.users;
    const data = v || {};
    const open = UI.openModal({
      title: v ? 'Edit Visit' : 'Plan Department Visit', icon: 'fa-building-columns', width: 'modal-lg',
      body: `
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:14px">
          ${UI.field('Department / Office *', `<input class="input" id="vm-dept" value="${UI.esc(data.dept_name || '')}" placeholder="e.g. CGST Range-3, New Delhi">`)}
          ${UI.field('Visit Date *', `<input type="date" class="input" id="vm-date" value="${data.visit_date || UI.todayStr()}">`)}
          ${UI.field('Officer Name', `<input class="input" id="vm-officer" value="${UI.esc(data.officer_name || '')}" placeholder="e.g. Sh. R.K. Sharma">`)}
          ${UI.field('Officer Post', `<input class="input" id="vm-post" value="${UI.esc(data.officer_post || '')}" placeholder="e.g. Superintendent">`)}
          ${UI.field('Status', `<select class="select" id="vm-status">${UI.optionsHtml(UI.VISIT_STATUSES, data.status || 'Planned')}</select>`)}
          ${UI.field('Team Members Attending', `<select class="select" id="vm-members" multiple size="4">${users.map(u => `<option value="${u.id}" ${(data.members || []).some(m => m.id === u.id) ? 'selected' : ''}>${UI.esc(u.name)}</option>`).join('')}</select><small style="color:#94a3b8">Hold Ctrl/Cmd to select multiple</small>`)}
          <div style="grid-column:1/-1">${UI.field('Purpose of Visit', `<input class="input" id="vm-purpose" value="${UI.esc(data.purpose || '')}" placeholder="e.g. Discuss adjudication status, submit reply, fix hearing date">`)}</div>
          <div style="grid-column:1/-1">${UI.field('Plan of Action (one step per line)', `<textarea class="textarea" id="vm-poa" rows="3" placeholder="1. Meet AO&#10;2. Submit reply copy&#10;3. Get next hearing date">${UI.esc(data.plan_of_action || '')}</textarea>`)}</div>
          <div style="grid-column:1/-1">${UI.field('Remarks', `<textarea class="textarea" id="vm-remarks" rows="2">${UI.esc(data.remarks || '')}</textarea>`)}</div>
        </div>`,
      foot: `<button class="btn btn-ghost" data-close>Cancel</button><button class="btn btn-primary" id="vm-save"><i class="fa-solid fa-floppy-disk"></i>${v ? 'Save Changes' : 'Plan Visit'}</button>`
    });
    open.querySelector('#vm-save').addEventListener('click', async () => {
      const dept = open.querySelector('#vm-dept').value.trim();
      const date = open.querySelector('#vm-date').value;
      if (!dept || !date) return UI.Toast.error('Department and date are required');
      const body = {
        dept_name: dept, visit_date: date,
        officer_name: open.querySelector('#vm-officer').value,
        officer_post: open.querySelector('#vm-post').value,
        status: open.querySelector('#vm-status').value,
        purpose: open.querySelector('#vm-purpose').value,
        plan_of_action: open.querySelector('#vm-poa').value,
        remarks: open.querySelector('#vm-remarks').value,
        members: Array.from(open.querySelector('#vm-members').selectedOptions).map(o => o.value)
      };
      try {
        if (v) await Api.put('/visits/' + v.id, body);
        else await Api.post('/visits', body);
        UI.closeModal();
        UI.Toast.success(v ? 'Visit updated' : 'Visit planned');
        Pages.visits.renderBody();
      } catch (e) { UI.Toast.error(e.message); }
    });
  },
  async openDetail(id) {
    await this.loadRefs();
    const v = await Api.get('/visits/' + id);
    const cases = this.state.cases;
    const open = UI.openModal({
      title: 'Department Visit', icon: 'fa-building-columns', width: 'modal-xl',
      body: `
        <div style="display:flex;gap:12px;align-items:flex-start;flex-wrap:wrap">
          <div style="flex:1;min-width:260px">
            <h3 style="margin:0 0 6px;font-size:18px;font-weight:800">${UI.esc(v.dept_name)}</h3>
            <div id="vd-status-badges" style="display:flex;gap:6px;flex-wrap:wrap">${UI.statusBadge(v.status)}<span class="chip"><i class="fa-regular fa-calendar"></i>${UI.fmtDate(v.visit_date)}</span></div>
          </div>
          <div style="display:flex;gap:8px">
            <button class="btn btn-ghost btn-sm" id="vd-edit"><i class="fa-solid fa-pen"></i>Edit</button>
            <button class="btn btn-brand btn-sm" id="vd-status"><i class="fa-solid fa-arrows-rotate"></i>Update Status</button>
            <button class="btn btn-danger btn-sm" id="vd-delete"><i class="fa-solid fa-trash-can"></i>Delete</button>
          </div>
        </div>
        <div class="detail-grid" style="margin:14px 0">
          <div class="dg"><b>Officer Name</b><span>${UI.esc(v.officer_name || '—')}</span></div>
          <div class="dg"><b>Officer Post</b><span>${UI.esc(v.officer_post || '—')}</span></div>
          <div class="dg" style="grid-column:1/-1"><b>Purpose</b><span>${UI.esc(v.purpose || '—')}</span></div>
          <div class="dg" style="grid-column:1/-1"><b>Team Members</b><span>${v.members.map(m => `${UI.avatar(m)} ${UI.esc(m.name)}`).join(' &nbsp; ') || '—'}</span></div>
        </div>
        ${v.plan_of_action ? `<div class="card card-pad" style="margin-bottom:14px;background:#fffbeb">
          <div class="card-title" style="margin-bottom:6px"><i class="fa-solid fa-route" style="color:#b45309"></i>Plan of Action</div>
          <div style="font-size:13px;color:#78350f;white-space:pre-line">${UI.esc(v.plan_of_action)}</div>
        </div>` : ''}
        <div class="card card-pad" style="margin-bottom:14px">
          <div class="card-title" style="margin-bottom:8px"><i class="fa-solid fa-list-check" style="color:#16a34a"></i>Plan of Action Checklist (<span id="vd-step-count">${(v.steps || []).filter(s => s.done).length}/${(v.steps || []).length}</span>)</div>
          <div id="vd-steps"></div>
          <div style="display:flex;gap:6px;margin-top:8px"><input class="input" id="vd-newstep" placeholder="Add a step (e.g. Meet AO, submit reply copy, fix hearing date)..." style="font-size:12.5px"><button class="btn btn-sm btn-ghost" id="vd-addstep"><i class="fa-solid fa-plus"></i></button></div>
        </div>
        ${v.remarks ? `<p style="background:#f0fdf4;border:1px solid #dcfce7;border-radius:10px;padding:10px 12px;font-size:13px;color:#166534"><i class="fa-solid fa-comment"></i> <b>Remarks:</b> ${UI.esc(v.remarks)}</p>` : ''}
        <div class="card card-pad" style="margin-top:14px">
          <div class="card-title" style="margin-bottom:10px"><i class="fa-solid fa-folder-open" style="color:#6366f1"></i>Casewise Coverage (<span id="vd-covered-count">${v.cases.filter(c => c.status === 'Covered').length}/${v.cases.length}</span> covered)</div>
          <div id="vd-cases"></div>
          <div style="display:flex;gap:8px;margin-top:10px;align-items:end">
            <div style="flex:1"><label class="label">Add Case Coverage</label><select class="select" id="vd-addcase"><option value="">Select case...</option>${cases.map(c => `<option value="${c.id}">${UI.esc(c.case_no)} — ${UI.esc(c.title)}</option>`).join('')}</select></div>
            <button class="btn btn-sm btn-ghost" id="vd-addcasebtn"><i class="fa-solid fa-plus"></i>Add</button>
          </div>
        </div>
        <div class="card card-pad" style="margin-top:12px">
          <div class="card-title" style="margin-bottom:8px"><i class="fa-solid fa-clock-rotate-left" style="color:#94a3b8"></i>Visit History</div>
          <div id="vd-history"></div>
        </div>`
    });

    const renderSteps = () => {
      const box = open.querySelector('#vd-steps');
      const cnt = open.querySelector('#vd-step-count');
      if (cnt) cnt.textContent = `${v.steps.filter(s => s.done).length}/${v.steps.length}`;
      if (!v.steps.length) { box.innerHTML = `<div style="color:#94a3b8;font-size:12.5px;text-align:center;padding:10px">No plan steps yet — add the steps for this visit.</div>`; return; }
      box.innerHTML = v.steps.map(s => `
        <div class="checkline">
          <input type="checkbox" ${s.done ? 'checked' : ''} data-step="${s.id}">
          <div style="flex:1"><span class="${s.done ? 'done-item' : ''}">${UI.esc(s.step)}</span>
          ${s.done ? `<small style="color:#94a3b8"> · by ${UI.esc(s.done_by_name || '')} ${s.done_at ? UI.fmtDateTime(s.done_at) : ''}</small>` : ''}</div>
          <button class="btn btn-xs btn-ghost" data-rmstep="${s.id}" title="Remove"><i class="fa-solid fa-xmark"></i></button>
        </div>`).join('');
      box.querySelectorAll('[data-step]').forEach(cb => cb.addEventListener('change', async () => {
        await Api.put(`/visits/${v.id}/steps/${cb.dataset.step}`, { done: cb.checked });
        const fresh = await Api.get('/visits/' + v.id);
        v.steps = fresh.steps;
        renderSteps();
      }));
      box.querySelectorAll('[data-rmstep]').forEach(b => b.addEventListener('click', async () => {
        if (!(await UI.confirmBox('Remove this plan step?'))) return;
        await Api.del(`/visits/${v.id}/steps/${b.dataset.rmstep}`);
        v.steps = v.steps.filter(s => s.id != b.dataset.rmstep);
        renderSteps();
      }));
    };
    renderSteps();
    open.querySelector('#vd-addstep').addEventListener('click', async () => {
      const val = open.querySelector('#vd-newstep').value.trim();
      if (!val) return;
      const r = await Api.post(`/visits/${v.id}/steps`, { step: val });
      v.steps.push({ id: r.id, step: val, done: 0, done_by_name: '' });
      open.querySelector('#vd-newstep').value = '';
      renderSteps();
    });

    const renderCases = () => {
      const box = open.querySelector('#vd-cases');
      const cnt = open.querySelector('#vd-covered-count');
      if (cnt) cnt.textContent = `${v.cases.filter(c => c.status === 'Covered').length}/${v.cases.length}`;
      const badges = open.querySelector('#vd-status-badges');
      if (badges) badges.innerHTML = `${UI.statusBadge(v.status)}<span class="chip"><i class="fa-regular fa-calendar"></i>${UI.fmtDate(v.visit_date)}</span>`;
      if (!v.cases.length) { box.innerHTML = `<div class="empty-state" style="padding:20px"><i class="fa-solid fa-folder-open"></i><div>No cases linked yet. Add the cases this visit will cover.</div></div>`; return; }
      box.innerHTML = v.cases.map(vc => `
        <div style="border:1px solid var(--line);border-radius:10px;padding:10px 12px;margin-bottom:8px;background:${vc.status === 'Covered' ? '#f0fdf4' : '#fff'}" data-vc="${vc.id}">
          <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">
            <b style="font-size:13px">${UI.esc(vc.case_no)}</b><small style="color:#94a3b8">${UI.esc(vc.case_title)}</small>
            <span class="badge ${vc.status === 'Covered' ? 'st-done' : 'pri-medium'}">${UI.esc(vc.status)}</span>
            <div style="margin-left:auto;display:flex;gap:6px">
              <select class="select" data-vcstatus="${vc.id}" style="padding:3px 6px;font-size:11px;width:130px"><option value="Covered" ${vc.status === 'Covered' ? 'selected' : ''}>Covered</option><option value="Partially Covered" ${vc.status === 'Partially Covered' ? 'selected' : ''}>Partially Covered</option><option value="Pending" ${vc.status === 'Pending' ? 'selected' : ''}>Pending</option></select>
              <button class="btn btn-xs btn-ghost" data-rmvc="${vc.id}"><i class="fa-solid fa-xmark"></i></button>
            </div>
          </div>
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:8px">
            <div><label class="label">Coverage Notes</label><textarea class="textarea" data-vcco="${vc.id}" rows="2" placeholder="What was discussed / submitted...">${UI.esc(vc.coverage || '')}</textarea></div>
            <div><label class="label">Outcome / Next Step</label><textarea class="textarea" data-vcout="${vc.id}" rows="2" placeholder="Result, response received, next date...">${UI.esc(vc.outcome || '')}</textarea></div>
          </div>
        </div>`).join('');
      box.querySelectorAll('[data-vcstatus]').forEach(s => s.addEventListener('change', async () => {
        const vc = v.cases.find(x => x.id == s.dataset.vcstatus);
        await Api.put(`/visits/${v.id}/cases/${vc.id}`, { coverage: vc.coverage, outcome: vc.outcome, status: s.value });
        const fresh = await Api.get('/visits/' + v.id);
        v.cases = fresh.cases;
        v.status = fresh.status;
        renderCases();
        Pages.visits.renderBody();
        const head = open.querySelector('.modal-head h3');
        if (head) head.textContent = 'Department Visit';
      }));
      box.querySelectorAll('[data-rmvc]').forEach(b => b.addEventListener('click', async () => {
        if (!(await UI.confirmBox('Remove this case from visit coverage?'))) return;
        await Api.del(`/visits/${v.id}/cases/${b.dataset.rmvc}`);
        v.cases = v.cases.filter(x => x.id != b.dataset.rmvc);
        renderCases();
      }));
      const saveCoverage = UI.debounce(async (vc) => {
        const el = open.querySelector(`[data-vcco="${vc.id}"]`), el2 = open.querySelector(`[data-vcout="${vc.id}"]`);
        await Api.put(`/visits/${v.id}/cases/${vc.id}`, { coverage: el.value, outcome: el2.value, status: vc.status });
      }, 700);
      box.querySelectorAll('[data-vcco]').forEach(el => el.addEventListener('input', () => saveCoverage(v.cases.find(x => x.id == el.dataset.vcco))));
      box.querySelectorAll('[data-vcout]').forEach(el => el.addEventListener('input', () => saveCoverage(v.cases.find(x => x.id == el.dataset.vcout))));
    };
    renderCases();

    open.querySelector('#vd-addcasebtn').addEventListener('click', async () => {
      const cid = open.querySelector('#vd-addcase').value;
      if (!cid) return UI.Toast.error('Select a case first');
      try {
        await Api.post(`/visits/${v.id}/cases`, { case_id: cid });
        v.cases.push({ id: 0, case_id: cid, case_no: '', case_title: '', coverage: '', outcome: '', status: 'Covered' });
        const fresh = await Api.get('/visits/' + v.id);
        v.cases = fresh.cases;
        renderCases();
        Pages.visits.renderBody();
        UI.Toast.success('Case added to visit coverage');
      } catch (e) { UI.Toast.error(e.message); }
    });

    const hist = open.querySelector('#vd-history');
    hist.innerHTML = v.history.length ? v.history.map(h => `<div style="font-size:12px;padding:4px 0;border-bottom:1px dashed #eef2f7"><span class="chip" style="font-size:10px">${UI.esc(h.action)}</span> ${UI.esc(h.details)} <small style="color:#94a3b8">${UI.fmtDateTime(h.created_at)}</small></div>`).join('') : '<div style="color:#94a3b8;font-size:12.5px;text-align:center;padding:10px">No history yet</div>';

    open.querySelector('#vd-edit').addEventListener('click', () => { UI.closeModal(); this.openVisitModal(v); });
    open.querySelector('#vd-status').addEventListener('click', () => {
      const box = UI.openModal({
        title: 'Update Visit Status', icon: 'fa-arrows-rotate',
        body: `<p style="font-size:12.5px;color:#64748b;margin-top:0">Completing a visit awards <b>25 pts + 5 pts per covered case</b> to the member who marks it done.</p>
          ${UI.field('Status', `<select class="select" id="vs-select">${UI.optionsHtml(UI.VISIT_STATUSES, v.status)}</select>`)}
          ${v.status !== 'Completed' ? UI.field('Quick complete & log', `<label class="chip" style="cursor:pointer"><input type="checkbox" id="vs-complete" style="accent-color:#16a34a"> Mark as Completed now</label>`) : ''}`,
        foot: `<button class="btn btn-ghost" data-close>Cancel</button><button class="btn btn-primary" id="vs-save"><i class="fa-solid fa-check"></i>Update Status</button>`
      });
      const comp = box.querySelector('#vs-complete');
      if (comp) comp.addEventListener('change', () => {
        const sel = box.querySelector('#vs-select');
        if (comp.checked) sel.value = 'Completed';
        else if (v.status !== 'Completed') sel.value = v.status;
      });
      box.querySelector('#vs-save').addEventListener('click', async () => {
        const st = box.querySelector('#vs-select').value;
        try {
          const r = await Api.put('/visits/' + v.id, { status: st });
          UI.closeModal();
          const fresh = await Api.get('/visits/' + v.id);
          v.status = fresh.status;
          renderCases();
          Pages.visits.renderBody();
          if (st === 'Completed' && v.status === 'Completed') {
            UI.confetti();
            UI.Toast.points(`Visit completed! Points awarded to ${UI.esc(Api.me.name.split(' ')[0])}`);
          } else {
            UI.Toast.success('Visit status updated');
          }
        } catch (e) { UI.Toast.error(e.message); }
      });
    });
    open.querySelector('#vd-delete')?.addEventListener('click', async () => {
      if (!(await UI.confirmBox(`Delete visit to "<b>${UI.esc(v.dept_name)}</b>"? Its case coverage will also be removed.`, 'Delete visit'))) return;
      try {
        await Api.del('/visits/' + v.id);
        UI.closeModal();
        UI.Toast.success('Visit deleted');
        location.hash = '#/visits';
      } catch (e) { UI.Toast.error(e.message); }
    });
  },
  async openPrintSheetModal() {
    const data = await Api.get('/visits');
    const visits = data.visits.sort((a, b) => (a.visit_date < b.visit_date ? -1 : 1));
    if (!visits.length) return UI.Toast.error('No visits to print yet');
    const open = UI.openModal({
      title: 'Print Visit Plan & Coverage Sheet', icon: 'fa-print',
      body: `
        <p style="font-size:12.5px;color:#64748b;margin-top:0">Generate a printable field sheet for a department visit — officer details, plan of action and casewise coverage with checkboxes and remarks, ready for the field.</p>
        ${UI.field('Select Visit', `<select class="select" id="ps-visit">${visits.map(v => `<option value="${v.id}">${UI.esc(v.visit_date)} · ${UI.esc(v.dept_name)}${v.officer_name ? ' · ' + UI.esc(v.officer_name) : ''}</option>`).join('')}</select>`)}`,
      foot: `<button class="btn btn-ghost" data-close>Cancel</button><button class="btn btn-brand" id="ps-go"><i class="fa-solid fa-file-lines"></i>Generate Print Sheet</button>`
    });
    open.querySelector('#ps-go').addEventListener('click', () => {
      const vid = open.querySelector('#ps-visit').value;
      UI.closeModal();
      if (!vid) return UI.Toast.error('Select a visit first');
      location.hash = '#/printvisit/' + vid;
    });
  }
};
