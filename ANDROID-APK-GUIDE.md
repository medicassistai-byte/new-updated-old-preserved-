# MediAssist mobile installation and Android APK preparation

## Install as an app (PWA)
Deploy the site over HTTPS. On Android Chrome, use the MediAssist Install App button (when the browser exposes the install prompt) or Chrome menu > Install app. This installs the website as a standalone app; it does not create an APK file.

## Build an Android APK with Capacitor
The ZIP is a responsive PWA foundation, not a signed APK. To create an APK, use a computer with Node.js LTS and Android Studio:

1. Install Capacitor: `npm install @capacitor/core @capacitor/cli @capacitor/android`
2. Configure a web asset folder such as `www/` containing the complete site assets.
3. Run `npx cap init MediAssist com.mediassist.ai --web-dir=www`
4. Run `npx cap add android` and `npx cap sync android`.
5. Run `npx cap open android`, configure app icons/version/signing, then use Android Studio > Build > Generate Signed Bundle / APK.

For Google Play, an alternative is a Trusted Web Activity built with Bubblewrap. It requires a verified HTTPS domain and `/.well-known/assetlinks.json`.

Never place Gemini API secrets in the app; keep them in the Cloudflare Worker environment. Test login, admin permissions, AI endpoints, printing and offline behavior on real devices before release. Offline cache does not make authentication or AI services work offline.

## Responsive QA widths
Test 320, 360, 390, 768, 1024 and 1366 CSS-pixel widths. Test drawer navigation, top actions, modals, forms, horizontally scrollable tables, prescription A4 print and landscape orientation.
