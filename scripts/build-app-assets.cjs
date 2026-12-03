// Builds the iOS app's icon and launch image.
//   node scripts/build-app-assets.cjs
// Run again when the logo changes; the results are committed under ios/.
//
// The icon comes from public/brand/app-icon-1024.png: a square PNG of at least
// 1024 x 1024 pixels (the CV mark on its background, as it should look on the
// home screen). App Store icons must be a full square with no transparency
// (iOS rounds the corners itself), so any transparent pixels are filled with
// white. Until that file exists the icon is left as it is (Capacitor's
// placeholder, fine for TestFlight but not for the App Store).
//
// The launch image is the site's white background, the same colour the web
// view shows until the site has loaded (capacitor.config.ts: backgroundColor).
const fs = require('node:fs');
const path = require('node:path');
const sharp = require('sharp');

const root = path.resolve(__dirname, '..');
const assets = (file) => path.join(root, 'ios/App/App/Assets.xcassets', file);
const ICON_SOURCE = path.join(root, 'public/brand/app-icon-1024.png');

const SITE_BACKGROUND = '#FFFFFF'; // --background in app/globals.css
const LAUNCH_SIZE = 2732;
const LAUNCH_FILES = ['splash-2732x2732.png', 'splash-2732x2732-1.png', 'splash-2732x2732-2.png'];

async function main() {
  for (const file of LAUNCH_FILES) {
    await sharp({ create: { width: LAUNCH_SIZE, height: LAUNCH_SIZE, channels: 3, background: SITE_BACKGROUND } })
      .png()
      .toFile(assets(`Splash.imageset/${file}`));
  }
  console.log('Launch image: plain', SITE_BACKGROUND);

  if (!fs.existsSync(ICON_SOURCE)) {
    console.log('No public/brand/app-icon-1024.png yet: the app icon is unchanged.');
    return;
  }
  const meta = await sharp(ICON_SOURCE).metadata();
  if ((meta.width || 0) < 1024 || meta.width !== meta.height) {
    throw new Error(`public/brand/app-icon-1024.png must be square and at least 1024 px (it is ${meta.width} x ${meta.height})`);
  }
  await sharp(ICON_SOURCE)
    .flatten({ background: SITE_BACKGROUND })
    .resize(1024, 1024)
    .removeAlpha()
    .png()
    .toFile(assets('AppIcon.appiconset/AppIcon-512@2x.png'));
  console.log('App icon: built from public/brand/app-icon-1024.png');
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
