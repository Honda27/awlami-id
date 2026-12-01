/* أولامي ID: صرف النقاط بأكواد خصم Gumroad (redeem.js)
 * ملف منفصل: يُحمَّل بعد id.js ولا يعدّل عليه.
 * القواعد (قرار المالك 1 ديسمبر):
 *   - خصومات فقط على منتجاتنا الرقمية (Gumroad). ممنوع أي صرف نقدي أو رصيد حقيقي.
 *   - 100 نقطة = 5 جنيه، وسعر الدولار ثابت 50 جنيه (غيّرهما من CONFIG فقط).
 *   - الشرائح 5% و10% و15% و25% من سعر المنتج، والتكلفة بالنقاط تُحسب من السعر وتُخزَّن في catalog.
 *   - كل كود خصم أنشأه المالك مسبقًا في Gumroad بشراء واحد، والإسناد لمستخدم واحد في Firestore.
 * ملاحظة داخلية: Gumroad هو من يتحقق من الكود ويمنع استخدامه مرتين، ولا يوجد خادم لدينا.
 * يتطلب قواعد Firestore لمجموعتي catalog وpool. بدونها الصرف يفشل بأمان. */
(function () {
  'use strict';
  var CONFIG = {
    egpPerUSD: 50,
    pointsPerEGP: 20,            // 100 نقطة = 5 جنيه
    tiers: [5, 10, 15, 25]       // نسب الخصم
  };

  // تكلفة شريحة بالنقاط (تقريب لأعلى لأقرب 10). تُستخدم في أداة الرفع، والعميل يقرأ القيمة من catalog.
  function cost(priceUSD, pct) {
    return Math.ceil(Number(priceUSD) * pct / 100 * CONFIG.egpPerUSD * CONFIG.pointsPerEGP / 10) * 10;
  }

  function db() { return window.firebase && window.firebase.firestore(); }
  function need() {
    var A = window.AwlamyID;
    if (!A) throw new Error('no-sdk');
    if (!A.user()) { A.login(); throw new Error('need-login'); }
    return A;
  }
  function product(pid) {
    return db().collection('catalog').doc(String(pid)).get().then(function (s) {
      if (!s.exists) throw new Error('no-product');
      var d = s.data();
      if (!d.tiers || !(d.priceUSD > 0)) throw new Error('bad-product');
      d.id = String(pid); return d;
    });
  }
  // الخيارات المتاحة للمستخدم الحالي
  function quote(pid) {
    var A = need(), bal = A.balance();
    return product(pid).then(function (p) {
      var opts = Object.keys(p.tiers).map(Number).sort(function (a, b) { return a - b; }).map(function (pct) {
        var t = p.tiers[String(pct)];
        return { pct: pct, cost: t.cost, size: t.size, affordable: bal >= t.cost,
                 offUSD: Math.round(p.priceUSD * pct) / 100 };
      });
      return { product: p, options: opts, balance: bal };
    });
  }
  function shuffle(a) { for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)); var t = a[i]; a[i] = a[j]; a[j] = t; } return a; }

  // الصرف: كتابة واحدة (batch) تنقص النقاط وتسجل الحركة وتُسند كودًا واحدًا لهذا المستخدم
  function redeem(pid, pct) {
    var A = need(), fdb = db(), uid = A.user().uid;
    return product(pid).then(function (p) {
      var t = p.tiers[String(pct)];
      if (!t) throw new Error('bad-tier');
      var wref = fdb.collection('wallets').doc(uid);
      return wref.get().then(function (w) {
        var pts = (w.data() || {}).points || 0;
        if (pts < t.cost) throw new Error('not-enough');
        var order = [], i; for (i = 1; i <= t.size; i++) order.push(i);
        shuffle(order);
        var tries = 0;
        function attempt(k) {
          if (k >= order.length || tries >= 12) return Promise.reject(new Error('sold-out'));
          tries++;
          var id = p.id + '_' + pct + '_' + order[k], now = Date.now();
          var pref = fdb.collection('pool').doc(id);
          var b = fdb.batch();
          b.update(wref, { points: pts - t.cost, lastClaim: id });
          b.update(pref, { claimedBy: uid, claimedAt: now });
          b.set(wref.collection('ledger').doc(), { kind: 'redeem', delta: -t.cost, reason: 'خصم ' + pct + '%', site: A.site, ts: now });
          return b.commit().then(function () {
            return pref.get().then(function (s) {
              if (A.refresh) A.refresh();
              return { code: s.data().code, pct: pct, cost: t.cost, product: p.id, title: p.title || '', url: p.url || '' };
            });
          }, function (e) {
            if (e && e.code === 'permission-denied') return attempt(k + 1);
            throw e;
          });
        }
        return attempt(0);
      });
    });
  }
  function myCodes() {
    var A = need();
    return db().collection('pool').where('claimedBy', '==', A.user().uid).get().then(function (s) {
      var out = []; s.forEach(function (d) { var x = d.data(); out.push({ code: x.code, product: x.product, pct: x.tier, at: x.claimedAt }); });
      return out.sort(function (a, b) { return b.at - a.at; });
    });
  }
  function errText(e) {
    var m = (e && e.message) || '';
    if (m === 'no-product') return 'الصرف غير متاح لهذا المنتج حاليًا';
    if (m === 'not-enough') return 'رصيدك لا يكفي لهذه الشريحة';
    if (m === 'sold-out') return 'نفدت أكواد هذه الشريحة حاليًا، جرّب شريحة أخرى أو ارجع لاحقًا';
    if (m === 'need-login') return 'سجّل دخولك أولًا';
    return 'تعذر تنفيذ الخصم الآن، جرّب بعد قليل';
  }
  function fmt(n) { return Number(n).toLocaleString('en-US'); }

  // واجهة: نافذة اختيار الشريحة ثم تأكيد ثم عرض الكود
  function ui(pid) {
    var A;
    try { A = need(); } catch (e) { return Promise.resolve(null); }
    var ov = document.createElement('div');
    ov.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,.7);z-index:2147483000;display:flex;align-items:flex-end;justify-content:center;direction:rtl;font-family:-apple-system,Segoe UI,Tahoma,Arial';
    var box = document.createElement('div');
    box.style.cssText = 'background:#141418;color:#f2f2f5;border:1px solid #2a2a33;border-radius:18px 18px 0 0;padding:20px 16px 24px;width:100%;max-width:520px;text-align:center;max-height:90vh;overflow:auto';
    ov.appendChild(box); document.body.appendChild(ov);
    function close() { if (ov.parentNode) ov.parentNode.removeChild(ov); }
    function btn(t, ghost, fn, off) {
      var b = document.createElement('button'); b.textContent = t; b.disabled = !!off;
      b.style.cssText = 'display:block;width:100%;font:700 15px inherit;border:0;border-radius:12px;padding:13px 18px;margin:8px 0;cursor:pointer;' + (off ? 'opacity:.45;' : '') + (ghost ? 'background:#1c1c22;color:#e8d9a5;border:1px solid #33333c' : 'background:linear-gradient(135deg,#f0cf6a,#d4af37);color:#241c00');
      b.onclick = fn; return b;
    }
    function say(h, p, btns) {
      box.innerHTML = '<div style="font-size:18px;font-weight:800;margin-bottom:8px">' + h + '</div><div style="color:#c9c9d1;font-size:14px;margin-bottom:10px">' + (p || '') + '</div>';
      (btns || []).forEach(function (b) { box.appendChild(b); });
    }
    say('لحظة...', '', []);
    return quote(pid).then(function (q) {
      return new Promise(function (res) {
        var bs = q.options.map(function (o) {
          return btn('خصم ' + o.pct + '% مقابل ' + fmt(o.cost) + ' نقطة', false, function () { confirmIt(o); }, !o.affordable);
        });
        bs.push(btn('إلغاء', true, function () { close(); res(null); }));
        say(q.product.title || 'اختر خصمك', 'رصيدك ' + fmt(q.balance) + ' نقطة. اختر الشريحة اللي تناسبك.', bs);
        function confirmIt(o) {
          say('تأكيد خصم ' + o.pct + '%', 'سيتم خصم <b dir="ltr">' + fmt(o.cost) + '</b> نقطة من رصيدك.', [
            btn('تأكيد', false, function () {
              say('جاري تجهيز الكود...', '', []);
              redeem(pid, o.pct).then(function (r) {
                var bb = [];
                if (r.url) bb.push(btn('افتح صفحة الشراء', false, function () { window.open(r.url, '_blank'); }));
                bb.push(btn('تم', true, function () { close(); res(r); }));
                say('كودك جاهز', 'الكود: <b dir="ltr" style="font-size:20px;color:#f0cf6a;user-select:all">' + r.code + '</b><br>خصم ' + r.pct + '%. الكود لمرة واحدة. اكتبه في خانة كود الخصم عند الشراء من Gumroad.', bb);
              }).catch(function (e) { say('لم يتم الخصم', errText(e), [btn('إغلاق', true, function () { close(); res(null); })]); });
            }),
            btn('رجوع', true, function () { close(); res(ui(pid)); })
          ]);
        }
      });
    }).catch(function (e) { say('لم يتم الخصم', errText(e), [btn('إغلاق', true, close)]); return null; });
  }

  window.AwlamyRedeem = { config: CONFIG, cost: cost, quote: quote, redeem: redeem, codes: myCodes, ui: ui };
})();
