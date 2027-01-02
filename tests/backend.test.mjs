import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
import { handle } from '../functions/api/[[path]].js';

const db = new DatabaseSync(':memory:');
db.exec(readFileSync(new URL('../migrations/0001_init.sql', import.meta.url), 'utf8'));

function stmt(sql, params = []) {
  return {
    bind: (...p) => stmt(sql, p),
    first: async () => db.prepare(sql).get(...params) || null,
    all: async () => ({ results: db.prepare(sql).all(...params) }),
    run: async () => { db.prepare(sql).run(...params); return { success: true }; },
    _exec: () => db.prepare(sql).run(...params)
  };
}
const DB = {
  prepare: (sql) => stmt(sql),
  batch: async (stmts) => { db.exec('BEGIN'); try { stmts.forEach(s => s._exec()); db.exec('COMMIT'); } catch (e) { db.exec('ROLLBACK'); throw e; } }
};
const r2store = new Map();
const PRODUCT_IMAGES = {
  put: async (key, stream, opts) => { const buf = Buffer.from(await new Response(stream).arrayBuffer()); r2store.set(key, { buf, type: opts?.httpMetadata?.contentType }); },
  get: async (key) => { const o = r2store.get(key); return o ? { body: o.buf, httpMetadata: { contentType: o.type } } : null; },
  list: async ({ prefix }) => ({ objects: [...r2store.keys()].filter(k => k.startsWith(prefix)).map(key => ({ key })) }),
  delete: async (key) => r2store.delete(key)
};
const env = { DB, PRODUCT_IMAGES, SETUP_TOKEN: 'test-setup-token' };
const req = (path, opts = {}) => new Request('https://homen-wear.pages.dev' + path, opts);
const post = (path, body, cookie) => req(path, { method: 'POST', headers: { 'content-type': 'application/json', ...(cookie ? { cookie } : {}) }, body: JSON.stringify(body) });

let pass = 0, fail = 0;
const check = (name, cond) => { cond ? pass++ : fail++; console.log((cond ? 'PASS' : 'FAIL') + ' ' + name); };

// setup + login
let r = await handle(post('/api/auth/setup', { setupToken: 'wrong', email: 'owner@homen.test', password: 'long-password-1' }), env);
check('setup refused with wrong token', r.status === 403);
r = await handle(post('/api/auth/setup', { setupToken: 'test-setup-token', email: 'owner@homen.test', password: 'long-password-1' }), env);
check('setup ok', r.status === 200);
r = await handle(post('/api/auth/setup', { setupToken: 'test-setup-token', email: 'x@y.z', password: 'long-password-1' }), env);
check('second setup refused', r.status === 403);
r = await handle(post('/api/auth/login', { email: 'owner@homen.test', password: 'wrong-password' }), env);
check('login wrong password 401', r.status === 401);
r = await handle(post('/api/auth/login', { email: 'owner@homen.test', password: 'long-password-1' }), env);
const cookie = (r.headers.get('set-cookie') || '').split(';')[0];
check('login ok + cookie', r.status === 200 && cookie.startsWith('homen_session='));

// unauthorized admin
r = await handle(req('/api/admin/bootstrap'), env);
check('admin bootstrap unauthorized without cookie', r.status === 401);

// settings
r = await handle(post('/api/admin/state', { settings: { storeName: 'HOMEN', shipping: 80, freeShippingOver: 2500, whatsapp: '+201000000000', adminPassHash: 'secret-hash' }, content: { heroTitle: 'MORE THAN BRAND' }, customers: [] }, cookie), env);
check('admin state save', r.status === 200);
r = await handle(req('/api/bootstrap'), env);
let boot = await r.json();
check('public bootstrap hides private settings', boot.settings.storeName === 'HOMEN' && !('adminPassHash' in boot.settings));

// product with flat+model images, version conflict + replay
const product = { id: 'hd-test', name: 'Basic hoodie', price: 849, visible: true, featured: true, sizes: { S: 0, M: 5, L: 5, XL: 5, XXL: 5 }, images: [{ src: '/api/image/products/hd-test/flat.jpg', role: 'flat' }, { src: '/api/image/products/hd-test/model.jpg', role: 'model' }] };
r = await handle(post('/api/products', { product, baseVersion: 0, writeId: 'w1' }, cookie), env);
let saved = await r.json();
check('product created with 2 images', r.status === 200 && saved.row.images.length === 2 && saved.row.version === 1);
r = await handle(post('/api/products', { product, baseVersion: 0, writeId: 'w1' }, cookie), env);
check('replay same writeId', (await r.json()).status === 'replayed');
r = await handle(post('/api/products', { product: { ...product, price: 900 }, baseVersion: 0, writeId: 'w2' }, cookie), env);
check('stale version conflict 409', r.status === 409);

