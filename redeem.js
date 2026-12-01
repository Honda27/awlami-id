/* أولامي ID: صرف النقاط بخصم على المنتجات (redeem.js)
 * ملف منفصل: يُحمَّل بعد id.js ولا يعدّل عليه.
 * القواعد (قرار المالك 1 ديسمبر):
 *   - خصومات فقط. ممنوع أي صرف نقدي أو تحويل لرصيد حقيقي.
 *   - منتجاتنا الرقمية (type=own): 100 نقطة = 5 جنيه. منتجات الأفلييت (type=affiliate): 100 نقطة = 1 جنيه.
 *   - الخصم لا يتجاوز 25% من سعر المنتج، ولا catalog.maxDiscountEGP (للأفلييت = ربع عمولتنا، ولمنتجاتنا = الهامش بعد العمولات).
 *   - القاعدة الأصعب دائمًا. الأرقام كلها في CONFIG (قرار المالك النهائي 1 ديسمبر).
 *   - كوبون لمرة واحدة، صالح 48 ساعة، كوبون واحد لكل طلب.
 * ملاحظة داخلية: لا يوجد خادم (Spark). الكوبون قد يُستخدم مرتين لو المتجر لم يتحقق منه،
 * لذلك التحقق من الكوبون عند الطلب يكون يدويًا من المشرف/المالك لحين وجود خادم.
 * يتطلب قواعد Firestore لمجموعتي catalog (قراءة فقط) وcoupons (إنشاء مشروط). بدونها الصرف يفشل بأمان. */
