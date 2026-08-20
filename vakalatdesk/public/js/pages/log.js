'use strict';
Pages.log = {
  async render(el, params) {
    const users = (await Api.get('/users')).users;
    el.innerHTML = `
      <div class="card" style="margin-bottom:16px">
        <div class="filters-bar">
          <h2 style="margin:0;font-size:16px"><i class="fa-solid fa-clock-rotate-left" style="color:#6366f1"></i> Activity Log</h2>
          <div style="flex:1"></div>
          <select class="select" id="l-user">${UI.userOptionsHtml(users, '', 'All Members')}</select>
          <select class="select" id="l-entity"><option value="">All Entities</option><option value="task">Tasks</option><option value="case">Cases</option><option value="visit">Visits</option><option value="user">Team</option><option value="settings">Settings</option></select>
          <button class="btn btn-brand" id="l-refresh"><i class="fa-solid fa-rotate"></i>Refresh</button>
        </div>
      </div>
      <div class="card"><div id="log-body"></div></div>`;
    el.querySelector('#l-refresh').addEventListener('click', () => this.render(el, params));
    const load = async () => {
      const sp = new URLSearchParams();
      if (el.querySelector('#l-user').value) sp.set('user', el.querySelector('#l-user').value);
      if (el.querySelector('#l-entity').value) sp.set('entity', el.querySelector('#l-entity').value);
      const data = await Api.get('/activity?' + sp.toString());
      const body = el.querySelector('#log-body');
      body.innerHTML = data.activity.map(a => `
        <div style="display:flex;gap:12px;padding:12px 20px;border-bottom:1px solid #f1f5f9;font-size:13px">
          ${a.user_color ? UI.avatar({ name: a.user_name, color: a.user_color }) : '<span class="avatar" style="background:#94a3b8">?</span>'}
          <div style="flex:1">
            <div><b>${UI.esc(a.user_name || 'System')}</b> <span class="badge st-todo" style="font-size:9.5px">${UI.esc(a.action)}</span> <span class="chip" style="font-size:10px">${UI.esc(a.entity_type)}${a.entity_id ? ' #' + a.entity_id : ''}</span></div>
            <div style="color:#475569;margin-top:3px">${UI.esc(a.details || '')}</div>
          </div>
          <div style="color:#94a3b8;font-size:11.5px;white-space:nowrap">${UI.fmtDateTime(a.created_at)}</div>
        </div>`).join('') || `<div class="empty-state"><i class="fa-solid fa-clock-rotate-left"></i><div>No activity recorded.</div></div>`;
    };
    el.querySelector('#l-user').addEventListener('change', load);
    el.querySelector('#l-entity').addEventListener('change', load);
    await load();
  }
};
