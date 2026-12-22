/* HOMEN — storefront behaviour */
(function () {
  'use strict';

  var S = window.HOMEN;
  if (!S) return;

  var page = document.body.getAttribute('data-page') || 'home';

  /* ---------------- small helpers ---------------- */

  function q(sel, root) { return (root || document).querySelector(sel); }
  function qa(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }
  function esc(s) { return S.esc(s); }

  function toast(msg) {
    var t = q('.toast');
    if (!t) return;
    t.textContent = msg;
    t.classList.add('is-on');
    clearTimeout(t._t);
    t._t = setTimeout(function () { t.classList.remove('is-on'); }, 2400);
  }

  /* ---------------- chrome injected once ---------------- */

  function chrome() {
    var frag = document.createElement('div');
    frag.innerHTML = [
      /* cart drawer */
      '<div class="drawer" id="cartDrawer" aria-hidden="true">',
      '  <div class="drawer__veil" data-close-cart></div>',
      '  <aside class="drawer__panel" role="dialog" aria-label="Cart">',
      '    <div class="drawer__head">',
      '      <h3>Cart / <span class="ar">السلة</span></h3>',
      '      <button data-close-cart aria-label="Close" style="font-size:20px">✕</button>',
      '    </div>',
      '    <div class="drawer__body" id="cartBody"></div>',
      '    <div class="drawer__foot" id="cartFoot"></div>',
      '  </aside>',
      '</div>',
      /* checkout modal */
      '<div class="modal" id="checkoutModal">',
      '  <div class="modal__veil" data-close-checkout></div>',
      '  <div class="modal__box" role="dialog" aria-label="Checkout">',
      '    <button class="modal__close" data-close-checkout aria-label="Close">✕</button>',
      '    <div id="checkoutStage"></div>',
      '  </div>',
      '</div>',
      /* search */
      '<div class="search" id="searchOverlay">',
      '  <button class="search__close" data-close-search aria-label="Close">✕</button>',
      '  <div class="search__in">',
      '    <input type="search" id="searchInput" placeholder="Search / دور على إيه؟" autocomplete="off">',
      '    <div class="search__results" id="searchResults"></div>',
      '  </div>',
      '</div>',
      /* mobile menu */
      '<div class="mobile-menu" id="mobileMenu">',
      '  <button class="mobile-menu__close" data-close-menu aria-label="Close">✕</button>',
      '  <a href="shop.html">Shop / المتجر</a>',
      '  <a href="shop.html?drop=winter">Winter 27</a>',
      '  <a href="about.html">About / عننا</a>',
      '  <a href="contact.html">Contact / تواصل</a>',
      '</div>',
      '<div class="toast" id="toast"></div>'
    ].join('\n');
    while (frag.firstChild) document.body.appendChild(frag.firstChild);
  }

  /* ---------------- cart ---------------- */

  function renderCart() {
    var items = S.cartDetailed();
    var body = q('#cartBody');
    var foot = q('#cartFoot');
    if (!body) return;

    if (!items.length) {
      body.innerHTML = '<div class="empty">السلة فاضية.<br><span class="mono" style="opacity:.6">Nothing in the bag yet.</span></div>';
      foot.innerHTML = '<a class="btn btn--dark btn--block" href="shop.html"><span>Shop the drop</span></a>';
    } else {
      body.innerHTML = items.map(function (l) {
        return [
          '<div class="line">',
          '  <img src="' + esc(l.image) + '" alt="' + esc(l.name) + '">',
          '  <div>',
          '    <div class="line__name">' + esc(l.name) + '</div>',
          '    <div class="line__meta">' + esc(l.color) + ' · ' + esc(l.size) + '</div>',
          '    <div class="qty">',
          '      <button data-qty="-1" data-id="' + esc(l.id) + '" data-size="' + esc(l.size) + '">−</button>',
          '      <span>' + l.qty + '</span>',
          '      <button data-qty="1" data-id="' + esc(l.id) + '" data-size="' + esc(l.size) + '">+</button>',
          '    </div>',
          '    <button class="line__remove" data-remove data-id="' + esc(l.id) + '" data-size="' + esc(l.size) + '">إزالة</button>',
          '  </div>',
          '  <div class="line__price">' + S.money(l.lineTotal) + '</div>',
          '</div>'
        ].join('');
      }).join('');

      var t = S.totals(items);
      foot.innerHTML = [
        '<div class="sum"><span>Subtotal / الإجمالي</span><span>' + S.money(t.subtotal) + '</span></div>',
        '<div class="sum"><span>Shipping / الشحن</span><span>' + (t.shipping ? S.money(t.shipping) : 'مجاني') + '</span></div>',
        '<div class="sum sum--total"><span>Total</span><span>' + S.money(t.total) + '</span></div>',
        '<button class="btn btn--dark btn--block" id="goCheckout" style="margin-top:14px"><span>Checkout / إتمام الطلب</span></button>'
      ].join('');
    }

    var count = S.cart().reduce(function (a, l) { return a + l.qty; }, 0);
    qa('[data-cart-count]').forEach(function (el) {
      el.textContent = count;
      el.style.display = count ? 'inline-flex' : 'none';
    });
  }

  function openCart() {
    var d = q('#cartDrawer');
    if (!d) return;
    d.classList.add('is-open');
    d.setAttribute('aria-hidden', 'false');
    document.body.classList.add('is-locked', 'is-cart');
    renderCart();
  }

  function closeCart() {
    var d = q('#cartDrawer');
    if (!d) return;
    d.classList.remove('is-open');
    d.setAttribute('aria-hidden', 'true');
    document.body.classList.remove('is-locked', 'is-cart');
  }

  /* ---------------- checkout ---------------- */

  var GOVS = ['القاهرة', 'الجيزة', 'الإسكندرية', 'القليوبية', 'الشرقية', 'الدقهلية', 'المنوفية', 'الغربية', 'كفر الشيخ', 'البحيرة', 'دمياط', 'بورسعيد', 'الإسماعيلية', 'السويس', 'شمال سيناء', 'جنوب سيناء', 'الفيوم', 'بني سويف', 'المنيا', 'أسيوط', 'سوهاج', 'قنا', 'الأقصر', 'أسوان', 'البحر الأحمر', 'الوادي الجديد', 'مطروح'];

  function openCheckout() {
    var items = S.cartDetailed();
    if (!items.length) { toast('السلة فاضية'); return; }
    var t = S.totals(items);
    var st = q('#checkoutStage');
    st.innerHTML = [
      '<div class="mono" style="color:var(--mute);margin-bottom:8px">Checkout / إتمام الطلب</div>',
      '<h3>بيانات التوصيل</h3>',
      '<form id="checkoutForm" novalidate>',
      '  <div class="field" data-f="name"><label>الاسم بالكامل *</label><input name="name" required autocomplete="name"><div class="field__err"></div></div>',
      '  <div class="row2">',
      '    <div class="field" data-f="phone"><label>رقم الموبايل *</label><input name="phone" inputmode="tel" placeholder="01xxxxxxxxx" required><div class="field__err"></div></div>',
      '    <div class="field"><label>رقم تاني (اختياري)</label><input name="altPhone" inputmode="tel"></div>',
      '  </div>',
      '  <div class="field" data-f="governorate"><label>المحافظة *</label><select name="governorate" required><option value="">اختر</option>' +
        GOVS.map(function (g) { return '<option>' + g + '</option>'; }).join('') + '</select><div class="field__err"></div></div>',
      '  <div class="field" data-f="address"><label>العنوان بالتفصيل *</label><textarea name="address" required placeholder="الشارع، رقم العمارة، الدور، علامة مميزة"></textarea><div class="field__err"></div></div>',
      '  <div class="field"><label>ملاحظات (اختياري)</label><textarea name="notes" placeholder="وقت التوصيل المناسب، مقاس بديل..."></textarea></div>',
      '  <div class="mono" style="color:var(--mute);margin:6px 0 8px">طريقة الدفع</div>',
      '  <div class="pay-opts">',
      '    <label class="pay-opt is-on"><input type="radio" name="payment" value="cod" checked> كاش عند الاستلام</label>',
      '    <label class="pay-opt"><input type="radio" name="payment" value="instapay"> إنستا باي (تحويل)</label>',
      '    <label class="pay-opt"><input type="radio" name="payment" value="vodafone"> فودافون كاش</label>',
      '  </div>',
      '  <div class="sum"><span>الإجمالي</span><span>' + S.money(t.subtotal) + '</span></div>',
      '  <div class="sum"><span>الشحن</span><span>' + (t.shipping ? S.money(t.shipping) : 'مجاني') + '</span></div>',
      '  <div class="sum sum--total"><span>المطلوب</span><span>' + S.money(t.total) + '</span></div>',
      '  <button type="submit" class="btn btn--dark btn--block" style="margin-top:16px"><span>تأكيد الطلب</span></button>',
      '  <p style="font-size:11.5px;color:var(--mute);margin:12px 0 0;line-height:1.6">الطلب بيتسجل عندنا وبيتبعتلك تأكيد على واتساب على ' + esc(S.data().settings.whatsappDisplay) + '.</p>',
      '</form>'
    ].join('');

    q('#checkoutModal').classList.add('is-open');
    document.body.classList.add('is-locked');
    closeCart();

    qa('.pay-opt input', st).forEach(function (r) {
      r.addEventListener('change', function () {
        qa('.pay-opt', st).forEach(function (p) { p.classList.remove('is-on'); });
        r.closest('.pay-opt').classList.add('is-on');
      });
    });

    q('#checkoutForm').addEventListener('submit', submitOrder);
  }

  function fieldError(name, msg) {
    var f = q('[data-f="' + name + '"]');
    if (!f) return;
    f.classList.toggle('field--error', !!msg);
    var e = q('.field__err', f);
    if (e) e.textContent = msg || '';
  }

  function submitOrder(e) {
    e.preventDefault();
    var form = e.target;
    var fd = new FormData(form);
    var name = (fd.get('name') || '').trim();
    var phone = (fd.get('phone') || '').replace(/[\s-]/g, '');
    var gov = fd.get('governorate') || '';
    var address = (fd.get('address') || '').trim();
    var ok = true;

    ['name', 'phone', 'governorate', 'address'].forEach(function (k) { fieldError(k, ''); });

    if (name.length < 3) { fieldError('name', 'اكتب الاسم بالكامل'); ok = false; }
    if (!/^01[0-9]{9}$/.test(phone)) { fieldError('phone', 'رقم مصري 11 رقم يبدأ بـ 01'); ok = false; }
    if (!gov) { fieldError('governorate', 'اختر المحافظة'); ok = false; }
    if (address.length < 8) { fieldError('address', 'اكتب العنوان بالتفصيل'); ok = false; }
    if (!ok) return;

    var res = S.createOrder({
      name: name,
      phone: phone,
      altPhone: (fd.get('altPhone') || '').trim(),
      governorate: gov,
      address: address,
      notes: (fd.get('notes') || '').trim(),
      payment: fd.get('payment') || 'cod',
      source: 'site'
    });

    if (!res.ok) { toast(res.error || 'حصلت مشكلة'); return; }

    var o = res.order;
    var wa = S.waLink(S.orderMessage(o));

    q('#checkoutStage').innerHTML = [
      '<div class="mono" style="color:var(--mute)">Order placed</div>',
      '<h3>تم تسجيل طلبك ✓</h3>',
      '<p style="font-size:14px;line-height:1.7;color:#444">رقم الطلب <b>' + esc(o.no) + '</b><br>',
      'الإجمالي ' + S.money(o.total) + ' — ' + ({ cod: 'كاش عند الاستلام', instapay: 'إنستا باي', vodafone: 'فودافون كاش' }[o.payment] || o.payment) + '</p>',
      '<p style="font-size:13px;color:#666;line-height:1.7">ابعتلنا نفس الطلب على واتساب عشان نأكده ونحدد ميعاد التوصيل.</p>',
      '<a class="btn btn--dark btn--block" href="' + wa + '" target="_blank" rel="noopener" style="margin-top:8px"><span>أكد على واتساب</span></a>',
      '<button class="btn btn--block" data-close-checkout style="margin-top:10px;border-color:#0b0b0b;color:#0b0b0b;background:transparent"><span>قفل</span></button>'
    ].join('');

    renderCart();
    document.dispatchEvent(new CustomEvent('homen:order', { detail: o }));
  }

  function closeCheckout() {
    q('#checkoutModal').classList.remove('is-open');
    document.body.classList.remove('is-locked');
  }

  /* ---------------- product cards ---------------- */

  function cardHTML(p) {
    var flat = p.images[0] || '';
    var alt = p.images[1] || '';
    var two = !!alt && alt !== flat;
    var off = p.compareAt > p.price ? Math.round((1 - p.price / p.compareAt) * 100) : 0;
    var colors = S.products().filter(function (x) { return x.name === p.name; }).length;
    var labels = '';
    if (p.badge) labels += '<span class="card__label">' + esc(p.badge) + '</span>';
    if (off) labels += '<span class="card__label card__label--off">' + off + '% off</span>';
    var href = 'product.html?id=' + encodeURIComponent(p.id);

    return [
      '<article class="card' + (two ? ' card--two' : '') + '" data-product="' + esc(p.id) + '">',
      '  <a class="card__media" href="' + href + '" aria-label="' + esc(p.name + ' ' + p.color) + '">',
      '    <span class="card__labels">' + labels + '</span>',
      '    <img class="card__shot card__shot--flat" src="' + esc(flat) + '" alt="' + esc(p.name + ' ' + p.color) + '" loading="lazy">',
      two ? '    <img class="card__shot card__shot--model" src="' + esc(alt) + '" alt="" loading="lazy">' : '',
      '  </a>',
      '  <button class="card__wish" type="button" aria-label="Save ' + esc(p.name) + '" data-wish="' + esc(p.id) + '">',
      '    <svg width="13" height="13" viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="M14 1H2V15L8 9.5L14 15V1Z" stroke="currentColor" stroke-linejoin="round"/></svg>',
      '  </button>',
      '  <div class="card__body">',
      '    <a class="card__name" href="' + href + '">' + esc(p.name) + '</a>',
      '    <div class="card__meta"><span class="card__color">' + esc(p.color) + '</span>' + (colors > 1 ? '<span class="card__more">+' + colors + ' colours</span>' : '') + '</div>',
      '    <div class="card__price">' + (p.compareAt > p.price ? '<s>' + S.money(p.compareAt) + '</s> ' : '') + S.money(p.price) + '</div>',
      '  </div>',
      '</article>'
    ].join('\n');
  }

  /* ---------------- search ---------------- */

  function openSearch() {
    q('#searchOverlay').classList.add('is-open');
    document.body.classList.add('is-locked');
    setTimeout(function () { var i = q('#searchInput'); if (i) i.focus(); }, 60);
  }

  function closeSearch() {
    q('#searchOverlay').classList.remove('is-open');
    document.body.classList.remove('is-locked');
  }

  function runSearch(term) {
    term = (term || '').trim().toLowerCase();
    var box = q('#searchResults');
    if (!term) { box.innerHTML = ''; return; }
    var hits = S.products().filter(function (p) {
      return (p.name + ' ' + p.color + ' ' + (p.nameAr || '') + ' ' + p.category + ' ' + (p.drop || '')).toLowerCase().indexOf(term) > -1;
    });
    box.innerHTML = hits.length ? hits.map(function (p) {
      return '<a class="search__row" href="product.html?id=' + encodeURIComponent(p.id) + '"><span>' + esc(p.name) + ' — ' + esc(p.color) + '</span><span>' + S.money(p.price) + '</span></a>';
    }).join('') : '<div class="search__row"><span>مفيش نتائج</span><span></span></div>';
  }

  /* ---------------- reveal ---------------- */

  function observeReveal() {
    var els = qa('.reveal:not(.in)');
    var instant = /(^|[?&])noanim\b/.test(location.search) ||
      (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    if (instant) document.documentElement.classList.add('noanim');
    if (instant || !('IntersectionObserver' in window)) {
      els.forEach(function (el) { el.classList.add('in'); });
      return;
    }
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (en.isIntersecting) {
          en.target.classList.add('in');
          io.unobserve(en.target);
        }
      });
    }, { rootMargin: '0px 0px -8% 0px', threshold: .06 });
    els.forEach(function (el) { io.observe(el); });
  }

  /* ---------------- content binding ---------------- */

  function bindContent() {
    var d = S.data();
    var c = d.content;
    var s = d.settings;

    qa('[data-content]').forEach(function (el) {
      var key = el.getAttribute('data-content');
      var val = c[key];
      if (val == null) return;
      if (key === 'marquee' && Array.isArray(val)) {
        var line = val.concat(val).map(function (t) {
          /* Arabic items keep their own tracking: letter-spacing breaks the joins */
          var cls = /[\u0600-\u06FF]/.test(t) ? ' class="ar"' : '';
          return '<span' + cls + '>' + esc(t) + '</span>';
        }).join('');
        el.innerHTML = line;
      } else {
        el.textContent = val;
      }
    });

    qa('[data-setting]').forEach(function (el) {
      var key = el.getAttribute('data-setting');
      if (s[key] == null) return;
      if (el.tagName === 'A' && key === 'whatsapp') {
        el.href = 'https://wa.me/' + S.waNumber();
      } else if (el.tagName === 'A' && key === 'instagram') {
        el.href = s.instagram;
      } else {
        el.textContent = s[key];
      }
    });

    var hero = q('.hero__media');
    if (hero && !hero.querySelector('picture')) hero.style.backgroundImage = 'url("' + (hero.getAttribute('data-img') || 'hero-desert.webp') + '")';
  }

  /* ---------------- page inits ---------------- */

  function initHome() {
    var grid = q('#featuredGrid');
    if (grid) grid.innerHTML = S.products({ featured: true }).slice(0, 4).map(cardHTML).join('');
    var more = q('#allGrid');
    if (more) more.innerHTML = S.products().slice(0, 8).map(cardHTML).join('');
    observeReveal();
  }

  function initShop() {
    var params = new URLSearchParams(location.search);
    var state = { cat: params.get('cat') || 'all', sort: params.get('sort') || 'new', term: '' };

    var grid = q('#shopGrid');
    var count = q('#shopCount');
    var all = S.products();

    // category line with counts
    var line = q('#catLine');
    if (line) {
      var cats = [{ id: 'all', label: 'View all' }, { id: 'hoodies', label: 'Hoodies' }, { id: 'sets', label: 'Sets' }];
      line.innerHTML = cats.map(function (c) {
        var n = c.id === 'all' ? all.length : all.filter(function (p) { return p.category === c.id; }).length;
        return '<button class="catline__link" data-cat="' + c.id + '">' + c.label + '<sup>' + n + '</sup></button>';
      }).join('');
    }

    function paint() {
      var list = all.slice();
      if (state.cat !== 'all') list = list.filter(function (p) { return p.category === state.cat; });
      if (state.term) {
        list = list.filter(function (p) {
          return (p.name + ' ' + p.color + ' ' + (p.nameAr || '')).toLowerCase().indexOf(state.term.toLowerCase()) > -1;
        });
      }
      if (state.sort === 'price-asc') list.sort(function (a, b) { return a.price - b.price; });
      else if (state.sort === 'price-desc') list.sort(function (a, b) { return b.price - a.price; });
      else if (state.sort === 'name') list.sort(function (a, b) { return a.name.localeCompare(b.name); });

      grid.innerHTML = list.length ? list.map(cardHTML).join('') :
        '<div class="empty" style="grid-column:1/-1">مفيش منتجات في القسم ده.</div>';
      if (count) count.textContent = list.length;
      qa('[data-cat]').forEach(function (c) { c.classList.toggle('is-on', c.getAttribute('data-cat') === state.cat); });
      observeReveal();
    }

    qa('[data-cat]').forEach(function (c) {
      c.addEventListener('click', function () { state.cat = c.getAttribute('data-cat'); paint(); });
    });
    var sort = q('#sortSelect');
    if (sort) sort.addEventListener('change', function () { state.sort = sort.value; paint(); });

    // grid density
    qa('[data-density]').forEach(function (b) {
      b.addEventListener('click', function () {
        grid.setAttribute('data-cols', b.getAttribute('data-density'));
        qa('[data-density]').forEach(function (x) { x.classList.toggle('is-on', x === b); });
      });
    });

    // model / flat switch, remembered like the reference
    var sw = q('#modelSwitch');
    var stored = localStorage.getItem('homen.view') === 'flat';
    document.body.classList.toggle('view-flat', stored);
    if (sw) {
      sw.setAttribute('aria-pressed', String(stored));
      sw.addEventListener('click', function () {
        var flat = !document.body.classList.contains('view-flat');
        document.body.classList.toggle('view-flat', flat);
        localStorage.setItem('homen.view', flat ? 'flat' : 'model');
        sw.setAttribute('aria-pressed', String(flat));
      });
    }

    // wishlist
    var saved = JSON.parse(localStorage.getItem('homen.saved') || '[]');
    function paintSaved() {
      qa('[data-wish]').forEach(function (b) {
        b.classList.toggle('is-on', saved.indexOf(b.getAttribute('data-wish')) > -1);
      });
    }
    grid.addEventListener('click', function (e) {
      var b = e.target.closest('[data-wish]');
      if (!b) return;
      e.preventDefault();
      var id = b.getAttribute('data-wish');
      var i = saved.indexOf(id);
      if (i > -1) saved.splice(i, 1); else saved.push(id);
      localStorage.setItem('homen.saved', JSON.stringify(saved));
      paintSaved();
    });

    paint();
    paintSaved();
  }

  function initProduct() {
    var id = new URLSearchParams(location.search).get('id');
    var p = S.product(id);
    var host = q('#pdp');
    if (!p) {
      host.innerHTML = '<div class="empty" style="grid-column:1/-1">المنتج مش موجود. <a href="shop.html" style="text-decoration:underline">شوف المتجر</a></div>';
      return;
    }
    document.title = p.name + ' — ' + p.color + ' | HOMEN';

    var stock = S.stockOf(p);
    var badge = p.badge ? '<div class="card__badge pdp__badge">' + esc(p.badge) + '</div>' : '';

    host.innerHTML = [
      '<div class="pdp__gallery">',
      '  <div class="pdp__main"><img id="pdpMain" src="' + esc(p.images[0]) + '" alt="' + esc(p.name) + '"></div>',
      '  <div class="pdp__thumbs">' + p.images.map(function (im, i) {
        return '<button class="' + (i === 0 ? 'is-on' : '') + '" data-thumb="' + esc(im) + '"><img src="' + esc(im) + '" alt=""></button>';
      }).join('') + '</div>',
      '</div>',
      '<div class="pdp__info">',
      badge,
      '  <h1 class="pdp__title">' + esc(p.name) + '</h1>',
      '  <div class="pdp__ar">' + esc(p.nameAr || '') + ' — ' + esc(p.colorAr || p.color) + '</div>',
      '  <div class="pdp__price">' + S.money(p.price) + (p.compareAt > p.price ? ' <s>' + S.money(p.compareAt) + '</s>' : '') + '</div>',
      '  <p class="pdp__desc">' + esc(p.desc) + '</p>',
      '  <div class="mono" style="color:var(--mute);margin-bottom:8px">' + (stock > 0 ? 'In stock / <span class="ar">متاح</span>' : 'Sold out / <span class="ar">خلص</span>') + '</div>',
      '  <div class="sizes" id="sizeRow">' + S.SIZES.map(function (s) {
        var n = (p.sizes && p.sizes[s]) || 0;
        return '<button class="size-btn" data-size="' + s + '"' + (n ? '' : ' disabled') + '>' + s + '</button>';
      }).join('') + '</div>',
      '  <div class="pdp__actions">',
      '    <button class="btn" id="addToCart"><span>Add to cart</span></button>',
      '    <a class="btn btn--ghost" id="waOrder" target="_blank" rel="noopener" href="#"><span>Order on WhatsApp</span></a>',
      '  </div>',
      '  <div class="acc">',
      '    <div class="acc__item"><button class="acc__btn"><span><span class="ar">التفاصيل</span> / Details</span><span>+</span></button><div class="acc__panel">' + esc(p.descAr || p.desc) + '</div></div>',
      '    <div class="acc__item"><button class="acc__btn"><span><span class="ar">الشحن والاستبدال</span> / Shipping</span><span>+</span></button><div class="acc__panel">شحن لكل المحافظات. الاستبدال خلال ١٤ يوم بشرط إن التاج متبهدلش. الشحن مجاني فوق ' + S.money(S.data().settings.freeShippingOver) + '.</div></div>',
      '    <div class="acc__item"><button class="acc__btn"><span><span class="ar">المقاسات</span> / Size</span><span>+</span></button><div class="acc__panel">القصة oversized. لو بين مقاسين خد الأصغر لو عايز قصة عادية، والأكبر لو عايزها واسعة زيادة.</div></div>',
      '  </div>',
      '</div>'
    ].join('\n');

    var chosen = null;

    qa('.size-btn').forEach(function (b) {
      b.addEventListener('click', function () {
        if (b.disabled) return;
        chosen = b.getAttribute('data-size');
        qa('.size-btn').forEach(function (x) { x.classList.toggle('is-on', x === b); });
        var wa = q('#waOrder');
        wa.href = S.waLink('عايز أطلب: ' + p.name + ' — ' + p.color + ' — مقاس ' + chosen + ' (' + S.money(p.price) + ')');
      });
    });

    qa('[data-thumb]').forEach(function (b) {
      b.addEventListener('click', function () {
        q('#pdpMain').src = b.getAttribute('data-thumb');
        qa('[data-thumb]').forEach(function (x) { x.classList.toggle('is-on', x === b); });
      });
    });

    qa('.acc__btn').forEach(function (b) {
      b.addEventListener('click', function () { b.closest('.acc__item').classList.toggle('is-open'); });
    });

    q('#addToCart').addEventListener('click', function () {
      if (!chosen) { toast('اختار المقاس الأول'); return; }
      S.addToCart(p.id, chosen, 1);
      toast('اتضاف للسلة');
      openCart();
    });

    var rel = q('#relatedGrid');
    if (rel) {
      rel.innerHTML = S.products().filter(function (x) { return x.id !== p.id; }).slice(0, 4).map(cardHTML).join('');
    }
    observeReveal();
  }

  /* ---------------- global events ---------------- */

  function wire() {
    document.addEventListener('click', function (e) {
      var t = e.target;

      if (t.closest('[data-open-cart]')) { e.preventDefault(); openCart(); return; }
      if (t.closest('[data-close-cart]')) { closeCart(); return; }
      if (t.closest('[data-close-checkout]')) { closeCheckout(); return; }
      if (t.closest('[data-close-search]')) { closeSearch(); return; }
      if (t.closest('[data-open-search]')) { e.preventDefault(); openSearch(); return; }
      if (t.closest('[data-open-menu]')) { e.preventDefault(); q('#mobileMenu').classList.add('is-open'); document.body.classList.add('is-locked'); return; }
      if (t.closest('[data-close-menu]')) { q('#mobileMenu').classList.remove('is-open'); document.body.classList.remove('is-locked'); return; }

      var qb = t.closest('[data-qty]');
      if (qb) {
        var id = qb.getAttribute('data-id');
        var size = qb.getAttribute('data-size');
        var line = S.cart().filter(function (l) { return l.id === id && l.size === size; })[0];
        var next = (line ? line.qty : 0) + Number(qb.getAttribute('data-qty'));
        S.updateQty(id, size, next);
        renderCart();
        return;
      }

      var rm = t.closest('[data-remove]');
      if (rm) { S.removeLine(rm.getAttribute('data-id'), rm.getAttribute('data-size')); renderCart(); return; }

      var qa2 = t.closest('[data-quick-add]');
      if (qa2) {
        e.preventDefault();
        S.addToCart(qa2.getAttribute('data-id'), qa2.getAttribute('data-size'), 1);
        toast('اتضاف للسلة');
        openCart();
        return;
      }

      if (t.closest('#goCheckout')) { openCheckout(); return; }

      if (t.classList.contains('modal__veil') || t.classList.contains('drawer__veil')) {
        closeCheckout(); closeCart();
      }
    });

    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') { closeCart(); closeCheckout(); closeSearch(); }
    });

    document.addEventListener('homen:cart', renderCart);

    var si = q('#searchInput');
    if (si) {
      si.addEventListener('input', function () { runSearch(si.value); });
      si.addEventListener('keydown', function (e) {
        if (e.key === 'Enter') {
          var first = q('#searchResults a');
          if (first) location.href = first.getAttribute('href');
        }
      });
    }

    var yr = q('[data-year]');
    if (yr) yr.textContent = new Date().getFullYear();
  }

  /* ---------------- boot ---------------- */

  chrome();
  S.ensurePassword().then(function () {
    bindContent();
    renderCart();
    wire();
    if (page === 'home') initHome();
    if (page === 'shop') initShop();
    if (page === 'product') initProduct();
    observeReveal();
  });
})();
