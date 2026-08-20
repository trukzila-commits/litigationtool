'use strict';
Pages.offices = {
  state: { tab: 'offices', filters: {}, q: '' },
  async render(el, params) {
    const tab = (params && params.tab) || 'offices';
    this.state.tab = tab;
    el.innerHTML = `
      <div style="display:flex;align-items:center;gap:12px;margin-bottom:16px;flex-wrap:wrap">
        <h2 style="margin:0;font-size:18px"><i class="fa-solid fa-building-columns" style="color:#6366f1"></i> Offices & Officers</h2>
        <div class="tabbar" style="margin:0;border:none">
          <div class="tab ${tab === 'offices' ? 'active' : ''}" data-tab="offices"><i class="fa-solid fa-building"></i> Offices</div>
          <div class="tab ${tab === 'officers' ? 'active' : ''}" data-tab="officers"><i class="fa-solid fa-user-tie"></i> Officers</div>
        </div>
        <div style="flex:1"></div>
        <button class="btn btn-ghost" id="of-print" title="Print directory"><i class="fa-solid fa-print"></i>Print</button>
      </div>
      <div id="offices-body"></div>`;
    el.querySelectorAll('[data-tab]').forEach(t => t.addEventListener('click', () => location.hash = '#/offices/' + t.dataset.tab));
    el.querySelector('#of-print').addEventListener('click', () => {
      const area = el.querySelector('#offices-body').cloneNode(true);
      UI.exportPdf(area);
    });
    await this.renderBody(el);
  },
  async renderBody(el) {
    const body = el.querySelector('#offices-body');
    if (this.state.tab === 'officers') return this.renderOfficers(body);
    return this.renderOffices(body);
  },
  async renderOffices(body) {
    const data = await Api.get('/offices' + (this.state.q ? '?q=' + encodeURIComponent(this.state.q) : ''));
    const offices = data.offices;
    body.innerHTML = `
      <div class="card" style="margin-bottom:16px">
        <div class="filters-bar">
          <div style="position:relative">
            <i class="fa-solid fa-magnifying-glass" style="position:absolute;left:11px;top:10px;color:#94a3b8;font-size:12px"></i>
            <input class="input" id="o-q" placeholder="Search office, city..." style="padding-left:32px;width:240px" value="${UI.esc(this.state.q)}">
          </div>
          <div style="flex:1"></div>
          <button class="btn btn-primary" id="o-new"><i class="fa-solid fa-plus"></i>Add Office</button>
        </div>
      </div>
      ${offices.length ? `<div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(330px,1fr));gap:14px">
        ${offices.map(o => `
          <div class="card card-pad" style="display:flex;flex-direction:column;gap:8px">
            <div style="display:flex;gap:10px;align-items:flex-start">
              <span class="n-ico" style="background:#e0e7ff;color:#4338ca;width:38px;height:38px;border-radius:11px;display:flex;align-items:center;justify-content:center"><i class="fa-solid fa-building"></i></span>
              <div style="flex:1;min-width:0">
                <b style="font-size:14px">${UI.esc(o.name)}</b>
                <div style="font-size:11.5px;color:#94a3b8;margin-top:2px">${[o.city, o.address].filter(Boolean).map(UI.esc).join(' · ')}</div>
              </div>
              <div style="display:flex;gap:4px">
                <button class="btn btn-xs btn-ghost" data-editoffice="${o.id}" title="Edit"><i class="fa-solid fa-pen"></i></button>
                <button class="btn btn-xs btn-ghost" data-delo="${o.id}" title="Delete"><i class="fa-solid fa-trash-can"></i></button>
              </div>
            </div>
            <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:6px">
              <div style="text-align:center;background:#f8fafc;border-radius:8px;padding:7px"><div style="font-weight:800;font-size:15px">${o.officer_count}</div><small style="color:#94a3b8;font-size:10px">Officers</small></div>
              <div style="text-align:center;background:#f8fafc;border-radius:8px;padding:7px"><div style="font-weight:800;font-size:15px">${o.visit_count}</div><small style="color:#94a3b8;font-size:10px">Visits</small></div>
              <div style="text-align:center;background:#f8fafc;border-radius:8px;padding:7px"><div style="font-weight:800;font-size:15px">${o.case_count}</div><small style="color:#94a3b8;font-size:10px">Cases</small></div>
            </div>
            ${o.notes ? `<div style="font-size:11.5px;color:#64748b;background:#fffbeb;border:1px solid #fef3c7;border-radius:8px;padding:7px 9px">${UI.esc(o.notes)}</div>` : ''}
            <a class="btn btn-xs btn-ghost" style="margin-top:auto" href="#/offices/officers?office=${o.id}"><i class="fa-solid fa-user-tie"></i>View Officers</a>
          </div>`).join('')}
      </div>` : `<div class="card"><div class="empty-state"><i class="fa-solid fa-building"></i><div>No offices yet — add the department offices your team deals with.</div></div></div>`}`;
    body.querySelector('#o-q').addEventListener('input', UI.debounce(async e => { this.state.q = e.target.value; await this.renderOffices(body); }, 300));
    body.querySelector('#o-new').addEventListener('click', () => this.openOfficeModal());
    body.querySelectorAll('[data-editoffice]').forEach(b => b.addEventListener('click', () => this.openOfficeModal(offices.find(o => o.id == b.dataset.editoffice))));
    body.querySelectorAll('[data-delo]').forEach(b => b.addEventListener('click', async () => {
      const o = offices.find(x => x.id == b.dataset.delo);
      if (!(await UI.confirmBox(`Delete office "<b>${UI.esc(o.name)}</b>"? Its officers will be unlinked (not deleted).`, 'Delete office'))) return;
      await Api.del('/offices/' + o.id);
      UI.Toast.success('Office deleted');
      await this.renderOffices(body);
    }));
  },
  openOfficeModal(o) {
    const data = o || {};
    const open = UI.openModal({
      title: o ? 'Edit Office' : 'Add Office', icon: 'fa-building',
      body: `
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:14px">
          ${UI.field('Office / Department Name *', `<input class="input" id="om-name" value="${UI.esc(data.name || '')}" placeholder="e.g. CGST Range-3, New Delhi">`)}
          ${UI.field('City', `<input class="input" id="om-city" value="${UI.esc(data.city || '')}">`)}
          <div style="grid-column:1/-1">${UI.field('Address', `<input class="input" id="om-addr" value="${UI.esc(data.address || '')}">`)}</div>
          <div style="grid-column:1/-1">${UI.field('Notes (office timing, counter, references...)', `<textarea class="textarea" id="om-notes" rows="3">${UI.esc(data.notes || '')}</textarea>`)}</div>
        </div>`,
      foot: `<button class="btn btn-ghost" data-close>Cancel</button><button class="btn btn-primary" id="om-save"><i class="fa-solid fa-floppy-disk"></i>${o ? 'Save' : 'Add Office'}</button>`
    });
    open.querySelector('#om-save').addEventListener('click', async () => {
      const name = open.querySelector('#om-name').value.trim();
      if (!name) return UI.Toast.error('Office name is required');
      const body = { name, city: open.querySelector('#om-city').value, address: open.querySelector('#om-addr').value, notes: open.querySelector('#om-notes').value };
      try {
        if (o) await Api.put('/offices/' + o.id, body);
        else await Api.post('/offices', body);
        UI.closeModal();
        UI.Toast.success(o ? 'Office updated' : 'Office added');
        this.render(document.querySelector('#view'), { tab: 'offices' });
      } catch (e) { UI.Toast.error(e.message); }
    });
  },
  async renderOfficers(body) {
    const [officesRes, officersRes] = await Promise.all([Api.get('/offices'), Api.get('/officers?' + this.buildOfficerQuery())]);
    const offices = officesRes.offices;
    const officers = officersRes.officers;
    const params = new URLSearchParams(location.hash.split('?')[1] || '');
    const officeFilter = params.get('office') || this.state.officeFilter || '';
    body.innerHTML = `
      <div class="card" style="margin-bottom:16px">
        <div class="filters-bar">
          <div style="position:relative">
            <i class="fa-solid fa-magnifying-glass" style="position:absolute;left:11px;top:10px;color:#94a3b8;font-size:12px"></i>
            <input class="input" id="of-q" placeholder="Search officer, post..." style="padding-left:32px;width:230px">
          </div>
          <select class="select" id="of-office"><option value="">All Offices</option>${offices.map(x => `<option value="${x.id}" ${officeFilter == x.id ? 'selected' : ''}>${UI.esc(x.name)}</option>`).join('')}</select>
          <select class="select" id="of-active"><option value="">All Status</option><option value="1" ${this.state.active === '1' ? 'selected' : ''}>Active</option><option value="0" ${this.state.active === '0' ? 'selected' : ''}>Inactive</option></select>
          <button class="btn btn-ghost btn-sm" id="of-reset"><i class="fa-solid fa-rotate-left"></i>Reset</button>
          <div style="flex:1"></div>
          <button class="btn btn-primary" id="of-new"><i class="fa-solid fa-user-plus"></i>Add Officer</button>
        </div>
      </div>
      ${officers.length ? `<div class="card" style="overflow-x:auto">
        <table class="table">
          <thead><tr><th>Officer</th><th>Post</th><th>Office</th><th>Contact</th><th>Visits</th><th>Status</th><th></th></tr></thead>
          <tbody>${officers.map(of => `<tr>
            <td><b>${UI.esc(of.name)}</b></td>
            <td><span class="chip" style="font-size:10.5px">${UI.esc(of.post || '—')}</span></td>
            <td style="font-size:12px">${UI.esc(of.office_name || '—')}</td>
            <td style="font-size:12px;white-space:nowrap">${[of.phone, of.email].filter(Boolean).map(UI.esc).join('<br>') || '—'}</td>
            <td><span class="chip"><i class="fa-solid fa-building-columns"></i>${of.visit_count}</span></td>
            <td>${of.active ? '<span class="badge st-done">Active</span>' : '<span class="badge st-blocked">Inactive</span>'}</td>
            <td style="text-align:right;white-space:nowrap">
              <button class="btn btn-xs btn-ghost" data-editof="${of.id}"><i class="fa-solid fa-pen"></i></button>
              <button class="btn btn-xs btn-ghost" data-delof="${of.id}"><i class="fa-solid fa-trash-can"></i></button>
            </td>
          </tr>`).join('')}</tbody>
        </table>
      </div>` : `<div class="card"><div class="empty-state"><i class="fa-solid fa-user-tie"></i><div>No officers match your filters.</div></div></div>`}`;
    const loadOfficers = async () => {
      this.state.officeFilter = body.querySelector('#of-office').value;
      this.state.active = body.querySelector('#of-active').value;
      this.state.ofQ = body.querySelector('#of-q').value.trim();
      await this.renderOfficers(body);
    };
    body.querySelector('#of-q').addEventListener('input', UI.debounce(loadOfficers, 300));
    body.querySelector('#of-office').addEventListener('change', loadOfficers);
    body.querySelector('#of-active').addEventListener('change', loadOfficers);
    body.querySelector('#of-reset').addEventListener('click', () => { this.state.officeFilter = ''; this.state.active = ''; this.state.ofQ = ''; location.hash = '#/offices/officers'; });
    body.querySelector('#of-new').addEventListener('click', () => this.openOfficerModal(null, offices, officeFilter));
    body.querySelectorAll('[data-editof]').forEach(b => b.addEventListener('click', () => this.openOfficerModal(officers.find(x => x.id == b.dataset.editof), offices)));
    body.querySelectorAll('[data-delof]').forEach(b => b.addEventListener('click', async () => {
      const of = officers.find(x => x.id == b.dataset.delof);
      if (!(await UI.confirmBox(`Delete officer "<b>${UI.esc(of.name)}</b>"?`, 'Delete officer'))) return;
      await Api.del('/officers/' + of.id);
      UI.Toast.success('Officer deleted');
      await this.renderOfficers(body);
    }));
  },
  buildOfficerQuery() {
    const sp = new URLSearchParams();
    const params = new URLSearchParams(location.hash.split('?')[1] || '');
    const office = params.get('office') || this.state.officeFilter || '';
    if (office) sp.set('office_id', office);
    if (this.state.active) sp.set('active', this.state.active);
    if (this.state.ofQ) sp.set('q', this.state.ofQ);
    return sp.toString();
  },
  openOfficerModal(of, offices, preselectOffice) {
    const data = of || {};
    const open = UI.openModal({
      title: of ? 'Edit Officer' : 'Add Officer', icon: 'fa-user-tie',
      body: `
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:14px">
          ${UI.field('Officer Name *', `<input class="input" id="ofm-name" value="${UI.esc(data.name || '')}" placeholder="e.g. Sh. R.K. Sharma">`)}
          ${UI.field('Post / Designation *', `<input class="input" id="ofm-post" value="${UI.esc(data.post || '')}" placeholder="e.g. Superintendent">`)}
          ${UI.field('Office', `<select class="select" id="ofm-office"><option value="">—</option>${offices.map(o => `<option value="${o.id}" ${+data.office_id === +o.id || preselectOffice == o.id ? 'selected' : ''}>${UI.esc(o.name)}</option>`).join('')}</select>`)}
          ${UI.field('Status', `<select class="select" id="ofm-active"><option value="1" ${data.active === undefined || data.active == 1 ? 'selected' : ''}>Active</option><option value="0" ${data.active == 0 ? 'selected' : ''}>Inactive</option></select>`)}
          ${UI.field('Phone', `<input class="input" id="ofm-phone" value="${UI.esc(data.phone || '')}">`)}
          ${UI.field('Email', `<input class="input" id="ofm-email" value="${UI.esc(data.email || '')}">`)}
          <div style="grid-column:1/-1">${UI.field('Notes (handled matters, behaviour, next best contact...)', `<textarea class="textarea" id="ofm-notes" rows="3">${UI.esc(data.notes || '')}</textarea>`)}</div>
        </div>`,
      foot: `<button class="btn btn-ghost" data-close>Cancel</button><button class="btn btn-primary" id="ofm-save"><i class="fa-solid fa-floppy-disk"></i>${of ? 'Save' : 'Add Officer'}</button>`
    });
    open.querySelector('#ofm-save').addEventListener('click', async () => {
      const name = open.querySelector('#ofm-name').value.trim();
      const post = open.querySelector('#ofm-post').value.trim();
      if (!name) return UI.Toast.error('Officer name is required');
      const body = {
        name, post: post || null,
        office_id: open.querySelector('#ofm-office').value || null,
        phone: open.querySelector('#ofm-phone').value,
        email: open.querySelector('#ofm-email').value,
        active: open.querySelector('#ofm-active').value,
        notes: open.querySelector('#ofm-notes').value
      };
      try {
        if (of) await Api.put('/officers/' + of.id, body);
        else await Api.post('/officers', body);
        UI.closeModal();
        UI.Toast.success(of ? 'Officer updated' : 'Officer added');
        this.render(document.querySelector('#view'), { tab: 'officers' });
      } catch (e) { UI.Toast.error(e.message); }
    });
  }
};
