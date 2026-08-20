'use strict';
window.Pages = {};
const Api = {
  token: null,
  me: null,
  async request(path, opts = {}) {
    const headers = { 'Content-Type': 'application/json' };
    if (this.token) headers['Authorization'] = 'Bearer ' + this.token;
    const res = await fetch('/api' + path, { ...opts, headers });
    if (res.status === 401) {
      localStorage.removeItem('vakalatdesk_token');
      location.hash = '#/login';
      location.reload();
      throw new Error('Session expired');
    }
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || 'Request failed');
    return data;
  },
  get(p) { return this.request(p); },
  post(p, body) { return this.request(p, { method: 'POST', body: JSON.stringify(body || {}) }); },
  put(p, body) { return this.request(p, { method: 'PUT', body: JSON.stringify(body || {}) }); },
  del(p) { return this.request(p, { method: 'DELETE' }); },
  async login(username, password) {
    const r = await this.request('/auth/login', { method: 'POST', body: JSON.stringify({ username, password }) });
    this.token = r.token;
    this.me = r.user;
    localStorage.setItem('vakalatdesk_token', r.token);
    return r;
  },
  logout() { return this.post('/auth/logout'); },
  async boot() {
    const t = localStorage.getItem('vakalatdesk_token');
    if (!t) return false;
    this.token = t;
    try {
      const r = await this.get('/auth/me');
      this.me = r.user;
      return true;
    } catch (e) { return false; }
  }
};
window.Api = Api;
