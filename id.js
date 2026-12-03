/* ============================================================
   أولامي ID — حساب واحد ومحفظة نقاط لكل مواقع أولامي
   نسخة 1.0 — by HONDA
   الاستخدام على أي موقع: <script src="https://awlami.pages.dev/awlami-id/id.js" defer></script>
   ============================================================ */
(function () {
  'use strict';
  if (window.__awlIdLoaded) return; window.__awlIdLoaded = true;

  var VERSION = '1.4.0';
  var SDK = 'https://www.gstatic.com/firebasejs/10.12.2/';
  var HUB = 'https://awlami.pages.dev/awlami-id/';

  // ---- إعدادات الاقتصاد: كل الأرقام هنا في مكان واحد ----
  var ECON = {
    daily:  { points: 10, cap: 10 },              // دخول يومي
    streak: { bonus3: 15, bonus7: 30 },           // مكافأة السلسلة (تُضاف بدل العادي)
    play:   { points: 20, cap: 100, minMs: 60000 },
    read:   { points: 5,  cap: 30,  minMs: 60000 },
    activate: { points: 50 },
    welcome: { points: 50 },
    dailyCapTotal: 300
  };

  var FIREBASE = {
    apiKey: "AIzaSyA04ouAcwWskWTvmwjPCyLtjtvCXE_2Wf0",
    authDomain: "olami-family.firebaseapp.com",
    projectId: "olami-family",
    storageBucket: "olami-family.firebasestorage.app",
    messagingSenderId: "884028507726",
    appId: "1:884028507726:web:f6cf0b6bb7240bb8d2651f"
  };

  var SITE = location.hostname.replace(/^www\./, '');
  var SITE_LABEL = {
    'awlamy.blogspot.com': 'المتجر',
    'shoofcartoon.blogspot.com': 'شوف كرتون',
    'awlamyai.blogspot.com': 'أدوات AI',
    'awalemtv.blogspot.com': 'عوالم TV',
    'awlami.pages.dev': 'شبكة أولامي'
  }[SITE] || SITE;

  /* ---------- دخول موحد بين دومينات أولامي (SSO) ----------
     كل دومين (بلوجر، pages.dev، github.io) له تخزين منفصل في المتصفح، فالجلسة ما بتعدّيش لوحدها.
     لما المستخدم (وهو داخل) يضغط رابط لموقع تاني من مواقعنا، بنحمل جلسته في جزء # من الرابط (ما بيتبعتش للسيرفر).
     الموقع الهدف بيشيل الجزء فورا ويكتب الجلسة ويعيد التحميل مرة واحدة. الروابط لمواقعنا بس. */
  var SSO_HOSTS = /^(awlamyhome|awalemtv|shoofcartoon|awlamy|awlamyai|awlamygames)\.blogspot\.com$|^awlami\.pages\.dev$|^honda27\.github\.io$/;
  var SSO_KEY = 'firebase:authUser:' + FIREBASE.apiKey + ':[DEFAULT]';
  var ssoUser = null;
  function b64u(o) { return btoa(unescape(encodeURIComponent(JSON.stringify(o)))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); }
  function idb(fn) {
    return new Promise(function (res, rej) {
      var q = indexedDB.open('firebaseLocalStorageDb', 1);
      q.onupgradeneeded = function () { try { q.result.createObjectStore('firebaseLocalStorage', { keyPath: 'fbase_key' }); } catch (e) {} };
      q.onerror = function () { rej(q.error); };
      q.onsuccess = function () { try { fn(q.result.transaction('firebaseLocalStorage', 'readwrite').objectStore('firebaseLocalStorage'), res, rej); } catch (e) { rej(e); } };
    });
  }
  var HUB_ORIGIN = 'https://awlami.pages.dev', HUB_URL = HUB_ORIGIN + '/awlami-id/hub';
  var IS_HUB = location.origin === HUB_ORIGIN && /\/awlami-id\/hub(\.html)?\/?$/.test(location.pathname);
  var FS_REST = 'https://firestore.googleapis.com/v1/projects/' + FIREBASE.projectId + '/databases/(default)/documents';
  function rnd(n) { var a = new Uint8Array(n); crypto.getRandomValues(a); return a; }
  function hex(a) { return Array.prototype.map.call(a, function (x) { return ('0' + x.toString(16)).slice(-2); }).join(''); }
  function b64url(a) { return btoa(String.fromCharCode.apply(null, a)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); }
  function writeSession(p) {
    return idb(function (st, res, rej) {
      var g = st.get(SSO_KEY);
      g.onsuccess = function () {
        var cur = g.result && g.result.value;
        if (cur && cur.uid && !cur.isAnonymous) { res(false); return; }
        var pr = st.put({ fbase_key: SSO_KEY, value: {
          uid: p.uid, email: p.e || null, emailVerified: !!p.v, displayName: p.n || null, isAnonymous: false,
          providerData: p.e ? [{ providerId: 'password', uid: p.e, displayName: p.n || null, email: p.e, phoneNumber: null, photoURL: null }] : [],
          stsTokenManager: { refreshToken: p.r, accessToken: '', expirationTime: 0 },
          createdAt: String(Date.now()), lastLoginAt: String(Date.now()), apiKey: FIREBASE.apiKey, appName: '[DEFAULT]' } });
        pr.onsuccess = function () { res(true); }; pr.onerror = function () { rej(pr.error); };
      };
      g.onerror = function () { rej(g.error); };
    });
  }
  /* ---- دخول موحد بالتحويل (بدون نافذة): الموقع يودّي المستخدم للهاب مع عنوان رجوع وحالة عشوائية.
     الهاب يسجل الدخول على دومينه، يكتب كود لمرة واحدة، ويرجّع المستخدم بالكود. الموقع يبدّل الكود بالجلسة ويمسحه من العنوان. ---- */
  function hubToast(m) {
    try { var d = document.createElement('div'); d.setAttribute('role', 'alert'); d.textContent = m;
      d.style.cssText = 'position:fixed;top:10px;left:10px;right:10px;z-index:2147483601;background:#3b1515;color:#ffd9d9;border:1px solid #8a2c2c;border-radius:12px;padding:12px 14px;font:600 14px system-ui,sans-serif;direction:rtl;text-align:center';
      (document.body || document.documentElement).appendChild(d); setTimeout(function () { d.remove(); }, 9000); } catch (e) {}
  }
  function hubRedirect() {
    var st = hex(rnd(16));
    try { localStorage.setItem('awl_hub_state', JSON.stringify({ s: st, t: Date.now() })); } catch (e) {}
    var u = new URL(location.href); u.searchParams.delete('awlcode'); u.searchParams.delete('awlstate');
    location.href = HUB_URL + '?return=' + encodeURIComponent(u.href) + '&state=' + st;
  }
  (function consumeCode() {
    try {
      var u = new URL(location.href), code = u.searchParams.get('awlcode'), stt = u.searchParams.get('awlstate');
      if (!code) return;
      u.searchParams.delete('awlcode'); u.searchParams.delete('awlstate');
      history.replaceState(null, '', u.pathname + (u.search || '') + u.hash);
      var saved = null; try { saved = JSON.parse(localStorage.getItem('awl_hub_state') || 'null'); localStorage.removeItem('awl_hub_state'); } catch (e) {}
      if (!/^[A-Za-z0-9_-]{40,64}$/.test(code)) { hubToast('الدخول الموحد: الكود غير صالح (الخطوة 3).'); return; }
      if (!saved) { hubToast('الدخول الموحد: ما لقيتش طلب دخول مبدوء من هذا المتصفح (الخطوة 1). ابدأ من الزر مرة تانية.'); return; }
      if (!stt || saved.s !== stt) { hubToast('الدخول الموحد: رمز الحالة لا يطابق (الخطوة 3).'); return; }
      if (Date.now() - saved.t > 600000) { hubToast('الدخول الموحد: الطلب انتهى. ابدأ من جديد.'); return; }
      var url = FS_REST + '/handoffs/' + code;
      fetch(url).then(function (r) { if (!r.ok) { hubToast('الدخول الموحد: الخادم رفض قراءة الكود (HTTP ' + r.status + ') أو انتهى. (الخطوة 4)'); return null; } return r.json(); }).then(function (d) {
        if (d === null) return;
        fetch(url, { method: 'DELETE' }).catch(function () {}); /* مرة واحدة */
        var f = d && d.fields; if (!f) { hubToast('الدخول الموحد: الجلسة فاضية (الخطوة 4).'); return; }
        var p = { uid: f.uid && f.uid.stringValue, e: f.e && f.e.stringValue, v: !!(f.v && f.v.booleanValue), n: f.n && f.n.stringValue, r: f.r && f.r.stringValue, host: f.host && f.host.stringValue };
        if (!p.uid || !p.r) { hubToast('الدخول الموحد: بيانات الجلسة ناقصة (الخطوة 4).'); return; }
        if (p.host !== location.host) { hubToast('الدخول الموحد: الكود مطلوب لموقع تاني (الخطوة 4).'); return; }
        return writeSession(p).then(function (w) { if (w) location.reload(); else hubToast('فيه حساب مسجل دخول بالفعل على هذا الموقع، فما اتبدلش.'); });
      }).catch(function (e) { hubToast('الدخول الموحد: تعذّر الاتصال بالخادم (الخطوة 4).'); });
    } catch (e) {}
  })();
  /* موقع عادي: زر "الدخول بحساب أولامي ID" بيفتح صفحة الحساب الموحد في نافذة صغيرة. الجلسة بتتنقل بـ postMessage
     بين دومينين معروفين بس، بعد موافقة المستخدم، ومن غير ما تظهر في أي رابط. */
  function hubLogin(done) {
    var w = window.open(HUB_URL, 'awlhub', 'width=420,height=680');
    if (!w) { done && done('popup'); return; }
    function on(e) {
      if (e.origin !== HUB_ORIGIN || e.source !== w || !e.data || typeof e.data !== 'object') return;
      if (e.data.awl === 'ready') { w.postMessage({ awl: 'hello' }, HUB_ORIGIN); return; }
      if (e.data.awl === 'session') {
        window.removeEventListener('message', on);
        var p = e.data;
        if (!p.r || !p.uid) return;
        idb(function (st, res, rej) {
          var g = st.get(SSO_KEY);
          g.onsuccess = function () {
            var cur = g.result && g.result.value;
            if (cur && cur.uid && !cur.isAnonymous) { res(false); return; }
            var pr = st.put({ fbase_key: SSO_KEY, value: {
              uid: p.uid, email: p.e || null, emailVerified: !!p.v, displayName: p.n || null, isAnonymous: false,
              providerData: p.e ? [{ providerId: 'password', uid: p.e, displayName: p.n || null, email: p.e, phoneNumber: null, photoURL: null }] : [],
              stsTokenManager: { refreshToken: p.r, accessToken: '', expirationTime: 0 },
              createdAt: String(Date.now()), lastLoginAt: String(Date.now()), apiKey: FIREBASE.apiKey, appName: '[DEFAULT]' } });
            pr.onsuccess = function () { res(true); }; pr.onerror = function () { rej(pr.error); };
          };
          g.onerror = function () { rej(g.error); };
        }).then(function (wrote) { if (wrote) location.reload(); }).catch(function () {});
      }
    }
    window.addEventListener('message', on);
  }
  var hubReq = null, hubBad = false;
  if (IS_HUB) {
    try {
      var hq = new URL(location.href), rt = hq.searchParams.get('return'), hs = hq.searchParams.get('state');
      var ru = rt && new URL(rt);
      if (ru && ru.protocol === 'https:' && SSO_HOSTS.test(ru.hostname) && /^[a-f0-9]{32}$/.test(hs || '')) hubReq = { ret: ru, host: ru.host, st: hs };
    } catch (e) {}
    if (!hubReq && !window.opener) hubBad = true;
  }
  function hubPanel() {
    if (IS_HUB && hubBad && !document.getElementById('awl-hubp')) { hubToast('صفحة الحساب الموحد: رابط الرجوع غير مسموح أو ناقص (الخطوة 2). ارجع للموقع وابدأ من الزر.'); return; }
    if (!IS_HUB || !hubReq) return;
    var old = document.getElementById('awl-hubp'); if (old) old.remove();
    if (!ssoUser) { setTimeout(function () { if (!ssoUser && window.AwlamyID) window.AwlamyID.open(); }, 400); return; }
    var d = document.createElement('div'); d.id = 'awl-hubp';
    d.style.cssText = 'position:fixed;inset:0;z-index:2147483600;background:#0b1512;color:#e8f5ee;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:14px;padding:24px;text-align:center;font-family:system-ui,sans-serif;direction:rtl';
    var t = document.createElement('div'); t.style.cssText = 'font-size:18px;font-weight:700';
    t.textContent = 'الدخول إلى ' + hubReq.host + ' بحساب ' + (ssoUser.name || ssoUser.email);
    var ok = document.createElement('button'); ok.textContent = 'ادخل الآن';
    ok.style.cssText = 'background:#10b981;color:#04130d;border:0;border-radius:12px;padding:14px 28px;font-size:16px;font-weight:700';
    var no = document.createElement('button'); no.textContent = 'إلغاء';
    no.style.cssText = 'background:transparent;color:#a7c7b8;border:1px solid #2c4a3d;border-radius:12px;padding:10px 24px;font-size:14px';
    var go = function () {
      if (hubReq.ret) {
        if (window.__awlGo) return; window.__awlGo = 1;
        ok.disabled = true; ok.textContent = '...';
        var code = b64url(rnd(32));
        fb.db.collection('handoffs').doc(code).set({ uid: ssoUser.uid, e: ssoUser.email || '', v: !!ssoUser.v, n: ssoUser.name || '', r: ssoUser.r, host: hubReq.host,
          expAt: window.firebase.firestore.Timestamp.fromMillis(Date.now() + 60000) })
          .then(function () { var u = new URL(hubReq.ret.href); u.searchParams.set('awlcode', code); u.searchParams.set('awlstate', hubReq.st); location.replace(u.href); })
          .catch(function (e) { window.__awlGo = 0; ok.disabled = false; ok.textContent = 'تعذّر. حاول مرة أخرى'; hubToast('الدخول الموحد: فشل حفظ الكود في الخادم (الخطوة 2): ' + ((e && e.code) || 'خطأ')); });
        return;
      }
      try { window.opener.postMessage({ awl: 'session', uid: ssoUser.uid, e: ssoUser.email, v: ssoUser.v, n: ssoUser.name, r: ssoUser.r }, hubReq.origin); } catch (e) {}
      window.close();
    };
    ok.onclick = go;
    if (hubReq.ret) { t.textContent = 'جاري الدخول إلى ' + hubReq.host + ' بحساب ' + (ssoUser.name || ssoUser.email); setTimeout(go, 250); }
    no.onclick = function () { if (hubReq.ret) location.replace(hubReq.ret.href); else window.close(); };
    d.appendChild(t); d.appendChild(ok); d.appendChild(no); document.body.appendChild(d);
  }
  if (IS_HUB && window.opener) {
    window.addEventListener('message', function (e) {
      if (e.source !== window.opener || !e.data || e.data.awl !== 'hello') return;
      if (!SSO_HOSTS.test(new URL(e.origin).hostname) || e.origin.indexOf('https://') !== 0) return;
      hubReq = { origin: e.origin, host: new URL(e.origin).host };
      hubPanel();
      if (!ssoUser && window.AwlamyID) window.AwlamyID.open();
    });
    try { window.opener.postMessage({ awl: 'ready' }, '*'); } catch (e) {}
  }

  var state = { user: null, doc: null, ready: false, listeners: [] };
  var fb = null; // {auth, db}

  /* ---------- helpers ---------- */
  function dayKey(d) {
    try {
      return new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Cairo', year: 'numeric', month: '2-digit', day: '2-digit' }).format(d || new Date());
    } catch (e) {
      return (d || new Date()).toISOString().slice(0, 10);
    }
  }
  function el(tag, cls, html) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (html != null) n.innerHTML = html;
    return n;
  }
  function loadScript(src) {
    return new Promise(function (res, rej) {
      var s = document.createElement('script');
      s.src = src; s.async = true;
      s.onload = res; s.onerror = function () { rej(new Error('load fail ' + src)); };
      document.head.appendChild(s);
    });
  }
  function fmt(n) { return (n || 0).toLocaleString('en-US'); }

  /* ---------- firebase (lazy) ---------- */
  function ensureFirebase() {
    if (fb) return Promise.resolve(fb);
    /* If the page already loaded Firebase (e.g. rooms, app page), reuse it instead of replacing the global. */
    var have = window.firebase && window.firebase.apps && window.firebase.auth && window.firebase.firestore;
    return (have ? Promise.resolve() : loadScript(SDK + 'firebase-app-compat.js')
      .then(function () { return loadScript(SDK + 'firebase-auth-compat.js'); })
      .then(function () { return loadScript(SDK + 'firebase-firestore-compat.js'); }))
      .then(function () {
        if (!window.firebase.apps.length) window.firebase.initializeApp(FIREBASE);
        fb = { auth: window.firebase.auth(), db: window.firebase.firestore() };
        try { fb.auth.setPersistence(window.firebase.auth.Auth.Persistence.LOCAL); } catch (e) {}
        return fb;
      });
  }

  /* ---------- wallet ops ---------- */
  function userRef() { return fb.db.collection('wallets').doc(state.user.uid); }

  function ensureDoc() {
    var ref = userRef();
    return ref.get().then(function (snap) {
      if (snap.exists) return snap.data();
      var fresh = {
        name: (state.user.displayName || (state.user.email || '').split('@')[0] || 'عضو أولامي'),
        email: state.user.email || '',
        points: ECON.welcome.points,
        earnedTotal: ECON.welcome.points,
        day: dayKey(),
        earned: { welcome: ECON.welcome.points },
        last: {},
        streak: { count: 0, lastDay: '' },
        dayGain: ECON.welcome.points,
        created: Date.now()
      };
      return ref.set(fresh).then(function () {
        return ref.collection('ledger').add({ kind: 'welcome', delta: ECON.welcome.points, reason: 'حساب جديد', site: SITE, ts: Date.now() });
      }).then(function () { return fresh; });
    }).then(function (d) {
      state.doc = d;
      return maybeDaily(d);
    });
  }

  /* ---------- public badge (profiles/{uid}) ---------- */
  function cleanBadgeName(raw) {
    var n = String(raw || '').replace(/[<>]/g, '').replace(/(https?:\/\/|www\.)\S+/gi, '').replace(/\s+/g, ' ').trim();
    if (n.length > 120) n = n.slice(0, 120).trim();
    if (n.length < 2) n = 'عضو أولامي';
    return n;
  }
  function badgeLevel(pts) {
    if (pts >= 2000) return 'بلاتيني';
    if (pts >= 1000) return 'ذهبي';
    if (pts >= 500) return 'فضي';
    if (pts >= 200) return 'برونزي';
    return 'عضو';
  }
  var badgeLast = '';
  function badgeSync() {
    if (!state.user || !fb) return Promise.resolve(0);
    var uid = state.user.uid;
    var name = cleanBadgeName(state.user.displayName || (state.user.email || '').split('@')[0]);
    var level = badgeLevel(state.doc ? (state.doc.points || 0) : 0);
    var sig = name + '|' + level;
    if (sig === badgeLast) return Promise.resolve(0);
    return fb.db.collection('users').doc(uid).get().then(function (us) {
      if (!us.exists) return 0;
      var u = us.data() || {};
      if (u.acct === 'private' || u.ageBand === 'teen') { badgeLast = sig; return 0; }
      return fb.db.collection('profiles').doc(uid).set({
        name: name,
        level: level,
        updated: window.firebase.firestore.FieldValue.serverTimestamp()
      }, { merge: true }).then(function () { badgeLast = sig; return 1; });
    }).catch(function () { return 0; });
  }

  function maybeDaily(d) {
    var today = dayKey();
    if (d.lastDailyDay === today) return Promise.resolve(d);
    var yest = dayKey(new Date(Date.now() - 86400000));
    var count = (d.streak && d.streak.lastDay === yest) ? (d.streak.count || 0) + 1 : 1;
    var pts = ECON.daily.points;
    if (count >= 7) pts = ECON.streak.bonus7;
    else if (count >= 3) pts = ECON.streak.bonus3;
    var upd = {
      points: (d.points || 0) + pts,
      earnedTotal: (d.earnedTotal || 0) + pts,
      day: today,
      'earned.daily': ((d.earned && d.earned.daily) || 0) + pts,
      'earnedTotalDay': ((d.day === today ? d.earnedTotalDay : 0) || 0) + pts,
      lastDailyDay: today,
      streak: { count: count, lastDay: today },
      dayGain: ((d.day === today ? d.dayGain : 0) || 0) + pts
    };
    return userRef().update(upd).then(function () {
      return userRef().collection('ledger').add({ kind: 'daily', delta: pts, reason: 'دخول يومي (سلسلة ' + count + ')', site: SITE, ts: Date.now() });
    }).then(function () {
      d.points = upd.points; d.earnedTotal = upd.earnedTotal; d.day = today; d.dayGain = upd.dayGain;
      d.earned = d.earned || {}; d.earned.daily = upd['earned.daily'];
      d.lastDailyDay = today; d.streak = upd.streak;
      return d;
    });
  }

  function award(kind) {
    if (!state.user || !fb) return Promise.resolve(0);
    var rule = ECON[kind];
    if (!rule) return Promise.resolve(0);
    var today = dayKey();
    return userRef().get().then(function (snap) {
      if (!snap.exists) return 0;
      var d = snap.data();
      var sameDay = d.day === today;
      var earned = sameDay ? (d.earned || {}) : {};
      var used = earned[kind] || 0;
      var room = Math.max(0, rule.cap - used);
      if (room <= 0) return 0;
      var give = Math.min(rule.points, room);
      var totalToday = Object.keys(earned).reduce(function (a, k) { return a + (earned[k] || 0); }, 0);
      give = Math.min(give, Math.max(0, ECON.dailyCapTotal - totalToday));
      if (give <= 0) return 0;
      var upd = { points: (d.points || 0) + give, earnedTotal: (d.earnedTotal || 0) + give, day: today,
                  dayGain: (sameDay ? (d.dayGain || 0) : 0) + give };
      upd['earned.' + kind] = used + give;
      return userRef().update(upd).then(function () {
        return userRef().collection('ledger').add({ kind: kind, delta: give, reason: LABEL[kind] || kind, site: SITE, ts: Date.now() });
      }).then(function () {
        d.points = upd.points; d.earnedTotal = upd.earnedTotal; d.day = today; d.dayGain = upd.dayGain;
        d.earned = earned; d.earned[kind] = used + give;
        state.doc = d; paint(); emit();
        return give;
      });
    }).catch(function (e) { console.warn('[AwlamyID] award', e); return 0; });
  }

  var LABEL = { play: 'لعب', read: 'قراءة', daily: 'دخول يومي', activate: 'تفعيل الحساب' };

  function spend(amount, reason) {
    if (!state.user || !fb) return Promise.reject(new Error('need-login'));
    amount = Math.round(amount || 0);
    if (amount <= 0) return Promise.reject(new Error('bad-amount'));
    return userRef().get().then(function (snap) {
      if (!snap.exists) throw new Error('no-doc');
      var d = snap.data();
      if ((d.points || 0) < amount) throw new Error('no-points');
      return userRef().update({ points: d.points - amount }).then(function () {
        return userRef().collection('ledger').add({ kind: 'spend', delta: -amount, reason: reason || 'استخدام', site: SITE, ts: Date.now() });
      }).then(function () {
        d.points -= amount; state.doc = d; paint(); emit();
        return d.points;
      });
    });
  }

  function ledger(limit) {
    if (!state.user || !fb) return Promise.resolve([]);
    return userRef().collection('ledger').orderBy('ts', 'desc').limit(limit || 12).get()
      .then(function (q) { var out = []; q.forEach(function (x) { out.push(x.data()); }); return out; });
  }

  /* ---------- UI ---------- */
  var root, chip, sheet, sheetBody, toastEl;

  function injectCSS() {
    if (document.getElementById('awl-id-css')) return;
    var css = [
      ':root{--awl-gold:#d4af37;--awl-gold2:#f0cf6a;--awl-black:#0d0d0f;--awl-ink:#17171b;}',
      '#awl-id-chip{position:fixed;left:8px;bottom:8px;z-index:2147483000;display:flex;align-items:center;justify-content:center;',
      'box-sizing:border-box;width:30px;height:30px;min-width:30px;padding:0;margin:0;',
      'background:linear-gradient(135deg,#1a1a1e,#0d0d0f);color:#f6e6b4;border:1px solid rgba(212,175,55,.65);',
      'border-radius:50%;font:800 11px/1 -apple-system,BlinkMacSystemFont,"Segoe UI",Tahoma,Arial;letter-spacing:.2px;',
      'box-shadow:0 2px 8px rgba(0,0,0,.35);cursor:pointer;direction:ltr;',
      '-webkit-tap-highlight-color:transparent;transition:transform .15s ease}',
      '#awl-id-chip:active{transform:scale(.94)}',
      '#awl-id-chip .g{color:var(--awl-gold2);font-weight:800}',
      '#awl-id-chip.dk{position:relative!important;left:auto!important;right:auto!important;top:auto!important;bottom:auto!important;flex:0 0 30px;margin:0 6px!important;order:99;z-index:5}',
      '#awl-id-chip.dka{position:absolute!important;left:8px!important;right:auto!important;bottom:auto!important;top:50%!important;transform:translateY(-50%);z-index:5}',
      'html.awl-id-pad body{padding-bottom:46px!important}',
      '#awl-id-ov{position:fixed;inset:0;background:rgba(0,0,0,.55);z-index:2147483001;opacity:0;pointer-events:none;transition:opacity .18s ease}',
      '#awl-id-ov.on{opacity:1;pointer-events:auto}',
      '#awl-id-sheet{position:fixed;left:0;right:0;bottom:0;z-index:2147483002;background:#101014;color:#eee;direction:rtl;',
      'border-radius:18px 18px 0 0;border-top:1px solid rgba(212,175,55,.5);padding:16px 16px 22px;max-height:86vh;overflow:auto;',
      'transform:translateY(102%);transition:transform .22s cubic-bezier(.2,.8,.2,1);font:400 14px/1.55 -apple-system,BlinkMacSystemFont,"Segoe UI",Tahoma,Arial}',
      '#awl-id-sheet.on{transform:translateY(0)}',
      '#awl-id-sheet h3{margin:0 0 2px;font-size:17px;color:var(--awl-gold2)}',
      '#awl-id-sheet .sub{color:#9a9aa2;font-size:12px;margin-bottom:12px}',
      '#awl-id-sheet input{width:100%;box-sizing:border-box;background:#1a1a20;border:1px solid #2c2c34;color:#fff;',
      'border-radius:11px;padding:11px 12px;margin:6px 0;font:400 14px/1.2 inherit;direction:rtl}',
      '#awl-id-sheet button.b{width:100%;box-sizing:border-box;border:0;border-radius:11px;padding:12px;margin-top:8px;',
      'font:700 14px/1 inherit;cursor:pointer;background:linear-gradient(135deg,var(--awl-gold2),var(--awl-gold));color:#241c00}',
      '#awl-id-sheet button.g2{background:#1c1c22;color:#e8d9a5;border:1px solid #33333c}',
      '#awl-id-sheet .bal{display:flex;align-items:baseline;gap:8px;margin:6px 0 10px}',
      '#awl-id-sheet .bal b{font-size:30px;color:#fff;letter-spacing:.5px}',
      '#awl-id-sheet .bal span{color:#9a9aa2;font-size:12px}',
      '#awl-id-sheet ul{list-style:none;margin:6px 0 0;padding:0}',
      '#awl-id-sheet li{display:flex;justify-content:space-between;gap:8px;padding:8px 0;border-bottom:1px solid #1e1e24;font-size:13px}',
      '#awl-id-sheet li .d{font-weight:700}',
      '#awl-id-sheet li .p{color:#7ed957}#awl-id-sheet li .m{color:#ff8a8a}',
      '#awl-id-sheet .err{color:#ff9b9b;font-size:12px;margin-top:6px;min-height:16px}',
      '#awl-id-toast{position:fixed;left:50%;bottom:70px;transform:translateX(-50%) translateY(10px);background:#1a1a20;color:#f6e6b4;',
      'border:1px solid rgba(212,175,55,.5);border-radius:999px;padding:9px 16px;font:700 13px/1 inherit;z-index:2147483003;',
      'opacity:0;pointer-events:none;transition:all .2s ease;direction:rtl;max-width:90vw;text-align:center}',
      '#awl-id-toast.on{opacity:1;transform:translateX(-50%) translateY(0)}',
      '.awl-pill{display:inline-flex;align-items:center;gap:8px;background:linear-gradient(135deg,#1a1a1e,#0d0d0f);color:#f6e6b4;',
      'border:1px solid rgba(212,175,55,.55);border-radius:999px;padding:7px 14px;font:700 13px/1 -apple-system,BlinkMacSystemFont,"Segoe UI",Tahoma,Arial;',
      'cursor:pointer;direction:rtl;-webkit-tap-highlight-color:transparent;max-width:100%}',
      '.awl-pill .g{color:var(--awl-gold2);font-weight:800}',
      '.awl-pill .n{color:#fff;font-weight:700}'
    ].join('');
    var st = el('style'); st.id = 'awl-id-css'; st.textContent = css; document.head.appendChild(st);
  }

  function toast(msg) {
    if (!toastEl) { toastEl = el('div'); toastEl.id = 'awl-id-toast'; document.body.appendChild(toastEl); }
    toastEl.textContent = msg; toastEl.classList.add('on');
    clearTimeout(toastEl._t); toastEl._t = setTimeout(function () { toastEl.classList.remove('on'); }, 2600);
  }

  function build() {
    if (root) return;
    injectCSS();
    root = el('div'); root.id = 'awl-id-root'; root.dir = 'rtl';
    chip = el('button'); chip.id = 'awl-id-chip'; chip.type = 'button';
    chip.addEventListener('click', openSheet);
    root.appendChild(chip);

    var ov = el('div'); ov.id = 'awl-id-ov';
    ov.addEventListener('click', closeSheet);
    root.appendChild(ov);

    sheet = el('div'); sheet.id = 'awl-id-sheet';
    sheetBody = el('div');
    sheet.appendChild(sheetBody);
    root.appendChild(sheet);

    document.body.appendChild(root);
    paint();
    dockChip();
  }

  /* الشارة مش بتعوم فوق المحتوى: بتتركّب جوه هيدر الموقع، وإلا شريط سفلي محجوز */
  var HDR = ['.awn-bar', 'header.awn-bar', 'header', '.header-outer', '#header', '.navbar', '.topbar', 'nav'];
  /* أقرب حاوية flex ظاهرة: الهيدر نفسه أو أول ابن مباشر له */
  function flexIn(h) {
    if (getComputedStyle(h).display.indexOf('flex') > -1) return h;
    for (var i = 0; i < h.children.length; i++) {
      var c = h.children[i];
      if (c === chip || !c.offsetHeight) continue;
      if (getComputedStyle(c).display.indexOf('flex') > -1 && c.offsetWidth > 200) return c;
    }
    return null;
  }
  function dockOnce() {
    for (var i = 0; i < HDR.length; i++) {
      var h = document.querySelector(HDR[i]);
      if (!h || !h.offsetHeight || h.offsetHeight > 130 || h.offsetWidth < 200) continue;
      var cs = getComputedStyle(h);
      if (cs.position === 'fixed' || cs.position === 'sticky' || cs.position === 'relative' || cs.position === 'absolute' || cs.position === 'static') {
        var fx = flexIn(h);
        if (fx) { chip.className = 'dk'; fx.appendChild(chip); }
        else { if (cs.position === 'static') h.style.position = 'relative'; chip.className = 'dka'; h.appendChild(chip); }
        document.documentElement.classList.remove('awl-id-pad');
        return true;
      }
    }
    return false;
  }
  /* لو الهيدر الأساسي (.awn-bar) ظهر متأخر، انقل الشارة له بدل هيدر المدونة */
  function redock() {
    var b = document.querySelector('.awn-bar');
    if (!b || !b.offsetHeight || chip.parentNode === b || b.contains(chip)) return;
    var cs = getComputedStyle(b), fx = flexIn(b);
    if (fx) { chip.className = 'dk'; fx.appendChild(chip); }
    else { chip.className = 'dka'; if (cs.position === 'static') b.style.position = 'relative'; b.appendChild(chip); }
    document.documentElement.classList.remove('awl-id-pad');
  }
  function dockChip() {
    [900, 2200, 4500].forEach(function (t) { setTimeout(redock, t); });
    try {
      var mo = new MutationObserver(function () { if (document.querySelector('.awn-bar')) { redock(); if (chip.parentNode === document.querySelector('.awn-bar')) mo.disconnect(); } });
      mo.observe(document.documentElement, { childList: true, subtree: true });
      setTimeout(function () { mo.disconnect(); }, 20000);
    } catch (e) {}
    window.addEventListener('load', function () { setTimeout(redock, 300); });
    if (dockOnce()) return;
    chip.className = '';
    document.documentElement.classList.add('awl-id-pad');
    [400, 1500, 3500].forEach(function (t) { setTimeout(function () { if (chip.parentNode !== root) return; dockOnce(); }, t); });
    window.addEventListener('load', function () { if (chip.parentNode === root) dockOnce(); });
  }

  function paint() {
    if (!chip) return;
    if (state.user) {
      var pts = state.doc ? state.doc.points : 0;
      chip.innerHTML = '<span class="g">ID</span>'; chip.title = 'أولامي ID · ' + fmt(pts) + ' نقطة'; chip.setAttribute('aria-label', chip.title);
    } else {
      chip.innerHTML = '<span class="g">ID</span>'; chip.title = 'أولامي ID · دخول'; chip.setAttribute('aria-label', chip.title);
    }
  }

  function mount(sel) {
    build();
    var host = typeof sel === 'string' ? document.querySelector(sel) : sel;
    if (!host) return null;
    host.innerHTML = '';
    var pill = el('button'); pill.type = 'button'; pill.className = 'awl-pill';
    pill.addEventListener('click', openSheet);
    host.appendChild(pill);
    function paintPill() {
      pill.innerHTML = '<span class="g">أولامي ID</span><span class="n">' +
        (state.user ? fmt(state.doc ? state.doc.points : 0) + ' نقطة' : 'دخول') + '</span>';
    }
    state.listeners.push(paintPill);
    paintPill();
    return pill;
  }

  function emit() { state.listeners.forEach(function (f) { try { f(state); } catch (e) {} }); }

  function openSheet() { build(); renderSheet(); sheet.classList.add('on'); document.getElementById('awl-id-ov').classList.add('on'); }
  function closeSheet() {
    if (!sheet) return;
    sheet.classList.remove('on');
    var ov = document.getElementById('awl-id-ov'); if (ov) ov.classList.remove('on');
  }

  function renderSheet() {
    sheetBody.innerHTML = '';
    if (!state.user) return renderAuth();
    renderWallet();
  }

  function renderAuth() {
    var h = el('h3', null, 'أولامي ID');
    var s = el('div', 'sub', 'حساب واحد لكل مواقع أولامي: شوف، عوالم، المتجر، الألعاب، الأدوات.');
    sheetBody.appendChild(h); sheetBody.appendChild(s);

    if (location.origin !== HUB_ORIGIN) {
      var bH = el('button', 'b', 'الدخول بحساب أولامي ID');
      bH.onclick = function () { bH.disabled = true; bH.textContent = 'جاري التحويل...'; hubRedirect(); };
      sheetBody.appendChild(bH);
      return;
    }
    var email = el('input'); email.type = 'email'; email.placeholder = 'الإيميل'; email.autocomplete = 'email';
    var pass = el('input'); pass.type = 'password'; pass.placeholder = 'كلمة السر'; pass.autocomplete = 'current-password';
    var name = el('input'); name.type = 'text'; name.placeholder = 'اسمك (للتسجيل الجديد)'; name.style.display = 'none';
    var err = el('div', 'err');
    var bLogin = el('button', 'b', 'دخول');
    var bSignup = el('button', 'b g2', 'حساب جديد');
    var bGoogle = el('button', 'b g2', 'الدخول بجوجل');

    sheetBody.appendChild(email); sheetBody.appendChild(pass); sheetBody.appendChild(name);
        sheetBody.appendChild(bLogin); sheetBody.appendChild(bSignup); sheetBody.appendChild(bGoogle);
    sheetBody.appendChild(err);

    bLogin.onclick = function () {
      err.textContent = '';
      bLogin.textContent = '...';
      ensureFirebase().then(function (f) { return f.auth.signInWithEmailAndPassword(email.value.trim(), pass.value); })
        .catch(function (e) { err.textContent = authErr(e); })
        .then(function () { bLogin.textContent = 'دخول'; });
    };
    var signupMode = false;
    bSignup.onclick = function () {
      if (!signupMode) { signupMode = true; name.style.display = 'block'; bSignup.textContent = 'إنشاء الحساب'; err.textContent = ''; return; }
      err.textContent = ''; bSignup.textContent = '...';
      ensureFirebase().then(function (f) {
        return f.auth.createUserWithEmailAndPassword(email.value.trim(), pass.value).then(function (cred) {
          return cred.user.updateProfile({ displayName: name.value.trim() || '' }).then(function () { return cred; });
        });
      }).catch(function (e) { err.textContent = authErr(e); })
        .then(function () { bSignup.textContent = 'حساب جديد'; });
    };
    bGoogle.onclick = function () {
      err.textContent = '';
      ensureFirebase().then(function (f) {
        var p = new window.firebase.auth.GoogleAuthProvider();
        return f.auth.signInWithPopup(p);
      }).catch(function (e) { err.textContent = authErr(e); });
    };
  }

  function authErr(e) {
    var c = (e && e.code) || '';
    if (c.indexOf('wrong-password') > -1 || c.indexOf('invalid-credential') > -1) return 'الإيميل أو كلمة السر غلط';
    if (c.indexOf('user-not-found') > -1) return 'مفيش حساب بالإيميل ده — اضغط «حساب جديد»';
    if (c.indexOf('email-already-in-use') > -1) return 'الإيميل مسجل قبل كده — اعمل دخول';
    if (c.indexOf('weak-password') > -1) return 'كلمة السر قصيرة (6 حروف على الأقل)';
    if (c.indexOf('invalid-email') > -1) return 'الإيميل مش صحيح';
    if (c.indexOf('too-many-requests') > -1) return 'محاولات كتير — استنى شوية';
    if (c.indexOf('popup-closed') > -1) return 'اتقفلت نافذة جوجل';
    return 'حصل خطأ: ' + (c || (e && e.message) || 'جرّب تاني');
  }

  function renderWallet() {
    var d = state.doc || { points: 0, earned: {} };
    var h = el('h3', null, 'محفظتي');
    var s = el('div', 'sub', (d.name || ''));
    var idn = window.AwlamyEye ? window.AwlamyEye.idNumber(state.user.uid) : '';
    var idl = el('div', 'sub', idn ? 'أولامي ID: ' + idn + ' (اضغط للنسخ)' : '');
    idl.style.cursor = 'pointer'; idl.style.direction = 'rtl';
    idl.onclick = function () { try { navigator.clipboard.writeText(idn); idl.textContent = 'أولامي ID: ' + idn + ' (اتنسخ)'; } catch (x) {} };
    var bal = el('div', 'bal', '<b>' + fmt(d.points) + '</b><span>نقطة</span>');
    sheetBody.appendChild(h); sheetBody.appendChild(s); if (idn) sheetBody.appendChild(idl); sheetBody.appendChild(bal);

    var today = d.day === dayKey() ? (d.earned || {}) : {};
    var parts = [];
    if (today.daily) parts.push('دخول ' + today.daily);
    if (today.play) parts.push('لعب ' + today.play);
    if (today.read) parts.push('قراءة ' + today.read);
    if (parts.length) sheetBody.appendChild(el('div', 'sub', 'كسبت النهاردة: ' + parts.join(' · ')));

    var hub = el('button', 'b g2', 'افتح محفظتي كاملة');
    hub.onclick = function () { location.href = HUB; };
    sheetBody.appendChild(hub);

    var lo = el('button', 'b g2', 'تسجيل خروج');
    lo.onclick = function () { if (fb) fb.auth.signOut(); };
    sheetBody.appendChild(lo);

    var list = el('ul'); sheetBody.appendChild(list);
    ledger(12).then(function (rows) {
      rows.forEach(function (r) {
        var li = el('li');
        var when = new Date(r.ts).toLocaleDateString('ar-EG', { day: '2-digit', month: '2-digit' });
        li.innerHTML = '<span>' + (r.reason || r.kind) + ' <span style="color:#6f6f78;font-size:11px">' + when + '</span></span>' +
          '<span class="' + (r.delta > 0 ? 'p' : 'm') + '" dir="ltr">' + (r.delta > 0 ? '+' : '-') + Math.abs(r.delta) + '</span>';
        list.appendChild(li);
      });
      if (!rows.length) list.appendChild(el('li', null, '<span style="color:#8a8a92">مفيش حركات لسه</span>'));
    });
  }

  /* ---------- read tracking ---------- */
  function trackRead() {
    if (!state.user) return;
    var key = 'awl_read_' + SITE + '_' + dayKey();
    if (localStorage.getItem(key)) return;
    var acc = 0, last = Date.now();
    var tick = setInterval(function () {
      if (document.hidden) { last = Date.now(); return; }
      var now = Date.now(); acc += now - last; last = now;
      if (acc >= ECON.read.minMs) {
        clearInterval(tick);
        award('read').then(function (g) {
          if (g > 0) { localStorage.setItem(key, '1'); toast('+' + g + ' نقطة على القراءة'); }
        });
      }
    }, 5000);
    setTimeout(function () { clearInterval(tick); }, 20 * 60 * 1000);
  }

  /* ---------- game helper ---------- */
  var gameStart = 0;
  var game = {
    start: function () { gameStart = Date.now(); },
    finish: function () {
      if (!gameStart) return Promise.resolve(0);
      var ms = Date.now() - gameStart; gameStart = 0;
      if (ms < ECON.play.minMs) return Promise.resolve(0);
      return award('play').then(function (g) { if (g > 0) toast('+' + g + ' نقطة على اللعب'); return g; });
    }
  };

  /* ---------- boot ---------- */
  function boot() {
    build();
    ensureFirebase().then(function (f) {
      f.auth.onAuthStateChanged(function (u) {
        if (u && u.isAnonymous) u = null; /* guest sessions are not Awlami ID accounts */
        state.user = u || null;
        ssoUser = u ? { uid: u.uid, email: u.email, v: u.emailVerified, name: u.displayName, r: u.refreshToken } : null;
        hubPanel();
        if (sheet && sheet.classList.contains('on')) closeSheet();
        if (!u) { state.doc = null; paint(); emit(); return; }
        ensureDoc().then(function () { paint(); emit(); trackRead(); return badgeSync(); }).catch(function (e) {
          paint(); emit();
        });
      });
    }).catch(function () {});
  }

  window.AwlamyID = {
    version: VERSION,
    get site() { return SITE; },
    get siteLabel() { return SITE_LABEL; },
    user: function () { return state.user; },
    doc: function () { return state.doc; },
    balance: function () { return state.doc ? state.doc.points : 0; },
    login: openSheet,
    mount: mount,
    logout: function () { if (fb) fb.auth.signOut(); },
    earn: award,
    spend: spend,
    ledger: ledger,
    trackRead: trackRead,
    game: game,
    open: openSheet,
    on: function (fn) { state.listeners.push(fn); if (state.ready) fn(state); }
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();

/* ---- awlami-eye v1.0: زر إظهار كلمة السر + رقم ID ---- */
/* awlami-eye.js v1.0 - by HONDA
   زر إظهار/إخفاء كلمة السر لأي حقل type=password، حتى اللي بيتضاف بعد التحميل.
   + AwlamyEye.idNumber(uid): رقم أولامي ID ثابت من 8 أرقام مشتق من uid. */
(function () {
  'use strict';
  if (window.AwlamyEye) return;
  var MARK = 'data-awl-eye';
  var OPEN = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M1 12s4-7 11-7 11 7 11 7-4 7-11 7S1 12 1 12z"/><circle cx="12" cy="12" r="3"/></svg>';
  var SHUT = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17.9 17.9A10.9 10.9 0 0 1 12 19C5 19 1 12 1 12a18.5 18.5 0 0 1 5.1-5.9M9.9 5.1A10.4 10.4 0 0 1 12 5c7 0 11 7 11 7a18.6 18.6 0 0 1-2.2 3.2M1 1l22 22"/></svg>';

  function attach(inp) {
    if (!inp || inp.getAttribute(MARK) || !inp.parentNode) return;
    inp.setAttribute(MARK, '1');
    var wrap = document.createElement('span');
    var cs = window.getComputedStyle ? getComputedStyle(inp) : {};
    wrap.style.cssText = 'position:relative;display:' + (cs.display === 'inline' || cs.display === 'inline-block' ? 'inline-block' : 'block') + ';width:' + (cs.width && cs.width !== 'auto' && inp.style.width ? inp.style.width : '100%') + ';max-width:100%';
    inp.parentNode.insertBefore(wrap, inp);
    wrap.appendChild(inp);
    inp.style.width = '100%';
    inp.style.boxSizing = 'border-box';
    var rtl = (document.dir || document.documentElement.dir || (cs.direction || '')) === 'rtl' || /[\u0600-\u06FF]/.test(inp.placeholder || '');
    var side = rtl ? 'left' : 'right';
    inp.style['padding' + (rtl ? 'Left' : 'Right')] = '44px';
    var b = document.createElement('button');
    b.type = 'button';
    b.setAttribute('aria-label', 'إظهار كلمة السر');
    b.innerHTML = OPEN;
    b.style.cssText = 'position:absolute;top:50%;' + side + ':6px;transform:translateY(-50%);width:36px;height:36px;display:flex;align-items:center;justify-content:center;background:transparent;border:0;padding:0;margin:0;color:#d4af37;cursor:pointer;z-index:2;-webkit-tap-highlight-color:transparent';
    b.addEventListener('mousedown', function (e) { e.preventDefault(); });
    b.addEventListener('click', function (e) {
      e.preventDefault(); e.stopPropagation();
      var show = inp.type === 'password';
      inp.type = show ? 'text' : 'password';
      b.innerHTML = show ? SHUT : OPEN;
      b.setAttribute('aria-label', show ? 'إخفاء كلمة السر' : 'إظهار كلمة السر');
      try { inp.focus(); } catch (x) {}
    });
    wrap.appendChild(b);
  }

  function scan(root) {
    var list = (root || document).querySelectorAll ? (root || document).querySelectorAll('input[type=password]') : [];
    for (var i = 0; i < list.length; i++) attach(list[i]);
  }

  function idNumber(uid) {
    if (!uid) return '';
    var h1 = 0xdeadbeef, h2 = 0x41c6ce57, c;
    for (var i = 0; i < uid.length; i++) {
      c = uid.charCodeAt(i);
      h1 = Math.imul(h1 ^ c, 2654435761); h2 = Math.imul(h2 ^ c, 1597334677);
    }
    h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
    h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
    var n = ((h2 >>> 0) * 4294967296 + (h1 >>> 0)) % 90000000 + 10000000;
    return String(n);
  }

  function start() {
    scan(document);
    if (window.MutationObserver) {
      new MutationObserver(function (ms) {
        for (var i = 0; i < ms.length; i++) {
          var a = ms[i].addedNodes;
          for (var j = 0; j < a.length; j++) {
            var n = a[j];
            if (n.nodeType !== 1) continue;
            if (n.matches && n.matches('input[type=password]')) attach(n); else scan(n);
          }
        }
      }).observe(document.documentElement, { childList: true, subtree: true });
    }
  }
  window.AwlamyEye = { version: '1.0.0', scan: scan, idNumber: idNumber };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
