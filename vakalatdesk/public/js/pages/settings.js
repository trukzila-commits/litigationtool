'use strict';
Pages.settings = {
  async render(el, params) {
    const data = await Api.get('/settings');
    const s = data.settings;
    el.innerHTML = `
      <h2 style="margin:0 0 16px;font-size:18px"><i class="fa-solid fa-gear" style="color:#6366f1"></i> Settings</h2>
      <div style="display:grid;grid-template-columns:1.2fr 1fr;gap:16px;align-items:start">
        <div>
          <div class="card card-pad" style="margin-bottom:16px">
            <div class="card-title" style="margin-bottom:12px"><i class="fa-solid fa-palette"></i> Branding</div>
            ${Api.me.role === 'admin' ? `
              <div class="field"><label class="label">Tool Name</label><input class="input" id="st-name" value="${UI.esc(s.brand_name || 'VakalatDesk Pro')}"></div>
              <div class="field"><label class="label">Tagline</label><input class="input" id="st-tag" value="${UI.esc(s.brand_tagline || '')}"></div>
              <div class="field"><label class="label">Team Name</label><input class="input" id="st-team" value="${UI.esc(s.team_name || '')}"></div>
              <button class="btn btn-brand" id="st-save"><i class="fa-solid fa-floppy-disk"></i>Save Branding</button>` : '<p style="color:#64748b;font-size:13px">Only admins can edit branding.</p>'}
          </div>

          <div class="card card-pad" style="margin-bottom:16px">
            <div class="card-title" style="margin-bottom:12px"><i class="fa-solid fa-database"></i> Data Management</div>
            ${Api.me.role === 'admin' ? `
              <div style="font-size:13px;color:#475569;margin-bottom:12px">Back up your database regularly. The JSON export includes every case, task, visit, activity and point.</div>
              <div style="display:flex;gap:10px;flex-wrap:wrap">
                <button class="btn btn-primary" id="st-export"><i class="fa-solid fa-download"></i>Export Backup</button>
                <label class="btn btn-ghost" style="cursor:pointer"><i class="fa-solid fa-upload"></i>Import Backup<input type="file" id="st-import" accept=".json" style="display:none"></label>
              </div>` : '<p style="color:#64748b;font-size:13px">Only admins can export or import data.</p>'}
          </div>

          <div class="card card-pad" style="margin-bottom:16px">
            <div class="card-title" style="margin-bottom:12px"><i class="fa-solid fa-file-import"></i> Bulk Import from CSV</div>
            ${Api.me.role === 'admin' ? `
              <div style="font-size:13px;color:#475569;margin-bottom:12px">Upload a CSV file (or paste rows) to quickly onboard tasks, cases or clients. Column headers follow the template for each entity.</div>
              <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px">
                <div>
                  <label class="label">Entity</label>
                  <select class="select" id="bi-entity"><option value="tasks">Tasks</option><option value="cases">Cases</option><option value="clients">Clients</option></select>
                </div>
                <div style="display:flex;align-items:end;gap:8px">
                  <label class="btn btn-ghost" style="cursor:pointer;flex:1;text-align:center"><i class="fa-solid fa-upload"></i>Choose CSV file<input type="file" id="bi-file" accept=".csv,text/csv" style="display:none"></label>
                  <a class="btn btn-ghost" id="bi-tpl" download><i class="fa-solid fa-download"></i>Template</a>
                </div>
                <div style="grid-column:1/-1">
                  <label class="label">Or paste CSV rows</label>
                  <textarea class="textarea" id="bi-paste" rows="4" placeholder="title,category,priority,status&#10;Draft reply to SCN,Compliance,High,To Do"></textarea>
                </div>
              </div>
              <button class="btn btn-primary" id="bi-go" style="margin-top:10px"><i class="fa-solid fa-arrow-up-from-bracket"></i>Import</button>
              <div id="bi-result"></div>` : '<p style="color:#64748b;font-size:13px">Only admins can bulk import.</p>'}
          </div>

          <div class="card card-pad" style="margin-bottom:16px">
            <div class="card-title" style="margin-bottom:10px"><i class="fa-solid fa-circle-info"></i> About VakalatDesk Pro</div>
            <div style="font-size:13px;color:#475569;line-height:1.9">
              <div><b>Version:</b> v${data.version || '1.0.0'}</div>
              <div><b>Team Data:</b> ${data.counts.users} members · ${data.counts.cases} cases · ${data.counts.tasks} tasks · ${data.counts.visits} visits · ${data.counts.activity} logged actions</div>
              <div><b>Storage:</b> local SQLite database — no external hosting needed</div>
            </div>
          </div>
        </div>

        <div>
          <div class="card card-pad" style="margin-bottom:16px;background:linear-gradient(135deg,#1a2542,#111a2e);border:none">
            <div class="card-title" style="color:#fff"><i class="fa-solid fa-heart" style="color:#f5b942"></i> Made With Passion</div>
            <div style="color:#94a3b8;font-size:13px;line-height:2;margin-top:8px">
              <div><i class="fa-brands fa-instagram" style="color:#f5b942"></i> ${UI.esc(data.credits.instagram1)}</div>
              <div><i class="fa-brands fa-instagram" style="color:#f5b942"></i> ${UI.esc(data.credits.instagram2)}</div>
              <div><i class="fa-solid fa-envelope" style="color:#f5b942"></i> ${UI.esc(data.credits.email)}</div>
            </div>
            <div style="color:#64748b;font-size:11.5px;margin-top:10px;border-top:1px solid rgba(148,163,184,.15);padding-top:10px">This credit block is protected and cannot be edited or removed from the tool.</div>
          </div>
          <div class="card card-pad">
            <div class="card-title" style="margin-bottom:10px"><i class="fa-solid fa-shield-halved"></i> Quick Facts</div>
            <div style="font-size:13px;color:#475569;line-height:2">
              <div><i class="fa-solid fa-check" style="color:#16a34a"></i> Every action is logged with member name & time</div>
              <div><i class="fa-solid fa-check" style="color:#16a34a"></i> Realtime updates across all open screens</div>
              <div><i class="fa-solid fa-check" style="color:#16a34a"></i> Printable priority to-do lists</div>
              <div><i class="fa-solid fa-check" style="color:#16a34a"></i> Dept visit plans, officer details & case coverage</div>
              <div><i class="fa-solid fa-check" style="color:#16a34a"></i> Gamified points, levels, streaks & badges</div>
            </div>
          </div>
        </div>
      </div>`;

    el.querySelector('#st-save')?.addEventListener('click', async () => {
      await Api.put('/settings', {
        brand_name: el.querySelector('#st-name').value,
        brand_tagline: el.querySelector('#st-tag').value,
        team_name: el.querySelector('#st-team').value
      });
      UI.Toast.success('Branding saved');
    });
    el.querySelector('#st-export')?.addEventListener('click', async () => {
      const blob = new Blob([JSON.stringify(await Api.get('/export'), null, 2)], { type: 'application/json' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `vakalatdesk-backup-${UI.todayStr()}.json`;
      a.click();
      UI.Toast.success('Backup downloaded');
    });
    el.querySelector('#st-import')?.addEventListener('change', async e => {
      const file = e.target.files[0];
      if (!file) return;
      if (!(await UI.confirmBox('<b>Warning:</b> Importing will <b>replace all current data</b> with the backup contents. Continue?', 'Yes, import & replace'))) { e.target.value = ''; return; }
      try {
        const text = await file.text();
        const parsed = JSON.parse(text);
        await Api.post('/import', parsed);
        UI.Toast.success('Data restored successfully');
        setTimeout(() => location.reload(), 800);
      } catch (err) { UI.Toast.error('Invalid backup file: ' + err.message); }
      e.target.value = '';
    });
    el.querySelector('#bi-tpl')?.addEventListener('click', () => {
      const ent = el.querySelector('#bi-entity').value;
      el.querySelector('#bi-tpl').setAttribute('href', '/api/import/templates/' + ent + '?token=' + encodeURIComponent(Api.token));
    });
    el.querySelector('#bi-file')?.addEventListener('change', async e => {
      const file = e.target.files[0];
      if (!file) return;
      const text = await file.text();
      el.querySelector('#bi-paste').value = text;
      e.target.value = '';
      await this.doImport(el);
    });
    el.querySelector('#bi-go')?.addEventListener('click', () => this.doImport(el));
    el.querySelector('#bi-entity')?.addEventListener('change', () => {
      el.querySelector('#bi-result').innerHTML = '';
    });
  },
  async doImport(el) {
    const csv = el.querySelector('#bi-paste').value.trim();
    const entity = el.querySelector('#bi-entity').value;
    if (!csv) return UI.Toast.error('Paste CSV data or choose a file first');
    const result = el.querySelector('#bi-result');
    result.innerHTML = '<div style="color:#64748b;font-size:12.5px;margin-top:10px"><i class="fa-solid fa-spinner fa-spin"></i> Importing...</div>';
    try {
      const r = await Api.post('/import/csv', { entity, csv });
      result.innerHTML = `<div style="background:#f0fdf4;border:1px solid #bbf7d0;color:#166534;border-radius:8px;padding:10px;font-size:13px;margin-top:10px"><i class="fa-solid fa-circle-check"></i> Imported <b>${r.created}</b> ${entity}.${r.skipped ? ` ${r.skipped} row(s) skipped.` : ''}</div>`;
      UI.Toast.success(`Imported ${r.created} ${entity}`);
      el.querySelector('#bi-paste').value = '';
      Pages.settings.render(document.querySelector('#view'), {});
    } catch (e) {
      result.innerHTML = `<div style="background:#fef2f2;border:1px solid #fecaca;color:#b91c1c;border-radius:8px;padding:10px;font-size:13px;margin-top:10px"><i class="fa-solid fa-circle-xmark"></i> ${UI.esc(e.message)}</div>`;
    }
  }
};
