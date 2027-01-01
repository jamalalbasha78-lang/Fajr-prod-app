/* نواة تطبيق الأقسام: جلسة + ذاكرة قراءة + طابور عمليات دون اتصال + مزامنة + نبضة حضور. لا تعتمد على الواجهة. */
(function (root) {
  'use strict';
  const P = 'fd_'; let CFG = { apiUrl: '' }, FETCH = null, LS = null, flushing = false, pingT = null, flushT = null; const L = [];
  const get = (k, d) => { try { const v = LS.getItem(P + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } };
  const set = (k, v) => { try { LS.setItem(P + k, JSON.stringify(v)); return true; } catch (e) { return false; } };
  const del = k => { try { LS.removeItem(P + k); } catch (e) {} };
  const emit = ev => L.forEach(f => { try { f(ev); } catch (e) {} });
  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  function init(o) { CFG = o.cfg || CFG; FETCH = o.fetch || root.fetch.bind(root); LS = o.storage || root.localStorage; }
  const session = () => get('session', null);
  async function raw(fn, args, ms) {
    let r; const ctl = typeof AbortController !== 'undefined' ? new AbortController() : null; const t = ctl && setTimeout(() => ctl.abort(), ms || 25000);
    try { r = await FETCH(CFG.apiUrl, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ fn: fn, args: args || {} }), signal: ctl ? ctl.signal : undefined, redirect: 'follow' }); }
    catch (e) { const x = new Error('لا يوجد اتصال بالخادم.'); x.offline = true; throw x; } finally { if (t) clearTimeout(t); }
    let j; try { j = await r.json(); } catch (e) { const x = new Error('استجابة غير صالحة من الخادم.'); x.offline = true; throw x; }
    if (!j.ok) { const x = new Error(j.error || 'خطأ'); x.server = true; x.expired = /انتهت الجلسة|سجّل الدخول/.test(x.message); throw x; }
    return j.data;
  }
  async function call(fn, args) { const s = session(); return raw(fn, Object.assign({}, args || {}, s ? { token: s.token } : {})); }
  // ---- الجلسة ----
  async function requestCode(email, portal) { return raw('dRequestCode', { email: email, portal: portal }); }
  async function login(email, code, portal) { const dt = get('device', ''); const r = await raw('dLogin', { email: email, code: code, portal: portal, deviceToken: dt }); if (r.needCode) return r; if (r.deviceToken) set('device', r.deviceToken); set('session', { token: r.token, role: r.role, rep: r.rep, email: email, portal: portal }); startBeat(); return r; }
  async function loginPw(password) { const r = await raw('dLoginPw', { password: password }); set('session', { token: r.token, role: 'MANAGEMENT', rep: r.rep, email: '', portal: 'MANAGEMENT' }); startBeat(); return r; }
  async function logout() { const s = session(); stopBeat(); if (s) { try { await raw('dLogout', { token: s.token }, 6000); } catch (e) {} } del('session'); }
  // ---- القراءة: من الشبكة ثم تُحفظ، وعند الانقطاع من الذاكرة ----
  async function read(name, fn, args) {
    try { const d = await call(fn, args); set('c_' + name, { at: Date.now(), d: d }); return { data: d, stale: false, at: Date.now() }; }
    catch (e) { if (e.expired) throw e; const c = get('c_' + name, null); if (c && (e.offline || !e.server)) return { data: c.d, stale: true, at: c.at }; throw e; }
  }
  const cached = name => { const c = get('c_' + name, null); return c ? { data: c.d, stale: true, at: c.at } : null; };
  const patchCache = (name, fn) => { const c = get('c_' + name, null); if (!c) return; try { fn(c.d); set('c_' + name, c); } catch (e) {} };
  // ---- الكتابة: تدخل الطابور فوراً ثم تُرسل ----
  const queue = () => get('queue', []); const failed = () => get('failed', []);
  function write(fn, args, label, optimistic) {
    const q = queue(); q.push({ opId: 'o' + uid(), fn: fn, args: args || {}, label: label || fn, at: Date.now() }); if (!set('queue', q)) throw new Error('ذاكرة الجهاز ممتلئة — زامن أولاً.');
    if (optimistic) { try { optimistic(); } catch (e) {} } emit({ t: 'queue', n: q.length }); setTimeout(flush, 50); return q.length;
  }
  async function flush() {
    if (flushing) return { skipped: true }; const s = session(); if (!s) return { skipped: true }; let q = queue(); if (!q.length) return { sent: 0 };
    flushing = true; emit({ t: 'sync', on: true }); let sent = 0, bad = 0;
    try {
      while (q.length) {
        const batch = q.slice(0, 40); let res;
        try { res = await call('dOps', { ops: batch.map(o => ({ opId: o.opId, fn: o.fn, args: o.args })) }); }
        catch (e) { if (e.expired) emit({ t: 'expired' }); break; }
        const by = {}; (res.results || []).forEach(r => { by[r.opId] = r; });
        const f = failed(); batch.forEach(o => { const r = by[o.opId]; if (!r) return; if (r.ok) sent++; else { bad++; f.push({ opId: o.opId, fn: o.fn, args: o.args, label: o.label, at: o.at, error: r.error || 'فشل' }); } });
        set('failed', f.slice(-50)); const gone = {}; batch.forEach(o => { if (by[o.opId]) gone[o.opId] = 1; }); q = queue().filter(o => !gone[o.opId]); set('queue', q);
        if (!batch.some(o => by[o.opId])) break;
      }
    } finally { flushing = false; emit({ t: 'sync', on: false, sent: sent, bad: bad, left: queue().length }); }
    return { sent: sent, bad: bad, left: queue().length };
  }
  function dismissFailed(id) { set('failed', failed().filter(x => x.opId !== id)); emit({ t: 'queue', n: queue().length }); }
  function retryFailed(id) { const f = failed(); const o = f.find(x => x.opId === id); if (!o) return; set('failed', f.filter(x => x.opId !== id)); write(o.fn, o.args, o.label); }
  // ---- الحضور والمزامنة الدورية ----
  function startBeat() { stopBeat(); const beat = () => { if (!session()) return; if (typeof document !== 'undefined' && document.hidden) return; call('dPing', { app: 'mobile' }).then(() => emit({ t: 'online', on: true })).catch(e => { if (e.offline) emit({ t: 'online', on: false }); if (e.expired) emit({ t: 'expired' }); }); }; beat(); pingT = setInterval(beat, 30000); flushT = setInterval(flush, 20000); }
  function stopBeat() { if (pingT) clearInterval(pingT); if (flushT) clearInterval(flushT); pingT = flushT = null; }
  if (typeof window !== 'undefined') { window.addEventListener('online', () => setTimeout(flush, 300)); document.addEventListener('visibilitychange', () => { if (!document.hidden) flush(); }); }
  root.Dept = { init: init, session: session, call: call, requestCode: requestCode, login: login, loginPw: loginPw, logout: logout, read: read, cached: cached, patchCache: patchCache, write: write, flush: flush, queue: queue, failed: failed, dismissFailed: dismissFailed, retryFailed: retryFailed, on: f => L.push(f), startBeat: startBeat, stopBeat: stopBeat, _get: get, _set: set };
})(typeof window !== 'undefined' ? window : globalThis);
