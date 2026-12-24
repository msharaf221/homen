# HOMEN — backend setup

The shop runs without a backend: it reads and writes the browser it is open in. That is what local development uses, and it is why the site can be opened from a folder with no server.

For a real shop, the admin needs somewhere to save products and photos that everyone can see. That is Supabase: a hosted Postgres database with sign-in and row-level security, free at this size.

## What the buyer does, once

1. Create a free account at supabase.com and a new project. Any region close to the shop; the database password can be anything, the site does not use it.
2. **Before anything else, name the owner and close the door.** Open **Authentication → Users → Add user**, enter the owner's email and a password, tick **Auto confirm user**. Then open **Authentication → Providers → Email** and turn **Enable sign-ups** off.
   Why this comes first: until an owner is recorded, the shop belongs to the oldest account in the project, and the anon key that ships in the page is enough for anyone to call the sign-up API with it. An account registered before the owner's would be the shop's owner — its orders, its customers, its settings. Doing this before the site is public closes that window; there is no order in this list that matters more.
3. Open **SQL Editor**, paste the whole of `supabase/schema.sql`, press **Run**. It creates the tables, the functions and the security policies. Running it twice is safe, and running it again over an older version is how an existing project picks up a fix.
3b. If sign-ups have to stay on, name the owner now that the table exists: in the SQL editor run `insert into public.shop_owner (email) values ('owner@example.com');`. From then on that email is the only account that owns the shop, and the "oldest account" rule stops applying.
4. Open **Project settings → API**. Copy **Project URL** and the **anon public** key, put both into `supabase/config.js` (`url` and `anonKey`), commit, and let the site deploy. This is the step that connects the shop: every visitor's browser reads that file, so that is where the two values have to be. Nothing is published until that file is deployed.
5. Open the site's `/otamer/` page and sign in with the account from step 2. Under **الإعدادات → قاعدة بيانات المحل** the line says which database is in force: متوصلة من supabase/config.js means every device uses it. The two fields on that panel are a fallback for a device that has no `config.js`; they do not connect anyone else, and the line says so when they are what is in use.
5b. In that same panel, press **ارفع بيانات الجهاز**. It names how many products, orders and customers are about to move before it moves anything, and it leaves the copy on the device alone.
6. Add the first product. Sign-in is the Supabase user from step 2; the development password no longer opens the panel once a project is connected.

## What the buyer must never do

- Do not put the **service_role** key anywhere in the site. It bypasses every policy. Only the anon key goes in `config.js`.
- Do not edit the policies without reading the comment on each line. The anon key is public; the policies are the only thing standing between a visitor and the data.

## How it is wired

- `supabase/config.js` is the only file with a project in it, and it wins over anything a device saved: the deployed file is what every visitor uses, and the panel's own fields only serve a device that has no `config.js`. Empty means "this browser only".
- The storefront reads products through `store.js`; with a config it fetches rows from `/rest/v1/products`, without one it reads localStorage. No page knows the difference.
- The admin signs in through Supabase auth. There is no password in the shipped JavaScript.
- Products are rows in `products`; photos are rows in `product_images` with a `role` of `flat`, `model` or `flip`.
- Two rows with two audiences: `shop_public` holds the settings a storefront paints with and the page copy, and anyone may read it; `shop_state` holds the orders, the customers and the admin password, and only the shop's owner may read it. A save from the panel is merged into the shop's row by `save_shop_state()`, so it replaces the keys it carries and keeps the orders that arrived while the panel was open.

## What is enforced in the database

- Anyone, signed in or not, can read products where `visible` is true. That is the shop.
- Only a signed-in user can read hidden products, and only their own.
- Only the owner of a row can insert, update or delete it, and only if that account is the shop's owner: one account owns the shop — the first one in the project, i.e. the login created by hand in step 2. A second account that signs itself up can read the shop's public row, place an order, and nothing else: it cannot claim the shop, write the shop's row, publish a product or touch an order.
- Photos inherit their product's visibility and ownership.

## What connecting the database does and does not change

- **Before it is connected**, every order, product and customer lives in the browser that created it. An order placed by a customer on their own phone is saved on *their* phone. The shop's admin, on another machine, cannot see it, and the track page on another machine cannot find it either. That is not a bug to be papered over: it is what browser storage is. The admin says so in one line above the orders table, and the track page says so instead of "not found", with a WhatsApp button carrying the order number.
- **WhatsApp is the only handoff between devices** until the database is connected. That is why every order ends with a WhatsApp message carrying its number, and why the manual entry in the admin exists: a WhatsApp order that arrives on the shop's phone is recorded in under a minute, gets the same HM number and the same status history as one placed on the site.
- **After it is connected**, products go to `products`, the shop's public settings to `shop_public`, and orders to `shop_state`, so every device reads the same rows. Anything still sitting only on a device is moved once, with ارفع بيانات الجهاز.
- **Order numbers** are a counter kept in the shop data (`settings.lastOrderNo`), starting at HM-1042. Connecting the database does not renumber anything, and two devices that each recorded orders while disconnected will both have used the same numbers. Push the device that matters first, then reconcile by hand if both were used.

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
