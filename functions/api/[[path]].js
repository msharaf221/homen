/* HOMEN — Cloudflare Pages Functions API on D1 + R2 (replaces Supabase).
   Bindings: DB (D1), PRODUCT_IMAGES (R2). Env: SETUP_TOKEN (one-time, optional).
   Public: bootstrap, place order, image serve. Admin: everything else, session cookie. */

const JSON_HEADERS = { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' };
const PUBLIC_SETTING_KEYS = ['storeName','whatsapp','whatsappDisplay','facebook','instagram','tiktok','whatsappLink','shipping','freeShippingOver','instapayHandle','instapayLink','vodafoneNumber','paymentNote','pricesArePlaceholders'];
const SESSION_TTL = 60 * 60 * 24 * 14;

function json(body, status = 200, extra = {}) {
  return new Response(JSON.stringify(body), { status, headers: { ...JSON_HEADERS, ...extra } });
}
function b64(bytes) { return btoa(String.fromCharCode(...new Uint8Array(bytes))); }
async function sha256(text) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map(x => x.toString(16).padStart(2, '0')).join('');
}
async function pbkdf2(password, saltB64) {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits']);
  const salt = Uint8Array.from(atob(saltB64), c => c.charCodeAt(0));
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: 100000 }, key, 256);
  return b64(bits);
}
function timingSafeEqual(a, b) {
  if (a.length !== b.length) return false;
  let d = 0; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}
function cookieToken(request) {
  const c = request.headers.get('cookie') || '';
  const m = c.match(/(?:^|;\s*)homen_session=([^;]+)/);
  return m ? decodeURIComponent(m[1]) : null;
}
async function requireAdmin(request, env) {
  const token = cookieToken(request);
  if (!token) return null;
  const row = await env.DB.prepare('SELECT email, expires_at FROM sessions WHERE token_hash = ?')
    .bind(await sha256(token)).first();
  if (!row || row.expires_at < Date.now()) return null;
  return row.email;
}
function rowToProduct(r, images) {
  return {
    id: r.id, name: r.name, nameAr: r.name_ar, color: r.color, colorAr: r.color_ar,
    price: r.price, compareAt: r.compare_at, category: r.category, drop: r.drop_name,
    badge: r.badge, variant: r.variant, featured: !!r.featured, visible: !!r.visible,
    sizes: JSON.parse(r.sizes || '{}'), desc: r.description, descAr: r.description_ar,
    video: r.video_src || '', sort: r.sort, version: r.version, lastWriteId: r.last_write_id,
    images: images || []
  };
}
async function productsWithImages(env, includeHidden) {
  const q = includeHidden
    ? 'SELECT * FROM products ORDER BY sort, created_at DESC'
    : 'SELECT * FROM products WHERE visible = 1 ORDER BY sort, created_at DESC';
  const { results } = await env.DB.prepare(q).all();
  const imgs = await env.DB.prepare('SELECT * FROM product_images ORDER BY product_id, position').all();
  const byProduct = {};
  for (const im of imgs.results) (byProduct[im.product_id] ||= []).push({ src: im.src, role: im.role, position: im.position });
  return results.map(r => rowToProduct(r, byProduct[r.id] || []));
}
async function getRow(env, table) {
  const r = await env.DB.prepare(`SELECT data FROM ${table} WHERE id = 'default'`).first();
  return r ? JSON.parse(r.data || '{}') : {};
}
async function putRow(env, table, data) {
  await env.DB.prepare(`INSERT INTO ${table} (id, data, updated_at) VALUES ('default', ?, datetime('now'))
    ON CONFLICT(id) DO UPDATE SET data = excluded.data, updated_at = datetime('now')`)
    .bind(JSON.stringify(data)).run();
}

