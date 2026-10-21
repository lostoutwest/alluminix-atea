> Android/C6 at Stoke is the installation baseline. iOS is retained but has not
> been rebuilt or physically accepted in this cleanup. Configure a six-digit
> `VITE_INSTALLER_ACCESS_PIN` in your ignored environment settings before building.

# Atea Automation iOS build

The Capacitor iOS project contains the same restored UI and supplied Alluminix splash artwork as Android.

## Build on a Mac

1. Install Xcode and accept its licence.
2. From the repository root, run `npm install`, `npm run build`, and `npx cap sync ios`.
3. Open `ios/App/App.xcodeproj` in Xcode.
4. Select the App target, choose the Apple Developer team, and confirm the bundle identifier.
5. Run on an iPhone or choose Product > Archive to create a signed distribution build.

Music from local files and the four streaming services uses the iPhone's selected system audio output. Select a paired Bluetooth speaker from Control Centre before or after opening the music service.
