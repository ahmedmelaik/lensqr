lens Qr - Capacitor 8 project (targets Android 16 / API 36 - required by Google Play)

Requirements: Node.js 22+, JDK 21, Android Studio Otter (2025.2.1) or newer.

First time:   npm install  ->  npm run setup  ->  npm run open
After edits:  npm run sync
Existing android folder from an older version: delete it, then run npm run setup again.

Build AAB for Google Play: Android Studio > Build > Generate Signed App Bundle / APK > Android App Bundle.
Source images for icon/splash: assets/   (applied by scripts/patch-manifest.js)

Quick Settings tile + home widget:
  - Tile/widget are added automatically by scripts/patch-manifest.js (npm run setup / npm run sync).
    Add the tile: swipe down twice > edit (pencil) > drag "Scan QR". Add the widget: long-press home screen > Widgets > lens Qr.
  - Play Store material: store/ (privacy-policy.html, listing.txt, PLAY_CHECKLIST.md)

Designs: 3 styles in the Pickbook look - Soft (cream + coral, raised buttons), Matte (flat, black accents) and Aurora (dark violet glass, orange). Soft and Matte follow the phone light/dark mode. Switch from the menu (globe icon) > Design. The launcher icon follows the chosen style.
The app contains NO ads (AdMob was removed completely).

Layouts (menu 🌐 > Layout): Classic (bottom tab bar), Floating (floating icon dock + soft cards), Dashboard (home with big icon tiles + quick text-to-QR + recent scans).

4th layout "Camera": full-screen camera with a centered scan guide, floating round buttons (start, stop, gallery, flashlight) and a dark floating dock.

Widgets: (1) Scan+Create (3x1)  (2) My Codes (4x3, shows your 6 most recent saved codes; tap a code to open it, tap the header to open My Codes).

Default layout is now "Camera" (full-screen scanner). Scanning is throttled (~7 scans/sec) and uses the native BarcodeDetector when available.
If a widget shows "Can't load widget": remove it from the home screen, run npm run sync, rebuild, add it again.

The large "My Codes" widget was removed. Widgets now: Scan + Create (3x1).
