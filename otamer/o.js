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

  /* one busy pattern for every action: the width is locked before the label
     changes, so a button never jumps under the pointer */
  function busyBtn(btn, on, busyText, idleText) {
    if (!btn) return;
    if (on && !btn.style.minWidth) btn.style.minWidth = Math.round(btn.getBoundingClientRect().width) + 'px';
    btn.disabled = !!on;
    btn.classList.toggle('is-busy', !!on);
    if (busyText || idleText) btn.textContent = on ? (busyText || btn.textContent) : (idleText || btn.textContent);
  }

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
    window.__homenRefreshing = true;
    Promise.resolve(S.refresh && S.refresh()).then(function () {
      refreshing = false;
      window.__homenRefreshing = false;
      render();
      paintLiveNote();
    }).catch(function () { refreshing = false; window.__homenRefreshing = false; });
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

  /* an order that came in from the site carries the customer's reference and
     no shop number; the shop gives it one here, once, the first time it is
     looked at. The customer's phone never decides a shop number. */
  function numberIncoming() {
    var ids = S.data().orders.filter(function (o) { return !o.no; }).map(function (o) { return o.id; });
    ids.forEach(function (id) { S.ensureNo(id); });
    return ids.length;
  }

  function render() {
    numberIncoming();
    var v = (location.hash || '#overview').replace('#', '');
    if (!['overview', 'orders', 'products', 'stock', 'customers', 'content', 'settings', 'backup', 'more'].includes(v)) v = 'overview';
    currentView = v;
    $$('.side a[data-nav]').forEach(function (a) { a.classList.toggle('is-on', a.getAttribute('data-nav') === v); });
    /* the phone bar has five destinations; content, settings and backup live
       inside المزيد, so the bar keeps that tab lit while you are in them */
    var tabOf = { overview: 'overview', orders: 'orders', products: 'products', stock: 'stock', settings: 'settings', customers: 'settings', content: 'settings', backup: 'settings', more: 'settings' };
    $$('#tabbar a[data-tab]').forEach(function (a) {
      var on = a.getAttribute('data-tab') === tabOf[v];
      a.classList.toggle('is-on', on);
      if (on) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
    });
    var titles = {
      overview: 'نظرة عامة', orders: 'الأوردرات', products: 'المنتجات', stock: 'المخزون',
      customers: 'العملاء', content: 'المحتوى', settings: 'الإعدادات', backup: 'النسخ الاحتياطي',
      more: 'المزيد'
    };
    var kicks = {
      overview: '// 01 — Overview', products: '// 02 — Products', orders: '// 03 — Orders', stock: '// 04 — Stock',
      customers: '// 05 — Customers', content: '// 06 — Content', settings: '// 07 — Settings',
      backup: '// 08 — Backup', more: '// 09 — More'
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
    if (v === 'stock') viewStock();
    if (v === 'customers') viewCustomers();
    if (v === 'content') viewContent();
    if (v === 'settings') viewSettings();
    if (v === 'backup') viewBackup();
    if (v === 'more') viewMore();
  }

  /* ================= overview: four figures, decision rows, one flat chart === */

  function orderCounts(days) {
    var d = S.data();
    var out = [];
    for (var i = days - 1; i >= 0; i--) {
      var dt = new Date();
      dt.setDate(dt.getDate() - i);
      var key = dt.toISOString().slice(0, 10);
      var n = d.orders.filter(function (o) {
        return o.status !== 'cancelled' && (o.createdAt || '').slice(0, 10) === key;
      }).length;
      out.push({ day: key, n: n });
    }
    return out;
  }

  /* a figure that is zero shows a dash: the display face's zero reads as a
     letter O at this size, and a dashboard whose numbers look like letters
     looks broken */
  function fig(n, fmt) {
    if (!n) return '—';
    return fmt ? fmt(n) : String(n);
  }

  function decisionRows(st) {
    var all = S.products({ includeHidden: true });
    var hidden = all.filter(function (p) { return p.visible === false; }).length;
    var low = all.filter(function (p) { return S.stockOf(p) <= 5; }).length;
    var rows = [];
    if (st.newOrders) {
      rows.push({ n: st.newOrders, text: st.newOrders === 1 ? 'أوردر جديد محتاج تأكيد' : 'أوردرات جديدة محتاجة تأكيد', href: '#orders', cta: 'افتح الأوردرات' });
    }
    if (low) {
      rows.push({ n: low, text: low === 1 ? 'منتج مخزونه ٥ أو أقل' : 'منتجات مخزونها ٥ أو أقل', href: '#stock', cta: 'افتح المخزون' });
    }
    if (hidden) {
      rows.push({ n: hidden, text: hidden === 1 ? 'منتج مخفي عن الموقع' : 'منتجات مخفية عن الموقع', href: '#products', cta: 'شوف المخفي', act: 'hidden' });
    }
    if (S.data().settings.pricesArePlaceholders) {
      rows.push({ n: 0, text: 'الأسعار الحالية مبدئية — عدّلها قبل ما السايت ينزل للناس', href: '#products', cta: 'افتح المنتجات' });
    }
    return rows;
  }

  function viewOverview() {
    var st = S.stats();
    var rows = decisionRows(st);
    var counts = orderCounts(14);
    var max = Math.max.apply(null, counts.map(function (d) { return d.n; }).concat([1]));
    var recent = S.data().orders.slice(0, 5);

    $('#view').innerHTML = [
      '<div class="kpis">',
      '  <div class="kpi"><div class="kpi__label">أوردرات جديدة</div><div class="kpi__value">' + fig(st.newOrders) + '</div><div class="kpi__sub">محتاجة تأكيد</div></div>',
      '  <div class="kpi"><div class="kpi__label">مبيعات النهاردة</div><div class="kpi__value">' + fig(st.todayRevenue, S.moneyShort) + '</div><div class="kpi__sub">' + st.todayOrders + ' أوردر</div></div>',
      '  <div class="kpi"><div class="kpi__label">إجمالي المبيعات</div><div class="kpi__value">' + fig(st.revenue, S.moneyShort) + '</div><div class="kpi__sub">من ' + st.orders + ' أوردر</div></div>',
      '  <div class="kpi"><div class="kpi__label">قرب يخلص</div><div class="kpi__value">' + fig(st.lowStock) + '</div><div class="kpi__sub">منتج مخزونه ٥ أو أقل</div></div>',
      '</div>',
      rows.length ? '<div class="panel panel--decide"><div class="panel__head"><h3>محتاج قرار</h3><span class="mono">' + rows.length + '</span></div>' +
        rows.map(function (r) {
          return '<div class="drow">' +
            '<div class="drow__text">' + (r.n ? '<b>' + r.n + '</b> ' : '') + r.text + '</div>' +
            '<a class="b b--sm b--secondary" href="' + r.href + '"' + (r.act ? ' data-open-hidden="1"' : '') + '>' + r.cta + '</a>' +
            '</div>';
        }).join('') + '</div>' : '',
      '<div class="panel"><div class="panel__head"><h3>أوردرات آخر ١٤ يوم</h3>' + ((max === 1 && !counts.some(function (d) { return d.n; })) ? '' : '<span class="mono">عدد</span>') + '</div>',
      (max === 1 && !counts.some(function (d) { return d.n; }))
        ? '<div class="chart-empty">مفيش أوردرات في آخر ١٤ يوم.</div></div>'
        : '<div class="chart chart--flat">' + counts.map(function (d) {
            return '<div class="chart__bar" style="height:' + Math.max(Math.round((d.n / max) * 100), 2) + '%" title="' + d.day + ' — ' + d.n + '"><span>' + d.day.slice(8) + '</span></div>';
          }).join('') + '</div><div style="height:22px"></div></div>',
      '<div class="panel"><div class="panel__head"><h3>آخر الأوردرات</h3><a class="b b--sm b--secondary" href="#orders">كل الأوردرات</a></div>',
      recent.length ? '<table class="table"><thead><tr><th>رقم</th><th>العميل</th><th>الإجمالي</th><th>الحالة</th><th>التاريخ</th></tr></thead><tbody>' +
        recent.map(function (o) {
          var s = STATUS[o.status] || STATUS.new;
          return '<tr><td class="c-title mono">' + esc(o.no) + (o.ref ? '<div class="mono" style="font-size:10.5px;color:var(--mute);letter-spacing:0">' + esc(o.ref) + '</div>' : '') + '</td><td data-label="العميل">' + esc(o.customer.name) + '</td><td data-label="الإجمالي">' + S.money(o.total) + '</td><td data-label="الحالة"><span class="pill ' + s.cls + '">' + s.label + '</span></td><td data-label="التاريخ" class="c-extra">' + dateAr(o.createdAt) + '</td></tr>';
        }).join('') + '</tbody></table>' : '<div class="empty"><b>مفيش أوردرات لسه</b><span>أي أوردر من الموقع هيظهر هنا.</span><a class="b b--md b--primary" href="#products">المنتجات</a></div>',
      '</div>'
    ].join('');

    $$('[data-open-hidden]').forEach(function (a) {
      a.addEventListener('click', function () { P.vis = 'hidden'; P.q = ''; P.cat = 'all'; P.low = false; });
    });
  }

  function viewOrders() {
    var orders = S.data().orders;
    var filter = $('#orderFilter') ? $('#orderFilter').value : 'all';

    $('#view').innerHTML = [
      '<div class="panel"><div class="panel__head"><h3>الأوردرات (' + orders.length + ')</h3>',
      '<button class="b b--sm b--primary" id="newOrder">سجّل أوردر</button>',
      '<select class="b b--sm b--secondary" id="orderFilter" style="height:34px">',
      '<option value="all">كل الحالات</option>',
      Object.keys(STATUS).map(function (k) { return '<option value="' + k + '"' + (filter === k ? ' selected' : '') + '>' + STATUS[k].label + '</option>'; }).join(''),
      '</select></div>',
      '<p class="note-device">الأوردرات اللي على الجهاز ده هي اللي اتسجلت هنا، لحد ما تتوصل قاعدة بيانات المحل.</p>',
      orders.length ? '<table class="table"><thead><tr><th>رقم</th><th>التاريخ</th><th>العميل</th><th>الموبايل</th><th>القطع</th><th>الإجمالي</th><th>الدفع</th><th>الحالة</th><th></th></tr></thead><tbody>' +
        orders.filter(function (o) { return filter === 'all' || o.status === filter; }).map(function (o) {
          var s = STATUS[o.status] || STATUS.new;
          return '<tr>' +
            '<td class="c-title mono order-no">' + esc(o.no) + (o.ref ? '<div class="mono" style="font-size:10.5px;color:var(--mute);letter-spacing:0">' + esc(o.ref) + '</div>' : '') + '</td>' +
            '<td data-label="التاريخ" class="c-extra">' + dateAr(o.createdAt) + '</td>' +
            '<td data-label="العميل">' + esc(o.customer.name) + '</td>' +
            '<td data-label="الموبايل" class="mono">' + esc(o.customer.phone) + '</td>' +
            '<td data-label="القطع" class="c-extra">' + o.items.reduce(function (a, l) { return a + l.qty; }, 0) + '</td>' +
            '<td data-label="الإجمالي">' + S.money(o.total) + '</td>' +
            '<td data-label="الدفع" class="c-extra">' + (PAY[o.payment] || o.payment) + '</td>' +
            '<td data-label="الحالة"><span class="pill ' + s.cls + '">' + s.label + '</span></td>' +
            '<td class="table__actions c-actions"><button class="b b--sm b--secondary" data-order="' + esc(o.id) + '">تفاصيل</button></td>' +
            '</tr>';
        }).join('') + '</tbody></table>' : '<div class="empty">مفيش أوردرات. أي أوردر من الموقع هيظهر هنا على نفس المتصفح.</div>',
      '</div>'
    ].join('');

    var f = $('#orderFilter');
    if (f) f.addEventListener('change', viewOrders);
    var n = $('#newOrder');
    if (n) n.addEventListener('click', function () { manualOrder(); });
  }

  /* ---------- an order taken on the phone, recorded here ----------
     The same shape as a checkout order: same short number, same status
     history, same detail screen. Nothing about it is a second-class record. */
  var MO = { lines: [], err: '' };

  function manualOrder() {
    MO = { lines: [], err: '' };
    var prods = S.products({ includeHidden: false });
    var opts = prods.map(function (p) {
      return '<option value="' + esc(p.id) + '">' + esc(p.name + ' — ' + p.color) + '</option>';
    }).join('');
    openDrawer('أوردر من التليفون', [
      '<div class="panel"><h3 style="margin:0 0 10px;font-size:14px">العميل</h3>',
      '<div class="form-grid">',
      '<div class="f"><label>الاسم</label><input id="moName" required></div>',
      '<div class="f f--full"><label>الرقم المرجعي اللي العميل بعته (اختياري)</label><input id="moRef" placeholder="R-K7Q-1001"></div>',
      '<div class="f"><label>الموبايل</label><input id="moPhone" inputmode="tel" required placeholder="01..."></div>',
      '<div class="f"><label>المحافظة</label><input id="moGov"></div>',
      '<div class="f"><label>العنوان</label><input id="moAddr"></div>',
      '</div></div>',
      '<div class="panel"><h3 style="margin:0 0 10px;font-size:14px">القطع</h3>',
      '<div class="form-grid">',
      '<div class="f f--full"><label>الصنف</label><select id="moProd" class="mo-prod">' + opts + '</select></div>',
      '<div class="f"><label>المقاس</label><select id="moSize"></select></div>',
      '<div class="f"><label>الكمية</label><input id="moQty" type="number" min="1" value="1" step="1"></div>',
      '<div class="f f--full"><button class="b b--sm b--secondary" id="moAdd" type="button">أضف الصنف</button></div>',
      '</div>',
      '<div id="moLines" style="margin-top:10px"></div>',
      '</div>',
      '<div class="panel"><h3 style="margin:0 0 10px;font-size:14px">الحساب</h3>',
      '<div class="form-grid">',
      '<div class="f"><label>الشحن (جنيه)</label><input id="moShip" type="number" min="0" step="1" value="' + (Number(S.data().settings.shipping) || 0) + '"></div>',
      '<div class="f"><label>الإجمالي</label><div id="moTotal" class="mono" style="padding-top:10px">—</div></div>',
      '</div>',
      '<p id="moErr" style="color:#8c2b2b;font-size:13px;margin:8px 0 0;display:none"></p>',
      '</div>',
      '<div class="sheet-actions">',
      '<button class="b b--md b--primary" id="moSave">سجّل الأوردر</button>',
      '<button class="b b--md b--secondary" id="moCancel">إلغاء</button>',
      '</div>'
    ].join(''));

    function sizes() {
      var p = S.product($('#moProd').value);
      var sizes = (p && p.sizes) ? Object.keys(p.sizes) : [];
      $('#moSize').innerHTML = sizes.map(function (k) {
        var left = p.sizes[k];
        return '<option value="' + esc(k) + '"' + (left > 0 ? '' : ' disabled') + '>' + esc(k) + (left > 0 ? ' (' + left + ')' : ' — خلص') + '</option>';
      }).join('');
    }
    sizes();
    $('#moProd').addEventListener('change', sizes);

    function paintLines() {
      var sub = MO.lines.reduce(function (a, l) { return a + l.lineTotal; }, 0);
      $('#moLines').innerHTML = MO.lines.length ? MO.lines.map(function (l, i) {
        return '<div class="order-line"><span>' + esc(l.name) + ' — ' + esc(l.color) + ' / ' + esc(l.size) + ' × ' + l.qty + '</span>' +
          '<b>' + S.money(l.lineTotal) + '</b>' +
          '<button class="b b--sm b--secondary" data-mo-del="' + i + '" style="margin-right:8px">شيل</button></div>';
      }).join('') : '<p style="font-size:13px;color:#6f6d68;margin:0">مفيش أصناف لسه.</p>';
      var ship = Number($('#moShip').value) || 0;
      $('#moTotal').textContent = MO.lines.length ? S.money(sub + ship) : '—';
    }
    paintLines();

    $('#moShip').addEventListener('input', paintLines);

    $('#moAdd').addEventListener('click', function () {
      var p = S.product($('#moProd').value);
      if (!p) return;
      var size = $('#moSize').value;
      var qty = Math.max(1, parseInt($('#moQty').value, 10) || 1);
      if (!size) { $('#moErr').style.display = 'block'; $('#moErr').textContent = 'اختار مقاس'; return; }
      var same = MO.lines.filter(function (l) { return l.id === p.id && l.size === size; })[0];
      if (same) { same.qty += qty; same.lineTotal = same.price * same.qty; }
      else MO.lines.push({ id: p.id, size: size, qty: qty, name: p.name, color: p.color, price: p.price, image: S.imagesOf(p).flat, lineTotal: p.price * qty });
      $('#moErr').style.display = 'none';
      paintLines();
    });

    $('#moLines').addEventListener('click', function (e) {
      var b = e.target.closest('[data-mo-del]');
      if (!b) return;
      MO.lines.splice(Number(b.getAttribute('data-mo-del')), 1);
      paintLines();
    });

    $('#moCancel').addEventListener('click', closeDrawer);

    $('#moSave').addEventListener('click', function () {
      var name = ($('#moName').value || '').trim();
      var phone = ($('#moPhone').value || '').trim();
      function fail(msg) { $('#moErr').style.display = 'block'; $('#moErr').textContent = msg; }
      if (!name) return fail('اكتب اسم العميل');
      if (phone.replace(/[^0-9]/g, '').length < 8) return fail('رقم الموبايل ناقص');
      if (!MO.lines.length) return fail('ضيف صنف واحد على الأقل');
      var res = S.createOrder({
        source: 'manual', items: MO.lines, name: name, phone: phone,
        governorate: ($('#moGov').value || '').trim(),
        address: ($('#moAddr').value || '').trim(),
        shipping: Number($('#moShip').value) || 0,
        ref: ($('#moRef').value || '').trim()
      });
      if (!res.ok) return fail(res.error || 'ماحصلش');
      closeDrawer();
      toast('اتسجل ' + res.order.no + (res.order.ref ? ' · مرجع العميل ' + res.order.ref : ''));
      viewOrders();
    });
  }

  function orderDetail(id) {
    var o = S.data().orders.filter(function (x) { return x.id === id; })[0];
    if (!o) return;
    var s = STATUS[o.status] || STATUS.new;
    var wa = S.waLink('أوردر ' + o.no + (o.ref ? ' (مرجع العميل ' + o.ref + ')' : '') + ' — ' + o.customer.name + '\n' + o.customer.phone + '\nالإجمالي ' + S.money(o.total));

    openDrawer('أوردر ' + o.no, [
      '<div style="display:flex;gap:8px;margin-bottom:14px;flex-wrap:wrap">',
      '  <span class="pill ' + s.cls + '">' + s.label + '</span>',
      '  <span class="pill">' + (PAY[o.payment] || o.payment) + '</span>',
      '  <span class="pill">' + dateAr(o.createdAt) + '</span>',
      '</div>',
      (o.ref ? '<div class="panel"><h3 style="margin:0 0 10px;font-size:14px">مرجع العميل</h3><div class="mono order-no" style="font-size:13px">' + esc(o.ref) + '</div></div>' : ''),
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
      (o.history && o.history.length ? '<div class="panel"><h3 style="margin:0 0 10px;font-size:14px">سجل الحالة</h3>' +
        o.history.map(function (h) {
          var st = STATUS[h.status] || STATUS.new;
          return '<div class="order-line"><span>' + st.label + (h.note ? ' — ' + esc(h.note) : '') + '</span><b class="mono" style="font-size:11.5px">' + dateAr(h.at) + '</b></div>';
        }).join('') + '</div>' : ''),
      '<div class="panel"><h3 style="margin:0 0 10px;font-size:14px">تغيير الحالة</h3>',
      '<div style="display:flex;gap:8px;flex-wrap:wrap">',
      Object.keys(STATUS).map(function (k) {
        return '<button class="b b--sm' + (o.status === k ? ' b--primary' : ' b--secondary') + '" data-set-status="' + k + '" data-id="' + esc(o.id) + '"' + (o.status === k ? ' style="border-color:#0b0b0b"' : '') + '>' + STATUS[k].label + '</button>';
      }).join(''),
      '</div></div>',
      '<div class="sheet-actions">',
      '<a class="b b--md b--primary" href="' + wa + '" target="_blank" rel="noopener">واتساب العميل</a>',
      '<a class="b b--md b--secondary" href="tel:' + esc(o.customer.phone) + '">اتصال</a>',
      '<button class="b b--sm b--destructive" data-del-order="' + esc(o.id) + '" style="margin-right:auto">حذف الأوردر</button>',
      '</div>'
    ].join(''));
  }

  /* ================= products: one table, real controls ===================== */

  var P = {
    q: '', cat: 'all', vis: 'all', low: false, sort: 'name', dir: 1,
    sel: {}, open: null, err: {}, busy: {}, confirm: null, barErr: ''
  };

  function thumbSrc(p) {
    var s = S.imagesOf(p).flat || '';
    if (!s) return '';
    if (s.charAt(0) === 'd') return s;
    return s.indexOf('../') === 0 ? s : '../' + s;
  }

  function prodRows() {
    var q = P.q.trim().toLowerCase();
    var list = S.products({ includeHidden: true }).filter(function (p) {
      if (q) {
        var hay = [p.name, p.nameAr, p.color, p.colorAr, p.id, p.category].join(' ').toLowerCase();
        if (hay.indexOf(q) === -1) return false;
      }
      if (P.cat !== 'all' && p.category !== P.cat) return false;
      if (P.vis === 'hidden' && p.visible !== false) return false;
      if (P.vis === 'visible' && p.visible === false) return false;
      if (P.low && S.stockOf(p) > 5) return false;
      return true;
    });
    list.sort(function (a, b) {
      var x, y;
      if (P.sort === 'price') { x = a.price || 0; y = b.price || 0; }
      else if (P.sort === 'stock') { x = S.stockOf(a); y = S.stockOf(b); }
      else if (P.sort === 'colour') { x = (a.color || '') + ' ' + (a.name || ''); y = (b.color || '') + ' ' + (b.name || ''); }
      else { x = a.name || ''; y = b.name || ''; }
      if (typeof x === 'string') return x.localeCompare(y, 'ar') * P.dir;
      return (x - y) * P.dir;
    });
    return list;
  }

  /* every write goes through the store's own compare-and-set: the version the
     row was painted with is the base, and one write id is minted per press so a
     retry of the same press replays instead of applying twice */
  function writeProduct(p, patch, okMsg) {
    if (P.busy[p.id]) return Promise.resolve();
    var next = Object.assign({}, p, patch);
    var writeId = 'w-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
    P.busy[p.id] = true; delete P.err[p.id];
    paintProducts();
    var res;
    try { res = S.upsertProduct(next, { baseVersion: p.version || 0, writeId: writeId }); }
    catch (e) { res = Promise.reject(e); }
    return Promise.resolve(res).then(function () {
      delete P.busy[p.id];
      P.open = null;
      if (okMsg) toast(okMsg);
      paintProducts();
    }).catch(function (err) {
      delete P.busy[p.id];
      if (err && err.conflict) { conflictSheet(err.conflict, writeId, next); paintProducts(); return; }
      P.err[p.id] = 'متحفظش — ' + ((err && err.message) ? err.message : 'مفيش اتصال بالسيرفر');
      paintProducts();
    });
  }

  function selIds() { return Object.keys(P.sel).filter(function (k) { return P.sel[k]; }); }

  /* Arabic counts: 1 منتج, 2 منتجين, 3-10 منتجات, 11+ منتج */
  function pl(n) {
    if (n === 1) return ' منتج';
    if (n === 2) return ' منتجين';
    if (n >= 3 && n <= 10) return ' منتجات';
    return ' منتج';
  }

  function paintBulk() {
    var sel = selIds();
    var bar = $('#pbulk');
    if (bar) {
      bar.hidden = !sel.length && !P.confirm;
      var bn = $('#pbulkn');
      if (bn) bn.textContent = sel.length;
      var bm = $('#pbulkmsg');
      if (bm) {
        bm.hidden = !P.confirm;
        bm.textContent = P.confirm ? (P.confirm.kind === 'del' ? 'هيتم حذف ' : 'هيتم إخفاء ') + sel.length + pl(sel.length) + ' — مش هينفع يرجع.' : '';
      }
      var acts = $('#pbulkacts');
      if (acts) acts.hidden = !!P.confirm;
      var cf = $('#pbulkconfirm');
      if (cf) cf.hidden = !P.confirm;
      var be = $('#pbulkerr');
      if (be) { be.hidden = !P.barErr; be.textContent = P.barErr; }
    }
    var all = $('#selAll');
    if (all) {
      var rows = prodRows().length;
      all.checked = rows > 0 && sel.length === rows;
      all.indeterminate = sel.length > 0 && sel.length < rows;
    }
  }

  function paintProducts() {
    var host = $('#plist');
    if (!host) return;
    paintBulk();
    var rows = prodRows();
    var total = S.products({ includeHidden: true }).length;
    var sel = selIds();
    var cnt = $('#pcount');
    if (cnt) cnt.textContent = rows.length + (rows.length === total ? '' : ' من ' + total);

    if (window.__homenRefreshing) {
      host.innerHTML = '<div class="phead">' + headHTML() + '</div>' +
        new Array(5).join('|').split('|').slice(1).map(function () {
          return '<div class="prow prow--skel" aria-hidden="true"><span class="sk sk--box"></span><span class="sk sk--line"></span><span class="sk sk--line sk--short"></span></div>';
        }).join('');
      return;
    }

    if (!rows.length) {
      host.innerHTML = '<div class="phead">' + headHTML() + '</div>' + (total
        ? '<div class="empty"><b>مفيش منتجات في الفلتر ده</b><span>الفلاتر اللي فوق مش لاقية حاجة.</span><button class="b b--md b--primary" id="clearFilters" type="button">امسح الفلتر</button></div>'
        : '<div class="empty"><b>مفيش منتجات لسه</b><span>أول منتج هو اللي هيظهر في الموقع.</span><button class="b b--md b--primary" id="newProduct2" type="button">+ ضيف أول منتج</button></div>');
      var cf2 = $('#clearFilters');
      if (cf2) cf2.addEventListener('click', function () {
        P.q = ''; P.cat = 'all'; P.vis = 'all'; P.low = false;
        var i = $('#pq'); if (i) i.value = '';
        var c = $('#pcat'); if (c) c.value = 'all';
        var v = $('#pvis'); if (v) v.value = 'all';
        var l = $('#plow'); if (l) { l.setAttribute('aria-pressed', 'false'); l.classList.remove('is-on'); }
        paintProducts();
      });
      var np2 = $('#newProduct2');
      if (np2) np2.addEventListener('click', function () { productForm(null); });
      return;
    }

    host.innerHTML = '<div class="phead">' + headHTML() + '</div>' + rows.map(rowHTML).join('');
  }

  function headHTML() {
    function h(k, label, extra) {
      var on = P.sort === k;
      var aria = on ? (P.dir === 1 ? 'ascending' : 'descending') : 'none';
      return '<button class="phead__sort' + (on ? ' is-on' : '') + '" type="button" data-sort="' + k + '" aria-sort="' + aria + '">' + label + (on ? '<i>' + (P.dir === 1 ? '↑' : '↓') + '</i>' : '') + '</button>';
    }
    return '<span class="pcell pcell--check"><input type="checkbox" id="selAll" aria-label="اختار الكل"' + (selIds().length && selIds().length === prodRows().length ? ' checked' : '') + '></span>' +
      '<span class="pcell pcell--thumb"></span>' +
      '<span class="pcell pcell--name">' + h('name', 'المنتج') + '</span>' +
      '<span class="pcell pcell--price">' + h('price', 'السعر') + '</span>' +
      '<span class="pcell pcell--stock">' + h('stock', 'المخزون') + '</span>' +
      '<span class="pcell pcell--vis">ظاهر</span>' +
      '<span class="pcell pcell--act">إجراءات</span>';
  }

  function rowHTML(p) {
    var stock = S.stockOf(p);
    var sizes = S.SIZES;
    var open = P.open === p.id;
    var busy = !!P.busy[p.id];
    var err = P.err[p.id];
    var editor = open ? '<div class="pedit">' +
      sizes.map(function (s) {
        return '<label class="pedit__f"><span>' + s + '</span><input type="number" min="0" step="1" inputmode="numeric" data-size="' + s + '" value="' + ((p.sizes && p.sizes[s]) || 0) + '"></label>';
      }).join('') +
      '<div class="pedit__act"><button class="b b--sm b--secondary" type="button" data-size-save="' + esc(p.id) + '"' + (busy ? ' disabled' : '') + '>' + (busy ? 'بيتحفظ…' : 'حفظ') + '</button>' +
      '<button class="b b--sm b--quiet" type="button" data-size-cancel="1">إلغاء</button></div></div>' : '';

    return '<div class="prow' + (open ? ' is-open' : '') + '" data-prow="' + esc(p.id) + '">' +
      '<span class="pcell pcell--check"><input type="checkbox" data-sel="' + esc(p.id) + '"' + (P.sel[p.id] ? ' checked' : '') + ' aria-label="اختار ' + esc(p.name) + '"></span>' +
      '<span class="pcell pcell--thumb"><img src="' + esc(thumbSrc(p)) + '" alt="" loading="lazy"></span>' +
      '<span class="pcell pcell--name"><b>' + esc(p.name) + '</b>' + (p.badge ? ' <span class="pill">' + esc(p.badge) + '</span>' : '') +
        '<span class="psub">' + esc(p.color) + ' · ' + S.money(p.price) + '</span></span>' +
      '<span class="pcell pcell--price">' + S.money(p.price) + '</span>' +
      '<span class="pcell pcell--stock"><button class="pstock" type="button" data-stock-open="' + esc(p.id) + '" aria-expanded="' + (open ? 'true' : 'false') + '">' + (busy ? '…' : stock) + '</button></span>' +
      '<span class="pcell pcell--vis"><button class="pvis" type="button" data-vis="' + esc(p.id) + '" aria-pressed="' + (p.visible === false ? 'false' : 'true') + '">' + (p.visible === false ? 'مخفي' : 'ظاهر') + '</button></span>' +
      '<span class="pcell pcell--act"><button class="b b--sm b--secondary" type="button" data-edit="' + esc(p.id) + '">تعديل</button><button class="b b--sm b--destructive" type="button" data-del-one="' + esc(p.id) + '">حذف</button></span>' +
      (err ? '<span class="perr">' + esc(err) + '</span>' : '') +
      editor +
      '</div>';
  }

  /* the bulk bar lives outside the table, so its handlers are delegated once */
  function wireBulk() {
    document.addEventListener('click', function (e) {
      var b = e.target.closest('#bulkHide, #bulkDel, #bulkNo, #bulkClear, #bulkYes');
      if (!b) return;
      var bid = b.id;
      if (bid === 'bulkHide') { P.confirm = { kind: 'hide' }; paintProducts(); return; }
      if (bid === 'bulkDel') { P.confirm = { kind: 'del' }; paintProducts(); return; }
      if (bid === 'bulkNo') { P.confirm = null; paintProducts(); return; }
      if (bid === 'bulkClear') { P.sel = {}; P.confirm = null; paintProducts(); return; }
      var ids = selIds();
      var kind = P.confirm && P.confirm.kind;
      if (!ids.length || !kind) return;
      P.confirm = null; P.barErr = '';
      paintProducts();
      var chain = Promise.resolve();
      ids.forEach(function (id) {
        chain = chain.then(function () {
          if (kind === 'del') return Promise.resolve(S.deleteProduct(id));
          var p = S.product(id);
          if (!p) return Promise.resolve();
          return Promise.resolve(S.upsertProduct(Object.assign({}, p, { visible: false }), {
            baseVersion: p.version || 0,
            writeId: 'w-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7)
          }));
        }).catch(function (err) {
          P.barErr = 'وقف عند ' + id + ' — ' + ((err && err.message) ? err.message : 'مفيش اتصال');
        });
      });
      chain.then(function () {
        P.sel = {};
        if (P.barErr) { paintProducts(); return; }
        toast(kind === 'del' ? 'اتحذف' : 'اتخفى');
        paintProducts();
      });
    });
  }

  function viewProducts() {
    $('#view').innerHTML = [
      '<div class="panel">',
      '  <div class="panel__head"><h3>المنتجات <span class="mono" id="pcount"></span></h3>',
      '    <button class="b b--md b--primary" id="newProduct">+ منتج جديد</button></div>',
      '  <div class="ptools">',
      '    <input id="pq" type="search" placeholder="دوّر بالاسم أو اللون" aria-label="بحث في المنتجات">',
      '    <select id="pcat" aria-label="القسم"><option value="all">كل الأقسام</option><option value="hoodies">هوديز</option><option value="sets">سِتس</option><option value="tees">تيشيرتات</option><option value="pants">بناطيل</option></select>',
      '    <select id="pvis" aria-label="الظهور"><option value="all">الكل</option><option value="visible">ظاهر</option><option value="hidden">مخفي</option></select>',
      '    <select id="psort" class="ptools__sort" aria-label="ترتيب"><option value="name">الاسم</option><option value="price">السعر</option><option value="stock">المخزون</option><option value="colour">اللون</option></select>',
      '    <button class="b b--sm b--secondary" id="plow" type="button" aria-pressed="false">مخزون ٥ أو أقل</button>',
      '  </div>',
      '  <div class="pbulk" id="pbulk" hidden>',
      '    <span class="pbulk__n"><b id="pbulkn">0</b> محدد</span>',
      '    <span class="pbulk__msg" id="pbulkmsg" hidden></span>',
      '    <span class="pbulk__acts" id="pbulkacts"><button class="b b--sm b--secondary" type="button" id="bulkHide">إخفاء</button><button class="b b--sm b--destructive" type="button" id="bulkDel">حذف</button><button class="b b--sm b--quiet" type="button" id="bulkClear">إلغاء التحديد</button></span>',
      '    <span class="pbulk__acts" id="pbulkconfirm" hidden><button class="b b--sm b--secondary" type="button" id="bulkYes">أيوه، كمّل</button><button class="b b--sm b--quiet" type="button" id="bulkNo">لأ</button></span>',
      '    <span class="perr" id="pbulkerr" hidden></span>',
      '  </div>',
      '  <div class="ptable" id="plist"></div>',
      '</div>'
    ].join('');

    /* filters */
    var t = null;
    $('#pq').addEventListener('input', function (e) {
      var v = e.target.value;
      clearTimeout(t);
      t = setTimeout(function () { P.q = v; paintProducts(); }, 140);
    });
    $('#pcat').addEventListener('change', function (e) { P.cat = e.target.value; paintProducts(); });
    var ps = $('#psort');
    if (ps) ps.addEventListener('change', function (e) { P.sort = e.target.value; P.dir = 1; paintProducts(); });
    $('#pvis').addEventListener('change', function (e) { P.vis = e.target.value; paintProducts(); });
    $('#plow').addEventListener('click', function (e) {
      P.low = !P.low;
      e.currentTarget.setAttribute('aria-pressed', P.low ? 'true' : 'false');
      e.currentTarget.classList.toggle('is-on', P.low);
      paintProducts();
    });
    $('#newProduct').addEventListener('click', function () { productForm(null); });

    /* the bulk bar is wired once at document level (wireBulk), so a repaint
       of the table can never leave its buttons dead */
    if (!window.__bulkWired) { window.__bulkWired = 1; wireBulk(); }

    /* rows: one delegated handler on the container, so a repaint never loses it */
    var list = $('#plist');
    list.addEventListener('click', function (e) {
      var el;
      if ((el = e.target.closest('[data-sort]'))) {
        var k = el.getAttribute('data-sort');
        if (P.sort === k) P.dir = -P.dir; else { P.sort = k; P.dir = 1; }
        paintProducts(); return;
      }
      if (e.target.id === 'selAll') {
        var all = e.target.checked;
        P.sel = {};
        if (all) prodRows().forEach(function (p) { P.sel[p.id] = true; });
        paintProducts(); return;
      }
      if ((el = e.target.closest('[data-edit]'))) { productForm(el.getAttribute('data-edit')); return; }
      if ((el = e.target.closest('[data-del-one]'))) {
        var id = el.getAttribute('data-del-one');
        var p = S.product(id);
        openDrawer('حذف ' + (p ? p.name : 'منتج'), [
          '<p style="font-size:13px;line-height:1.9;margin:0 0 14px">هيتحذف المنتج وصوره. مش هينفع ترجع.</p>',
          '<div class="form-actions"><button class="b b--md b--destructive" id="delYes" type="button">أيوه، احذف</button><button class="b b--md b--secondary" type="button" data-close-drawer>لأ</button></div>'
        ].join(''));
        $('#delYes').addEventListener('click', function () {
          var b = $('#delYes'); busyBtn(b, true, 'بيتحذف…', 'أيوه، احذف');
          Promise.resolve(S.deleteProduct(id)).then(function () {
            closeDrawer(); toast('اتحذف'); paintProducts();
          }).catch(function (err) {
            busyBtn(b, false, 'بيتحذف…', 'أيوه، احذف');
            toast('الحذف فشل — ' + ((err && err.message) || 'جرب تاني'));
          });
        });
        return;
      }
      if ((el = e.target.closest('[data-vis]'))) {
        var pv = S.product(el.getAttribute('data-vis'));
        if (pv) writeProduct(pv, { visible: pv.visible === false }, pv.visible === false ? 'ظهر في الموقع' : 'اتخفى');
        return;
      }
      if ((el = e.target.closest('[data-stock-open]'))) {
        var sid = el.getAttribute('data-stock-open');
        P.open = P.open === sid ? null : sid;
        paintProducts(); return;
      }
      if (e.target.closest('[data-size-cancel]')) { P.open = null; paintProducts(); return; }
      if ((el = e.target.closest('[data-size-save]'))) {
        var sp = S.product(el.getAttribute('data-size-save'));
        var row = el.closest('[data-prow]');
        if (!sp || !row) return;
        var sizes = {};
        S.SIZES.forEach(function (s) { sizes[s] = 0; });
        row.querySelectorAll('[data-size]').forEach(function (inp) {
          sizes[inp.getAttribute('data-size')] = Math.max(0, Math.floor(Number(inp.value) || 0));
        });
        writeProduct(sp, { sizes: sizes }, 'اتحفظ المخزون');
        return;
      }
    });
    list.addEventListener('click', function (e) {
      if (e.target.closest('button, input, select, label, a')) return;
      var rw = e.target.closest('[data-prow]');
      if (rw) productForm(rw.getAttribute('data-prow'));
    }, true);
    list.addEventListener('change', function (e) {
      var cb = e.target.closest('[data-sel]');
      if (!cb) return;
      P.sel[cb.getAttribute('data-sel')] = cb.checked;
      paintBulk();
    });
    list.addEventListener('keydown', function (e) {
      if (e.key !== 'Enter') return;
      var inp = e.target.closest('[data-size]');
      if (!inp) return;
      e.preventDefault();
      var save = inp.closest('[data-prow]').querySelector('[data-size-save]');
      if (save) save.click();
    });

    paintProducts();
  }

  /* ================= stock: the same numbers, size by size ================= */

  var ST = { low: false, changed: {} };

  function viewStock() {
    var all = S.products({ includeHidden: true });
    var list = all.filter(function (p) { return !ST.low || S.stockOf(p) <= 5; });
    list.sort(function (a, b) { return S.stockOf(a) - S.stockOf(b); });
    var units = all.reduce(function (a, p) { return a + S.stockOf(p); }, 0);

    $('#view').innerHTML = [
      '<div class="panel">',
      '  <div class="panel__head"><h3>المخزون <span class="mono">' + units + ' قطعة</span></h3>',
      '    <button class="b b--sm b--secondary" id="stockLow" type="button" aria-pressed="false">قرب يخلص بس</button></div>',
      '  <div class="ptable ptable--stock" id="slist">',
      list.length ? '<div class="phead"><span class="pcell pcell--thumb"></span><span class="pcell pcell--name">المنتج</span>' +
        S.SIZES.map(function (s) { return '<span class="pcell pcell--size">' + s + '</span>'; }).join('') +
        '<span class="pcell pcell--total">الإجمالي</span><span class="pcell pcell--act"></span></div>' +
        list.map(function (p) {
          return '<div class="prow prow--stock" data-srow="' + esc(p.id) + '">' +
            '<span class="pcell pcell--thumb"><img src="' + esc(thumbSrc(p)) + '" alt="" loading="lazy"></span>' +
            '<span class="pcell pcell--name"><b>' + esc(p.name) + '</b><span class="psub">' + esc(p.color) + (p.visible === false ? ' · مخفي' : '') + '</span></span>' +
            S.SIZES.map(function (s) {
              return '<span class="pcell pcell--size"><input type="number" min="0" step="1" inputmode="numeric" data-srow-size="' + s + '" value="' + ((p.sizes && p.sizes[s]) || 0) + '" aria-label="' + esc(p.name + ' ' + s) + '"></span>';
            }).join('') +
            '<span class="pcell pcell--total">' + S.stockOf(p) + '</span>' +
            '<span class="pcell pcell--act"><button class="b b--sm b--secondary" type="button" data-srow-save="' + esc(p.id) + '" disabled>حفظ</button></span>' +
            '</div>';
        }).join('')
        : '<div class="empty"><b>' + (ST.low ? 'مفيش حاجة قرب تخلص' : 'مفيش منتجات لسه') + '</b><span>' + (ST.low ? 'كل المقاسات فوق ٥.' : 'أضف منتج الأول.') + '</span><a class="b b--md b--primary" href="#products">المنتجات</a></div>',
      '  </div>',
      '</div>'
    ].join('');

    var low = $('#stockLow');
    if (low) {
      low.setAttribute('aria-pressed', ST.low ? 'true' : 'false');
      low.classList.toggle('is-on', ST.low);
      low.addEventListener('click', function () { ST.low = !ST.low; viewStock(); });
    }

    var host = $('#slist');
    if (!host) return;
    host.addEventListener('input', function (e) {
      var inp = e.target.closest('[data-srow-size]');
      if (!inp) return;
      var row = inp.closest('[data-srow]');
      var save = row.querySelector('[data-srow-save]');
      if (save) save.disabled = false;
      var total = 0;
      row.querySelectorAll('[data-srow-size]').forEach(function (i) { total += Math.max(0, Math.floor(Number(i.value) || 0)); });
      row.querySelector('.pcell--total').textContent = total;
    });
    host.addEventListener('click', function (e) {
      var btn = e.target.closest('[data-srow-save]');
      if (!btn) return;
      var p = S.product(btn.getAttribute('data-srow-save'));
      var row = btn.closest('[data-srow]');
      if (!p || !row) return;
      var sizes = {};
      S.SIZES.forEach(function (s) { sizes[s] = 0; });
      row.querySelectorAll('[data-srow-size]').forEach(function (i) {
        sizes[i.getAttribute('data-srow-size')] = Math.max(0, Math.floor(Number(i.value) || 0));
      });
      busyBtn(btn, true, 'بيتحفظ…', 'حفظ');
      var writeId = 'w-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
      Promise.resolve(S.upsertProduct(Object.assign({}, p, { sizes: sizes }), { baseVersion: p.version || 0, writeId: writeId }))
        .then(function () { toast('اتحفظ المخزون'); viewStock(); })
        .catch(function (err) {
          busyBtn(btn, false, 'بيتحفظ…', 'حفظ');
          if (err && err.conflict) { conflictSheet(err.conflict, writeId, Object.assign({}, p, { sizes: sizes })); return; }
          var line = row.querySelector('.perr');
          if (!line) { line = document.createElement('span'); line.className = 'perr'; row.appendChild(line); }
          line.textContent = 'متحفظش — ' + ((err && err.message) ? err.message : 'مفيش اتصال بالسيرفر');
        });
    });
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
      '  <button class="b b--md b--primary" type="submit">حفظ المنتج</button>',
      '  <button class="b b--md b--secondary" type="button" data-close-drawer>إلغاء</button>',
      id ? '  <button class="b b--sm b--destructive" type="button" id="delFromForm" style="margin-inline-start:auto">حذف المنتج</button>' : '',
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

    var delBtn = $('#delFromForm');
    if (delBtn) delBtn.addEventListener('click', function () {
      busyBtn(delBtn, true, 'بيتحذف…', 'حذف المنتج');
      Promise.resolve(S.deleteProduct(p.id)).then(function () {
        closeDrawer(); toast('اتحذف'); if ($('#plist')) paintProducts(); else render();
      }).catch(function (err) {
        busyBtn(delBtn, false, 'بيتحذف…', 'حذف المنتج');
        toast('الحذف فشل — ' + ((err && err.message) || 'جرب تاني'));
      });
    });

    var saveBtn = $('#productForm').querySelector('button[type="submit"]');
    var saveLabel = saveBtn ? saveBtn.textContent : '';
    function saving(on) {
      if (!saveBtn) return;
      busyBtn(saveBtn, on, 'بيتحفظ…', saveLabel);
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
      '  <button class="b b--md b--primary" id="keepMine" type="button">احفظ نسختي</button>',
      '  <button class="b b--md b--secondary" id="takeTheirs" type="button">خد نسختهم</button>',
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
        busyBtn(btn, false, 'بيتحفظ…', 'احفظ نسختي');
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
            '<td class="c-actions"><a class="b b--sm b--secondary" href="https://wa.me/2' + esc(c.phone.replace(/^0/, '')) + '" target="_blank" rel="noopener">واتساب</a></td></tr>';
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
      '<div class="panel"><div class="panel__head"><h3>نصوص الموقع</h3><button class="b b--md b--primary" id="saveContent">حفظ</button></div>',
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

  /* ---------- the shop's own database ----------
     Empty means local: everything lives in this browser and nothing leaves
     the device. Filled means the shop reads and writes its own Supabase. */
  function dbReady() {
    var db = S.data().settings.db || {};
    return !!(db.url && db.anonKey);
  }

  function dbLineText() {
    var db = S.data().settings.db || {};
    if (!db.url || !db.anonKey) return 'مش متوصلة: مفيش رابط ولا مفتاح، والموقع شغال على الجهاز ده.';
    if (db.lastTest === 'ok') return 'متوصلة: آخر اختبار نجح.';
    if (db.lastTest === 'fail') return 'الرابط أو المفتاح مش مظبوط: آخر اختبار فشل.';
    return 'الرابط والمفتاح محفوظين، لسه ماتجربوش.';
  }

  function dbApi(path, opts) {
    var db = S.data().settings.db || {};
    opts = opts || {};
    var headers = { apikey: db.anonKey, 'Content-Type': 'application/json' };
    headers.Authorization = 'Bearer ' + db.anonKey;
    if (opts.prefer) headers.Prefer = opts.prefer;
    var init = { method: opts.method || 'GET', headers: headers };
    if (opts.body !== undefined) init.body = JSON.stringify(opts.body);
    return fetch(String(db.url).replace(/\/+$/, '') + '/rest/v1' + path, init).then(function (r) {
      if (!r.ok) return r.text().then(function (t) { throw new Error(r.status + ' ' + t.slice(0, 160)); });
      return r.status === 204 ? null : r.json();
    });
  }

  function wireDatabase() {
    var save = $('#dbSave'), test = $('#dbTest'), push = $('#dbPush');
    if (!save) return;
    function readFields() {
      return { url: ($('#dbUrl').value || '').trim(), anonKey: ($('#dbKey').value || '').trim() };
    }
    function persist(patch) {
      var d = S.data();
      d.settings.db = Object.assign({}, d.settings.db || {}, readFields(), patch || {});
      S.save(d);
      $('#dbPill').textContent = dbReady() ? 'متوصلة' : 'مش متوصلة';
      $('#dbLine').textContent = dbLineText();
    }
    save.addEventListener('click', function () {
      persist({});
      toast('اتحفظ');
    });
    test.addEventListener('click', function () {
      var f = readFields();
      if (!f.url || !f.anonKey) { persist({ lastTest: '' }); toast('حط الرابط والمفتاح الأول'); return; }
      persist({ lastTest: 'testing' });
      $('#dbLine').textContent = 'بنجرب...';
      dbApi('/products?select=id&limit=1').then(function () {
        persist({ lastTest: 'ok' });
        toast('متوصلة');
      }).catch(function (e) {
        persist({ lastTest: 'fail' });
        $('#dbLine').textContent = 'الرابط أو المفتاح مش مظبوط: ' + (e && e.message ? e.message.slice(0, 90) : 'مفيش رد');
      });
    });
    push.addEventListener('click', function () {
      if (!dbReady()) { toast('حط الرابط والمفتاح الأول'); return; }
      var d = S.data();
      var counts = { products: (d.products || []).length, orders: (d.orders || []).length, customers: (d.customers || []).length };
      openDrawer('ارفع بيانات الجهاز', [
        '<p style="font-size:13.5px;line-height:1.8;margin-top:0">هيترفع من الجهاز ده:</p>',
        '<div class="order-line"><span>منتجات</span><b>' + counts.products + '</b></div>',
        '<div class="order-line"><span>أوردرات</span><b>' + counts.orders + '</b></div>',
        '<div class="order-line"><span>عملاء</span><b>' + counts.customers + '</b></div>',
        '<p style="font-size:13px;color:#6f6d68">اللي موجود على قاعدة البيانات هيتكتب فوقه. البيانات على الجهاز مش هتتمسح.</p>',
        '<p id="pushLine" style="font-size:13px;color:#8c2b2b;display:none"></p>',
        '<div class="sheet-actions"><button class="b b--md b--primary" id="pushYes">ارفع ' + (counts.products + counts.orders) + ' صف</button>' +
        '<button class="b b--md b--secondary" id="pushNo">إلغاء</button></div>'
      ].join(''));
      $('#pushNo').addEventListener('click', closeDrawer);
      $('#pushYes').addEventListener('click', function () {
        var btn = $('#pushYes');
        btn.disabled = true;
        btn.textContent = 'بنرفع...';
        var line = $('#pushLine');
        var rows = (d.products || []).map(function (p) {
          return {
            id: p.id, name: p.name, name_ar: p.nameAr || null, color: p.color || null, color_ar: p.colorAr || null,
            price: Number(p.price) || 0, compare_at: Number(p.compareAt) || 0, category: p.category || null,
            drop_name: p.drop || null, badge: p.badge || null, variant: p.variant || null,
            featured: !!p.featured, visible: p.visible !== false, sizes: p.sizes || {},
            description: p.desc || null, description_ar: p.descAr || null, sort: Number(p.sort) || 0
          };
        });
        var chain = Promise.resolve();
        if (rows.length) {
          chain = chain.then(function () {
            return dbApi('/products?on_conflict=id', { method: 'POST', body: rows, prefer: 'resolution=merge-duplicates' });
          });
        }
        chain = chain.then(function () {
          return dbApi('/shop_state?on_conflict=id', {
            method: 'POST', prefer: 'resolution=merge-duplicates',
            body: [{ id: 'default', data: { settings: d.settings, content: d.content, orders: d.orders, customers: d.customers } }]
          });
        });
        chain.then(function () {
          closeDrawer();
          toast('اترفع');
        }).catch(function (e) {
          line.style.display = 'block';
          line.textContent = 'وقف الرفع: ' + (e && e.message ? e.message.slice(0, 120) : 'مفيش اتصال');
          btn.disabled = false;
          btn.textContent = 'جرب تاني';
        });
      });
    });
  }

  function viewSettings() {
    var s = S.data().settings;
    $('#view').innerHTML = [
      '<div class="panel"><div class="panel__head"><h3>بيانات المحل</h3><button class="b b--md b--primary" id="saveSettings">حفظ</button></div>',
      '<form id="settingsForm" class="form-grid">',
      '  <div class="f"><label>اسم المتجر</label><input name="storeName" value="' + esc(s.storeName) + '"></div>',
      '  <div class="f"><label>رقم الواتساب (دولي)</label><input name="whatsapp" value="' + esc(s.whatsapp) + '" placeholder="+2010..."></div>',
      '  <div class="f"><label>الرقم كما يظهر</label><input name="whatsappDisplay" value="' + esc(s.whatsappDisplay) + '"></div>',
      '  <div class="f"><label>إنستجرام</label><input name="instagram" value="' + esc(s.instagram) + '"></div>',
      '  <div class="f"><label>سعر الشحن (جنيه)</label><input name="shipping" type="number" min="0" step="1" value="' + (s.shipping || 0) + '"></div>',
      '  <div class="f"><label>شحن مجاني فوق (جنيه)</label><input name="freeShippingOver" type="number" min="0" step="1" value="' + (s.freeShippingOver || 0) + '"></div>',
      '</form></div>',

      /* Payment: the shop fills this in itself. Nothing is defaulted, nothing
         is invented, and an empty field means that method is not offered to a
         customer at all. */
      '<div class="panel"><div class="panel__head"><h3>الدفع</h3><button class="b b--md b--primary" id="savePayment">حفظ</button></div>',
      '<form id="paymentForm" class="form-grid">',
      '  <div class="f"><label>إنستا باي — يوزر أو رقم</label><input name="instapayHandle" value="' + esc(s.instapayHandle || '') + '" autocomplete="off"></div>',
      '  <div class="f"><label>لينك إنستا باي (اختياري)</label><input name="instapayLink" value="' + esc(s.instapayLink || '') + '" spellcheck="false" autocomplete="off"></div>',
      '  <div class="f"><label>فودافون كاش — رقم</label><input name="vodafoneNumber" value="' + esc(s.vodafoneNumber || '') + '" inputmode="tel" autocomplete="off"></div>',
      '  <div class="f"><label>تعليمات للعميل (سطر واحد، اختياري)</label><input name="paymentNote" value="' + esc(s.paymentNote || '') + '" autocomplete="off"></div>',
      '  <div class="f f--full"><p style="font-size:12.5px;color:#6f6d68;margin:0;line-height:1.7">الطريقة اللي من غير بيانات مش هتظهر للعميل في الـ checkout.</p></div>',
      '</form></div>',

      '<div class="panel"><div class="panel__head"><h3>كلمة سر الإدارة</h3></div>',
      '<form id="passForm" class="form-grid">',
      '  <div class="f"><label>كلمة السر الحالية</label><input name="old" type="password" required></div>',
      '  <div class="f"><label>كلمة السر الجديدة</label><input name="new" type="password" required minlength="6"></div>',
      '  <div class="f f--full"><button class="b b--md b--primary" type="submit">تغيير كلمة السر</button></div>',
      '</form></div>',
      '<div class="panel"><div class="panel__head"><h3>قاعدة بيانات المحل</h3><span class="pill" id="dbPill">' + (dbReady() ? 'متوصلة' : 'مش متوصلة') + '</span></div>',
      '<p style="font-size:13px;color:#6f6d68;margin-top:0">سيبها فاضية والموقع هيشتغل على الجهاز ده لوحده. لما يبقى عندك مشروع Supabase، حط الرابط والمفتاح العام هنا. الأوردرات اللي على الجهاز ده مش هتظهر على جهاز تاني غير لما تتوصل قاعدة البيانات.</p>',
      '<div class="form-grid">',
      '  <div class="f f--full"><label>الرابط (Project URL)</label><input id="dbUrl" value="' + esc((s.db && s.db.url) || '') + '" placeholder="https://xxxx.supabase.co" spellcheck="false"></div>',
      '  <div class="f f--full"><label>المفتاح العام (anon key)</label><input id="dbKey" value="' + esc((s.db && s.db.anonKey) || '') + '" placeholder="eyJhbGciOi..." spellcheck="false"></div>',
      '  <div class="f f--full" style="display:flex;gap:8px;flex-wrap:wrap;align-items:center">',
      '    <button class="b b--md b--primary" id="dbSave" type="button">حفظ</button>',
      '    <button class="b b--md b--secondary" id="dbTest" type="button">اختبار الاتصال</button>',
      '    <button class="b b--md b--secondary" id="dbPush" type="button">ارفع بيانات الجهاز</button>',
      '  </div>',
      '</div>',
      '<p id="dbLine" style="font-size:13px;margin:8px 0 0;color:#6f6d68">' + dbLineText() + '</p>',
      '</div>',
      '<div class="panel"><div class="panel__head"><h3>منطقة خطر</h3></div>',
      '<p style="font-size:13px;color:#6f6d68;margin-top:0">إرجاع المتجر لحالته الأولى: المنتجات والأوردرات والعملاء هيتمسحوا ويرجعوا بيانات البداية.</p>',
      '<button class="b b--sm b--destructive" id="resetStore">مسح كل البيانات وإرجاع البداية</button></div>'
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

    $('#savePayment').addEventListener('click', function () {
      var fd = new FormData($('#paymentForm'));
      var d = S.data();
      ['instapayHandle', 'instapayLink', 'vodafoneNumber', 'paymentNote'].forEach(function (k) {
        d.settings[k] = String(fd.get(k) || '').trim();
      });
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

    wireDatabase();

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
      '<div class="panel"><div class="panel__head"><h3>نسخة احتياطية</h3><button class="b b--md b--primary" id="exportBtn">تنزيل نسخة (JSON)</button></div>',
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
