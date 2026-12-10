# GoBnB

Property booking marketplace (resorts, villas, homestays) with three roles:
guest, host and super admin.

| Part | Tech | Folder |
|---|---|---|
| API | FastAPI (Python 3.11+) + MongoDB | `backend/` |
| Website | React 19 (CRA + craco), Tailwind, shadcn/ui | `frontend/` |
| Android / iOS apps | Capacitor 8 wrapping the same React app | `frontend/android`, `frontend/ios` |

## Features

- **Guests**: search by place, dates, guests, category and filters (price, bedrooms, amenities, sort);
  wishlist; book and pay with Razorpay (UPI, cards, net banking); cancel with automatic refund by
  the listing's policy; reviews; chat with host; arrival guide (check-in notes, Wi-Fi) after confirmation;
  notifications (in-app, live, and email).
- **Hosts**: list properties with photo upload; accept/decline paid requests (decline refunds the guest);
  calendar; earnings with monthly chart; reviews with replies; bank/UPI payout details (encrypted).
- **Admin**: approve listings; manage hosts, guests, bookings; refunds; payouts (mark paid with UTR);
  live dashboard numbers; **System Settings > Payments** to enter Razorpay keys, fee % and commission %.
- **All users**: one sign-in/sign-up page (guest or host), forgot/reset password, profile, change
  password, delete account, Privacy and Terms pages.

Hosting: see [docs/HOSTING.md](docs/HOSTING.md) (`render.yaml` included).

## Run locally

```bash
# 1. MongoDB on localhost:27017 (e.g. `docker run -d -p 27017:27017 mongo:7`)

# 2. Backend
cd backend
python -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env            # then edit JWT_SECRET
python seed_db.py && python seed_samples.py   # demo data
uvicorn server:app --reload --port 8001

# 3. Frontend
cd ../frontend
cp .env.example .env
yarn install
yarn start                      # http://localhost:3000
```

Demo logins (from the seed scripts): `superadmin@gobnb.com / superadmin123`,
`host@gobnb.com / host123`, `rahul@gmail.com / guest123`.

## Tests

With the backend running and seeded (local MongoDB):
`python tests/api_smoke_test.py http://localhost:8001/api` and `python tests/api_features_test.py`

## Mobile apps

See [docs/MOBILE_APPS.md](docs/MOBILE_APPS.md).
