# HOMEN — backend setup

The shop runs without a backend: it reads and writes the browser it is open in. That is what local development uses, and it is why the site can be opened from a folder with no server.

For a real shop, the admin needs somewhere to save products and photos that everyone can see. That is Supabase: a hosted Postgres database with sign-in and row-level security, free at this size.

## What the buyer does, once

1. Create a free account at supabase.com and a new project. Any region close to the shop; the database password can be anything, the site does not use it.
2. Open **SQL Editor**, paste the whole of `supabase/schema.sql`, press **Run**. It creates the three tables and the security policies. Running it twice is safe.
3. Open **Project settings → API**. Copy **Project URL** and the **anon public** key.
4. Open the site's `/otamer/` page, go to **الإعدادات → قاعدة بيانات المحل**, paste the **Project URL** and the **anon public** key, press **حفظ**, then **اختبار الاتصال**. The line under the buttons has to read متوصلة. No file has to be edited: the panel writes the two values into the shop's own settings, and the storefront reads its config from there.
4b. Still in that panel, press **ارفع بيانات الجهاز**. It names how many products, orders and customers are about to move before it moves anything, and it leaves the copy on the device alone.
5. Open **Authentication → Users → Add user**. Enter the owner's email and a password, and tick **Auto confirm user**. That is the login the panel asks for. Repeat for anyone else who should be able to edit.
6. Open **Authentication → Providers → Email** and turn **Enable sign-ups** off. Without this, anyone who finds the URL can create an account. Existing users can still sign in.
7. Sign in with that email and password and add the first product. Sign-in is the Supabase user from step 5; the development password no longer opens the panel once a project is connected.

## What the buyer must never do

- Do not put the **service_role** key anywhere in the site. It bypasses every policy. Only the anon key goes in `config.js`.
- Do not edit the policies without reading the comment on each line. The anon key is public; the policies are the only thing standing between a visitor and the data.

## How it is wired

- `supabase/config.js` is the only file with a project in it. Empty means "this browser only".
- The storefront reads products through `store.js`; with a config it fetches rows from `/rest/v1/products`, without one it reads localStorage. No page knows the difference.
- The admin signs in through Supabase auth. There is no password in the shipped JavaScript.
- Products are rows in `products`; photos are rows in `product_images` with a `role` of `flat`, `model` or `flip`.
- Settings, page copy, orders and customers are one JSON row in `shop_state`, so the panel keeps working exactly as it does today.

## What is enforced in the database

- Anyone, signed in or not, can read products where `visible` is true. That is the shop.
- Only a signed-in user can read hidden products, and only their own.
- Only the owner of a row can insert, update or delete it.
- Photos inherit their product's visibility and ownership.

## What connecting the database does and does not change

- **Before it is connected**, every order, product and customer lives in the browser that created it. An order placed by a customer on their own phone is saved on *their* phone. The shop's admin, on another machine, cannot see it, and the track page on another machine cannot find it either. That is not a bug to be papered over: it is what browser storage is. The admin says so in one line above the orders table, and the track page says so instead of "not found", with a WhatsApp button carrying the order number.
- **WhatsApp is the only handoff between devices** until the database is connected. That is why every order ends with a WhatsApp message carrying the customer's reference, and why the manual entry in the admin exists: a WhatsApp order that arrives on the shop's phone is recorded in under a minute, with the customer's reference typed in, and gets the shop's own HM number and the same status history as one placed on the site.
- **After it is connected**, orders and products go to `shop_state` and `products`, so every device reads the same rows. Anything still sitting only on a device is moved once, with ارفع بيانات الجهاز.
- **Two numbers, two owners.** The customer's phone makes its own reference, `R-<device>-<n>` (for example `R-K7Q-1001`), from a code that device keeps; it is shown on the confirmation as *رقمك المرجعي* and travels in the WhatsApp message. The shop's number, `HM-1042`, comes only from the shop's own counter (`settings.lastOrderNo`) and is given by the admin: at manual entry, or the first time the admin opens an order that arrived from the site. A customer's phone never takes a shop number, so two customers can never be handed the same HM number by their own devices.
- When the database is connected, an order arrives with its `ref` and no `no`; the admin assigns `no` on first view. Renumbering never happens, and a reference is never rewritten.

## Testing the policies yourself

Sign out, open the browser console on the site and run:

```js
// an anonymous read of published products: must return rows
await (await fetch(CONFIG_URL + '/rest/v1/products?select=id', { headers: { apikey: ANON } })).json()

// an anonymous write: must fail with 401 or 403
await fetch(CONFIG_URL + '/rest/v1/products', {
  method: 'POST',
  headers: { apikey: ANON, 'Content-Type': 'application/json' },
  body: JSON.stringify([{ id: 'x', name: 'x' }])
})
```

Then sign in as the owner and repeat the second call with `Authorization: Bearer <the access token>`: it must succeed.