/* ---- place_order: same rules as the Supabase function ---- */
async function placeOrder(request, env, isAdmin) {
  const body = await request.json().catch(() => null);
  const p = body && body.order;
  if (!p || !p.id) return json({ status: 'rejected', reason: 'missing id' }, 400);
  if (!Array.isArray(p.items) || p.items.length === 0 || p.items.length > 20)
    return json({ status: 'rejected', reason: 'items' }, 400);

  const state = await getRow(env, 'shop_state');
  const orders = state.orders || [];
  const existing = orders.find(o => o.id === p.id);
  if (existing) return json({ status: 'replayed', order: { id: existing.id, no: existing.no, ref: existing.ref, total: existing.total, status: existing.status, createdAt: existing.createdAt } });

  const pub = (await getRow(env, 'shop_public')).settings || {};
  const tally = {}; const items = []; let subtotal = 0;
  for (const line of p.items) {
    if (!/^[0-9]{1,3}$/.test(String(line.qty))) return json({ status: 'rejected', reason: 'items' }, 400);
    const qty = Number(line.qty);
    if (qty < 1 || qty > 99) return json({ status: 'rejected', reason: 'items' }, 400);
    const prod = await env.DB.prepare('SELECT * FROM products WHERE id = ?').bind(line.id).first();
    if (!prod || (!prod.visible && !isAdmin)) return json({ status: 'rejected', reason: 'product' }, 400);
    const sizes = JSON.parse(prod.sizes || '{}');
    const avail = typeof sizes[line.size] === 'number' ? sizes[line.size] : -1;
    if (avail < 0) return json({ status: 'rejected', reason: 'size' }, 400);
    const key = line.id + '|' + (line.size || '');
    tally[key] = (tally[key] || 0) + qty;
    if (tally[key] > avail) return json({ status: 'rejected', reason: 'stock' }, 400);
    items.push({ id: line.id, size: line.size || '', qty, name: prod.name, color: prod.color, price: prod.price, lineTotal: prod.price * qty });
    subtotal += prod.price * qty;
  }
  let shipping;
  if (isAdmin) shipping = Number(p.shipping) || 0;
  else if (subtotal === 0) shipping = 0;
  else if (Number(pub.freeShippingOver) > 0 && subtotal >= Number(pub.freeShippingOver)) shipping = 0;
  else shipping = Number(pub.shipping) || 0;

  if (Number(p.subtotal) !== subtotal || Number(p.shipping) !== shipping || Number(p.total) !== subtotal + shipping)
    return json({ status: 'rejected', reason: 'total', expected: { subtotal, shipping, total: subtotal + shipping } }, 400);

  const pay = String(p.payment || '').trim() || 'cod';
  if (pay === 'instapay') {
    if (!String(pub.instapayHandle || '').trim() && !/^https:\/\/\S+$/.test(String(pub.instapayLink || '').trim()))
      return json({ status: 'rejected', reason: 'payment' }, 400);
  } else if (pay === 'vodafone') {
    if (!String(pub.vodafoneNumber || '').trim()) return json({ status: 'rejected', reason: 'payment' }, 400);
  } else if (pay !== 'cod') return json({ status: 'rejected', reason: 'payment' }, 400);

  const now = new Date().toISOString();
  const source = isAdmin ? (p.source || 'site') : 'site';
  const order = {
    id: p.id, ref: p.ref || '', no: p.no || '', createdAt: now, status: 'new',
    history: [{ status: 'new', at: now, note: source === 'manual' ? 'اتسجل من الإدارة' : 'الأوردر اتحط من الموقع' }],
    items, subtotal, shipping, total: subtotal + shipping,
    customer: p.customer || {}, payment: pay, source
  };
  state.orders = [order, ...orders];
  await putRow(env, 'shop_state', state);
  for (const line of items) {
    const prod = await env.DB.prepare('SELECT sizes FROM products WHERE id = ?').bind(line.id).first();
    const sizes = JSON.parse(prod.sizes || '{}');
    sizes[line.size] = Math.max(0, (sizes[line.size] || 0) - line.qty);
    await env.DB.prepare("UPDATE products SET sizes = ?, version = version + 1, updated_at = datetime('now') WHERE id = ?")
      .bind(JSON.stringify(sizes), line.id).run();
  }
  return json({ status: 'ok', order });
}

