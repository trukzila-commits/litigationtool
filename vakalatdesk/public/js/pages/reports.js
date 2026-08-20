'use strict';
Pages.reports = {
  charts: [],
  async render(el, params) {
    this.charts.forEach(c => c.destroy());
    this.charts = [];
    const tab = params && params.tab ? params.tab : 'tasks';
    const tasks = await Api.get('/reports/tasks');
    const cases = await Api.get('/reports/cases');
    const visits = await Api.get('/reports/visits');
    const aging = tab === 'aging' ? await Api.get('/reports/aging') : null;
    el.innerHTML = `
      <div style="display:flex;align-items:center;gap:12px;margin-bottom:16px;flex-wrap:wrap">
        <h2 style="margin:0;font-size:18px"><i class="fa-solid fa-chart-column" style="color:#6366f1"></i> Reports & Analytics</h2>
        <div class="tabbar" style="margin:0;border:none">
          <div class="tab ${tab === 'tasks' ? 'active' : ''}" data-tab="tasks"><i class="fa-solid fa-list-check"></i> Task Performance</div>
          <div class="tab ${tab === 'cases' ? 'active' : ''}" data-tab="cases"><i class="fa-solid fa-gavel"></i> Case Overview</div>
          <div class="tab ${tab === 'visits' ? 'active' : ''}" data-tab="visits"><i class="fa-solid fa-building-columns"></i> Dept Visits</div>
          <div class="tab ${tab === 'aging' ? 'active' : ''}" data-tab="aging"><i class="fa-solid fa-hourglass-half"></i> Work Aging</div>
        </div>
        <div style="flex:1"></div>
        <button class="btn btn-ghost" id="rep-print"><i class="fa-solid fa-print"></i>Print Report</button>
      </div>
      <div id="rep-body"></div>`;
    el.querySelectorAll('[data-tab]').forEach(t => t.addEventListener('click', () => location.hash = '#/reports/' + t.dataset.tab));
    el.querySelector('#rep-print').addEventListener('click', () => {
      const area = document.getElementById('rep-body').cloneNode(true);
      area.querySelectorAll('canvas').forEach(c => c.remove());
      UI.exportPdf(area);
    });

    const body = el.querySelector('#rep-body');
    if (tab === 'tasks') {
      body.innerHTML = `
        <div class="card card-pad" style="margin-bottom:16px">
          <div class="card-title" style="margin-bottom:12px"><i class="fa-solid fa-users"></i> Member Performance</div>
          <table class="table"><thead><tr><th>Member</th><th>Assigned</th><th>Completed</th><th>Completion Rate</th><th>On-Time</th><th>On-Time Rate</th><th>Points</th></tr></thead>
          <tbody>${tasks.users.map(u => `<tr>
            <td>${UI.avatar(u)} <b>${UI.esc(u.name)}</b></td>
            <td>${u.assigned}</td><td>${u.completed}</td>
            <td>${UI.progressBar(u.rate)} <small style="color:#94a3b8">${u.rate}%</small></td>
            <td>${u.onTime}</td>
            <td>${UI.progressBar(u.onTimeRate)} <small style="color:#94a3b8">${u.onTimeRate}%</small></td>
            <td style="color:#b45309;font-weight:800">${u.points}</td>
          </tr>`).join('')}</tbody></table>
        </div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:16px">
          <div class="card card-pad"><div class="card-title" style="margin-bottom:8px">Tasks by Category</div><canvas id="rp-cat" height="220"></canvas></div>
          <div class="card card-pad"><div class="card-title" style="margin-bottom:8px">Tasks by Priority</div><canvas id="rp-pri" height="220"></canvas></div>
        </div>`;
      this.charts.push(new Chart(document.getElementById('rp-cat'), { type: 'bar', data: { labels: tasks.byCat.map(x => x.category), datasets: [{ label: 'Tasks', data: tasks.byCat.map(x => x.c), backgroundColor: '#6366f1', borderRadius: 6 }] }, options: { plugins: { legend: { display: false } }, scales: { y: { beginAtZero: true, ticks: { stepSize: 1 } } } } }));
      this.charts.push(new Chart(document.getElementById('rp-pri'), { type: 'bar', data: { labels: tasks.byPriority.map(x => x.priority), datasets: [{ label: 'Tasks', data: tasks.byPriority.map(x => x.c), backgroundColor: ['#22c55e', '#f59e0b', '#f97316', '#ef4444'], borderRadius: 6 }] }, options: { plugins: { legend: { display: false } }, scales: { y: { beginAtZero: true, ticks: { stepSize: 1 } } } } }));
    } else if (tab === 'cases') {
      body.innerHTML = `
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:16px;margin-bottom:16px">
          <div class="card card-pad"><div class="card-title" style="margin-bottom:8px">Cases by Status</div><canvas id="rp-cstatus" height="230"></canvas></div>
          <div class="card card-pad"><div class="card-title" style="margin-bottom:8px">Cases by Type</div><canvas id="rp-ctype" height="230"></canvas></div>
        </div>
        <div class="card card-pad">
          <div class="card-title" style="margin-bottom:10px">Cases by Assignee</div>
          <table class="table"><tbody>${cases.byAssignee.map(a => `<tr><td style="width:200px"><b>${UI.esc(a.name)}</b></td><td>${UI.progressBar((a.c / Math.max(1, cases.byAssignee[0].c)) * 100)}</td><td style="width:50px"><b>${a.c}</b></td></tr>`).join('')}</tbody></table>
        </div>`;
      this.charts.push(new Chart(document.getElementById('rp-cstatus'), { type: 'pie', data: { labels: cases.byStatus.map(x => x.status), datasets: [{ data: cases.byStatus.map(x => x.c), backgroundColor: ['#ef4444', '#3b82f6', '#f59e0b', '#a855f7', '#22c55e', '#14b8a6', '#ec4899', '#f97316', '#64748b'] }] }, options: { plugins: { legend: { position: 'bottom', labels: { boxWidth: 10, font: { size: 10 } } } } } }));
      this.charts.push(new Chart(document.getElementById('rp-ctype'), { type: 'doughnut', data: { labels: cases.byType.map(x => x.case_type), datasets: [{ data: cases.byType.map(x => x.c), backgroundColor: ['#6366f1', '#f59e0b', '#10b981'] }] }, options: { plugins: { legend: { position: 'bottom', labels: { boxWidth: 10, font: { size: 10 } } } } } }));
    } else if (tab === 'visits') {
      body.innerHTML = `
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:16px;margin-bottom:16px">
          <div class="card card-pad"><div class="card-title" style="margin-bottom:8px">Visits by Status</div><canvas id="rp-vstatus" height="230"></canvas></div>
          <div class="card card-pad"><div class="card-title" style="margin-bottom:8px">Visits by Department</div><canvas id="rp-vdept" height="230"></canvas></div>
        </div>
        <div class="card card-pad">
          <div class="card-title" style="margin-bottom:10px">Visits per Team Member</div>
          <table class="table"><tbody>${visits.perMember.map(m => `<tr><td style="width:200px">${UI.avatar(m)} <b>${UI.esc(m.name)}</b></td><td>${UI.progressBar((m.c / Math.max(1, visits.perMember[0].c)) * 100)}</td><td style="width:50px"><b>${m.c}</b></td></tr>`).join('') || '<tr><td>No visits recorded</td></tr>'}</tbody></table>
        </div>`;
      this.charts.push(new Chart(document.getElementById('rp-vstatus'), { type: 'pie', data: { labels: visits.byStatus.map(x => x.status), datasets: [{ data: visits.byStatus.map(x => x.c), backgroundColor: ['#6366f1', '#f59e0b', '#22c55e', '#ef4444'] }] }, options: { plugins: { legend: { position: 'bottom', labels: { boxWidth: 10, font: { size: 10 } } } } } }));
      this.charts.push(new Chart(document.getElementById('rp-vdept'), { type: 'bar', data: { labels: visits.byDept.map(x => x.dept_name), datasets: [{ label: 'Visits', data: visits.byDept.map(x => x.c), backgroundColor: '#f59e0b', borderRadius: 6 }] }, options: { plugins: { legend: { display: false } }, indexAxis: 'y', scales: { x: { beginAtZero: true, ticks: { stepSize: 1 } } } } }));
    } else if (tab === 'aging') {
      const byAssignee = aging.byAssignee.slice().sort((a, b) => b.open - a.open);
      body.innerHTML = `
        <div class="card card-pad" style="margin-bottom:16px">
          <div class="card-title" style="margin-bottom:12px"><i class="fa-solid fa-hourglass-half"></i> Work Aging — Buckets</div>
          <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:12px">
            ${aging.byBucket.map(b => `<div class="card stat-card" style="border:1px solid ${b.count ? '#fca5a5' : 'var(--line)'}">
              <div class="stat-val" style="color:${b.count ? '#dc2626' : 'inherit'};font-size:24px">${b.count}</div>
              <div class="stat-lbl">${b.label}</div>
            </div>`).join('')}
          </div>
        </div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:16px;margin-bottom:16px">
          <div class="card card-pad">
            <div class="card-title" style="margin-bottom:10px"><i class="fa-solid fa-users"></i> Open Work by Assignee</div>
            <table class="table"><tbody>${byAssignee.map(a => `<tr><td style="width:180px"><b>${UI.esc(a.name)}</b></td><td>${UI.progressBar(Math.min(100, (a.open / Math.max(1, byAssignee[0].open)) * 100))}</td><td style="width:60px"><b>${a.open}</b> open</td><td style="width:80px"><span class="badge ${a.overdue ? 'pri-urgent' : 'st-todo'}">${a.overdue} overdue</span></td></tr>`).join('') || '<tr><td>No open work</td></tr>'}</tbody></table>
          </div>
          <div class="card card-pad">
            <div class="card-title" style="margin-bottom:10px"><i class="fa-solid fa-triangle-exclamation"></i> Oldest Open Work</div>
            <table class="table"><thead><tr><th>Task</th><th>Age</th><th>Assigned</th></tr></thead><tbody>
              ${aging.oldest.map(t => `<tr style="cursor:pointer" data-otask="${t.id}"><td><b style="font-size:12.5px">${UI.esc(t.title)}</b>${t.case_no ? `<div style="font-size:10.5px;color:#94a3b8">${UI.esc(t.case_no)}</div>` : ''}</td><td><span class="badge pri-urgent">${Math.round((new Date() - new Date(t.allotted_date || t.created_at.slice(0,10))) / 86400000)} days</span></td><td style="font-size:12px">${UI.esc(t.assignee_name || 'Unassigned')}</td></tr>`).join('') || '<tr><td>No open tasks</td></tr>'}</tbody></table>
          </div>
        </div>
        <div class="card card-pad">
          <div class="card-title" style="margin-bottom:10px"><i class="fa-solid fa-list-check"></i> Open Tasks by Age Bucket</div>
          <div id="rp-aging-list"></div>
        </div>`;
      const ageOf = t => Math.max(0, Math.round((new Date() - new Date(t.allotted_date || t.created_at.slice(0, 10))) / 86400000));
      const listEl = body.querySelector('#rp-aging-list');
      const expanded = [];
      listEl.innerHTML = aging.byBucket.map((b, bi) => b.tasks.length ? `
        <div style="margin-bottom:8px">
          <button class="btn btn-xs btn-ghost" data-expand="${bi}" style="width:100%;justify-content:space-between">
            <span><b>${UI.esc(b.label)}</b> — ${b.tasks.length} task(s)</span><i class="fa-solid fa-chevron-${expanded.includes(bi) ? 'up' : 'down'}"></i>
          </button>
          <div id="aging-${bi}" style="display:${expanded.includes(bi) ? 'block' : 'none'}">
            <table class="table"><thead><tr><th>Task</th><th>Allotted</th><th>Due</th><th>Priority</th><th>Status</th><th>Assigned</th><th>Age</th></tr></thead><tbody>
            ${b.tasks.map(t => `<tr style="cursor:pointer" data-otask="${t.id}"><td><b>${UI.esc(t.title)}</b>${t.case_no ? `<div style="font-size:10.5px;color:#94a3b8">${UI.esc(t.case_no)}</div>` : ''}</td><td style="white-space:nowrap">${UI.fmtDate(t.allotted_date)}</td><td style="white-space:nowrap">${UI.fmtDate(t.due_date)}</td><td>${UI.priorityBadge(t.priority)}</td><td>${UI.statusBadge(t.status)}</td><td style="font-size:12px">${UI.esc(t.assignee_name || 'Unassigned')}</td><td><span class="badge pri-urgent">${ageOf(t)}d</span></td></tr>`).join('')}
            </tbody></table>
          </div>
        </div>` : '').join('') || '<div class="n-empty">No open work.</div>';
      body.querySelectorAll('[data-expand]').forEach(btn => btn.addEventListener('click', () => {
        const i = btn.dataset.expand;
        const el2 = body.querySelector('#aging-' + i);
        const show = el2.style.display === 'none';
        el2.style.display = show ? 'block' : 'none';
        btn.querySelector('i').className = 'fa-solid fa-chevron-' + (show ? 'up' : 'down');
      }));
      body.querySelectorAll('[data-otask]').forEach(r => r.addEventListener('click', () => Pages.tasks.openDetail(r.dataset.otask)));
    }
  }
};
