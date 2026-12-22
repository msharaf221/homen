/* HOMEN — admin panel */
(function () {
  'use strict';

  var S = window.HOMEN;
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var esc = S.esc;

  var SESSION = 'homen_admin_session';
  var currentView = 'overview';

  /* ---------- helpers ---------- */

  function toast(msg) {
    var t = $('#toastA');
    t.textContent = msg;
    t.classList.add('is-on');
    clearTimeout(t._t);
    t._t = setTimeout(function () { t.classList.remove('is-on'); }, 2200);
  }

  function dateAr(iso) {
    if (!iso) return '';
    var d = new Date(iso);
    return d.toLocaleDateString('ar-EG', { day: '2-digit', month: '2-digit', year: 'numeric' }) + ' — ' +
      d.toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' });
  }

  var STATUS = {
    new: { label: 'جديد', cls: 'pill--warn' },
    confirmed: { label: 'مؤكد', cls: 'pill--ok' },
    shipped: { label: 'اتشحن', cls: 'pill--ok' },
    delivered: { label: 'اتسلم', cls: 'pill--ok' },
    cancelled: { label: 'ملغي', cls: 'pill--bad' }
  };

  var PAY = { cod: 'كاش عند الاستلام', instapay: 'إنستا باي', vodafone: 'فودافون كاش' };

  function openDrawer(title, html) {
    $('#drawerTitle').textContent = title;
    $('#drawerBody').innerHTML = html;
    $('#drawer').classList.add('is-open');
  }

  function closeDrawer() { $('#drawer').classList.remove('is-open'); }

  /* ---------- auth ----------
     The login screen is built here, never in the HTML, so a deployed page
     can never show a form that does not belong to its mode:
       1. backend configured  -> Supabase email + password
       2. no backend, local   -> the development password
       3. no backend, hosted  -> the preview panel, sample data, this browser only */

  function localDev() {
    var h = location.hostname;
    return h === 'localhost' || h === '127.0.0.1' || h === '' || location.protocol === 'file:';
  }

  function previewMode() { return !S.configured() && !localDev(); }

  function logged() {
    if (S.configured()) return !!sessionStorage.getItem('homen.sb.on');
    if (previewMode()) return sessionStorage.getItem('homen.demo') === '1';
    return sessionStorage.getItem(SESSION) === '1';
  }

  var KICK = '<div class="login__kick mono">// Access</div>' +
    '<img class="login__emblem" src="../emblem-380.webp" alt="HOMEN" width="108" height="38">' +
    '<h1>HOMEN</h1>';

  function buildLogin(mode) {
    var form = $('#loginForm');
    if (mode === 'preview') {
      form.innerHTML = KICK +
        '<p>لوحة الإدارة في نسخة تجريبية. البيانات اللي هتشوفها نموذجية، وأي تعديل بيتحفظ في المتصفح ده بس ومش بيتبعت لأي حد.</p>' +
        '<p class="login__note">اللوحة الحقيقية بتتظبط على Supabase — الخطوات في <span class="mono">supabase/README.md</span>.</p>' +
        '<button type="button" id="demoEnter">افتح اللوحة التجريبية</button>';
      $('#demoEnter').addEventListener('click', function () {
        sessionStorage.setItem('homen.demo', '1');
        showApp();
      });
      return;
    }
    if (mode === 'remote') {
      form.innerHTML = KICK +
        '<p>لوحة الإدارة — دخول بالبريد وكلمة السر</p>' +
        '<div class="login__err" id="loginErr"></div>' +
        '<input type="email" id="loginEmail" placeholder="البريد الإلكتروني" autocomplete="username" required>' +
        '<input type="password" id="loginPass" placeholder="كلمة السر" autocomplete="current-password" required>' +
        '<button type="submit">دخول</button>';
      form.addEventListener('submit', function (e) {
        e.preventDefault();
        $('#loginErr').textContent = '';
        S.signIn(($('#loginEmail').value || '').trim(), $('#loginPass').value).then(function (sess) {
          if (!sess) throw new Error('no session');
          sessionStorage.setItem('homen.sb.on', '1');
          $('#loginPass').value = '';
          S.load().then(showApp);
        }).catch(function (err) {
          $('#loginErr').textContent = 'الدخول فشل — ' + ((err && err.message) || 'اتأكد من البريد وكلمة السر');
        });
      });
      return;
    }
    form.innerHTML = KICK +
      '<p>لوحة الإدارة — دخول بكلمة السر</p>' +
      '<div class="login__err" id="loginErr"></div>' +
      '<input type="password" id="loginPass" placeholder="كلمة السر" autocomplete="current-password" required>' +
      '<button type="submit">دخول</button>';
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var v = $('#loginPass').value;
      S.ensurePassword().then(function () { return S.hash(v); }).then(function (h) {
        if (h === S.data().settings.adminPassHash) {
          sessionStorage.setItem(SESSION, '1');
          $('#loginErr').textContent = '';
          $('#loginPass').value = '';
          showApp();
        } else {
          $('#loginErr').textContent = 'كلمة السر غلط';
        }
      });
    });
  }

  function initLogin() {
    if (S.configured()) return buildLogin('remote');
    if (previewMode()) return buildLogin('preview');
    return buildLogin('local');
  }

  function paintBanner() {
    var b = $('#demoBanner');
    if (b) b.style.display = previewMode() ? 'block' : 'none';
  }

  function showApp() {
    $('#loginView').style.display = 'none';
    $('#appView').style.display = 'grid';
    document.body.classList.add('is-app');
    paintBanner();
    render();
    startWatching();
  }

  /* The panel re-reads on focus, on tab visible, and when the live channel
     says a row changed, so a product deleted on the other device disappears
     instead of sitting there as if it were live. If the channel drops, the
     focus refetch is what keeps it honest, and the header says so. */
  var watching = false;
  function startWatching() {
    if (watching || !S.watch) return;
    watching = true;
    S.watch(function (ev) {
      if (ev && ev.source === 'live') { render(); return; }
      if (ev && ev.source === 'dropped') { paintLiveNote(); }
    });
    window.addEventListener('focus', softRefresh);
    document.addEventListener('visibilitychange', function () {
      if (document.visibilityState === 'visible') softRefresh();
    });
    paintLiveNote();
  }

  var refreshing = false;
  function softRefresh() {
    if (refreshing || !logged()) return;
    refreshing = true;
    Promise.resolve(S.refresh && S.refresh()).then(function () {
      refreshing = false;
      render();
      paintLiveNote();
    }).catch(function () { refreshing = false; });
  }

  function paintLiveNote() {
    var st = (S.liveState && S.liveState()) || { dropped: false, active: false };
    var host = $('#liveNote');
    if (!host) return;
    if (st.dropped) {
      host.textContent = 'التحديث المباشر اتقطع — اللوحة بتحدث نفسها لما ترجع للتاب.';
      host.style.display = 'block';
    } else {
      host.style.display = 'none';
    }
  }

  function showLogin() {
    var bn = $('#demoBanner');
    if (bn) bn.style.display = 'none';
    $('#appView').style.display = 'none';
    document.body.classList.remove('is-app');
    $('#loginView').style.display = 'grid';
  }

  /* ---------- views ---------- */

  function render() {
    var v = (location.hash || '#overview').replace('#', '');
    if (!['overview', 'orders', 'products', 'customers', 'content', 'settings', 'backup', 'more'].includes(v)) v = 'overview';
    currentView = v;
    $$('.side a[data-nav]').forEach(function (a) { a.classList.toggle('is-on', a.getAttribute('data-nav') === v); });
    /* the phone bar has five destinations; content, settings and backup live
       inside المزيد, so the bar keeps that tab lit while you are in them */
    var tabOf = { overview: 'overview', orders: 'orders', products: 'products', customers: 'customers', more: 'more', content: 'more', settings: 'more', backup: 'more' };
    $$('#tabbar a[data-tab]').forEach(function (a) {
      var on = a.getAttribute('data-tab') === tabOf[v];
      a.classList.toggle('is-on', on);
      if (on) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
    });
    var titles = {
      overview: 'نظرة عامة', orders: 'الأوردرات', products: 'المنتجات',
      customers: 'العملاء', content: 'المحتوى', settings: 'الإعدادات', backup: 'النسخ الاحتياطي',
      more: 'المزيد'
    };
    var kicks = {
      overview: '// 01 — Overview', orders: '// 02 — Orders', products: '// 03 — Products',
      customers: '// 04 — Customers', content: '// 05 — Content', settings: '// 06 — Settings',
      backup: '// 07 — Backup', more: '// 08 — More'
    };
    $('#viewTitle').textContent = titles[v];
    $('#viewKick').textContent = kicks[v];

    var st = S.stats();
    $('#storePill').textContent = S.data().settings.storeName + ' — ' + S.data().settings.whatsappDisplay;
    var np = $('#newOrdersPill');
    if (st.newOrders) { np.style.display = 'inline-block'; np.textContent = st.newOrders + ' أوردر جديد'; np.className = 'pill pill--warn'; }
    else { np.style.display = 'none'; }

    if (v === 'overview') viewOverview();
    if (v === 'orders') viewOrders();
    if (v === 'products') viewProducts();
    if (v === 'customers') viewCustomers();
    if (v === 'content') viewContent();
    if (v === 'settings') viewSettings();
    if (v === 'backup') viewBackup();
    if (v === 'more') viewMore();
  }

  function viewOverview() {
    var st = S.stats();
    var days = S.salesByDay(14);
    var max = Math.max.apply(null, days.map(function (d) { return d.total; }).concat([1]));
    var orders = S.data().orders.slice(0, 6);
    var low = S.products({ includeHidden: true }).filter(function (p) { return S.stockOf(p) <= 5; });

    $('#view').innerHTML = [
      st.newOrders ? '<div class="note">فيه <b>' + st.newOrders + '</b> أوردر جديد محتاج تأكيد. <a href="#orders" style="text-decoration:underline">افتح الأوردرات</a></div>' : '',
      S.data().settings.pricesArePlaceholders ? '<div class="note">الأسعار الحالية <b>مبدئية</b> — عدّلها من المنتجات قبل ما تنزل السايت للناس. <a href="#products" style="text-decoration:underline">المنتجات</a></div>' : '',
      '<div class="kpis">',
      '  <div class="kpi"><div class="kpi__label">إجمالي المبيعات</div><div class="kpi__value">' + S.moneyShort(st.revenue) + '</div><div class="kpi__sub">جنيه — من ' + st.orders + ' أوردر</div></div>',
      '  <div class="kpi"><div class="kpi__label">مبيعات النهاردة</div><div class="kpi__value">' + S.moneyShort(st.todayRevenue) + '</div><div class="kpi__sub">' + st.todayOrders + ' أوردر</div></div>',
      '  <div class="kpi"><div class="kpi__label">متوسط الأوردر</div><div class="kpi__value">' + S.moneyShort(st.aov) + '</div><div class="kpi__sub">جنيه</div></div>',
      '  <div class="kpi"><div class="kpi__label">عملاء</div><div class="kpi__value">' + st.customers + '</div><div class="kpi__sub">' + st.products + ' منتج في المتجر</div></div>',
      '</div>',
      '<div class="panel"><div class="panel__head"><h3>مبيعات آخر ١٤ يوم</h3><span class="mono">EGP</span></div>',
      '<div class="chart">' + days.map(function (d) {
        var h = Math.round((d.total / max) * 100);
        return '<div class="chart__bar" style="height:' + Math.max(h, 2) + '%" title="' + d.day + ' — ' + S.money(d.total) + '"><span>' + d.day.slice(8) + '</span></div>';
      }).join('') + '</div>',
      '<div style="height:22px"></div></div>',
      '<div class="panel"><div class="panel__head"><h3>آخر الأوردرات</h3><a class="btn-s" href="#orders">كل الأوردرات</a></div>',
      orders.length ? '<table class="table"><thead><tr><th>رقم</th><th>العميل</th><th>الإجمالي</th><th>الحالة</th><th>التاريخ</th></tr></thead><tbody>' +
        orders.map(function (o) {
          var s = STATUS[o.status] || STATUS.new;
          return '<tr><td class="c-title mono">' + esc(o.no) + '</td><td data-label="العميل">' + esc(o.customer.name) + '</td><td data-label="الإجمالي">' + S.money(o.total) + '</td><td data-label="الحالة"><span class="pill ' + s.cls + '">' + s.label + '</span></td><td data-label="التاريخ" class="c-extra">' + dateAr(o.createdAt) + '</td></tr>';
        }).join('') + '</tbody></table>' : '<div class="empty">مفيش أوردرات لسه.</div>',
      '</div>',
      low.length ? '<div class="panel"><div class="panel__head"><h3>مخزون قرب يخلص</h3></div><table class="table"><thead><tr><th>المنتج</th><th>اللون</th><th>المتاح</th></tr></thead><tbody>' +
        low.map(function (p) { return '<tr><td class="c-title">' + esc(p.name) + '</td><td data-label="اللون">' + esc(p.color) + '</td><td data-label="المتاح">' + S.stockOf(p) + '</td></tr>'; }).join('') +
        '</tbody></table></div>' : ''
    ].join('');
  }

  function viewOrders() {
    var orders = S.data().orders;
    var filter = $('#orderFilter') ? $('#orderFilter').value : 'all';

    $('#view').innerHTML = [
      '<div class="panel"><div class="panel__head"><h3>الأوردرات (' + orders.length + ')</h3>',
      '<select class="btn-s" id="orderFilter" style="height:34px">',
      '<option value="all">كل الحالات</option>',
      Object.keys(STATUS).map(function (k) { return '<option value="' + k + '"' + (filter === k ? ' selected' : '') + '>' + STATUS[k].label + '</option>'; }).join(''),
      '</select></div>',
      orders.length ? '<table class="table"><thead><tr><th>رقم</th><th>التاريخ</th><th>العميل</th><th>الموبايل</th><th>القطع</th><th>الإجمالي</th><th>الدفع</th><th>الحالة</th><th></th></tr></thead><tbody>' +
        orders.filter(function (o) { return filter === 'all' || o.status === filter; }).map(function (o) {
          var s = STATUS[o.status] || STATUS.new;
          return '<tr>' +
            '<td class="c-title mono">' + esc(o.no) + '</td>' +
            '<td data-label="التاريخ" class="c-extra">' + dateAr(o.createdAt) + '</td>' +
            '<td data-label="العميل">' + esc(o.customer.name) + '</td>' +
            '<td data-label="الموبايل" class="mono">' + esc(o.customer.phone) + '</td>' +
            '<td data-label="القطع" class="c-extra">' + o.items.reduce(function (a, l) { return a + l.qty; }, 0) + '</td>' +
            '<td data-label="الإجمالي">' + S.money(o.total) + '</td>' +
            '<td data-label="الدفع" class="c-extra">' + (PAY[o.payment] || o.payment) + '</td>' +
            '<td data-label="الحالة"><span class="pill ' + s.cls + '">' + s.label + '</span></td>' +
            '<td class="table__actions c-actions"><button class="btn-s" data-order="' + esc(o.id) + '">تفاصيل</button></td>' +
            '</tr>';
        }).join('') + '</tbody></table>' : '<div class="empty">مفيش أوردرات. أي أوردر من الموقع هيظهر هنا على نفس المتصفح.</div>',
      '</div>'
    ].join('');

    var f = $('#orderFilter');
    if (f) f.addEventListener('change', viewOrders);
  }

  function orderDetail(id) {
    var o = S.data().orders.filter(function (x) { return x.id === id; })[0];
    if (!o) return;
    var s = STATUS[o.status] || STATUS.new;
    var wa = S.waLink('أوردر ' + o.no + ' — ' + o.customer.name + '\n' + o.customer.phone + '\nالإجمالي ' + S.money(o.total));

    openDrawer('أوردر ' + o.no, [
      '<div style="display:flex;gap:8px;margin-bottom:14px;flex-wrap:wrap">',
      '  <span class="pill ' + s.cls + '">' + s.label + '</span>',
      '  <span class="pill">' + (PAY[o.payment] || o.payment) + '</span>',
      '  <span class="pill">' + dateAr(o.createdAt) + '</span>',
      '</div>',
      '<div class="panel"><h3 style="margin:0 0 10px;font-size:14px">القطع</h3>',
      o.items.map(function (l) {
        return '<div class="order-line"><span>' + esc(l.name) + ' — ' + esc(l.color) + ' / ' + esc(l.size) + ' × ' + l.qty + '</span><b>' + S.money(l.lineTotal) + '</b></div>';
      }).join(''),
      '<div class="order-line"><span>الشحن</span><b>' + (o.shipping ? S.money(o.shipping) : 'مجاني') + '</b></div>',
      '<div class="order-line" style="border-bottom:0;font-size:15px"><span><b>الإجمالي</b></span><b>' + S.money(o.total) + '</b></div>',
      '</div>',
      '<div class="panel"><h3 style="margin:0 0 10px;font-size:14px">العميل</h3>',
      '<div style="line-height:1.9;font-size:13.5">',
      '<div><b>' + esc(o.customer.name) + '</b></div>',
      '<div class="mono">' + esc(o.customer.phone) + (o.customer.altPhone ? ' / ' + esc(o.customer.altPhone) : '') + '</div>',
      '<div>' + esc(o.customer.governorate) + ' — ' + esc(o.customer.address) + '</div>',
      o.customer.notes ? '<div style="color:#6f6d68">ملاحظات: ' + esc(o.customer.notes) + '</div>' : '',
      '</div></div>',
      '<div class="panel"><h3 style="margin:0 0 10px;font-size:14px">تغيير الحالة</h3>',
      '<div style="display:flex;gap:8px;flex-wrap:wrap">',
      Object.keys(STATUS).map(function (k) {
        return '<button class="btn-s' + (o.status === k ? '' : ' btn-s--ghost') + '" data-set-status="' + k + '" data-id="' + esc(o.id) + '"' + (o.status === k ? ' style="border-color:#0b0b0b"' : '') + '>' + STATUS[k].label + '</button>';
      }).join(''),
      '</div></div>',
      '<div class="sheet-actions">',
      '<a class="btn" href="' + wa + '" target="_blank" rel="noopener">واتساب العميل</a>',
      '<a class="btn btn--ghost" href="tel:' + esc(o.customer.phone) + '">اتصال</a>',
      '<button class="btn-s btn-s--bad" data-del-order="' + esc(o.id) + '" style="margin-right:auto">حذف الأوردر</button>',
      '</div>'
    ].join(''));
  }

  function viewProducts() {
    var products = S.products({ includeHidden: true });
    $('#view').innerHTML = [
      '<div class="panel"><div class="panel__head"><h3>المنتجات (' + products.length + ')</h3>',
      '<button class="btn" id="newProduct">+ منتج جديد</button></div>',
      '<table class="table"><thead><tr><th></th><th>الاسم</th><th>اللون</th><th>السعر</th><th>المخزون</th><th>القسم</th><th>ظاهر</th><th></th></tr></thead><tbody>',
      products.map(function (p) {
        return '<tr>' +
          '<td class="c-img"><img src="' + esc((S.imagesOf(p).flat || '').charAt(0) === 'd' ? S.imagesOf(p).flat : '../' + S.imagesOf(p).flat) + '" alt=""></td>' +
          '<td class="c-title">' + esc(p.name) + (p.badge ? ' <span class="pill">' + esc(p.badge) + '</span>' : '') + '</td>' +
          '<td data-label="اللون">' + esc(p.color) + '</td>' +
          '<td data-label="السعر">' + S.money(p.price) + '</td>' +
          '<td data-label="المخزون">' + S.stockOf(p) + '</td>' +
          '<td data-label="القسم" class="c-extra">' + esc(p.category) + '</td>' +
          '<td data-label="ظاهر">' + (p.visible === false ? 'لأ' : 'أيوه') + '</td>' +
          '<td class="table__actions c-actions"><button class="btn-s" data-edit="' + esc(p.id) + '">تعديل</button>' +
          '<button class="btn-s btn-s--bad" data-del="' + esc(p.id) + '">حذف</button></td>' +
          '</tr>';
      }).join(''),
      '</tbody></table></div>'
    ].join('');

    $('#newProduct').addEventListener('click', function () { productForm(null); });
  }

  function productForm(id) {
    var p = id ? S.product(id) : {
      id: '', name: '', nameAr: '', color: '', colorAr: '', price: 0, compareAt: 0,
      category: 'hoodies', drop: 'WINTER // 27', badge: '', featured: false, visible: true,
      images: [], sizes: { S: 0, M: 0, L: 0, XL: 0, XXL: 0 }, desc: '', descAr: ''
    };
    var sizes = S.SIZES.map(function (s) {
      return '<div class="f"><label>' + s + '</label><input type="number" min="0" step="1" name="size-' + s + '" value="' + ((p.sizes && p.sizes[s]) || 0) + '"></div>';
    }).join('');

    openDrawer(id ? 'تعديل منتج' : 'منتج جديد', [
      '<form id="productForm">',
      '<div class="form-grid">',
      '  <div class="f"><label>الاسم (إنجليزي)</label><input name="name" value="' + esc(p.name) + '" required></div>',
      '  <div class="f"><label>الاسم (عربي)</label><input name="nameAr" value="' + esc(p.nameAr) + '"></div>',
      '  <div class="f"><label>اللون</label><input name="color" value="' + esc(p.color) + '" placeholder="BLACK"></div>',
      '  <div class="f"><label>اللون بالعربي</label><input name="colorAr" value="' + esc(p.colorAr) + '" placeholder="أسود"></div>',
      '  <div class="f"><label>السعر (جنيه)</label><input name="price" type="number" min="0" step="1" value="' + (p.price || 0) + '"></div>',
      '  <div class="f"><label>السعر قبل الخصم (اختياري)</label><input name="compareAt" type="number" min="0" step="1" value="' + (p.compareAt || 0) + '"></div>',
      '  <div class="f"><label>القسم</label><select name="category">' +
        ['hoodies', 'sets', 'tees', 'pants'].map(function (c) { return '<option value="' + c + '"' + (p.category === c ? ' selected' : '') + '>' + c + '</option>'; }).join('') +
        '</select></div>',
      '  <div class="f"><label>الدرُوب</label><input name="drop" value="' + esc(p.drop || '') + '"></div>',
      '  <div class="f"><label>بادج (LIMITED / NEW ...)</label><input name="badge" value="' + esc(p.badge || '') + '"></div>',
      '  <div class="f"><label>ترتيب في الرئيسية</label><select name="featured"><option value="0"' + (!p.featured ? ' selected' : '') + '>عادي</option><option value="1"' + (p.featured ? ' selected' : '') + '>مميز</option></select></div>',
      '  <div class="f"><label>ظاهر في الموقع</label><select name="visible"><option value="1"' + (p.visible !== false ? ' selected' : '') + '>أيوه</option><option value="0"' + (p.visible === false ? ' selected' : '') + '>لأ</option></select></div>',
      '  <div class="f f--full"><label>الوصف (إنجليزي)</label><textarea name="desc">' + esc(p.desc || '') + '</textarea></div>',
      '  <div class="f f--full"><label>الوصف (عربي)</label><textarea name="descAr">' + esc(p.descAr || '') + '</textarea></div>',
      '</div>',
      '<div style="margin:16px 0 6px;font-size:12.5px;color:#6f6d68">المخزون لكل مقاس</div>',
      '<div class="sizes-grid">' + sizes + '</div>',
      '<div style="margin:18px 0 8px;font-size:12.5px;color:#6f6d68">الصور</div>',
      '<div class="thumb-row" id="thumbRow">' + thumbsHTML(S.imagesOf(p).all) + '</div>',
      '<div class="form-grid" style="margin-top:10px">',
      '  <div class="f"><label>رابط صورة (أو ارفع من تحت)</label><input id="imgUrl" placeholder="p-hoodie-black-arabic.jpg"></div>',
      '  <div class="f"><label>أو ارفع صورة من الجهاز</label><input id="imgFile" type="file" accept="image/*"></div>',
      '</div>',
      '<div class="form-actions">',
      '  <button class="btn" type="submit">حفظ المنتج</button>',
      '  <button class="btn btn--ghost" type="button" data-close-drawer>إلغاء</button>',
      '</div>',
      '</form>'
    ].join(''));

    var images = S.imagesOf(p).all.slice();

    function roleLabel(r) {
      return r === 'flat' ? 'أساسية' : (r === 'model' ? 'على موديل' : 'صورة تانية');
    }

    function thumbsHTML(list) {
      return list.map(function (im, i) {
        var src = im.src;
        var show = src.indexOf('data:') === 0 ? src : (src.indexOf('../') === 0 ? src : '../' + src);
        return '<div class="thumb">' +
          '<img src="' + esc(show) + '" alt="">' +
          /* the select is the pointer-device control; the segments below are
             the thumb-sized one the phone layout shows instead */
          '<select class="thumb__role" data-role-img="' + i + '" aria-label="دور الصورة">' +
            S.ROLES.map(function (r) {
              return '<option value="' + r + '"' + (im.role === r ? ' selected' : '') + '>' + roleLabel(r) + '</option>';
            }).join('') +
          '</select>' +
          '<div class="thumb__roles" role="group" aria-label="دور الصورة">' +
            S.ROLES.map(function (r) {
              return '<button type="button" class="' + (im.role === r ? 'is-on' : '') + '" data-role-btn="' + i + '" data-role="' + r + '"' +
                (im.role === r ? ' aria-pressed="true"' : ' aria-pressed="false"') + '>' + roleLabel(r) + '</button>';
            }).join('') +
          '</div>' +
          '<button type="button" class="thumb__rm" data-rm-img="' + i + '" aria-label="احذف الصورة">✕</button>' +
        '</div>';
      }).join('');
    }

    function paintThumbs() { $('#thumbRow').innerHTML = thumbsHTML(images); }

    function setRole(i, role) {
      if (!images[i]) return;
      images[i].role = role;
      /* one photo per role: an earlier holder of this role steps back to flip */
      images.forEach(function (im, j) {
        if (j !== i && im.role === role && role !== 'flip') im.role = 'flip';
      });
      paintThumbs();
    }

    $('#drawerBody').addEventListener('click', function (e) {
      var rm = e.target.closest('[data-rm-img]');
      if (rm) { images.splice(Number(rm.getAttribute('data-rm-img')), 1); paintThumbs(); return; }
      var rb = e.target.closest('[data-role-btn]');
      if (rb) { setRole(Number(rb.getAttribute('data-role-btn')), rb.getAttribute('data-role')); }
    });

    $('#drawerBody').addEventListener('change', function (e) {
      var sel = e.target.closest('[data-role-img]');
      if (!sel) return;
      setRole(Number(sel.getAttribute('data-role-img')), sel.value);
    });

    $('#imgUrl').addEventListener('change', function () {
      var v = $('#imgUrl').value.trim();
      if (v) { images.push({ src: v, role: 'flat' }); $('#imgUrl').value = ''; paintThumbs(); }
    });

    $('#imgFile').addEventListener('change', function (e) {
      var f = e.target.files[0];
      if (!f) return;
      if (f.size > 900 * 1024) { toast('الصورة كبيرة — خليها أقل من ٩٠٠ كيلو'); return; }
      /* one unique path per upload, under this product's folder */
      S.uploadImage(f, p.id || 'new').then(function (up) {
        images.push({ src: up.src, role: 'flat', path: up.path || null });
        paintThumbs();
        toast('اتضافت الصورة');
      }).catch(function (err) {
        toast('الرفع فشل — ' + ((err && err.message) || 'جرب تاني'));
      });
    });

    var saveBtn = $('#productForm').querySelector('button[type="submit"]');
    var saveLabel = saveBtn ? saveBtn.textContent : '';
    function saving(on) {
      if (!saveBtn) return;
      saveBtn.disabled = !!on;
      saveBtn.textContent = on ? 'بيتحفظ…' : saveLabel;
    }

    $('#productForm').addEventListener('submit', function (e) {
      e.preventDefault();
      if (saveBtn && saveBtn.disabled) return;   /* one flight per save */
      var fd = new FormData(e.target);
      var obj = {
        id: p.id || ('p-' + Date.now().toString(36)),
        name: (fd.get('name') || '').trim(),
        nameAr: (fd.get('nameAr') || '').trim(),
        color: (fd.get('color') || '').trim().toUpperCase(),
        colorAr: (fd.get('colorAr') || '').trim(),
        price: Number(fd.get('price')) || 0,
        compareAt: Number(fd.get('compareAt')) || 0,
        category: fd.get('category'),
        drop: (fd.get('drop') || '').trim(),
        badge: (fd.get('badge') || '').trim().toUpperCase(),
        featured: fd.get('featured') === '1',
        visible: fd.get('visible') === '1',
        images: images.length ? images : [{ src: 'p-hoodie-black-plain.jpg', role: 'flat' }],
        sizes: {},
        desc: (fd.get('desc') || '').trim(),
        descAr: (fd.get('descAr') || '').trim()
      };
      S.SIZES.forEach(function (s) { obj.sizes[s] = Number(fd.get('size-' + s)) || 0; });
      if (!obj.name) { toast('اكتب اسم المنتج'); return; }

      /* the write id is minted once per press: a retry of this same press
         replays instead of applying twice */
      var writeId = 'w-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
      obj.version = p.version || 0;
      saving(true);
      var saved = S.upsertProduct(obj, { baseVersion: p.version || 0, writeId: writeId });
      var done = function () { saving(false); toast('اتحفظ'); closeDrawer(); viewProducts(); };
      if (saved && typeof saved.then === 'function') {
        saved.then(done).catch(function (err) {
          saving(false);
          if (err && err.conflict) { conflictSheet(err.conflict, writeId, obj); return; }
          /* a failed save never reports success, and the editor keeps its work */
          toast('الحفظ فشل — ' + ((err && err.message) || 'اتأكد من الاتصال') + '. الشغل اللي في الشاشة زي ما هو.');
        });
      } else { done(); }
    });
  }

  /* Someone else wrote this row first. Nothing has been written. Show both
     versions and let the person decide, rather than overwriting quietly. */
  function conflictSheet(conflict, writeId, mine) {
    var theirs = conflict.theirs || {};
    var all = [
      ['الاسم', mine.name, theirs.name],
      ['السعر', S.money(mine.price), S.money(theirs.price)],
      ['المخزون', S.stockOf(mine), S.stockOf(theirs)],
      ['ظاهر', mine.visible === false ? 'لأ' : 'أيوه', theirs.visible === false ? 'لأ' : 'أيوه']
    ];
    /* the sheet's job is what changed: identical blocks only hide the difference */
    var rows = all.filter(function (r) { return String(r[1]) !== String(r[2]); });
    var same = all.length - rows.length;
    openDrawer('حد عدّل المنتج ده قبلك', [
      '<p style="font-size:12.5px;color:#757575;line-height:1.9;margin:0 0 12px">النسخة اللي عندك مبنية على نسخة قديمة، فمفيش حاجة اتحفظت. دي النسختين — اختار واحدة.</p>',
      '<p style="font-size:12.5px;line-height:1.9;margin:0 0 14px"><b>لو اخترت «احفظ نسختي»</b>، القيم اللي تحت «نسختك» هي اللي هتتحفظ مكان القيم اللي تحت «المحفوظة».</p>',
      '<div class="panel" style="padding:0"><table class="table">',
      '<thead><tr><th></th><th>نسختك</th><th>المحفوظة</th></tr></thead><tbody>',
      rows.length ? rows.map(function (r) {
        return '<tr><td class="c-title">' + r[0] + '</td>' +
          '<td data-label="نسختك"><b>' + esc(String(r[1])) + '</b></td>' +
          '<td data-label="المحفوظة">' + esc(String(r[2])) + '</td></tr>';
      }).join('') : '<tr><td class="c-title">مفيش فرق في القيم</td><td data-label="نسختك"><b>—</b></td><td data-label="المحفوظة">—</td></tr>',
      '</tbody></table></div>',
      same ? '<p style="font-size:12px;color:#757575;line-height:1.8;margin:10px 0 0">' + same + ' حقول زي ما هي — مفيش اختلاف فيها.</p>' : '',
      '<div class="form-actions">',
      '  <button class="btn" id="keepMine" type="button">احفظ نسختي</button>',
      '  <button class="btn btn--ghost" id="takeTheirs" type="button">خد نسختهم</button>',
      '</div>'
    ].join(''));

    $('#takeTheirs').addEventListener('click', function () {
      closeDrawer();
      toast('اتلغى الحفظ — النسخة المحفوظة هي اللي فاضلة');
      viewProducts();
    });
    $('#keepMine').addEventListener('click', function () {
      var btn = $('#keepMine');
      btn.disabled = true;
      btn.textContent = 'بيتحفظ…';
      /* rebase on the version that is actually stored, then write once */
      var next = Object.assign({}, mine, { version: theirs.version });
      var p2 = S.upsertProduct(next, { baseVersion: theirs.version, writeId: writeId + '-r' });
      Promise.resolve(p2).then(function () {
        closeDrawer();
        toast('اتحفظ فوق النسخة الجديدة');
        viewProducts();
      }).catch(function (e) {
        btn.disabled = false;
        btn.textContent = 'احفظ نسختي';
        toast('الحفظ فشل — ' + ((e && e.message) || ''));
      });
    });
  }

  function viewCustomers() {
    var cs = S.data().customers.slice().sort(function (a, b) { return b.spent - a.spent; });
    $('#view').innerHTML = [
      '<div class="panel"><div class="panel__head"><h3>العملاء (' + cs.length + ')</h3><span class="mono">من الأوردرات</span></div>',
      cs.length ? '<table class="table"><thead><tr><th>الاسم</th><th>الموبايل</th><th>أوردرات</th><th>إجمالي</th><th>آخر أوردر</th><th></th></tr></thead><tbody>' +
        cs.map(function (c) {
          return '<tr><td class="c-title">' + esc(c.name) + '</td><td data-label="الموبايل" class="mono">' + esc(c.phone) + '</td><td data-label="أوردرات">' + c.orders + '</td><td data-label="إجمالي">' + S.money(c.spent) + '</td><td data-label="آخر أوردر" class="c-extra">' + dateAr(c.last) + '</td>' +
            '<td class="c-actions"><a class="btn-s" href="https://wa.me/2' + esc(c.phone.replace(/^0/, '')) + '" target="_blank" rel="noopener">واتساب</a></td></tr>';
        }).join('') + '</tbody></table>' : '<div class="empty">مفيش عملاء لسه — أول أوردر هيظهر هنا.</div>',
      '</div>'
    ].join('');
  }

  function viewContent() {
    var c = S.data().content;
    var fields = [
      ['heroKicker', 'سطر فوق العنوان في الهيرو'],
      ['heroTitle', 'عنوان الهيرو'],
      ['heroArabic', 'العربي تحت العنوان'],
      ['heroSub', 'الوصف تحت الهيرو'],
      ['dropTitle', 'عنوان الدرُوب'],
      ['dropArabic', 'الدرُوب بالعربي'],
      ['lookbookTitle', 'عنوان اللوك بوك'],
      ['lookbookArabic', 'اللوك بوك بالعربي'],
      ['aboutTitle', 'عنوان البراند'],
      ['aboutArabic', 'البراند بالعربي'],
      ['contactTitle', 'عنوان التواصل'],
      ['contactArabic', 'التواصل بالعربي'],
      ['footerNote', 'سطر الفوتر']
    ];
    $('#view').innerHTML = [
      '<div class="panel"><div class="panel__head"><h3>نصوص الموقع</h3><button class="btn" id="saveContent">حفظ</button></div>',
      '<form id="contentForm" class="form-grid">',
      fields.map(function (f) {
        return '<div class="f"><label>' + f[1] + '</label><input name="' + f[0] + '" value="' + esc(c[f[0]] || '') + '"></div>';
      }).join(''),
      '<div class="f f--full"><label>شريط المتحرك (كل سطر جملة)</label><textarea name="marquee">' + esc((c.marquee || []).join('\n')) + '</textarea></div>',
      '<div class="f f--full"><label>نص البراند (الفقرة الطويلة)</label><textarea name="aboutBody" style="min-height:120px">' + esc(c.aboutBody || '') + '</textarea></div>',
      '</form></div>'
    ].join('');

    $('#saveContent').addEventListener('click', function () {
      var fd = new FormData($('#contentForm'));
      var d = S.data();
      fields.forEach(function (f) { d.content[f[0]] = fd.get(f[0]) || ''; });
      d.content.marquee = (fd.get('marquee') || '').split('\n').map(function (s) { return s.trim(); }).filter(Boolean);
      d.content.aboutBody = fd.get('aboutBody') || '';
      S.save(d);
      toast('اتحفظ');
    });
  }

  function viewSettings() {
    var s = S.data().settings;
    $('#view').innerHTML = [
      '<div class="panel"><div class="panel__head"><h3>بيانات المحل</h3><button class="btn" id="saveSettings">حفظ</button></div>',
      '<form id="settingsForm" class="form-grid">',
      '  <div class="f"><label>اسم المتجر</label><input name="storeName" value="' + esc(s.storeName) + '"></div>',
      '  <div class="f"><label>رقم الواتساب (دولي)</label><input name="whatsapp" value="' + esc(s.whatsapp) + '" placeholder="+2010..."></div>',
      '  <div class="f"><label>الرقم كما يظهر</label><input name="whatsappDisplay" value="' + esc(s.whatsappDisplay) + '"></div>',
      '  <div class="f"><label>إنستجرام</label><input name="instagram" value="' + esc(s.instagram) + '"></div>',
      '  <div class="f"><label>سعر الشحن (جنيه)</label><input name="shipping" type="number" min="0" step="1" value="' + (s.shipping || 0) + '"></div>',
      '  <div class="f"><label>شحن مجاني فوق (جنيه)</label><input name="freeShippingOver" type="number" min="0" step="1" value="' + (s.freeShippingOver || 0) + '"></div>',
      '</form></div>',
      '<div class="panel"><div class="panel__head"><h3>كلمة سر الإدارة</h3></div>',
      '<form id="passForm" class="form-grid">',
      '  <div class="f"><label>كلمة السر الحالية</label><input name="old" type="password" required></div>',
      '  <div class="f"><label>كلمة السر الجديدة</label><input name="new" type="password" required minlength="6"></div>',
      '  <div class="f f--full"><button class="btn" type="submit">تغيير كلمة السر</button></div>',
      '</form></div>',
      '<div class="panel"><div class="panel__head"><h3>منطقة خطر</h3></div>',
      '<p style="font-size:13px;color:#6f6d68;margin-top:0">إرجاع المتجر لحالته الأولى: المنتجات والأوردرات والعملاء هيتمسحوا ويرجعوا بيانات البداية.</p>',
      '<button class="btn-s btn-s--bad" id="resetStore">مسح كل البيانات وإرجاع البداية</button></div>'
    ].join('');

    $('#saveSettings').addEventListener('click', function () {
      var fd = new FormData($('#settingsForm'));
      var d = S.data();
      ['storeName', 'whatsapp', 'whatsappDisplay', 'instagram'].forEach(function (k) { d.settings[k] = (fd.get(k) || '').trim(); });
      d.settings.shipping = Number(fd.get('shipping')) || 0;
      d.settings.freeShippingOver = Number(fd.get('freeShippingOver')) || 0;
      S.save(d);
      toast('اتحفظ');
      render();
    });

    $('#passForm').addEventListener('submit', function (e) {
      e.preventDefault();
      var fd = new FormData(e.target);
      var oldP = fd.get('old'), newP = fd.get('new');
      S.hash(oldP).then(function (h) {
        if (h !== S.data().settings.adminPassHash) { toast('كلمة السر الحالية غلط'); return null; }
        return S.hash(newP).then(function (h2) {
          var d = S.data();
          d.settings.adminPassHash = h2;
          d.settings.passwordChanged = true;
          S.save(d);
          toast('اتغيرت');
          e.target.reset();
        });
      });
    });

    $('#resetStore').addEventListener('click', function () {
      if (!confirm('متأكد؟ كل البيانات هتتمسح.')) return;
      S.reset();
      S.ensurePassword().then(function () { toast('رجع للبداية'); render(); });
    });
  }

  function viewBackup() {
    var d = S.data();
    $('#view').innerHTML = [
      '<div class="note">بيانات المتجر محفوظة <b>على المتصفح ده بس</b> (الموقع ثابت على GitHub Pages ومفيش سيرفر). يعني: أي جهاز أو متصفح تاني هيشوف بياناته لوحده. اعمل نسخة احتياطية بانتظام، وافتح اللوحة من نفس المتصفح اللي بتدير بيه.</div>',
      '<div class="panel"><div class="panel__head"><h3>نسخة احتياطية</h3><button class="btn" id="exportBtn">تنزيل نسخة (JSON)</button></div>',
      '<div style="font-size:13px;color:#6f6d68">النسخة فيها: ' + d.products.length + ' منتج، ' + d.orders.length + ' أوردر، ' + d.customers.length + ' عميل، وكل الإعدادات والنصوص.</div></div>',
      '<div class="panel"><div class="panel__head"><h3>استرجاع نسخة</h3></div>',
      '<input type="file" id="importFile" accept="application/json">',
      '<p style="font-size:12.5px;color:#6f6d68">الاسترجاع بيستبدل كل البيانات الحالية بالنسخة اللي هترفعها.</p></div>',
      '<div class="panel"><div class="panel__head"><h3>نسخة نصية سريعة</h3></div>',
      '<textarea style="width:100%;height:140px;font-family:monospace;font-size:11px;border:1px solid #e2e0da;padding:10px" readonly>' + esc(JSON.stringify({ products: d.products.length, orders: d.orders.length, exported: new Date().toISOString() })) + '</textarea></div>'
    ].join('');

    $('#exportBtn').addEventListener('click', function () {
      var blob = new Blob([JSON.stringify(S.data(), null, 2)], { type: 'application/json' });
      var a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = 'homen-backup-' + new Date().toISOString().slice(0, 10) + '.json';
      a.click();
      URL.revokeObjectURL(a.href);
      toast('اتنزلت النسخة');
    });

    $('#importFile').addEventListener('change', function (e) {
      var f = e.target.files[0];
      if (!f) return;
      var fr = new FileReader();
      fr.onload = function () {
        try {
          var data = JSON.parse(fr.result);
          if (!data.products || !data.settings) throw new Error('bad file');
          if (!confirm('الاسترجاع هيستبدل البيانات الحالية. تكمل؟')) return;
          S.save(data);
          toast('اترجعت');
          render();
        } catch (err) {
          toast('الملف مش نسخة صحيحة');
        }
      };
      fr.readAsText(f);
    });
  }

  function viewMore() {
    var rows = [
      ['#content', 'المحتوى', 'نصوص الموقع والشريط المتحرك'],
      ['#settings', 'الإعدادات', 'بيانات المحل والشحن وكلمة السر'],
      ['#backup', 'النسخ الاحتياطي', 'تصدير واسترجاع البيانات']
    ];
    $('#view').innerHTML = [
      '<div class="panel panel--list">',
      rows.map(function (r) {
        return '<a class="m-row" href="' + r[0] + '"><span><b>' + r[1] + '</b><small>' + r[2] + '</small></span><i>‹</i></a>';
      }).join(''),
      '<a class="m-row" href="index.html" target="_blank" rel="noopener"><span><b>فتح الموقع</b><small>يفتح المتجر في تاب جديد</small></span><i>↗</i></a>',
      '<button class="m-row" type="button" data-logout><span><b>خروج</b><small>يقفل اللوحة على الجهاز ده</small></span><i>‹</i></button>',
      '</div>',
      '<div class="note">اللوحة دي بتشتغل على الموبايل بشكل مستقل: تنقل تحت، ومهمة واحدة في كل شاشة، والجداول بقت كروت. نفس البيانات ونفس الحساب.</div>'
    ].join('');
  }

  /* ---------- events ---------- */

  function doLogout() {
    sessionStorage.removeItem(SESSION);
    sessionStorage.removeItem('homen.sb.on');
    sessionStorage.removeItem('homen.demo');
    if (S.configured()) { S.signOut(); }
    closeDrawer();
    showLogin();
  }

  function wire() {
    window.addEventListener('hashchange', render);

    $('#logoutBtn').addEventListener('click', doLogout);

    document.addEventListener('click', function (e) {
      var t = e.target;

      if (t.closest('[data-close-drawer]') || t.classList.contains('a-drawer__veil')) { closeDrawer(); return; }

      if (t.closest('[data-logout]')) { doLogout(); return; }

      var bar = t.closest('.chart__bar');
      if (bar && bar.getAttribute('title')) { toast(bar.getAttribute('title')); return; }

      var ed = t.closest('[data-edit]');
      if (ed) { productForm(ed.getAttribute('data-edit')); return; }

      var del = t.closest('[data-del]');
      if (del) {
        if (confirm('تحذف المنتج؟')) { S.deleteProduct(del.getAttribute('data-del')); viewProducts(); toast('اتحذف'); }
        return;
      }

      var od = t.closest('[data-order]');
      if (od) { orderDetail(od.getAttribute('data-order')); return; }

      var st = t.closest('[data-set-status]');
      if (st) {
        S.updateOrder(st.getAttribute('data-id'), { status: st.getAttribute('data-set-status') });
        orderDetail(st.getAttribute('data-id'));
        toast('اتغيرت الحالة');
        return;
      }

      var dord = t.closest('[data-del-order]');
      if (dord) {
        if (confirm('تحذف الأوردر نهائي؟')) {
          S.deleteOrder(dord.getAttribute('data-del-order'));
          closeDrawer();
          render();
          toast('اتحذف');
        }
        return;
      }
    });

    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') closeDrawer();
    });
  }

  /* ---------- boot ---------- */

  (function boot() {
    wire();
    if (S.configured()) {
      initLogin();
      S.load().then(function () { return S.authSession(); }).then(function (sess) {
        if (sess) { sessionStorage.setItem('homen.sb.on', '1'); showApp(); } else showLogin();
      }).catch(function () { showLogin(); });
      S.onAuth(function (sess) {
        if (!sess) { sessionStorage.removeItem('homen.sb.on'); showLogin(); }
      });
      return;
    }
    if (previewMode()) {
      initLogin();
      if (logged()) showApp(); else showLogin();
      return;
    }
    S.ensurePassword().then(function () {
      initLogin();
      if (logged()) showApp(); else showLogin();
    });
  })();
})();