(function () {
  'use strict';
  var CONFIG = {
    pointsPerStep: 100,   // نقاط لكل خطوة
    egpPerStep: { own: 5, affiliate: 1 },   // جنيه خصم لكل خطوة حسب نوع المنتج
    maxPct: 25,           // أقصى نسبة خصم من السعر
    couponHours: 48
  };

  // حساب الخصم المسموح: يطبّق دائمًا أصغر حد من الثلاثة
  function calc(price, maxDiscountEGP, balance, type) {
    var rate = CONFIG.egpPerStep[type === 'affiliate' ? 'affiliate' : 'own'];
    price = Number(price) || 0; maxDiscountEGP = Number(maxDiscountEGP) || 0; balance = Math.floor(Number(balance) || 0);
    var byPct = Math.floor(price * CONFIG.maxPct / 100);
    var capEGP = Math.max(0, Math.min(byPct, maxDiscountEGP));
    var steps = Math.min(Math.floor(capEGP / rate), Math.floor(balance / CONFIG.pointsPerStep));
    steps = Math.max(0, steps);
    return { steps: steps, egp: steps * rate, points: steps * CONFIG.pointsPerStep, capEGP: capEGP };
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
      if (d.type !== 'own' && d.type !== 'affiliate') throw new Error('bad-product');
      if (!(d.price > 0) || !(d.maxDiscountEGP >= 0)) throw new Error('bad-product');
      return d;
    });
  }
  function quote(pid) {
    var A = need();
    return product(pid).then(function (p) {
      var q = calc(p.price, p.maxDiscountEGP, A.balance(), p.type);
      q.price = p.price; q.productId = String(pid); q.type = p.type; q.title = p.title || '';
      return q;
    });
  }
  function newCode() {
    var al = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789', out = 'AWL-';
    var b = new Uint8Array(8);
    (window.crypto || window.msCrypto).getRandomValues(b);
    for (var i = 0; i < 8; i++) out += al[b[i] % al.length];
    return out;
  }
  // تنفيذ الصرف: معاملة واحدة تنقص النقاط وتكتب السجل وتنشئ الكوبون
  function redeem(pid) {
    var A = need(), fdb = db(), uid = A.user().uid;
    return quote(pid).then(function (q) {
      if (q.steps < 1) throw new Error('not-enough');
      var wref = fdb.collection('wallets').doc(uid);
      var code = newCode(), now = Date.now();
      var exp = now + CONFIG.couponHours * 3600 * 1000;
      return fdb.runTransaction(function (tx) {
        return tx.get(wref).then(function (w) {
          var pts = (w.data() || {}).points || 0;
          if (pts < q.points) throw new Error('not-enough');
          tx.update(wref, { points: pts - q.points });
          tx.set(wref.collection('ledger').doc(), { kind: 'redeem', delta: -q.points, reason: 'خصم ' + q.egp + ' جنيه', site: A.site, ts: now });
          tx.set(fdb.collection('coupons').doc(code), { uid: uid, productId: q.productId, type: q.type, discountEGP: q.egp, points: q.points, createdAt: now, expiresAt: exp, used: false });
        });
      }).then(function () {
        if (A.refresh) A.refresh();
        return { code: code, egp: q.egp, points: q.points, expiresAt: exp, productId: q.productId };
      });
    });
  }
  function myCoupons() {
    var A = need();
    return db().collection('coupons').where('uid', '==', A.user().uid).get().then(function (s) {
      var out = []; s.forEach(function (d) { var x = d.data(); x.code = d.id; out.push(x); });
      return out.sort(function (a, b) { return b.createdAt - a.createdAt; });
    });
  }
  function errText(e) {
    var m = (e && e.message) || '';
    if (m === 'no-product') return 'الصرف غير متاح لهذا المنتج حاليًا';
    if (m === 'not-enough') return 'رصيدك لا يكفي لخصم على هذا المنتج. اجمع 100 نقطة على الأقل';
    if (m === 'need-login') return 'سجّل دخولك أولًا';
    return 'تعذر تنفيذ الخصم الآن، جرّب بعد قليل';
  }

  // واجهة بسيطة: نافذة تأكيد
  function ui(pid) {
    var A;
    try { A = need(); } catch (e) { return Promise.resolve(null); }
    var ov = document.createElement('div');
    ov.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,.7);z-index:2147483000;display:flex;align-items:flex-end;justify-content:center;direction:rtl;font-family:-apple-system,Segoe UI,Tahoma,Arial';
    var box = document.createElement('div');
    box.style.cssText = 'background:#141418;color:#f2f2f5;border:1px solid #2a2a33;border-radius:18px 18px 0 0;padding:20px 16px 24px;width:100%;max-width:520px;text-align:center';
    ov.appendChild(box); document.body.appendChild(ov);
    function close() { if (ov.parentNode) ov.parentNode.removeChild(ov); }
    function btn(t, ghost, fn) {
      var b = document.createElement('button'); b.textContent = t;
      b.style.cssText = 'font:700 15px inherit;border:0;border-radius:12px;padding:13px 18px;margin:6px;cursor:pointer;' + (ghost ? 'background:#1c1c22;color:#e8d9a5;border:1px solid #33333c' : 'background:linear-gradient(135deg,#f0cf6a,#d4af37);color:#241c00');
      b.onclick = fn; return b;
    }
    function say(h, p, btns) {
      box.innerHTML = '<div style="font-size:18px;font-weight:800;margin-bottom:8px">' + h + '</div><div style="color:#c9c9d1;font-size:14px;margin-bottom:10px">' + (p || '') + '</div>';
      (btns || []).forEach(function (b) { box.appendChild(b); });
    }
    say('لحظة...', '', []);
    return quote(pid).then(function (q) {
      if (q.steps < 1) { say('رصيدك لا يكفي بعد', 'اجمع 100 نقطة وتحصل على خصم', [btn('تمام', true, close)]); return null; }
      return new Promise(function (res) {
        say('خصم ' + q.egp + ' جنيه', 'مقابل <b dir="ltr">' + q.points + '</b> نقطة. أقصى خصم لهذا المنتج ' + q.capEGP + ' جنيه.', [
          btn('تأكيد الخصم', false, function () {
            say('جاري إنشاء الكوبون...', '', []);
            redeem(pid).then(function (r) {
              say('كوبونك جاهز', 'الكود: <b dir="ltr" style="font-size:20px;color:#f0cf6a;user-select:all">' + r.code + '</b><br>خصم ' + r.egp + ' جنيه. صالح 48 ساعة ولطلب واحد.', [btn('تم', false, function () { close(); res(r); })]);
            }).catch(function (e) { say('لم يتم الخصم', errText(e), [btn('إغلاق', true, function () { close(); res(null); })]); });
          }),
          btn('إلغاء', true, function () { close(); res(null); })
        ]);
      });
    }).catch(function (e) { say('لم يتم الخصم', errText(e), [btn('إغلاق', true, close)]); return null; });
  }

  window.AwlamyRedeem = { config: CONFIG, calc: calc, quote: quote, redeem: redeem, coupons: myCoupons, ui: ui };
})();
