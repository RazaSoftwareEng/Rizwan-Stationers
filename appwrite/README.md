# Backend on Appwrite — setup

The whole backend runs on Appwrite. There is no Supabase and no separate product API any more.

```
Storefront ──► table "products" (anyone can read)        photos ──► bucket "product-images"
Checkout   ──► function "place-order" ──► re-prices from "products" ──► table "orders"
                                      └─► confirmation email (Gmail via Apps Script, or Resend)
/track     ──► function "place-order" (number + phone must both match)
/admin     ──► Appwrite sign-in, members of team "admins" only:
               products + photos (add / edit / bulk delete), orders (live, change status, delete)
```

| Appwrite resource | ID | Who can use it |
|---|---|---|
| Database | `shop` | — |
| Table | `products` | read: anyone · write: team `admins` |
| Table | `orders` | team `admins` only (the function writes new orders with its own key) |
| Table | `counters` | API keys only (the order-number counter) |
| Bucket | `product-images` | view: anyone · upload/delete: team `admins` |
| Team | `admins` | the people who can sign in at `/admin` |
| Function | `place-order` | anyone can run it (checkout + tracking) |

## 1. Create the project
1. Sign in at [cloud.appwrite.io](https://cloud.appwrite.io) (or open your own Appwrite server) and create a project.
2. **Overview → Add platform → Web**. Add your site's hostname, e.g. `rizwanstationers.com`,
   and again `localhost` for development. Without this the browser blocks Appwrite (CORS).
3. **Overview → API keys → Create API key**. Give it the scopes listed in `appwrite/.env.example`.
   This key is only for the scripts below. Never put it in the website.

## 2. Create everything with one command
```bash
cp appwrite/.env.example appwrite/.env     # fill in endpoint, project ID, API key, admin email + password
npm run appwrite:setup
```
This creates the database, the tables with their columns and indexes, the bucket, the `admins` team,
the admin account, and the `place-order` function, and then deploys its code. The command is safe to
run again: anything that already exists is kept.

To change the function's settings later (email, `SITE_URL`…), edit `appwrite/.env` and run
`npm run appwrite:setup -- --no-deploy`.

## 3. Copy the products from the old API
```bash
npm run appwrite:migrate
```
This copies every product and its photos into Appwrite. Each product keeps its old ID, so links like
`/product/log-book-large-12` keep working. Products that were already copied are skipped, so you can
run it again if it stops partway.

## 4. Website
Use the **Project ID** and **API endpoint** from Settings:

- Local: create `.env.local` (see `.env.example`), then restart `npm run dev`.
- Netlify: **Site configuration → Environment variables**: add `VITE_APPWRITE_ENDPOINT` and
  `VITE_APPWRITE_PROJECT_ID`, then redeploy. You can delete the old `VITE_SUPABASE_*` variables.

## 5. Email (optional)
- **Gmail, free, no domain:** follow the steps at the top of `email/apps-script.gs`.
- **Your own domain:** set `RESEND_API_KEY` and `RESEND_FROM` instead.

After either one, run `npm run appwrite:setup -- --no-deploy`.

## More admins
Go to **Console → Auth → Users → Create user**, then **Auth → Teams → admins → Create membership**
and add that user. Only members of `admins` can sign in to `/admin`.