// upload image ≤10MB + oversize + wrong type
const fd = new FormData();
fd.append('file', new File([new Uint8Array(1024)], 'flat.jpg', { type: 'image/jpeg' }));
fd.append('productId', 'hd-test');
r = await handle(req('/api/upload-image', { method: 'POST', headers: { cookie }, body: fd }), env);
const up = await r.json();
check('upload to R2', r.status === 200 && up.storage === 'r2' && up.src.startsWith('/api/image/products/hd-test/'));
r = await handle(req(up.src), env);
check('image served from R2', r.status === 200 && r.headers.get('content-type') === 'image/jpeg');
const fd2 = new FormData();
fd2.append('file', new File([new Uint8Array(11 * 1024 * 1024)], 'big.jpg', { type: 'image/jpeg' }));
fd2.append('productId', 'hd-test');
r = await handle(req('/api/upload-image', { method: 'POST', headers: { cookie }, body: fd2 }), env);
check('oversize image 413', r.status === 413);

// order flow: correct total, stock decrement, replay, tampered total, out of stock
const order = { id: 'ord-1', no: 'HMN-TEST-1', items: [{ id: 'hd-test', size: 'M', qty: 2 }], subtotal: 1698, shipping: 80, total: 1778, customer: { name: 'Test' }, payment: 'cod', source: 'site' };
r = await handle(post('/api/orders', { order }), env);
check('order placed', r.status === 200 && (await r.json()).status === 'ok');
r = await handle(post('/api/orders', { order }), env);
check('order replay no duplicate', (await r.json()).status === 'replayed');
r = await handle(post('/api/orders', { order: { ...order, id: 'ord-2', total: 1 } }), env);
check('tampered total rejected', r.status === 400);
r = await handle(post('/api/orders', { order: { ...order, id: 'ord-3', items: [{ id: 'hd-test', size: 'S', qty: 1 }], subtotal: 849, shipping: 80, total: 929 } }), env);
check('out-of-stock size rejected', r.status === 400);
r = await handle(req('/api/admin/bootstrap', { headers: { cookie } }), env);
const admin = await r.json();
check('stock decremented M 5->3, one order only', admin.products[0].sizes.M === 3 && admin.orders.length === 1);

// cancel restores stock + persists; delete removes + restores; orphan cleanup
r = await handle(req('/api/orders/ord-1', { method: 'PATCH', headers: { 'content-type': 'application/json', cookie }, body: JSON.stringify({ status: 'cancelled' }) }), env);
check('order cancel ok', r.status === 200 && (await r.json()).order.status === 'cancelled');
r = await handle(req('/api/admin/bootstrap', { headers: { cookie } }), env);
let adm2 = await r.json();
check('cancel restored stock M 3->5 + status persists', adm2.products[0].sizes.M === 5 && adm2.orders[0].status === 'cancelled');
const order4 = { ...order, id: 'ord-4', no: 'HMN-TEST-4', items: [{ id: 'hd-test', size: 'M', qty: 1 }], subtotal: 849, shipping: 80, total: 929 };
r = await handle(post('/api/orders', { order: order4 }), env);
check('second order placed', r.status === 200);
r = await handle(req('/api/orders/ord-4', { method: 'DELETE', headers: { cookie } }), env);
check('order delete ok', r.status === 200);
r = await handle(req('/api/admin/bootstrap', { headers: { cookie } }), env);
adm2 = await r.json();
check('deleted order gone + stock restored M=5', adm2.orders.length === 1 && adm2.products[0].sizes.M === 5);
r2store.set('products/new/orphan.jpg', { buf: Buffer.from('x'), type: 'image/jpeg' });
r = await handle(post('/api/admin/cleanup-images', {}, cookie), env);
check('orphan cleanup deletes unreferenced only', r.status === 200 && !r2store.has('products/new/orphan.jpg') && r2store.size === 0);

// regression: concurrent admin/state save must not resurrect a deleted order
const order5 = { ...order, id: 'ord-5', no: 'HMN-TEST-5', items: [{ id: 'hd-test', size: 'M', qty: 1 }], subtotal: 849, shipping: 80, total: 929 };
r = await handle(post('/api/orders', { order: order5 }), env);
check('race order placed', r.status === 200);
const [delRes, stateRes] = await Promise.all([
  handle(req('/api/orders/ord-5', { method: 'DELETE', headers: { cookie } }), env),
  handle(post('/api/admin/state', { settings: { storeName: 'HOMEN' }, content: {}, customers: [] }, cookie), env)
]);
check('concurrent delete + state save both ok', delRes.status === 200 && stateRes.status === 200);
r = await handle(req('/api/admin/bootstrap', { headers: { cookie } }), env);
adm2 = await r.json();
check('deleted order stays deleted after concurrent state save', !adm2.orders.some(o => o.id === 'ord-5'));


// product delete cleans R2 incl. uploads under other prefixes
r2store.set('products/new/uploaded-before-save.jpg', { buf: Buffer.from('y'), type: 'image/jpeg' });
db.prepare("INSERT INTO product_images (product_id, src, role, position) VALUES ('hd-test','/api/image/products/new/uploaded-before-save.jpg','flip',9)").run();
r = await handle(req('/api/products/hd-test', { method: 'DELETE', headers: { cookie } }), env);
check('product deleted + R2 cleaned', r.status === 200 && r2store.size === 0);

// logout
r = await handle(post('/api/auth/logout', {}, cookie), env);
check('logout', r.status === 200);
r = await handle(req('/api/admin/bootstrap', { headers: { cookie } }), env);
check('session dead after logout', r.status === 401);

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
