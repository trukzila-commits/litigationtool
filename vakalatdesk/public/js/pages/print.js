'use strict';
Pages.print = {
  async render(el, params) {
    const q = new URLSearchParams((params && params.q) || '');
    const users = (await Api.get('/users')).users;
    const meta = await Api.get('/meta');
    const assigneeName = users.find(u => u.id == q.get('assignee'))?.name || 'All Team Members';
    const minPri = q.get('priority') || '';
    const dueTo = q.get('due_to') || '';
    const status = q.get('status') || '';
    const sp = new URLSearchParams();
    if (q.get('assignee')) sp.set('assignee', q.get('assignee'));
    if (q.get('due_to')) sp.set('due_to', q.get('due_to'));
    if (q.get('status')) sp.set('status', q.get('status'));
    const data = await Api.get('/tasks?' + sp.toString());
    let tasks = data.tasks.filter(t => t.status !== 'Done');
    if (minPri === 'Urgent') tasks = tasks.filter(t => t.priority === 'Urgent');
    else if (minPri === 'High') tasks = tasks.filter(t => ['Urgent', 'High'].includes(t.priority));
    else if (minPri === 'Medium') tasks = tasks.filter(t => ['Urgent', 'High', 'Medium'].includes(t.priority));
    if (status) tasks = tasks.filter(t => t.status === status);

    const prioOrder = { Urgent: 0, High: 1, Medium: 2, Low: 3 };
    tasks.sort((a, b) => (prioOrder[a.priority] - prioOrder[b.priority]) || ((a.due_date || '9999') < (b.due_date || '9999') ? -1 : 1));

    const head = `
      <div style="display:flex;align-items:center;gap:12px;margin-bottom:8px">
        <div style="width:44px;height:44px;border-radius:12px;background:linear-gradient(135deg,#f5b942,#d97706);display:flex;align-items:center;justify-content:center;font-weight:900;color:#1a1a1a;font-size:18px">V</div>
        <div>
          <div style="font-weight:900;font-size:19px">${UI.esc(meta.brand.name)}</div>
          <div style="font-size:12px;color:#64748b">Priority To-Do Sheet · ${UI.esc(assigneeName)} · ${new Date().toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}</div>
        </div>
      </div>`;

    el.innerHTML = `
      <div class="no-print" style="margin-bottom:14px;display:flex;align-items:center;gap:10px;flex-wrap:wrap">
        <a href="#/tasks" class="btn btn-ghost"><i class="fa-solid fa-arrow-left"></i>Back to Tasks</a>
        <div style="flex:1"></div>
        <button class="btn btn-brand" id="pr-print"><i class="fa-solid fa-print"></i>Print / Save PDF</button>
      </div>
      <div class="card card-pad" style="background:#fff;border:1px solid #e2e8f0">
        ${head}
        <hr style="border:none;border-top:2px solid #1e293b;margin:10px 0">
        ${[['Urgent', 'pri-urgent'], ['High', 'pri-high'], ['Medium', 'pri-medium'], ['Low', 'pri-low']].map(([pri, cls]) => {
          const grp = tasks.filter(t => t.priority === pri);
          if (!grp.length) return '';
          return `<div style="margin:14px 0">
            <div style="font-size:12px;font-weight:800;text-transform:uppercase;letter-spacing:1px;color:${pri === 'Urgent' ? '#b91c1c' : '#334155'};border-bottom:1px solid #e2e8f0;padding-bottom:4px;margin-bottom:6px"><span class="badge ${cls}">${pri} Priority</span> <span style="font-weight:600">(${grp.length})</span></div>
            <table class="table"><thead><tr><th style="width:34px">#</th><th>Task</th><th>Case</th><th>Allotted</th><th>Due Date</th><th>Assigned To</th><th style="width:52px">Done</th><th style="width:150px">Remarks</th></tr></thead>
            <tbody>${grp.map((t, i) => `<tr>
              <td>${i + 1}</td>
              <td><b>${UI.esc(t.title)}</b>${t.description ? `<br><small style="color:#94a3b8">${UI.esc(t.description.slice(0, 120))}</small>` : ''}${t.category ? ` <span class="chip" style="font-size:10px">${UI.esc(t.category)}</span>` : ''}</td>
              <td>${t.case_no ? UI.esc(t.case_no) : '—'}</td>
              <td style="white-space:nowrap">${UI.fmtDate(t.allotted_date)}</td>
              <td style="white-space:nowrap"><b>${UI.fmtDate(t.due_date)}</b>${t.due_date && t.due_date < UI.todayStr() ? ' <span class="badge st-blocked">overdue</span>' : ''}</td>
              <td>${t.assignee_name ? UI.esc(t.assignee_name) : '—'}</td>
              <td style="text-align:center"><span style="display:inline-block;width:16px;height:16px;border:1.5px solid #94a3b8;border-radius:4px"></span></td>
              <td></td>
            </tr>`).join('')}</tbody></table>
          </div>`;
        }).join('')}
        ${tasks.length ? '' : '<div class="empty-state"><i class="fa-solid fa-clipboard-check"></i><div>No open tasks match these options.</div></div>'}
        <div style="margin-top:26px;display:flex;justify-content:space-between;gap:30px">
          <div><div style="border-top:1.5px solid #334155;padding-top:4px;font-size:11px;color:#64748b">Prepared by</div></div>
          <div><div style="border-top:1.5px solid #334155;padding-top:4px;font-size:11px;color:#64748b">Reviewed / Approved by</div></div>
        </div>
        <div style="margin-top:22px;border-top:1px dashed #e2e8f0;padding-top:10px;font-size:10.5px;color:#94a3b8;text-align:center">
          ${UI.esc(meta.brand.name)} · Crafted & built by Dheeraj Bafna · @dheeraj.bafna @dheerajmethod · ${UI.esc(meta.credits.email)}
        </div>
      </div>`;

    el.querySelector('#pr-print').addEventListener('click', () => window.print());
  }
};

