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
      '      <h3>Cart</h3>',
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
      /* size advisor sheet, shared by product page and checkout */
      '<div class="adv-sheet" id="advSheet" hidden>',
      '  <div class="adv-sheet__panel" role="dialog" aria-modal="true" aria-label="Size advisor">',
      '    <div class="adv-sheet__head"><span class="mono">Size advisor</span><button type="button" id="advClose" aria-label="Close">✕</button></div>',
      '    <div class="adv-steps" id="advSteps"></div>',
      '    <div id="advBody"></div>',
      '  </div>',
      '</div>',
      /* search */
      '<div class="search" id="searchOverlay">',
      '  <button class="search__close" data-close-search aria-label="Close">✕</button>',
      '  <div class="search__in">',
      '    <input type="search" id="searchInput" placeholder="Search" autocomplete="off">',
      '    <div class="search__results" id="searchResults"></div>',
      '  </div>',
      '</div>',
      /* mobile menu */
      '<div class="mobile-menu" id="mobileMenu">',
      '  <button class="mobile-menu__close" data-close-menu aria-label="Close">✕</button>',
      '  <a href="shop.html">Shop</a>',
      '  <a href="shop.html?drop=winter">Winter 27</a>',
      '  <a href="about.html">About</a>',
      '  <a href="contact.html">Contact</a>',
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
      body.innerHTML = '<div class="empty">Your bag is empty.<br><span class="mono" style="opacity:.6">Nothing in the bag yet.</span></div>';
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
          '    <button class="line__remove" data-remove data-id="' + esc(l.id) + '" data-size="' + esc(l.size) + '">Remove</button>',
          '  </div>',
          '  <div class="line__price">' + S.money(l.lineTotal) + '</div>',
          '</div>'
        ].join('');
      }).join('');

      var t = S.totals(items);
      foot.innerHTML = [
        '<div class="sum"><span>Subtotal</span><span>' + S.money(t.subtotal) + '</span></div>',
        '<div class="sum"><span>Shipping</span><span>' + (t.shipping ? S.money(t.shipping) : 'Free') + '</span></div>',
        '<div class="sum sum--total"><span>Total</span><span>' + S.money(t.total) + '</span></div>',
        '<button class="btn btn--dark btn--block" id="goCheckout" style="margin-top:14px"><span>Checkout</span></button>'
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

  /* Find my size — full step flow like the reference: size chart, then
     height/weight, body shape (bust/stomach/hips), fit preference, result.
     Deterministic heuristic, not AI: BMI band gives a base size
     (S<20, M<22.5, L<25, XL<28, else XXL); tall/short, the three shape
     answers and fit preference each shift it, the oversized HOMEN cut
     shifts half a size down. Match % falls between sizes. Exchange
     within 14 days remains the real safety net. */
  var CHART = {
    S:   { chest: 112, length: 66, sleeve: 58, waist: 96 },
    M:   { chest: 118, length: 68, sleeve: 60, waist: 102 },
    L:   { chest: 124, length: 70, sleeve: 62, waist: 108 },
    XL:  { chest: 130, length: 72, sleeve: 64, waist: 114 },
    XXL: { chest: 136, length: 74, sleeve: 66, waist: 120 }
  };
  var advState = { step: 0, height: 175, weight: 75, bust: 0, stomach: 0, hips: 0, fit: 0 };
  var advProduct = null;
  var advApply = null;
  var advApplyLabel = 'Add to bag — size ';
  function advSheet() { return q('#advSheet'); }
  function advBodyEl() { return q('#advBody'); }

  function advOpen(open) {
    advSheet().hidden = !open;
    document.body.style.overflow = open ? 'hidden' : '';
    if (open) advRender();
  }
  function openSizeAdvisor(product, onApply, applyLabel) {
    advProduct = product;
    advApply = onApply;
    advApplyLabel = applyLabel || 'Add to bag — size ';
    advState.step = 0;
    advOpen(true);
  }
  document.addEventListener('click', function (e) {
    if (e.target.closest && e.target.closest('#advClose')) advOpen(false);
    else if (e.target === advSheet()) advOpen(false);
  });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && advSheet() && !advSheet().hidden) advOpen(false); });

  function advOpts(name, labels) {
    return '<div class="pd__adv-opts" data-adv="' + name + '">' + labels.map(function (l, i) {
      var v = i - 1;
      return '<button type="button" data-val="' + v + '"' + (advState[name] === v ? ' class="is-on"' : '') + '>' + l + '</button>';
    }).join('') + '</div>';
  }
  function advNav(backLabel, nextLabel) {
    return '<div class="adv-nav">' +
      (backLabel ? '<button type="button" class="adv-back" id="advBack">' + backLabel + '</button>' : '<span></span>') +
      '<button type="button" class="adv-next" id="advNext">' + nextLabel + '</button></div>';
  }
  function advResult() {
    var h = advState.height, w = advState.weight;
    var bmi = w / Math.pow(h / 100, 2);
    var score = bmi < 20 ? 0 : bmi < 22.5 ? 1 : bmi < 25 ? 2 : bmi < 28 ? 3 : 4;
    if (h >= 188) score += 0.5;
    if (h <= 162) score -= 0.5;
    score += (advState.bust + advState.stomach + advState.hips) / 3 * 0.5;
    score += advState.fit * 0.5 - 0.5; /* oversized cut */
    var idx = Math.max(0, Math.min(S.SIZES.length - 1, Math.round(score)));
    var size = S.SIZES[idx];
    var match = Math.round(96 - Math.abs(score - idx) * 24);
    var otherIdx = idx + (score > idx ? 1 : -1);
    var between = Math.abs(score - idx) >= 0.3 && otherIdx >= 0 && otherIdx < S.SIZES.length ? S.SIZES[otherIdx] : null;
    var inStock = ((advProduct.sizes && advProduct.sizes[size]) || 0) > 0;
    var nearest = null;
    if (!inStock) {
      for (var d = 1; d < S.SIZES.length && !nearest; d++) {
        [idx + d, idx - d].forEach(function (j) {
          if (!nearest && j >= 0 && j < S.SIZES.length && ((advProduct.sizes && advProduct.sizes[S.SIZES[j]]) || 0) > 0) nearest = S.SIZES[j];
        });
      }
    }
    return { size: size, match: match, between: between, inStock: inStock, nearest: nearest };
  }
  function advRender() {
    var step = advState.step;
    q('#advSteps').innerHTML = [0, 1, 2, 3].map(function (i) {
      return '<span class="' + (i <= step ? 'is-on' : '') + '"></span>';
    }).join('');
    if (step === 0) {
      advBodyEl().innerHTML =
        '<h3 class="adv-title">Size chart</h3>' +
        '<p class="adv-sub">Who reads a size chart? Glance at it, or let us find your size.</p>' +
        '<div class="adv-chart"><table><thead><tr><th></th>' + S.SIZES.map(function (s) { return '<th>' + s + '</th>'; }).join('') + '</tr></thead><tbody>' +
        [['Chest (cm)', 'chest'], ['Length (cm)', 'length'], ['Sleeve (cm)', 'sleeve'], ['Waist (cm)', 'waist']].map(function (row) {
          return '<tr><td>' + row[0] + '</td>' + S.SIZES.map(function (s) { return '<td>' + CHART[s][row[1]] + '</td>'; }).join('') + '</tr>';
        }).join('') +
        '</tbody></table></div>' +
        '<p class="adv-note">Garment measurements laid flat. The cut is oversized by design.</p>' +
        advNav('', 'Find my size');
    } else if (step === 1) {
      advBodyEl().innerHTML =
         '<h3 class="adv-title">Find my size</h3><p class="adv-sub">Let’s find your fit. Your answers stay on this device — nothing is sent or saved.</p>' +
        '<label class="pd__adv-field"><span>Height — <b id="advHeightVal">' + advState.height + '</b> cm</span>' +
        '<input id="advHeight" type="range" min="140" max="210" value="' + advState.height + '"></label>' +
        '<label class="pd__adv-field"><span>Weight — <b id="advWeightVal">' + advState.weight + '</b> kg</span>' +
        '<input id="advWeight" type="range" min="40" max="160" value="' + advState.weight + '"></label>' +
        advNav('Back', 'Next');
      q('#advHeight').addEventListener('input', function (e) { advState.height = Number(e.target.value); q('#advHeightVal').textContent = advState.height; });
      q('#advWeight').addEventListener('input', function (e) { advState.weight = Number(e.target.value); q('#advWeightVal').textContent = advState.weight; });
    } else if (step === 2) {
      advBodyEl().innerHTML =
        '<h3 class="adv-title">Your shape</h3><p class="adv-sub">Pick the closest in each row.</p>' +
        '<div class="pd__adv-lbl">Bust</div>' + advOpts('bust', ['Slimmer', 'Average', 'Broader']) +
        '<div class="pd__adv-lbl">Stomach</div>' + advOpts('stomach', ['Flatter', 'Average', 'Rounder']) +
        '<div class="pd__adv-lbl">Hips</div>' + advOpts('hips', ['Narrower', 'Average', 'Fuller']) +
        advNav('Back', 'Next');
    } else if (step === 3) {
      advBodyEl().innerHTML =
        '<h3 class="adv-title">How do you like it to fit?</h3><p class="adv-sub">The piece is oversized — how do you want it on you?</p>' +
        advOpts('fit', ['Close', 'As designed', 'Relaxed']) +
        advNav('Back', 'See my size');
    } else {
      var r = advResult();
      var applySize = r.inStock ? r.size : r.nearest;
      advBodyEl().innerHTML =
        '<div class="mono adv-kicker">Your size</div>' +
        '<div class="adv-result">' + r.size + '</div>' +
        '<div class="adv-match">' + r.match + '% fit match</div>' +
        '<p class="adv-sub">' + (r.between
          ? 'Between ' + [r.size, r.between].sort(function (a, b) { return S.SIZES.indexOf(a) - S.SIZES.indexOf(b); }).join(' and ') +
            ' — the smaller sits closer, the larger gives more ease. We recommend ' + r.size + '.'
          : 'Your closest size is ' + r.size + ' in this oversized cut.') + '</p>' +
        (r.inStock ? '' : '<p class="adv-sub">Size ' + r.size + ' is sold out right now.' + (r.nearest ? ' Nearest available: ' + r.nearest + '.' : ' Every size is sold out right now.') + '</p>') +
        '<p class="adv-note">A recommendation, not a guarantee — exchange within 14 days if it isn’t right.</p>' +
        (applySize ? '<button type="button" class="adv-next adv-add" id="advAdd">' + advApplyLabel + applySize + '</button>' : '') +
        advNav('Start over', 'Close');
      var add = q('#advAdd');
      if (add) add.addEventListener('click', function () {
        advOpen(false);
        if (advApply) advApply(applySize);
      });
    }
    qa('.pd__adv-opts', advBodyEl()).forEach(function (group) {
      group.addEventListener('click', function (e) {
        var b = e.target.closest('button');
        if (!b) return;
        advState[group.getAttribute('data-adv')] = Number(b.getAttribute('data-val'));
        group.querySelectorAll('button').forEach(function (x) { x.classList.toggle('is-on', x === b); });
      });
    });
    var back = q('#advBack');
    if (back) back.addEventListener('click', function () {
      advState.step = advState.step >= 4 ? 0 : Math.max(0, advState.step - 1);
      advRender();
    });
    q('#advNext').addEventListener('click', function () {
      if (advState.step >= 4) { advOpen(false); return; }
      advState.step += 1;
      advRender();
    });
  }


  /* ---------------- checkout ---------------- */

  var GOVS = ['Cairo', 'Giza', 'Alexandria', 'Qalyubia', 'Sharqia', 'Dakahlia', 'Monufia', 'Gharbia', 'Kafr El Sheikh', 'Beheira', 'Damietta', 'Port Said', 'Ismailia', 'Suez', 'North Sinai', 'South Sinai', 'Faiyum', 'Beni Suef', 'Minya', 'Asyut', 'Sohag', 'Qena', 'Luxor', 'Aswan', 'Red Sea', 'New Valley', 'Matrouh'];

  function openCheckout() {
    var modal = q('#checkoutModal');
    /* a fresh id for every checkout: two orders placed in the same visit are
       two orders, and a retried submit inside one checkout is still one */
    if (modal) modal._orderId = 'o-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
    var items = S.cartDetailed();
    if (!items.length) { toast('Your bag is empty'); return; }
    var t = S.totals(items);
    var st = q('#checkoutStage');

    /* A transfer is offered only when the shop has said where to send it. A
       method with nothing behind it is not shown at all, so nobody is ever
       handed a payment option they cannot complete. */
    var paySet = S.data().settings;
    var payMethods = [{ id: 'cod', label: 'Cash on delivery' }];
    var instaHandle = String(paySet.instapayHandle || '').trim();
    var instaLink = String(paySet.instapayLink || '').trim();
    var vodaNumber = String(paySet.vodafoneNumber || '').trim();
    var payNote = String(paySet.paymentNote || '').trim();
    /* a link counts only over https: a plain-http or half-written address is
       not a place to send money, so it is not offered and not printed */
    if (!/^https:\/\/[^ ]+$/i.test(instaLink)) instaLink = '';
    if (instaHandle || instaLink) {
      payMethods.push({ id: 'instapay', label: 'InstaPay (transfer)', dest: instaHandle || instaLink, href: instaLink });
    }
    if (vodaNumber) payMethods.push({ id: 'vodafone', label: 'Vodafone Cash', dest: vodaNumber, href: '' });
    st.innerHTML = [
      '<div class="mono" style="color:var(--mute);margin-bottom:8px">Checkout</div>',
      '<h3>Delivery details</h3>',
      /* size check inside checkout, like the reference: confirm or change
         each piece's size with the advisor before the order is sent */
      '<div class="co-sizes">',
      '  <div class="mono" style="color:var(--mute);margin:4px 0 8px">Confirm your size before you finish — Find my size</div>',
      items.map(function (l, i) {
        return '<div class="co-size-row">' +
          '<span class="co-size-row__name">' + esc(l.name) + ' — ' + esc(l.color) + ' × ' + l.qty + '</span>' +
          '<span class="co-size-row__size" data-co-size="' + i + '">Size ' + esc(l.size) + '</span>' +
          '<button type="button" class="co-size-row__btn" data-co-adv="' + i + '">Not sure of your size? Find it</button>' +
          '</div>';
      }).join(''),
      '</div>',
      '<form id="checkoutForm" novalidate>',
      '  <div class="field" data-f="name"><label>Full name *</label><input name="name" required autocomplete="name"><div class="field__err"></div></div>',
      '  <div class="row2">',
      '    <div class="field" data-f="phone"><label>Mobile number *</label><input name="phone" inputmode="tel" placeholder="01xxxxxxxxx" required><div class="field__err"></div></div>',
      '    <div class="field"><label>Second number (optional)</label><input name="altPhone" inputmode="tel"></div>',
      '  </div>',
      '  <div class="field" data-f="governorate"><label>Governorate *</label><select name="governorate" required><option value="">Choose</option>' +
        GOVS.map(function (g) { return '<option>' + g + '</option>'; }).join('') + '</select><div class="field__err"></div></div>',
      '  <div class="field" data-f="address"><label>Full address *</label><textarea name="address" required placeholder="Street, building, floor, landmark"></textarea><div class="field__err"></div></div>',
      '  <div class="field"><label>Notes (optional)</label><textarea name="notes" placeholder="Best delivery time, backup size..."></textarea></div>',
      '  <div class="mono" style="color:var(--mute);margin:6px 0 8px">Payment method</div>',
      '  <div class="pay-opts">' + payMethods.map(function (m, i) {
        return '<label class="pay-opt' + (i === 0 ? ' is-on' : '') + '"><input type="radio" name="payment" value="' + m.id + '"' +
          (i === 0 ? ' checked' : '') + '> ' + m.label + '</label>';
      }).join('') + '</div>',
      '  <div id="payDest" style="display:none;margin-top:12px;padding-top:12px;border-top:1px solid var(--line)">',
      '    <div class="mono" style="font-size:10.5px;color:var(--mute);letter-spacing:.08em">// TRANSFER TO</div>',
      '    <div id="payDestVal" style="font-size:14.5px;margin-top:5px;line-height:1.5"></div>',
      '    <div id="payNote" style="font-size:11.5px;color:var(--mute);margin-top:6px;line-height:1.6"></div>',
      '  </div>',
      '  <div class="sum"><span>Subtotal</span><span>' + S.money(t.subtotal) + '</span></div>',
      '  <div class="sum"><span>Shipping</span><span>' + (t.shipping ? S.money(t.shipping) : 'Free') + '</span></div>',
      '  <div class="sum sum--total"><span>Total due</span><span>' + S.money(t.total) + '</span></div>',
      '  <button type="submit" class="btn btn--dark btn--block" style="margin-top:16px"><span>Prepare order for WhatsApp</span></button>',
      '  <p style="font-size:11.5px;color:var(--mute);margin:12px 0 0;line-height:1.6">Your order goes to WhatsApp ' + esc(S.data().settings.whatsappDisplay) + ' in the next step — press send there so it reaches us and gets confirmed. Without that step, the order does not arrive.</p>',
      '</form>'
    ].join('');

    q('#checkoutModal').classList.add('is-open');
    document.body.classList.add('is-locked');
    closeCart();

    /* the destination of the method being chosen, or nothing at all */
    function paintDest() {
      var picked = qa('.pay-opt input', st).filter(function (r) { return r.checked; })[0];
      var m = payMethods.filter(function (x) { return picked && x.id === picked.value; })[0];
      var box = q('#payDest', st);
      var val = q('#payDestVal', st);
      var note = q('#payNote', st);
      if (!box || !val || !note) return;
      if (!m || !m.dest) {
        box.style.display = 'none';
        val.innerHTML = '';
        note.textContent = '';
        return;
      }
      box.style.display = 'block';
      val.innerHTML = m.href
        ? '<a href="' + esc(m.href) + '" target="_blank" rel="noopener" dir="ltr" style="text-decoration:underline">' + esc(m.dest) + '</a>'
        : '<span class="mono" dir="ltr">' + esc(m.dest) + '</span>';
      note.textContent = payNote;
    }

    qa('.pay-opt input', st).forEach(function (r) {
      r.addEventListener('change', function () {
        qa('.pay-opt', st).forEach(function (p) { p.classList.remove('is-on'); });
        r.closest('.pay-opt').classList.add('is-on');
        paintDest();
      });
    });
    paintDest();

    qa('[data-co-adv]', st).forEach(function (btn) {
      btn.addEventListener('click', function () {
        var i = Number(btn.getAttribute('data-co-adv'));
        var line = items[i];
        var prod = S.product(line.id);
        if (!prod) return;
        openSizeAdvisor(prod, function (size) {
          S.changeCartSize(line.id, line.size, size);
          line.size = size;
          var lbl = q('[data-co-size="' + i + '"]', st);
          if (lbl) lbl.textContent = 'Size ' + size;
          toast('Size ' + size + ' set on your order');
          renderCart();
        }, 'Set this size on my order — size ');
      });
    });

    q('#checkoutForm').addEventListener('submit', submitOrder);
    qa('#checkoutForm input, #checkoutForm select, #checkoutForm textarea', st).forEach(function (el) {
      ['input', 'change'].forEach(function (ev) {
        el.addEventListener(ev, function () { if (el.name) fieldError(el.name, ''); });
      });
    });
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

    if (name.length < 3) { fieldError('name', 'Enter your full name'); ok = false; }
    if (!/^01[0-9]{9}$/.test(phone)) { fieldError('phone', 'An 11-digit Egyptian number starting 01'); ok = false; }
    if (!gov) { fieldError('governorate', 'Choose your governorate'); ok = false; }
    if (address.length < 8) { fieldError('address', 'Enter your full address'); ok = false; }
    if (!ok) return;

    var res = S.createOrder({
      /* the id is minted once, when the form opens, and reused if the submit is
         retried: the same id arriving twice is a no-op, not a second order */
      id: q('#checkoutModal')._orderId,
      name: name,
      phone: phone,
      altPhone: (fd.get('altPhone') || '').trim(),
      governorate: gov,
      address: address,
      notes: (fd.get('notes') || '').trim(),
      payment: fd.get('payment') || 'cod',
      source: (function(){ try{ var q=new URLSearchParams(location.search); var src=(q.get('utm_source')||q.get('source')||sessionStorage.getItem('homen_source')||'site').toLowerCase(); if(['facebook','instagram','tiktok','whatsapp'].indexOf(src)>=0){sessionStorage.setItem('homen_source',src);return src;} }catch(e){} return 'site'; })()
    });

    if (!res.ok) { toast(res.error || 'Something went wrong'); return; }

    var o = res.order;

    /* With a database the shop checks the order itself, and it can refuse one:
       a price that moved, a piece that is gone. The customer is not told the
       order is ready to send until the shop has taken it. With no database
       there is nothing to wait for. */
    if (res.pushed) {
      q('#checkoutStage').innerHTML = [
        '<div class="mono" style="color:var(--mute)">One step left</div>',
        '<h3>Confirming your order…</h3>'
      ].join('');
      res.pushed.then(function (verdict) {
        if (verdict && verdict.status === 'rejected') {
          /* nothing was placed: the pieces go back in the bag and the reason is
             on the screen, not swallowed */
          (o.items || []).forEach(function (l) { S.addToCart(l.id, l.size, l.qty); });
          S.deleteOrder(o.id);
          showOrderFailed(S.orderError(verdict));
          return;
        }
        showOrderDone(o);
      });
      return;
    }

    showOrderDone(o);
  }

  function showOrderDone(o) {
    var wa = S.waLink(S.orderMessage(o));

    q('#checkoutStage').innerHTML = [
      '<div class="mono" style="color:var(--mute)">One step left</div>',
      '<h3>Your order is ready — send it on WhatsApp to confirm</h3>',
      '<p style="font-size:14px;line-height:1.7;color:#444">Order number <b>' + esc(o.no) + '</b><br>',
      'Total ' + S.money(o.total) + ' — ' + ({ cod: 'Cash on delivery', instapay: 'InstaPay', vodafone: 'Vodafone Cash' }[o.payment] || o.payment) + '</p>',
      '<p style="font-size:13px;color:#666;line-height:1.7">Your order has not reached us yet. Tap below to open WhatsApp with the full order ready — press send there, and we will confirm it and set a delivery time.</p>',
      '<a class="btn btn--dark btn--block" href="' + wa + '" target="_blank" rel="noopener" style="margin-top:8px"><span>Send order on WhatsApp</span></a>',
      '<button class="btn btn--block" data-close-checkout style="margin-top:10px;border-color:#0b0b0b;color:#0b0b0b;background:transparent"><span>Close</span></button>'
    ].join('');

    renderCart();
    document.dispatchEvent(new CustomEvent('homen:order', { detail: o }));
  }

  /* The shop refused the order. Say so, say why, and leave the bag as it was. */
  function showOrderFailed(msg) {
    q('#checkoutStage').innerHTML = [
      '<div class="mono" style="color:var(--mute)">Not placed</div>',
      '<h3>Order not placed</h3>',
      '<p style="font-size:14px;line-height:1.7;color:#444">' + esc(msg) + '</p>',
      '<button class="btn btn--dark btn--block" data-close-checkout style="margin-top:12px"><span>OK</span></button>'
    ].join('');
    renderCart();
  }

  function closeCheckout() {
    q('#checkoutModal').classList.remove('is-open');
    document.body.classList.remove('is-locked');
  }

  /* ---------------- product cards ---------------- */


  /* one card per style: a style is the name plus its print, so a printed
     hoodie and a plain hoodie in the same colour stay separate products */
  function variantOf(p) {
    if (!p) return '';
    if (p.variant) return String(p.variant);
    var id = String(p.id || '');
    if (/arabic/.test(id)) return 'arabic';
    if (/mask/.test(id)) return 'mask';
    if (/plain/.test(id)) return 'plain';
    /* no print marker and not a set: it is the plain piece */
    return p.category === 'sets' ? '' : 'plain';
  }
  function variantLabel(p) {
    var v = variantOf(p);
    if (v === 'arabic') return 'Arabic calligraphy';
    if (v === 'mask') return 'Balaclava print';
    if (v === 'plain') return 'Plain';
    return '';
  }
  function styleKey(p) { return String(p.name) + '|' + variantOf(p); }
  function styleSiblings(p) {
    return S.products().filter(function (x) { return styleKey(x) === styleKey(p); });
  }
  function styleReps(list) {
    var seen = {}, out = [];
    (list || []).forEach(function (p) {
      var k = styleKey(p);
      if (!seen[k]) { seen[k] = 1; out.push(p); }
    });
    return out;
  }

  /* The model switch: which photo a card leads with. Remembered like the
     density control, and honest about a product that has no on-model shot. */
  function modelOn() {
    try { return localStorage.getItem('homen.model') === '1'; } catch (e) { return false; }
  }

  function anyModel() {
    return S.products({ includeHidden: true }).some(function (p) { return !!S.imagesOf(p).model; });
  }

  var CARD_RENDERERS = [];
  function repaintCards() { CARD_RENDERERS.forEach(function (f) { try { f(); } catch (e) {} }); }

  function paintModelSwitches() {
    qa('[data-model-switch]').forEach(function (b) {
      b.setAttribute('aria-checked', modelOn() ? 'true' : 'false');
      b.setAttribute('aria-label', modelOn() ? 'On model' : 'Flat lay');
    });
    var none = !anyModel();
    qa('.model-note').forEach(function (n) {
      n.classList.toggle('is-on', modelOn() && none);
    });
  }

  function cardHTML(p) {
    var im = S.imagesOf(p);
    var flat = im.flat;
    /* the on-model shot, where one exists, is the second photo the card flips to */
    var flip = im.model || (im.flip && im.flip !== flat ? im.flip : '');
    /* in model view the on-model shot leads and the flat shot becomes the flip.
       A product with no on-model shot keeps its flat shot and says so, quietly,
       rather than showing the same photograph twice. */
    var leadsWithModel = modelOn() && !!im.model;
    var lead = leadsWithModel ? im.model : flat;
    if (leadsWithModel) flip = flat;
    var soldOut = !Object.keys(p.sizes || {}).some(function (k) { return p.sizes[k] > 0; });
    var off = p.compareAt > p.price ? Math.round((1 - p.price / p.compareAt) * 100) : 0;
    var labels = soldOut ? '<span class="card__label">SOLD OUT</span>' : (off ? '<span class="card__label">SALE</span>' : '');
    var sibs = styleSiblings(p);
    var colors = sibs.length;
    var href = 'product.html?id=' + encodeURIComponent(p.id);
    var swatches = sibs.slice(0, 4).map(function (x) {
      var hex = S.colourHex ? S.colourHex(x.color) : null;
      var paint = hex ? '--sw:' + hex : '--sw-img:url(' + esc(S.imagesOf(x).flat) + ')';
      return '<button class="card__sw' + (x.id === p.id ? ' is-on' : '') + '" type="button" data-swap="' + esc(x.id) +
        '" style="' + paint + '" title="' + esc(x.color) +
        '" aria-label="' + esc(x.color) + '"' + (x.id === p.id ? ' aria-pressed="true"' : ' aria-pressed="false"') + '></button>';
    }).join('');

    return [
      '<article class="card' + (flip ? ' card--flip' : '') + '" data-product="' + esc(p.id) + '">',
      '  <a class="card__media" href="' + href + '" aria-label="' + esc(p.name + ' ' + p.color) + '">',
      '    <span class="card__labels">' + labels + '</span>',
      '    <img class="card__shot card__shot--flat" src="' + esc(lead) + '" alt="' + esc(p.name + ' ' + p.color) + '" loading="lazy">',
      flip ? '    <img class="card__shot card__shot--flip" src="' + esc(flip) + '" alt="" loading="lazy">' : '',
      flip ? '    <span class="card__dots" aria-hidden="true"><i></i><i></i></span>' : '',
      off ? '    <span class="card__off">' + off + '% OFF</span>' : '',
      '  </a>',
      '  <button class="card__quick" type="button" data-quick="' + esc(p.id) + '" aria-label="Choose a size for ' + esc(p.name + ' ' + p.color) + '"' + (soldOut ? ' aria-disabled="true"' : '') + '>',
      '    <svg width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden="true"><path d="M7 1v12M1 7h12" stroke="currentColor" stroke-width="1.6"/></svg>',
      '  </button>',
      '  <div class="card__body">',
      '    <a class="card__name" href="' + href + '">' + esc(p.name) + '</a>',
      variantLabel(p) ? '    <span class="card__variant">' + esc(variantLabel(p)) + '</span>' : '',
      '    <div class="card__swatches">' + swatches + '<span class="card__cname">' + esc(p.color) + '</span>' + (colors > 4 ? '<span class="card__more">+' + (colors - 4) + '</span>' : (colors > 1 ? '<span class="card__more">' + colors + ' Colours</span>' : '')) + '</div>',
      '    <p class="card__desc">' + esc(p.desc || '').replace(/([\u0600-\u06FF]+(?: [\u0600-\u06FF]+)*)/g, '<span class="ar-inline" lang="ar" dir="rtl">$1</span>') + '</p>',
      '    <div class="card__price">' + (p.compareAt > p.price ? '<s>' + S.money(p.compareAt) + '</s>' : '') + '<span>' + S.money(p.price) + '</span></div>',
      /* the mark only means something when the catalogue is mixed: some pieces
         switched to an on-model shot and this one could not. When nothing has
         one, the single line under the toolbar carries the fact alone. */
      (modelOn() && !im.model && anyModel()) ? '    <span class="card__nomodel">No on-model photo</span>' : '',
      '  </div>',
      '</article>'
    ].join('\n');
  }


  /* ---------------- size sheet ---------------- */
  var SIZE_ORDER = ['XS', 'S', 'M', 'L', 'XL', 'XXL', '3XL'];

  function openSizeSheet(p, onPick) {
    var host = q('#sizeSheet');
    if (!host) {
      host = document.createElement('div');
      host.id = 'sizeSheet';
      host.className = 'sizesheet';
      host.innerHTML = [
        '<div class="sizesheet__panel" role="dialog" aria-modal="true" tabindex="-1" aria-labelledby="sizeSheetName">',
        '  <div class="sizesheet__head">',
        '    <span class="sizesheet__name" id="sizeSheetName"></span>',
        '    <button class="sizesheet__x" type="button" data-sheet-close aria-label="Close">',
        '      <svg width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden="true"><path d="M1 1l12 12M13 1L1 13" stroke="currentColor" stroke-width="1.2"/></svg>',
        '    </button>',
        '  </div>',
        '  <p class="sizesheet__hint">Choose your size</p>',
        '  <div class="sizesheet__grid" id="sizeSheetGrid"></div>',
        '</div>'
      ].join('\n');
      document.body.appendChild(host);
      host.addEventListener('click', function (e) {
        if (e.target === host || e.target.closest('[data-sheet-close]')) closeSizeSheet();
      });
      host.addEventListener('click', function (e) {
        var b = e.target.closest('[data-size-pick]');
        if (!b || b.getAttribute('aria-disabled') === 'true') return;
        var prod = S.product(b.getAttribute('data-size-pick'));
        var size = b.getAttribute('data-size');
        if (!prod || !size) return;
        if (host._pick) { host._pick(size); closeSizeSheet(); return; }
        S.addToCart(prod.id, size, 1);
        renderCart();
        toast('Added to bag — size ' + size);
        closeSizeSheet();
      });
      document.addEventListener('keydown', function (e) {
        if (e.key === 'Escape') closeSizeSheet();
      });
    }
    var sizes = p.sizes || {};
    var keys = Object.keys(sizes).sort(function (a, b) {
      var ia = SIZE_ORDER.indexOf(a), ib = SIZE_ORDER.indexOf(b);
      if (ia < 0) ia = 99;
      if (ib < 0) ib = 99;
      return ia - ib;
    });
    q('#sizeSheetName').textContent = p.name + ' — ' + p.color;
    host._pick = typeof onPick === 'function' ? onPick : null;
    q('#sizeSheetGrid').innerHTML = keys.map(function (k) {
      var out = !(sizes[k] > 0);
      return '<button class="sizesheet__size" type="button" data-size-pick="' + esc(p.id) + '" data-size="' + esc(k) + '"' +
        (out ? ' aria-disabled="true" disabled' : '') + '>' + esc(k) + '</button>';
    }).join('');
    host.classList.add('is-open');
    document.body.classList.add('is-locked');
    var panel = host.querySelector('.sizesheet__panel');
    if (panel) setTimeout(function () { panel.focus(); }, 60);
  }

  function closeSizeSheet() {
    var host = q('#sizeSheet');
    if (host) host.classList.remove('is-open');
    document.body.classList.remove('is-locked');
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
    }).join('') : '<div class="search__row"><span>No results</span><span></span></div>';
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


  /* ---------------- product-card photo flip ----------------
     Each card owns its photo state. Hover is deliberately suppressed while
     the page moves under a stationary pointer, and it stays suppressed
     after scrolling stops until the pointer itself moves again; otherwise
     successive cards passing under the cursor appear to change together.
     A touch swipe is tracked by pointerId and can only flip its own card.
     When a swiped card leaves the viewport it returns to its first photo,
     so flipped cards do not accumulate across the grid. */
  var cardFlipReady = false;
  function initCardFlip() {
    if (cardFlipReady) return;
    cardFlipReady = true;

    var fineHover = window.matchMedia &&
      window.matchMedia('(hover: hover) and (pointer: fine)');
    var scrollTimer = null;
    var awaitingPointerMove = false;
    var lastPointer = null;
    var scrollEndPointer = null;

    function suppressHoverFlip() {
      document.body.classList.add('is-scrolling', 'hover-flip-suppressed');
      awaitingPointerMove = false;
      clearTimeout(scrollTimer);
      scrollTimer = setTimeout(function () {
        document.body.classList.remove('is-scrolling');
        scrollEndPointer = lastPointer;
        awaitingPointerMove = true;
      }, 180);
    }
    /* capture also catches nested scrollers, not only the window */
    document.addEventListener('scroll', suppressHoverFlip, { passive: true, capture: true });
    document.addEventListener('pointermove', function (e) {
      if (e.pointerType && e.pointerType !== 'mouse' && e.pointerType !== 'pen') return;
      var moved = !lastPointer ||
        Math.abs(e.clientX - lastPointer.x) > 2 ||
        Math.abs(e.clientY - lastPointer.y) > 2;
      lastPointer = { x: e.clientX, y: e.clientY };
      if (!awaitingPointerMove || !moved) return;
      if (scrollEndPointer &&
          Math.abs(e.clientX - scrollEndPointer.x) <= 2 &&
          Math.abs(e.clientY - scrollEndPointer.y) <= 2) return;
      awaitingPointerMove = false;
      document.body.classList.remove('hover-flip-suppressed');
    }, { passive: true });

    /* reset a swiped card once it is fully off screen */
    var observedCards = typeof WeakSet === 'function' ? new WeakSet() : null;
    var cardObserver = 'IntersectionObserver' in window ? new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (!en.isIntersecting) en.target.classList.remove('is-flipped');
      });
    }, { threshold: 0 }) : null;
    function observeFlipCards(root) {
      if (!cardObserver || !root || !root.querySelectorAll) return;
      var cards = [];
      if (root.classList && root.classList.contains('card--flip')) cards.push(root);
      qa('.card--flip', root).forEach(function (card) { cards.push(card); });
      cards.forEach(function (card) {
        if (observedCards) {
          if (observedCards.has(card)) return;
          observedCards.add(card);
        }
        cardObserver.observe(card);
      });
    }
    observeFlipCards(document);
    if ('MutationObserver' in window && document.body) {
      new MutationObserver(function (mutations) {
        mutations.forEach(function (mutation) {
          Array.prototype.forEach.call(mutation.addedNodes, observeFlipCards);
        });
      }).observe(document.body, { childList: true, subtree: true });
    }

    /* touch/pen tap or swipe: pointerId -> that pointer's card only.
       There is no hover on a phone, so a tap on the photo flips it and a
       second tap flips it back; a clear horizontal swipe does the same.
       Either gesture suppresses the card link's click, so flipping never
       opens the product by accident (the product name still opens it).
       A vertical drag is left to the browser: touch-action: pan-y turns
       it into page scroll and pointercancel clears the gesture, so
       scrolling from the photo neither flips nor navigates. */
    var activeSwipes = {};
    var suppressClickUntil = typeof WeakMap === 'function' ? new WeakMap() : null;
    document.addEventListener('pointerdown', function (e) {
      if (e.pointerType === 'mouse') return;
      var media = e.target.closest ? e.target.closest('.card__media') : null;
      var card = media ? media.closest('.card--flip') : null;
      if (!card || !media.querySelector('.card__shot--flip')) return;
      activeSwipes[e.pointerId] = { x: e.clientX, y: e.clientY, t: Date.now(), card: card };
    }, { passive: true });
    document.addEventListener('pointerup', function (e) {
      var swipe = activeSwipes[e.pointerId];
      if (!swipe) return;
      delete activeSwipes[e.pointerId];
      var dx = e.clientX - swipe.x, dy = e.clientY - swipe.y;
      var tap = Math.abs(dx) <= 10 && Math.abs(dy) <= 10 && Date.now() - swipe.t < 600;
      var horizontalSwipe = Math.abs(dx) > 24 && Math.abs(dx) > Math.abs(dy) * 1.2;
      if (tap || horizontalSwipe) {
        swipe.card.classList.toggle('is-flipped');
        if (suppressClickUntil) suppressClickUntil.set(swipe.card, Date.now() + 700);
      }
    }, { passive: true });
    document.addEventListener('pointercancel', function (e) {
      delete activeSwipes[e.pointerId];
    }, { passive: true });
    document.addEventListener('click', function (e) {
      if (!suppressClickUntil || !e.target.closest) return;
      var card = e.target.closest('.card--flip');
      if (card && (suppressClickUntil.get(card) || 0) > Date.now()) {
        e.preventDefault();
        e.stopPropagation();
      }
    }, true);

    /* fineHover is enforced in CSS; keeping the query here documents the
       same boundary for the scroll/pointer state above. */
    void fineHover;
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

    function socialUrl(value) {
      try {
        var u = new URL(String(value || '').trim());
        return /^https?:$/.test(u.protocol) ? u.href : '';
      } catch (e) { return ''; }
    }
    qa('[data-setting]').forEach(function (el) {
      var key = el.getAttribute('data-setting');
      if (el.tagName === 'A' && key === 'whatsapp') {
        el.href = socialUrl(s.whatsappLink) || ('https://wa.me/' + S.waNumber());
      } else if (el.tagName === 'A' && ['facebook', 'instagram', 'tiktok'].includes(key)) {
        var url = socialUrl(s[key]);
        var item = el.closest('li') || el;
        if (!url) { item.hidden = true; return; }
        item.hidden = false;
        el.href = url;
        if (key === 'instagram' && /^@/.test(el.textContent.trim())) {
          var handle = new URL(url).pathname.split('/').filter(Boolean)[0];
          if (handle) el.textContent = '@' + handle;
        }
      } else if (s[key] != null) {
        el.textContent = s[key];
        if (key === 'whatsappDisplay' && el.tagName === 'A') {
          el.href = socialUrl(s.whatsappLink) || ('https://wa.me/' + S.waNumber());
        }
      }
    });

    var imgs = c.images || {};
    qa('[data-img-key]').forEach(function (el) {
      var src = imgs[el.getAttribute('data-img-key')];
      if (!src) return;
      if (el.tagName === 'IMG') {
        el.src = src;
        var pic = el.closest('picture');
        if (pic) qa('source', pic).forEach(function (so) { so.remove(); });
      } else {
        el.style.backgroundImage = 'url("' + src + '")';
      }
    });

    var hero = q('.hero__media');
    if (hero && !hero.querySelector('picture')) hero.style.backgroundImage = 'url("' + (hero.getAttribute('data-img') || 'hero-desert.webp') + '")';
  }

  /* ---------------- page inits ---------------- */

  function initHome() {
    var grid = q('#featuredGrid');
    var more = q('#allGrid');
    function paintHome() {
      if (grid) grid.innerHTML = styleReps(S.products({ featured: true })).slice(0, 4).map(cardHTML).join('');
      if (more) more.innerHTML = styleReps(S.products()).slice(0, 8).map(cardHTML).join('');
    }
    paintHome();
    CARD_RENDERERS.push(paintHome);
    observeReveal();
  }

  function initShop() {
    var params = new URLSearchParams(location.search);
    var state = { cat: params.get('cat') || 'all', sort: params.get('sort') || 'new', term: '', size: 'all' };

    var grid = q('#shopGrid');
    var count = q('#shopCount');
    var all = S.products();

    // category line with counts
    var line = q('#catLine');
    if (line) {
      var cats = [{ id: 'all', label: 'View all' }, { id: 'hoodies', label: 'Hoodies' }, { id: 'sets', label: 'Sets' }];
      line.innerHTML = cats.map(function (c) {
        var pool = styleReps(all);
        var n = c.id === 'all' ? pool.length : pool.filter(function (p) { return p.category === c.id; }).length;
        return '<button class="catline__link" data-cat="' + c.id + '">' + c.label + '<sup>' + n + '</sup></button>';
      }).join('');
    }

    function paint() {
      var list = all.slice();
      if (state.cat !== 'all') list = list.filter(function (p) { return p.category === state.cat; });
      if (state.size !== 'all') list = list.filter(function (p) { return (p.sizes || {})[state.size] > 0; });
      if (state.term) {
        list = list.filter(function (p) {
          return (p.name + ' ' + p.color + ' ' + (p.nameAr || '')).toLowerCase().indexOf(state.term.toLowerCase()) > -1;
        });
      }
      if (state.sort === 'price-asc') list.sort(function (a, b) { return a.price - b.price; });
      else if (state.sort === 'price-desc') list.sort(function (a, b) { return b.price - a.price; });
      else if (state.sort === 'name') list.sort(function (a, b) { return a.name.localeCompare(b.name); });

      var cards = styleReps(list);
      grid.innerHTML = cards.length ? cards.map(cardHTML).join('') :
        '<div class="empty" style="grid-column:1/-1">No pieces in this section.</div>';
      if (count) count.textContent = cards.length;
      if (toolbarCount) toolbarCount.textContent = cards.length;
      qa('[data-cat]').forEach(function (c) { c.classList.toggle('is-on', c.getAttribute('data-cat') === state.cat); });
      observeReveal();
    }

    qa('[data-cat]').forEach(function (c) {
      c.addEventListener('click', function () { state.cat = c.getAttribute('data-cat'); paint(); });
    });
    var sort = q('#sortSelect');
    if (sort) sort.addEventListener('change', function () { state.sort = sort.value; paint(); });

    /* phone: the sort lives in a sheet, and the toolbar shows what is on */
    var sortBtn = q('#sortBtn');
    var sortSheet = q('#sortSheet');
    var sortLabel = q('#sortLabel');
    function syncSort() {
      var label = '';
      if (sort) { var o = sort.options[sort.selectedIndex]; label = o ? o.textContent : ''; }
      if (sortLabel) sortLabel.textContent = label;
      qa('[data-sort-opt]', sortSheet).forEach(function (b) {
        b.classList.toggle('is-on', b.getAttribute('data-sort-opt') === state.sort);
      });
    }
    if (sortBtn && sortSheet) {
      sortBtn.addEventListener('click', function () {
        syncSort();
        sortSheet.classList.add('is-open');
        document.body.classList.add('is-locked');
      });
      sortSheet.addEventListener('click', function (e) {
        if (e.target.closest('[data-close-sort]') || e.target.classList.contains('sheet__veil')) {
          sortSheet.classList.remove('is-open');
          document.body.classList.remove('is-locked');
          return;
        }
        var sizeOpt = e.target.closest('[data-size-opt]');
        if (sizeOpt) {
          state.size = sizeOpt.getAttribute('data-size-opt');
          qa('[data-size-opt]', sortSheet).forEach(function (b) { b.classList.toggle('is-on', b === sizeOpt); });
          if (sortBtn) sortBtn.classList.toggle('has-filter', state.size !== 'all' || state.sort !== 'new');
          paint();
          return;
        }
        var opt = e.target.closest('[data-sort-opt]');
        if (!opt) return;
        state.sort = opt.getAttribute('data-sort-opt');
        if (sort) sort.value = state.sort;
        if (sortBtn) sortBtn.classList.toggle('has-filter', state.size !== 'all' || state.sort !== 'new');
        paint();
        syncSort();
        sortSheet.classList.remove('is-open');
        document.body.classList.remove('is-locked');
      });
      syncSort();
    }
    var toolbarCount = q('#toolbarCount');
    if (toolbarCount) toolbarCount.textContent = count ? count.textContent : '';

    /* density: two or three across, like the reference toolbar; desktop
       keeps four until the shopper picks a density. */
    (function () {
      var saved = null;
      try { saved = localStorage.getItem('homen.cols'); } catch (e) {}
      var apply = function (cols) {
        grid.setAttribute('data-cols', cols);
        qa('[data-density]').forEach(function (b) {
          var on = b.getAttribute('data-density') === String(cols);
          b.classList.toggle('is-on', on);
          b.setAttribute('aria-pressed', on ? 'true' : 'false');
        });
      };
      if (saved === '2' || saved === '3') apply(saved);
      qa('[data-density]').forEach(function (b) {
        b.addEventListener('click', function () {
          apply(b.getAttribute('data-density'));
          try { localStorage.setItem('homen.cols', b.getAttribute('data-density')); } catch (e) {}
        });
      });
    })();
    // the flat view keeps the card's label and bookmark visible; the model
    // switch decides which photograph leads, and it is always there.
    document.body.classList.add('view-flat');
    CARD_RENDERERS.push(paint);

    // capsule row: mark the tile sitting at the snap point and drive the rail (phone only)
    var caps = q('.caps');
    if (caps) {
      var tiles = qa('.caps__tile', caps);
      var rail = qa('.caps-rail i');
      var markCaps = function () {
        /* measure the leading edge of each tile against the container's, so the
           same code marks the right tile in a right-to-left rail */
        var rtl = getComputedStyle(caps).direction === 'rtl';
        var box = caps.getBoundingClientRect();
        var edge = rtl ? box.right : box.left;
        var best = 0, dist = Infinity;
        tiles.forEach(function (t, i) {
          var r = t.getBoundingClientRect();
          var d = Math.abs((rtl ? r.right : r.left) - edge);
          if (d < dist) { dist = d; best = i; }
        });
        tiles.forEach(function (t, i) { t.classList.toggle('is-on', i === best); });
        rail.forEach(function (r, i) { r.classList.toggle('is-on', i === best); });
      };
      caps.addEventListener('scroll', function () { requestAnimationFrame(markCaps); }, { passive: true });
      window.addEventListener('resize', markCaps);
      markCaps();
    }

    // quick add opens the size sheet: nothing is ever added on a guess
    grid.addEventListener('click', function (e) {
      var b = e.target.closest('[data-quick]');
      if (!b) return;
      e.preventDefault();
      var p = S.product(b.getAttribute('data-quick'));
      if (!p) return;
      if (b.getAttribute('aria-disabled') === 'true') { toast('Sold out'); return; }
      openSizeSheet(p);
    });

    // colour swatches swap the card in place: photo, price, link, quick add
    grid.addEventListener('click', function (e) {
      var b = e.target.closest('[data-swap]');
      if (!b) return;
      e.preventDefault();
      var card = b.closest('.card');
      var next = S.product(b.getAttribute('data-swap'));
      if (!card || !next) return;
      var tmp = document.createElement('div');
      tmp.innerHTML = cardHTML(next);
      card.replaceWith(tmp.firstElementChild);
      paintSaved();
    });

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
      host.innerHTML = '<div class="empty">This piece does not exist. <a href="shop.html" style="text-decoration:underline">See the shop</a></div>';
      return;
    }
    document.title = p.name + ' — ' + p.color + ' | HOMEN';

    var settings = S.data().settings;
    var all = S.products();
    var siblings = all.filter(function (x) { return x.name === p.name; });
    var stock = S.stockOf(p);
    var off = p.compareAt > p.price ? Math.round((1 - p.price / p.compareAt) * 100) : 0;
    var saved = JSON.parse(localStorage.getItem('homen.saved') || '[]');
    var media = (S.imagesOf(p).all || []).slice();
    var shotImgs = media.filter(function (im) { return im.role !== 'video'; }).slice(0, 6);
    var shots = shotImgs.map(function (im) { return im.src; });
    var videoSrc = S.imagesOf(p).video || '';
    if (videoSrc) shots.push(videoSrc);
    if (!shots.length) shots = [''];
    function isVideo(src) { return !!videoSrc && src === videoSrc; }

    function caption(src) {
      if (isVideo(src)) return 'On body — video';
      var im = shotImgs.filter(function (x) { return x.src === src; })[0];
      if (im && im.role === 'model') return 'On model';
      if (im && im.role === 'flat') return 'Flat lay';
      if (/arabic/.test(src)) return 'Arabic calligraphy';
      if (/mask/.test(src)) return 'Mask print';
      if (/plain/.test(src)) return 'Plain — no print';
      return 'Studio shot';
    }

    var ic = {
      fit: '<svg width="15" height="15" viewBox="0 0 16 16" fill="none" aria-hidden="true"><circle cx="8" cy="8" r="6.4" stroke="currentColor"/><path d="M8 4.6v4.2M8 11.2v.6" stroke="currentColor" stroke-linecap="round"/></svg>',
      truck: '<svg width="16" height="16" viewBox="0 0 18 18" fill="none" aria-hidden="true"><path d="M1 3.5h9v8H1zM10 6.5h3.2L16 9.4v2.1h-6z" stroke="currentColor"/><circle cx="4" cy="13" r="1.6" stroke="currentColor"/><circle cx="12.6" cy="13" r="1.6" stroke="currentColor"/></svg>',
      swap: '<svg width="16" height="16" viewBox="0 0 18 18" fill="none" aria-hidden="true"><path d="M3 6.5h10.5M11 3.5l3 3-3 3M15 11.5H4.5M7 8.5l-3 3 3 3" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"/></svg>',
      pin: '<svg width="16" height="16" viewBox="0 0 18 18" fill="none" aria-hidden="true"><path d="M9 16s5.2-5 5.2-8.6A5.2 5.2 0 003.8 7.4C3.8 11 9 16 9 16z" stroke="currentColor"/><circle cx="9" cy="7.2" r="1.8" stroke="currentColor"/></svg>',
      wa: '<svg width="16" height="16" viewBox="0 0 18 18" fill="none" aria-hidden="true"><path d="M3.2 14.8l.8-3A5.9 5.9 0 1114.9 9a5.9 5.9 0 01-9 5.1l-2.7.7z" stroke="currentColor" stroke-linejoin="round"/><path d="M7 6.8c.3-.6.7-.5.9-.2l.7 1.1c.1.2.1.4 0 .6l-.4.5c.5 1 1.2 1.6 2.2 2l.5-.5c.2-.2.4-.2.6-.1l1.1.6c.3.2.4.6-.1 1-.6.5-1.6.6-2.7.1-1.4-.6-2.6-1.8-3.2-3.2-.4-1-.3-1.7.4-1.9z" fill="currentColor"/></svg>',
      info: '<svg width="16" height="16" viewBox="0 0 18 18" fill="none" aria-hidden="true"><circle cx="9" cy="9" r="6.6" stroke="currentColor"/><path d="M9 8v4.4M9 5.6v.5" stroke="currentColor" stroke-linecap="round"/></svg>',
      chev: '<svg class="chev" width="12" height="12" viewBox="0 0 12 12" fill="none" aria-hidden="true"><path d="M4 2l4 4-4 4" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"/></svg>',
      book: '<svg width="13" height="13" viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="M14 1H2V15L8 9.5L14 15V1Z" stroke="currentColor" stroke-linejoin="round"/></svg>',
      bell: '<svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="M4 6.6a4 4 0 018 0c0 3 1.2 4.2 1.2 4.2H2.8S4 9.6 4 6.6z" stroke="currentColor" stroke-linejoin="round"/><path d="M6.4 13a1.7 1.7 0 003.2 0" stroke="currentColor"/></svg>'
    };

    var svc = [
      { icon: ic.truck, label: 'Free shipping over ' + S.money(settings.freeShippingOver), body: 'Free shipping to every governorate over ' + S.money(settings.freeShippingOver) + '.' },
      { icon: ic.swap, label: 'Exchange within 14 days', body: 'Exchange within 14 days, tag intact.' },
      { icon: ic.pin, label: 'Cut and made in Egypt', body: 'Cut once. Never restocked.' },
      { icon: ic.wa, label: 'Order on WhatsApp — ' + settings.whatsappDisplay, href: S.waLink('I want to order: ' + p.name + ' — ' + p.color) },
      { icon: ic.info, label: 'Details', body: p.desc }
    ];

    host.innerHTML = [
      '<section class="pd__media">',
      '  <div class="pd__stage">',
      '    <img id="pdMain" src="' + esc(isVideo(shots[0]) ? '' : shots[0]) + '" alt="' + esc(p.name + ' ' + p.color) + '">',
      videoSrc ? '    <video id="pdVideo" src="' + esc(videoSrc) + '" poster="' + esc(S.imagesOf(p).flat) + '" controls playsinline muted loop preload="metadata" style="display:none"></video>' : '',
      shots.length > 1 ? '    <button class="pd__nav pd__nav--prev" id="pdPrev" aria-label="Previous image"><svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="M10 2L4 8l6 6" stroke="currentColor" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round"/></svg></button>' : '',
      shots.length > 1 ? '    <button class="pd__nav pd__nav--next" id="pdNext" aria-label="Next image"><svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="M6 2l6 6-6 6" stroke="currentColor" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round"/></svg></button>' : '',
      '  </div>',
      '  <div class="pd__meta">',
      '    <span class="pd__count"><b id="pdIdx">1</b> / ' + shots.length + '</span>',
      '    <span class="pd__cap" id="pdCap">' + esc(caption(shots[0])) + '</span>',
      '    <button class="pd__expand" id="pdExpand" aria-label="Expand image"><svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="M6 1H1v5M10 15h5v-5M1 1l5 5M15 15l-5-5" stroke="currentColor" stroke-linecap="round"/></svg></button>',
      '  </div>',
      shots.length > 1 ? '  <div class="pd__dots" id="pdDots">' + shots.map(function (s, i) {
        return '<button class="pd__dot' + (i ? '' : ' is-on') + '" data-dot="' + i + '" aria-label="Image ' + (i + 1) + '"></button>';
      }).join('') + '</div>' : '',
      '</section>',

      '<section class="pd__buy">',
      '  <div class="pd__titlerow">',
      '    <div>',
      '      <h1 class="pd__title">' + esc(p.name) + '</h1>',
      '      <div class="pd__ar">' + esc((p.nameAr || '') + ' — ' + (p.colorAr || p.color)) + '</div>',
      '    </div>',
      '    <div class="pd__price">' + (p.compareAt > p.price ? '<s>' + S.money(p.compareAt) + '</s>' : '') + '<span>' + S.money(p.price) + '</span>' +
        (off ? '<span class="pd__off">' + off + '% off — save ' + S.money(p.compareAt - p.price) + '</span>' : '') + '</div>',
      '  </div>',

      '  <button class="pd__sizing" id="pdFit">' + ic.fit + '<span>Oversized, drops at the shoulder</span></button>',

      '  <div class="pd__row">',
      '    <span class="pd__lbl">Colour</span><span class="pd__val">' + esc(p.color) + '</span>',
      '    <button class="pd__wish' + (saved.indexOf(p.id) > -1 ? ' is-on' : '') + '" id="pdWish">' + ic.book + '<span>' + (saved.indexOf(p.id) > -1 ? 'Saved' : 'Add to wishlist') + '</span></button>',
      '  </div>',
      '  <div class="pd__colors">' + siblings.slice(0, 6).map(function (x) {
        return '<a class="pd__swatch' + (x.id === p.id ? ' is-on' : '') + '" href="product.html?id=' + encodeURIComponent(x.id) + '" title="' + esc(x.color) + '"><img src="' + esc(S.imagesOf(x).flat) + '" alt="' + esc(x.color) + '" loading="lazy"></a>';
      }).join('') + (siblings.length > 6 ? '<a class="pd__more" href="shop.html">+' + (siblings.length - 6) + ' colours</a>' : '') + '</div>',

      '  <div class="pd__row">',
      '    <span class="pd__lbl">Size</span><span class="pd__val">' + (stock > 0 ? 'In stock' : 'Sold out') + '</span>',
      '    <button class="pd__link" id="pdChart">Size &amp; fit</button>',
      '  </div>',
      '  <div class="pd__sizes">' + S.SIZES.map(function (s) {
        var n = (p.sizes && p.sizes[s]) || 0;
        return '<button class="pd__size" data-size="' + s + '"' + (n ? '' : ' disabled') + '>' + s + '</button>';
      }).join('') + '</div>',
      '  <div class="pd__fitpanel" id="pdFitPanel">Oversized cut. Between sizes? Take the smaller for a regular fit, the larger for extra ease.</div>',

      '  <button class="pd__ask pd__find" id="pdFind" type="button">',
      '    <span>Not sure of your size? Find it in seconds — Find my size</span>' + ic.chev,
      '  </button>',

      '  <a class="pd__ask" href="' + S.waLink('Not sure of my size in ' + p.name + ' — can you help?') + '" target="_blank" rel="noopener">',
      '    <span>Not sure of your size? Ask us on WhatsApp</span>' + ic.chev,
      '  </a>',

      '  <button class="pd__add" id="addToCart">Add to cart</button>',
      '  <a class="pd__notify" id="pdNotify" href="' + S.waLink('Tell me when it is back: ' + p.name + ' — ' + p.color) + '" target="_blank" rel="noopener">' + ic.bell + '<span>Notify me on WhatsApp</span></a>',

      '  <div class="pd__svc">' + svc.map(function (r, i) {
        var inner = r.icon + '<span>' + esc(r.label) + '</span>' + ic.chev;
        if (r.href) return '<div class="pd__svc-item"><a class="pd__svc-row" href="' + r.href + '" target="_blank" rel="noopener">' + inner + '</a></div>';
        return '<div class="pd__svc-item"><button class="pd__svc-row" data-svc="' + i + '">' + inner + '</button><div class="pd__svc-body">' + esc(r.body) + '</div></div>';
      }).join('') + '</div>',
      '</section>',

      '<div class="pd-bar"><span class="pd-bar__price">' + S.money(p.price) + '</span><button class="pd-bar__btn" id="barAdd">Add to cart</button></div>',

      '<div class="pd-lb" id="pdLb" aria-hidden="true">',
      '  <button class="pd-lb__close" id="pdLbClose" aria-label="Close">×</button>',
      '  <img id="pdLbImg" src="' + esc(isVideo(shots[0]) ? '' : shots[0]) + '" alt="">',
      '</div>'
    ].join('\n');

    /* gallery */
    var idx = 0;
    var main = q('#pdMain');
    var capEl = q('#pdCap');
    var idxEl = q('#pdIdx');
    var lbImg = q('#pdLbImg');
    var vid = q('#pdVideo');
    function show(i) {
      idx = (i + shots.length) % shots.length;
      var v = isVideo(shots[idx]);
      main.style.display = v ? 'none' : '';
      if (vid) {
        vid.style.display = v ? 'block' : 'none';
        if (v) { vid.play().catch(function () {}); } else { vid.pause(); }
      }
      if (!v) { main.src = shots[idx]; lbImg.src = shots[idx]; }
      capEl.textContent = caption(shots[idx]);
      idxEl.textContent = idx + 1;
      qa('[data-dot]').forEach(function (d) { d.classList.toggle('is-on', Number(d.getAttribute('data-dot')) === idx); });
    }
    if (q('#pdPrev')) q('#pdPrev').addEventListener('click', function () { show(idx - 1); });
    if (q('#pdNext')) q('#pdNext').addEventListener('click', function () { show(idx + 1); });
    qa('[data-dot]').forEach(function (d) {
      d.addEventListener('click', function () { show(Number(d.getAttribute('data-dot'))); });
    });

    /* phone: the gallery is swiped, and the dots are the position */
    var stage = q('.pd__stage');
    if (stage) {
      var sx = 0, sy = 0, down = false;
      stage.addEventListener('pointerdown', function (e) { down = true; sx = e.clientX; sy = e.clientY; });
      stage.addEventListener('pointerup', function (e) {
        if (!down) return;
        down = false;
        var dx = e.clientX - sx;
        var dy = e.clientY - sy;
        if (Math.abs(dx) < 36 || Math.abs(dx) < Math.abs(dy)) return;
        show(dx < 0 ? idx + 1 : idx - 1);
      });
      stage.addEventListener('pointercancel', function () { down = false; });
    }

    /* lightbox */
    var lb = q('#pdLb');
    function lbOpen(open) {
      lb.classList.toggle('is-on', open);
      lb.setAttribute('aria-hidden', open ? 'false' : 'true');
      document.body.style.overflow = open ? 'hidden' : '';
    }
    q('#pdExpand').addEventListener('click', function () { if (isVideo(shots[idx]) && vid && vid.requestFullscreen) { vid.requestFullscreen(); } else { lbOpen(true); } });
    q('#pdLbClose').addEventListener('click', function () { lbOpen(false); });
    lb.addEventListener('click', function (e) { if (e.target === lb) lbOpen(false); });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') lbOpen(false);
      if (lb.classList.contains('is-on') && e.key === 'ArrowRight') show(idx + 1);
      if (lb.classList.contains('is-on') && e.key === 'ArrowLeft') show(idx - 1);
    });

    /* wishlist */
    var wish = q('#pdWish');
    wish.addEventListener('click', function () {
      var i = saved.indexOf(p.id);
      if (i > -1) saved.splice(i, 1); else saved.push(p.id);
      localStorage.setItem('homen.saved', JSON.stringify(saved));
      var on = saved.indexOf(p.id) > -1;
      wish.classList.toggle('is-on', on);
      wish.querySelector('span').textContent = on ? 'Saved' : 'Add to wishlist';
    });

    /* size */
    var chosen = null;
    var addBtn = q('#addToCart');
    var barBtn = q('#barAdd');
    function syncAdd() {
      var label = chosen ? 'Add to cart — ' + chosen : 'Add to cart';
      addBtn.textContent = label;
      barBtn.textContent = chosen ? 'Add to cart · ' + chosen : 'Add to cart';
    }
    qa('.pd__size').forEach(function (b) {
      b.addEventListener('click', function () {
        if (b.disabled) return;
        chosen = b.getAttribute('data-size');
        qa('.pd__size').forEach(function (x) { x.classList.toggle('is-on', x === b); });
        q('#pdNotify').href = S.waLink('Tell me when it is back: ' + p.name + ' — ' + p.color + ' — size ' + chosen);
        syncAdd();
      });
    });
    function add() {
      if (!chosen) { toast('Choose a size first'); return; }
      S.addToCart(p.id, chosen, 1);
      toast('Added to bag');
      openCart();
    }
    addBtn.addEventListener('click', add);
    barBtn.addEventListener('click', function () {
      /* on a phone the bar is the only add button, so it opens the size sheet
         instead of guessing a size */
      if (!chosen) {
        openSizeSheet(p, function (size) {
          chosen = size;
          qa('.pd__size').forEach(function (x) { x.classList.toggle('is-on', x.getAttribute('data-size') === size); });
          q('#pdNotify').href = S.waLink('Tell me when it is back: ' + p.name + ' — ' + p.color + ' — size ' + size);
          syncAdd();
        });
        return;
      }
      add();
    });

    /* the bar is fixed on a phone from the first paint, so it needs no observer */

    /* the phone bar only appears once the in-flow button has scrolled away */
    var bar = q('.pd-bar');
    if (bar && 'IntersectionObserver' in window && window.innerWidth > 767) {
      new IntersectionObserver(function (entries) {
        bar.classList.toggle('is-on', !entries[0].isIntersecting);
      }, { threshold: 0 }).observe(addBtn);
    }

    /* sizing / fit panel + service rows */
    q('#pdChart').addEventListener('click', function () { q('#pdFitPanel').classList.toggle('is-on'); });
    q('#pdFit').addEventListener('click', function () { q('#pdFitPanel').classList.toggle('is-on'); });

    q('#pdFind').addEventListener('click', function () {
      openSizeAdvisor(p, function (size) {
        var btn = q('.pd__size[data-size="' + size + '"]');
        if (btn && !btn.disabled) btn.click();
        S.addToCart(p.id, size, 1);
        toast('Added to bag — size ' + size);
        openCart();
      });
    });

    qa('[data-svc]').forEach(function (b) {
      b.addEventListener('click', function () { b.closest('.pd__svc-item').classList.toggle('is-open'); });
    });

    /* related */
    var rel = q('#relatedGrid');
    function paintRelated() {
      if (rel) rel.innerHTML = all.filter(function (x) { return x.id !== p.id; }).slice(0, 4).map(cardHTML).join('');
    }
    paintRelated();
    CARD_RENDERERS.push(paintRelated);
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
        toast('Added to bag');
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
  S.load().then(function () {
    bindContent();
    renderCart();
    wire();
    initCardFlip();
    if (page === 'home') initHome();
    // header: emblem tightens on scroll, current section marked
    var head = q('#siteHead');
    if (head) {
      var tight = function () { head.classList.toggle('is-tight', window.scrollY > 24); };
      window.addEventListener('scroll', tight, { passive: true });
      tight();
      /* down hides the bar, up brings it back, and a small threshold keeps it
         from flickering on a trackpad or a bouncing phone */
      var lastY = window.scrollY;
      window.addEventListener('scroll', function () {
        var y = window.scrollY;
        var d = y - lastY;
        if (Math.abs(d) < 6) return;
        head.classList.toggle('is-down', y > 180 && d > 0);
        lastY = y;
      }, { passive: true });
      var hero = q('.hero');
      var solid = function () {
        var limit = hero ? hero.getBoundingClientRect().height - 90 : 40;
        head.classList.toggle('is-solid', window.scrollY > limit);
      };
      if (hero) window.addEventListener('scroll', solid, { passive: true });
      if (hero) solid();
      var navKey = { shop: 'shop', product: 'shop', about: 'about', contact: 'contact' }[page];
      if (navKey) qa('[data-nav="' + navKey + '"]').forEach(function (a) { a.classList.add('is-on'); });
    }

    if (page === 'shop') initShop();
    if (page === 'product') initProduct();

    /* the model switch: two states, remembered, always present */
    paintModelSwitches();
    document.addEventListener('click', function (e) {
      var b = e.target.closest('[data-model-switch]');
      if (!b) return;
      e.preventDefault();
      try { localStorage.setItem('homen.model', modelOn() ? '0' : '1'); } catch (err) {}
      paintModelSwitches();
      repaintCards();
    });
    observeReveal();
  });
})();
