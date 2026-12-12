# GoBnB on the Hostinger VPS (gobnb.co.in)

Server: Hostinger VPS KVM 2 (`srv2264499.hstgr.cloud`, 189.31.46.245). DNS for gobnb.co.in is at
GoDaddy: `A @ 189.31.46.245` and `CNAME www gobnb.co.in` only.

Runs as the Docker Manager app **gobnb** (hPanel > VPS > Docker Manager), defined by
`deploy/vps/docker-compose.hostinger.yml`:

| container | what |
|---|---|
| mongo | MongoDB 7, data in volume `gobnb_mongo-data` |
| api | FastAPI backend (`backend/Dockerfile`), secrets in volume `gobnb_api-data` (`/data/secrets`) |
| web | React site + Caddy (`deploy/vps/web.Dockerfile`, `Caddyfile`): HTTPS certificates, `/api` and `/ws` go to api |
| updater | auto-deploy, see below |

## Updating the site
Push to the branch named in `deploy/vps/DEPLOY_BRANCH` (on that branch). Within ~2 minutes the
updater notices the new commit and rebuilds api + web (a full rebuild takes ~5 minutes; the old
version keeps serving until the new one starts). To follow another branch (for example `main`),
commit its name into `deploy/vps/DEPLOY_BRANCH` on the branch being followed now.

## First admin
On an empty database the API creates `admin@gobnb.co.in` with a random password, stored in the
api container at `/data/secrets/admin_password`. To read it: Docker Manager > gobnb > container
`gobnb-api-1` > Terminal, then `cat /data/secrets/admin_password`. Change it after first login.
`JWT_SECRET` is generated once into `/data/secrets/jwt_secret`: never delete the `gobnb_api-data`
volume (it would log everyone out and make saved Razorpay/MSG91 keys unreadable).

## Settings
Optional env vars (Docker Manager > gobnb > Environment): `PAYMENTS_DEMO_MODE` (default true),
`ADMIN_EMAIL`, `SMTP_HOST`, `SMTP_USER`, `SMTP_PASSWORD`, `EMAIL_FROM`, `REACT_APP_LOGO_URL`.
Razorpay keys and the MSG91 (SMS OTP) Auth Key are entered in Admin > System Settings.
