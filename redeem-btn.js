/* أولامي ID: زر «استخدم نقاطك» بجانب روابط المنتجات الرقمية على Gumroad (redeem-btn.js)
 * يُحمَّل بعد id.js وredeem.js. لا يغيّر أي تصميم قديم: يضيف زرًا صغيرًا بعد كل رابط منتج، ولا يظهر إلا للمسجلين.
 * معرّف المنتج = الجزء الأخير من رابط Gumroad (…/l/<product-id>). */
(function () {
  'use strict';
  var PRODUCTS = { '500-prompts-arabic': 1, 'social-designs-arabic': 1, 'video-ad-templates-arabic': 1 };
  var A = window.AwlamyID, R = window.AwlamyRedeem;
  if (!A || !R) return;
  var MARK = 'data-awl-redeem';

  function pidOf(a) {
    var m = /gumroad\.com\/l\/([A-Za-z0-9_-]+)/.exec(a.getAttribute('href') || '');
    return m && PRODUCTS[m[1]] ? m[1] : null;
  }
  function note(msg) {
    var t = document.createElement('div');
    t.textContent = msg;
    t.style.cssText = 'position:fixed;left:50%;bottom:24px;transform:translateX(-50%);max-width:88%;background:#141418;color:#f0cf6a;border:1px solid #2a2a33;border-radius:12px;padding:12px 16px;font:600 14px/1.5 -apple-system,Segoe UI,Tahoma,Arial;z-index:2147483000;direction:rtl;text-align:center';
    document.body.appendChild(t);
    setTimeout(function () { if (t.parentNode) t.parentNode.removeChild(t); }, 3500);
  }
  function make(pid) {
    var b = document.createElement('button');
    b.type = 'button'; b.setAttribute(MARK, pid);
    b.textContent = 'استخدم نقاطك';
    b.style.cssText = 'display:inline-block;margin:6px 8px;padding:8px 14px;border:0;border-radius:10px;cursor:pointer;font:700 13px/1.2 -apple-system,Segoe UI,Tahoma,Arial;background:linear-gradient(135deg,#f0cf6a,#d4af37);color:#241c00';
    b.onclick = function (e) {
      e.preventDefault(); e.stopPropagation();
      if (!A.user()) { A.login(); return; }
      if (!(A.balance() > 0)) { note('العب أو شارك أو حل تحدي اليوم لتكسب نقاطك وتخصم من سعر المنتج'); return; }
      R.ui(pid);
    };
    return b;
  }
  function scan() {
    var signed = !!A.user();
    var links = document.querySelectorAll('a[href*="gumroad.com/l/"]');
    for (var i = 0; i < links.length; i++) {
      var a = links[i], pid = pidOf(a);
      if (!pid) continue;
      var nx = a.nextElementSibling;
      var has = nx && nx.getAttribute && nx.getAttribute(MARK);
      if (signed && !has) a.parentNode.insertBefore(make(pid), a.nextSibling);
      if (!signed && has) nx.parentNode.removeChild(nx);
    }
  }
  A.on(scan);
  try { new MutationObserver(function () { scan(); }).observe(document.body, { childList: true, subtree: true }); } catch (e) {}
  scan();
})();
