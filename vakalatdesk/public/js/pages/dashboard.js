'use strict';
Pages.dashboard = {
  charts: [],
  async render(el, params) {
    const d = await Api.get('/dashboard');
    this.destroy();
    const me = Api.me;
    const wk = await Api.get('/leaderboard?period=week');
    const badges = await Api.get('/badges/' + me.id);
    const mineBadges = badges.badges.filter(b => b.achieved);
    const unachieved = badges.badges.find(b => !b.achieved);

    const cards = `
      <div class="card stat-card">
        <div class="stat-ico" style="background:#dbeafe;color:#1d4ed8"><i class="fa-solid fa-list-check"></i></div>
        <div class="stat-val">${d.mine.open}</div>
        <div class="stat-lbl">My Open Tasks</div>
        <div class="stat-trend"><span class="badge ${d.mine.dueToday ? 'pri-urgent' : 'st-todo'}">${d.mine.dueToday} due today</span></div>
      </div>
      <div class="card stat-card">
        <div class="stat-ico" style="background:#fee2e2;color:#dc2626"><i class="fa-solid fa-clock"></i></div>
        <div class="stat-val" style="color:${d.mine.overdue ? '#dc2626' : 'inherit'}">${d.mine.overdue}</div>
        <div class="stat-lbl">My Overdue</div>
        <div class="stat-trend">${d.mine.overdue ? 'Move it up your day!' : 'All clear, no overdue'}</div>
      </div>
      <div class="card stat-card">
        <div class="stat-ico" style="background:#fef3c7;color:#b45309"><i class="fa-solid fa-star"></i></div>
        <div class="stat-val">${d.mine.points}</div>
        <div class="stat-lbl">My Points</div>
        <div class="stat-trend">${badges.stats.streak ? `<i class="fa-solid fa-fire" style="color:#ef4444"></i> ${badges.stats.streak}-day streak` : 'Start a streak today'}</div>
      </div>
      <div class="card stat-card">
        <div class="stat-ico" style="background:#dcfce7;color:#16a34a"><i class="fa-solid fa-briefcase"></i></div>
        <div class="stat-val">${d.team.activeCases}</div>
        <div class="stat-lbl">Active Cases</div>
        <div class="stat-trend"><span class="badge st-done">${d.team.doneWeek} done this week</span></div>
      </div>
      <div class="card stat-card">
        <div class="stat-ico" style="background:#f3e8ff;color:#7e22ce"><i class="fa-solid fa-building-columns"></i></div>
        <div class="stat-val">${d.team.visitsPlanned}</div>
        <div class="stat-lbl">Upcoming Dept Visits</div>
        <div class="stat-trend">${d.upcoming.length ? 'Next: ' + UI.esc(d.upcoming[0].dept_name) : 'No visits planned'}</div>
      </div>
      <div class="card stat-card">
        <div class="stat-ico" style="background:#ffe4e6;color:#e11d48"><i class="fa-solid fa-users"></i></div>
        <div class="stat-val" style="color:${d.team.overdue ? '#dc2626' : 'inherit'}">${d.team.overdue}</div>
        <div class="stat-lbl">Team Overdue Tasks</div>
        <div class="stat-trend">${d.team.open} open team tasks</div>
      </div>`;

    el.innerHTML = `
      <div class="card card-pad" style="margin-bottom:16px;background:linear-gradient(120deg,#111a2e,#1e1b4b);border:none">
        <div style="display:flex;flex-wrap:wrap;gap:16px;align-items:center;justify-content:space-between">
          <div>
            <div style="color:#f5b942;font-weight:800;font-size:20px">Welcome back, ${UI.esc(me.name.split(' ')[0])}</div>
            <div style="color:#94a3b8;font-size:13px;margin-top:3px">${new Date().toLocaleDateString('en-IN', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })} · ${UI.esc(App.meta && App.meta.brand ? (App.meta.brand.tagline || '') : '')}</div>
          </div>
          <div style="display:flex;gap:10px">
            ${mineBadges.slice(0, 3).map(b => `<span class="chip" style="background:rgba(245,185,66,.15);color:#f5b942"><i class="fa-solid ${b.icon}"></i>${UI.esc(b.name)}</span>`).join('')}
            ${unachieved ? `<span class="chip" style="background:rgba(148,163,184,.15);color:#94a3b8"><i class="fa-solid ${unachieved.icon}"></i>Next: ${UI.esc(unachieved.name)}</span>` : '<span class="chip" style="background:rgba(34,197,94,.15);color:#22c55e"><i class="fa-solid fa-trophy"></i>All badges earned!</span>'}
          </div>
        </div>
      </div>

      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(165px,1fr));gap:12px;margin-bottom:18px">${cards}</div>

      <div style="display:grid;grid-template-columns:2fr 1fr;gap:16px;margin-bottom:16px">
        <div class="card card-pad">
          <div class="card-title" style="margin-bottom:12px"><i class="fa-solid fa-bullseye" style="color:#6366f1"></i>My Focus (priority order)</div>
          <div id="dash-focus"></div>
        </div>
        <div class="card card-pad">
          <div class="card-title" style="margin-bottom:12px"><i class="fa-solid fa-building-columns" style="color:#f5b942"></i>Upcoming Dept Visits</div>
          <div id="dash-visits"></div>
        </div>
      </div>

      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(300px,1fr));gap:16px;margin-bottom:16px">
        <div class="card card-pad"><div class="card-title" style="margin-bottom:8px"><i class="fa-solid fa-chart-pie"></i>Tasks by Status</div><canvas id="ch-status" height="170"></canvas></div>
        <div class="card card-pad"><div class="card-title" style="margin-bottom:8px"><i class="fa-solid fa-chart-simple"></i>Completion (last 7 days)</div><canvas id="ch-last7" height="170"></canvas></div>
        <div class="card card-pad"><div class="card-title" style="margin-bottom:8px"><i class="fa-solid fa-gavel"></i>Cases by Status</div><canvas id="ch-cases" height="170"></canvas></div>
      </div>

      <div style="display:grid;grid-template-columns:1.6fr 1fr;gap:16px">
        <div class="card card-pad">
          <div class="card-title" style="margin-bottom:12px"><i class="fa-solid fa-bolt" style="color:#f59e0b"></i>Live Team Activity</div>
          <div id="dash-feed"></div>
        </div>
        <div class="card card-pad">
          <div class="card-title" style="margin-bottom:12px"><i class="fa-solid fa-trophy" style="color:#f5b942"></i>Weekly Leaderboard</div>
          <div id="dash-lb"></div>
          <div style="margin-top:10px;text-align:center"><a href="#/leaderboard" class="btn btn-sm btn-ghost">Full leaderboard <i class="fa-solid fa-arrow-right"></i></a></div>
        </div>
      </div>`;

    const focus = document.getElementById('dash-focus');
    if (!d.myTasks.length) focus.innerHTML = `<div class="empty-state"><i class="fa-solid fa-mug-hot"></i><div>No open tasks. Enjoy the calm — or grab something new!</div></div>`;
    else {
      focus.innerHTML = d.myTasks.map(t => `
        <div class="kanban-card" data-task="${t.id}" style="display:flex;gap:10px;align-items:center">
          <button class="btn btn-xs btn-ghost" data-quickdone="${t.id}" title="Mark Done"><i class="fa-solid fa-check" style="color:#16a34a"></i></button>
          <div style="flex:1;min-width:0">
            <div class="kc-title" style="cursor:pointer" data-task="${t.id}">${UI.esc(t.title)}</div>
            <div style="font-size:11px;color:#94a3b8;margin-top:2px">${UI.priorityBadge(t.priority)} ${t.case_no ? `<span class="chip"><i class="fa-solid fa-folder"></i>${UI.esc(t.case_no)}</span>` : ''} ${UI.checklistProgress(t)}</div>
          </div>
          ${UI.dueBadge(t)}
        </div>`).join('');
      focus.querySelectorAll('[data-quickdone]').forEach(b => b.addEventListener('click', async e => {
        e.stopPropagation();
        try { const r = await Api.post(`/tasks/${b.dataset.quickdone}/status`, { status: 'Done' }); UI.confetti(); UI.Toast.points(`Task completed! +${r.earned} points earned`); this.render(el, params); } catch (err) { UI.Toast.error(err.message); }
      }));
      focus.querySelectorAll('[data-task]').forEach(c => c.addEventListener('click', () => Pages.tasks.openDetail(c.dataset.task)));
    }

    const vis = document.getElementById('dash-visits');
    if (!d.upcoming.length) vis.innerHTML = `<div class="empty-state"><i class="fa-solid fa-calendar-days"></i><div>No upcoming visits</div></div>`;
    else vis.innerHTML = d.upcoming.map(v => `
      <div class="card visit-item ${v.status === 'Completed' ? 'done' : 'planned'}" style="padding:10px 12px;margin-bottom:8px;cursor:pointer" data-visit="${v.id}">
        <div style="font-weight:700;font-size:12.5px">${UI.esc(v.dept_name)}</div>
        <div style="font-size:11.5px;color:#64748b;margin-top:3px"><i class="fa-regular fa-calendar"></i> ${UI.fmtDate(v.visit_date)} · ${v.officer_name ? UI.esc(v.officer_name) : 'Officer TBD'}</div>
        ${UI.statusBadge(v.status)}
      </div>`).join('');
    vis.querySelectorAll('[data-visit]').forEach(c => c.addEventListener('click', () => Pages.visits.openDetail(c.dataset.visit)));

    const feed = document.getElementById('dash-feed');
    feed.innerHTML = d.feed.map(a => `
      <div style="display:flex;gap:10px;padding:8px 0;border-bottom:1px dashed #eef2f7;font-size:12.5px">
        ${a.user_color ? UI.avatar({ name: a.user_name, color: a.user_color }) : '<span class="avatar" style="background:#94a3b8">?</span>'}
        <div style="flex:1"><b>${UI.esc(a.user_name || 'System')}</b> ${UI.esc(a.details || a.action)} <span style="color:#94a3b8;font-size:11px">· ${UI.fmtDateTime(a.created_at)}</span></div>
      </div>`).join('');

    const lb = document.getElementById('dash-lb');
    if (!wk.rows.length) lb.innerHTML = `<div class="empty-state"><i class="fa-solid fa-chart-line"></i><div>No points yet this week</div></div>`;
    else lb.innerHTML = wk.rows.map((r, i) => `
      <div class="leader-row ${r.id === me.id ? 'me' : ''}" style="padding:8px 10px;margin-bottom:6px">
        <div style="width:22px;font-weight:800;color:${i === 0 ? '#f5b942' : i === 1 ? '#94a3b8' : i === 2 ? '#d97706' : '#cbd5e1'}" class="no-print">#${r.rank}</div>
        ${UI.avatar(r)}
        <div style="flex:1;font-weight:600;font-size:13px">${UI.esc(r.name)} ${r.id === me.id ? '<span class="badge st-inprogress">you</span>' : ''}</div>
        <div style="font-weight:800;color:#b45309;font-size:13px">${r.pts} pts</div>
      </div>`).join('');

    this.charts.push(new Chart(document.getElementById('ch-status'), {
      type: 'doughnut',
      data: { labels: d.charts.statusDist.map(x => x.status), datasets: [{ data: d.charts.statusDist.map(x => x.c), backgroundColor: ['#94a3b8', '#3b82f6', '#a855f7', '#22c55e'] }] },
      options: { plugins: { legend: { position: 'bottom', labels: { boxWidth: 10, font: { size: 10 } } } } }
    }));
    this.charts.push(new Chart(document.getElementById('ch-last7'), {
      type: 'line',
      data: { labels: d.charts.last7.map(x => x.date.slice(5)), datasets: [{ label: 'Tasks done', data: d.charts.last7.map(x => x.count), borderColor: '#f59e0b', backgroundColor: 'rgba(245,185,66,.15)', fill: true, tension: .4, pointBackgroundColor: '#f59e0b' }] },
      options: { plugins: { legend: { display: false } }, scales: { y: { beginAtZero: true, ticks: { stepSize: 1 } } } }
    }));
    this.charts.push(new Chart(document.getElementById('ch-cases'), {
      type: 'pie',
      data: { labels: d.charts.caseStatusDist.map(x => x.status), datasets: [{ data: d.charts.caseStatusDist.map(x => x.c), backgroundColor: ['#ef4444', '#3b82f6', '#f59e0b', '#a855f7', '#22c55e', '#14b8a6', '#ec4899', '#f97316', '#64748b'] }] },
      options: { plugins: { legend: { position: 'bottom', labels: { boxWidth: 10, font: { size: 10 } } } } }
    }));
  },
  destroy() {
    this.charts.forEach(c => c.destroy());
    this.charts = [];
  }
};
