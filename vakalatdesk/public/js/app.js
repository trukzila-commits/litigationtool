'use strict';
const App = {
  meta: null,
  async init() {
    try { this.meta = await Api.get('/meta'); } catch (e) { this.meta = { brand: { name: 'VakalatDesk Pro', tagline: '' } }; }
    document.title = this.meta.brand.name;
    const ok = await Api.boot();
    if (!ok) { this.showLogin(); return; }
    this.showApp();
    this.connectStream();
  },
  showLogin() {
    document.getElementById('app').classList.add('hidden');
    const login = document.getElementById('login-screen');
    login.classList.remove('hidden');
    const sub = document.querySelector('.login-tagline');
    if (sub) sub.textContent = this.meta.brand.tagline;
    document.querySelector('.login-title').textContent = this.meta.brand.name;
    const form = document.getElementById('login-form');
    form.addEventListener('submit', async e => {
      e.preventDefault();
      const err = document.getElementById('login-err');
      err.textContent = '';
      try {
        const btn = form.querySelector('button');
        btn.disabled = true; btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Signing in...';
        await Api.login(document.getElementById('login-user').value.trim(), document.getElementById('login-pass').value);
        this.showApp();
      } catch (ex) {
        err.textContent = ex.message;
        form.querySelector('button').disabled = false;
        form.querySelector('button').innerHTML = '<i class="fa-solid fa-right-to-bracket"></i> Sign In';
      }
    });
  },
  async showApp() {
    document.getElementById('login-screen').classList.add('hidden');
    const app = document.getElementById('app');
    app.classList.remove('hidden');
    try {
      const users = await Api.get('/users');
      this.stats = users.users.find(u => u.id === Api.me.id) || {};
    } catch (e) { this.stats = {}; }
    this.renderLayout();
    this.route();
    window.addEventListener('hashchange', () => this.route());
    this.timer = setInterval(() => {
      if (location.hash.startsWith('#/dashboard')) Pages.dashboard.render(document.getElementById('view'), {});
    }, 45000);
  },
  renderLayout() {
    const me = Api.me;
    const pts = this.stats.total_points || 0;
    const lv = this.levelOf(pts);
    const nav = [
      ['dashboard', '#/dashboard', 'fa-gauge-high', 'Dashboard'],
      ['tasks', '#/tasks', 'fa-list-check', `Tasks & Work${(this.stats.open_tasks || 0) ? `<span class="badge-count">${this.stats.open_tasks}</span>` : ''}`],
      ['cases', '#/cases', 'fa-gavel', 'Cases'],
      ['clients', '#/clients', 'fa-user-group', 'Clients'],
      ['offices', '#/offices', 'fa-building', 'Offices & Officers'],
      ['visits', '#/visits', 'fa-building-columns', 'Dept Visits'],
      ['calendar', '#/calendar', 'fa-calendar-days', 'Calendar'],
      ['leaderboard', '#/leaderboard', 'fa-trophy', 'Leaderboard'],
      ['team', '#/team', 'fa-users', 'Team'],
      ['reports', '#/reports', 'fa-chart-column', 'Reports'],
      ['activity', '#/activity', 'fa-clock-rotate-left', 'Activity Log'],
      ['settings', '#/settings', 'fa-gear', 'Settings']
    ];
    document.getElementById('sidebar').innerHTML = `
      <div class="sidebar-brand">
        <div class="logo-icon"><i class="fa-solid fa-scale-balanced"></i></div>
        <div><b>${UI.esc(this.meta.brand.name)}</b><small>${UI.esc(this.meta.brand.team || '')}</small></div>
      </div>
      <div class="nav-label">Main Menu</div>
      <nav id="nav">${nav.map(([id, href, icon, label]) => `<a class="nav-item" data-nav="${id}" href="${href}"><i class="fa-solid ${icon}"></i>${label}</a>`).join('')}</nav>
      <div class="sidebar-foot">
        <div style="color:#94a3b8">Crafted & built by Dheeraj Bafna</div>
        <div>@dheeraj.bafna · @dheerajmethod</div>
        <div>${UI.esc(this.meta.credits.email)}</div>
      </div>`;
    document.getElementById('topbar').innerHTML = `
      <button class="btn btn-ghost btn-sm menu-toggle" style="display:none" id="menu-btn"><i class="fa-solid fa-bars"></i></button>
      <div>
        <div class="topbar-title" id="tb-title">Dashboard</div>
        <div class="topbar-sub" id="tb-sub">Welcome back, ${UI.esc(me.name)}</div>
      </div>
      <div class="topbar-right">
        <a href="#/tasks" class="btn btn-ghost btn-sm"><i class="fa-solid fa-plus" style="color:#16a34a"></i>Quick Task</a>
        <button class="btn btn-ghost btn-sm icon-btn" id="search-btn" title="Global search (Ctrl+K)"><i class="fa-solid fa-magnifying-glass"></i></button>
        <button class="btn btn-ghost btn-sm icon-btn" id="bell-btn" title="Notifications" style="position:relative">
          <i class="fa-solid fa-bell"></i>
          <span class="notif-dot" id="bell-dot" style="display:none"></span>
          <div id="notif-panel" class="notif-panel"></div>
        </button>
        <div class="me-chip">
          ${UI.avatar(me)}
          <div>
            <div style="font-weight:700;font-size:12.5px">${UI.esc(me.name.split(' ')[0])} ${me.role === 'admin' ? '<span class="badge pri-medium" style="font-size:9px">Admin</span>' : ''}</div>
            <div class="me-level"><i class="fa-solid fa-fire" style="color:#ef4444"></i> ${UI.esc(this.levelTitle(lv.level))} · Lvl ${lv.level}</div>
          </div>
          <div class="me-xp" title="Points">${pts} pts</div>
        </div>
        <button class="btn btn-ghost btn-sm" id="logout-btn" title="Log out"><i class="fa-solid fa-right-from-bracket"></i></button>
      </div>`;
    document.getElementById('logout-btn').addEventListener('click', async () => {
      try { await Api.logout(); } catch (e) {}
      localStorage.removeItem('vakalatdesk_token');
      location.reload();
    });
    document.getElementById('menu-btn').addEventListener('click', () => document.getElementById('sidebar').classList.toggle('open'));
    document.querySelectorAll('[data-nav]').forEach(n => n.addEventListener('click', () => document.getElementById('sidebar').classList.remove('open')));
    document.getElementById('search-btn').addEventListener('click', () => this.openSearch());
    document.getElementById('bell-btn').addEventListener('click', (e) => { e.stopPropagation(); this.toggleNotifPanel(); });
    document.addEventListener('keydown', (e) => {
      if ((e.ctrlKey || e.metaKey) && (e.key === 'k' || e.key === 'K')) { e.preventDefault(); this.openSearch(); }
      if (e.key === 'Escape') this.closeNotifPanel();
    });
    this.refreshNotifCount();
    this.timerNotif = setInterval(() => this.refreshNotifCount(), 60000);
  },
  levelOf(xp) {
    let level = 1, need = 0;
    while (xp >= need + 150 * level) { need += 150 * level; level++; }
    return { level, total: xp, current: xp - need, need: 150 * level };
  },
  levelTitle(level) {
    const titles = ['Rookie', 'Associate', 'Litigator', 'Senior Associate', 'Advocate', 'Counsel', 'Senior Counsel', 'Principal Counsel', 'Banner Advocate', 'Legal Legend'];
    return titles[Math.min(level - 1, titles.length - 1)];
  },
  async route() {
    const hash = location.hash.slice(2) || 'dashboard';
    const [seg, arg] = hash.split('/');
    const qIdx = arg ? arg.indexOf('?') : -1;
    const param = qIdx >= 0 ? arg.slice(0, qIdx) : arg;
    const query = qIdx >= 0 ? arg.slice(qIdx + 1) : '';
    const routes = {
      dashboard: ['Dashboard', 'Realtime overview of the firm', Pages.dashboard, {}],
      tasks: ['Tasks & Work', 'Track, filter and complete work', Pages.tasks, {}],
      cases: ['Cases', 'GST & Income Tax matters', Pages.cases, param ? { id: param } : {}],
      clients: ['Clients', 'Client register & matters', Pages.clients, {}],
      offices: ['Offices & Officers', 'Department offices & officers directory', Pages.offices, param ? { tab: param } : {}],
      visits: ['Dept Visits', 'Plan visits, officers & case coverage', Pages.visits, {}],
      calendar: ['Calendar', 'Visits & task deadlines at a glance', Pages.calendar, param ? { month: param } : {}],
      team: ['Team', 'Members, badges and streaks', Pages.team, {}],
      leaderboard: ['Leaderboard', 'Points, levels & bragging rights', Pages.leaderboard, param ? { period: param } : {}],
      reports: ['Reports', 'Performance analytics', Pages.reports, param ? { tab: param } : {}],
      activity: ['Activity Log', 'Every action, logged & traceable', Pages.log, {}],
      settings: ['Settings', 'Branding, data & about', Pages.settings, {}],
      print: ['Print', 'Priority to-do sheet', Pages.print, { q: query }],
      printvisit: ['Visit Print Sheet', 'Plan & coverage sheet', Pages.printVisit, param ? { id: param } : {}]
    };
    const r = routes[seg] || routes.dashboard;
    const title = document.getElementById('tb-title');
    const sub = document.getElementById('tb-sub');
    title.textContent = r[0];
    sub.textContent = r[1];
    document.querySelectorAll('[data-nav]').forEach(n => n.classList.toggle('active', n.dataset.nav === seg));
    try {
      await r[2].render(document.getElementById('view'), r[3]);
    } catch (e) {
      UI.Toast.error(e.message);
    }
  },
  async refreshNotifCount() {
    try {
      const n = await Api.get('/notifications');
      this.notifData = n;
      const dot = document.getElementById('bell-dot');
      const count = n.overdue.length + n.dueToday.length;
      if (dot) {
        dot.textContent = count > 99 ? '99+' : count;
        dot.style.display = count ? 'inline-flex' : 'none';
        dot.title = `${n.overdue.length} overdue · ${n.dueToday.length} due today`;
      }
    } catch (e) {}
  },
  toggleNotifPanel() {
    const panel = document.getElementById('notif-panel');
    if (!panel) return;
    const open = panel.classList.contains('show');
    this.closeNotifPanel();
    if (!open) this.openNotifPanel();
  },
  async openNotifPanel() {
    if (!this.notifData) await this.refreshNotifCount();
    const panel = document.getElementById('notif-panel');
    const n = this.notifData || { mine: [], dueToday: [], overdue: [], recentAssigns: [], points: [] };
    const item = (icon, cls, title, sub, action, btn) => `<div class="n-item" ${action ? `data-act="${action}"` : ''}>
      <span class="n-ico" style="background:${cls.bg};color:${cls.fg}"><i class="fa-solid ${icon}"></i></span>
      <div class="n-body"><div class="n-title">${title}</div>${sub ? `<div class="n-sub">${sub}</div>` : ''}</div>
      ${btn || ''}
    </div>`;
    const mineRows = n.mine.slice(0, 12).map(t => {
      const overdue = t.due_date && t.due_date < UI.todayStr();
      const today = t.due_date === UI.todayStr();
      const priColor = { Urgent: 'pri-urgent', High: 'pri-high', Medium: 'pri-medium', Low: 'pri-low' }[t.priority] || 'st-todo';
      return item('fa-list-check', { bg: '#eef2ff', fg: '#6366f1' },
        `<b>${UI.esc(t.title)}</b> ${t.case_no ? `<span class="chip" style="font-size:9.5px">${UI.esc(t.case_no)}</span>` : ''}`,
        `<span class="badge ${priColor}" style="font-size:9.5px">${UI.esc(t.priority)}</span> ${overdue ? '<span class="badge st-blocked">Overdue</span>' : today ? '<span class="badge st-inprogress">Due today</span>' : `Due ${UI.fmtDate(t.due_date)}`}`,
        `open-task|${t.id}`);
    });
    const assigns = n.recentAssigns.map(a => item('fa-user-plus', { bg: '#dcfce7', fg: '#16a34a' },
      `<b>${UI.esc(a.by_name || 'Someone')}</b> ${/assigned/i.test(a.details || '') ? 'assigned you' : 'created a task'}`,
      UI.esc(a.details || '').slice(0, 90), `open-task|${a.entity_id}`));
    const points = n.points.map(p => item('fa-star', { bg: '#fef3c7', fg: '#b45309' },
      `<b>${UI.esc(p.user_name || 'Teammate')}</b> earned <b>+${p.points} pts</b>`,
      UI.esc(p.task_title || p.reason || '').slice(0, 90)));
    const empty = '<div class="n-empty">Nothing urgent right now — all clear!</div>';
    const section = (title, count, rows) => `
      <div class="n-section">${title}${count ? ` <span class="n-count">${count}</span>` : ''}</div>
      <div>${rows.length ? rows.join('') : empty}</div>`;
    panel.innerHTML = `
      <div class="n-head"><b><i class="fa-solid fa-bell"></i> Notifications</b><span style="flex:1"></span>
        <a href="#/tasks" class="btn btn-xs btn-ghost">Open tasks <i class="fa-solid fa-arrow-right"></i></a></div>
      ${section('My work', n.mine.length, mineRows)}
      ${section('Team activity', n.recentAssigns.length + n.points.length, [...assigns, ...points])}
      <div class="n-foot">Realtime · updates automatically</div>`;
    panel.classList.add('show');
    panel.querySelectorAll('[data-act]').forEach(r => r.addEventListener('click', () => {
      const [type, id] = r.dataset.act.split('|');
      this.closeNotifPanel();
      if (type === 'open-task') Pages.tasks.openDetail(id);
    }));
  },
  closeNotifPanel() {
    const panel = document.getElementById('notif-panel');
    if (panel) panel.classList.remove('show');
  },
  openSearch() {
    if (this.searchOverlay) { this.searchOverlay.remove(); this.searchOverlay = null; return; }
    const ov = document.createElement('div');
    ov.className = 'search-overlay';
    ov.innerHTML = `
      <div class="search-box">
        <i class="fa-solid fa-magnifying-glass"></i>
        <input id="gs-input" placeholder="Search tasks, cases, clients, PAN, GSTIN, officers..." autocomplete="off">
        <button class="btn btn-xs btn-ghost" data-gsclose>Esc</button>
      </div>
      <div class="search-hint">Press <span class="kbd">↑</span> <span class="kbd">↓</span> to navigate · <span class="kbd">Enter</span> to open · <span class="kbd">Esc</span> to close</div>
      <div id="gs-results" class="search-results"><div class="n-empty">Type at least 2 characters to search...</div></div>`;
    document.body.appendChild(ov);
    this.searchOverlay = ov;
    const input = ov.querySelector('#gs-input');
    const results = ov.querySelector('#gs-results');
    let active = -1;
    let rows = [];
    const select = (i) => {
      const r = rows[i];
      if (!r) return;
      ov.remove(); this.searchOverlay = null;
      if (r.type === 'task') { location.hash = '#/tasks'; setTimeout(() => Pages.tasks.openDetail(r.id), 150); }
      else if (r.type === 'case') { location.hash = '#/cases/' + r.id; }
      else if (r.type === 'visit') { location.hash = '#/visits'; setTimeout(() => Pages.visits.openDetail(r.id), 150); }
      else if (r.type === 'client') { location.hash = '#/clients'; setTimeout(() => Pages.clients.openDetail(r.id), 150); }
    };
    const paint = () => {
      results.querySelectorAll('.gs-row').forEach((el, i) => el.classList.toggle('active', i === active));
    };
    input.addEventListener('input', UI.debounce(async () => {
      const q = input.value.trim();
      if (q.length < 2) { results.innerHTML = '<div class="n-empty">Type at least 2 characters to search...</div>'; rows = []; return; }
      const d = await Api.get('/search?q=' + encodeURIComponent(q));
      rows = [];
      const push = (arr, type, id, title, sub, icon, badge) => arr.forEach(x => rows.push({ type, id: x.id, title: x.title || x.case_no || x.dept_name || x.name, sub, icon, badge: x.status || x.priority, raw: x }));
      push(d.tasks, 'task', '', '', `<i class="fa-solid fa-list-check"></i>`, '');
      push(d.cases, 'case', '', '', `<i class="fa-solid fa-gavel"></i>`, '');
      push(d.visits, 'visit', '', '', `<i class="fa-solid fa-building-columns"></i>`, '');
      push(d.clients || [], 'client', '', '', `<i class="fa-solid fa-user-group"></i>`, '');
      const rowHtml = rows.map((r, i) => {
        let title = r.title;
        let sub = '';
        if (r.raw) {
          if (r.type === 'task') { title = r.raw.title; sub = `${r.raw.case_no ? r.raw.case_no + ' · ' : ''}${r.raw.assignee_name ? '→ ' + r.raw.assignee_name : ''}`; }
          if (r.type === 'case') { title = r.raw.case_no; sub = `${r.raw.title}${r.raw.assignee_name ? ' · ' + r.raw.assignee_name : ''}`; }
          if (r.type === 'visit') { title = r.raw.dept_name; sub = `${r.raw.visit_date}${r.raw.officer_name ? ' · ' + r.raw.officer_name : ''}`; }
          if (r.type === 'client') { title = r.raw.name; sub = `${r.raw.city ? r.raw.city + ' · ' : ''}${r.raw.pan ? 'PAN ' + r.raw.pan : ''}${r.raw.gstin ? 'GSTIN ' + r.raw.gstin : ''}`; }
        }
        return `<div class="gs-row" data-i="${i}">
          <span class="gs-icon"><i class="fa-solid ${r.raw.case_no && r.type !== 'case' ? 'fa-folder' : { task: 'fa-list-check', case: 'fa-gavel', visit: 'fa-building-columns', client: 'fa-user-group' }[r.type]}"></i></span>
          <div class="gs-main"><div class="gs-title">${UI.esc(title)}</div><div class="gs-sub">${UI.esc(sub)}</div></div>
          <span class="chip" style="font-size:10px">${UI.esc(r.badge || r.type)}</span>
        </div>`;
      }).join('');
      results.innerHTML = rowHtml || '<div class="n-empty">No matches found.</div>';
      active = -1;
      results.querySelectorAll('.gs-row').forEach((el, i) => el.addEventListener('mouseenter', () => { active = i; paint(); }));
      results.querySelectorAll('.gs-row').forEach((el, i) => el.addEventListener('click', () => select(i)));
    }, 220));
    input.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowDown') { e.preventDefault(); active = Math.min(active + 1, rows.length - 1); paint(); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); active = Math.max(active - 1, 0); paint(); }
      else if (e.key === 'Enter') { e.preventDefault(); if (active >= 0) select(active); }
      else if (e.key === 'Escape') { ov.remove(); this.searchOverlay = null; }
    });
    ov.addEventListener('mousedown', (e) => { if (e.target === ov) { ov.remove(); this.searchOverlay = null; } });
    ov.querySelector('[data-gsclose]').addEventListener('click', () => { ov.remove(); this.searchOverlay = null; });
    setTimeout(() => input.focus(), 30);
  },
  async connectStream() {
    if (this.stream) return;
    try {
      const es = new EventSource('/api/stream?token=' + Api.token);
      es.onmessage = (ev) => {
        try {
          const d = JSON.parse(ev.data);
          if (!d || !d.type) return;
          if (d.type === 'points' && d.userId !== Api.me.id) {
            UI.Toast.points(`<b>${d.title}</b> — +${d.points} pts earned by a teammate!`);
          } else if (d.type === 'assign' && d.to === Api.me.id && d.from !== Api.me.name) {
            UI.Toast.info(`<b>New task assigned</b> by ${UI.esc(d.from)}: ${UI.esc(d.title)}`);
          }
          if (location.hash.startsWith('#/dashboard')) Pages.dashboard.render(document.getElementById('view'), {});
          this.refreshNotifCount();
        } catch (e) {}
      };
      es.onerror = () => {};
      this.stream = es;
    } catch (e) {}
  }
};

document.addEventListener('DOMContentLoaded', () => App.init());
