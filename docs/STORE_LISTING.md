# GoBnB: Play Store and App Store submission kit

App id / bundle id: `com.gobnb.app`. Category: **Travel & Local** (Play) / **Travel** (App Store).
Artwork is in `/store` of the project files: 512px Play icon, 1024px App Store icon, 1024×500 feature graphic.

## Listing text

**App name:** GoBnB: Resorts, Villas & Homestays  (App Store limit 30 chars: `GoBnB - Stays in India`)

**Short description (Play, 80 chars):**
Book resorts, villas and homestays across India. Pay securely with UPI or card.

**App Store subtitle (30 chars):** Resorts, villas & homestays

**Full description:**
GoBnB helps you find and book beautiful stays across India: beach villas in Goa, mountain
homestays in Manali, heritage havelis in Rajasthan and resorts for every budget.

For guests
• Search by place, dates and number of guests
• Filter by price, bedrooms, amenities and type of stay
• Save favourites to your wishlist
• Pay securely with UPI, cards or net banking (Razorpay)
• Clear cancellation policy and automatic refunds
• Chat with your host and get check-in details, Wi-Fi and directions after confirmation
• Rate and review your stay

For hosts
• List your resort, villa or homestay with photos
• Accept or decline booking requests
• Calendar, earnings and payout tracking
• Reply to guest reviews

**Keywords (App Store, 100 chars):**
homestay,villa,resort,hotel,booking,travel,goa,manali,stay,vacation,rental,india

**Support URL:** `https://<website>/terms`  **Privacy policy URL:** `https://<website>/privacy`
**Marketing URL:** `https://<website>`

## Answers both stores ask

- **Login / review account**: give the reviewer a guest account with a demo booking, e.g.
  `reviewer@gobnb.app` with a password you set. Create it from the app before submitting.
- **Account deletion**: in the app, Profile > Account settings > Delete account. (Both stores require this.)
- **Payments**: real-world services (hotel stays) are paid with Razorpay, which is allowed
  outside Apple/Google in-app purchase.
- **Data safety (Play) / App Privacy (Apple)**: collected: name, email, phone, photos (uploaded
  by user), payment info handled by Razorpay (not stored by GoBnB), messages, booking history.
  Used for app functionality and account management. Not sold, not used for tracking/ads.
  Data encrypted in transit (HTTPS). Users can request deletion (in-app).
- **Content rating**: everyone / 4+. No user-generated content beyond reviews and chat
  (moderated by admin).
- **Target audience**: 18+.
- **Encryption (Apple)**: uses only standard HTTPS → `ITSAppUsesNonExemptEncryption = NO`
  (already set in Info.plist).

## Screenshots needed

- Play: at least 2 phone screenshots (1080×1920 or similar), plus 7" and 10" tablet if you want tablet listing.
- App Store: 6.9" iPhone (1320×2868) is required; iPad 13" only if iPad is supported.
Take them from the live app (home, property page, booking/payment, trips, host dashboard).

## Steps

### Google Play (one-time $25)
1. Create a developer account at play.google.com/console (identity check takes 1–3 days).
   New personal accounts must run a **closed test with 12 testers for 14 days** before production.
2. Create app "GoBnB", fill the listing above, Data safety, content rating, target audience.
3. Build the AAB: GitHub > Actions > **Android app** > Run workflow (see secrets in the workflow file),
   download the `.aab`, upload to **Testing > Closed testing**, then Production.
4. Keep Play App Signing on (default). The upload key is in `android-signing-PRIVATE/`.

### Apple App Store ($99/year)
1. Enroll at developer.apple.com (individual or organisation; organisation needs a D-U-N-S number).
2. In App Store Connect create the app with bundle id `com.gobnb.app`.
3. Create an App Store Connect API key (Users and Access > Integrations), add the secrets listed in
   `.github/workflows/mobile-ios.yml`, run **iOS app** workflow. The build appears in TestFlight.
   (No Mac needed. With a Mac you can instead open `frontend/ios/App/App.xcodeproj` and Archive.)
4. Fill the listing, privacy answers and review notes, attach the build, submit for review.