Pages.printVisit = {
  async render(el, params) {
    const id = params && params.id;
    if (!id) { el.innerHTML = `<div class="card"><div class="empty-state"><i class="fa-solid fa-circle-xmark"></i><div>No visit selected.</div></div></div>`; return; }
    const v = await Api.get('/visits/' + id);
    const meta = await Api.get('/meta');
    const prioOrder = { Covered: 0, 'Partially Covered': 1, Pending: 2 };
    const cases = v.cases.slice().sort((a, b) => (prioOrder[a.status] - prioOrder[b.status]) || (a.case_no < b.case_no ? -1 : 1));
    const steps = (v.plan_of_action || '').split('\n').map(s => s.trim()).filter(Boolean);

    el.innerHTML = `
      <div class="no-print" style="margin-bottom:14px;display:flex;align-items:center;gap:10px;flex-wrap:wrap">
        <a href="#/visits" class="btn btn-ghost"><i class="fa-solid fa-arrow-left"></i>Back to Visits</a>
        <div style="flex:1"></div>
        <button class="btn btn-brand" id="pv-print"><i class="fa-solid fa-print"></i>Print / Save PDF</button>
      </div>
      <div class="card card-pad" style="background:#fff;border:1px solid #e2e8f0">
        <div style="display:flex;align-items:center;gap:12px;margin-bottom:8px">
          <div style="width:44px;height:44px;border-radius:12px;background:linear-gradient(135deg,#f5b942,#d97706);display:flex;align-items:center;justify-content:center;font-weight:900;color:#1a1a1a;font-size:18px">V</div>
          <div>
            <div style="font-weight:900;font-size:19px">${UI.esc(meta.brand.name)}</div>
            <div style="font-size:12px;color:#64748b">Department Visit · Plan & Coverage Sheet</div>
          </div>
        </div>
        <hr style="border:none;border-top:2px solid #1e293b;margin:10px 0">

        <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px 30px;font-size:13px;margin-bottom:14px">
          <div><b style="font-size:10.5px;color:#64748b;text-transform:uppercase;letter-spacing:.6px;display:block">Department / Office</b><span style="font-weight:700">${UI.esc(v.dept_name)}</span></div>
          <div><b style="font-size:10.5px;color:#64748b;text-transform:uppercase;letter-spacing:.6px;display:block">Visit Date</b><span style="font-weight:700">${UI.fmtDate(v.visit_date)}</span></div>
          <div><b style="font-size:10.5px;color:#64748b;text-transform:uppercase;letter-spacing:.6px;display:block">Officer Name</b><span style="font-weight:700">${UI.esc(v.officer_name || '—')}</span></div>
          <div><b style="font-size:10.5px;color:#64748b;text-transform:uppercase;letter-spacing:.6px;display:block">Officer Post</b><span style="font-weight:700">${UI.esc(v.officer_post || '—')}</span></div>
          <div style="grid-column:1/-1"><b style="font-size:10.5px;color:#64748b;text-transform:uppercase;letter-spacing:.6px;display:block">Purpose of Visit</b><span>${UI.esc(v.purpose || '—')}</span></div>
          <div style="grid-column:1/-1"><b style="font-size:10.5px;color:#64748b;text-transform:uppercase;letter-spacing:.6px;display:block">Team Members Attending</b><span>${v.members.map(m => m.name).join(', ') || '—'}</span></div>
        </div>

        <div style="margin:14px 0">
          <div style="font-size:12px;font-weight:800;text-transform:uppercase;letter-spacing:1px;color:#334155;border-bottom:1px solid #e2e8f0;padding-bottom:4px;margin-bottom:8px">Plan of Action</div>
          ${steps.length ? `<ol style="margin:0;padding-left:22px;font-size:13px;line-height:1.9">${steps.map(s => `<li>${UI.esc(s)}</li>`).join('')}</ol>` : '<div style="color:#94a3b8;font-size:12.5px">No plan of action recorded.</div>'}
        </div>

        ${(v.steps && v.steps.length) ? `<div style="margin:14px 0">
          <div style="font-size:12px;font-weight:800;text-transform:uppercase;letter-spacing:1px;color:#334155;border-bottom:1px solid #e2e8f0;padding-bottom:4px;margin-bottom:8px">Plan of Action Checklist (${v.steps.filter(s => s.done).length}/${v.steps.length} done)</div>
          <table class="table"><thead><tr><th style="width:34px">#</th><th>Step</th><th style="width:52px">Done</th><th style="width:170px">Remarks</th></tr></thead><tbody>
          ${v.steps.map((s, i) => `<tr><td>${i + 1}</td><td><b>${UI.esc(s.step)}</b></td><td style="text-align:center"><span style="display:inline-block;width:16px;height:16px;border:1.5px solid #94a3b8;border-radius:4px"></span></td><td></td></tr>`).join('')}
          </tbody></table>
        </div>` : ''}

        <div style="margin:14px 0">
          <div style="font-size:12px;font-weight:800;text-transform:uppercase;letter-spacing:1px;color:#334155;border-bottom:1px solid #e2e8f0;padding-bottom:4px;margin-bottom:8px">Casewise Coverage (${v.cases.filter(c => c.status === 'Covered').length}/${v.cases.length} covered)</div>
          <table class="table">
            <thead><tr><th style="width:34px">#</th><th>Case No</th><th>Case / Client</th><th>Status</th><th>Coverage Notes (what was discussed / submitted)</th><th>Outcome / Next Step</th></tr></thead>
            <tbody>${cases.map((c, i) => `<tr>
              <td>${i + 1}</td>
              <td><b>${UI.esc(c.case_no)}</b></td>
              <td>${UI.esc(c.case_title || '')}${c.client_name ? `<br><small style="color:#94a3b8">${UI.esc(c.client_name)}</small>` : ''}</td>
              <td><b>${UI.esc(c.status)}</b></td>
              <td>${UI.esc(c.coverage || '')}</td>
              <td>${UI.esc(c.outcome || '')}</td>
            </tr>`).join('') || '<tr><td colspan="6" style="color:#94a3b8">No cases linked yet.</td></tr>'}</tbody>
          </table>
        </div>

        ${v.remarks ? `<div style="margin:14px 0">
          <div style="font-size:12px;font-weight:800;text-transform:uppercase;letter-spacing:1px;color:#334155;border-bottom:1px solid #e2e8f0;padding-bottom:4px;margin-bottom:8px">Remarks</div>
          <div style="font-size:13px;white-space:pre-line">${UI.esc(v.remarks)}</div>
        </div>` : ''}

        <div style="margin-top:26px;display:flex;justify-content:space-between;gap:30px">
          <div><div style="border-top:1.5px solid #334155;padding-top:4px;font-size:11px;color:#64748b">Prepared by</div></div>
          <div><div style="border-top:1.5px solid #334155;padding-top:4px;font-size:11px;color:#64748b">Officer Signature</div></div>
        </div>
        <div style="margin-top:22px;border-top:1px dashed #e2e8f0;padding-top:10px;font-size:10.5px;color:#94a3b8;text-align:center">
          ${UI.esc(meta.brand.name)} · Crafted & built by Dheeraj Bafna · @dheeraj.bafna @dheerajmethod · ${UI.esc(meta.credits.email)}
        </div>
      </div>`;
    el.querySelector('#pv-print').addEventListener('click', () => window.print());
  }
};
