"""Fill the App Store listing for GoBnB through the App Store Connect API.

Run by .github/workflows/mobile-ios.yml (task: listing / submit) (GitHub runner has the API key secret).
Sets: app info (category, subtitle, privacy URL), version text, age rating, review contact,
iPhone screenshots (store/ios/screenshots), attaches the newest processed build, and
with --submit sends the version to App Review.

Things the API cannot do (do them in the App Store Connect website): App Privacy labels,
the reviewer demo password, prices/availability if not already set.
"""
import argparse
import glob
import hashlib
import json
import os
import sys
import time

import jwt
import requests

KEY_ID = os.environ["KEY_ID"]
ISSUER_ID = os.environ["ISSUER_ID"]
KEY = open(os.environ["KEY_FILE"]).read()
BUNDLE = "com.gobnb.app"
BASE = "https://api.appstoreconnect.apple.com"

SUBTITLE = "Homestays, villas & resorts"
PROMO = "Book homestays, villas and resorts across India. Hosts list free with 0% commission."
KEYWORDS = "homestay,villa,resort,hotel,booking,travel,goa,manali,stay,vacation,rental,india,host"
DESCRIPTION = """GoBnB helps you find and book beautiful stays across India: beach villas in Goa, mountain homestays in Manali, heritage havelis in Rajasthan and resorts for every budget.

For guests
• Search by city, dates and number of guests
• Filter by price, bedrooms, amenities and type of stay
• See photos, amenities, house rules and real guest reviews
• Save favourites to your wishlist and compare places
• Pay securely with UPI, cards or net banking
• Clear cancellation policy and refunds
• Chat with your host and get check-in details after confirmation
• Rate and review your stay

For hosts: 0% commission
• List your resort, villa or homestay for free
• Import details from your existing listing to get started fast
• Accept or decline booking requests, or turn on Instant Book
• Manage your calendar, weekend and custom prices
• Track bookings, earnings and payouts
• Switch between guest and host mode in the same app

Need help? Write to support@gobnb.co.in or visit https://gobnb.co.in"""
WHATS_NEW = ("New in this version: message a host before you book, photo reviews, change your trip dates, "
             "pay at the property, day-use stays, an AI trip planner, booking reminders and notifications, "
             "plus faster search and many fixes.")

REVIEW_NOTES = (
    "PURPOSE: GoBnB is a marketplace for short stays in India (homestays, villas, hotels). Travellers find and book "
    "verified stays and chat with the host; owners list for free and manage bookings, calendar and earnings.\n"
    "ACCESS: Browsing works without an account. Guest demo: rahul@gmail.com. Host demo: host@gobnb.com (same password). "
    "Sign-up shows a demo OTP on screen. Payments run in DEMO mode (no real money). Host tools are under Menu.\n"
    "UGC SAFETY: 'Report' link on every review, received chat message and listing; chat menu (three dots) > Block; "
    "Profile > Blocked people; reports reviewed by our team within 24 hours; zero-tolerance Terms at gobnb.co.in/terms.\n"
    "ACCOUNT DELETION: Profile > Delete account.\n"
    "SERVICES: own API (gobnb.co.in), Razorpay (payments), MSG91 (SMS OTP), SMTP email, Google Maps links, "
    "Unsplash photos for sample listings, Anthropic Claude for optional support assistant.\n"
    "REGIONS: India only, same features for all users.\n"
    "IN-APP PURCHASE: none. Stays are real-world services paid outside IAP (3.1.3(e))."
)


def token():
    now = int(time.time())
    return jwt.encode({"iss": ISSUER_ID, "iat": now, "exp": now + 1100, "aud": "appstoreconnect-v1"},
                      KEY, algorithm="ES256", headers={"kid": KEY_ID})


def api(method, path, body=None, ok_errors=()):
    url = path if path.startswith("http") else BASE + path
    for attempt in range(4):
        r = requests.request(method, url, headers={"Authorization": "Bearer " + token(),
                                                   "Content-Type": "application/json"},
                             data=json.dumps(body) if body is not None else None, timeout=120)
        if r.status_code in (429, 500, 502, 503) and attempt < 3:
            time.sleep(5 * (attempt + 1))
            continue
        break
    if r.status_code >= 400:
        if r.status_code in ok_errors:
            print(f"  (ignored {r.status_code}) {r.text[:300]}")
            return {}
        print(f"ERROR {method} {path} -> {r.status_code}\n{r.text[:2000]}")
        r.raise_for_status()
    return r.json() if r.text else {}


