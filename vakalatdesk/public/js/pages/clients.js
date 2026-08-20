'use strict';
Pages.clients = {
  state: { filters: {}, q: '' },
  async render(el, params) {
    el.innerHTML = `
      <div class="card" style="margin-bottom:16px">
        <div class="filters-bar">
          <div style="position:relative">
            <i class="fa-solid fa-magnifying-glass" style="position:absolute;left:11px;top:10px;color:#94a3b8;font-size:12px"></i>
            <input class="input" id="cl-q" placeholder="Search client, PAN, GSTIN, phone..." style="padding-left:32px;width:250px">
          </div>
          <select class="select" id="cl-type"><option value="">All Entity Types</option><option value="Individual" ${this.state.filters.entity_type === 'Individual' ? 'selected' : ''}>Individual</option><option value="Firm" ${this.state.filters.entity_type === 'Firm' ? 'selected' : ''}>Firm</option><option value="Company" ${this.state.filters.entity_type === 'Company' ? 'selected' : ''}>Company</option><option value="Other" ${this.state.filters.entity_type === 'Other' ? 'selected' : ''}>Other</option></select>
          <select class="select" id="cl-city"><option value="">All Cities</option><option value="Delhi" ${this.state.filters.city === 'Delhi' ? 'selected' : ''}>Delhi</option><option value="Gurugram" ${this.state.filters.city === 'Gurugram' ? 'selected' : ''}>Gurugram</option><option value="Noida" ${this.state.filters.city === 'Noida' ? 'selected' : ''}>Noida</option><option value="Mumbai" ${this.state.filters.city === 'Mumbai' ? 'selected' : ''}>Mumbai</option><option value="Other" ${this.state.filters.city === 'Other' ? 'selected' : ''}>Other</option></select>
          <button class="btn btn-ghost btn-sm" id="cl-reset"><i class="fa-solid fa-rotate-left"></i>Reset</button>
          <div style="flex:1"></div>
          <button class="btn btn-ghost" id="cl-export" title="Export clients to CSV"><i class="fa-solid fa-file-csv"></i>Export</button>
          <button class="btn btn-primary" id="cl-new"><i class="fa-solid fa-user-plus"></i>New Client</button>
        </div>
      </div>
      <div id="client-body"></div>`;
    el.querySelector('#cl-q').addEventListener('input', UI.debounce(async e => { this.state.q = e.target.value; await this.renderBody(); }, 300));
    for (const id of ['cl-type', 'cl-city']) {
      el.querySelector('#' + id).addEventListener('change', async e => { this.state.filters[id === 'cl-type' ? 'entity_type' : 'city'] = e.target.value; await this.renderBody(); });
    }
    el.querySelector('#cl-reset').addEventListener('click', () => { this.state.q = ''; this.state.filters = {}; location.hash = '#/clients'; });
    el.querySelector('#cl-new').addEventListener('click', () => this.openClientModal());
    el.querySelector('#cl-export').addEventListener('click', async () => {
      const data = await Api.get('/clients?' + this.buildQuery());
      const headers = ['Name', 'Entity Type', 'GSTIN', 'PAN', 'Phone', 'Email', 'City', 'Address', 'Active Cases', 'Total Cases', 'Open Tasks', 'Remarks', 'Created At'];
      const rows = data.clients.map(c => [c.name, c.entity_type, c.gstin, c.pan, c.phone, c.email, c.city, c.address, c.active_cases, c.total_cases, c.open_tasks, c.remarks, c.created_at]);
      UI.downloadCsv(`clients-${UI.todayStr()}.csv`, headers, rows);
      UI.Toast.success(`Exported ${rows.length} clients`);
    });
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
    const body = document.querySelector('#client-body');
    if (!body) return;
    const data = await Api.get('/clients?' + this.buildQuery());
    if (!data.clients.length) {
      body.innerHTML = `<div class="card"><div class="empty-state"><i class="fa-solid fa-user-group"></i><div>No clients match your filters.<br><small>Add your first client to the register.</small></div></div></div>`;
      return;
    }
    body.innerHTML = `<div class="card" style="overflow-x:auto">
      <table class="table">
        <thead><tr><th>Client</th><th>Contact</th><th>GSTIN / PAN</th><th>City</th><th>Cases</th><th>Open Tasks</th><th></th></tr></thead>
        <tbody>${data.clients.map(c => `<tr style="cursor:pointer" data-open="${c.id}">
          <td style="min-width:200px"><div style="font-weight:700">${UI.esc(c.name)}</div><small style="color:#94a3b8">${UI.esc(c.entity_type || '')}</small></td>
          <td style="font-size:12px">${c.phone ? `<i class="fa-solid fa-phone" style="color:#94a3b8;width:14px"></i> ${UI.esc(c.phone)}` : ''}${c.email ? `<br><i class="fa-solid fa-envelope" style="color:#94a3b8;width:14px"></i> ${UI.esc(c.email)}` : ''}</td>
          <td style="font-size:11.5px;white-space:nowrap">${c.gstin ? `<span class="chip" style="font-size:10px">GSTIN</span> ${UI.esc(c.gstin)}` : ''}${c.pan ? `<br><span class="chip" style="font-size:10px">PAN</span> ${UI.esc(c.pan)}` : ''}</td>
          <td>${UI.esc(c.city || '—')}</td>
          <td><span class="chip"><i class="fa-solid fa-folder"></i>${c.active_cases} active / ${c.total_cases}</span></td>
          <td>${c.open_tasks ? `<span class="badge pri-urgent">${c.open_tasks}</span>` : '<span class="chip">0</span>'}</td>
          <td><button class="btn btn-xs btn-ghost" data-open="${c.id}"><i class="fa-solid fa-up-right-from-square"></i></button></td>
        </tr>`).join('')}</tbody>
      </table></div>`;
    body.querySelectorAll('[data-open]').forEach(b => b.addEventListener('click', () => this.openDetail(b.dataset.open)));
  },
  openClientModal(client) {
    const c = client || {};
    const open = UI.openModal({
      title: client ? 'Edit Client' : 'New Client', icon: 'fa-user-group', width: 'modal-lg',
      body: `
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:14px">
          ${UI.field('Client / Firm Name *', `<input class="input" id="cn-name" value="${UI.esc(c.name || '')}" placeholder="e.g. M/s Sharma Textiles">`)}
          ${UI.field('Entity Type', `<select class="select" id="cn-type"><option value="Individual" ${(c.entity_type || 'Individual') === 'Individual' ? 'selected' : ''}>Individual</option><option value="Firm" ${c.entity_type === 'Firm' ? 'selected' : ''}>Firm</option><option value="Company" ${c.entity_type === 'Company' ? 'selected' : ''}>Company</option><option value="Other" ${c.entity_type === 'Other' ? 'selected' : ''}>Other</option></select>`)}
          ${UI.field('GSTIN', `<input class="input" id="cn-gstin" value="${UI.esc(c.gstin || '')}">`)}
          ${UI.field('PAN', `<input class="input" id="cn-pan" value="${UI.esc(c.pan || '')}">`)}
          ${UI.field('Phone', `<input class="input" id="cn-phone" value="${UI.esc(c.phone || '')}">`)}
          ${UI.field('Email', `<input class="input" id="cn-email" value="${UI.esc(c.email || '')}">`)}
          ${UI.field('City', `<input class="input" id="cn-city" value="${UI.esc(c.city || '')}">`)}
          ${UI.field('Address', `<input class="input" id="cn-address" value="${UI.esc(c.address || '')}">`)}
          <div style="grid-column:1/-1">${UI.field('Remarks / Notes', `<textarea class="textarea" id="cn-remarks" rows="3">${UI.esc(c.remarks || '')}</textarea>`)}</div>
        </div>`,
      foot: `<button class="btn btn-ghost" data-close>Cancel</button><button class="btn btn-primary" id="cn-save"><i class="fa-solid fa-floppy-disk"></i>${client ? 'Save Changes' : 'Add Client'}</button>`
    });
    open.querySelector('#cn-save').addEventListener('click', async () => {
      const name = open.querySelector('#cn-name').value.trim();
      if (!name) return UI.Toast.error('Client name is required');
      const body = {
        name, entity_type: open.querySelector('#cn-type').value,
        gstin: open.querySelector('#cn-gstin').value, pan: open.querySelector('#cn-pan').value,
        phone: open.querySelector('#cn-phone').value, email: open.querySelector('#cn-email').value,
        city: open.querySelector('#cn-city').value, address: open.querySelector('#cn-address').value,
        remarks: open.querySelector('#cn-remarks').value
      };
      try {
        if (client) await Api.put('/clients/' + client.id, body);
        else await Api.post('/clients', body);
        UI.closeModal();
        UI.Toast.success(client ? 'Client updated' : 'Client added to register');
        Pages.clients.renderBody();
      } catch (e) { UI.Toast.error(e.message); }
    });
  },
  async openDetail(id) {
    const c = await Api.get('/clients/' + id);
    const open = UI.openModal({
      title: 'Client Profile', icon: 'fa-user-group', width: 'modal-xl',
      body: `
        <div style="display:flex;gap:12px;align-items:flex-start;flex-wrap:wrap">
          <div style="flex:1;min-width:240px">
            <h3 style="margin:0 0 4px;font-size:18px;font-weight:800">${UI.esc(c.name)}</h3>
            <div style="color:#64748b;font-size:12.5px">${UI.esc(c.entity_type || '')}${c.city ? ' · ' + UI.esc(c.city) : ''}</div>
          </div>
          <div style="display:flex;gap:8px">
            <button class="btn btn-ghost btn-sm" id="cd-edit"><i class="fa-solid fa-pen"></i>Edit</button>
            <button class="btn btn-brand btn-sm" id="cd-case"><i class="fa-solid fa-plus"></i>New Case</button>
            <button class="btn btn-danger btn-sm" id="cd-delete"><i class="fa-solid fa-trash-can"></i>Delete</button>
          </div>
        </div>
        <div class="detail-grid" style="margin:14px 0">
          <div class="dg"><b>GSTIN</b><span>${UI.esc(c.gstin || '—')}</span></div>
          <div class="dg"><b>PAN</b><span>${UI.esc(c.pan || '—')}</span></div>
          <div class="dg"><b>Phone</b><span>${UI.esc(c.phone || '—')}</span></div>
          <div class="dg"><b>Email</b><span>${UI.esc(c.email || '—')}</span></div>
          <div class="dg"><b>Address</b><span>${UI.esc(c.address || '—')}</span></div>
          <div class="dg"><b>Open Tasks</b><span>${c.tasks.length}</span></div>
        </div>
        ${c.remarks ? `<p style="background:#fffbeb;border:1px solid #fef3c7;border-radius:10px;padding:10px 12px;font-size:13px;color:#92400e">${UI.esc(c.remarks)}</p>` : ''}
        <div class="card card-pad" style="margin:14px 0">
          <div class="card-title" style="margin-bottom:10px"><i class="fa-solid fa-gavel" style="color:#6366f1"></i>Cases (${c.cases.length})</div>
          <div id="cd-cases"></div>
        </div>
        <div class="card card-pad">
          <div class="card-title" style="margin-bottom:10px"><i class="fa-solid fa-list-check" style="color:#f59e0b"></i>Open Tasks</div>
          <div id="cd-tasks"></div>
        </div>`
    });
    const renderCases = () => {
      const box = open.querySelector('#cd-cases');
      if (!c.cases.length) { box.innerHTML = `<div class="empty-state" style="padding:18px"><i class="fa-solid fa-folder-open"></i><div>No cases linked to this client yet.</div></div>`; return; }
      box.innerHTML = `<table class="table"><thead><tr><th>Case No</th><th>Case</th><th>Type</th><th>Status</th><th>Assigned</th></tr></thead><tbody>
        ${c.cases.map(cs => `<tr style="cursor:pointer" data-case="${cs.id}"><td><b>${UI.esc(cs.case_no)}</b></td><td>${UI.esc(cs.title)}</td><td>${UI.esc(cs.case_type)}</td><td>${UI.statusBadge(cs.status)}</td><td>${cs.assignee_name ? UI.esc(cs.assignee_name) : '—'}</td></tr>`).join('')}
      </tbody></table>`;
      box.querySelectorAll('[data-case]').forEach(r => r.addEventListener('click', () => { UI.closeModal(); location.hash = '#/cases/' + r.dataset.case; }));
    };
    renderCases();
    const renderTasks = () => {
      const box = open.querySelector('#cd-tasks');
      if (!c.tasks.length) { box.innerHTML = `<div class="empty-state" style="padding:18px"><i class="fa-solid fa-clipboard-list"></i><div>No open tasks across this client's cases.</div></div>`; return; }
      box.innerHTML = c.tasks.map(t => `
        <div class="kanban-card" style="display:flex;gap:10px;align-items:center" data-task="${t.id}">
          <div style="flex:1;min-width:0"><b style="font-size:13px">${UI.esc(t.title)}</b><div style="font-size:11px;color:#94a3b8">${t.case_no ? UI.esc(t.case_no) : ''}${t.assignee_name ? ' · ' + UI.esc(t.assignee_name) : ''}</div></div>
          ${UI.priorityBadge(t.priority)}${UI.dueBadge(t)}${UI.statusBadge(t.status)}
        </div>`).join('');
      box.querySelectorAll('[data-task]').forEach(x => x.addEventListener('click', () => { UI.closeModal(); Pages.tasks.openDetail(x.dataset.task); }));
    };
    renderTasks();
    open.querySelector('#cd-edit').addEventListener('click', () => { UI.closeModal(); this.openClientModal(c); });
    open.querySelector('#cd-case').addEventListener('click', () => {
      UI.closeModal();
      location.hash = '#/cases';
      setTimeout(() => Pages.cases.openCaseModal({ client_id: c.id, client_name: c.name }), 200);
    });
    open.querySelector('#cd-delete')?.addEventListener('click', async () => {
      if (!(await UI.confirmBox(`Delete client "<b>${UI.esc(c.name)}</b>"? Linked cases will be kept but unlinked from the client.`, 'Delete client'))) return;
      try {
        await Api.del('/clients/' + c.id);
        UI.closeModal();
        UI.Toast.success('Client deleted');
        Pages.clients.render(document.querySelector('#view'), {});
      } catch (e) { UI.Toast.error(e.message); }
    });
  }
};
