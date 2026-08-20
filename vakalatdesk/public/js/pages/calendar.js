'use strict';
Pages.calendar = {
  state: { month: null },
  async render(el, params) {
    const now = new Date();
    let m = this.state.month;
    if (params && params.month && /^\d{4}-\d{2}$/.test(params.month)) m = params.month;
    if (!m) m = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
    this.state.month = m;
    const [y, mo] = m.split('-').map(Number);
    const d = await Api.get('/calendar?month=' + m);

    const tasksByDay = {}, visitsByDay = {}, hearingsByDay = {};
    for (const t of d.tasks) {
      for (const key of [t.due_date, t.allotted_date]) {
        if (key && key.startsWith(m)) (tasksByDay[key] = tasksByDay[key] || []).push(t);
      }
    }
    for (const v of d.visits) if (v.visit_date) (visitsByDay[v.visit_date] = visitsByDay[v.visit_date] || []).push(v);
    for (const h of d.hearings) if (h.hearing_date) (hearingsByDay[h.hearing_date] = hearingsByDay[h.hearing_date] || []).push(h);

    const first = new Date(y, mo - 1, 1);
    const startPad = first.getDay();
    const daysInMonth = new Date(y, mo, 0).getDate();
    const today = UI.todayStr();
    const monthName = first.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' });
    const prev = new Date(y, mo - 2, 1), next = new Date(y, mo, 1);
    const prevS = `${prev.getFullYear()}-${String(prev.getMonth() + 1).padStart(2, '0')}`;
    const nextS = `${next.getFullYear()}-${String(next.getMonth() + 1).padStart(2, '0')}`;

    let cells = '';
    for (let i = 0; i < startPad; i++) cells += `<div class="cal-cell cal-blank"></div>`;
    for (let day = 1; day <= daysInMonth; day++) {
      const ds = `${m}-${String(day).padStart(2, '0')}`;
      const tasks = tasksByDay[ds] || [];
      const visits = visitsByDay[ds] || [];
      const hearings = hearingsByDay[ds] || [];
      const isToday = ds === today;
      const dueTasks = tasks.filter(t => t.due_date === ds && t.status !== 'Done');
      const doneTasks = tasks.filter(t => t.status === 'Done');
      cells += `<div class="cal-cell ${isToday ? 'cal-today' : ''} ${(dueTasks.length || visits.length || hearings.length) ? 'has-events' : ''}" data-day="${ds}">
        <div class="cal-daynum">${day}</div>
        <div class="cal-events">
          ${hearings.map(h => `<div class="cal-ev cal-hearing" data-hearing="${h.id}" title="Hearing: ${UI.esc(h.case_no || '')} — ${UI.esc(h.purpose || 'Hearing')}"><i class="fa-solid fa-gavel"></i>${UI.esc(h.case_no || 'Hearing')}${h.before_officer ? ' · ' + UI.esc(h.before_officer) : ''}</div>`).join('')}
          ${visits.map(v => `<div class="cal-ev cal-visit" data-visit="${v.id}" title="Visit: ${UI.esc(v.dept_name)}"><i class="fa-solid fa-building-columns"></i>${UI.esc(v.dept_name)}${v.officer_name ? ' · ' + UI.esc(v.officer_name) : ''}</div>`).join('')}
          ${dueTasks.map(t => `<div class="cal-ev ${t.status === 'Done' ? 'cal-done' : ''}" data-task="${t.id}" title="Task: ${UI.esc(t.title)}"><i class="fa-solid ${t.status === 'Done' ? 'fa-circle-check' : 'fa-list-check'}"></i>${UI.esc(t.title)}${t.assignee_name ? ' · ' + UI.esc(t.assignee_name) : ''}</div>`).join('')}
          ${doneTasks.length ? `<div class="cal-ev cal-done" title="${doneTasks.length} completed task(s)"><i class="fa-solid fa-check"></i>${doneTasks.length} completed</div>` : ''}
        </div>
      </div>`;
    }

    const statBox = (label, count, icon, cls) => `<div class="card stat-card cal-stat"><div class="stat-ico" style="background:${cls.bg};color:${cls.fg}"><i class="fa-solid ${icon}"></i></div><div class="stat-val">${count}</div><div class="stat-lbl">${label}</div></div>`;

    el.innerHTML = `
      <div class="card" style="margin-bottom:16px">
        <div class="filters-bar">
          <button class="btn btn-ghost btn-sm" data-nav-cal="${prevS}"><i class="fa-solid fa-chevron-left"></i></button>
          <h2 style="margin:0;font-size:17px;min-width:210px;text-align:center">${monthName}</h2>
          <button class="btn btn-ghost btn-sm" data-nav-cal="${nextS}"><i class="fa-solid fa-chevron-right"></i></button>
          <button class="btn btn-ghost btn-sm" id="cal-today"><i class="fa-solid fa-location-crosshairs"></i>Today</button>
          <div style="flex:1"></div>
          <span class="chip"><i class="fa-solid fa-building-columns" style="color:#6366f1"></i> Visit</span>
          <span class="chip"><i class="fa-solid fa-gavel" style="color:#7e22ce"></i> Hearing</span>
          <span class="chip"><i class="fa-solid fa-list-check" style="color:#f59e0b"></i> Due task</span>
          <span class="chip" style="color:#16a34a"><i class="fa-solid fa-circle-check"></i> Completed</span>
        </div>
      </div>
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:12px;margin-bottom:16px">
        ${statBox('Visits this month', d.visits.length, 'fa-building-columns', { bg: '#e0e7ff', fg: '#4338ca' })}
        ${statBox('Hearings', d.hearings.length, 'fa-gavel', { bg: '#f3e8ff', fg: '#7e22ce' })}
        ${statBox('Tasks due', d.tasks.filter(t => t.due_date && t.due_date.startsWith(m) && t.status !== 'Done').length, 'fa-list-check', { bg: '#fef3c7', fg: '#b45309' })}
        ${statBox('Completed', d.tasks.filter(t => t.status === 'Done').length, 'fa-circle-check', { bg: '#dcfce7', fg: '#15803d' })}
        ${statBox('Overdue', d.tasks.filter(t => t.due_date && t.due_date.startsWith(m) && t.due_date < today && t.status !== 'Done').length, 'fa-clock', { bg: '#fee2e2', fg: '#dc2626' })}
      </div>
      <div class="card" style="overflow:hidden">
        <div class="cal-grid">
          ${['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map(dow => `<div class="cal-dow">${dow}</div>`).join('')}
          ${cells}
        </div>
      </div>`;

    el.querySelectorAll('[data-nav-cal]').forEach(b => b.addEventListener('click', () => location.hash = '#/calendar/' + b.dataset.navCal));
    el.querySelector('#cal-today').addEventListener('click', () => location.hash = '#/calendar');
    el.querySelectorAll('[data-task]').forEach(c => c.addEventListener('click', (e) => { e.stopPropagation(); Pages.tasks.openDetail(c.dataset.task); }));
    el.querySelectorAll('[data-visit]').forEach(c => c.addEventListener('click', (e) => { e.stopPropagation(); Pages.visits.openDetail(c.dataset.visit); }));
    el.querySelectorAll('[data-day]').forEach(cell => {
      cell.addEventListener('click', (e) => {
        if (e.target.closest('.cal-ev')) return;
        const day = cell.dataset.day;
        const due = (tasksByDay[day] || []).filter(t => t.due_date === day && t.status !== 'Done');
        if (!due.length) return UI.Toast.info('No due tasks on ' + UI.fmtDate(day));
        const open = UI.openModal({
          title: 'Tasks due on ' + UI.fmtDate(day), icon: 'fa-list-check',
          body: due.map(t => `<div class="kanban-card" style="display:flex;gap:10px;align-items:center" data-dtask="${t.id}">
            <div style="flex:1"><b>${UI.esc(t.title)}</b>${t.case_no ? `<div style="font-size:11px;color:#94a3b8">${UI.esc(t.case_no)}</div>` : ''}</div>
            ${UI.priorityBadge(t.priority)}
          </div>`).join(''),
          foot: `<button class="btn btn-ghost" data-close>Close</button>`
        });
        open.querySelectorAll('[data-dtask]').forEach(x => x.addEventListener('click', () => { UI.closeModal(); Pages.tasks.openDetail(x.dataset.dtask); }));
      });
    });
  }
};
