# Postgres pass — run this against the real project

Who runs it: whoever has the Supabase project open. Nothing here creates a
project; it assumes the owner already made one and ran `schema.sql`.

Every check has a **pass** and a **failure** line. If a line does not match,
stop and record the actual output; do not adjust the SQL to make it pass.

---

## 0. Before anything

1. SQL Editor → run `schema.sql` in full. It is idempotent.
2. Authentication → Users → Add user: the owner's email and password.
3. Project settings → API: copy the Project URL and the `anon public` key into
   `supabase/config.js` on the deployed copy.
4. Storage → New bucket → `product-images`, public (the `insert into
   storage.buckets` block at the end of `schema.sql` does the same).

### 0.1 The objects exist

```sql
select table_name from information_schema.tables
 where table_schema = 'public' order by 1;

select column_name, data_type from information_schema.columns
 where table_schema = 'public' and table_name = 'products'
   and column_name in ('version','last_write_id');

select routine_name from information_schema.routines
 where routine_schema = 'public'
   and routine_name in ('save_product','place_order','delete_product');
```

Pass: three tables (`products`, `product_images`, `shop_state`), two columns
(`version` integer, `last_write_id` text), three functions.
Failure: a missing name means `schema.sql` did not finish; re-run it and read
the first error, do not skip ahead.

---

## 1. Optimistic concurrency

```sql
select id, name, price, version from public.products order by sort limit 1;
```

Note the id (`P`) and the version (`V`). Open two SQL tabs and run one call in
each, both with the same `V`:

```sql
-- tab 1
select public.save_product(
  '{"id":"P","name":"edited by tab 1","price":1111}'::jsonb, V, 'runbook-w1');

-- tab 2
select public.save_product(
  '{"id":"P","name":"edited by tab 2","price":2222}'::jsonb, V, 'runbook-w2');
```

Pass: tab 1 returns `"status":"ok"` at version `V+1`; tab 2 returns
`"status":"conflict"` with tab 1's values in its `row`. Then:

```sql
select name, price, version from public.products where id = 'P';
```
Pass: `edited by tab 1`, `1111`, `V+1`. Nothing from tab 2 was written.
Failure: tab 2 returns `ok`, or the row shows `2222`. Stop — the panel can
silently overwrite.

In the app: the same product open in two browser tabs. Save a price in tab A,
then a different price in tab B. Pass: tab B shows the sheet headed
"حد عدّل المنتج ده قبلك" with both versions and two buttons, and the stored row
stays tab A's until a choice is made.

---

## 2. Idempotent writes

With the version you now have (`V+1`), run the same call twice:

```sql
select public.save_product(
  '{"id":"P","name":"edited by tab 1","price":3333}'::jsonb, V+1, 'runbook-w3');
select public.save_product(
  '{"id":"P","name":"edited by tab 1","price":3333}'::jsonb, V+1, 'runbook-w3');
```

Pass: first `ok` at `V+2`; second `"status":"replayed"` at `V+2`, written once.
Failure: the second returns `conflict` (write id not matched) or `ok` at `V+3`
(applied twice).

---

## 3. Single flight

No SQL. Edit a product with DevTools → Network → Slow 3G, press save twice.

Pass: one `POST /rest/v1/rpc/save_product` (plus its `OPTIONS` preflight), the
button reads "بيتحفظ…" and stays disabled for the whole flight, the sheet
closes once, the version rises by exactly one.
Failure: two `POST`s, or the button re-enables before the response.

Connection drop: with the request in flight, set the network to Offline.
Pass: the sheet stays open with the edited values, the button re-enables, and a
message says the save failed. Failure: the sheet closes, or a success toast.

---

## 4. Orders

```sql
select id, sizes from public.products where id = 'P';
```

Submit the same order twice:

```sql
select public.place_order('{"id":"runbook-o1","no":"R1","total":1111,
  "items":[{"id":"P","size":"S","qty":1}]}'::jsonb);
select public.place_order('{"id":"runbook-o1","no":"R1","total":1111,
  "items":[{"id":"P","size":"S","qty":1}]}'::jsonb);
```

Pass: first `ok`, second `"status":"replayed"`, and:

```sql
select jsonb_array_length(data->'orders') as orders from public.shop_state where id = 'default';
select sizes->>'S' as s from public.products where id = 'P';
```
Pass: exactly one new order `runbook-o1`, stock down by exactly one.
Failure: two orders, or stock down twice.

Atomicity: submit an order whose second line names a product that does not
exist — `[{"id":"P","size":"S","qty":1},{"id":"nope","size":"S","qty":1}]`.
Pass: the function errors, no order is stored, `P`'s stock unchanged.
Failure: the order lands with only one line applied.

---

## 5. Reads that matter

Open the products list in tab A. In tab B, delete a product.

Pass: tab A drops the row on its own within a second or two (live), or on the
next focus/visibility change (refetch), and never shows a deleted row as live.

Channel drop: DevTools → Network → Offline for ten seconds, then back online.
Pass: the header shows "التحديث المباشر اتقطع — اللوحة بتحدث نفسها لما ترجع
للتاب" and a tab switch brings the list up to date. Failure: no line, or the
list stays stale after focus.

---

## 6. Uploads and cleanup

Add two photos to the same product from two tabs at once.

```sql
select name, (storage.foldername(name))[1] as folder from storage.objects
 where bucket_id = 'product-images' order by created_at desc limit 4;
```

Pass: both files exist under `products/<productId>/` with different names
(timestamp plus random suffix) and both appear on the product.
Failure: one overwrote the other, or a name is not unique.

Cleanup:

```sql
select public.delete_product('P');
select count(*) from storage.objects where bucket_id='product-images' and name like 'products/P/%';
select count(*) from public.product_images where product_id = 'P';
```
Pass: product row gone, both counts 0.
Failure: files or image rows survive the delete.

---

## 7. Row-level security: one shop cannot read another's rows

The check that matters most; everything else is a convenience.

1. Create a second user (Authentication → Users → Add user, e.g.
   `second@example.com`).
2. Sign in once through the app as the owner, then in the console on the admin
   page:

```js
const s = await window.HOMEN.authSession();
const r = await fetch('https://<project>.supabase.co/rest/v1/products?select=id,owner', {
  headers: { apikey: '<anon>', Authorization: 'Bearer ' + s.access_token }
});
console.log(await r.json());
```

3. Repeat with the second user's token.

Pass: the owner sees their rows; the second user gets `[]`.
Failure: the second user sees any row that is not theirs.

Hidden products stay hidden from a visitor:

```js
const r = await fetch('https://<project>.supabase.co/rest/v1/products?select=id,visible',
  { headers: { apikey: '<anon>' } });
console.log((await r.json()).every(p => p.visible === true));
```
Pass: `true`, and the hidden product's id is absent.
Failure: a `visible:false` row appears.

Writes as the second user:

```text
PATCH  /rest/v1/products?id=eq.P   body: {"price": 1}
DELETE /rest/v1/products?id=eq.P
```
Pass: both affect 0 rows and `P` is unchanged.
Failure: either succeeds.

---

## What this pass does not cover

- Load and latency beyond the single-flight check.
- Realtime under packet loss: the fallback is tested by going offline, not by a
  half-open socket.
- Two owners on one project: the policies are written for one owner. If a second
  shop ever shares the project, re-run section 7 with both.

Record the output of every pass line in the PR description when this is done.
