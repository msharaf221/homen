/* HOMEN — data layer
   كل حاجة بتتحفظ في المتصفح (localStorage) على الجهاز اللي فاتح الموقع.
   مفيش سيرفر، عشان الموقع شغال على GitHub Pages. النسخ الاحتياطي من لوحة الإدارة. */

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

  /* The shop's own number: HM-1042, HM-1043. Only the shop assigns one, from
     its own counter in the shop data, so two customers can never be given the
     same number by their own phones. */
  function orderNo(d) {
    var last = Number((d && d.settings && d.settings.lastOrderNo) || 1041);
    last += 1;
    if (d && d.settings) d.settings.lastOrderNo = last;
    return 'HM-' + last;
  }

  /* The customer's own reference: R-K7Q-1001. It is made on the customer's
     device, from a short code that device keeps, and it never touches the
     shop's counter. The shop reads it back when the order comes in on
     WhatsApp and gives the order its own HM number. */
  function deviceCode() {
    var code = '';
    try { code = localStorage.getItem('homen.device') || ''; } catch (e) {}
    if (!code) {
      var abc = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
      var buf = new Uint8Array(3);
      if (window.crypto && window.crypto.getRandomValues) window.crypto.getRandomValues(buf);
      else for (var i = 0; i < 3; i++) buf[i] = Math.floor(Math.random() * 32);
      code = Array.prototype.map.call(buf, function (b) { return abc[b % abc.length]; }).join('');
      try { localStorage.setItem('homen.device', code); } catch (e) {}
    }
    return code;
  }

  function customerRef() {
    var n = 1000;
    try { n = Number(localStorage.getItem('homen.refNo') || 1000) || 1000; } catch (e) {}
    n += 1;
    try { localStorage.setItem('homen.refNo', String(n)); } catch (e) {}
    return 'R-' + deviceCode() + '-' + n;
  }

  /* an order that arrived from the site carries the customer's reference and
     no shop number yet; the shop gives it one the first time it sees it.
     data() hands back a fresh copy on every call, so the order is looked up
     again inside the copy that gets saved. */
  function ensureNo(orderOrId) {
    var d = data();
    var id = typeof orderOrId === 'string' ? orderOrId : (orderOrId && orderOrId.id);
    if (!id) return null;
    var order = (d.orders || []).filter(function (o) { return o.id === id; })[0];
    if (!order || order.no) return order || null;
    order.no = orderNo(d);
    if (!order.history) order.history = [];
    order.history.push({ status: order.status || 'new', at: new Date().toISOString(), note: 'رقم المحل اتحدد' });
    save(d);
    if (remote() && accessToken) {
      api('/rpc/update_order', { method: 'POST', auth: true, body: { p_id: id, p_patch: { no: order.no } } })
        .catch(function (e) { remoteError = e; console.error('HOMEN: تعذر تسجيل رقم المحل في قاعدة البيانات', e); });
    }
    return order;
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
      tagline: 'More than brand™',
      currency: 'EGP',
      whatsapp: '+201064924939',
      whatsappDisplay: '01064924939',
      instagram: 'https://www.instagram.com/homen.co',
      email: '',
      city: 'Cairo, Egypt',
      shipping: 80,
      freeShippingOver: 2500,
      codEnabled: true,
      instapayEnabled: true,
      vodafoneEnabled: true,
      adminUser: 'homen',
      adminPassHash: 'PLACEHOLDER',
      defaultAdminPass: 'homen2026',
      passwordChanged: false,
      pricesArePlaceholders: true,
      /* the first real order the shop records is HM-1042 */
      lastOrderNo: 1041,
      /* the shop's own database, filled in from the admin's settings screen */
      db: { url: '', anonKey: '' }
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
      footerNote: 'More than brand™ — Cairo, Egypt'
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
  var ROLES = ['flat', 'model', 'flip'];

  function normImages(list) {
    if (!Array.isArray(list)) return [];
    return list.map(function (im, i) {
      if (typeof im === 'string') return { src: im, role: i === 0 ? 'flat' : (i === 1 ? 'flip' : 'flat') };
      return { src: im.src || '', role: ROLES.indexOf(im.role) > -1 ? im.role : 'flat' };
    }).filter(function (im) { return !!im.src; });
  }

  function migrate(d) {
    (d.products || []).forEach(function (p) { p.images = normImages(p.images); });
    /* data saved before the human order number, the status history and the
       database panel existed still has to open */
    if (!d.settings) d.settings = {};
    if (typeof d.settings.lastOrderNo !== 'number') d.settings.lastOrderNo = 1041;
    if (!d.settings.db) d.settings.db = { url: '', anonKey: '' };
    (d.orders || []).forEach(function (o) {
      if (!o.history || !o.history.length) {
        o.history = [{ status: o.status || 'new', at: o.createdAt || new Date().toISOString(), note: '' }];
      }
    });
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
    /* only the shop's own signed-in browser writes the shop's row. A customer
       placing an order writes nothing but that order, through place_order(). */
    if (remote() && accessToken) {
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
      return hash(d.settings.defaultAdminPass).then(function (h) {
        d.settings.adminPassHash = h;
        save(d);
        return h;
      });
    }
    return Promise.resolve(d.settings.adminPassHash);
  }

  /* ---------- backend: Supabase, or this browser for local development ----------
     Every page reads through products(), product() and imagesOf(); the admin
     writes through upsertProduct() and save(). Which of the two backends sits
     underneath is decided here and nowhere else. */

  var CFG = (function () {
    /* The deployed config is what every visitor uses: it is the only one that
       ships with the site, so it is the only one a customer's phone can have.
       A device with no config — a copy opened from a folder, a preview — falls
       back to the url and key saved in this browser by the panel. With
       neither, the shop is local, and says so. */
    var deployed = (typeof window !== 'undefined' && window.HOMEN_SUPABASE) || {};
    if (deployed.url && deployed.anonKey) {
      return { url: deployed.url, anonKey: deployed.anonKey, source: 'config' };
    }
    try {
      var raw = localStorage.getItem(KEY);
      if (raw) {
        var d = JSON.parse(raw);
        var db = d && d.settings && d.settings.db;
        if (db && db.url && db.anonKey) return { url: db.url, anonKey: db.anonKey, source: 'panel' };
      }
    } catch (e) {}
    return { source: 'none' };
  })();
  var remoteProducts = null;      /* filled by load() when a backend is configured */
  var remoteState = null;         /* settings, copy, orders, customers */
  var remoteError = null;
  var accessToken = null;         /* set by the admin's sign-in */
  var sbClient = null;
  var authWired = false;

  function configured() { return !!(CFG && CFG.url && CFG.anonKey); }

  /* which database is in force, and where it came from: the admin says it out
     loud, so "I set it in the panel" and "the site uses it" cannot be confused */
  function dbInfo() {
    return {
      url: CFG.url || '',
      anonKey: CFG.anonKey || '',
      source: CFG.source || 'none',
      configured: configured()
    };
  }
  function remote() { return configured() && !!remoteProducts; }

  function apiBase() { return String(CFG.url).replace(/\/+$/, '') + '/rest/v1'; }

  function api(path, opts) {
    opts = opts || {};
    var headers = { apikey: CFG.anonKey, 'Content-Type': 'application/json' };
    headers.Authorization = 'Bearer ' + ((opts.auth && accessToken) ? accessToken : CFG.anonKey);
    if (opts.prefer) headers.Prefer = opts.prefer;
    var init = { method: opts.method || 'GET', headers: headers };
    if (opts.body !== undefined) init.body = JSON.stringify(opts.body);
    return fetch(apiBase() + path, init).then(function (r) {
      if (!r.ok) {
        return r.text().then(function (t) { throw new Error('Supabase ' + r.status + ': ' + t); });
      }
      return r.status === 204 ? null : r.json();
    });
  }

  var PRODUCT_COLS = 'id,name,name_ar,color,color_ar,price,compare_at,category,drop_name,badge,variant,featured,visible,sizes,description,description_ar,sort,product_images(src,role,position)';

  function rowToProduct(r) {
    var imgs = (r.product_images || []).slice().sort(function (a, b) { return (a.position || 0) - (b.position || 0); });
    return {
      id: r.id,
      name: r.name,
      nameAr: r.name_ar || '',
      color: r.color || '',
      colorAr: r.color_ar || '',
      price: Number(r.price) || 0,
      compareAt: Number(r.compare_at) || 0,
      category: r.category || 'hoodies',
      drop: r.drop_name || '',
      badge: r.badge || '',
      variant: r.variant || '',
      featured: !!r.featured,
      visible: r.visible !== false,
      sizes: r.sizes || {},
      desc: r.description || '',
      descAr: r.description_ar || '',
      sort: Number(r.sort) || 0,
      version: Number(r.version) || 1,
      images: imgs.map(function (i) { return { src: i.src, role: i.role }; })
    };
  }

  function productToRow(p) {
    return {
      id: p.id,
      name: p.name,
      name_ar: p.nameAr || null,
      color: p.color || null,
      color_ar: p.colorAr || null,
      price: Number(p.price) || 0,
      compare_at: Number(p.compareAt) || 0,
      category: p.category || null,
      drop_name: p.drop || null,
      badge: p.badge || null,
      variant: p.variant || null,
      featured: !!p.featured,
      visible: p.visible !== false,
      sizes: p.sizes || {},
      description: p.desc || null,
      description_ar: p.descAr || null,
      sort: Number(p.sort) || 0
    };
  }

  /* The shop's data is two rows with two audiences. The public row holds the
     settings a storefront paints with and the page copy; the shop's own row
     holds the orders, the customers and the admin password. A visitor may read
     the first and is refused the second, so the second is only asked for once
     the admin is signed in. */
  var PUBLIC_SETTING_KEYS = ['storeName', 'tagline', 'currency', 'whatsapp', 'whatsappDisplay',
    'instagram', 'email', 'city', 'shipping', 'freeShippingOver',
    'codEnabled', 'instapayEnabled', 'vodafoneEnabled',
    /* where a customer sends a transfer: the storefront has to read these */
    'instapayHandle', 'instapayLink', 'vodafoneNumber', 'paymentNote'];
  var PRIVATE_SETTING_KEYS = ['adminUser', 'adminPassHash', 'passwordChanged',
    'pricesArePlaceholders', 'lastOrderNo', 'db'];

  function pick(obj, keys) {
    var out = {};
    keys.forEach(function (k) { if (obj && obj[k] !== undefined) out[k] = obj[k]; });
    return out;
  }

  /* Resolves once the shop has data: from Supabase when configured, from this
     browser otherwise. Every page waits on this before it paints. */
  function load() {
    if (!configured()) {
      remoteProducts = null;
      return Promise.resolve(data());
    }
    /* the admin's session is what decides whether the shop's own row may be
       read at all, and it has to be restored before the first request */
    var session = client() ? authSession() : Promise.resolve(null);
    return session.then(function () {
      var jobs = [
        api('/products?select=' + PRODUCT_COLS + '&order=sort.asc'),
        api('/shop_public?id=eq.default&select=data')
      ];
      if (accessToken) {
        jobs.push(api('/shop_state?id=eq.default&select=data', { auth: true }));
        /* an order can arrive before the owner has ever signed in; this adopts
           that row so from now on only they can read it */
        jobs.push(api('/rpc/claim_shop', { method: 'POST', auth: true, body: {} }));
      }
      return Promise.all(jobs);
    }).then(function (res) {
      remoteProducts = (res[0] || []).map(rowToProduct);
      var pub = (res[1] && res[1][0] && res[1][0].data) || null;
      var priv = (res[2] && res[2][0] && res[2][0].data) || null;
      var d = data();
      if (pub) {
        if (pub.settings) d.settings = Object.assign({}, d.settings, pick(pub.settings, PUBLIC_SETTING_KEYS));
        if (pub.content) d.content = pub.content;
      }
      if (priv) {
        if (priv.settings) d.settings = Object.assign({}, d.settings, pick(priv.settings, PRIVATE_SETTING_KEYS));
        if (priv.orders) d.orders = priv.orders;
        if (priv.customers) d.customers = priv.customers;
      }
      memoryFallback = d;
      write(d);
      remoteState = priv;
      remoteError = null;
      return data();
    }).catch(function (e) {
      remoteError = e;
      remoteProducts = null;
      console.error('HOMEN: تعذر قراءة البيانات من Supabase', e);
      return data();
    });
  }

  /* Re-read the rows that matter. Called on window focus, on tab visible, and
     when the live channel says something changed. A deleted row disappears on
     the next refresh instead of lingering as if it were live. */
  function refresh() {
    if (!configured()) return Promise.resolve(data());
    return load();
  }

  /* Live updates, with a defined behaviour when the channel drops: the admin
     falls back to refetching on focus and says so, rather than pretending it is
     still live. */
  var liveChannel = null;
  var liveDropped = false;
  var liveHandlers = [];

  function watch(cb) {
    if (typeof cb === 'function') liveHandlers.push(cb);
    var c = client();
    if (!c || !remote() || liveChannel) return;
    try {
      liveChannel = c.channel('homen-admin')
        .on('postgres_changes', { event: '*', schema: 'public', table: 'products' }, function () {
          refresh().then(function () { liveHandlers.forEach(function (f) { f({ source: 'live' }); }); });
        })
        .subscribe(function (status) {
          if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') {
            liveDropped = true;
            liveHandlers.forEach(function (f) { f({ source: 'dropped' }); });
          }
        });
    } catch (e) { liveDropped = true; }
  }

  function liveState() { return { dropped: liveDropped, active: !!liveChannel && !liveDropped }; }

  /* Uploads land on a path that is unique per upload, so two phones adding a
     photo to the same product never overwrite each other. The product's folder
     is what delete_product() cleans up. */
  function uploadImage(file, productId) {
    var ext = (String(file.name || '').split('.').pop() || 'jpg').toLowerCase().replace(/[^a-z0-9]/g, '');
    var path = 'products/' + (productId || 'unassigned') + '/' + Date.now().toString(36) + '-' +
      Math.random().toString(36).slice(2, 8) + '.' + ext;
    var c = client();
    if (!c) {
      return new Promise(function (res, rej) {
        var fr = new FileReader();
        fr.onload = function () { res({ src: fr.result, path: null }); };
        fr.onerror = function () { rej(new Error('read failed')); };
        fr.readAsDataURL(file);
      });
    }
    return c.storage.from('product-images').upload(path, file, { contentType: file.type, upsert: false })
      .then(function (r) {
        if (r.error) throw r.error;
        var pub = c.storage.from('product-images').getPublicUrl(path);
        return { src: pub.data.publicUrl, path: path };
      });
  }

  /* One save writes two rows: the public half that anyone may read, and the
     shop's half that only this signed-in browser can read or write. The split
     is by key, not by hope: a key that is not in the public list never leaves
     this browser.
     Orders are not in either row here. An order is added by place_order() and
     changed by update_order(), one at a time, so a save from the panel can
     never write back a list that is missing an order that arrived meanwhile. */
  function saveState(d) {
    if (!remote()) return Promise.resolve(false);
    var pub = { settings: pick(d.settings, PUBLIC_SETTING_KEYS), content: d.content || {} };
    var priv = {
      settings: pick(d.settings, PRIVATE_SETTING_KEYS),
      customers: d.customers || []
    };
    return Promise.all([
      api('/shop_public?on_conflict=id', {
        method: 'POST', auth: true, prefer: 'resolution=merge-duplicates',
        body: [{ id: 'default', data: pub }]
      }),
      api('/shop_state?on_conflict=id', {
        method: 'POST', auth: true, prefer: 'resolution=merge-duplicates',
        body: [{ id: 'default', data: priv }]
      })
    ]).then(function () { return true; });
  }

  /* A customer's order goes up through place_order(): it adds the order and
     hands back only that order, and it needs no read access to the shop's row.
     It is sent after the order is already saved on the device and the WhatsApp
     message is ready, so a database that is down never loses a sale. */
  function pushOrder(order) {
    var payload = {
      id: order.id,
      ref: order.ref || '',
      no: order.no || '',
      items: order.items || [],
      subtotal: order.subtotal,
      shipping: order.shipping,
      total: order.total,
      customer: order.customer || {},
      payment: order.payment || 'cod',
      source: order.source || 'site'
    };
    /* signed in, the call carries the shop's own token: that is what lets a
       manual order keep the HM number it was given */
    return api('/rpc/place_order', { method: 'POST', auth: !!accessToken, body: { p_order: payload } }).then(function (res) {
      if (!res || (res.status !== 'ok' && res.status !== 'replayed')) {
        remoteError = new Error('place_order: ' + ((res && res.status) || 'no answer'));
        return res || { status: 'unreachable' };
      }
      var row = res.order || null;
      if (row && row.id) {
        var d = data();
        var i = d.orders.findIndex(function (o) { return o.id === row.id; });
        if (i > -1 && row.no && !d.orders[i].no) { d.orders[i].no = row.no; write(d); }
      }
      return res;
    }).catch(function (e) {
      remoteError = e;
      console.error('HOMEN: الأوردر اتحفظ على الجهاز بس، مش في قاعدة البيانات', e);
      return { status: 'unreachable' };
    });
  }

  /* The one-time move from this browser into the database: the products, the
     public row and the shop's row, all as the signed-in owner. Orders are part
     of it, because this is the moment the local ones become the shop's. */
  function pushLocal(d) {
    d = d || data();
    if (!configured()) return Promise.reject(new Error('not configured'));
    var rows = (d.products || []).map(productToRow);
    var pub = { settings: pick(d.settings, PUBLIC_SETTING_KEYS), content: d.content || {} };
    var priv = {
      settings: pick(d.settings, PRIVATE_SETTING_KEYS),
      orders: d.orders || [],
      customers: d.customers || []
    };
    var chain = Promise.resolve();
    if (rows.length) {
      chain = chain.then(function () {
        return api('/products?on_conflict=id', {
          method: 'POST', auth: true, prefer: 'resolution=merge-duplicates', body: rows
        });
      });
    }
    return chain.then(function () {
      return api('/shop_public?on_conflict=id', {
        method: 'POST', auth: true, prefer: 'resolution=merge-duplicates',
        body: [{ id: 'default', data: pub }]
      });
    }).then(function () {
      return api('/shop_state?on_conflict=id', {
        method: 'POST', auth: true, prefer: 'resolution=merge-duplicates',
        body: [{ id: 'default', data: priv }]
      });
    });
  }

  /* ---------- auth (Supabase, in the admin only) ---------- */

  function client() {
    if (sbClient) return sbClient;
    if (!configured() || !window.supabase || !window.supabase.createClient) return null;
    sbClient = window.supabase.createClient(CFG.url, CFG.anonKey);
    if (!authWired) {
      authWired = true;
      sbClient.auth.onAuthStateChange(function (ev, sess) {
        accessToken = sess ? sess.access_token : null;
      });
    }
    return sbClient;
  }

  function authSession() {
    var c = client();
    if (!c) return Promise.resolve(null);
    return c.auth.getSession().then(function (r) {
      var sess = r && r.data ? r.data.session : null;
      accessToken = sess ? sess.access_token : null;
      return sess;
    });
  }

  function signIn(email, password) {
    var c = client();
    if (!c) return Promise.reject(new Error('not configured'));
    return c.auth.signInWithPassword({ email: email, password: password }).then(function (r) {
      if (r.error) throw r.error;
      accessToken = r.data.session ? r.data.session.access_token : null;
      return r.data.session;
    });
  }

  function signOut() {
    var c = client();
    accessToken = null;
    if (!c) return Promise.resolve();
    return c.auth.signOut();
  }

  function onAuth(cb) {
    var c = client();
    if (!c) return;
    c.auth.onAuthStateChange(function (ev, sess) { cb(sess); });
  }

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
      var payload = productToRow(p);
      payload.images = (p.images || []).map(function (im, i) {
        return { src: im.src, role: im.role || 'flat', position: i };
      });
      return api('/rpc/save_product', {
        method: 'POST', auth: true,
        body: { p: payload, base_version: baseVersion, write_id: writeId }
      }).then(function (res) {
        if (res && res.status === 'conflict') {
          var err = new Error('conflict');
          err.conflict = { mine: p, theirs: rowToProduct(res.row) };
          throw err;
        }
        var saved = rowToProduct(res.row);
        var i = remoteProducts.findIndex(function (x) { return x.id === saved.id; });
        if (i === -1) remoteProducts.unshift(saved); else remoteProducts[i] = saved;
        remoteError = null;
        return saved;
      }).catch(function (e) {
        remoteError = e;
        if (!e.conflict) console.error('HOMEN: تعذر الحفظ في Supabase', e);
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
      return api('/rpc/delete_product', { method: 'POST', auth: true, body: { p_id: id } }).then(function () {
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
    var items = cart();
    var line = items.filter(function (l) { return l.id === id && l.size === size; })[0];
    if (line) { line.qty += qty; } else { items.push({ id: id, size: size, qty: qty }); }
    return setCart(items);
  }

  function updateQty(id, size, qty) {
    var items = cart().map(function (l) {
      if (l.id === id && l.size === size) l.qty = Math.max(0, Number(qty) || 0);
      return l;
    }).filter(function (l) { return l.qty > 0; });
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

  /* every status change is kept, so the order carries its own story and the
     track page has something true to show */
  var STATUS_FLOW = {
    new: 'جديد', confirmed: 'مؤكد', packed: 'متجهز', shipped: 'اتشحن',
    delivered: 'اتسلم', cancelled: 'ملغي'
  };

  function createOrder(payload) {
    payload = payload || {};
    var d = data();
    var manual = payload.source === 'manual';
    var items = manual ? (payload.items || []) : cartDetailed();
    if (!items.length) return { ok: false, error: manual ? 'ضيف صنف واحد على الأقل' : 'السلة فاضية' };
    var t = manual ? {
      subtotal: items.reduce(function (a, l) { return a + (Number(l.lineTotal) || 0); }, 0),
      shipping: Number(payload.shipping) || 0
    } : totals(items);
    if (manual) t.total = t.subtotal + t.shipping;
    var createdAt = new Date().toISOString();
    var order = {
      id: payload.id || uid('o'),
      /* the shop's number is the shop's to give: a site order leaves it empty
         and carries the customer's own reference instead */
      no: manual ? orderNo(d) : '',
      ref: manual ? String(payload.ref || '').trim() : customerRef(),
      createdAt: createdAt,
      status: 'new',
      history: [{ status: 'new', at: createdAt, note: manual ? 'اتسجل من الإدارة' : 'الأوردر اتحط من الموقع' }],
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
      source: manual ? 'manual' : 'site'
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
    if (!manual) clearCart();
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
    var nextStatus = patch && patch.status;
    if (nextStatus && nextStatus !== o.status) {
      o.history = o.history || [];
      o.history.push({ status: nextStatus, at: new Date().toISOString(), note: '' });
    }
    Object.assign(o, patch);
    save(d);
    if (remote() && accessToken) {
      api('/rpc/update_order', { method: 'POST', auth: true, body: { p_id: id, p_patch: patch || {} } })
        .catch(function (e) { remoteError = e; console.error('HOMEN: تعذر تحديث الأوردر في قاعدة البيانات', e); });
    }
    return o;
  }

  /* the track page asks by number and phone; both have to match, and the
     lookup only ever sees this device's orders */
  function findOrder(no, phone) {
    var norm = function (x) { return String(x || '').toUpperCase().replace(/[^A-Z0-9]/g, ''); };
    var digits = function (x) { return String(x || '').replace(/[^0-9]/g, ''); };
    var want = norm(no);
    if (!want) return null;
    var tail = digits(phone).slice(-4);
    if (tail.length < 4) return null;
    var hit = data().orders.filter(function (o) {
      var oph = digits(o.customer && o.customer.phone).slice(-4);
      if (oph !== tail) return false;
      var keys = [norm(o.no), norm(o.ref)].filter(Boolean);
      var nums = [digits(o.no), digits(o.ref)].filter(Boolean);
      return keys.indexOf(want) > -1 || nums.indexOf(digits(no)) > -1 && digits(no).length >= 4;
    })[0];
    return hit || null;
  }

  function deleteOrder(id) {
    var d = data();
    d.orders = d.orders.filter(function (o) { return o.id !== id; });
    save(d);
    if (remote() && accessToken) {
      api('/rpc/delete_order', { method: 'POST', auth: true, body: { p_id: id } })
        .catch(function (e) { remoteError = e; console.error('HOMEN: تعذر حذف الأوردر من قاعدة البيانات', e); });
    }
    return d.orders;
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
    lines.push('أوردر جديد من موقع HOMEN — ' + (order.ref || order.no));
    if (order.ref && order.no) lines.push('رقم المحل: ' + order.no);
    lines.push('');
    order.items.forEach(function (l) {
      lines.push('• ' + l.name + ' / ' + l.color + ' — مقاس ' + l.size + ' × ' + l.qty + ' = ' + money(l.lineTotal));
    });
    lines.push('');
    lines.push('الشحن: ' + money(order.shipping));
    lines.push('الإجمالي: ' + money(order.total));
    lines.push('');
    lines.push('الاسم: ' + order.customer.name);
    lines.push('الموبايل: ' + order.customer.phone);
    if (order.customer.governorate) lines.push('المحافظة: ' + order.customer.governorate);
    lines.push('العنوان: ' + order.customer.address);
    if (order.customer.notes) lines.push('ملاحظات: ' + order.customer.notes);
    lines.push('الدفع: ' + ({ cod: 'كاش عند الاستلام', instapay: 'إنستا باي', vodafone: 'فودافون كاش' }[order.payment] || order.payment));
    return lines.join('\n');
  }

  /* What to tell a customer when the shop's database refused an order. Never
     a silent drop: every refusal has a sentence, and none of them pretends the
     order went through. */
  function orderError(res) {
    var reason = (res && res.reason) || '';
    if (reason === 'total') return 'السعر اتغير من وقت ما فتحت الصفحة، فالإجمالي اللي في طلبك مش مطابق. حدّث الصفحة وجرّب تاني — طلبك ما اتسجّلش.';
    if (reason === 'product') return 'في قطعة في طلبك مش موجودة دلوقتي. حدّث الصفحة وشوف المتاح — طلبك ما اتسجّلش.';
    if (reason === 'items') return 'في حاجة في طلبك مش مظبوطة. حدّث الصفحة وجرّب تاني — طلبك ما اتسجّلش.';
    if (reason === 'missing id') return 'حصلت مشكلة في الطلب. جرّب تاني — طلبك ما اتسجّلش.';
    return 'الطلب ما اتسجّلش عند المحل. جرّب تاني أو ابعتلنا على واتساب.';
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
    removeLine: removeLine,
    clearCart: clearCart,
    cartDetailed: cartDetailed,
    totals: totals,
    createOrder: createOrder,
    orderError: orderError,
    dbInfo: dbInfo,
    pushLocal: pushLocal,
    ensureNo: ensureNo,
    customerRef: customerRef,
    findOrder: findOrder,
    STATUS_FLOW: STATUS_FLOW,
    refresh: refresh,
    watch: watch,
    liveState: liveState,
    uploadImage: uploadImage,
    updateOrder: updateOrder,
    deleteOrder: deleteOrder,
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