/* ---- save_product: version compare-and-set + write-id replay ---- */
async function saveProduct(request, env) {
  const body = await request.json().catch(() => null);
  if (!body || !body.product || !body.product.id) return json({ status: 'rejected' }, 400);
  const p = body.product, baseVersion = Number(body.baseVersion) || 0, writeId = String(body.writeId || '');
  const cur = await env.DB.prepare('SELECT * FROM products WHERE id = ?').bind(p.id).first();
  const images = Array.isArray(p.images) ? p.images.slice(0, 10) : [];
  if (cur && cur.last_write_id && cur.last_write_id === writeId) {
    const all = await productsWithImages(env, true);
    return json({ status: 'replayed', row: all.find(x => x.id === p.id) });
  }
  if (cur && cur.version !== baseVersion) {
    const all = await productsWithImages(env, true);
    return json({ status: 'conflict', row: all.find(x => x.id === p.id) }, 409);
  }
  const version = cur ? cur.version + 1 : 1;
  const stmts = [
    env.DB.prepare(`INSERT INTO products (id,name,name_ar,color,color_ar,price,compare_at,category,drop_name,badge,variant,featured,visible,sizes,description,description_ar,video_src,sort,version,last_write_id,updated_at)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,datetime('now'))
      ON CONFLICT(id) DO UPDATE SET name=excluded.name,name_ar=excluded.name_ar,color=excluded.color,color_ar=excluded.color_ar,price=excluded.price,compare_at=excluded.compare_at,category=excluded.category,drop_name=excluded.drop_name,badge=excluded.badge,variant=excluded.variant,featured=excluded.featured,visible=excluded.visible,sizes=excluded.sizes,description=excluded.description,description_ar=excluded.description_ar,video_src=excluded.video_src,sort=excluded.sort,version=excluded.version,last_write_id=excluded.last_write_id,updated_at=datetime('now')`)
      .bind(p.id, p.name || '', p.nameAr || null, p.color || null, p.colorAr || null, Number(p.price) || 0,
        Number(p.compareAt) || 0, p.category || null, p.drop || null, p.badge || null, p.variant || null,
        p.featured ? 1 : 0, p.visible === false ? 0 : 1, JSON.stringify(p.sizes || {}),
        p.desc || null, p.descAr || null, p.video || null, Number(p.sort) || 0, version, writeId || null),
    env.DB.prepare('DELETE FROM product_images WHERE product_id = ?').bind(p.id),
    ...images.map((im, i) => env.DB.prepare('INSERT INTO product_images (product_id, src, role, position) VALUES (?,?,?,?)')
      .bind(p.id, String(im.src), ['flat','model','flip','video'].includes(im.role) ? im.role : 'flat', i))
  ];
  await env.DB.batch(stmts);
  const all = await productsWithImages(env, true);
  return json({ status: cur ? 'ok' : 'created', row: all.find(x => x.id === p.id) });
}

async function restoreStock(env, order) {
  for (const line of order.items || []) {
    const prod = await env.DB.prepare('SELECT sizes FROM products WHERE id = ?').bind(line.id).first();
    if (!prod) continue;
    const sizes = JSON.parse(prod.sizes || '{}');
    if (typeof sizes[line.size] === 'number') sizes[line.size] += Number(line.qty) || 0;
    await env.DB.prepare("UPDATE products SET sizes = ?, version = version + 1, updated_at = datetime('now') WHERE id = ?")
      .bind(JSON.stringify(sizes), line.id).run();
  }
}
function r2KeyFromSrc(src) {
  const m = String(src || '').match(/^\/api\/image\/(.+)$/);
  return m ? decodeURIComponent(m[1]) : null;
}

