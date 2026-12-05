// Minimalist launcher icon (viewfinder corners + QR finder "lens") in one colour per app theme,
// plus <activity-alias> entries so the app can switch its launcher icon to match the chosen theme.
const fs = require("fs");
const path = require("path");

const THEMES = {
  aura: ["#140A26", "#C69BFF"],
  status: ["#1B1B1D", "#FFB08A"],
  calm: ["#284A41", "#F0A36C"],
  ocean: ["#17465B", "#8FD8F2"],
  sunset: ["#B23A2E", "#FFD2A8"],
  lavender: ["#3F3470", "#CBBCFF"],
  night: ["#151A30", "#9AA8FF"],
  casino: ["#2A1050", "#FBBF24"],
  spin: ["#1E1B6B", "#34D77B"],
};
const DEFAULT = "aura";
const LIGHT = "#F5F1EE";
const cap = (s) => s[0].toUpperCase() + s.slice(1);

const corners = "M33,45 V39 A6,6 0 0 1 39,33 H45 M63,33 H69 A6,6 0 0 1 75,39 V45 M75,63 V69 A6,6 0 0 1 69,75 H63 M45,75 H39 A6,6 0 0 1 33,69 V63";
const rr = (x, y, s, r) => `M${x + r},${y} H${x + s - r} A${r},${r} 0 0 1 ${x + s},${y + r} V${y + s - r} A${r},${r} 0 0 1 ${x + s - r},${y + s} H${x + r} A${r},${r} 0 0 1 ${x},${y + s - r} V${y + r} A${r},${r} 0 0 1 ${x + r},${y} Z`;

const fg = (bg, ac) => `<vector xmlns:android="http://schemas.android.com/apk/res/android"
    android:width="108dp" android:height="108dp" android:viewportWidth="108" android:viewportHeight="108">
    <path android:pathData="${corners}" android:strokeColor="${LIGHT}" android:strokeWidth="5" android:strokeLineCap="round" android:strokeLineJoin="round" />
    <path android:fillColor="${ac}" android:pathData="${rr(43, 43, 22, 7)}" />
    <path android:fillColor="${bg}" android:pathData="${rr(48, 48, 12, 4)}" />
    <path android:fillColor="${ac}" android:pathData="${rr(51.5, 51.5, 5, 1.6)}" />
</vector>
`;
const mono = `<vector xmlns:android="http://schemas.android.com/apk/res/android"
    android:width="108dp" android:height="108dp" android:viewportWidth="108" android:viewportHeight="108">
    <path android:pathData="${corners}" android:strokeColor="#FFFFFF" android:strokeWidth="5" android:strokeLineCap="round" android:strokeLineJoin="round" />
    <path android:pathData="${rr(45.5, 45.5, 17, 5.5)}" android:strokeColor="#FFFFFF" android:strokeWidth="5" />
    <path android:fillColor="#FFFFFF" android:pathData="${rr(51.5, 51.5, 5, 1.6)}" />
</vector>
`;

module.exports = function (res, manifestPath) {
  const put = (p, c) => { fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, c); };
  put(path.join(res, "drawable", "ic_lq_mono.xml"), mono);
  for (const [t, [bg, ac]] of Object.entries(THEMES)) {
    put(path.join(res, "drawable", `ic_lq_fg_${t}.xml`), fg(bg, ac));
    put(path.join(res, "values", `ic_lq_${t}.xml`), `<?xml version="1.0" encoding="utf-8"?>\n<resources><color name="ic_lq_bg_${t}">${bg}</color></resources>\n`);
    const adaptive = `<?xml version="1.0" encoding="utf-8"?>
<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">
    <background android:drawable="@color/ic_lq_bg_${t}" />
    <foreground android:drawable="@drawable/ic_lq_fg_${t}" />
    <monochrome android:drawable="@drawable/ic_lq_mono" />
</adaptive-icon>
`;
    put(path.join(res, "mipmap-anydpi-v26", `ic_lq_${t}.xml`), adaptive);
    if (t === DEFAULT) {
      put(path.join(res, "mipmap-anydpi-v26", "ic_launcher.xml"), adaptive);
      put(path.join(res, "mipmap-anydpi-v26", "ic_launcher_round.xml"), adaptive);
    }
    // Android 7.x fallback: same PNG as the default icon
    for (const d of ["mdpi", "hdpi", "xhdpi", "xxhdpi", "xxxhdpi"]) {
      const src = path.join(res, "mipmap-" + d, "ic_launcher.png");
      if (fs.existsSync(src)) fs.copyFileSync(src, path.join(res, "mipmap-" + d, `ic_lq_${t}.png`));
    }
  }

  let x = fs.readFileSync(manifestPath, "utf8");
  if (!x.includes("IconStatus")) {
    // the launcher entry moves from MainActivity to one alias per theme
    x = x.replace(/(<activity[\s\S]*?android:name="\.MainActivity"[\s\S]*?)\s*<category android:name="android\.intent\.category\.LAUNCHER" \/>/, "$1");
    const aliases = Object.keys(THEMES).map((t) => `
        <activity-alias
            android:name=".Icon${cap(t)}"
            android:targetActivity=".MainActivity"
            android:enabled="${t === DEFAULT}"
            android:exported="true"
            android:icon="@mipmap/ic_lq_${t}"
            android:roundIcon="@mipmap/ic_lq_${t}"
            android:label="@string/app_name">
            <intent-filter>
                <action android:name="android.intent.action.MAIN" />
                <category android:name="android.intent.category.LAUNCHER" />
            </intent-filter>
        </activity-alias>`).join("");
    x = x.replace("</application>", aliases + "\n    </application>");
    fs.writeFileSync(manifestPath, x);
    console.log("Theme launcher icons + aliases added");
  }
};
module.exports.THEMES = THEMES;
module.exports.rr = rr;
module.exports.corners = corners;
