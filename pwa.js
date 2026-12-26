(function () {
  'use strict';
  var script = document.currentScript;
  var root = script ? new URL('.', script.src) : new URL('.', location.href);

  if ('serviceWorker' in navigator) {
    window.addEventListener('load', function () {
      navigator.serviceWorker.register(new URL('sw.js', root), { scope: root.pathname }).catch(function () {});
    });
  }

  var standalone = window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;
  if (standalone) return;

  var ua = navigator.userAgent || '';
  var iOS = /iPhone|iPad|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  var safari = /Safari/.test(ua) && !/CriOS|FxiOS|EdgiOS|OPiOS/.test(ua);
  var deferredPrompt = null;
  window.addEventListener('beforeinstallprompt', function (event) {
    event.preventDefault();
    deferredPrompt = event;
    show();
  });
  if (!iOS || !safari) return;

  var KEY = 'homen-pwa-install-dismissed';
  try { if (localStorage.getItem(KEY) === '1') return; } catch (e) {}

  function show() {
    if (document.getElementById('homenPwaInstall')) return;
    var arabic = (document.documentElement.lang || '').toLowerCase().indexOf('ar') === 0;
    var admin = /\/otamer\/?$/.test(location.pathname);
    var box = document.createElement('section');
    box.id = 'homenPwaInstall';
    box.setAttribute('aria-label', arabic ? 'تثبيت HOMEN' : 'Install HOMEN');
    box.style.cssText = 'position:fixed;z-index:9999;left:12px;right:12px;bottom:calc(env(safe-area-inset-bottom,0px) + ' + (admin ? '82px' : '12px') + ');max-width:520px;margin:auto;background:#111;color:#f6f5f2;border:1px solid #111;padding:14px 16px;font-family:inherit;box-shadow:none';
    box.innerHTML =
      '<div style="display:flex;gap:12px;align-items:flex-start;justify-content:space-between">' +
        '<div><strong style="display:block;font-size:15px;letter-spacing:.02em">HOMEN</strong>' +
        '<span style="display:block;margin-top:3px;font-size:13px;line-height:1.45;color:#d8d5cf">' +
        (arabic ? 'ثبّت لوحة HOMEN على شاشة الآيفون الرئيسية.' : 'Install HOMEN on your iPhone home screen.') +
        '</span></div>' +
        '<button type="button" data-pwa-close aria-label="' + (arabic ? 'إغلاق' : 'Close') + '" style="border:0;background:transparent;color:#f6f5f2;font-size:20px;line-height:1;padding:2px;cursor:pointer">×</button>' +
      '</div>' +
      '<button type="button" data-pwa-install style="width:100%;margin-top:12px;border:1px solid #f6f5f2;background:#f6f5f2;color:#111;padding:11px 14px;font:inherit;font-size:14px;cursor:pointer">' +
      (arabic ? 'تثبيت التطبيق' : 'Install app') + '</button>' +
      '<p data-pwa-steps hidden style="margin:12px 0 0;font-size:13px;line-height:1.6;color:#f6f5f2">' +
      (arabic ? 'في Safari اضغط زر المشاركة <b>Share</b>، ثم اختر <b>Add to Home Screen</b>، وبعدها <b>Add</b>.' : 'In Safari, tap <b>Share</b>, choose <b>Add to Home Screen</b>, then tap <b>Add</b>.') +
      '</p>';
    document.body.appendChild(box);
    box.querySelector('[data-pwa-close]').addEventListener('click', function () {
      try { localStorage.setItem(KEY, '1'); } catch (e) {}
      box.remove();
    });
    box.querySelector('[data-pwa-install]').addEventListener('click', function () {
      if (deferredPrompt) {
        deferredPrompt.prompt();
        deferredPrompt = null;
        return;
      }
      box.querySelector('[data-pwa-steps]').hidden = false;
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { setTimeout(show, 900); });
  else setTimeout(show, 900);
})();
