// Without an Apple certificate the Mac app would ship with no signature at all, and macOS
// (above all on Apple silicon) then says it "is damaged and can't be opened". An ad-hoc
// signature fixes that: macOS shows the normal "unidentified developer" prompt instead,
// which can be allowed once in System Settings → Privacy & Security → Open Anyway.
// Runs after packing, before the disk image and zip are made. Skipped when a real certificate is configured.
const { execFileSync } = require('node:child_process');
const path = require('node:path');

exports.default = async function adhocSign(context) {
  if (context.electronPlatformName !== 'darwin') return;
  if (process.env.CSC_LINK) return; // a real certificate signs the app
  const app = path.join(context.appOutDir, `${context.packager.appInfo.productFilename}.app`);
  const ents = path.join(__dirname, 'entitlements.mac.plist');
  console.log(`ad-hoc signing ${app}`);
  execFileSync('codesign', ['--force', '--deep', '--sign', '-', '--options', 'runtime', '--entitlements', ents, app], { stdio: 'inherit' });
  execFileSync('codesign', ['--verify', '--deep', '--strict', '--verbose=2', app], { stdio: 'inherit' });
};
