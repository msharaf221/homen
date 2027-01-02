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

  /* Egyptian numbers arrive as 01…, +20…, 0020… or with spaces/dashes.
     wa.me needs bare international digits, and the customer link must go to
     the customer — S.waLink() is the shop's own number. */
  function normPhone(raw) {
    var d = String(raw || '').replace(/[^\d]/g, '');
    if (d.indexOf('0020') === 0) d = d.slice(2);
    if (d.length === 11 && d.charAt(0) === '0') d = '20' + d.slice(1);
    if (d.length === 10 && d.charAt(0) === '1') d = '20' + d;
    return d;
  }
  function waCustomer(phone, text) {
    var n = normPhone(phone);
    return n ? 'https://wa.me/' + n + (text ? '?text=' + encodeURIComponent(text) : '') : '#';
  }
  function codDue(o) { return o.payment === 'cod' && o.status !== 'delivered' && o.status !== 'cancelled'; }
  function orderWaText(o) {
    return 'أهلاً ' + o.customer.name + '، معاك HOMEN بخصوص أوردر ' + o.no +
      ' — الإجمالي ' + S.money(o.total) + (codDue(o) ? ' (كاش عند الاستلام)' : '') + '.';
  }

  var drawerCtl = null;
  function openDrawer(title, html) {
    if (drawerCtl) drawerCtl.abort();
    drawerCtl = window.AbortController ? new AbortController() : null;
    $('#drawerTitle').textContent = title;
    $('#drawerBody').innerHTML = html;
    $('#drawer').classList.add('is-open');
  }

  function closeDrawer() { if (drawerCtl) drawerCtl.abort(); $('#drawer').classList.remove('is-open'); }

  /* ---------- auth ----------
     The login screen is built here, never in the HTML, so a deployed page
     can never show a form that does not belong to its mode:
       1. backend configured  -> owner email + password (D1)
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
        '<p class="login__note">اللوحة الحقيقية على الدومين الحي.</p>' +
        '<button type="button" id="demoEnter">افتح اللوحة التجريبية</button>';
      $('#demoEnter').addEventListener('click', function () {
        sessionStorage.setItem('homen.demo', '1');
        showApp();
      });
      return;
    }
    if (mode === 'remote') {
      S.setupStatus().then(function (st) {
        if (st && st.needed) buildSetup(form);
      });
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
    var firstRun = !S.data().settings.adminPassHash || S.data().settings.adminPassHash === 'PLACEHOLDER';
    form.innerHTML = KICK +
      '<p>' + (firstRun ? 'أول تشغيل محلي — اختر كلمة سر للوحة (6 حروف على الأقل). مفيش كلمة سر افتراضية.' : 'لوحة الإدارة — دخول بكلمة السر') + '</p>' +
      '<div class="login__err" id="loginErr"></div>' +
      '<input type="password" id="loginPass" placeholder="كلمة السر" autocomplete="current-password" required>' +
      '<button type="submit">دخول</button>';
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var v = $('#loginPass').value;
      if (firstRun && v.length < 6) { $('#loginErr').textContent = 'كلمة السر 6 حروف على الأقل'; return; }
      S.hash(v).then(function (h) {
        if (firstRun) {
          var d = S.data(); d.settings.adminPassHash = h; S.save(d);
        }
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


  /* First run on D1: no admin yet. The owner sets email + password once,
     guarded by the one-time SETUP_TOKEN the deployer put in Pages env. */
  function buildSetup(form) {
    form.innerHTML = KICK +
      '<p>أول تشغيل — اختر بريد وكلمة سر صاحب المتجر (10 حروف على الأقل)</p>' +
      '<div class="login__err" id="loginErr"></div>' +
      '<input type="email" id="loginEmail" placeholder="البريد الإلكتروني" autocomplete="username" required>' +
      '<input type="password" id="loginPass" placeholder="كلمة السر الجديدة" autocomplete="new-password" required>' +
      '<input type="password" id="setupToken" placeholder="كود الإعداد لمرة واحدة" autocomplete="off" required>' +
      '<button type="submit">إنشاء الحساب والدخول</button>';
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var email = ($('#loginEmail').value || '').trim();
      var pass = $('#loginPass').value;
      $('#loginErr').textContent = '';
      S.setupAdmin(email, pass, $('#setupToken').value).then(function () {
        return S.signIn(email, pass);
      }).then(function () {
        sessionStorage.setItem('homen.sb.on', '1');
        S.load().then(showApp);
      }).catch(function (err) {
        $('#loginErr').textContent = 'الإعداد فشل — ' + ((err && err.message) || 'اتأكد من كود الإعداد وكلمة السر');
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

  function render() {
    var v = (location.hash || '#overview').replace('#', ''); if (v === 'media') v = 'content';
    if (!['overview', 'orders', 'products', 'stock', 'customers', 'content', 'settings', 'backup', 'more'].includes(v)) v = 'overview';
    currentView = v;
    $$('.side a[data-nav]').forEach(function (a) { a.classList.toggle('is-on', a.getAttribute('data-nav') === v); });
    /* the phone bar has five destinations; content, settings and backup live
       inside المزيد, so the bar keeps that tab lit while you are in them */
    var tabOf = { overview: 'overview', orders: 'orders', products: 'products', stock: 'stock', settings: 'more', customers: 'more', content: 'more', backup: 'more', more: 'more' };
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
    var tabBadge = $('#tabbar [data-tab="orders"] span');
    if (tabBadge) tabBadge.textContent = st.newOrders ? 'الأوردرات (' + st.newOrders + ')' : 'الأوردرات';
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

  var CHANNELS = [['site','الموقع'],['facebook','فيسبوك'],['instagram','إنستجرام'],['tiktok','تيك توك'],['whatsapp','واتساب'],['manual','يدوي / تليفون']];
  function channelLabel(k){ var c=CHANNELS.filter(function(x){return x[0]===k;})[0]; return c?c[1]:(k||'الموقع'); }
  function downloadCsv(name, rows){
    var csv='\ufeff'+rows.map(function(r){return r.map(function(v){return '"'+String(v==null?'':v).replace(/"/g,'""')+'"';}).join(',');}).join('\n');
    var a=document.createElement('a'); a.href=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'})); a.download=name; a.click(); setTimeout(function(){URL.revokeObjectURL(a.href);},500);
  }
  function exportOrders(list){
    downloadCsv('homen-orders.csv',[['رقم','التاريخ','العميل','الموبايل','المحافظة','العنوان','المصدر','الدفع','الحالة','القطع','الشحن','الإجمالي']].concat((list||S.data().orders).map(function(o){return [o.no,o.createdAt,o.customer.name,o.customer.phone,o.customer.governorate,o.customer.address,channelLabel(o.source||'site'),PAY[o.payment]||o.payment,(STATUS[o.status]||{}).label||o.status,o.items.reduce(function(a,l){return a+l.qty;},0),o.shipping,o.total];})));
  }
  function exportProducts(){
    downloadCsv('homen-products.csv',[['المنتج','اللون','القسم','السعر','المخزون','ظاهر']].concat(S.products({includeHidden:true}).map(function(p){return [p.name,p.color,p.category,p.price,S.stockOf(p),p.visible===false?'مخفي':'ظاهر'];})));
  }
  function exportCustomers(){
    downloadCsv('homen-customers.csv',[['الاسم','الموبايل','أوردرات','إجمالي','آخر أوردر']].concat(S.data().customers.map(function(c){return [c.name,c.phone,c.orders,c.spent,c.last];})));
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

  function kpiRow2(st) {
    var d = S.data();
    var cod = d.orders.filter(codDue);
    var codSum = cod.reduce(function (a, o) { return a + o.total; }, 0);
    var now = Date.now(), wk = 7 * 864e5;
    var rev = function (from, to) {
      return d.orders.filter(function (o) {
        var t = new Date(o.createdAt).getTime();
        return o.status !== 'cancelled' && t >= from && t < to;
      }).reduce(function (a, o) { return a + o.total; }, 0);
    };
    var cur = rev(now - wk, now + 1), prev = rev(now - 2 * wk, now - wk);
    var delta = prev ? Math.round(((cur - prev) / prev) * 100) : null;
    var repeat = d.customers.filter(function (c) { return c.orders > 1; }).length;
    var units = S.products({ includeHidden: true }).reduce(function (a, p) { return a + S.stockOf(p); }, 0);
    return '<div class="kpis kpis--2">' +
      '<div class="kpi"><div class="kpi__label">متوسط الأوردر</div><div class="kpi__value">' + fig(st.aov, S.moneyShort) + '</div><div class="kpi__sub">AOV</div></div>' +
      '<div class="kpi"><div class="kpi__label">كاش للتحصيل</div><div class="kpi__value">' + fig(codSum, S.moneyShort) + '</div><div class="kpi__sub">' + cod.length + ' أوردر COD لسه ما اتسلمش</div></div>' +
      '<div class="kpi"><div class="kpi__label">مبيعات ٧ أيام</div><div class="kpi__value">' + fig(cur, S.moneyShort) + '</div><div class="kpi__sub">' + (delta === null ? 'مفيش أسبوع قبلها للمقارنة' : (delta >= 0 ? '▲ ' : '▼ ') + Math.abs(delta) + '% عن اللي قبلها') + '</div></div>' +
      '<div class="kpi"><div class="kpi__label">عملاء بيكرروا</div><div class="kpi__value">' + fig(repeat) + '</div><div class="kpi__sub">من ' + st.customers + ' عميل · المخزون ' + units + ' قطعة</div></div>' +
      '</div>';
  }

  var A = { days: 7, channel: 'all', metric: 'sales' };
  function viewOverview() {
    var st = S.stats(), rows = decisionRows(st), d = S.data();
    var now = Date.now(), span = A.days * 864e5;
    var inPeriod = function(o, from, to){ var t=new Date(o.createdAt).getTime(); return o.status!=='cancelled' && t>=from && t<to && (A.channel==='all' || (o.source||'site')===A.channel); };
    var cur = d.orders.filter(function(o){return inPeriod(o, now-span, now+1);});
    var prev = d.orders.filter(function(o){return inPeriod(o, now-2*span, now-span);});
    var sales = cur.reduce(function(a,o){return a+o.total;},0), prevSales = prev.reduce(function(a,o){return a+o.total;},0);
    var delta = function(a,b){ return b ? Math.round(((a-b)/b)*100) : null; };
    var series=[]; for(var i=A.days-1;i>=0;i--){ var dt=new Date(); dt.setDate(dt.getDate()-i); var key=dt.toISOString().slice(0,10);
      var dayOrders=cur.filter(function(o){return (o.createdAt||'').slice(0,10)===key;});
      var ds=dayOrders.reduce(function(a,o){return a+o.total;},0); series.push({day:key, sales:ds, orders:dayOrders.length, units:dayOrders.reduce(function(a,o){return a+o.items.reduce(function(x,l){return x+l.qty;},0);},0), aov:dayOrders.length?Math.round(ds/dayOrders.length):0}); }
    var vals=series.map(function(x){return x[A.metric]||0;}), max=Math.max.apply(null, vals.concat([1]));
    var pts=series.map(function(x,i){ return (i/(Math.max(series.length-1,1))*100)+','+(92-((x[A.metric]||0)/max)*82); }).join(' ');
    var channels=CHANNELS; var units=cur.reduce(function(a,o){return a+o.items.reduce(function(x,l){return x+l.qty;},0);},0); var prevUnits=prev.reduce(function(a,o){return a+o.items.reduce(function(x,l){return x+l.qty;},0);},0); var aov=cur.length?Math.round(sales/cur.length):0; var prevAov=prev.length?Math.round(prevSales/prev.length):0; var buyers={}; cur.forEach(function(o){buyers[o.customer.phone]=1;}); var buyerN=Object.keys(buyers).length;
    var prodMap={}; cur.forEach(function(o){(o.items||[]).forEach(function(l){var k=l.name||l.id; prodMap[k]=prodMap[k]||{name:k,qty:0,rev:0}; prodMap[k].qty+=l.qty||0; prodMap[k].rev+=l.lineTotal||0;});});
    var top=Object.values(prodMap).sort(function(a,b){return b.rev-a.rev;}).slice(0,5);
    var metricTab=function(k,label,val,sub){return '<button class="vkpi'+(A.metric===k?' is-on':'')+'" data-metric="'+k+'"><span>'+label+'</span><b>'+val+'</b><small>'+sub+'</small></button>';};
    $('#view').innerHTML =
      '<div class="vhead"><div><h3>أهلًا بيك في HOMEN</h3><p>صورة سريعة عن أداء متجرك في الفترة المختارة</p></div><div class="vactions"><a class="b b--secondary" href="../index.html" target="_blank" rel="noopener">زيارة المتجر ↗</a><a class="b b--primary" href="#products">+ إضافة منتج</a></div></div>'+
      (rows.length?'<div class="panel vattention"><div class="panel__head"><h3>يحتاج انتباهك</h3><span class="pill">'+rows.length+'</span></div>'+rows.map(function(r){return '<div class="drow"><div class="drow__text">'+(r.n?'<b>'+r.n+'</b> ':'')+r.text+'</div><a class="b b--sm b--secondary" href="'+r.href+'"'+(r.act?' data-open-hidden="1"':'')+'>'+r.cta+'</a></div>';}).join('')+'</div>':'')+
      '<div class="panel vanalytics"><div class="vanalytics__head"><div><span class="vanalytics__kick">HOMEN ANALYTICS</span><h3>تحليلات المتجر</h3><p>أرقام حقيقية من الأوردرات المسجلة بس</p></div><button class="b b--sm vanalytics__export" id="aExport" type="button">تصدير الفترة CSV</button></div><div class="vfilters"><select id="aDays"><option value="1">النهاردة</option><option value="7">آخر ٧ أيام</option><option value="30">آخر ٣٠ يوم</option><option value="90">آخر ٩٠ يوم</option></select><select id="aChannel"><option value="all">كل القنوات</option>'+channels.map(function(c){return '<option value="'+c[0]+'">'+c[1]+'</option>';}).join('')+'</select><span class="mono">مقارنة بالفترة السابقة</span></div>'+
      '<div class="vkpis">'+metricTab('sales','المبيعات',fig(sales,S.moneyShort),(delta(sales,prevSales)===null?'مفيش فترة سابقة':delta(sales,prevSales)+'% عن الفترة السابقة'))+metricTab('orders','الطلبات',fig(cur.length),buyerN+' عميل في الفترة')+metricTab('units','قطع مباعة',fig(units),(delta(units,prevUnits)===null?'مفيش فترة سابقة':delta(units,prevUnits)+'% عن الفترة السابقة'))+metricTab('aov','متوسط الأوردر',fig(aov,S.moneyShort),(delta(aov,prevAov)===null?'مفيش فترة سابقة':delta(aov,prevAov)+'% عن الفترة السابقة'))+'</div>'+
      '<div class="vchart"><svg viewBox="0 0 100 100" preserveAspectRatio="none"><defs><linearGradient id="vgrad" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#8b5cf6"/><stop offset=".55" stop-color="#ec4899"/><stop offset="1" stop-color="#f59e0b"/></linearGradient><linearGradient id="vfill" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#8b5cf6" stop-opacity=".45"/><stop offset="1" stop-color="#8b5cf6" stop-opacity="0"/></linearGradient></defs><polygon points="0,100 '+pts+' 100,100" fill="url(#vfill)"/><polyline points="'+pts+'" fill="none" stroke="url(#vgrad)" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round" vector-effect="non-scaling-stroke"/></svg><div class="vchart__labels"><span>'+series[0].day+'</span><span>'+series[series.length-1].day+'</span></div></div></div>'+
      '<div class="vgrid"><div class="panel"><div class="panel__head"><h3>أداء القنوات</h3></div><div class="vchannels">'+channels.map(function(c){var os=cur.filter(function(o){return (o.source||'site')===c[0];});var rev=os.reduce(function(a,o){return a+o.total;},0);var pct=sales?Math.round(rev/sales*100):0;return '<div class="vchannel"><b>'+c[1]+'</b><span>'+os.length+' طلب · '+pct+'%</span><i><b style="width:'+pct+'%"></b></i><strong>'+fig(rev,S.moneyShort)+'</strong></div>';}).join('')+'</div></div>'+
      '<div class="panel"><div class="panel__head"><h3>تقرير المنتجات</h3><a class="b b--sm b--secondary" href="#products">المنتجات</a></div>'+(top.length?'<table class="table"><thead><tr><th>المنتج</th><th>القطع</th><th>المبيعات</th></tr></thead><tbody>'+top.map(function(x){return '<tr><td>'+esc(x.name)+'</td><td>'+x.qty+'</td><td>'+S.money(x.rev)+'</td></tr>';}).join('')+'</tbody></table>':'<div class="empty"><b>مفيش مبيعات في الفترة دي</b></div>')+'</div></div>'+
      '<div class="vgrid"><div class="panel"><div class="panel__head"><h3>حالة الطلبات</h3></div><div class="vfunnel">'+Object.keys(STATUS).map(function(k){var n=cur.filter(function(o){return o.status===k;}).length;var pct=cur.length?Math.round(n/cur.length*100):0;return '<div class="vfunnel__row"><span>'+STATUS[k].label+'</span><i><b style="width:'+pct+'%"></b></i><strong>'+n+'</strong></div>';}).join('')+'</div></div>'+
      '<div class="panel"><div class="panel__head"><h3>روابط تتبع القنوات</h3></div><p class="vnote">استخدم الرابط ده في إعلان أو بوست القناة، وأي أوردر ييجي منه هيتسجل بمصدره تلقائيًا.</p><div class="vlinks">'+channels.filter(function(c){return c[0]!=='manual';}).map(function(c){var url=location.origin+'/?utm_source='+c[0]+'&utm_medium=shop';return '<button class="b b--sm b--secondary" type="button" data-copy-link="'+esc(url)+'">نسخ رابط '+c[1]+'</button>';}).join('')+'</div></div></div>'+
      kpiRow2(st)+
      '<div class="panel"><div class="panel__head"><h3>آخر الطلبات</h3><a class="b b--sm b--secondary" href="#orders">كل الطلبات</a></div>'+(d.orders.length?'<table class="table"><thead><tr><th>رقم</th><th>العميل</th><th>الإجمالي</th><th>الحالة</th><th>التاريخ</th></tr></thead><tbody>'+d.orders.slice(0,5).map(function(o){var s2=STATUS[o.status]||STATUS.new;return '<tr><td class="mono">'+esc(o.no)+'</td><td>'+esc(o.customer.name)+'</td><td>'+S.money(o.total)+'</td><td><span class="pill '+s2.cls+'">'+s2.label+'</span></td><td>'+dateAr(o.createdAt)+'</td></tr>';}).join('')+'</tbody></table>':'<div class="empty"><b>مفيش طلبات لسه</b></div>')+'</div>';
    $('#aDays').value=String(A.days); $('#aChannel').value=A.channel;
    var ae=$('#aExport'); if(ae) ae.addEventListener('click',function(){exportOrders(cur);toast('اتنزل تقرير الفترة');});
    $$('[data-copy-link]').forEach(function(b){b.addEventListener('click',function(){var u=b.getAttribute('data-copy-link'); if(navigator.clipboard) navigator.clipboard.writeText(u); toast('اتنسخ الرابط');});});
    $('#aDays').addEventListener('change',function(e){A.days=+e.target.value;viewOverview();});
    $('#aChannel').addEventListener('change',function(e){A.channel=e.target.value;viewOverview();});
    $$('[data-metric]').forEach(function(b){b.addEventListener('click',function(){A.metric=b.getAttribute('data-metric');viewOverview();});});
    $$('[data-open-hidden]').forEach(function(a){a.addEventListener('click',function(){P.vis='hidden';P.q='';P.cat='all';P.low=false;});});
  }

  /* orders: status tabs with counts, search, payment filter, bulk status —
     the Shopify/Vondera working surface, HOMEN identity */
  var O = { tab: 'all', q: '', pay: 'all', source: 'all', sel: {} };
  function orderRows() {
    var q = O.q.trim().toLowerCase(), qd = q.replace(/[^\d]/g, '');
    return S.data().orders.filter(function (o) {
      if (O.tab === 'cod') { if (!codDue(o)) return false; }
      else if (O.tab !== 'all' && o.status !== O.tab) return false;
      if (O.pay !== 'all' && o.payment !== O.pay) return false;
      if (O.source !== 'all' && (o.source||'site') !== O.source) return false;
      if (q) {
        var hay = [o.no, o.customer.name, o.customer.governorate].join(' ').toLowerCase();
        if (hay.indexOf(q) === -1 && !(qd && normPhone(o.customer.phone).indexOf(qd) !== -1)) return false;
      }
      return true;
    });
  }
  function viewOrders() {
    var orders = S.data().orders;
    var counts = { all: orders.length, cod: orders.filter(codDue).length };
    Object.keys(STATUS).forEach(function (k) { counts[k] = orders.filter(function (o) { return o.status === k; }).length; });
    var codSum = orders.filter(codDue).reduce(function (a, o) { return a + o.total; }, 0);
    var rows = orderRows();
    var selN = Object.keys(O.sel).filter(function (k) { return O.sel[k]; }).length;
    var tabs = [['all', 'الكل'], ['new', STATUS.new.label], ['confirmed', STATUS.confirmed.label],
      ['shipped', STATUS.shipped.label], ['delivered', STATUS.delivered.label],
      ['cancelled', STATUS.cancelled.label], ['cod', 'كاش للتحصيل']];
    $('#view').innerHTML = [
      '<div class="panel"><div class="panel__head"><h3>الأوردرات (' + orders.length + ')</h3>',
      '<span style="display:flex;gap:8px;flex-wrap:wrap"><button class="b b--sm b--secondary" id="exportOrders">تصدير CSV</button><button class="b b--sm b--primary" id="newOrder">سجّل أوردر</button></span></div>',
      '<div class="otabs" role="tablist">',
      tabs.map(function (t) {
        return '<button class="otab' + (O.tab === t[0] ? ' is-on' : '') + '" data-otab="' + t[0] + '" role="tab" aria-selected="' + (O.tab === t[0]) + '">' +
          t[1] + ' <span class="mono">' + counts[t[0]] + '</span></button>';
      }).join(''),
      '</div>',
      '<div class="ptools">',
      '<input id="oq" type="search" placeholder="دوّر برقم الأوردر أو الاسم أو الموبايل" aria-label="بحث في الأوردرات" value="' + esc(O.q) + '">',
      '<select id="opay" aria-label="طريقة الدفع"><option value="all">كل الدفع</option>' +
        Object.keys(PAY).map(function (k) { return '<option value="' + k + '"' + (O.pay === k ? ' selected' : '') + '>' + PAY[k] + '</option>'; }).join('') + '</select>' +
      '<select id="osource" aria-label="مصدر الأوردر"><option value="all">كل المصادر</option>' + CHANNELS.map(function(c){return '<option value="'+c[0]+'"'+(O.source===c[0]?' selected':'')+'>'+c[1]+'</option>';}).join('') + '</select>',
      codSum ? '<span class="pill pill--warn">كاش للتحصيل: ' + S.money(codSum) + '</span>' : '',
      '</div>',
      selN ? '<div class="pbulk"><span class="pbulk__n"><b>' + selN + '</b> محدد</span>' +
        '<span class="pbulk__acts">' + Object.keys(STATUS).map(function (k) {
          return '<button class="b b--sm b--secondary" data-bulk-status="' + k + '">' + STATUS[k].label + '</button>';
        }).join('') +
        '<button class="b b--sm b--quiet" id="oBulkClear">إلغاء التحديد</button></span></div>' : '',
      rows.length ? '<table class="table"><thead><tr><th><input type="checkbox" id="oSelAll" aria-label="اختار الكل"></th><th>رقم</th><th>التاريخ</th><th>العميل</th><th>الموبايل</th><th>القطع</th><th>الإجمالي</th><th>الدفع</th><th>المصدر</th><th>الحالة</th><th></th></tr></thead><tbody>' +
        rows.map(function (o) {
          var st = STATUS[o.status] || STATUS.new;
          return '<tr>' +
            '<td><input type="checkbox" data-osel="' + esc(o.id) + '"' + (O.sel[o.id] ? ' checked' : '') + ' aria-label="اختار ' + esc(o.no) + '"></td>' +
            '<td class="c-title mono order-no">' + esc(o.no) + '</td>' +
            '<td data-label="التاريخ" class="c-extra">' + dateAr(o.createdAt) + '</td>' +
            '<td data-label="العميل">' + esc(o.customer.name) + '</td>' +
            '<td data-label="الموبايل" class="mono">' + esc(o.customer.phone) + '</td>' +
            '<td data-label="القطع" class="c-extra">' + o.items.reduce(function (a, l) { return a + l.qty; }, 0) + '</td>' +
            '<td data-label="الإجمالي">' + S.money(o.total) + '</td>' +
            '<td data-label="الدفع" class="c-extra">' + (PAY[o.payment] || o.payment) + (codDue(o) ? ' <span class="pill pill--warn">للتحصيل</span>' : '') + '</td>' +
            '<td data-label="المصدر" class="c-extra">' + channelLabel(o.source||'site') + '</td>' +
            '<td data-label="الحالة"><span class="pill ' + st.cls + '">' + st.label + '</span></td>' +
            '<td class="table__actions c-actions"><a class="b b--sm b--secondary" href="' + waCustomer(o.customer.phone, orderWaText(o)) + '" target="_blank" rel="noopener">واتساب</a> ' +
            '<button class="b b--sm b--secondary" data-order="' + esc(o.id) + '">تفاصيل</button></td>' +
            '</tr>';
        }).join('') + '</tbody></table>'
        : '<div class="empty"><b>مفيش أوردرات في الفلتر ده</b><span>غيّر التاب أو البحث.</span></div>',
      '</div>'
    ].join('');

    $$('[data-otab]').forEach(function (b) {
      b.addEventListener('click', function () { O.tab = b.getAttribute('data-otab'); viewOrders(); });
    });
    var t = null;
    $('#oq').addEventListener('input', function (e) {
      var v = e.target.value; clearTimeout(t);
      t = setTimeout(function () { O.q = v; viewOrders(); var i = $('#oq'); i.focus(); i.setSelectionRange(i.value.length, i.value.length); }, 160);
    });
    $('#opay').addEventListener('change', function (e) { O.pay = e.target.value; viewOrders(); });
    $('#osource').addEventListener('change', function (e) { O.source = e.target.value; viewOrders(); });
    $('#exportOrders').addEventListener('click', function(){exportOrders(rows);toast('اتنزلت الأوردرات');});
    $('#newOrder').addEventListener('click', function () { manualOrder(); });
    var all = $('#oSelAll');
    if (all) all.addEventListener('change', function () {
      O.sel = {}; if (all.checked) rows.forEach(function (o) { O.sel[o.id] = true; }); viewOrders();
    });
    $$('[data-osel]').forEach(function (cb) {
      cb.addEventListener('change', function () { O.sel[cb.getAttribute('data-osel')] = cb.checked; viewOrders(); });
    });
    $$('[data-bulk-status]').forEach(function (b) {
      b.addEventListener('click', function () {
        var k = b.getAttribute('data-bulk-status');
        Object.keys(O.sel).filter(function (id) { return O.sel[id]; })
          .forEach(function (id) { S.updateOrder(id, { status: k }); });
        O.sel = {}; toast('اتحدثت الحالات'); render();
      });
    });
    var clr = $('#oBulkClear');
    if (clr) clr.addEventListener('click', function () { O.sel = {}; viewOrders(); });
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
      '<div class="f"><label>الموبايل</label><input id="moPhone" inputmode="tel" required placeholder="01..."></div>',
      '<div class="f"><label>المحافظة</label><input id="moGov"></div>',
      '<div class="f"><label>العنوان</label><input id="moAddr"></div>',
      '<div class="f"><label>المصدر</label><select id="moSource">' + CHANNELS.map(function(c){return '<option value="'+c[0]+'"'+(c[0]==='manual'?' selected':'')+'>'+c[1]+'</option>';}).join('') + '</select></div>',
      '<div class="f"><label>الدفع</label><select id="moPay">' + Object.keys(PAY).map(function(k){return '<option value="'+k+'">'+PAY[k]+'</option>';}).join('') + '</select></div>',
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
        source: $('#moSource').value, payment: $('#moPay').value, items: MO.lines, name: name, phone: phone,
        governorate: ($('#moGov').value || '').trim(),
        address: ($('#moAddr').value || '').trim(),
        shipping: Number($('#moShip').value) || 0
      });
      if (!res.ok) return fail(res.error || 'ماحصلش');
      closeDrawer();
      toast('اتسجل ' + res.order.no);
      viewOrders();
      /* the shop's database checks the total too: say so if it refused */
      if (res.pushed) {
        res.pushed.then(function (verdict) {
          if (verdict && verdict.status === 'rejected') {
            S.deleteOrder(res.order.id);
            viewOrders();
            toast(S.orderError(verdict));
          }
        });
      }
    });
  }

  function orderDetail(id) {
    var o = S.data().orders.filter(function (x) { return x.id === id; })[0];
    if (!o) return;
    var s = STATUS[o.status] || STATUS.new;
    var wa = waCustomer(o.customer.phone, orderWaText(o));

    openDrawer('أوردر ' + o.no, [
      '<div style="display:flex;gap:8px;margin-bottom:14px;flex-wrap:wrap">',
      '  <span class="pill ' + s.cls + '">' + s.label + '</span>',
      '  <span class="pill">' + (PAY[o.payment] || o.payment) + '</span>',
      codDue(o) ? '  <span class="pill pill--warn">كاش للتحصيل ' + S.money(o.total) + '</span>' : '',
      '  <span class="pill">' + dateAr(o.createdAt) + '</span>',
      '  <span class="pill">المصدر: ' + channelLabel(o.source||'site') + '</span>',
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
      '<button class="b b--md b--secondary" type="button" id="printOrder">طباعة</button>',
      '<button type="button" class="b b--sm b--destructive" data-del-order="' + esc(o.id) + '" style="margin-right:auto">حذف الأوردر</button>',
      '</div>'
    ].join(''));
    var pr=$('#printOrder'); if(pr) pr.addEventListener('click',function(){
      var w=window.open('','_blank'); if(!w) return;
      w.document.write('<html dir="rtl" lang="ar"><head><title>HOMEN '+esc(o.no)+'</title><style>body{font-family:Arial;padding:28px;color:#111}h1{margin:0}.row{display:flex;justify-content:space-between;border-bottom:1px solid #ddd;padding:10px 0}.total{font-size:20px;font-weight:700}</style></head><body><h1>HOMEN</h1><p>أوردر '+esc(o.no)+' · '+dateAr(o.createdAt)+' · '+channelLabel(o.source||'site')+'</p><p><b>'+esc(o.customer.name)+'</b><br>'+esc(o.customer.phone)+'<br>'+esc(o.customer.governorate)+' — '+esc(o.customer.address)+'</p>'+o.items.map(function(l){return '<div class="row"><span>'+esc(l.name)+' — '+esc(l.color)+' / '+esc(l.size)+' × '+l.qty+'</span><b>'+S.money(l.lineTotal)+'</b></div>';}).join('')+'<div class="row"><span>الشحن</span><b>'+S.money(o.shipping)+'</b></div><div class="row total"><span>الإجمالي</span><b>'+S.money(o.total)+'</b></div><script>print()<\/script></body></html>'); w.document.close();
    });
  }

  /* ================= products: one table, real controls ===================== */

  var P = {
    q: '', cat: 'all', vis: 'all', low: false, sort: 'name', dir: 1,
    sel: {}, open: null, err: {}, busy: {}, confirm: null, barErr: ''
  };

  function thumbSrc(p) {
    var s = S.imagesOf(p).flat || '';
    if (!s) return '';
    if (/^(data:|https?:|blob:|\/)/.test(s)) return s;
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
      '<span class="pcell pcell--act"><button class="b b--sm b--secondary" type="button" data-edit="' + esc(p.id) + '">تعديل</button><button class="b b--sm b--secondary" type="button" data-dup="' + esc(p.id) + '">نسخ</button><button class="b b--sm b--destructive" type="button" data-del-one="' + esc(p.id) + '">حذف</button></span>' +
      (err ? '<span class="perr">' + esc(err) + '</span>' : '') +
      editor +
      '</div>';
  }

  /* the bulk bar lives outside the table, so its handlers are delegated once */
  function wireBulk() {
    document.addEventListener('click', function (e) {
      var b = e.target.closest('#bulkHide, #bulkShow, #bulkDel, #bulkNo, #bulkClear, #bulkYes');
      if (!b) return;
      var bid = b.id;
      if (bid === 'bulkHide') { P.confirm = { kind: 'hide' }; paintProducts(); return; }
      if (bid === 'bulkShow') { P.confirm = { kind: 'show' }; paintProducts(); return; }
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
          return Promise.resolve(S.upsertProduct(Object.assign({}, p, { visible: kind !== 'hide' }), {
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
        toast(kind === 'del' ? 'اتحذف' : kind === 'show' ? 'ظهر' : 'اتخفى');
        paintProducts();
      });
    });
  }

  function viewProducts() {
    $('#view').innerHTML = [
      '<div class="panel">',
      '  <div class="panel__head"><h3>المنتجات <span class="mono" id="pcount"></span></h3>',
      '    <span style="display:flex;gap:8px;flex-wrap:wrap"><button class="b b--sm b--secondary" id="exportProducts">تصدير CSV</button><button class="b b--md b--primary" id="newProduct">+ منتج جديد</button></span></div>',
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
      '    <span class="pbulk__acts" id="pbulkacts"><button class="b b--sm b--secondary" type="button" id="bulkShow">إظهار</button><button class="b b--sm b--secondary" type="button" id="bulkHide">إخفاء</button><button class="b b--sm b--destructive" type="button" id="bulkDel">حذف</button><button class="b b--sm b--quiet" type="button" id="bulkClear">إلغاء التحديد</button></span>',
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
    $('#exportProducts').addEventListener('click', function(){exportProducts();toast('اتنزلت المنتجات');});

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
      if ((el = e.target.closest('[data-dup]'))) {
        var src=S.product(el.getAttribute('data-dup')); if(!src) return;
        var copy=JSON.parse(JSON.stringify(src)); copy.id='p-'+Date.now().toString(36)+Math.random().toString(36).slice(2,6); copy.name=(copy.name||'منتج')+' Copy'; copy.visible=false; delete copy.version;
        Promise.resolve(S.upsertProduct(copy,{baseVersion:0,writeId:'w-'+Date.now().toString(36)})).then(function(){toast('اتعملت نسخة مخفية');paintProducts();}).catch(function(err){toast('النسخ فشل — '+((err&&err.message)||'جرب تاني'));});
        return;
      }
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
            '<span class="pcell pcell--act"><button class="b b--sm b--secondary" type="button" data-srow-step="-1" data-id="' + esc(p.id) + '" aria-label="نقص قطعة من كل مقاس متاح">−</button> <button class="b b--sm b--secondary" type="button" data-srow-step="1" data-id="' + esc(p.id) + '" aria-label="زوّد قطعة لكل مقاس">+</button> <button class="b b--sm b--secondary" type="button" data-srow-save="' + esc(p.id) + '" disabled>حفظ</button></span>' +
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
      var step = e.target.closest('[data-srow-step]');
      if (step) {
        var sp = S.product(step.getAttribute('data-id'));
        if (!sp) return;
        var delta = Number(step.getAttribute('data-srow-step'));
        var ns = {};
        S.SIZES.forEach(function (k) { ns[k] = Math.max(0, ((sp.sizes && sp.sizes[k]) || 0) + delta); });
        busyBtn(step, true, '…', delta > 0 ? '+' : '−');
        Promise.resolve(S.upsertProduct(Object.assign({}, sp, { sizes: ns }),
          { baseVersion: sp.version || 0, writeId: 'w-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7) }))
          .then(function () { toast('اتحفظ المخزون'); viewStock(); })
          .catch(function (err) {
            busyBtn(step, false, '…', delta > 0 ? '+' : '−');
            if (err && err.conflict) { conflictSheet(err.conflict, 'w-r', Object.assign({}, sp, { sizes: ns })); return; }
            toast('متحفظش — ' + ((err && err.message) || 'مفيش اتصال'));
          });
        return;
      }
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
      '  <div class="f f--full"><label>ارفع صور من الجهاز (لحد ١٠ صور، كل صورة لحد ١٠ ميجا — وبتتصغر تلقائيًا قبل الرفع)</label><input id="imgFile" type="file" accept="image/*" multiple></div>',
      '  <div class="f f--full"><label>فيديو على الطبيعة (لحد 4K، أقصى حجم 50 ميجا)</label><input id="vidFile" type="file" accept="video/mp4,video/webm,video/quicktime"></div>',
      '</div>',
      '<p style="font-size:12px;color:#6f6d68;margin:8px 0 0">أول صورة أساسية (بدون موديل)، والتانية على موديل، والباقي صور إضافية — وتقدر تغيّر دور أي صورة من تحتها. من غير صور المنتج هيظهر من غير صورة.</p>',
      '<div class="form-actions">',
      '  <button class="b b--md b--primary" type="submit">حفظ المنتج</button>',
      '  <button class="b b--md b--secondary" type="button" data-close-drawer>إلغاء</button>',
      id ? '  <button class="b b--sm b--destructive" type="button" id="delFromForm" style="margin-inline-start:auto">حذف المنتج</button>' : '',
      '</div>',
      '</form>'
    ].join(''));

    var images = S.imagesOf(p).all.slice();

    function roleLabel(r) {
      return r === 'flat' ? 'أساسية' : (r === 'model' ? 'على موديل' : (r === 'video' ? 'فيديو على الطبيعة' : 'صورة تانية'));
    }

    function thumbsHTML(list) {
      return list.map(function (im, i) {
        var src = im.src;
        var show = /^(data:|https?:|blob:|\/)/.test(src) || src.indexOf('../') === 0 ? src : '../' + src;
        return '<div class="thumb">' +
          (im.role === 'video' ? '<video src="' + esc(show) + '" muted playsinline preload="metadata" style="width:100%;height:100%;object-fit:cover"></video>' : '<img src="' + esc(show) + '" alt="">') +
          /* the select is the pointer-device control; the segments below are
             the thumb-sized one the phone layout shows instead */
          '<select class="thumb__role" data-role-img="' + i + '" aria-label="دور الصورة">' +
            (im.role === 'video' ? ['video'] : ['flat', 'model', 'flip']).map(function (r) {
              return '<option value="' + r + '"' + (im.role === r ? ' selected' : '') + '>' + roleLabel(r) + '</option>';
            }).join('') +
          '</select>' +
          '<div class="thumb__roles" role="group" aria-label="دور الصورة">' +
            (im.role === 'video' ? ['video'] : ['flat', 'model', 'flip']).map(function (r) {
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
    }, drawerCtl ? { signal: drawerCtl.signal } : undefined);

    $('#drawerBody').addEventListener('change', function (e) {
      var sel = e.target.closest('[data-role-img]');
      if (!sel) return;
      setRole(Number(sel.getAttribute('data-role-img')), sel.value);
    }, drawerCtl ? { signal: drawerCtl.signal } : undefined);

    function nextRole() {
      if (!images.some(function (im) { return im.role === 'flat'; })) return 'flat';
      if (!images.some(function (im) { return im.role === 'model'; })) return 'model';
      return 'flip';
    }

    /* phone photos are several MB: accept up to 10MB each and shrink in
       the browser before upload; only above 10MB or a non-image is refused */
    var MAX_IMG = 10 * 1024 * 1024;
    function shrink(file) {
      if (file.size > MAX_IMG) return Promise.reject(new Error('الصورة أكبر من ١٠ ميجا — اختار صورة أصغر'));
      if (file.type && file.type.indexOf('image/') !== 0) return Promise.reject(new Error('الملف ده مش صورة'));
      if (file.size <= 900 * 1024) return Promise.resolve(file);
      return new Promise(function (resolve) {
        var url = URL.createObjectURL(file), img = new Image();
        img.onload = function () {
          URL.revokeObjectURL(url);
          var scale = Math.min(1, 1600 / Math.max(img.width, img.height));
          var c = document.createElement('canvas');
          c.width = Math.round(img.width * scale); c.height = Math.round(img.height * scale);
          c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
          c.toBlob(function (b) {
            resolve(b ? new File([b], file.name.replace(/\.[^.]+$/, '') + '.jpg', { type: 'image/jpeg' }) : file);
          }, 'image/jpeg', 0.82);
        };
        img.onerror = function () { URL.revokeObjectURL(url); resolve(file.size <= 900 * 1024 ? file : null); };
        img.src = url;
      });
    }

    $('#imgFile').addEventListener('change', function (e) {
      var files = Array.prototype.slice.call(e.target.files || []).slice(0, Math.max(0, 10 - images.length));
      if (!files.length) { toast('وصلت لحد ١٠ صور للمنتج'); e.target.value = ''; return; }
      e.target.value = ''; /* choosing the same photo again must still fire */
      if (!files.length) return;
      toast('بيترفع ' + files.length + (files.length === 1 ? ' صورة…' : ' صور…'));
      var done = 0, failed = 0;
      files.reduce(function (chain, f) {
        return chain.then(function () {
          return shrink(f).then(function (small) {
            if (!small) throw new Error('المتصفح معرفش يقرا الصورة دي — جرّب JPG أو PNG');
            return S.uploadImage(small, p.id || 'new');
          }).then(function (up) {
            images.push({ src: up.src, role: nextRole(), path: up.path || null });
            done++; paintThumbs();
          }).catch(function (err) { failed++; if (err && err.message) toast(err.message); });
        });
      }, Promise.resolve()).then(function () {
        paintThumbs();
        toast(failed ? ('اتضاف ' + done + ' وفشل ' + failed + ' — جرب اللي فشل تاني')
                     : ('اتضاف ' + done + (done === 1 ? ' صورة' : ' صور') + ' — حدد دور كل صورة تحتها'));
      });
    });

    $('#vidFile').addEventListener('change', function (e) {
      var f = e.target.files[0];
      e.target.value = '';
      if (!f) return;
      if (f.size > 50 * 1024 * 1024) { toast('الفيديو أكبر من 50 ميجا — قصّره أو قلّل جودته شوية'); return; }
      toast('بيترفع الفيديو…');
      S.uploadImage(f, p.id || 'new').then(function (up) {
        images = images.filter(function (im) { return im.role !== 'video'; });
        images.push({ src: up.src, role: 'video', path: up.path || null });
        paintThumbs();
        toast('اتضاف الفيديو على الطبيعة');
      }).catch(function (err) {
        toast('رفع الفيديو فشل — ' + ((err && err.message) || 'جرب تاني'));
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
        images: images.slice(),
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

  var CQ = '';
  function customerDrawer(phone) {
    var d = S.data();
    var c = d.customers.filter(function (x) { return x.phone === phone; })[0];
    if (!c) return;
    var mine = d.orders.filter(function (o) { return normPhone(o.customer.phone) === normPhone(phone); });
    openDrawer(c.name, [
      '<div style="display:flex;gap:8px;margin-bottom:14px;flex-wrap:wrap">',
      '<span class="pill mono">' + esc(c.phone) + '</span>',
      '<span class="pill">' + c.orders + ' أوردر</span>',
      '<span class="pill">إجمالي ' + S.money(c.spent) + '</span>',
      c.orders > 1 ? '<span class="pill pill--ok">عميل بيكرر</span>' : '',
      '</div>',
      '<div class="panel"><h3 style="margin:0 0 10px;font-size:14px">أوردراته</h3>',
      mine.length ? mine.map(function (o) {
        var st = STATUS[o.status] || STATUS.new;
        return '<div class="order-line"><span class="mono">' + esc(o.no) + '</span><span>' + dateAr(o.createdAt) + '</span>' +
          '<span class="pill ' + st.cls + '">' + st.label + '</span><b>' + S.money(o.total) + '</b>' +
          '<button class="b b--sm b--secondary" data-order="' + esc(o.id) + '">تفاصيل</button></div>';
      }).join('') : '<p style="font-size:13px;color:#6f6d68;margin:0">مفيش أوردرات مربوطة بالرقم ده.</p>',
      '</div>',
      '<div class="sheet-actions">',
      '<a class="b b--md b--primary" href="' + waCustomer(c.phone, 'أهلاً ' + c.name + '، معاك HOMEN.') + '" target="_blank" rel="noopener">واتساب</a>',
      '<a class="b b--md b--secondary" href="tel:' + esc(c.phone) + '">اتصال</a>',
      '</div>'
    ].join(''));
  }
  function viewCustomers() {
    var q = CQ.trim().toLowerCase(), qd = q.replace(/[^\d]/g, '');
    var cs = S.data().customers.slice().sort(function (a, b) { return b.spent - a.spent; })
      .filter(function (c) {
        return !q || c.name.toLowerCase().indexOf(q) !== -1 || (qd && normPhone(c.phone).indexOf(qd) !== -1);
      });
    $('#view').innerHTML = [
      '<div class="panel"><div class="panel__head"><h3>العملاء (' + cs.length + ')</h3><button class="b b--sm b--secondary" id="exportCustomers">تصدير CSV</button></div>',
      '<div class="ptools"><input id="cq" type="search" placeholder="دوّر بالاسم أو الموبايل" aria-label="بحث في العملاء" value="' + esc(CQ) + '"></div>',
      cs.length ? '<table class="table"><thead><tr><th>الاسم</th><th>الموبايل</th><th>أوردرات</th><th>إجمالي</th><th>آخر أوردر</th><th></th></tr></thead><tbody>' +
        cs.map(function (c) {
          return '<tr><td class="c-title"><button class="linklike" data-customer="' + esc(c.phone) + '">' + esc(c.name) + '</button>' +
            (c.orders > 1 ? ' <span class="pill pill--ok">بيكرر</span>' : '') + '</td>' +
            '<td data-label="الموبايل" class="mono">' + esc(c.phone) + '</td><td data-label="أوردرات">' + c.orders + '</td>' +
            '<td data-label="إجمالي">' + S.money(c.spent) + '</td><td data-label="آخر أوردر" class="c-extra">' + dateAr(c.last) + '</td>' +
            '<td class="c-actions"><a class="b b--sm b--secondary" href="' + waCustomer(c.phone, 'أهلاً ' + c.name + '، معاك HOMEN.') + '" target="_blank" rel="noopener">واتساب</a></td></tr>';
        }).join('') + '</tbody></table>' : '<div class="empty">مفيش عملاء في البحث ده.</div>',
      '</div>'
    ].join('');
    var t = null;
    $('#cq').addEventListener('input', function (e) {
      var v = e.target.value; clearTimeout(t);
      t = setTimeout(function () { CQ = v; viewCustomers(); var i = $('#cq'); i.focus(); i.setSelectionRange(i.value.length, i.value.length); }, 160);
    });
    $('#exportCustomers').addEventListener('click', function(){exportCustomers();toast('اتنزل العملاء');});
    $$('[data-customer]').forEach(function (b) {
      b.addEventListener('click', function () { customerDrawer(b.getAttribute('data-customer')); });
    });
  }

  function viewContent() {
    var c = S.data().content;
    c.images = c.images || {};
    var fields = [
      ['heroKicker', 'سطر فوق العنوان في الهيرو'],
      ['heroTitle', 'عنوان الهيرو'],
      ['heroArabic', 'العربي تحت العنوان'],
      ['heroSub', 'الوصف تحت الهيرو'],
      ['splitHoodiesKick', 'سطر قسم الهوديز تحت الهيرو'],
      ['splitHoodiesTitle', 'كلمة قسم الهوديز تحت الهيرو'],
      ['splitSetsKick', 'سطر قسم السيتس تحت الهيرو'],
      ['splitSetsTitle', 'كلمة قسم السيتس تحت الهيرو'],
      ['tileHoodiesTitle', 'اسم قسم Hoodies في اللانشز'],
      ['tileHoodiesSub', 'سطر قسم Hoodies في اللانشز'],
      ['tileSetsTitle', 'اسم قسم Sets في اللانشز'],
      ['tileSetsSub', 'سطر قسم Sets في اللانشز'],
      ['tileAllTitle', 'اسم قسم All pieces في اللانشز'],
      ['tileAllSub', 'سطر قسم All pieces في اللانشز'],
      ['storyKicker', 'سطر فوق عنوان صفحة الستوري'],
      ['aboutTitle', 'عنوان صفحة الستوري'],
      ['storyArabic', 'العربي تحت عنوان الستوري'],
      ['dropTitle', 'عنوان الدرُوب'],
      ['dropArabic', 'الدرُوب بالعربي'],
      ['lookbookTitle', 'عنوان اللوك بوك'],
      ['lookbookArabic', 'اللوك بوك بالعربي'],
      ['aboutArabic', 'البراند بالعربي'],
      ['contactTitle', 'عنوان التواصل'],
      ['contactArabic', 'التواصل بالعربي'],
      ['footerNote', 'سطر الفوتر']
    ];
    var slots = [
      ['logo', 'اللوجو اللي فوق'],
      ['hero', 'صورة الهيرو'],
      ['splitHoodies', 'صورة قسم الهوديز تحت الهيرو'],
      ['splitSets', 'صورة قسم السيتس تحت الهيرو'],
      ['tileHoodies', 'صورة Hoodies في اللانشز'],
      ['tileSets', 'صورة Sets في اللانشز'],
      ['tileAll', 'صورة All pieces في اللانشز'],
      ['storyHero', 'صورة هيرو صفحة الستوري'],
      ['storyTruck', 'صور الستوري الجانبية'],
      ['storyFull', 'صورة الستوري العريضة'],
      ['monogram', 'المونوغرام آخر صفحة الستوري']
    ];
    function slotSrc(key) {
      var s = c.images[key] || '';
      return /^(data:|https?:|blob:|\/)/.test(s) ? s : '../' + s;
    }
    $('#view').innerHTML = [
      '<div class="panel"><div class="panel__head"><h3>صور الموقع</h3></div>',
      '<p style="font-size:13px;color:#6f6d68;margin:0 0 14px">اختار صورة من جهازك، شوفها في المعاينة، وبعدين احفظ — هتظهر على الموقع على طول. الصورة الحالية تفضل زي ما هي لحد ما تغيرها.</p>',
      '<div class="site-imgs">',
      slots.map(function (sl) {
        return '<div class="site-img"><label>' + sl[1] + '</label>' +
          '<img data-slot-img="' + sl[0] + '" src="' + esc(slotSrc(sl[0])) + '" alt="">' +
          '<input type="file" accept="image/*" data-slot-file="' + sl[0] + '">' +
          '<button class="b b--md b--secondary" type="button" data-slot-reset="' + sl[0] + '">رجّع الأصلية</button></div>';
      }).join(''),
      '</div>',
      '<div class="sheet-actions"><button class="b b--md b--primary" id="saveSiteImages" type="button">حفظ الصور</button></div></div>',
      '<div class="panel"><div class="panel__head"><h3>نصوص الموقع</h3><button class="b b--md b--primary" id="saveContent">حفظ</button></div>',
      '<form id="contentForm" class="form-grid">',
      fields.map(function (f) {
        return '<div class="f"><label>' + f[1] + '</label><input name="' + f[0] + '" value="' + esc(c[f[0]] || '') + '"></div>';
      }).join(''),
      '<div class="f f--full"><label>شريط المتحرك (كل سطر جملة)</label><textarea name="marquee">' + esc((c.marquee || []).join('\n')) + '</textarea></div>',
      '<div class="f f--full"><label>نص البراند (الفقرة الطويلة)</label><textarea name="aboutBody" style="min-height:120px">' + esc(c.aboutBody || '') + '</textarea></div>',
      '</form></div>'
    ].join('');

    var pending = {};
    var DEFAULTS = {
      logo: 'emblem-380.png', hero: 'hero-keffiyeh-portrait.jpg',
      splitHoodies: 'hero-desert.webp', splitSets: 'look-window.webp',
      tileHoodies: 'hero-desert.webp', tileSets: 'look-window.webp',
      tileAll: 'hero-keffiyeh-900.webp', storyHero: 'look-window.webp',
      storyTruck: 'hero-truck.webp', storyFull: 'hero-keffiyeh-900.webp',
      monogram: 'logo-mark-white.png'
    };
    $$('[data-slot-file]').forEach(function (inp) {
      inp.addEventListener('change', function () {
        var f = inp.files && inp.files[0];
        if (!f) return;
        if (f.size > 10 * 1024 * 1024) { toast('الصورة أكبر من ١٠ ميجا — اختار صورة أصغر'); inp.value = ''; return; }
        if (f.type && f.type.indexOf('image/') !== 0) { toast('الملف ده مش صورة'); inp.value = ''; return; }
        var key = inp.getAttribute('data-slot-file');
        pending[key] = f;
        var img = $('[data-slot-img="' + key + '"]');
        if (img) img.src = URL.createObjectURL(f);
        toast('دي معاينة — دوس «حفظ الصور» عشان تظهر على الموقع');
      });
    });
    $$('[data-slot-reset]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var key = btn.getAttribute('data-slot-reset');
        pending[key] = DEFAULTS[key];
        var img = $('[data-slot-img="' + key + '"]');
        if (img) img.src = '../' + DEFAULTS[key];
        toast('هترجع للأصلية لما تدوس «حفظ الصور»');
      });
    });
    $('#saveSiteImages').addEventListener('click', function () {
      var keys = Object.keys(pending);
      if (!keys.length) { toast('مفيش صور جديدة — اختار صورة الأول'); return; }
      var btn = $('#saveSiteImages');
      busyBtn(btn, true, 'بيتحفظ…', 'حفظ الصور');
      function shrinkSite(file, key) {
        if (key === 'logo' || key === 'monogram' || file.size <= 900 * 1024) return Promise.resolve(file);
        return new Promise(function (resolve) {
          var url = URL.createObjectURL(file), img = new Image();
          img.onload = function () {
            URL.revokeObjectURL(url);
            var scale = Math.min(1, 1920 / Math.max(img.width, img.height));
            var cv = document.createElement('canvas');
            cv.width = Math.round(img.width * scale); cv.height = Math.round(img.height * scale);
            cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height);
            cv.toBlob(function (b) {
              resolve(b ? new File([b], file.name.replace(/\.[^.]+$/, '') + '.jpg', { type: 'image/jpeg' }) : file);
            }, 'image/jpeg', 0.85);
          };
          img.onerror = function () { URL.revokeObjectURL(url); resolve(file); };
          img.src = url;
        });
      }
      keys.reduce(function (chain, key) {
        return chain.then(function () {
          var v = pending[key];
          if (typeof v === 'string') { c.images[key] = v; return; }
          return shrinkSite(v, key).then(function (small) {
            return S.uploadImage(small, key, 'site');
          }).then(function (up) { c.images[key] = up.src; });
        });
      }, Promise.resolve()).then(function () {
        var d = S.data();
        d.content.images = c.images;
        S.save(d);
        pending = {};
        busyBtn(btn, false, 'بيتحفظ…', 'حفظ الصور');
        toast('اتحفظت الصور — ظهرت على الموقع');
      }).catch(function (err) {
        busyBtn(btn, false, 'بيتحفظ…', 'حفظ الصور');
        toast('حفظ الصور فشل — ' + ((err && err.message) || 'جرب تاني'));
      });
    });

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
     the device. Filled means the shop reads and writes Cloudflare D1. */
  function dbReady() { return S.dbInfo().configured; }

  /* Which database is in force, and where it came from. The deployed config is
     the one every visitor gets; the url and key saved here are the fallback for
     a device that has no config. Saying which is which is the difference
     between "I set it" and "the shop uses it". */
  function dbLineText() {
    return S.dbInfo().configured
      ? 'متوصلة بـ Cloudflare D1 + R2 — كل الأجهزة اللي فاتحة الموقع بتستخدم نفس القاعدة.'
      : 'نسخة محلية: البيانات على الجهاز ده بس.';
  }

  function wireDatabase() {
    var test = $('#dbTest'), push = $('#dbPush');
    if (!test) return;
    test.addEventListener('click', function () {
      $('#dbLine').textContent = 'بنجرب...';
      fetch('/api/bootstrap').then(function (r) {
        $('#dbLine').textContent = r.ok ? 'متوصلة — القاعدة بترد.' : 'القاعدة مش بترد (' + r.status + ').';
        toast(r.ok ? 'متوصلة' : 'مش متوصلة');
      }).catch(function () { $('#dbLine').textContent = 'مفيش اتصال بالقاعدة.'; });
    });
    push.addEventListener('click', function () {
      var d = S.data();
      var counts = { products: (d.products || []).length, orders: (d.orders || []).length, customers: (d.customers || []).length };
      openDrawer('ارفع بيانات الجهاز', [
        '<p style="font-size:13.5px;line-height:1.8;margin-top:0">هيترفع من الجهاز ده:</p>',
        '<div class="order-line"><span>منتجات</span><b>' + counts.products + '</b></div>',
        '<div class="order-line"><span>عملاء</span><b>' + counts.customers + '</b></div>',
        '<p style="font-size:13px;color:#6f6d68">المنتجات والإعدادات على القاعدة هيتكتب فوقها. الأوردرات مش بتتلمس.</p>',
        '<p id="pushLine" style="font-size:13px;color:#8c2b2b;display:none"></p>',
        '<div class="sheet-actions"><button class="b b--md b--primary" id="pushYes">ارفع</button>' +
        '<button class="b b--md b--secondary" id="pushNo">إلغاء</button></div>'
      ].join(''));
      $('#pushNo').addEventListener('click', closeDrawer);
      $('#pushYes').addEventListener('click', function () {
        var btn = $('#pushYes');
        btn.disabled = true;
        btn.textContent = 'بنرفع...';
        Promise.resolve(S.pushLocal(d)).then(function () {
          closeDrawer();
          toast('اترفع');
        }).catch(function (e) {
          var line = $('#pushLine');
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
      '  <div class="f"><label>سعر الشحن (جنيه)</label><input name="shipping" type="number" min="0" step="1" value="' + (s.shipping || 0) + '"></div>',
      '  <div class="f"><label>شحن مجاني فوق (جنيه)</label><input name="freeShippingOver" type="number" min="0" step="1" value="' + (s.freeShippingOver || 0) + '"></div>',
      '</form></div>',

      '<div class="panel"><div class="panel__head"><h3>روابط السوشيال</h3><button class="b b--md b--primary" id="saveSocial">حفظ الروابط</button></div>',
      '<form id="socialForm" class="form-grid">',
      '  <div class="f"><label>رابط Facebook</label><input name="facebook" type="url" inputmode="url" value="' + esc(s.facebook || '') + '" placeholder="https://www.facebook.com/..." spellcheck="false" autocomplete="off"></div>',
      '  <div class="f"><label>رابط Instagram</label><input name="instagram" type="url" inputmode="url" value="' + esc(s.instagram || '') + '" placeholder="https://www.instagram.com/..." spellcheck="false" autocomplete="off"></div>',
      '  <div class="f"><label>رابط TikTok</label><input name="tiktok" type="url" inputmode="url" value="' + esc(s.tiktok || '') + '" placeholder="https://www.tiktok.com/@..." spellcheck="false" autocomplete="off"></div>',
      '  <div class="f"><label>رابط WhatsApp</label><input name="whatsappLink" type="url" inputmode="url" value="' + esc(s.whatsappLink || '') + '" placeholder="https://wa.me/2010..." spellcheck="false" autocomplete="off"></div>',
      '  <div class="f f--full"><p style="font-size:12.5px;color:#6f6d68;margin:0;line-height:1.7">الروابط دي بتظهر للعملاء في فوتر الموقع. سيب أي رابط فاضي ومش هيظهر. رابط واتساب اختياري؛ لو فاضي هنستخدم رقم الواتساب اللي فوق.</p></div>',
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
      '<p style="font-size:13px;color:#6f6d68;margin-top:0">الداتا على Cloudflare D1 والصور على R2. كل الأجهزة شايفة نفس البيانات، وأوردرات العملاء بتوصل هنا على طول.</p>',
      '<div class="form-grid">',
      '  <div class="f f--full" style="display:flex;gap:8px;flex-wrap:wrap;align-items:center">',
      '    <button class="b b--md b--primary" id="dbSave" type="button">حفظ</button>',
      '    <button class="b b--md b--secondary" id="dbTest" type="button">اختبار الاتصال</button>',
      '    <button class="b b--md b--secondary" id="dbPush" type="button">ارفع بيانات الجهاز</button>',
      '    <button class="b b--md b--secondary" id="dbCleanup" type="button">تنضيف الصور اليتيمة</button>',
      '  </div>',
      '</div>',
      '<p id="dbLine" style="font-size:13px;margin:8px 0 0;color:#6f6d68">' + dbLineText() + '</p>',
      '</div>',
      '<div class="panel"><div class="panel__head"><h3>منطقة خطر</h3></div>',
      '<p style="font-size:13px;color:#6f6d68;margin-top:0">إرجاع المتجر لحالته الأولى: المنتجات والأوردرات والعملاء هيتمسحوا ويرجعوا بيانات البداية.</p>',
      '<button class="b b--sm b--destructive" id="resetStore">مسح كل البيانات وإرجاع البداية</button></div>'
    ].join('');

    var cleanupBtn = $('#dbCleanup');
    if (cleanupBtn) cleanupBtn.addEventListener('click', function () {
      cleanupBtn.disabled = true;
      Promise.resolve(S.cleanupImages()).then(function (res) {
        var n = (res && res.deleted && res.deleted.length) || 0;
        toast(n ? ('اتنضفت ' + n + ' صورة يتيمة') : 'مفيش صور يتيمة');
      }).catch(function (err) {
        toast('التنضيف فشل — ' + ((err && err.message) || 'جرب تاني'));
      }).then(function () { cleanupBtn.disabled = false; });
    });

    $('#saveSettings').addEventListener('click', function () {
      var fd = new FormData($('#settingsForm'));
      var d = S.data();
      ['storeName', 'whatsapp', 'whatsappDisplay'].forEach(function (k) { d.settings[k] = (fd.get(k) || '').trim(); });
      d.settings.shipping = Number(fd.get('shipping')) || 0;
      d.settings.freeShippingOver = Number(fd.get('freeShippingOver')) || 0;
      S.save(d);
      toast('اتحفظ');
      render();
    });

    $('#saveSocial').addEventListener('click', function () {
      var fd = new FormData($('#socialForm'));
      var d = S.data();
      var keys = ['facebook', 'instagram', 'tiktok', 'whatsappLink'];
      for (var i = 0; i < keys.length; i++) {
        var raw = String(fd.get(keys[i]) || '').trim();
        if (!raw) { d.settings[keys[i]] = ''; continue; }
        if (/^\d[\d\s+()-]*$/.test(raw) && keys[i] === 'whatsappLink') raw = 'https://wa.me/' + raw.replace(/[^\d]/g, '');
        else if (!/^https?:\/\//i.test(raw)) raw = 'https://' + raw;
        try {
          var u = new URL(raw);
          if (!/^https?:$/.test(u.protocol) || !u.hostname.includes('.')) throw new Error('bad url');
          d.settings[keys[i]] = u.href;
        } catch (e) {
          toast('رابط غير صحيح: ' + keys[i]);
          return;
        }
      }
      S.save(d);
      toast('اتحفظت الروابط');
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
      if (S.configured()) {
        S.changePassword(oldP, newP).then(function () {
          toast('اتغيرت'); e.target.reset();
        }).catch(function () { toast('كلمة السر الحالية غلط أو الجديدة قصيرة (10 حروف على الأقل)'); });
        return;
      }
      S.hash(oldP).then(function (h) {
        if (h !== S.data().settings.adminPassHash) { toast('كلمة السر الحالية غلط'); return null; }
        return S.hash(newP).then(function (h2) {
          var d = S.data();
          d.settings.adminPassHash = h2;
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
      ['#customers', 'العملاء', 'كل عميل وأوردراته وواتسابه'],
      ['#content', 'المحتوى', 'نصوص الموقع والشريط المتحرك'],
      ['#settings', 'الإعدادات', 'بيانات المحل والشحن وكلمة السر'],
      ['#backup', 'النسخ الاحتياطي', 'تصدير واسترجاع البيانات']
    ];
    $('#view').innerHTML = [
      '<div class="panel panel--list">',
      rows.map(function (r) {
        return '<a class="m-row" href="' + r[0] + '"><span><b>' + r[1] + '</b><small>' + r[2] + '</small></span><i>‹</i></a>';
      }).join(''),
      '<a class="m-row" href="../index.html" target="_blank" rel="noopener"><span><b>فتح الموقع</b><small>يفتح المتجر في تاب جديد</small></span><i>↗</i></a>',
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

  function wireGlobalSearch() {
    var input = $('#globalSearch'), box = $('#globalResults');
    if (!input || input._wired) return;
    input._wired = 1;
    function hide() { box.hidden = true; box.innerHTML = ''; }
    input.addEventListener('input', function () {
      var q = input.value.trim().toLowerCase(), qd = q.replace(/[^\d]/g, '');
      if (q.length < 2) { hide(); return; }
      var d = S.data(), out = [];
      d.orders.filter(function (o) {
        return o.no.toLowerCase().indexOf(q) !== -1 || o.customer.name.toLowerCase().indexOf(q) !== -1 ||
          (qd && normPhone(o.customer.phone).indexOf(qd) !== -1);
      }).slice(0, 5).forEach(function (o) {
        out.push('<button data-gs-order="' + esc(o.id) + '"><b class="mono">' + esc(o.no) + '</b> ' + esc(o.customer.name) +
          ' <span>' + S.money(o.total) + ' · ' + (STATUS[o.status] || STATUS.new).label + '</span></button>');
      });
      d.customers.filter(function (c) {
        return c.name.toLowerCase().indexOf(q) !== -1 || (qd && normPhone(c.phone).indexOf(qd) !== -1);
      }).slice(0, 4).forEach(function (c) {
        out.push('<button data-gs-customer="' + esc(c.phone) + '"><b>' + esc(c.name) + '</b> <span class="mono">' + esc(c.phone) + '</span></button>');
      });
      S.products({ includeHidden: true }).filter(function (p) {
        return [p.name, p.nameAr, p.color, p.id].join(' ').toLowerCase().indexOf(q) !== -1;
      }).slice(0, 4).forEach(function (p) {
        out.push('<button data-gs-product="' + esc(p.id) + '"><b>' + esc(p.name) + '</b> <span>' + esc(p.color) + ' · مخزون ' + S.stockOf(p) + '</span></button>');
      });
      box.innerHTML = out.length ? out.join('') : '<div class="gsearch__none">مفيش نتائج</div>';
      box.hidden = false;
    });
    box.addEventListener('click', function (e) {
      var o = e.target.closest('[data-gs-order]'), c = e.target.closest('[data-gs-customer]'), p = e.target.closest('[data-gs-product]');
      hide(); input.value = '';
      if (o) orderDetail(o.getAttribute('data-gs-order'));
      else if (c) customerDrawer(c.getAttribute('data-gs-customer'));
      else if (p) productForm(p.getAttribute('data-gs-product'));
    });
    document.addEventListener('click', function (e) { if (!e.target.closest('.gsearch')) hide(); });
    document.addEventListener('keydown', function (e) {
      if (e.key === '/' && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)) {
        e.preventDefault(); input.focus();
      }
    });
  }

  function wire() {
    wireGlobalSearch();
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
        if (confirm('تحذف المنتج؟')) {
          Promise.resolve(S.deleteProduct(del.getAttribute('data-del')))
            .then(function () { viewProducts(); toast('اتحذف'); })
            .catch(function (err) { toast('الحذف فشل — ' + ((err && err.message) || 'جرب تاني')); });
        }
        return;
      }

      var dord = t.closest('[data-del-order]');
      if (dord) {
        /* inline confirm: native dialog is silently blocked in some
           PWA/embedded browsers, which made delete look dead */
        if (!dord.getAttribute('data-armed')) {
          dord.setAttribute('data-armed', '1');
          dord.textContent = 'متأكد؟ دوس تاني للحذف النهائي';
          setTimeout(function () {
            if (document.body.contains(dord)) {
              dord.removeAttribute('data-armed');
              dord.textContent = 'حذف الأوردر';
            }
          }, 5000);
          return;
        }
        var delId = dord.getAttribute('data-del-order');
        dord.disabled = true;
        dord.textContent = 'بيتحذف…';
        Promise.resolve(S.deleteOrder(delId)).then(function () {
          closeDrawer();
          render();
          toast('اتحذف الأوردر');
        }).catch(function (err) {
          dord.disabled = false;
          dord.removeAttribute('data-armed');
          dord.textContent = 'حذف الأوردر';
          toast('حذف الأوردر فشل — ' + ((err && err.message) || 'جرب تاني'));
        });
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