export async function handle(request, env) {
  const url = new URL(request.url);
  const path = url.pathname.replace(/^\/api\/?/, '');
  const method = request.method;

  if (!env.DB) return json({ status: 'not_configured', reason: 'D1 binding DB missing' }, 501);

  /* public bootstrap */
  if (path === 'bootstrap' && method === 'GET') {
    const pub = await getRow(env, 'shop_public');
    return json({ products: await productsWithImages(env, false), settings: pub.settings || {}, content: pub.content || {} });
  }
  /* public order */
  if (path === 'orders' && method === 'POST') {
    return placeOrder(request, env, !!(await requireAdmin(request, env)));
  }
  /* image/video serve from R2, same domain */
  if (path.startsWith('image/') && method === 'GET') {
    if (!env.PRODUCT_IMAGES) return json({ status: 'not_configured' }, 501);
    const key = decodeURIComponent(path.slice('image/'.length));
    const obj = await env.PRODUCT_IMAGES.get(key);
    if (!obj) return json({ status: 'not_found' }, 404);
    return new Response(obj.body, { headers: { 'content-type': obj.httpMetadata?.contentType || 'application/octet-stream', 'cache-control': 'public, max-age=31536000, immutable' } });
  }

  if (path === 'auth/setup-status' && method === 'GET') {
    const count = await env.DB.prepare('SELECT COUNT(*) AS n FROM admin_users').first();
    return json({ needed: count.n === 0 });
  }
  /* one-time admin setup: only while no admin exists + SETUP_TOKEN env matches */
  if (path === 'auth/setup' && method === 'POST') {
    const count = await env.DB.prepare('SELECT COUNT(*) AS n FROM admin_users').first();
    if (count.n > 0) return json({ status: 'already_setup' }, 403);
    const body = await request.json().catch(() => ({}));
    if (!env.SETUP_TOKEN || body.setupToken !== env.SETUP_TOKEN) return json({ status: 'refused' }, 403);
    if (!body.email || !body.password || String(body.password).length < 10) return json({ status: 'weak' }, 400);
    const salt = b64(crypto.getRandomValues(new Uint8Array(16)));
    await env.DB.prepare('INSERT INTO admin_users (email, pass_hash, salt) VALUES (?,?,?)')
      .bind(String(body.email).toLowerCase(), await pbkdf2(String(body.password), salt), salt).run();
    return json({ status: 'ok' });
  }
  if (path === 'auth/login' && method === 'POST') {
    const ip = request.headers.get('cf-connecting-ip') || 'local';
    const att = await env.DB.prepare('SELECT * FROM login_attempts WHERE ip = ?').bind(ip).first();
    if (att && att.locked_until > Date.now()) return json({ status: 'locked' }, 429);
    const body = await request.json().catch(() => ({}));
    const user = await env.DB.prepare('SELECT * FROM admin_users WHERE email = ?')
      .bind(String(body.email || '').toLowerCase()).first();
    const ok = user && timingSafeEqual(await pbkdf2(String(body.password || ''), user.salt), user.pass_hash);
    if (!ok) {
      const fails = (att ? att.fails : 0) + 1;
      await env.DB.prepare(`INSERT INTO login_attempts (ip, fails, locked_until) VALUES (?,?,?)
        ON CONFLICT(ip) DO UPDATE SET fails = excluded.fails, locked_until = excluded.locked_until`)
        .bind(ip, fails, fails >= 5 ? Date.now() + 15 * 60 * 1000 : 0).run();
      return json({ status: 'invalid' }, 401);
    }
    await env.DB.prepare('DELETE FROM login_attempts WHERE ip = ?').bind(ip).run();
    const token = b64(crypto.getRandomValues(new Uint8Array(32))).replace(/[+/=]/g, '');
    await env.DB.prepare('INSERT INTO sessions (token_hash, email, expires_at) VALUES (?,?,?)')
      .bind(await sha256(token), user.email, Date.now() + SESSION_TTL * 1000).run();
    return json({ status: 'ok', email: user.email }, 200, {
      'set-cookie': `homen_session=${encodeURIComponent(token)}; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=${SESSION_TTL}`
    });
  }
  if (path === 'auth/logout' && method === 'POST') {
    const token = cookieToken(request);
    if (token) await env.DB.prepare('DELETE FROM sessions WHERE token_hash = ?').bind(await sha256(token)).run();
    return json({ status: 'ok' }, 200, { 'set-cookie': 'homen_session=; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=0' });
  }
  if (path === 'auth/session' && method === 'GET') {
    const email = await requireAdmin(request, env);
    return json({ email: email || null });
  }

  if (path === 'auth/change-password' && method === 'POST') {
    const email = await requireAdmin(request, env);
    if (!email) return json({ status: 'unauthorized' }, 401);
    const body = await request.json().catch(() => ({}));
    const user = await env.DB.prepare('SELECT * FROM admin_users WHERE email = ?').bind(email).first();
    const ok = user && timingSafeEqual(await pbkdf2(String(body.oldPassword || ''), user.salt), user.pass_hash);
    if (!ok) return json({ status: 'invalid' }, 401);
    if (!body.newPassword || String(body.newPassword).length < 10) return json({ status: 'weak' }, 400);
    const salt = b64(crypto.getRandomValues(new Uint8Array(16)));
    await env.DB.prepare('UPDATE admin_users SET pass_hash = ?, salt = ? WHERE email = ?')
      .bind(await pbkdf2(String(body.newPassword), salt), salt, email).run();
    return json({ status: 'ok' });
  }

  /* everything below is admin-only */
  const admin = await requireAdmin(request, env);
  if (!admin) return json({ status: 'unauthorized' }, 401);

  if (path === 'admin/bootstrap' && method === 'GET') {
    const pub = await getRow(env, 'shop_public');
    const state = await getRow(env, 'shop_state');
    return json({ products: await productsWithImages(env, true), settings: { ...(pub.settings || {}), ...(state.settings || {}) }, content: pub.content || {}, orders: state.orders || [], customers: state.customers || [] });
  }
  if (path === 'admin/state' && method === 'POST') {
    const body = await request.json().catch(() => null);
    if (!body) return json({ status: 'rejected' }, 400);
    const settings = body.settings || {};
    const pubSettings = {}; const privSettings = {};
    for (const [k, v] of Object.entries(settings)) (PUBLIC_SETTING_KEYS.includes(k) ? pubSettings : privSettings)[k] = v;
    await putRow(env, 'shop_public', { settings: pubSettings, content: body.content || {} });
    /* atomic json_set on settings/customers only: a whole-row read-modify-write
       here raced order DELETE/PATCH and resurrected deleted orders */
    await env.DB.prepare(`INSERT INTO shop_state (id, data) VALUES ('default', json_object('settings', json(?), 'customers', json(?), 'orders', json('[]')))
      ON CONFLICT(id) DO UPDATE SET data = json_set(data, '$.settings', json(?), '$.customers', json(?)), updated_at = datetime('now')`)
      .bind(JSON.stringify(privSettings), JSON.stringify(Array.isArray(body.customers) ? body.customers : []),
            JSON.stringify(privSettings), JSON.stringify(Array.isArray(body.customers) ? body.customers : [])).run();
    return json({ status: 'ok' });
  }
  if (path === 'products' && method === 'POST') return saveProduct(request, env);
  if (path.startsWith('products/') && method === 'DELETE') {
    const id = decodeURIComponent(path.slice('products/'.length));
    const imgRows = await env.DB.prepare('SELECT src FROM product_images WHERE product_id = ?').bind(id).all();
    const prodRow = await env.DB.prepare('SELECT video_src FROM products WHERE id = ?').bind(id).first();
    await env.DB.batch([
      env.DB.prepare('DELETE FROM product_images WHERE product_id = ?').bind(id),
      env.DB.prepare('DELETE FROM products WHERE id = ?').bind(id)
    ]);
    if (env.PRODUCT_IMAGES) {
      const keys = new Set();
      for (const r of imgRows.results) { const k = r2KeyFromSrc(r.src); if (k) keys.add(k); }
      const vk = prodRow && r2KeyFromSrc(prodRow.video_src); if (vk) keys.add(vk);
      const listed = await env.PRODUCT_IMAGES.list({ prefix: `products/${id}/` });
      for (const o of listed.objects) keys.add(o.key);
      for (const k of keys) await env.PRODUCT_IMAGES.delete(k);
    }
    return json({ status: 'deleted', id });
  }
  if (path.startsWith('orders/') && (method === 'PATCH' || method === 'DELETE')) {
    const id = decodeURIComponent(path.slice('orders/'.length));
    const state = await getRow(env, 'shop_state');
    const orders = state.orders || [];
    const idx = orders.findIndex(o => o.id === id);
    if (idx === -1) return json({ status: 'not_found' }, 404);
    if (method === 'DELETE') {
      const gone = orders[idx];
      orders.splice(idx, 1); state.orders = orders; await putRow(env, 'shop_state', state);
      if (gone.status !== 'cancelled') await restoreStock(env, gone);
      return json({ status: 'ok' });
    }
    const patch = await request.json().catch(() => ({}));
    const cur = orders[idx];
    if (patch.status && patch.status !== cur.status) {
      if (patch.status === 'cancelled') await restoreStock(env, cur);
      cur.status = patch.status;
      cur.history = [...(cur.history || []), { status: patch.status, at: new Date().toISOString(), note: patch.note || '' }];
    }
    if (patch.no && !cur.no) cur.no = patch.no;
    state.orders = orders;
    await putRow(env, 'shop_state', state);
    return json({ status: 'ok', order: cur });
  }
  if (path === 'admin/cleanup-images' && method === 'POST') {
    if (!env.PRODUCT_IMAGES) return json({ status: 'not_configured' }, 501);
    const referenced = new Set();
    const imgs = await env.DB.prepare('SELECT src FROM product_images').all();
    for (const r of imgs.results) { const k = r2KeyFromSrc(r.src); if (k) referenced.add(k); }
    const vids = await env.DB.prepare('SELECT video_src FROM products').all();
    for (const r of vids.results) { const k = r2KeyFromSrc(r.video_src); if (k) referenced.add(k); }
    const deleted = [];
    let cursor;
    do {
      const listed = await env.PRODUCT_IMAGES.list({ prefix: 'products/', cursor });
      for (const o of listed.objects) if (!referenced.has(o.key)) { await env.PRODUCT_IMAGES.delete(o.key); deleted.push(o.key); }
      cursor = listed.truncated ? listed.cursor : undefined;
    } while (cursor);
    return json({ status: 'ok', deleted });
  }
  if (path === 'upload-image' && method === 'POST') {
    if (!env.PRODUCT_IMAGES) return json({ status: 'not_configured', reason: 'R2 binding PRODUCT_IMAGES missing' }, 501);
    const form = await request.formData();
    const file = form.get('file');
    const productId = String(form.get('productId') || 'unassigned').replace(/[^a-zA-Z0-9_-]/g, '');
    if (!file || typeof file === 'string') return json({ status: 'rejected', reason: 'file' }, 400);
    const isImage = /^image\/(jpeg|png|webp|gif|avif)$/.test(file.type);
    const isVideo = /^video\/(mp4|webm|quicktime)$/.test(file.type);
    if (!isImage && !isVideo) return json({ status: 'rejected', reason: 'type' }, 400);
    if (isImage && file.size > 10 * 1024 * 1024) return json({ status: 'rejected', reason: 'size_10mb' }, 413);
    if (isVideo && file.size > 200 * 1024 * 1024) return json({ status: 'rejected', reason: 'size_video' }, 413);
    const ext = (file.name.split('.').pop() || 'jpg').toLowerCase().replace(/[^a-z0-9]/g, '');
    const scope = form.get('scope') === 'site' ? 'site' : 'products';
    const key = `${scope}/${productId}/${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
    await env.PRODUCT_IMAGES.put(key, file.stream(), { httpMetadata: { contentType: file.type } });
    return json({ src: `/api/image/${key}`, path: key, storage: 'r2' });
  }
  return json({ status: 'not_found' }, 404);
}

export async function onRequest(context) {
  return handle(context.request, context.env);
}
