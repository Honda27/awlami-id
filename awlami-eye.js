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
