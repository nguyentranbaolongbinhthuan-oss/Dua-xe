import fs from 'node:fs';
import path from 'node:path';

const manifestPath = path.resolve('android/app/src/main/AndroidManifest.xml');
if (fs.existsSync(manifestPath)) {
  let xml = fs.readFileSync(manifestPath, 'utf8');
  if (!xml.includes('android:screenOrientation=')) {
    xml = xml.replace(
      /<activity\s+/,
      '<activity android:screenOrientation="sensorLandscape" '
    );
  }
  if (!xml.includes('android:keepScreenOn=')) {
    xml = xml.replace(
      /<activity\s+/,
      '<activity android:keepScreenOn="true" '
    );
  }
  fs.writeFileSync(manifestPath, xml, 'utf8');
  console.log('Patched AndroidManifest.xml (sensorLandscape + keepScreenOn)');
} else {
  console.error('AndroidManifest.xml not found at', manifestPath);
  process.exit(1);
}

const stylesPath = path.resolve('android/app/src/main/res/values/styles.xml');
if (fs.existsSync(stylesPath)) {
  let styles = fs.readFileSync(stylesPath, 'utf8');
  if (!styles.includes('android:windowFullscreen')) {
    styles = styles.replace(
      /(<style[^>]*name="AppTheme\.NoActionBar"[^>]*>)/,
      '$1\n        <item name="android:windowFullscreen">true</item>\n        <item name="android:windowLayoutInDisplayCutoutMode">shortEdges</item>'
    );
    fs.writeFileSync(stylesPath, styles, 'utf8');
    console.log('Patched styles.xml (fullscreen + cutout)');
  }
}
