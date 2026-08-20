'use strict';
Pages.leaderboard = {
  async render(el, params) {
    const period = params && params.period ? params.period : 'week';
    const data = await Api.get('/leaderboard?period=' + period);
    const me = Api.me;
    const periods = [['today', 'Today'], ['week', 'This Week'], ['month', 'This Month'], ['all', 'All Time']];
    el.innerHTML = `
      <div style="display:flex;align-items:center;gap:12px;margin-bottom:16px;flex-wrap:wrap">
        <h2 style="margin:0;font-size:18px"><i class="fa-solid fa-trophy" style="color:#f5b942"></i> Leaderboard</h2>
        <div class="tabbar" style="margin:0;border:none">${periods.map(([p, l]) => `<div class="tab ${p === period ? 'active' : ''}" data-per="${p}">${l}</div>`).join('')}</div>
        <div style="flex:1"></div>
      </div>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:16px" id="lb-cols"></div>`;
    el.querySelectorAll('[data-per]').forEach(t => t.addEventListener('click', () => location.hash = '#/leaderboard/' + t.dataset.per));

    const podium = data.rows.slice(0, 3);
    const rest = data.rows.slice(3);
    const cols = document.getElementById('lb-cols');
    cols.innerHTML = `
      <div>
        <div class="card card-pad" style="margin-bottom:14px;text-align:center;background:linear-gradient(135deg,#1a2542,#111a2e);border:none">
          <div style="color:#f5b942;font-weight:800;font-size:22px">${data.rows.length ? data.rows[0].name : '—'}</div>
          <div style="color:#94a3b8;font-size:12px;margin-top:4px">is leading this ${periods.find(p => p[0] === period)[1].toLowerCase()}</div>
          <div style="color:#f5b942;font-size:34px;font-weight:900;margin-top:8px">${data.rows.length ? data.rows[0].pts : 0} <small style="font-size:14px">pts</small></div>
          <div style="margin-top:6px">${data.rows.length ? UI.avatar(data.rows[0], 'avatar-lg') : ''}</div>
        </div>
        <div id="lb-list"></div>
      </div>
      <div>
        <div class="card card-pad">
          <div class="card-title" style="margin-bottom:10px"><i class="fa-solid fa-medal"></i>Rewards for Staying Sharp</div>
          <div style="font-size:13px;color:#475569;line-height:1.8">
            <div><i class="fa-solid fa-star" style="color:#f5b942"></i> Complete tasks to earn points — <b>urgent = 50</b>, high = 30, medium = 20, low = 10</div>
            <div><i class="fa-solid fa-clock" style="color:#16a34a"></i> Finish <b>on or before the due date</b> for a +10 on-time bonus</div>
            <div><i class="fa-solid fa-fire" style="color:#ef4444"></i> Work <b>3 days in a row</b> to earn the On Fire badge</div>
            <div><i class="fa-solid fa-building-columns" style="color:#6366f1"></i> Attend dept visits and cover cases to climb the board</div>
            <div><i class="fa-solid fa-trophy" style="color:#b45309"></i> Top 3 each week get bragging rights. Be the Legal Legend!</div>
          </div>
        </div>
        <div class="card card-pad" style="margin-top:14px">
          <div class="card-title" style="margin-bottom:10px"><i class="fa-solid fa-ranking-star"></i>Level Tiers</div>
          <div style="font-size:12.5px;color:#475569;line-height:1.9">
            <div><b>Rookie</b> 0+ XP</div><div><b>Associate</b> 150+ XP</div><div><b>Litigator</b> 450+ XP</div><div><b>Senior Associate</b> 900+ XP</div><div><b>Advocate</b> 1500+ XP</div><div><b>Counsel</b> 2250+ XP</div><div><b>Senior Counsel</b> 3150+ XP</div><div><b>Principal Counsel</b> 4200+ XP</div><div><b>Legal Legend</b> 5400+ XP</div>
          </div>
        </div>
      </div>`;

    const list = document.getElementById('lb-list');
    const rankCls = ['rank-1', 'rank-2', 'rank-3'];
    if (!rest.length && !podium.length) list.innerHTML = `<div class="empty-state"><i class="fa-solid fa-chart-line"></i><div>No points recorded yet. Complete tasks to earn points!</div></div>`;
    else {
      const all = [...podium, ...rest];
      list.innerHTML = all.map(r => `
        <div class="leader-row ${r.id === me.id ? 'me' : ''}">
          <div style="width:34px;height:34px;border-radius:50%;display:flex;align-items:center;justify-content:center;font-weight:900;font-size:14px;${r.rank <= 3 ? 'background:var(--gold)' : 'background:#e2e8f0;color:#64748b'}">${r.rank <= 3 ? ['1', '2', '3'][r.rank - 1] : r.rank}</div>
          ${UI.avatar(r)}
          <div style="flex:1;min-width:0">
            <div style="font-weight:700;font-size:13.5px">${UI.esc(r.name)} ${r.id === me.id ? '<span class="badge st-inprogress">you</span>' : ''}</div>
            <div style="display:flex;align-items:center;gap:8px;margin-top:3px">
              <span class="badge" style="background:linear-gradient(135deg,#f5b942,#f59e0b);color:#1a1a1a;font-size:10px">${r.level_title}</span>
              <div style="flex:1;max-width:160px">${UI.progressBar(Math.round((r.xp_progress / r.xp_need) * 100))}</div>
            </div>
          </div>
          <div style="text-align:right">
            <div style="font-weight:900;color:#b45309;font-size:15px">${r.pts}</div>
            <small style="color:#94a3b8">pts · ${r.done} done</small>
          </div>
        </div>`).join('');
    }
  }
};
