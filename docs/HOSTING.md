# Hosting GoBnB

GoBnB has three parts. Put them on two addresses of your domain:

| Part | Where | Example address |
|---|---|---|
| Website (React build, static files) | Render static site, Netlify, or any CDN | `https://gobnb.in` |
| API (FastAPI) | Render web service or a VPS | `https://api.gobnb.in` |
| Database | MongoDB Atlas (free M0 is enough to start) | connection string only |

Photos are stored inside MongoDB (GridFS), so the API needs no disk.

## Option A: Render (recommended, about $14/month)

`render.yaml` creates three things in the Singapore region:

| Service | What | Plan |
|---|---|---|
| `gobnb-mongo` | MongoDB 7 private service with a 1 GB disk (not reachable from the internet) | Starter + disk |
| `gobnb-api` | FastAPI | Starter (always on) |
| `gobnb-web` | React website | Static (free) |

The services find each other automatically (database address, API address, website address
for CORS). Steps:

1. Push the code to a GitHub repo that Render can read.
2. Render > **New > Blueprint** > pick the repo. Fill in the values it asks for:
   - `ADMIN_EMAIL`, `ADMIN_PASSWORD` (8+ characters): the first super admin. It is created only
     when the database has no super admin yet.
   - `SMTP_*`, `EMAIL_FROM`: your mail provider (Gmail app password, Zoho, Brevo...). Needed for
     password-reset and booking emails; leave empty to skip email for now.
   - `REACT_APP_LOGO_URL`: optional logo image URL.
   `JWT_SECRET` is generated for you. **Never change it after launch**: it signs logins and also
   encrypts the Razorpay keys saved in the admin panel.
3. Custom domain: add it under each service's **Settings > Custom Domains** (`gobnb.in` on
   `gobnb-web`, `api.gobnb.in` on `gobnb-api`) and create the DNS records Render shows. Then:
   - on `gobnb-api` set `CORS_ORIGINS=https://gobnb.in,https://www.gobnb.in` and `PUBLIC_WEB_URL=https://gobnb.in`
   - on `gobnb-web` set `REACT_APP_BACKEND_URL=https://api.gobnb.in` and redeploy.
4. Do **not** run `seed_db.py` or `seed_samples.py` against production: they create demo users
   with passwords that are public in this repository. To reset the admin password later, open the
   API's **Shell** tab and run `python create_admin.py you@yourdomain.com "Your Name"`.

Using MongoDB Atlas instead of the Render database: delete the `gobnb-mongo` service from
`render.yaml` and set `MONGO_URL` on the API to the Atlas connection string.

## Option B: VPS (Hostinger etc.)

See `deploy/README.md`. Use the same environment variables in `backend/.env`, run
`uvicorn server:app --host 127.0.0.1 --port 8001 --proxy-headers` behind Nginx with HTTPS,
and serve `frontend/build` with an SPA fallback to `index.html`.

## After the first deploy

1. Sign in as admin, open **System Settings > Payments**.
2. Paste the Razorpay **Key ID** and **Key Secret** (Razorpay Dashboard > Account &
   Settings > API Keys). Start with `rzp_test_` keys, click **Test connection**, book a
   stay with a Razorpay test card, then switch to live keys after Razorpay activates your account.
3. In Razorpay Dashboard > Webhooks, add the webhook URL shown on that page, choose the
   events `payment.captured` and `order.paid`, and paste the same secret into
   **Webhook secret**.
4. Set the guest service fee % and host commission %.
5. Turn **Allow demo payments** off before real guests arrive (the blueprint starts with it on for testing).
   Demo payments mark a booking as paid without money and are only for testing.

## Rules to keep in mind

- Run **one** API instance with one worker. Live chat and the hourly "mark stays completed"
  job run inside the process. (Scaling out needs Redis pub/sub first.)
- The free Render plan sleeps after 15 minutes, which breaks live chat and slows the first
  request. Use the Starter plan for the API.
- Host payouts are manual: in **Payouts & Wallet** the admin sees each payout due after
  the guest checks in, with the host's bank/UPI details, sends the money, and clicks
  **Mark paid** with the UTR. (Automatic payouts need Razorpay Route, a later step.)
- Mobile apps: build them with `REACT_APP_BACKEND_URL` set to the live API address. See
  `docs/MOBILE_APPS.md`.
