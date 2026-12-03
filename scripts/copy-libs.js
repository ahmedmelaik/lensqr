const fs = require("fs");
fs.mkdirSync("www/libs", { recursive: true });
fs.copyFileSync("node_modules/qr-code-styling/lib/qr-code-styling.js", "www/libs/qr-code-styling.js");
fs.copyFileSync("node_modules/jsqr/dist/jsQR.js", "www/libs/jsQR.js");
fs.copyFileSync("node_modules/bwip-js/dist/bwip-js-min.js", "www/libs/bwip-js-min.js");
fs.copyFileSync("node_modules/@zxing/library/umd/index.min.js", "www/libs/zxing.min.js");
fs.mkdirSync("www/fonts", { recursive: true });
for (const w of [400, 600, 700]) fs.copyFileSync(`node_modules/@fontsource/poppins/files/poppins-latin-${w}-normal.woff2`, `www/fonts/poppins-latin-${w}-normal.woff2`);
console.log("Libraries copied to www/libs (offline ready)");
