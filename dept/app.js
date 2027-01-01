/* واجهة تطبيق الأقسام. تعتمد على Dept (api.js). تعمل دون اتصال: القراءة من الذاكرة والكتابة في الطابور. */
(function () {
  'use strict';
  const $ = id => document.getElementById(id);
  const E = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const DEPT = { SALES: 'المبيعات', PRICING: 'التسعير', PROCUREMENT: 'المشتريات والمستودع', PRODUCTION: 'الإنتاج', FINANCE: 'المالية', MANAGEMENT: 'الإدارة' };
  const STAGES = ['قص', 'تشكيل / ثني', 'لحام', 'تجميع', 'دهان', 'تغليف', 'جاهز للتسليم'];
  let S = { view: 'login', stack: [], d: {}, online: true, qn: 0, busy: false };
  const TOP = { home: 1, inbox: 1, wh: 1, pg: 1, mg: 1, users: 1 };
  const role = () => (Dept.session() || {}).role || '';
  const toast = (m, k) => { const t = $('toast'); t.textContent = m; t.className = 'show ' + (k || ''); clearTimeout(toast.t); toast.t = setTimeout(() => { t.className = ''; }, 3200); };
  const ago = ts => { const m = Math.round((Date.now() - ts) / 60000); return m < 1 ? 'الآن' : m < 60 ? 'قبل ' + m + ' د' : m < 1440 ? 'قبل ' + Math.round(m / 60) + ' س' : 'قبل ' + Math.round(m / 1440) + ' يوم'; };
  const stale = r => r && r.stale ? '<div class="note lock">⚠️ بيانات محفوظة على الجهاز — آخر تحديث ' + ago(r.at) + ' (لا يوجد اتصال)</div>' : '';
  const nav = (v, p) => { S.stack.push({ view: S.view, p: S.p }); S.view = v; S.p = p || {}; render(); };
  const back = () => { const x = S.stack.pop(); if (x) { S.view = x.view; S.p = x.p; render(); } else home(); };
  const home = () => { S.stack = []; S.view = 'home'; S.p = {}; render(); };
  const can = {
    wh: () => ['PROCUREMENT', 'PRODUCTION', 'FINANCE', 'MANAGEMENT'].indexOf(role()) !== -1,
    pg: () => true, mg: () => ['MANAGEMENT', 'FINANCE'].indexOf(role()) !== -1, pres: () => role() === 'MANAGEMENT'
  };
  // ---------- الإطار ----------
  function bar() {
    const b = $('bar'); const s = Dept.session(); if (!s) { b.style.display = 'none'; return; } b.style.display = 'flex';
    const pend = S.qn + Dept.failed().length;
    b.innerHTML = (!TOP[S.view] && S.view !== 'login' ? '<button class="ic" data-a="back">‹</button>' : '') + '<div class="bt"><b>' + E(S.title || DEPT[s.role] || '') + '</b><small>' + E(s.rep || '') + ' · <span class="dot ' + (S.online ? 'on' : 'off') + '"></span>' + (S.online ? 'متصل' : 'بدون اتصال') + '</small></div>' +
      (pend ? '<button class="pill ' + (Dept.failed().length ? 'warn' : 'pend') + '" data-a="queue">⏳ ' + pend + '</button>' : '') + '<button class="ic" data-a="menu">⋮</button>';
  }
  function tabs() {
    const el = $('nav'); const s = Dept.session(); if (!s) { el.style.display = 'none'; document.body.classList.remove('hasnav'); return; }
    const it = [['home', '🏠', 'الرئيسية'], ['inbox', '📨', 'المراسلات']]; if (can.wh()) it.push(['wh', '📦', 'المستودع']); it.push(['pg', '🏗️', 'التصنيع']); if (can.mg()) it.push(['mg', '✅', 'الاعتمادات']);
    const cur = S.view === 'pgp' ? 'pg' : S.view === 'mgp' ? 'mg' : S.view;
    el.style.display = 'flex'; document.body.classList.add('hasnav');
    el.innerHTML = it.map(x => '<button data-a="top" data-v="' + x[0] + '" class="' + (cur === x[0] ? 'on' : '') + '"><span>' + x[1] + (x[0] === 'inbox' && S.unread ? '<i class="nb">' + S.unread + '</i>' : '') + '</span>' + x[2] + '</button>').join('');
  }
  function render() { S.title = ''; const v = V[S.view]; if (v) v(); bar(); tabs(); }
  const V = {};
  // ---------- الدخول ----------
  V.login = () => {
    const p = S.p || {}; S.title = '';
    $('app').innerHTML = '<div class="login"><div class="logo">🏭</div><h2>تطبيق أقسام فجر</h2><p class="sub">الإشعارات والمستودع والإنتاج والاعتمادات</p>' +
      (p.step === 'code' ? '<p class="hint">أُرسل رمز إلى ' + E(p.masked || p.email) + '</p><input id="lcode" inputmode="numeric" placeholder="الرمز" autocomplete="one-time-code"><button class="btn" data-a="lgo">دخول</button><button class="btn ghost" data-a="lreset">رجوع</button>' :
        '<select id="lport" class="search">' + ['PROCUREMENT', 'PRODUCTION', 'FINANCE', 'SALES', 'PRICING', 'MANAGEMENT'].map(r => '<option value="' + r + '"' + (p.portal === r ? ' selected' : '') + '>' + DEPT[r] + '</option>').join('') + '</select>' +
        '<input id="lmail" type="email" placeholder="البريد الإلكتروني" value="' + E(p.email || '') + '" autocomplete="email"><input id="lpw" type="password" placeholder="كلمة مرور الإدارة" style="display:none"><button class="btn" data-a="lnext">متابعة</button>') + '</div>';
    const sel = $('lport'); if (sel) { const f = () => { const m = sel.value === 'MANAGEMENT'; $('lmail').style.display = m ? 'none' : ''; $('lpw').style.display = m ? '' : 'none'; }; sel.onchange = f; f(); }
  };
  async function doLogin(step) {
    try {
      if (step === 'next') { const portal = $('lport').value;
        if (portal === 'MANAGEMENT') { await Dept.loginPw($('lpw').value); return afterLogin(); }
        const email = $('lmail').value.trim(); const r = await Dept.login(email, '', portal);
        if (r.needCode) { try { await Dept.requestCode(email, portal); } catch (e) { return toast(e.message, 'warn'); } S.p = { step: 'code', email: email, portal: portal, masked: r.masked }; return render(); }
        return afterLogin(); }
      const r = await Dept.login(S.p.email, $('lcode').value.trim(), S.p.portal); if (r.needCode) return toast('أدخل الرمز.', 'warn'); afterLogin();
    } catch (e) { toast(e.message, 'warn'); }
  }
  function afterLogin() { Dept.flush(); home(); }
  // ---------- الرئيسية ----------
  V.home = async () => {
    const s = Dept.session(); S.title = DEPT[s.role];
    const r = await load('home', 'dHome'); const h = r ? r.data : null; if (S.view !== 'home') return;
    S.unread = h ? h.unread : 0; const sc = (label, v, extra) => '<button class="chip sc" data-a="go" data-v="' + v + '" ' + (extra || '') + '>' + label + '</button>';
    const sec = (ico, title, v, sub, chips) => '<div class="card"><button class="tile" data-a="go" data-v="' + v + '"><span class="ti">' + ico + '</span><span><b>' + title + '</b><br><small class="sub">' + E(sub || '') + '</small></span></button>' + (chips ? '<div class="chips">' + chips + '</div>' : '') + '</div>';
    let out = sec('📨', 'المراسلات', 'inbox', h ? (h.unread ? h.unread + ' جديدة · ' : '') + h.open + ' مفتوحة' : '', sc('✏️ رسالة جديدة', 'inbox', 'data-tab="in"'));
    if (can.wh()) out += sec('📦', 'المستودع والمشتريات', 'wh', h && h.wh ? h.wh.pos + ' أمر شراء مفتوح' : '', (h && h.wh && h.wh.low ? sc('⚠️ تحت الحد (' + h.wh.low + ')', 'wh', 'data-tab="inv" data-low="1"') : '') + sc('أوامر الشراء', 'wh', 'data-tab="po"') + sc('التسليم', 'wh', 'data-tab="dn"') + sc('الحركات', 'wh', 'data-tab="mv"'));
    out += sec('🏗️', 'متابعة التصنيع', 'pg', 'التقدّم حسب المشروع والبند والمرحلة', '');
    if (can.mg()) out += sec('✅', 'المشاريع والاعتمادات', 'mg', 'مراجعة واعتماد ورفض وتعديل', '');
    if (can.pres()) out += sec('👥', 'مستخدمو الأقسام', 'users', 'إيقاف وتفعيل ودعوة وتصفير الأجهزة', '');
    $('app').innerHTML = stale(r) + out + '<div id="pres"></div>';
    if (can.pres()) presence();
  };
  async function presence() { try { const r = await Dept.read('pres', 'dPresence'); const el = $('pres'); if (!el) return; el.innerHTML = '<h4 class="sec">الأقسام الآن</h4><div class="chips">' + r.data.depts.map(d => '<span class="chip ' + (d.online ? 'onl' : '') + '"><span class="dot ' + (d.online ? 'on' : 'off') + '"></span>' + E(d.label) + (d.online ? ' (' + d.online + ')' : (d.lastAgo != null ? ' · ' + (d.lastAgo < 3600 ? Math.round(d.lastAgo / 60) + ' د' : '+1 س') : '')) + '</span>').join('') + '</div>' + (r.stale ? '<p class="hint">آخر حالة محفوظة.</p>' : ''); } catch (e) {} }
  // قراءة «اعرض المحفوظ فوراً ثم حدّث في الخلفية»: الشاشة لا تنتظر الخادم إن كانت لدينا نسخة محفوظة
  const BYP = {};
  async function load(name, fn, args) {
    const c = Dept.cached(name);
    if (c) {
      if (BYP[name]) { delete BYP[name]; return { data: c.data, stale: false, at: c.at }; }
      Dept.read(name, fn, args).then(r => { S.online = !r.stale; bar(); if (r.stale) { if (!/بيانات محفوظة على الجهاز/.test($('app').textContent)) $('app').insertAdjacentHTML('afterbegin', stale({ stale: true, at: c.at })); return; } if (JSON.stringify(r.data) !== JSON.stringify(c.data) && !r.stale) { const ae = document.activeElement; if (ae && /INPUT|TEXTAREA|SELECT/.test(ae.tagName) && !$('sheet').className) return; if ($('sheet').className) return; BYP[name] = 1; render(); } }).catch(e => { if (e.expired) expired(); else if (e.offline) { S.online = false; bar(); if (!/بيانات محفوظة على الجهاز/.test($('app').textContent)) $('app').insertAdjacentHTML('afterbegin', stale({ stale: true, at: c.at })); } });
      return { data: c.data, stale: false, at: c.at };
    }
    try { S.busy = true; const r = await Dept.read(name, fn, args); S.busy = false; S.online = !r.stale; return r; } catch (e) { S.busy = false; if (e.expired) return expired(); toast(e.message, 'warn'); return null; }
  }
  function expired() { Dept.stopBeat(); S.p = { portal: (Dept.session() || {}).portal }; S.view = 'login'; render(); toast('انتهت الجلسة — سجّل الدخول (عملياتك المحفوظة لن تضيع).', 'warn'); return null; }
  // ---------- المراسلات ----------
  V.inbox = async () => {
    S.title = 'المراسلات'; const tab = (S.p && S.p.tab) || 'in'; const r = await load('inbox', 'dmInbox'); if (!r || S.view !== 'inbox') return; const d = r.data; const list = tab === 'in' ? d.inbox : d.sent;
    $('app').innerHTML = stale(r) + '<div class="tabs"><button class="tab ' + (tab === 'in' ? 'on' : '') + '" data-a="tab" data-t="in">الوارد' + (d.unread ? ' (' + d.unread + ')' : '') + '</button><button class="tab ' + (tab === 'out' ? 'on' : '') + '" data-a="tab" data-t="out">الصادر</button></div>' +
      '<div class="list">' + (list.length ? list.map(m => '<div class="card pj msg ' + (tab === 'in' && !m.read ? 'unread' : '') + '" data-a="msg" data-id="' + E(m.id) + '"><div class="row"><b>' + E(m.subject) + '</b><span class="tag ' + (m.status === 'done' ? 'ok' : 'new') + '">' + (m.kind === 'request' ? 'طلب' : m.kind === 'alert' ? 'تنبيه' : 'رسالة') + (m.status === 'done' ? ' ✓' : '') + '</span></div><div class="sub small">' + E(tab === 'in' ? 'من ' + (m.fromName || DEPT[m.from] || m.from) + ' (' + (DEPT[m.from] || 'النظام') + ')' : 'إلى ' + (DEPT[m.to] || m.to)) + ' · ' + E(String(m.at).slice(0, 16).replace('T', ' ')) + (m.project ? ' · ' + E(m.project) : '') + '</div></div>').join('') : '<div class="empty">لا توجد رسائل.</div>') + '</div><div class="fabrow"><button class="fab" data-a="compose">✏️ رسالة جديدة</button>' + (role() === 'MANAGEMENT' ? '<button class="fab alt" data-a="purge">🧹 تفريغ</button>' : '') + '</div>';
    S.d.inbox = d;
  };
  function msgSheet(id) {
    const d = S.d.inbox; const m = (d.inbox.concat(d.sent)).find(x => x.id === id); if (!m) return; const mine = d.inbox.some(x => x.id === id);
    if (mine && !m.read) { Dept.write('dmMark', { ids: [id], action: 'read' }, 'قراءة رسالة', () => { m.read = true; Dept.patchCache('inbox', c => { const x = c.inbox.find(y => y.id === id); if (x) x.read = true; c.unread = Math.max(0, c.unread - 1); }); }); }
    sheet(E(m.subject), '<div class="sub small">' + E((m.fromName || '') + ' · ' + (DEPT[m.from] || 'النظام') + ' ← ' + (DEPT[m.to] || m.to) + ' · ' + String(m.at).slice(0, 16).replace('T', ' ')) + '</div>' + (m.project ? '<div class="chips"><span class="chip">🏗️ ' + E(m.project) + '</span></div>' : '') + '<p style="white-space:pre-wrap">' + E(m.body) + '</p>' +
      (m.items && m.items.length ? '<h4 class="sec">البنود المطلوبة</h4>' + m.items.map(i => '<div class="row card" style="margin-bottom:6px"><span>' + E(i.name) + '</span><b>' + E(i.qty || '') + ' ' + E(i.unit || '') + '</b></div>').join('') : '') + (m.status === 'done' ? '<p class="tag ok">أُنجزت بواسطة ' + E(m.doneBy) + '</p>' : ''),
      mine ? [m.status === 'done' ? ['إعادة فتح', 'alt', () => msgMark(id, 'reopen')] : ['تمت المعالجة ✓', '', () => msgMark(id, 'done')], ['رد', 'alt', () => { closeSheet(); compose({ to: m.from, subject: 'رد: ' + m.subject, project: m.projectId }); }]] : []);
  }
  function purgeSheet() {
    const go = (mode, label) => { if (!S.online) return toast('التفريغ يحتاج اتصالاً بالإنترنت.', 'warn'); if (!confirm(label + ' — لا يمكن التراجع. متأكد؟')) return; Dept.call('dmPurge', { mode: mode }).then(r => { closeSheet(); Dept._set('c_inbox', null); toast('تم حذف ' + r.removed + ' رسالة (بقي ' + r.left + ')', 'ok'); render(); }).catch(e => toast(e.message, 'warn')); };
    sheet('🧹 تفريغ الرسائل', '<div class="sub small">يحذف الرسائل من سجلّ كل الأقسام نهائياً.</div>', [['المعالَجة فقط ✓', '', () => go('done', 'حذف الرسائل المعالَجة')], ['الأقدم من 30 يوماً', 'alt', () => go('old', 'حذف الرسائل الأقدم من 30 يوماً')], ['حذف الكل', 'alt', () => go('all', 'حذف كل الرسائل')]]);
  }
  function msgMark(id, action) { Dept.write('dmMark', { ids: [id], action: action }, action === 'done' ? 'إنجاز رسالة' : 'إعادة فتح', () => Dept.patchCache('inbox', c => { const x = c.inbox.find(y => y.id === id); if (x) { x.status = action === 'done' ? 'done' : 'new'; } })); closeSheet(); toast('حُفظ — سيُرسل عند الاتصال.', 'ok'); render(); }
  async function compose(pre) {
    pre = pre || {}; const pj = Dept.cached('projects') || null; let projs = pj ? pj.data : []; try { projs = (await Dept.read('projects', 'dProjects')).data; } catch (e) {}
    const me = role(); const dd = Object.keys(DEPT).filter(r => r !== me);
    sheet('رسالة جديدة', '<div class="form"><label>إلى القسم<div class="chips">' + dd.map(r => '<label class="chip sel"><input type="checkbox" class="cto" value="' + r + '"' + (pre.to === r ? ' checked' : '') + '> ' + DEPT[r] + '</label>').join('') + '</div></label>' +
      '<label>المشروع (اختياري)<select id="cpj"><option value="">—</option>' + projs.map(p => '<option value="' + E(p.id) + '"' + (pre.project === p.id ? ' selected' : '') + '>' + E(p.title) + '</option>').join('') + '</select></label>' +
      '<label>الموضوع<input id="csub" value="' + E(pre.subject || '') + '"></label><label>النص<textarea id="cbody" rows="4"></textarea></label>' +
      '<label class="chip sel" style="align-self:flex-start"><input type="checkbox" id="curg"> 🔔 عاجلة (تصل بالبريد أيضاً)</label><details class="adv"><summary>طلب احتياج / مواد (اختياري)</summary><div id="citems"></div><button type="button" class="btn alt" data-a="cadd">+ بند</button></details></div>',
      [['إرسال', '', () => {
        const to = [...document.querySelectorAll('.cto:checked')].map(x => x.value); if (!to.length) return toast('اختر القسم المستلم.', 'warn');
        const items = [...document.querySelectorAll('#citems .crow')].map(r => ({ name: r.querySelector('.in').value.trim(), qty: Number(r.querySelector('.iq').value) || 0, unit: r.querySelector('.iu').value.trim() })).filter(x => x.name);
        const subject = $('csub').value.trim(), body = $('cbody').value.trim(); if (!subject && !body) return toast('اكتب الموضوع أو النص.', 'warn');
        Dept.write('dmSend', { msg: { to: to, subject: subject, body: body, projectId: $('cpj').value, items: items, urgent: !!$('curg').checked, kind: items.length ? 'request' : 'msg' } }, 'رسالة إلى ' + to.map(r => DEPT[r]).join('، '));
        closeSheet(); toast(S.online ? 'جارٍ الإرسال…' : 'حُفظت — ستُرسل عند عودة الاتصال.', 'ok'); }]]);
  }
  // ---------- المستودع ----------
  V.wh = async () => {
    S.title = 'المستودع والمشتريات'; const tab = (S.p && S.p.tab) || 'inv'; const r = await load('wh', 'whData'); if (!r || S.view !== 'wh') return; const d = r.data; S.d.wh = d; const q = ((S.p && S.p.q) || '').toLowerCase();
    let body = '';
    if (tab === 'inv') { const low = S.p && S.p.low; const l = d.inv.filter(x => (!low || x.low) && (!q || (x.name + ' ' + x.code).toLowerCase().indexOf(q) !== -1)).slice(0, 150);
      body = '<input class="search" id="whq" placeholder="بحث بالاسم أو الرمز" value="' + E((S.p && S.p.q) || '') + '"><div class="chips"><button class="tab ' + (low ? 'on' : '') + '" data-a="lowtog">تحت الحد الأدنى (' + d.low + ')</button></div><div class="list">' +
        l.map(x => '<div class="card item"><div class="ib" data-a="adj" data-c="' + E(x.code) + '"><b>' + E(x.name) + '</b><div class="sub small">' + E(x.code) + (x.sup ? ' · ' + E(x.sup) : '') + '</div></div><div class="qty ' + (x.low ? 'lowq' : '') + '">' + E(x.stock) + '<small> ' + E(x.unit) + '</small></div></div>').join('') + (l.length ? '' : '<div class="empty">لا نتائج.</div>') + '</div>' + (d.canEdit ? '<div class="fabrow"><button class="fab" data-a="adjnew">+ صنف / توريد</button></div>' : ''); }
    else if (tab === 'po') body = '<div class="list">' + (d.pos.length ? d.pos.map(p => '<div class="card"><div class="row"><b>' + E(p.no) + ' — ' + E(p.sup) + '</b><span class="tag new">' + E(p.status) + '</span></div><div class="sub small">' + E(p.project || '') + (p.expected ? ' · متوقع ' + E(p.expected) : '') + '</div><div class="chips">' + p.items.map(i => '<span class="chip">' + E(i.name) + ' ×' + E(i.qty) + '</span>').join('') + '</div>' + (d.canEdit && /الإرسال/.test(p.status) ? '<button class="btn" style="margin-top:8px" data-a="recv" data-no="' + E(p.no) + '">استلام في المستودع</button>' : '') + '</div>').join('') : '<div class="empty">لا توجد أوامر شراء مفتوحة.</div>') + '</div>';
    else if (tab === 'dn') body = (d.canEdit ? '<button class="btn" data-a="deliver">+ تسليم مواد لمشروع</button>' : '') + '<div class="list" style="margin-top:10px">' + d.dns.map(x => '<div class="card"><div class="row"><b>' + E(x.name) + ' ×' + E(x.qty) + '</b><span class="sub small">' + E(x.no) + '</span></div><div class="sub small">' + E(x.project) + ' · ' + E(x.receiver) + ' · ' + E(String(x.at).slice(0, 16)) + '</div></div>').join('') + '</div>';
    else body = '<div class="list">' + d.moves.map(x => '<div class="card"><div class="row"><b>' + E(x.name) + '</b><b class="' + (x.qty < 0 ? 'neg' : 'pos') + '">' + (x.qty > 0 ? '+' : '') + E(x.qty) + '</b></div><div class="sub small">' + E(x.type) + ' · ' + E(x.at) + (x.project ? ' · ' + E(x.project) : '') + '</div></div>').join('') + '</div>';
    $('app').innerHTML = stale(r) + '<div class="tabs">' + [['inv', 'الأصناف'], ['po', 'أوامر الشراء'], ['dn', 'التسليم'], ['mv', 'الحركات']].map(t => '<button class="tab ' + (tab === t[0] ? 'on' : '') + '" data-a="tab" data-t="' + t[0] + '">' + t[1] + '</button>').join('') + '</div>' + body;
    const inp = $('whq'); if (inp) inp.oninput = () => { S.p.q = inp.value; clearTimeout(inp.t); inp.t = setTimeout(() => { V.wh(); setTimeout(() => { const i = $('whq'); if (i) { i.focus(); i.setSelectionRange(i.value.length, i.value.length); } }, 0); }, 250); };
  };
  function adjSheet(code) {
    const it = code ? S.d.wh.inv.find(x => x.code === code) : null; const ed = S.d.wh.canEdit;
    sheet(it ? E(it.name) : 'صنف جديد / توريد', (it ? '<p>الرصيد الحالي: <b>' + E(it.stock) + ' ' + E(it.unit) + '</b> · الحد الأدنى ' + E(it.min) + '</p>' : '') + '<div class="form">' + (it ? '' : '<label>الاسم<input id="an"></label><label>الرمز (اختياري)<input id="ac"></label><label>الوحدة<input id="au" value="حبة"></label>') +
      '<label>نوع الحركة<select id="at"><option value="1">توريد / جرد بالزيادة (+)</option><option value="-1">صرف / جرد بالنقص (−)</option><option value="0">تعيين الرصيد بعد الجرد (=)</option></select></label><label>الكمية<input id="aq" type="number" inputmode="decimal" min="0" step="any"></label><label>الحد الأدنى (اختياري)<input id="am" type="number" inputmode="decimal" min="0"></label><label>ملاحظة<input id="ano"></label></div>',
      ed ? [['حفظ الحركة', '', () => {
        const q = Number($('aq').value); const t = Number($('at').value); const name = it ? it.name : $('an').value.trim(); const cd = it ? it.code : $('ac').value.trim(); if (!name && !cd) return toast('اكتب اسم الصنف.', 'warn'); if (!(q >= 0) || (t !== 0 && !q)) return toast('اكتب الكمية.', 'warn');
        const delta = t === 0 ? (q - (it ? it.stock : 0)) : t * q; const a = { code: cd, name: name, unit: it ? it.unit : $('au').value.trim(), delta: delta, note: $('ano').value.trim() + (t === 0 ? ' (جرد: تعيين الرصيد ' + q + ')' : '') }; if ($('am').value !== '') a.min = Number($('am').value);
        Dept.write('whAdjust', a, 'مستودع: ' + name + ' ' + (delta > 0 ? '+' : '') + delta, () => { if (it) Dept.patchCache('wh', c => { const x = c.inv.find(y => y.code === it.code); if (x) { x.stock += delta; x.low = x.min > 0 && x.stock <= x.min; } }); });
        closeSheet(); toast('حُفظت الحركة.', 'ok'); setTimeout(render, 80); }]] : []);
  }
  function deliverSheet() {
    const d = S.d.wh; const pj = (Dept.cached('projects') || { data: [] }).data;
    Dept.read('projects', 'dProjects').catch(() => {});
    sheet('تسليم مواد لمشروع', '<div class="form"><label>المشروع<select id="dp">' + pj.map(p => '<option value="' + E(p.id) + '">' + E(p.title) + '</option>').join('') + '</select></label><label>المستلم<input id="dr"></label><label>الموقع (اختياري)<input id="dl"></label><label>ملاحظة<input id="dno"></label>' +
      '<label>الصنف<select id="di">' + d.inv.filter(x => x.stock > 0).map(x => '<option value="' + E(x.code) + '">' + E(x.name) + ' (المتاح ' + E(x.stock) + ')</option>').join('') + '</select></label><label>الكمية<input id="dq" type="number" inputmode="decimal" min="0"></label></div><p class="hint">لتسليم أكثر من صنف كرّر العملية.</p>',
      [['حفظ التسليم', '', () => { const pid = $('dp').value, rc = $('dr').value.trim(), code = $('di').value, q = Number($('dq').value); if (!pid) return toast('اختر المشروع (يلزم اتصال مرة واحدة لتحميل المشاريع).', 'warn'); if (!rc) return toast('اكتب اسم المستلم.', 'warn'); if (!(q > 0)) return toast('اكتب الكمية.', 'warn');
        const it = d.inv.find(x => x.code === code); Dept.write('whDeliver', { projectId: pid, d: { receiver: rc, note: $('dno').value.trim(), items: [{ code: code, name: it ? it.name : '', qty: q, loc: $('dl').value.trim() }] } }, 'تسليم ' + (it ? it.name : '') + ' ×' + q, () => Dept.patchCache('wh', c => { const x = c.inv.find(y => y.code === code); if (x) { x.stock = Math.max(0, x.stock - q); x.low = x.min > 0 && x.stock <= x.min; } }));
        closeSheet(); toast('حُفظ التسليم.', 'ok'); setTimeout(render, 80); }]]);
  }
  // ---------- متابعة التصنيع ----------
  V.pg = async () => {
    S.title = 'متابعة التصنيع'; const r = await load('pgList', 'pgProjects'); if (!r || S.view !== 'pg') return; const d = r.data;
    $('app').innerHTML = stale(r) + '<div class="list">' + (d.projects.length ? d.projects.map(p => '<div class="card pj" data-a="pgopen" data-id="' + E(p.id) + '"><div class="row"><b>' + E(p.title) + '</b><b>' + p.pct + '٪</b></div><div class="bar"><i style="width:' + p.pct + '%"></i></div><div class="sub small">' + E(p.client) + ' · ' + p.items + ' بند' + (p.issues ? ' · <span style="color:#b91c1c">⚠️ ' + p.issues + ' بلاغ</span>' : '') + '</div></div>').join('') : '<div class="empty">لا توجد مشاريع.</div>') + '</div>';
  };
  V.pgp = async () => {
    const id = S.p.id; const r = await load('pg_' + id, 'pgGet', { projectId: id }); if (!r || S.view !== 'pgp') return; const d = r.data; S.d.pgp = d; S.title = d.project.title;
    const rp = d.report || {}; const rep = '<div class="card ' + (rp.at ? '' : 'dim') + '"><div class="row"><b>📄 تقرير الإنتاج</b><span class="tag ' + (rp.approved ? 'ok' : 'new') + '">' + (rp.approved ? 'معتمد' : rp.at ? 'بانتظار الاعتماد' : 'لم يُرفع') + '</span></div>' + (rp.at ? '<div class="sub small">رُفع ' + E(String(rp.at).slice(0, 16).replace('T', ' ')) + ' · المالية ' + (rp.fin ? '✓' : '○') + ' · الإدارة ' + (rp.mgmt ? '✓' : '○') + '</div><p>' + E(rp.summary) + '</p>' : '<div class="sub small">لم يرفع الإنتاج تقريراً بعد.</div>') + '</div>';
    $('app').innerHTML = stale(r) + rep + '<div class="card"><div class="row"><b>الإنجاز الكلي</b><b>' + d.pct + '٪</b></div><div class="bar"><i style="width:' + d.pct + '%"></i></div>' + (d.canEdit ? '<div class="ia2" style="margin-top:8px"><button class="btn alt" data-a="pgissue" data-k="">⚠️ بلاغ مشكلة</button><button class="btn alt" data-a="pgphoto" data-k="">📷 صورة</button><button class="btn" data-a="pgsubmit">رفع تقرير الإنتاج</button></div>' : '') + '</div>' +
      '<div class="list" style="margin-top:10px">' + d.items.map(it => { const done = STAGES.filter(sg => it.done[sg] && it.done[sg].q >= it.qty).length; return '<div class="card"><div class="row"><b>' + E(it.kind) + ' — ' + E(it.label) + '</b><span class="tag ' + (done === STAGES.length ? 'ok' : 'new') + '">× ' + E(it.qty) + '</span></div>' + (it.info ? '<div class="sub small">' + E(it.info) + '</div>' : '') + (d.canEdit ? '<button class="lnk" data-a="pgphoto" data-k="' + E(it.key) + '">📷 صورة لهذا البند</button>' : '') + '<div class="stg">' + STAGES.map(sg => { const q = it.done[sg] ? it.done[sg].q : 0; const full = q >= it.qty; return '<button class="sg ' + (full ? 'full' : q ? 'part' : '') + '" data-a="pgset" data-k="' + E(it.key) + '" data-s="' + E(sg) + '">' + E(sg) + (q && !full ? ' ' + q : '') + '</button>'; }).join('') + '</div></div>'; }).join('') + '</div>' +
      (d.photos && d.photos.length ? '<h4 class="sec">الصور (' + d.photos.length + ')</h4><div class="gal">' + d.photos.map(p => '<button class="ph" data-a="phview" data-id="' + E(p.id) + '"><span>📷</span><small>' + E(p.label || 'عام') + '</small></button>').join('') + '</div>' : '') +
      (d.issues.length ? '<h4 class="sec">البلاغات</h4>' + d.issues.map(i => '<div class="card ' + (i.done ? 'dim' : '') + '"><div class="row"><b>' + E(i.label || 'عام') + '</b>' + (i.done ? '<span class="tag ok">تم</span>' : (d.canEdit ? '<button class="lnk" data-a="pgres" data-id="' + E(i.id) + '">تمت المعالجة</button>' : '')) + '</div><div>' + E(i.text) + '</div><div class="sub small">' + E(i.by) + ' · ' + E(String(i.at).slice(0, 16).replace('T', ' ')) + '</div></div>').join('') : '');
  };
  function stageSheet(key, stage) {
    const d = S.d.pgp; const it = d.items.find(x => x.key === key); if (!it) return; const cur = it.done[stage] ? it.done[stage].q : 0;
    if (!d.canEdit) return toast('عرض فقط.', 'warn');
    sheet(E(it.label) + ' — ' + E(stage), '<p>الكمية الكلية: <b>' + E(it.qty) + '</b> · المنجز: <b>' + E(cur) + '</b></p><div class="form"><label>الكمية المنجزة في هذه المرحلة<input id="sq" type="number" inputmode="decimal" min="0" max="' + E(it.qty) + '" step="any" value="' + E(cur) + '"></label><label>ملاحظة<input id="sn"></label></div>',
      [['تم الكل (' + it.qty + ')', '', () => saveStage(it, stage, it.qty)], ['حفظ الكمية', 'alt', () => saveStage(it, stage, Number($('sq').value))], ['إلغاء الإنجاز', 'danger', () => saveStage(it, stage, 0)]]);
  }
  function saveStage(it, stage, q) {
    if (!(q >= 0) || q > it.qty) return toast('الكمية يجب أن تكون بين 0 و ' + it.qty, 'warn'); const pid = S.p.id; const note = ($('sn') || {}).value || '';
    Dept.write('pgSet', { projectId: pid, key: it.key, stage: stage, qty: q, note: note }, it.label + ' · ' + stage + ' ' + q, () => Dept.patchCache('pg_' + pid, c => { const x = c.items.find(y => y.key === it.key); if (x) { if (q === 0) delete x.done[stage]; else x.done[stage] = { q: q, at: new Date().toISOString(), by: 'أنا' }; } }));
    closeSheet(); toast('حُفظ.', 'ok'); setTimeout(render, 80);
  }
  function issueSheet(key) {
    sheet('بلاغ مشكلة', '<div class="form"><label>وصف المشكلة<textarea id="it" rows="4"></textarea></label></div>', [['إرسال البلاغ', '', () => { const t = $('it').value.trim(); if (t.length < 3) return toast('اكتب وصف المشكلة.', 'warn'); Dept.write('pgIssue', { projectId: S.p.id, key: key || '', text: t }, 'بلاغ إنتاج'); closeSheet(); toast('حُفظ البلاغ.', 'ok'); }]]);
  }
  // ---------- المشاريع والاعتمادات (الإدارة/المالية) ----------
  V.mg = async () => {
    S.title = 'المشاريع والاعتمادات'; const r = await load('mgList', 'mgProjects'); if (!r || S.view !== 'mg') return; const d = r.data; S.d.mg = d; const q = ((S.p && S.p.q) || '').toLowerCase();
    const l = d.projects.filter(p => !q || (p.title + ' ' + p.client).toLowerCase().indexOf(q) !== -1);
    $('app').innerHTML = stale(r) + '<input class="search" id="mgq" placeholder="بحث عن مشروع" value="' + E((S.p && S.p.q) || '') + '"><div class="list" style="margin-top:8px">' + l.map(p => '<div class="card pj" data-a="mgopen" data-id="' + E(p.id) + '"><div class="row"><b>' + E(p.title) + '</b><span class="tag new">' + E(p.status || '—') + '</span></div><div class="sub small">' + E(p.client) + (p.region ? ' · ' + E(p.region) : '') + (p.rep ? ' · ' + E(p.rep) : '') + '</div><div class="chips">' + [['سعر', p.ap.price], ['مشتريات', p.ap.purchase], ['تصنيع', p.ap.mfg]].map(a => '<span class="chip ' + (a[1] ? 'okc' : '') + '">' + (a[1] ? '✓ ' : '○ ') + a[0] + '</span>').join('') + '</div></div>').join('') + (l.length ? '' : '<div class="empty">لا نتائج.</div>') + '</div>';
    const i = $('mgq'); if (i) i.oninput = () => { S.p.q = i.value; clearTimeout(i.t); i.t = setTimeout(() => { V.mg(); setTimeout(() => { const j = $('mgq'); if (j) { j.focus(); j.setSelectionRange(j.value.length, j.value.length); } }, 0); }, 250); };
  };
  V.mgp = () => {
    const p = (S.d.mg.projects || []).find(x => x.id === S.p.id); if (!p) return home(); S.title = p.title; const M = role() === 'MANAGEMENT'; const F = role() === 'FINANCE';
    const tog = (label, on, field, ok) => '<div class="card row"><span>' + label + '</span>' + (ok ? '<button class="btn ' + (on ? '' : 'alt') + '" style="width:auto;padding:8px 16px" data-a="mgap" data-f="' + field + '" data-v="' + (on ? 0 : 1) + '">' + (on ? '✓ معتمد (إلغاء)' : 'اعتماد') + '</button>' : '<span class="tag ' + (on ? 'ok' : 'new') + '">' + (on ? 'معتمد' : 'غير معتمد') + '</span>') + '</div>';
    const rep = (label, type, o) => '<div class="card"><b>' + label + '</b><div class="chips">' + [['FIN', 'المالية', o.fin, F || M], ['MGMT', 'الإدارة', o.mgmt, M]].map(x => '<button class="chip ' + (x[2] ? 'okc' : '') + '" ' + (x[3] ? 'data-a="mgrep" data-t="' + type + '" data-d="' + x[0] + '" data-v="' + (x[2] ? 0 : 1) + '"' : 'disabled') + '>' + (x[2] ? '✓ ' : '○ ') + x[1] + '</button>').join('') + '</div></div>';
    $('app').innerHTML = '<div class="card"><b>' + E(p.title) + '</b><div class="sub">' + E(p.client) + ' · ' + E(p.region) + ' · ' + E(p.rep) + '</div><div class="sub small">' + E(p.status) + ' · ' + p.items + ' بند</div>' + (p.rejectedReason ? '<div class="note lock">سبب الرفض: ' + E(p.rejectedReason) + '</div>' : '') + (p.prodAt ? '<div class="note">📄 تقرير الإنتاج رُفع ' + E(String(p.prodAt).slice(0, 16).replace('T', ' ')) + '<br>' + E(p.prodSummary) + '</div>' : '') + (p.procSummary ? '<div class="sub small">المشتريات: ' + E(p.procSummary) + '</div>' : '') + '</div>' +
      '<h4 class="sec">الاعتمادات</h4>' + tog('اعتماد السعر (الإدارة العامة)', p.ap.price, 'priceApproved', M) + tog('اعتماد المشتريات', p.ap.purchase, 'purchaseApproved', M || F) + tog('اعتماد التصنيع (فتح المشروع للإنتاج)', p.ap.mfg, 'mfgApproved', M || F) + rep('تقرير التصنيع', 'MANUFACTURING', p.mfgRep) + rep('تقرير المشتريات والمستودع', 'PROCUREMENT', p.procRep) +
      '<div class="ia2" style="margin-top:10px"><button class="btn alt" data-a="pgopen2" data-id="' + E(p.id) + '">🏗️ تقدّم التصنيع</button>' + (M ? '<button class="btn alt" data-a="mgedit">✏️ تعديل البيانات</button>' : '') + '</div>' + (M ? '<button class="btn danger" style="margin-top:8px" data-a="mgrej">رفض المشروع…</button>' : '');
  };
  function mgSet(field, v) { const id = S.p.id; Dept.write('mgApprove', { projectId: id, field: field, value: !!v }, 'اعتماد ' + field + ' ' + (v ? '✓' : '✗'), () => { Dept.patchCache('mgList', c => { const p = c.projects.find(x => x.id === id); if (p) p.ap[{ priceApproved: 'price', purchaseApproved: 'purchase', mfgApproved: 'mfg' }[field]] = !!v; }); S.d.mg = Dept.cached('mgList').data; }); toast('حُفظ — يُنفَّذ عند الاتصال.', 'ok'); render(); }

  // ---------- الصور ----------
  function shrink(file, max, q) {
    return new Promise((res, rej) => { const fr = new FileReader(); fr.onerror = () => rej(new Error('تعذّرت قراءة الصورة.')); fr.onload = () => { const im = new Image(); im.onerror = () => rej(new Error('ملف الصورة غير صالح.')); im.onload = () => { const k = Math.min(1, max / Math.max(im.width, im.height)); const c = document.createElement('canvas'); c.width = Math.round(im.width * k); c.height = Math.round(im.height * k); c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); res(c.toDataURL('image/jpeg', q)); }; im.src = fr.result; }; fr.readAsDataURL(file); });
  }
  function pickPhoto(key) {
    const i = document.createElement('input'); i.type = 'file'; i.accept = 'image/*'; i.setAttribute('capture', 'environment');
    i.onchange = async () => { const f = i.files[0]; if (!f) return; try { let u = await shrink(f, 1280, 0.68); if (u.length > 430000) u = await shrink(f, 960, 0.6); if (u.length > 440000) return toast('الصورة كبيرة حتى بعد الضغط.', 'warn');
      sheet('إضافة صورة', '<img src="' + u + '" style="width:100%;border-radius:10px"><div class="form"><label>وصف (اختياري)<input id="pc"></label></div>', [['حفظ الصورة', '', () => { try { Dept.write('pgPhoto', { projectId: S.p.id, key: key || '', dataUrl: u, caption: $('pc').value.trim() }, 'صورة ' + (key ? 'لبند' : 'عامة')); closeSheet(); toast(S.online ? 'جارٍ رفع الصورة…' : 'حُفظت — سترفع عند الاتصال.', 'ok'); } catch (e) { toast(e.message, 'warn'); } }]]); } catch (e) { toast(e.message, 'warn'); } };
    i.click();
  }
  async function viewPhoto(id) {
    sheet('صورة', '<p class="hint">جارٍ التحميل…</p>', []); try { const r = await Dept.call('pgPhotoGet', { projectId: S.p.id, id: id });
      sheet(E(r.label || 'صورة'), '<img src="' + r.data + '" style="width:100%;border-radius:10px"><p>' + E(r.caption) + '</p><div class="sub small">' + E(r.by) + ' · ' + E(String(r.at).slice(0, 16).replace('T', ' ')) + '</div>', role() === 'MANAGEMENT' ? [['حذف الصورة', 'danger', () => { if (!confirm('حذف الصورة؟')) return; Dept.write('pgPhotoDel', { projectId: S.p.id, id: id }, 'حذف صورة'); closeSheet(); toast('سيُحذف عند الاتصال.', 'ok'); }]] : []); }
    catch (e) { closeSheet(); toast(e.offline ? 'الصورة تتطلب اتصالاً.' : e.message, 'warn'); }
  }
  // ---------- المستخدمون (الإدارة) ----------
  V.users = async () => {
    S.title = 'مستخدمو الأقسام'; const r = await load('users', 'muList'); if (!r || S.view !== 'users') return; S.d.users = r.data.users;
    $('app').innerHTML = stale(r) + '<div class="fabrow" style="position:static;margin-bottom:8px"><button class="fab" data-a="uadd">+ موظف جديد ودعوته</button></div><div class="list">' + r.data.users.map(u => '<div class="card"><div class="row"><b>' + E(u.name) + '</b><span class="tag ' + (u.active ? 'ok' : 'new') + '">' + (u.active ? 'مفعّل' : 'موقوف') + '</span></div><div class="sub small">' + E(DEPT[u.role] || u.role) + ' · ' + E(u.email) + ' · ' + u.devices + ' جهاز' + (u.pending ? ' · بانتظار التفعيل' : '') + '</div><div class="ia2" style="margin-top:6px"><button class="btn alt" data-a="uact" data-e="' + E(u.email) + '" data-v="' + (u.active ? 0 : 1) + '">' + (u.active ? 'إيقاف' : 'تفعيل') + '</button><button class="btn alt" data-a="uinv" data-e="' + E(u.email) + '">دعوة</button><button class="btn alt" data-a="ures" data-e="' + E(u.email) + '">تصفير الأجهزة</button></div></div>').join('') + '</div>';
  };
  // ---------- الطابور ----------
  V.queue = () => {
    S.title = 'العمليات المعلّقة'; const q = Dept.queue(), f = Dept.failed();
    $('app').innerHTML = '<div class="card"><div class="row"><b>بانتظار الإرسال (' + q.length + ')</b><button class="lnk" data-a="syncnow">مزامنة الآن</button></div>' + (q.length ? q.map(o => '<div class="sub small">• ' + E(o.label) + ' <span class="hint">(' + ago(o.at) + ')</span></div>').join('') : '<div class="hint">لا شيء — كل شيء مُرسَل.</div>') + '</div>' +
      (f.length ? '<h4 class="sec">فشلت (' + f.length + ')</h4>' + f.map(o => '<div class="card"><b>' + E(o.label) + '</b><div style="color:#b91c1c">' + E(o.error) + '</div><div class="ia2"><button class="btn alt" data-a="fretry" data-id="' + E(o.opId) + '">إعادة المحاولة</button><button class="btn ghost" data-a="fdrop" data-id="' + E(o.opId) + '">إغلاق</button></div></div>').join('') : '');
  };
  // ---------- النوافذ ----------
  let SH = null;
  function sheet(title, html, acts) {
    SH = acts || []; const el = $('sheet'); el.className = 'open';
    el.innerHTML = '<div class="back" data-a="sx"></div><div class="panel"><div class="ph"><b>' + title + '</b><button class="ic" data-a="sx">✕</button></div><div class="pb">' + html + '</div><div class="pa">' + SH.map((a, i) => '<button class="btn ' + (a[1] || '') + '" data-a="sa" data-i="' + i + '">' + a[0] + '</button>').join('') + '</div></div>';
  }
  function closeSheet() { $('sheet').className = ''; $('sheet').innerHTML = ''; SH = null; }
  // ---------- الأحداث ----------
  document.addEventListener('click', e => {
    const t = e.target.closest('[data-a]'); if (!t) return; const a = t.dataset.a;
    switch (a) {
      case 'top': S.stack = []; S.view = t.dataset.v; S.p = {}; return render();
      case 'purge': return purgeSheet();
      case 'back': return back(); case 'go': { const p = {}; if (t.dataset.tab) p.tab = t.dataset.tab; if (t.dataset.low) p.low = true; S.stack = []; S.view = t.dataset.v; S.p = p; return render(); } case 'tab': S.p = Object.assign(S.p || {}, { tab: t.dataset.t }); return render();
      case 'lnext': return doLogin('next'); case 'lgo': return doLogin('code'); case 'lreset': S.p = {}; return render();
      case 'queue': return nav('queue'); case 'syncnow': return Dept.flush().then(() => render());
      case 'fretry': Dept.retryFailed(t.dataset.id); return render(); case 'fdrop': Dept.dismissFailed(t.dataset.id); return render();
      case 'menu': return sheet('القائمة', '<p class="hint">النسخة ' + E((window.FAJR_CFG || {}).version) + '</p>', [['مزامنة الآن', 'alt', () => { closeSheet(); Dept.flush().then(() => { toast('تمت المزامنة.', 'ok'); render(); }); }], ['تسجيل الخروج', 'danger', async () => { if (Dept.queue().length && !confirm('توجد عمليات لم تُرسل بعد وستبقى على الجهاز. متابعة الخروج؟')) return; closeSheet(); await Dept.logout(); S = { view: 'login', stack: [], d: {}, online: true, qn: 0, p: {} }; render(); }]]);
      case 'sx': return closeSheet(); case 'sa': { const f = SH && SH[Number(t.dataset.i)]; return f && f[2](); }
      case 'msg': return msgSheet(t.dataset.id); case 'compose': return compose(); case 'cadd': { const d = document.createElement('div'); d.className = 'crow ia2'; d.innerHTML = '<input class="in" placeholder="الصنف"><input class="iq" type="number" inputmode="decimal" placeholder="الكمية" style="max-width:90px"><input class="iu" placeholder="الوحدة" style="max-width:80px">'; $('citems').appendChild(d); return; }
      case 'adj': return adjSheet(t.dataset.c); case 'adjnew': return adjSheet(''); case 'lowtog': S.p.low = !S.p.low; return render(); case 'deliver': return deliverSheet();
      case 'recv': { const no = t.dataset.no; if (!confirm('تأكيد استلام أمر الشراء ' + no + ' كاملاً في المستودع؟ يُضاف للأرصدة.')) return; Dept.write('whReceive', { no: no }, 'استلام ' + no, () => Dept.patchCache('wh', c => { c.pos = c.pos.filter(p => p.no !== no); })); toast('حُفظ الاستلام.', 'ok'); return setTimeout(render, 80); }
      case 'pgopen': case 'pgopen2': return nav('pgp', { id: t.dataset.id }); case 'pgset': return stageSheet(t.dataset.k, t.dataset.s); case 'pgissue': return issueSheet(t.dataset.k);
      case 'pgres': Dept.write('pgResolve', { projectId: S.p.id, id: t.dataset.id }, 'إغلاق بلاغ', () => Dept.patchCache('pg_' + S.p.id, c => { const i = c.issues.find(x => x.id === t.dataset.id); if (i) i.done = true; })); return setTimeout(render, 80);
      case 'pgsubmit': return sheet('رفع تقرير الإنتاج', '<div class="form"><label>ملخص (اختياري)<input id="ps" placeholder="مثال: اكتمل 80٪ — بانتظار الدهان"></label></div><p class="hint">يُرسل التقرير للإدارة والمالية للاعتماد.</p>', [['رفع التقرير', '', () => { Dept.write('pgSubmit', { projectId: S.p.id, summary: $('ps').value.trim() }, 'رفع تقرير الإنتاج'); closeSheet(); toast('حُفظ — سيُرفع عند الاتصال.', 'ok'); }]]);
      case 'pgphoto': return pickPhoto(t.dataset.k); case 'phview': return viewPhoto(t.dataset.id);
      case 'uact': Dept.write('muActive', { email: t.dataset.e, active: t.dataset.v === '1' }, (t.dataset.v === '1' ? 'تفعيل ' : 'إيقاف ') + t.dataset.e); toast('حُفظ — يُنفَّذ عند الاتصال.', 'ok'); return;
      case 'uinv': if (!confirm('إرسال دعوة جديدة بالبريد؟')) return; Dept.write('muInvite', { email: t.dataset.e }, 'دعوة ' + t.dataset.e); toast('حُفظ — ستُرسل عند الاتصال.', 'ok'); return;
      case 'ures': if (!confirm('تصفير أجهزة المستخدم؟ سيحتاج لتفعيل جديد.')) return; Dept.write('muReset', { email: t.dataset.e }, 'تصفير أجهزة ' + t.dataset.e); toast('حُفظ.', 'ok'); return;
      case 'uadd': return sheet('موظف جديد', '<div class="form"><label>الاسم<input id="un"></label><label>البريد<input id="ue" type="email"></label><label>القسم<select id="ur">' + ['SALES', 'PRICING', 'PROCUREMENT', 'PRODUCTION', 'FINANCE'].map(r => '<option value="' + r + '">' + DEPT[r] + '</option>').join('') + '</select></label></div><p class="hint">تُرسل له دعوة فيها رمز التفعيل.</p>', [['إضافة وإرسال الدعوة', '', () => { const n = $('un').value.trim(), e2 = $('ue').value.trim(); if (n.length < 2 || !/@/.test(e2)) return toast('اكتب الاسم والبريد.', 'warn'); Dept.write('muAdd', { email: e2, name: n, role: $('ur').value }, 'إضافة موظف ' + n); closeSheet(); toast('حُفظ — يُنفَّذ عند الاتصال.', 'ok'); }]]);
      case 'mgopen': return nav('mgp', { id: t.dataset.id }); case 'mgap': return mgSet(t.dataset.f, t.dataset.v === '1');
      case 'mgrep': { const id = S.p.id; Dept.write('mgReport', { projectId: id, type: t.dataset.t, dept: t.dataset.d, value: t.dataset.v === '1' }, 'اعتماد تقرير ' + t.dataset.t + ' (' + t.dataset.d + ')'); toast('حُفظ — يُنفَّذ عند الاتصال.', 'ok'); return; }
      case 'mgrej': return sheet('رفض المشروع', '<div class="form"><label>سبب الرفض<textarea id="rr" rows="3"></textarea></label></div>', [['تأكيد الرفض', 'danger', () => { const r = $('rr').value.trim(); if (r.length < 3) return toast('اكتب سبب الرفض.', 'warn'); Dept.write('mgReject', { projectId: S.p.id, reason: r }, 'رفض مشروع'); closeSheet(); toast('حُفظ — سيُنفَّذ عند الاتصال.', 'ok'); }]]);
      case 'mgedit': { const p = S.d.mg.projects.find(x => x.id === S.p.id); return sheet('تعديل بيانات المشروع', '<div class="form">' + [['title', 'اسم المشروع', p.title], ['region', 'المنطقة', p.region], ['rep', 'المندوب', p.rep], ['category', 'التصنيف', p.category]].map(f => '<label>' + f[1] + '<input data-f="' + f[0] + '" class="mf" value="' + E(f[2]) + '"></label>').join('') + '</div>', [['حفظ التعديلات', '', () => { let n = 0; document.querySelectorAll('.mf').forEach(i => { if (i.value.trim() !== String(p[i.dataset.f] || '')) { n++; Dept.write('mgEdit', { projectId: p.id, field: i.dataset.f, value: i.value.trim() }, 'تعديل ' + i.dataset.f); } }); closeSheet(); toast(n ? 'حُفظ التعديل.' : 'لا تغيير.', 'ok'); }]]); }
    }
  });
  window.addEventListener('online', () => { S.online = true; bar(); });
  window.addEventListener('offline', () => { S.online = false; bar(); });
  function start() {
    Dept.init({ cfg: window.FAJR_CFG }); Dept.on(ev => { if (ev.t === 'queue') { S.qn = ev.n; bar(); } if (ev.t === 'sync') { S.qn = Dept.queue().length; bar(); if (!ev.on && (ev.sent || ev.bad)) { toast(ev.bad ? 'فشلت ' + ev.bad + ' عملية — راجع القائمة.' : 'تمت مزامنة ' + ev.sent + ' عملية ✓', ev.bad ? 'warn' : 'ok'); if (['home', 'inbox', 'wh', 'pg', 'pgp', 'mg', 'users'].indexOf(S.view) !== -1) render(); } } if (ev.t === 'online') { S.online = ev.on; bar(); } if (ev.t === 'expired') expired(); });
    S.qn = Dept.queue().length;
    if (Dept.session()) { Dept.startBeat(); Dept.flush(); home(); } else { S.view = 'login'; S.p = {}; render(); }
    if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
  }
  window.DeptUI = { start: start, _S: () => S, _render: render };
  if (document.readyState !== 'loading') start(); else document.addEventListener('DOMContentLoaded', start);
})();
