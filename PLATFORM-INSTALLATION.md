# MediAssist app installation

The app branch packages the latest clinical workspace from the website while keeping the production website branch separate.

## Android
Download the **MediAssist-Android-APK** artifact from the Android workflow run. The debug APK is intended for testing and may require allowing installation from the browser or file manager. The APK opens the clinical workspace directly, not the public landing page.

## iPhone and iPad
For a personal install, open https://getmediassist.online/app.html in Safari, tap Share, choose **Add to Home Screen**, and keep the name **MediAssist**. This is the supported installable iOS web-app route.
A native iOS simulator build is also generated for development. It is not installable on a physical iPhone. A signed IPA/TestFlight release requires Apple signing credentials and an Apple Developer account.

## Windows
Download the Windows installer (.exe) or portable build from the Desktop workflow artifacts.

## macOS
Download the .dmg or .zip from the Desktop workflow artifacts. Builds are unsigned; macOS may show a security warning until signing and notarization are configured.

## Linux
Download the AppImage (make it executable before launching) or the .deb package from the Desktop workflow artifacts.

## PDF and printing
On Android/iOS native builds, PDF export opens the system share sheet so the user can save the file to device storage or another destination. Prescription printing uses the native print service. On desktop and browser installs, the standard download and print dialogs are used.

## AI and connectivity
The packaged Android and desktop apps send AI requests to the MediAssist API at https://getmediassist.online. AI, account login, and cloud sync require an internet connection. Local/offline features remain available as supported by the app's cached data and browser storage.

## Data safety
This build uses the current website app source. It does not delete or migrate existing patient records. Before replacing an installed app, keep a current backup of your records.