def step(name):
    print(f"\n== {name}")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--version", default="1.0.3")
    ap.add_argument("--submit", action="store_true")
    ap.add_argument("--contact-first", default="Rajeev")
    ap.add_argument("--contact-last", default="Kumar")
    ap.add_argument("--contact-phone", default="")
    ap.add_argument("--contact-email", default="support@gobnb.co.in")
    args = ap.parse_args()
    problems = []

    app = api("GET", f"/v1/apps?filter[bundleId]={BUNDLE}")["data"][0]
    app_id = app["id"]
    print("app", app_id, app["attributes"]["name"])

    step("Content rights")
    api("PATCH", f"/v1/apps/{app_id}", {"data": {"type": "apps", "id": app_id, "attributes": {
        "contentRightsDeclaration": "USES_THIRD_PARTY_CONTENT"}}}, ok_errors=(409,))

    step("App info: category, subtitle, privacy policy (409 = locked while live or in review; skipped)")
    infos = api("GET", f"/v1/apps/{app_id}/appInfos")["data"]
    info = next((i for i in infos if i["attributes"].get("appStoreState") not in ("READY_FOR_SALE", "REPLACED_WITH_NEW_INFO")), infos[0])
    api("PATCH", f"/v1/appInfos/{info['id']}", {"data": {"type": "appInfos", "id": info["id"], "relationships": {
        "primaryCategory": {"data": {"type": "appCategories", "id": "TRAVEL"}}}}}, ok_errors=(409,))
    for loc in api("GET", f"/v1/appInfos/{info['id']}/appInfoLocalizations")["data"]:
        api("PATCH", f"/v1/appInfoLocalizations/{loc['id']}", {"data": {"type": "appInfoLocalizations", "id": loc["id"], "attributes": {
            "subtitle": SUBTITLE, "privacyPolicyUrl": "https://gobnb.co.in/privacy"}}}, ok_errors=(409,))
        print("  localization", loc["attributes"]["locale"], "updated")

    step("Age rating")
    ar = api("GET", f"/v1/appInfos/{info['id']}/ageRatingDeclaration")["data"]
    none_fields = ["alcoholTobaccoOrDrugUseOrReferences", "contests", "gamblingSimulated", "medicalOrTreatmentInformation",
                   "profanityOrCrudeHumor", "sexualContentGraphicAndNudity", "sexualContentOrNudity", "horrorOrFearThemes",
                   "matureOrSuggestiveThemes", "violenceCartoonOrFantasy", "violenceRealistic",
                   "violenceRealisticProlongedGraphicOrSadistic", "gunsOrOtherWeapons"]
    attrs = {k: "NONE" for k in none_fields if k in ar["attributes"]}
    for k in ("gambling", "unrestrictedWebAccess", "lootBox", "messagingAndChat", "userGeneratedContent",
              "advertising", "ageAssurance", "parentalControls", "healthOrWellnessTopics", "socialMedia"):
        if k in ar["attributes"] or k == "socialMedia":
            attrs[k] = k in ("messagingAndChat", "userGeneratedContent")
    try:
        api("PATCH", f"/v1/ageRatingDeclarations/{ar['id']}", {"data": {"type": "ageRatingDeclarations", "id": ar["id"], "attributes": attrs}})
        print("  set", sorted(attrs))
    except Exception as e:  # new questions appear over time; report and carry on
        if str(e).startswith("409"):  # locked while the current app info is live; it was set before
            print("  age rating locked (409), keeping the current answers")
        else:
            problems.append(f"age rating: {e}")

    step("Version " + args.version)
    versions = api("GET", f"/v1/apps/{app_id}/appStoreVersions?filter[platform]=IOS")["data"]
    editable = [v for v in versions if v["attributes"]["appStoreState"] in
                ("PREPARE_FOR_SUBMISSION", "DEVELOPER_REJECTED", "REJECTED", "METADATA_REJECTED")]
    if editable:
        ver = editable[0]
        api("PATCH", f"/v1/appStoreVersions/{ver['id']}", {"data": {"type": "appStoreVersions", "id": ver["id"], "attributes": {
            "versionString": args.version, "copyright": "2026 PyTech Digital Private Limited", "releaseType": "AFTER_APPROVAL"}}})
    else:
        ver = api("POST", "/v1/appStoreVersions", {"data": {"type": "appStoreVersions", "attributes": {
            "platform": "IOS", "versionString": args.version, "copyright": "2026 PyTech Digital Private Limited",
            "releaseType": "AFTER_APPROVAL"}, "relationships": {"app": {"data": {"type": "apps", "id": app_id}}}}})["data"]
    vid = ver["id"]
    print("  version id", vid, ver["attributes"]["appStoreState"])

    # An update to an app that is already on the App Store must say what's new.
    released = any(v["attributes"]["appStoreState"] in ("READY_FOR_SALE", "REPLACED_WITH_NEW_VERSION")
                   for v in versions if v["id"] != vid)
    locs = api("GET", f"/v1/appStoreVersions/{vid}/appStoreVersionLocalizations")["data"]
    for loc in locs:
        text = {"description": DESCRIPTION, "keywords": KEYWORDS, "promotionalText": PROMO,
                "supportUrl": "https://gobnb.co.in/terms", "marketingUrl": "https://gobnb.co.in"}
        if released:
            text["whatsNew"] = os.environ.get("WHATS_NEW") or WHATS_NEW
        api("PATCH", f"/v1/appStoreVersionLocalizations/{loc['id']}", {"data": {"type": "appStoreVersionLocalizations", "id": loc["id"], "attributes": text}})
        print("  text set for", loc["attributes"]["locale"])

    step("Screenshots (6.9 inch iPhone)")
    loc = locs[0]
    sets = api("GET", f"/v1/appStoreVersionLocalizations/{loc['id']}/appScreenshotSets")["data"]
    sset = next((s for s in sets if s["attributes"]["screenshotDisplayType"] == "APP_IPHONE_67"), None)
    if sset is None:
        sset = api("POST", "/v1/appScreenshotSets", {"data": {"type": "appScreenshotSets", "attributes": {"screenshotDisplayType": "APP_IPHONE_67"},
                   "relationships": {"appStoreVersionLocalization": {"data": {"type": "appStoreVersionLocalizations", "id": loc["id"]}}}}})["data"]
    for old in api("GET", f"/v1/appScreenshotSets/{sset['id']}/appScreenshots")["data"]:
        api("DELETE", f"/v1/appScreenshots/{old['id']}", ok_errors=(404, 409))
    for path in sorted(glob.glob("store/ios/screenshots/*.png")):
        data = open(path, "rb").read()
        shot = api("POST", "/v1/appScreenshots", {"data": {"type": "appScreenshots", "attributes": {
            "fileName": os.path.basename(path), "fileSize": len(data)},
            "relationships": {"appScreenshotSet": {"data": {"type": "appScreenshotSets", "id": sset["id"]}}}}})["data"]
        for op in shot["attributes"]["uploadOperations"]:
            chunk = data[op["offset"]:op["offset"] + op["length"]]
            requests.request(op["method"], op["url"], data=chunk,
                             headers={h["name"]: h["value"] for h in op["requestHeaders"]}, timeout=120).raise_for_status()
        api("PATCH", f"/v1/appScreenshots/{shot['id']}", {"data": {"type": "appScreenshots", "id": shot["id"], "attributes": {
            "uploaded": True, "sourceFileChecksum": hashlib.md5(data).hexdigest()}}})
        print("  uploaded", path)

    step("App Review contact and notes")
    detail = api("GET", f"/v1/appStoreVersions/{vid}/appStoreReviewDetail", ok_errors=(404,)).get("data")
    rattrs = {"contactFirstName": args.contact_first, "contactLastName": args.contact_last,
              "contactEmail": args.contact_email,
              "demoAccountRequired": True, "demoAccountName": "rahul@gmail.com", "notes": REVIEW_NOTES}
    if args.contact_phone:
        rattrs["contactPhone"] = args.contact_phone
    has_pw = False
    try:
        if detail:
            api("PATCH", f"/v1/appStoreReviewDetails/{detail['id']}", {"data": {"type": "appStoreReviewDetails", "id": detail["id"], "attributes": rattrs}})
            has_pw = bool(detail["attributes"].get("demoAccountPassword")) or "demoAccountPassword" not in detail["attributes"]
        else:
            api("POST", "/v1/appStoreReviewDetails", {"data": {"type": "appStoreReviewDetails", "attributes": rattrs,
                "relationships": {"appStoreVersion": {"data": {"type": "appStoreVersions", "id": vid}}}}})
    except Exception as e:
        problems.append(f"App Review details not saved via API ({e}); fill them in App Store Connect")
    if not (args.contact_phone or (detail and detail["attributes"].get("contactPhone"))):
        problems.append("review contact phone is empty (enter it in App Store Connect > App Review section)")
    if not has_pw:
        problems.append("reviewer demo password is empty (enter it in App Store Connect > App Review section)")

    step("Build")
    builds = api("GET", f"/v1/builds?filter[app]={app_id}&filter[processingState]=VALID&sort=-uploadedDate&limit=5")["data"]
    if not builds:
        problems.append("no processed build yet (wait for Apple to finish processing, then run again)")
    else:
        b = builds[0]
        if b["attributes"].get("usesNonExemptEncryption") is None:
            api("PATCH", f"/v1/builds/{b['id']}", {"data": {"type": "builds", "id": b["id"], "attributes": {"usesNonExemptEncryption": False}}}, ok_errors=(409,))
        api("PATCH", f"/v1/appStoreVersions/{vid}/relationships/build", {"data": {"type": "builds", "id": b["id"]}})
        print("  attached build", b["attributes"]["version"])

    step("Price")
    sched = api("GET", f"/v1/apps/{app_id}/appPriceSchedule", ok_errors=(404,)).get("data")
    if not sched:
        pts = api("GET", f"/v1/apps/{app_id}/appPricePoints?filter[territory]=USA&limit=5")["data"]
        free = next(p for p in pts if float(p["attributes"]["customerPrice"]) == 0)
        api("POST", "/v1/appPriceSchedules", {
            "data": {"type": "appPriceSchedules", "relationships": {
                "app": {"data": {"type": "apps", "id": app_id}},
                "baseTerritory": {"data": {"type": "territories", "id": "USA"}},
                "manualPrices": {"data": [{"type": "appPrices", "id": "${price}"}]}}},
            "included": [{"type": "appPrices", "id": "${price}", "attributes": {"startDate": None},
                          "relationships": {"appPricePoint": {"data": {"type": "appPricePoints", "id": free["id"]}}}}]},
            ok_errors=(409,))
        print("  set to free")
    else:
        print("  price already set")

    print("\nPROBLEMS:" if problems else "\nAll listing steps done.")
    for p in problems:
        print(" -", p)

    if args.submit:
        step("Submit for App Review")
        if problems:
            print("Not submitting because of the problems above.")
            sys.exit(1)
        open_subs = api("GET", f"/v1/reviewSubmissions?filter[app]={app_id}&filter[state]=READY_FOR_REVIEW,UNRESOLVED_ISSUES&filter[platform]=IOS")["data"]
        sub = open_subs[0] if open_subs else api("POST", "/v1/reviewSubmissions", {"data": {"type": "reviewSubmissions", "attributes": {"platform": "IOS"},
                  "relationships": {"app": {"data": {"type": "apps", "id": app_id}}}}})["data"]
        items = api("GET", f"/v1/reviewSubmissions/{sub['id']}/items")["data"]
        if not items:
          api("POST", "/v1/reviewSubmissionItems", {"data": {"type": "reviewSubmissionItems", "relationships": {
            "reviewSubmission": {"data": {"type": "reviewSubmissions", "id": sub["id"]}},
            "appStoreVersion": {"data": {"type": "appStoreVersions", "id": vid}}}}})
        api("PATCH", f"/v1/reviewSubmissions/{sub['id']}", {"data": {"type": "reviewSubmissions", "id": sub["id"], "attributes": {"submitted": True}}})
        print("Submitted for review:", sub["id"])


if __name__ == "__main__":
    main()
