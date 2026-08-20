'use strict';
Pages.team = {
  async render(el, params) {
    const data = await Api.get('/users');
    const users = data.users;
    const badges = {};
    for (const u of users) badges[u.id] = await Api.get('/badges/' + u.id);
    el.innerHTML = `
      <div style="display:flex;align-items:center;gap:12px;margin-bottom:16px">
        <h2 style="margin:0;font-size:18px"><i class="fa-solid fa-users" style="color:#6366f1"></i> Team</h2>
        <div style="flex:1"></div>
        ${Api.me.role === 'admin' ? `<button class="btn btn-primary" id="t-add"><i class="fa-solid fa-user-plus"></i>Add Team Member</button>` : ''}
      </div>
      <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(330px,1fr));gap:14px" id="team-grid"></div>`;
    const grid = el.querySelector('#team-grid');
    grid.innerHTML = users.map(u => {
      const lv = u.level || 1;
      const pct = Math.round((u.xp_progress / u.xp_need) * 100);
      const bd = badges[u.id];
      const earned = bd ? bd.badges.filter(b => b.achieved) : [];
      return `<div class="card card-pad ${u.active ? '' : ''}" style="position:relative">
        <div style="display:flex;gap:12px;align-items:center;cursor:pointer" data-profile="${u.id}">
          ${UI.avatar(u, 'avatar-lg')}
          <div style="flex:1;min-width:0">
            <div style="font-weight:800;font-size:15px">${UI.esc(u.name)} ${u.id === Api.me.id ? '<span class="badge st-inprogress">you</span>' : ''}</div>
            <div style="font-size:12px;color:#64748b">${UI.esc(u.title || '')} · <span class="badge ${u.role === 'admin' ? 'pri-medium' : 'st-todo'}">${u.role}</span>${u.active ? '' : ' <span class="badge st-blocked">Inactive</span>'}</div>
            <div style="font-size:11px;color:#94a3b8;margin-top:2px"><i class="fa-solid fa-envelope"></i> ${UI.esc(u.email || '—')} · <i class="fa-solid fa-phone"></i> ${UI.esc(u.phone || '—')}</div>
          </div>
          <div style="text-align:right">
            <div style="font-weight:800;font-size:20px;color:#b45309">${u.total_points || 0}</div>
            <div style="font-size:10.5px;color:#94a3b8">POINTS</div>
          </div>
        </div>
        <div style="margin:12px 0 6px;display:flex;align-items:center;gap:8px">
          <span class="badge" style="background:linear-gradient(135deg,#f5b942,#f59e0b);color:#1a1a1a">${u.level_title || 'Rookie'} · Lvl ${lv}</span>
          <div style="flex:1">${UI.progressBar(pct)}</div>
          <small style="color:#94a3b8;font-size:10.5px">${u.xp_progress}/${u.xp_need} XP</small>
        </div>
        <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:6px;margin-bottom:10px">
          <div style="text-align:center;background:#f8fafc;border-radius:8px;padding:7px"><div style="font-weight:800;font-size:15px">${u.completed}</div><small style="color:#94a3b8;font-size:10px">Done</small></div>
          <div style="text-align:center;background:#f8fafc;border-radius:8px;padding:7px"><div style="font-weight:800;font-size:15px">${u.rate}%</div><small style="color:#94a3b8;font-size:10px">On-time</small></div>
          <div style="text-align:center;background:#f8fafc;border-radius:8px;padding:7px"><div style="font-weight:800;font-size:15px">${u.visits}</div><small style="color:#94a3b8;font-size:10px">Visits</small></div>
          <div style="text-align:center;background:#f8fafc;border-radius:8px;padding:7px"><div style="font-weight:800;font-size:15px">${u.open_tasks}</div><small style="color:#94a3b8;font-size:10px">Open</small></div>
        </div>
        <div style="display:flex;gap:5px;flex-wrap:wrap">
          ${earned.length ? earned.slice(0, 5).map(b => `<span class="chip" title="${UI.esc(b.desc)}" style="background:#f0fdf4;color:#15803d"><i class="fa-solid ${b.icon}"></i>${UI.esc(b.name)}</span>`).join('') : '<small style="color:#94a3b8">No badges yet — get started!</small>'}
        </div>
        ${Api.me.role === 'admin' ? `<div style="margin-top:10px;display:flex;gap:6px"><button class="btn btn-xs btn-ghost" data-edit="${u.id}"><i class="fa-solid fa-pen"></i>Edit</button><button class="btn btn-xs btn-ghost" data-profile2="${u.id}"><i class="fa-solid fa-id-card"></i>Profile</button>${u.id !== Api.me.id ? `<button class="btn btn-xs btn-ghost" data-toggle="${u.id}" style="color:${u.active ? '#dc2626' : '#16a34a'}">${u.active ? '<i class="fa-solid fa-user-slash"></i>Deactivate' : '<i class="fa-solid fa-user-check"></i>Activate'}</button>` : ''}</div>` : ''}
      </div>`;
    }).join('');

    grid.querySelectorAll('[data-profile]').forEach(b => b.addEventListener('click', () => this.openProfile(users.find(u => u.id == b.dataset.profile))));
    grid.querySelectorAll('[data-profile2]').forEach(b => b.addEventListener('click', () => this.openProfile(users.find(u => u.id == b.dataset.profile2))));
    grid.querySelectorAll('[data-edit]').forEach(b => b.addEventListener('click', () => this.openUserModal(users.find(u => u.id == b.dataset.edit))));
    grid.querySelectorAll('[data-toggle]').forEach(b => b.addEventListener('click', async () => {
      const u = users.find(x => x.id == b.dataset.toggle);
      if (!(await UI.confirmBox(`Set ${UI.esc(u.name)} to ${u.active ? 'inactive' : 'active'}?`, 'Confirm'))) return;
      await Api.put('/users/' + u.id, { active: u.active ? 0 : 1 });
      UI.Toast.success('Updated');
      Pages.team.render(el, params);
    }));
    el.querySelector('#t-add')?.addEventListener('click', () => this.openUserModal());
  },
  openUserModal(user) {
    const u = user || {};
    const colors = ['#6366f1', '#f59e0b', '#10b981', '#ec4899', '#06b6d4', '#8b5cf6', '#ef4444', '#14b8a6'];
    const open = UI.openModal({
      title: user ? 'Edit Team Member' : 'Add Team Member', icon: 'fa-user',
      body: `
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:14px">
          ${UI.field('Full Name *', `<input class="input" id="um-name" value="${UI.esc(u.name || '')}">`)}
          ${UI.field('Username *', `<input class="input" id="um-username" value="${UI.esc(u.username || '')}">`)}
          ${UI.field('Role', `<select class="select" id="um-role"><option value="member" ${u.role === 'member' ? 'selected' : ''}>Member</option><option value="admin" ${u.role === 'admin' ? 'selected' : ''}>Admin</option></select>`)}
          ${UI.field('Designation / Title', `<input class="input" id="um-title" value="${UI.esc(u.title || '')}">`)}
          ${UI.field('Email', `<input class="input" id="um-email" value="${UI.esc(u.email || '')}">`)}
          ${UI.field('Phone', `<input class="input" id="um-phone" value="${UI.esc(u.phone || '')}">`)}
          ${UI.field(user ? 'New Password (leave blank to keep)' : 'Password *', `<input type="password" class="input" id="um-pass">`)}
          ${UI.field('Color', `<div style="display:flex;gap:7px;flex-wrap:wrap">${colors.map(c => `<span class="color-pick" data-c="${c}" style="width:26px;height:26px;border-radius:50%;background:${c};cursor:pointer;border:2px solid ${u.color === c ? '#1e293b' : 'transparent'};display:inline-block"></span>`).join('')}</div>`)}
        </div>`,
      foot: `<button class="btn btn-ghost" data-close>Cancel</button><button class="btn btn-primary" id="um-save"><i class="fa-solid fa-floppy-disk"></i>${user ? 'Save' : 'Add Member'}</button>`
    });
    let color = u.color || '#6366f1';
    open.querySelectorAll('[data-c]').forEach(p => p.addEventListener('click', () => {
      color = p.dataset.c;
      open.querySelectorAll('[data-c]').forEach(x => x.style.border = '2px solid transparent');
      p.style.border = '2px solid #1e293b';
    }));
    open.querySelector('#um-save').addEventListener('click', async () => {
      const name = open.querySelector('#um-name').value.trim();
      const username = open.querySelector('#um-username').value.trim();
      const pass = open.querySelector('#um-pass').value;
      if (!name) return UI.Toast.error('Name is required');
      if (!user && (!username || !pass)) return UI.Toast.error('Username and password are required for new members');
      const body = { name, username, role: open.querySelector('#um-role').value, title: open.querySelector('#um-title').value, email: open.querySelector('#um-email').value, phone: open.querySelector('#um-phone').value, color };
      if (pass) body.password = pass;
      try {
        if (user) await Api.put('/users/' + user.id, body);
        else await Api.post('/users', body);
        UI.closeModal();
        UI.Toast.success(user ? 'Member updated' : 'Member added — they can now log in');
        Pages.team.render(document.querySelector('#view'), {});
      } catch (e) { UI.Toast.error(e.message); }
    });
  },
  async openProfile(u) {
    const [pts, bd] = await Promise.all([Api.get('/points?user=' + u.id), Api.get('/badges/' + u.id)]);
    const lv = u.level || 1;
    const pct = Math.round((u.xp_progress / u.xp_need) * 100);
    const open = UI.openModal({
      title: 'Member Profile', icon: 'fa-id-card', width: 'modal-xl',
      body: `
        <div style="display:flex;gap:14px;align-items:center;margin-bottom:6px">
          ${UI.avatar(u, 'avatar-lg')}
          <div style="flex:1">
            <div style="font-weight:800;font-size:18px">${UI.esc(u.name)} ${u.id === Api.me.id ? '<span class="badge st-inprogress">you</span>' : ''}</div>
            <div style="font-size:12.5px;color:#64748b">${UI.esc(u.title || '')} · <span class="badge ${u.role === 'admin' ? 'pri-medium' : 'st-todo'}">${u.role}</span></div>
          </div>
          <div style="text-align:right">
            <div style="font-weight:900;font-size:26px;color:#b45309">${pts.total || 0}</div>
            <div style="font-size:10.5px;color:#94a3b8">TOTAL POINTS</div>
          </div>
        </div>
        <div style="display:flex;align-items:center;gap:10px;margin:14px 0">
          <span class="badge" style="background:linear-gradient(135deg,#f5b942,#f59e0b);color:#1a1a1a">${u.level_title || 'Rookie'} · Lvl ${lv}</span>
          <div style="flex:1">${UI.progressBar(pct)}</div>
          <small style="color:#94a3b8">${u.xp_progress}/${u.xp_need} XP to next level</small>
        </div>
        <div style="display:grid;grid-template-columns:repeat(5,1fr);gap:8px;margin-bottom:14px">
          <div style="text-align:center;background:#f8fafc;border-radius:8px;padding:9px"><div style="font-weight:800;font-size:16px">${u.completed}</div><small style="color:#94a3b8;font-size:10px">Tasks done</small></div>
          <div style="text-align:center;background:#f8fafc;border-radius:8px;padding:9px"><div style="font-weight:800;font-size:16px">${u.rate}%</div><small style="color:#94a3b8;font-size:10px">On-time</small></div>
          <div style="text-align:center;background:#f8fafc;border-radius:8px;padding:9px"><div style="font-weight:800;font-size:16px">${u.visits}</div><small style="color:#94a3b8;font-size:10px">Visits</small></div>
          <div style="text-align:center;background:#f8fafc;border-radius:8px;padding:9px"><div style="font-weight:800;font-size:16px">${bd.stats.streak}</div><small style="color:#94a3b8;font-size:10px">Day streak</small></div>
          <div style="text-align:center;background:#f8fafc;border-radius:8px;padding:9px"><div style="font-weight:800;font-size:16px">${u.open_tasks}</div><small style="color:#94a3b8;font-size:10px">Open tasks</small></div>
        </div>
        <div class="card-title" style="margin-bottom:10px"><i class="fa-solid fa-medal" style="color:#f5b942"></i>Badges (${bd.badges.filter(b => b.achieved).length}/${bd.badges.length})</div>
        <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:10px;margin-bottom:18px" id="pf-badges"></div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:16px">
          <div>
            <div class="card-title" style="margin-bottom:10px"><i class="fa-solid fa-fire" style="color:#ef4444"></i>Last 14 Days</div>
            <div id="pf-days"></div>
          </div>
          <div>
            <div class="card-title" style="margin-bottom:10px"><i class="fa-solid fa-star" style="color:#b45309"></i>Recent Points</div>
            <div id="pf-points"></div>
          </div>
        </div>`,
      foot: `<button class="btn btn-ghost" data-close>Close</button>`
    });
    open.querySelector('#pf-badges').innerHTML = bd.badges.map(b => `
      <div class="badge-card ${b.achieved ? '' : 'locked'}">
        <div class="bc-ico" style="background:${b.achieved ? '#fef3c7' : '#f1f5f9'};color:${b.achieved ? '#b45309' : '#94a3b8'}"><i class="fa-solid ${b.icon}"></i></div>
        <b>${UI.esc(b.name)}</b><small>${UI.esc(b.desc)}</small>
      </div>`).join('');
    open.querySelector('#pf-days').innerHTML = pts.byDay.length ? pts.byDay.map(d => `
      <div style="display:flex;align-items:center;gap:10px;padding:6px 0;border-bottom:1px dashed #eef2f7;font-size:12.5px">
        <span style="flex:1;color:#64748b">${UI.fmtDate(d.d)}</span>
        <span class="chip">${d.c} action(s)</span>
        <b style="color:#b45309;width:60px;text-align:right">+${d.s} pts</b>
      </div>`).join('') : '<div class="n-empty">No points recorded yet.</div>';
    open.querySelector('#pf-points').innerHTML = pts.points.length ? pts.points.slice(0, 12).map(p => `
      <div style="display:flex;gap:8px;align-items:center;padding:6px 0;border-bottom:1px dashed #eef2f7;font-size:12.5px">
        <i class="fa-solid fa-star" style="color:#f5b942;font-size:11px"></i>
        <div style="flex:1;min-width:0"><span style="display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${UI.esc(p.reason || p.task_title || 'Points')}</span><small style="color:#94a3b8">${UI.fmtDateTime(p.created_at)}</small></div>
        <b style="color:#b45309">+${p.points}</b>
      </div>`).join('') : '<div class="n-empty">No points yet.</div>';
  }
};
