/* HOMEN — data layer
   الداتا على Cloudflare D1 والصور على R2 من خلال /api. النسخ الاحتياطي من لوحة الإدارة. */

(function () {
  'use strict';

  var KEY = 'homen_store_v1';
  var CART = 'homen_cart_v1';

  /* ---------- helpers ---------- */

  function uid(prefix) {
    return (prefix || 'id') + '-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 7);
  }

  function money(n) {
    n = Number(n) || 0;
    return n.toLocaleString('en-US') + ' EGP';
  }

  function moneyShort(n) {
    n = Number(n) || 0;
    return n.toLocaleString('en-US');
  }

  function clone(o) { return JSON.parse(JSON.stringify(o)); }

  function todayISO() { return new Date().toISOString().slice(0, 10); }

  function orderNo() {
    var d = new Date();
    var stamp = String(d.getFullYear()).slice(2) +
      String(d.getMonth() + 1).padStart(2, '0') +
      String(d.getDate()).padStart(2, '0');
    var rnd = String(Math.floor(Math.random() * 9000) + 1000);
    return 'HMN-' + stamp + '-' + rnd;
  }

  function hash(text) {
    /* SHA-256 via WebCrypto; falls back to a simple digest on file:// where crypto.subtle may be missing */
    if (window.crypto && window.crypto.subtle && window.TextEncoder) {
      return window.crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)).then(function (buf) {
        return Array.prototype.map.call(new Uint8Array(buf), function (b) {
          return b.toString(16).padStart(2, '0');
        }).join('');
      });
    }
    var h = 5381, i;
    for (i = 0; i < text.length; i++) { h = ((h << 5) + h + text.charCodeAt(i)) >>> 0; }
    return Promise.resolve('djb2-' + h.toString(16));
  }

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  /* ---------- seed ---------- */

  var SIZES = ['S', 'M', 'L', 'XL', 'XXL'];

  function sizeStock(base) {
    var out = {};
    SIZES.forEach(function (s, i) { out[s] = Math.max(0, base - i * 2); });
    return out;
  }

  var SEED = {
    version: 1,
    settings: {
      storeName: 'HOMEN',
      whatsapp: '+201064924939',
      whatsappDisplay: '01064924939',
      facebook: '',
      instagram: 'https://www.instagram.com/homen.co',
      tiktok: '',
      whatsappLink: '',
      shipping: 80,
      freeShippingOver: 2500,
      /* The shop's own payment details, empty until the owner fills them in.
         There is no default, no placeholder and no sample: a method with
         nothing here is not offered at checkout, and the database refuses an
         order that names it. */
      instapayHandle: '',
      instapayLink: '',
      vodafoneNumber: '',
      paymentNote: '',
      adminPassHash: 'PLACEHOLDER',
      pricesArePlaceholders: true
    },
    content: {
      heroKicker: 'WINTER // 27 — LIVE NOW',
      heroTitle: 'MORE THAN BRAND',
      heroArabic: 'خرج عن المألوف ولم يعد',
      heroSub: 'Streetwear cut in black and white. Made in Egypt, made for you.',
      marquee: ['MORE THAN BRAND™', 'WINTER // 27', 'CUT ONCE / NEVER RESTOCKED', 'MADE IN EGYPT', 'أكثر من براند'],
      dropTitle: 'THE WINTER DROP',
      dropArabic: 'مجموعة الشتاء',
      codeTitle: 'FABRIC / STREET / WORDS',
      codeArabic: 'القماش والشارع والكلام',
      codeBody: 'Heavy cloth, an Arabic line on the chest, and nothing else competing for attention. Cut oversized in black and white, made in Egypt, and gone when the drop is gone.',
      aboutTitle: 'A BRAND WITH A MISSION',
      aboutArabic: 'الحياة لمن يجرؤ',
      aboutBody: 'HOMEN began as a community before it was a label — "مُجتمعنا" first, clothes second. Every drop is small, numbered and cut once. When a piece is gone, it does not come back.',
      lookbookTitle: 'OFF THE RADAR',
      lookbookArabic: 'بعيد عن الأنظار',
      contactTitle: 'ORDER ON WHATSAPP',
      contactArabic: 'اطلب على واتساب',
      footerNote: 'More than brand™ — Cairo, Egypt',
      splitHoodiesKick: 'Cut once, never restocked',
      splitHoodiesTitle: 'Hoodies',
      splitSetsKick: 'Winter // 27',
      splitSetsTitle: 'Sets',
      tileHoodiesTitle: 'Hoodies',
      tileHoodiesSub: 'Cut once, never restocked',
      tileSetsTitle: 'Sets',
      tileSetsSub: 'Wide leg, heavy fleece',
      tileAllTitle: 'All pieces',
      tileAllSub: 'Winter // 27',
      storyKicker: 'Our story — made in Egypt',
      storyArabic: 'قصتنا — الحياة لمن يجرؤ',
      images: {
        logo: 'emblem-380.png',
        hero: 'hero-keffiyeh-portrait.jpg',
        splitHoodies: 'hero-desert.webp',
        splitSets: 'look-window.webp',
        tileHoodies: 'hero-desert.webp',
        tileSets: 'look-window.webp',
        tileAll: 'hero-keffiyeh-900.webp',
        storyHero: 'look-window.webp',
        storyTruck: 'hero-truck.webp',
        storyFull: 'hero-keffiyeh-900.webp',
        monogram: 'logo-mark-white.png'
      }
    },
    products: [
      {
        id: 'hd-black-arabic',
        name: 'DOUBLE ZIPPER HOODIE',
        nameAr: 'هودي دبل زيب',
        color: 'BLACK',
        colorAr: 'أسود',
        price: 1950,
        compareAt: 0,
        variant: 'arabic',
        category: 'hoodies',
        drop: 'WINTER // 27',
        badge: 'LIMITED',
        featured: true,
        visible: true,
        images: ['p-hoodie-black-arabic.webp', 'p-hoodie-black-plain.webp'],
        sizes: sizeStock(14),
        desc: 'Heavyweight 450gsm fleece, double metal zipper, hooded. Arabic calligraphy on the chest: "خرج عن المألوف ولم يعد". Cut oversized, drops at the shoulder.',
        descAr: 'قطن تقيل ٤٥٠ جرام، سحاب مزدوج معدني، بقبعة. الكتابة العربية على الصدر. القصة واسعة ومنزلقة من الكتف.'
      },
      {
        id: 'hd-navy-arabic',
        name: 'DOUBLE ZIPPER HOODIE',
        nameAr: 'هودي دبل زيب',
        color: 'NAVY',
        colorAr: 'كحلي',
        price: 1950,
        compareAt: 0,
        variant: 'arabic',
        category: 'hoodies',
        drop: 'WINTER // 27',
        badge: '',
        featured: true,
        visible: true,
        images: ['p-hoodie-navy-arabic.webp', 'p-hoodie-navy-mask.webp'],
        sizes: sizeStock(11),
        desc: 'Same heavyweight body in deep navy, double zipper, Arabic calligraphy across the chest. The navy reads black under low light.',
        descAr: 'نفس الجسم التقيل بلون كحلي غامق، سحاب مزدوج، والكتابة العربية على الصدر.'
      },
      {
        id: 'hd-black-plain',
        name: 'DOUBLE ZIPPER HOODIE',
        nameAr: 'هودي دبل زيب',
        color: 'BLACK',
        colorAr: 'أسود',
        price: 1850,
        compareAt: 0,
        variant: 'plain',
        category: 'hoodies',
        drop: 'CORE',
        badge: '',
        featured: true,
        visible: true,
        images: ['p-hoodie-black-plain.webp', 'p-hoodie-black-arabic.webp'],
        sizes: sizeStock(16),
        desc: 'The core piece: 450gsm fleece, double metal zipper, clean chest. Nothing on it, everything in the cut.',
        descAr: 'القطعة الأساسية: قطن ٤٥٠ جرام، سحاب مزدوج معدني، ومن غير أي كتابة. القصة هي اللي بتتكلم.'
      },
      {
        id: 'hd-grey',
        name: 'DOUBLE ZIPPER HOODIE',
        nameAr: 'هودي دبل زيب',
        color: 'GREY',
        colorAr: 'رمادي',
        price: 1850,
        compareAt: 0,
        variant: 'plain',
        category: 'hoodies',
        drop: 'CORE',
        badge: '',
        featured: false,
        visible: true,
        images: ['p-hoodie-grey.webp', 'p-hoodie-grey-mask.webp'],
        sizes: sizeStock(12),
        desc: 'Washed grey heavyweight fleece with the same double zipper. Fades into a softer grey with every wash.',
        descAr: 'رمادي مغسول بنفس السحاب المزدوج. بيفتح لون أكتر مع كل غسلة.'
      },
      {
        id: 'hd-black-mask',
        name: 'BALACLAVA HOODIE',
        nameAr: 'هودي البالاكلافا',
        color: 'BLACK',
        colorAr: 'أسود',
        price: 1950,
        compareAt: 0,
        variant: 'mask',
        category: 'hoodies',
        drop: 'WINTER // 27',
        badge: 'NEW',
        featured: true,
        visible: true,
        images: ['p-hoodie-black-mask.webp', 'p-hoodie-black-arabic.webp'],
        sizes: sizeStock(9),
        desc: 'Balaclava print stitched into the chest, tonal on black. Off the radar, on the mission.',
        descAr: 'طبعة البالاكلافا على الصدر، سودا على أسود. بعيد عن الأنظار، وفي المهمة.'
      },
      {
        id: 'hd-navy-mask',
        name: 'BALACLAVA HOODIE',
        nameAr: 'هودي البالاكلافا',
        color: 'NAVY',
        colorAr: 'كحلي',
        price: 1950,
        compareAt: 0,
        variant: 'mask',
        category: 'hoodies',
        drop: 'WINTER // 27',
        badge: 'NEW',
        featured: false,
        visible: true,
        images: ['p-hoodie-navy-mask.webp', 'p-hoodie-navy-arabic.webp'],
        sizes: sizeStock(8),
        desc: 'Balaclava print on deep navy. Heavy fleece, oversized hood, ribbed cuffs.',
        descAr: 'طبعة البالاكلافا على كحلي غامق. قطن تقيل وقبعة واسعة.'
      },
      {
        id: 'hd-grey-mask',
        name: 'BALACLAVA HOODIE',
        nameAr: 'هودي البالاكلافا',
        color: 'GREY',
        colorAr: 'رمادي',
        price: 1850,
        compareAt: 0,
        variant: 'mask',
        category: 'hoodies',
        drop: 'WINTER // 27',
        badge: '',
        featured: false,
        visible: true,
        images: ['p-hoodie-grey-mask.webp', 'p-hoodie-grey.webp'],
        sizes: sizeStock(10),
        desc: 'The balaclava print in black on washed grey — the loudest piece in the quietest colour.',
        descAr: 'طبعة البالاكلافا سودا على رمادي مغسول — أعلى قطعة في أهدى لون.'
      },
      {
        id: 'set-winter-27',
        name: 'WINTER // 27 FULL SET',
        nameAr: 'طقم الشتاء // ٢٧',
        color: 'GREY / BLACK',
        colorAr: 'رمادي / أسود',
        price: 3400,
        compareAt: 3700,
        category: 'sets',
        drop: 'WINTER // 27',
        badge: 'SET',
        featured: true,
        visible: true,
        images: ['p-hoodie-grey.webp', 'p-hoodie-grey-mask.webp'],
        sizes: sizeStock(6),
        desc: 'The full set: double zipper sweatshirt + wide leg sweatpants, same fleece, same wash. Numbered drop, cut once.',
        descAr: 'الطقم الكامل: سويت شيرت دبل زيب + بنطلون واسع، نفس القماش ونفس الغسلة. إصدار مرقم ومحدود.'
      }
    ],
    orders: [],
    customers: []
  };


  /* ---------- images: one adapter, roles per photo ----------
     Every product carries photos tagged flat (garment on white), model (worn)
     and flip (the second photo the card shows). Strings from older data are
     migrated on read: [0] -> flat, [1] -> flip. */
  var ROLES = ['flat', 'model', 'flip', 'video'];

  function normImages(list) {
    if (!Array.isArray(list)) return [];
    return list.map(function (im, i) {
      if (typeof im === 'string') return { src: im, role: i === 0 ? 'flat' : (i === 1 ? 'flip' : 'flat') };
      return { src: im.src || '', role: ROLES.indexOf(im.role) > -1 ? im.role : 'flat', path: im.path || null };
    }).filter(function (im) { return !!im.src; });
  }

  function migrate(d) {
    (d.products || []).forEach(function (p) { p.images = normImages(p.images); });
    return d;
  }

  /* Colour names are the only colour data the products carry, so the swatch
     draws a flat disc from this map and falls back to the photograph only for a
     name it does not know. A two-tone name uses its first tone. */
  var COLOUR_HEX = {
    BLACK: '#0b0b0b',
    WHITE: '#f5f4f1',
    OFFWHITE: '#efece6',
    GREY: '#8c8c8c',
    GRAY: '#8c8c8c',
    CHARCOAL: '#3a3a3a',
    NAVY: '#1b2a41',
    BLUE: '#2c4368',
    GREEN: '#2f4a37',
    OLIVE: '#5a5f43',
    BROWN: '#4a342a',
    BEIGE: '#d8cdb9',
    CREAM: '#ece5d6',
    SAND: '#d3c3a3',
    RED: '#8c2b2b',
    BURGUNDY: '#5c1f26',
    PURPLE: '#4b3357',
    PINK: '#d9b3b6',
    YELLOW: '#d8c25a',
    ORANGE: '#b7642c'
  };

  function colourHex(name) {
    var raw = String(name || '').toUpperCase();
    var first = raw.split('/')[0].trim();
    var key = first.replace(/[^A-Z]/g, '');
    return COLOUR_HEX[key] || null;
  }

  function imagesOf(p) {
    var list = normImages(p && p.images);
    var by = function (role) {
      var hit = list.filter(function (im) { return im.role === role; })[0];
      return hit ? hit.src : '';
    };
    return {
      flat: by('flat') || (list[0] && list[0].src) || '',
      model: by('model'),
      flip: by('flip'),
      video: by('video'),
      all: list
    };
  }

  function hasModel(d) {
    return ((d || data()).products || []).some(function (p) { return !!imagesOf(p).model; });
  }

  /* ---------- storage ---------- */

  function read() {
    try {
      var raw = localStorage.getItem(KEY);
      if (!raw) return null;
      var data = JSON.parse(raw);
      if (!data || !data.settings || !data.products) return null;
      return migrate(data);
    } catch (e) { return null; }
  }

  function write(data) {
    try {
      localStorage.setItem(KEY, JSON.stringify(data));
      return true;
    } catch (e) {
      console.error('HOMEN: تعذر الحفظ', e);
      return false;
    }
  }

  var memoryFallback = null;

  function data() {
    var d = read();
    if (d) return d;
    if (memoryFallback) return memoryFallback;
    memoryFallback = clone(SEED);
    write(memoryFallback);
    return memoryFallback;
  }

  function save(d) {
    d = migrate(d);
    memoryFallback = d;
    var ok = write(d);
    /* only the shop's own signed-in browser writes the shop's rows. A customer
       placing an order writes nothing but that order, through place_order(). */
    if (remote() && signedIn) {
      saveState(d).catch(function (e) { remoteError = e; console.error('HOMEN: تعذر حفظ الإعدادات', e); });
    }
    return ok;
  }

  function reset() {
    var fresh = clone(SEED);
    save(fresh);
    return fresh;
  }

  function ensurePassword() {
    var d = data();
    if (d.settings.adminPassHash === 'PLACEHOLDER') {
      /* no default password ships in the code: first local run sets one */
      return Promise.resolve('');
    }
    return Promise.resolve(d.settings.adminPassHash);
  }

  /* ---------- backend: Cloudflare D1 + R2 (Pages Functions /api) ----------
     Same Store.* signatures as before; only the transport changed. On the
     live domain the API is always there. Local file/preview stays local. */

  var remoteProducts = null;
  var remoteError = null;
  var signedIn = false;
  var authHandlers = [];

  function configured() {
    return typeof location !== 'undefined' && /^https?:$/.test(location.protocol) &&
      location.hostname !== 'localhost' && location.hostname !== '127.0.0.1';
  }
  function dbInfo() { return { url: '/api', anonKey: '', source: configured() ? 'cloudflare' : 'none', configured: configured() }; }
  function remote() { return configured() && !!remoteProducts; }

  function api(path, opts) {
    opts = opts || {};
    var init = { method: opts.method || 'GET', headers: { 'Content-Type': 'application/json' }, credentials: 'same-origin' };
    if (opts.body !== undefined) init.body = JSON.stringify(opts.body);
    return fetch('/api' + path, init).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (body) {
        if (!r.ok) {
          var e = new Error(body.status || ('HTTP ' + r.status));
          e.status = r.status; e.body = body;
          if (r.status === 401) { e.code = 'SESSION_EXPIRED'; e.message = 'انتهت جلسة الدخول — سجل دخولك تاني'; }
          throw e;
        }
        return body;
      });
    });
  }

  var PUBLIC_SETTING_KEYS = ['storeName', 'whatsapp', 'whatsappDisplay',
    'facebook', 'instagram', 'tiktok', 'whatsappLink', 'shipping', 'freeShippingOver',
    'instapayHandle', 'instapayLink', 'vodafoneNumber', 'paymentNote'];

  function pick(obj, keys) {
    var out = {};
    keys.forEach(function (k) { if (obj && obj[k] !== undefined) out[k] = obj[k]; });
    return out;
  }

  function applyBootstrap(res, isAdmin) {
    remoteProducts = res.products || [];
    var d = data();
    if (res.settings) d.settings = Object.assign({}, d.settings, res.settings);
    if (res.content && Object.keys(res.content).length) {
      d.content = Object.assign({}, clone(SEED.content), res.content);
      d.content.images = Object.assign({}, clone(SEED.content.images), res.content.images || {});
    }
    if (isAdmin) {
      if (res.orders) d.orders = res.orders;
      if (res.customers) d.customers = res.customers;
    }
    memoryFallback = d;
    write(d);
    remoteError = null;
    return data();
  }

  function load() {
    if (!configured()) { remoteProducts = null; return Promise.resolve(data()); }
    return authSession().then(function (sess) {
      return sess ? api('/admin/bootstrap') : api('/bootstrap');
    }).then(function (res) {
      return applyBootstrap(res, signedIn);
    }).catch(function (e) {
      remoteError = e; remoteProducts = null;
      console.error('HOMEN: تعذر قراءة البيانات', e);
      return data();
    });
  }

  function refresh() {
    if (!configured()) return Promise.resolve(data());
    return load();
  }

  /* Polling instead of realtime: refetch every 30s while the panel is open. */
  var liveHandlers = [];
  var pollTimer = null;
  function watch(cb) {
    if (typeof cb === 'function') liveHandlers.push(cb);
    if (!configured() || pollTimer) return;
    pollTimer = setInterval(function () {
      if (document.hidden) return;
      refresh().then(function () { liveHandlers.forEach(function (f) { f({ source: 'live' }); }); });
    }, 30000);
  }
  function liveState() { return { dropped: false, active: !!pollTimer }; }

  function uploadImage(file, productId, scope) {
    if (!configured()) {
      return new Promise(function (res, rej) {
        var fr = new FileReader();
        fr.onload = function () { res({ src: fr.result, path: null }); };
        fr.onerror = function () { rej(new Error('read failed')); };
        fr.readAsDataURL(file);
      });
    }
    var fd = new FormData();
    fd.append('file', file);
    fd.append('productId', productId || 'unassigned');
    if (scope) fd.append('scope', scope);
    return fetch('/api/upload-image', { method: 'POST', body: fd, credentials: 'same-origin' })
      .then(function (r) {
        return r.json().catch(function () { return {}; }).then(function (body) {
          if (r.ok) return body;
          if (r.status === 401) {
            var se = new Error('انتهت جلسة الدخول — سجل دخولك تاني وبعدين ارفع الصور');
            se.code = 'SESSION_EXPIRED'; throw se;
          }
          if (r.status === 413) throw new Error('الملف أكبر من الحد المسموح');
          throw new Error('تعذر رفع الصورة (' + r.status + ')');
        });
      });
  }

  function saveState(d) {
    if (!remote() || !signedIn) return Promise.resolve(false);
    return api('/admin/state', {
      method: 'POST',
      body: { settings: d.settings || {}, content: d.content || {}, customers: d.customers || [] }
    }).then(function () { return true; });
  }

  function pushOrder(order) {
    var payload = {
      id: order.id, ref: order.ref || '', no: order.no || '',
      items: order.items || [], subtotal: order.subtotal,
      shipping: order.shipping, total: order.total,
      customer: order.customer || {}, payment: order.payment || 'cod',
      source: order.source || 'site'
    };
    return api('/orders', { method: 'POST', body: { order: payload } }).then(function (res) {
      if (!res || (res.status !== 'ok' && res.status !== 'replayed')) {
        remoteError = new Error('place_order: ' + ((res && res.status) || 'no answer'));
        return res || { status: 'unreachable' };
      }
      return res;
    }).catch(function (e) {
      if (e.body && e.body.status === 'rejected') return e.body;
      remoteError = e;
      console.error('HOMEN: الأوردر اتحفظ على الجهاز بس', e);
      return { status: 'unreachable' };
    });
  }

  function pushLocal(d) {
    d = d || data();
    if (!configured()) return Promise.reject(new Error('not configured'));
    var chain = Promise.resolve();
    (d.products || []).forEach(function (p) {
      chain = chain.then(function () {
        return api('/products', { method: 'POST', body: { product: p, baseVersion: p.version || 0, writeId: uid('w') } })
          .catch(function (e) {
            if (e.body && e.body.status === 'conflict') {
              return api('/products', { method: 'POST', body: { product: p, baseVersion: e.body.row.version, writeId: uid('w') } });
            }
            throw e;
          });
      });
    });
    return chain.then(function () { return saveState(d); });
  }

  /* ---------- auth (owner only, session cookie) ---------- */

  function authSession() {
    if (!configured()) return Promise.resolve(null);
    return api('/auth/session').then(function (res) {
      signedIn = !!(res && res.email);
      return signedIn ? { email: res.email } : null;
    }).catch(function () { signedIn = false; return null; });
  }

  function signIn(email, password) {
    return api('/auth/login', { method: 'POST', body: { email: email, password: password } })
      .then(function (res) {
        signedIn = true;
        return { email: res.email };
      }).catch(function (e) {
        if (e.status === 401) throw new Error('البريد أو كلمة السر غلط');
        if (e.status === 429) throw new Error('محاولات كتير — استنى ربع ساعة وجرب تاني');
        throw e;
      });
  }

  function setupStatus() {
    if (!configured()) return Promise.resolve({ needed: false });
    return api('/auth/setup-status').catch(function () { return { needed: false }; });
  }

  function setupAdmin(email, password, setupToken) {
    return api('/auth/setup', { method: 'POST', body: { email: email, password: password, setupToken: setupToken } });
  }

  function changePassword(oldPassword, newPassword) {
    return api('/auth/change-password', { method: 'POST', body: { oldPassword: oldPassword, newPassword: newPassword } });
  }

  function signOut() {
    signedIn = false;
    if (!configured()) return Promise.resolve();
    return api('/auth/logout', { method: 'POST', body: {} }).catch(function () {});
  }

  function onAuth(cb) { if (typeof cb === 'function') authHandlers.push(cb); }

  /* ---------- products ---------- */

  function products(opts) {
    opts = opts || {};
    var source = remoteProducts || data().products;
    var list = source.filter(function (p) {
      return opts.includeHidden ? true : p.visible !== false;
    });
    if (opts.category && opts.category !== 'all') {
      list = list.filter(function (p) { return p.category === opts.category; });
    }
    if (opts.featured) list = list.filter(function (p) { return p.featured; });
    return list;
  }

  function product(id) {
    return products({ includeHidden: true }).filter(function (p) { return p.id === id; })[0] || null;
  }

  function stockOf(p) {
    var total = 0;
    Object.keys(p.sizes || {}).forEach(function (k) { total += Number(p.sizes[k]) || 0; });
    return total;
  }

  /* One save, one round trip, one transaction.
     - the row carries a version; the save sends the version it was edited from
     - the write carries an id; the same id arriving twice changes nothing
     - a version that has moved on comes back as a conflict, with both rows,
       and nothing is written */
  function upsertProduct(p, opts) {
    opts = opts || {};
    var writeId = opts.writeId || uid('w');
    var baseVersion = opts.baseVersion != null ? opts.baseVersion : (p.version || 0);

    if (remote()) {
      p.id = p.id || uid('p');
      return api('/products', {
        method: 'POST',
        body: { product: p, baseVersion: baseVersion, writeId: writeId }
      }).then(function (res) {
        var saved = res.row;
        var i = remoteProducts.findIndex(function (x) { return x.id === saved.id; });
        if (i === -1) remoteProducts.unshift(saved); else remoteProducts[i] = saved;
        remoteError = null;
        return saved;
      }).catch(function (e) {
        if (e.body && e.body.status === 'conflict') {
          var err = new Error('conflict');
          err.conflict = { mine: p, theirs: e.body.row };
          throw err;
        }
        remoteError = e;
        console.error('HOMEN: تعذر حفظ المنتج', e);
        throw e;
      });
    }

    /* this browser only: the same rules, in memory and in localStorage */
    var d = data();
    var i = d.products.findIndex(function (x) { return x.id === p.id; });
    var cur = i === -1 ? null : d.products[i];
    if (cur && cur.lastWriteId === writeId) return p;
    if (cur && baseVersion && cur.version && cur.version !== baseVersion) {
      var err2 = new Error('conflict');
      err2.conflict = { mine: p, theirs: cur };
      return Promise.reject(err2);
    }
    p.id = p.id || uid('p');
    p.version = (cur && cur.version ? cur.version : 0) + 1;
    p.lastWriteId = writeId;
    if (i === -1) d.products.unshift(p); else d.products[i] = p;
    save(d);
    return Promise.resolve(p);
  }

  function deleteProduct(id) {
    if (remote()) {
      /* the row, its photos and its uploaded files go together */
      return api('/products/' + encodeURIComponent(id), { method: 'DELETE' }).then(function () {
        remoteProducts = remoteProducts.filter(function (x) { return x.id !== id; });
        return true;
      }).catch(function (e) { remoteError = e; console.error('HOMEN: تعذر الحذف', e); throw e; });
    }
    var d = data();
    d.products = d.products.filter(function (p) { return p.id !== id; });
    save(d);
  }

  /* ---------- cart ---------- */

  function cart() {
    try { return JSON.parse(localStorage.getItem(CART)) || []; } catch (e) { return []; }
  }

  function setCart(items) {
    localStorage.setItem(CART, JSON.stringify(items));
    document.dispatchEvent(new CustomEvent('homen:cart'));
    return items;
  }

  function addToCart(id, size, qty) {
    var p = product(id);
    if (!p) return null;
    qty = Math.max(1, Number(qty) || 1);
    var cap = (p.sizes && typeof p.sizes[size] === 'number') ? p.sizes[size] : Infinity;
    if (cap <= 0) return setCart(cart());
    var items = cart();
    var line = items.filter(function (l) { return l.id === id && l.size === size; })[0];
    if (line) { line.qty = Math.min(cap, line.qty + qty); } else { items.push({ id: id, size: size, qty: Math.min(cap, qty) }); }
    return setCart(items);
  }

  function updateQty(id, size, qty) {
    var p = product(id);
    var cap = (p && p.sizes && typeof p.sizes[size] === 'number') ? p.sizes[size] : Infinity;
    var items = cart().map(function (l) {
      if (l.id === id && l.size === size) l.qty = Math.min(cap, Math.max(0, Number(qty) || 0));
      return l;
    }).filter(function (l) { return l.qty > 0; });
    return setCart(items);
  }

  /* move a cart line to another size: merges into an existing line of that
     size, quantity capped at that size's stock */
  function changeCartSize(id, fromSize, toSize) {
    var prod = product(id);
    if (!prod || fromSize === toSize) return cart();
    var cap = (prod.sizes && typeof prod.sizes[toSize] === 'number') ? prod.sizes[toSize] : Infinity;
    if (cap <= 0) return cart();
    var items = cart();
    var line = items.filter(function (l) { return l.id === id && l.size === fromSize; })[0];
    if (!line) return cart();
    var target = items.filter(function (l) { return l.id === id && l.size === toSize; })[0];
    if (target) {
      target.qty = Math.min(cap, target.qty + line.qty);
      items = items.filter(function (l) { return l !== line; });
    } else {
      line.size = toSize;
      line.qty = Math.min(cap, line.qty);
    }
    return setCart(items);
  }

  function removeLine(id, size) {
    return setCart(cart().filter(function (l) { return !(l.id === id && l.size === size); }));
  }

  function clearCart() { return setCart([]); }

  function cartDetailed() {
    return cart().map(function (l) {
      var p = product(l.id);
      if (!p) return null;
      return {
        id: l.id, size: l.size, qty: l.qty,
        name: p.name, color: p.color, price: p.price,
        image: imagesOf(p).flat, lineTotal: p.price * l.qty
      };
    }).filter(Boolean);
  }

  function totals(items) {
    var s = data().settings;
    var sub = items.reduce(function (a, l) { return a + l.lineTotal; }, 0);
    var shipping = sub === 0 ? 0 : (s.freeShippingOver && sub >= s.freeShippingOver ? 0 : Number(s.shipping) || 0);
    return { subtotal: sub, shipping: shipping, total: sub + shipping };
  }

  /* ---------- orders ---------- */

  function createOrder(payload) {
    payload = payload || {};
    var d = data();
    /* the id is minted once per checkout, and a retried submit carries the same
       one: the order that already exists is handed back, never a second order */
    if (payload.id) {
      var already = (d.orders || []).filter(function (o) { return o.id === payload.id; })[0];
      if (already) return { ok: true, order: already, replayed: true };
    }
    var items = (payload.items && payload.items.length) ? payload.items.map(function(l){
      var prod = product(l.id); var price = prod ? prod.price : Number(l.price)||0; var qty=Math.max(1,Math.floor(Number(l.qty)||1));
      return { id:l.id, size:l.size, qty:qty, name:prod?prod.name:l.name, color:prod?prod.color:l.color, price:price, image:l.image||'', lineTotal:price*qty };
    }) : cartDetailed();
    if (!items.length) return { ok: false, error: 'Your bag is empty' };
    var t = totals(items);
    if (payload.shipping != null) { t.shipping = Math.max(0, Number(payload.shipping)||0); t.total = t.subtotal + t.shipping; }
    var order = {
      id: payload.id || uid('o'),
      no: orderNo(),
      createdAt: new Date().toISOString(),
      status: 'new',
      items: items,
      subtotal: t.subtotal,
      shipping: t.shipping,
      total: t.total,
      customer: {
        name: payload.name || '',
        phone: payload.phone || '',
        altPhone: payload.altPhone || '',
        governorate: payload.governorate || '',
        address: payload.address || '',
        notes: payload.notes || ''
      },
      payment: payload.payment || 'cod',
      source: ['site','facebook','instagram','tiktok','whatsapp','manual'].indexOf(payload.source)>=0 ? payload.source : 'site'
    };
    d.orders.unshift(order);

    /* customer roll-up */
    var key = (order.customer.phone || '').replace(/\s+/g, '');
    var cust = d.customers.filter(function (c) { return c.phone === key; })[0];
    if (!cust) {
      cust = { id: uid('c'), name: order.customer.name, phone: key, orders: 0, spent: 0, first: order.createdAt, last: order.createdAt };
      d.customers.push(cust);
    }
    cust.name = order.customer.name || cust.name;
    cust.orders += 1;
    cust.spent += order.total;
    cust.last = order.createdAt;

    /* stock */
    order.items.forEach(function (l) {
      var p = d.products.filter(function (x) { return x.id === l.id; })[0];
      if (p && p.sizes && typeof p.sizes[l.size] === 'number') {
        p.sizes[l.size] = Math.max(0, p.sizes[l.size] - l.qty);
      }
    });

    save(d);
    if (!payload.items) clearCart();
    /* an order also goes to the shop's database, when there is one. The
       verdict comes back with the order, so a shop that refuses it (a price
       that moved, a piece that is gone) can be told to the customer instead of
       being swallowed. */
    var pushed = remote() ? pushOrder(order) : null;
    return { ok: true, order: order, pushed: pushed };
  }

  function updateOrder(id, patch) {
    var d = data();
    var o = d.orders.filter(function (x) { return x.id === id; })[0];
    if (!o) return null;
    if (patch && patch.status === 'cancelled' && o.status !== 'cancelled') {
      (o.items || []).forEach(function (l) {
        var p = d.products.filter(function (x) { return x.id === l.id; })[0];
        if (p && p.sizes && typeof p.sizes[l.size] === 'number') p.sizes[l.size] += l.qty;
      });
    }
    Object.assign(o, patch);
    /* local write only: save() would also POST /admin/state concurrently,
       and that whole-row write could resurrect the pre-patch order */
    memoryFallback = d; write(d);
    if (remote() && signedIn) {
      return api('/orders/' + encodeURIComponent(id), { method: 'PATCH', auth: true, body: patch || {} })
        .then(function () { return o; })
        .catch(function (e) { remoteError = e; return refresh().then(function () { throw e; }); });
    }
    return Promise.resolve(o);
  }

  function deleteOrder(id) {
    var d = data();
    d.orders = d.orders.filter(function (o) { return o.id !== id; });
    /* local write only, then await the server: save() here fired a
       concurrent POST /admin/state whose whole-row shop_state write
       raced the DELETE and brought the order back on reload */
    memoryFallback = d; write(d);
    if (remote() && signedIn) {
      return api('/orders/' + encodeURIComponent(id), { method: 'DELETE', auth: true })
        .then(function () { return d.orders; })
        .catch(function (e) {
          if (e.status === 404) return d.orders; /* already gone server-side */
          remoteError = e;
          return refresh().then(function () { throw e; });
        });
    }
    return Promise.resolve(d.orders);
  }

  function cleanupImages() {
    if (!remote() || !signedIn) return Promise.reject(new Error('سجل دخولك الأول'));
    return api('/admin/cleanup-images', { method: 'POST', body: {} });
  }

  function stats() {
    var d = data();
    var today = todayISO();
    var paid = d.orders.filter(function (o) { return o.status !== 'cancelled'; });
    var revenue = paid.reduce(function (a, o) { return a + o.total; }, 0);
    var todayOrders = paid.filter(function (o) { return (o.createdAt || '').slice(0, 10) === today; });
    var todayRevenue = todayOrders.reduce(function (a, o) { return a + o.total; }, 0);
    var newOrders = d.orders.filter(function (o) { return o.status === 'new'; }).length;
    var lowStock = d.products.filter(function (p) { return stockOf(p) <= 5; }).length;
    return {
      revenue: revenue,
      orders: d.orders.length,
      todayRevenue: todayRevenue,
      todayOrders: todayOrders.length,
      aov: paid.length ? Math.round(revenue / paid.length) : 0,
      newOrders: newOrders,
      lowStock: lowStock,
      customers: d.customers.length,
      products: d.products.length
    };
  }

  function salesByDay(days) {
    var d = data();
    var out = [];
    for (var i = days - 1; i >= 0; i--) {
      var dt = new Date();
      dt.setDate(dt.getDate() - i);
      var key = dt.toISOString().slice(0, 10);
      var sum = d.orders.filter(function (o) {
        return o.status !== 'cancelled' && (o.createdAt || '').slice(0, 10) === key;
      }).reduce(function (a, o) { return a + o.total; }, 0);
      out.push({ day: key, total: sum });
    }
    return out;
  }

  /* ---------- whatsapp ---------- */

  function waNumber() {
    return String(data().settings.whatsapp || '').replace(/[^\d]/g, '');
  }

  function waLink(text) {
    return 'https://wa.me/' + waNumber() + '?text=' + encodeURIComponent(text);
  }

  function orderMessage(order) {
    var s = data().settings;
    var lines = [];
    lines.push('New HOMEN order — ' + order.no);
    lines.push('');
    order.items.forEach(function (l) {
      lines.push('• ' + l.name + ' / ' + l.color + ' — Size ' + l.size + ' × ' + l.qty + ' = ' + money(l.lineTotal));
    });
    lines.push('');
    lines.push('Subtotal: ' + money(order.subtotal));
    lines.push('Shipping: ' + money(order.shipping));
    lines.push('Total: ' + money(order.total));
    lines.push('');
    lines.push('Name: ' + order.customer.name);
    lines.push('Phone: ' + order.customer.phone);
    if (order.customer.altPhone) lines.push('Second phone: ' + order.customer.altPhone);
    if (order.customer.governorate) lines.push('Governorate: ' + order.customer.governorate);
    lines.push('Address: ' + order.customer.address);
    if (order.customer.notes) lines.push('Notes: ' + order.customer.notes);
    var payLabel = ({ cod: 'Cash on delivery', instapay: 'InstaPay (transfer)', vodafone: 'Vodafone Cash' }[order.payment] || order.payment);
    lines.push('Payment: ' + payLabel);
    /* where to send the money, when the shop has set a destination for it.
       An InstaPay link counts only over https — a plain-http or half-written
       address is never put in a message for a customer to pay into. */
    var link = String(s.instapayLink || '').trim();
    if (!/^https:\/\/[^ ]+$/i.test(link)) link = '';
    var dest = String((order.payment === 'instapay' ? (String(s.instapayHandle || '').trim() || link)
                    : order.payment === 'vodafone' ? s.vodafoneNumber
                    : '') || '').trim();
    if (dest) lines.push('Transfer to: ' + dest);
    if (dest && order.payment === 'instapay' && link) {
      lines.push('InstaPay link: ' + link);
    }
    if (dest && String(s.paymentNote || '').trim()) lines.push(String(s.paymentNote).trim());
    return lines.join('\n');
  }

  /* What to tell a customer when the shop's database refused an order. Never
     a silent drop: every refusal has a sentence, and none of them pretends the
     order went through. */
  function orderError(res) {
    var reason = (res && res.reason) || '';
    if (reason === 'total') return 'Prices changed since you opened the page, so your total no longer matches. Refresh and try again — your order was not placed.';
    if (reason === 'product') return 'A piece in your order no longer exists. Refresh to see what is available — your order was not placed.';
    if (reason === 'items') return 'Something in your order is not right. Refresh and try again — your order was not placed.';
    if (reason === 'stock') return 'The quantity you asked for is not available. Refresh to see what is in stock — your order was not placed.';
    if (reason === 'size') return 'A size in your order does not exist for that piece. Refresh and choose another size — your order was not placed.';
    if (reason === 'payment') return 'That payment method is not available right now. Choose another — your order was not placed.';
    if (reason === 'missing id') return 'Something went wrong with the order. Try again — your order was not placed.';
    return 'The order was not placed with the shop. Try again or message us on WhatsApp.';
  }

  /* ---------- export ---------- */

  window.HOMEN = {
    KEY: KEY,
    SIZES: SIZES,
    configured: configured,
    remote: remote,
    load: load,
    remoteError: function () { return remoteError; },
    signIn: signIn,
    setupStatus: setupStatus,
    setupAdmin: setupAdmin,
    changePassword: changePassword,
    signOut: signOut,
    authSession: authSession,
    onAuth: onAuth,
    data: data,
    save: save,
    reset: reset,
    ensurePassword: ensurePassword,
    hash: hash,
    products: products,
    product: product,
    stockOf: stockOf,
    upsertProduct: upsertProduct,
    deleteProduct: deleteProduct,
    cart: cart,
    addToCart: addToCart,
    imagesOf: imagesOf,
    colourHex: colourHex,
    hasModel: hasModel,
    ROLES: ROLES,
    updateQty: updateQty,
    changeCartSize: changeCartSize,
    removeLine: removeLine,
    clearCart: clearCart,
    cartDetailed: cartDetailed,
    totals: totals,
    createOrder: createOrder,
    orderError: orderError,
    dbInfo: dbInfo,
    pushLocal: pushLocal,
    refresh: refresh,
    watch: watch,
    liveState: liveState,
    uploadImage: uploadImage,
    updateOrder: updateOrder,
    deleteOrder: deleteOrder,
    cleanupImages: cleanupImages,
    stats: stats,
    salesByDay: salesByDay,
    waNumber: waNumber,
    waLink: waLink,
    orderMessage: orderMessage,
    money: money,
    moneyShort: moneyShort,
    esc: esc,
    uid: uid,
    todayISO: todayISO
  };
})();
