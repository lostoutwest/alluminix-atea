> Android/C6 at Stoke is the installation baseline. iOS is retained but has not
> been rebuilt or physically accepted in this cleanup. Configure a six-digit
> `VITE_INSTALLER_ACCESS_PIN` in your ignored environment settings before building.

# Build the Atea iOS IPA

The iOS project is generated and synchronized with the current web app. A signed IPA must be archived on macOS with Xcode because Apple's iOS SDK and signing tools are not available on Windows.

1. Copy this repository or the prepared Xcode ZIP to a Mac.
2. Install the current Xcode release and accept its licence.
3. From the repository root, run:

   ```sh
   npm install
   npm run build
   npx cap sync ios
   ```

4. Open `ios/App/App.xcodeproj` in Xcode.
5. Select the **App** target, open **Signing & Capabilities**, select the Apple Developer team, and confirm the bundle identifier `com.mgboo.atea` is available to that team.
6. Select **Any iOS Device (arm64)** as the run destination.
7. Choose **Product > Archive**.
8. In Organizer, choose **Distribute App**, select the intended distribution method, and export or upload the signed build.

The project targets iOS 15 or newer. The app icon and launch artwork are already branded for Atea/Alluminix.
