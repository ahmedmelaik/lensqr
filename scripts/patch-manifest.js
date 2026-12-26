const fs = require("fs");
const path = require("path");
const cfg = JSON.parse(fs.readFileSync("capacitor.config.json", "utf8"));
const base = "android/app/src/main";
const f = base + "/AndroidManifest.xml";
let x = fs.readFileSync(f, "utf8");

if (!x.includes("android.permission.CAMERA")) {
  const add = `
    <uses-permission android:name="android.permission.CAMERA" />
    <uses-feature android:name="android.hardware.camera" android:required="false" />
    <uses-feature android:name="android.hardware.camera.autofocus" android:required="false" />
`;
  x = x.replace("</manifest>", add + "</manifest>");
  console.log("Camera permission added");
}
if (!x.includes("android.intent.action.SEND")) {
  const filters = `
        <intent-filter>
            <action android:name="android.intent.action.SEND" />
            <category android:name="android.intent.category.DEFAULT" />
            <data android:mimeType="text/plain" />
        </intent-filter>
        <intent-filter>
            <action android:name="android.intent.action.PROCESS_TEXT" />
            <category android:name="android.intent.category.DEFAULT" />
            <data android:mimeType="text/plain" />
        </intent-filter>
    `;
  x = x.replace("</activity>", filters + "</activity>");
  console.log("Share / Process-text intent filters added");
}
if (!x.includes("QuickScanTileService")) {
  const comps = `
        <service
            android:name=".QuickScanTileService"
            android:exported="true"
            android:icon="@drawable/ic_scan"
            android:label="@string/tile_label"
            android:permission="android.permission.BIND_QUICK_SETTINGS_TILE">
            <intent-filter>
                <action android:name="android.service.quicksettings.action.QS_TILE" />
            </intent-filter>
        </service>
        <receiver android:name=".ScanWidgetProvider" android:exported="true" android:label="@string/widget_label">
            <intent-filter>
                <action android:name="android.appwidget.action.APPWIDGET_UPDATE" />
            </intent-filter>
            <meta-data android:name="android.appwidget.provider" android:resource="@xml/scan_widget_info" />
        </receiver>
    `;
  x = x.replace("</application>", comps + "</application>");
  console.log("Quick Settings tile and widget added to manifest");
}
x = x.replace(/\s*<receiver android:name="\.CodesWidgetProvider"[\s\S]*?<\/receiver>/, "");
fs.writeFileSync(f, x);

const JAVA = `package __PKG__;

import android.content.Intent;
import android.os.Bundle;
import android.webkit.JavascriptInterface;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
  private String pending = null;
  private String action = null;

  public class ShareBridge {
    @JavascriptInterface
    public String take() {
      String t = pending;
      pending = null;
      return t == null ? "" : t;
    }

    @JavascriptInterface
    public void setIcon(String theme) {
      if (theme == null || !theme.matches("[a-z]+")) return;
      getSharedPreferences("lensqr", MODE_PRIVATE).edit().putString("icon_want", theme).apply();
    }

    @JavascriptInterface
    public String action() {
      String a = action;
      action = null;
      return a == null ? "" : a;
    }

  }

  @Override
  public void onCreate(Bundle savedInstanceState) {
    super.onCreate(savedInstanceState);
    read(getIntent());
    getBridge().getWebView().addJavascriptInterface(new ShareBridge(), "AndroidShare");
    // Back: let the web app go back a screen first; only leave the app from the home screen
    getOnBackPressedDispatcher().addCallback(this, new androidx.activity.OnBackPressedCallback(true) {
      @Override
      public void handleOnBackPressed() {
        final androidx.activity.OnBackPressedCallback self = this;
        getBridge().getWebView().evaluateJavascript("(window.__back&&window.__back())?1:0", v -> {
          if (!"1".equals(v)) { self.setEnabled(false); getOnBackPressedDispatcher().onBackPressed(); self.setEnabled(true); }
        });
      }
    });
  }

  @Override
  public void onResume() {
    super.onResume();
    push(400);
  }

  @Override
  protected void onNewIntent(Intent intent) {
    super.onNewIntent(intent);
    setIntent(intent);
    read(intent);
    push(100);
  }

  // switch the launcher icon only when the app goes to the background, so it is not closed
  @Override
  public void onStop() {
    super.onStop();
    android.content.SharedPreferences sp = getSharedPreferences("lensqr", MODE_PRIVATE);
    String want = sp.getString("icon_want", null), cur = sp.getString("icon_cur", "lens");
    if (want == null || want.equals(cur)) return;
    String[] all = {"lens", "soft", "matte", "aurora"};
    android.content.pm.PackageManager pm = getPackageManager();
    boolean known = false;
    for (String t : all) if (t.equals(want)) known = true;
    if (!known) return;
    try {
      pm.setComponentEnabledSetting(new android.content.ComponentName(this, getPackageName() + ".Icon" + Character.toUpperCase(want.charAt(0)) + want.substring(1)),
        android.content.pm.PackageManager.COMPONENT_ENABLED_STATE_ENABLED, android.content.pm.PackageManager.DONT_KILL_APP);
      for (String t : all) {
        if (t.equals(want)) continue;
        pm.setComponentEnabledSetting(new android.content.ComponentName(this, getPackageName() + ".Icon" + Character.toUpperCase(t.charAt(0)) + t.substring(1)),
          android.content.pm.PackageManager.COMPONENT_ENABLED_STATE_DISABLED, android.content.pm.PackageManager.DONT_KILL_APP);
      }
      sp.edit().putString("icon_cur", want).apply();
    } catch (Exception ignored) {}
  }

  private void push(int delay) {
    if (pending == null && action == null) return;
    getBridge().getWebView().postDelayed(() ->
      getBridge().getWebView().evaluateJavascript("window.onSharedText&&window.onSharedText()", null), delay);
  }

  private void read(Intent i) {
    if (i == null) return;
    String act = i.getAction(), p = getPackageName();
    if ((p + ".QUICK_SCAN").equals(act)) { action = "scan"; return; }
    if ((p + ".QUICK_CREATE").equals(act)) { action = "create"; return; }
    String t = null;
    if (Intent.ACTION_SEND.equals(i.getAction())) {
      t = i.getStringExtra(Intent.EXTRA_TEXT);
    } else if (Intent.ACTION_PROCESS_TEXT.equals(i.getAction())) {
      CharSequence c = i.getCharSequenceExtra(Intent.EXTRA_PROCESS_TEXT);
      if (c != null) t = c.toString();
    }
    if (t != null && !t.trim().isEmpty()) pending = t;
  }
}
`;
const dir = path.join(base, "java", ...cfg.appId.split("."));
fs.mkdirSync(dir, { recursive: true });
fs.writeFileSync(path.join(dir, "MainActivity.java"), JAVA.replace("__PKG__", cfg.appId));
console.log("MainActivity.java written (full screen + receives shared text)");

const sty = base + "/res/values/styles.xml";
if (fs.existsSync(sty)) {
  let s = fs.readFileSync(sty, "utf8");
  const tag = '<style name="AppTheme.NoActionBarLaunch" parent="Theme.SplashScreen">';
  if (s.includes(tag) && !s.includes("windowSplashScreenBackground")) {
    s = s.replace(tag, tag + '\n        <item name="windowSplashScreenBackground">#FAF8F3</item>\n        <item name="windowSplashScreenAnimatedIcon">@drawable/splash_blank</item>');
    fs.writeFileSync(sty, s);
    console.log("Splash background color set");
  }
}
const strs = base + "/res/values/strings.xml";
if (fs.existsSync(strs)) {
  const name = cfg.appName;
  fs.writeFileSync(strs, fs.readFileSync(strs, "utf8").replace(/(<string name="app_name">)[^<]*/, "$1" + name).replace(/(<string name="title_activity_main">)[^<]*/, "$1" + name));
}
const bgc = base + "/res/values/ic_launcher_background.xml";
if (fs.existsSync(bgc)) fs.writeFileSync(bgc, fs.readFileSync(bgc, "utf8").replace(/#[0-9A-Fa-f]{6}/, "#FAF8F3"));

const pkg = cfg.appId;
const put = (p, c) => { fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, c); };
put(path.join(dir, "QuickScanTileService.java"), `package ${pkg};

import android.app.PendingIntent;
import android.content.Intent;
import android.os.Build;
import android.service.quicksettings.Tile;
import android.service.quicksettings.TileService;

public class QuickScanTileService extends TileService {
  @Override
  public void onStartListening() {
    Tile t = getQsTile();
    if (t != null) {
      t.setState(Tile.STATE_INACTIVE);
      t.updateTile();
    }
  }

  @Override
  public void onClick() {
    Intent i = new Intent(this, MainActivity.class);
    i.setAction(getPackageName() + ".QUICK_SCAN");
    i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
    if (Build.VERSION.SDK_INT >= 34) {
      PendingIntent pi = PendingIntent.getActivity(this, 0, i, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
      startActivityAndCollapse(pi);
    } else {
      startActivityAndCollapse(i);
    }
  }
}
`);
put(path.join(dir, "ScanWidgetProvider.java"), `package ${pkg};

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.Context;
import android.content.Intent;
import android.widget.RemoteViews;

public class ScanWidgetProvider extends AppWidgetProvider {
  @Override
  public void onUpdate(Context c, AppWidgetManager m, int[] ids) {
    for (int id : ids) {
      RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.widget_scan);
      Intent i = new Intent(c, MainActivity.class);
      i.setAction(c.getPackageName() + ".QUICK_SCAN");
      i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
      PendingIntent pi = PendingIntent.getActivity(c, id, i, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
      v.setOnClickPendingIntent(R.id.widget_root, pi);
      m.updateAppWidget(id, v);
    }
  }
}
`);
const R = base + "/res/";
put(R + "drawable/ic_scan.xml", `<?xml version="1.0" encoding="utf-8"?>
<vector xmlns:android="http://schemas.android.com/apk/res/android" android:width="24dp" android:height="24dp" android:viewportWidth="24" android:viewportHeight="24">
    <path android:strokeColor="#F6F1E4" android:strokeWidth="2" android:strokeLineCap="round" android:strokeLineJoin="round" android:pathData="M4,8V5a1,1 0 0 1 1,-1h3M16,4h3a1,1 0 0 1 1,1v3M20,16v3a1,1 0 0 1 -1,1h-3M8,20H5a1,1 0 0 1 -1,-1v-3M8,12h8" />
</vector>
`);
put(R + "drawable/widget_bg.xml", `<?xml version="1.0" encoding="utf-8"?>
<shape xmlns:android="http://schemas.android.com/apk/res/android" android:shape="rectangle">
    <solid android:color="#284A41" />
    <corners android:radius="22dp" />
</shape>
`);
put(R + "layout/widget_scan.xml", `<?xml version="1.0" encoding="utf-8"?>
<LinearLayout xmlns:android="http://schemas.android.com/apk/res/android"
    android:id="@+id/widget_root"
    android:layout_width="match_parent"
    android:layout_height="match_parent"
    android:background="@drawable/widget_bg"
    android:gravity="center"
    android:orientation="horizontal"
    android:padding="12dp">
    <ImageView
        android:layout_width="30dp"
        android:layout_height="30dp"
        android:contentDescription="@string/widget_label"
        android:src="@drawable/ic_scan" />
    <TextView
        android:layout_width="wrap_content"
        android:layout_height="wrap_content"
        android:layout_marginStart="10dp"
        android:text="@string/widget_label"
        android:textColor="#F6F1E4"
        android:textSize="16sp"
        android:textStyle="bold" />
</LinearLayout>
`);
put(R + "xml/scan_widget_info.xml", `<?xml version="1.0" encoding="utf-8"?>
<appwidget-provider xmlns:android="http://schemas.android.com/apk/res/android"
    android:description="@string/widget_desc"
    android:initialLayout="@layout/widget_scan"
    android:minHeight="40dp"
    android:minWidth="110dp"
    android:previewLayout="@layout/widget_scan"
    android:resizeMode="horizontal|vertical"
    android:targetCellHeight="1"
    android:targetCellWidth="2"
    android:updatePeriodMillis="0"
    android:widgetCategory="home_screen" />
`);
const S = {
  "": ["Scan QR", "Scan and create from your home screen", "Create", "My Codes", "Your saved codes at a glance", "No saved codes yet"],
  ar: ["مسح QR", "امسح وأنشئ من شاشتك الرئيسية", "إنشاء", "أكوادي", "أكوادك المحفوظة في لمحة", "لا توجد أكواد محفوظة بعد"],
  fr: ["Scanner un QR", "Scannez et créez depuis l’écran d’accueil", "Créer", "Mes codes", "Vos codes enregistrés en un coup d’œil", "Aucun code enregistré"],
  es: ["Escanear QR", "Escanea y crea desde la pantalla de inicio", "Crear", "Mis códigos", "Tus códigos guardados de un vistazo", "Aún no hay códigos guardados"],
  pt: ["Escanear QR", "Escaneie e crie na tela inicial", "Criar", "Meus códigos", "Seus códigos salvos num relance", "Nenhum código salvo ainda"],
  de: ["QR scannen", "Scannen und erstellen vom Startbildschirm", "Erstellen", "Meine Codes", "Deine gespeicherten Codes auf einen Blick", "Noch keine gespeicherten Codes"],
  tr: ["QR tara", "Ana ekrandan tara ve oluştur", "Oluştur", "Kodlarım", "Kayıtlı kodların tek bakışta", "Henüz kayıtlı kod yok"],
};
for (const [l, [a, d, cr, cl, cd, em]] of Object.entries(S)) put(R + "values" + (l ? "-" + l : "") + "/lensqr_strings.xml", `<?xml version="1.0" encoding="utf-8"?>
<resources>
    <string name="tile_label">${a}</string>
    <string name="widget_label">${a}</string>
    <string name="widget_desc">${d}</string>
    <string name="widget_create">${cr}</string>
</resources>
`);


// ---- v2 widgets: scan+create buttons, and a large "My Codes" widget
put(path.join(dir, "ScanWidgetProvider.java"), `package ${pkg};

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.Context;
import android.content.Intent;
import android.widget.RemoteViews;

public class ScanWidgetProvider extends AppWidgetProvider {
  private PendingIntent pi(Context c, String action, int code) {
    Intent i = new Intent(c, MainActivity.class);
    i.setAction(c.getPackageName() + "." + action);
    i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
    return PendingIntent.getActivity(c, code, i, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
  }

  @Override
  public void onUpdate(Context c, AppWidgetManager m, int[] ids) {
    for (int id : ids) {
      RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.widget_scan);
      v.setOnClickPendingIntent(R.id.btn_scan, pi(c, "QUICK_SCAN", id * 2));
      v.setOnClickPendingIntent(R.id.btn_create, pi(c, "QUICK_CREATE", id * 2 + 1));
      m.updateAppWidget(id, v);
    }
  }
}
`);
put(R + "drawable/ic_create.xml", `<?xml version="1.0" encoding="utf-8"?>
<vector xmlns:android="http://schemas.android.com/apk/res/android" android:width="24dp" android:height="24dp" android:viewportWidth="24" android:viewportHeight="24">
    <path android:strokeColor="#F6F1E4" android:strokeWidth="2" android:strokeLineCap="round" android:strokeLineJoin="round" android:pathData="M5,4h4a1,1 0 0 1 1,1v4a1,1 0 0 1 -1,1H5a1,1 0 0 1 -1,-1V5a1,1 0 0 1 1,-1zM15,4h4a1,1 0 0 1 1,1v4a1,1 0 0 1 -1,1h-4a1,1 0 0 1 -1,-1V5a1,1 0 0 1 1,-1zM5,14h4a1,1 0 0 1 1,1v4a1,1 0 0 1 -1,1H5a1,1 0 0 1 -1,-1v-4a1,1 0 0 1 1,-1zM17,14v6M14,17h6" />
</vector>
`);
put(R + "layout/widget_scan.xml", `<?xml version="1.0" encoding="utf-8"?>
<LinearLayout xmlns:android="http://schemas.android.com/apk/res/android"
    android:id="@+id/widget_root"
    android:layout_width="match_parent"
    android:layout_height="match_parent"
    android:background="@drawable/widget_bg"
    android:gravity="center"
    android:orientation="horizontal"
    android:padding="6dp">
    <LinearLayout
        android:id="@+id/btn_scan"
        android:layout_width="0dp"
        android:layout_height="match_parent"
        android:layout_weight="1"
        android:gravity="center"
        android:orientation="horizontal">
        <ImageView android:layout_width="26dp" android:layout_height="26dp" android:contentDescription="@string/widget_label" android:src="@drawable/ic_scan" />
        <TextView android:layout_width="wrap_content" android:layout_height="wrap_content" android:layout_marginStart="8dp" android:text="@string/widget_label" android:textColor="#F6F1E4" android:textSize="15sp" android:textStyle="bold" />
    </LinearLayout>
    <FrameLayout android:layout_width="1dp" android:layout_height="28dp" android:background="#55F6F1E4" />
    <LinearLayout
        android:id="@+id/btn_create"
        android:layout_width="0dp"
        android:layout_height="match_parent"
        android:layout_weight="1"
        android:gravity="center"
        android:orientation="horizontal">
        <ImageView android:layout_width="26dp" android:layout_height="26dp" android:contentDescription="@string/widget_create" android:src="@drawable/ic_create" />
        <TextView android:layout_width="wrap_content" android:layout_height="wrap_content" android:layout_marginStart="8dp" android:text="@string/widget_create" android:textColor="#F6F1E4" android:textSize="15sp" android:textStyle="bold" />
    </LinearLayout>
</LinearLayout>
`);
put(R + "xml/scan_widget_info.xml", `<?xml version="1.0" encoding="utf-8"?>
<appwidget-provider xmlns:android="http://schemas.android.com/apk/res/android"
    android:description="@string/widget_desc"
    android:initialLayout="@layout/widget_scan"
    android:minHeight="48dp"
    android:minWidth="180dp"
    android:previewLayout="@layout/widget_scan"
    android:resizeMode="horizontal|vertical"
    android:targetCellHeight="1"
    android:targetCellWidth="3"
    android:updatePeriodMillis="0"
    android:widgetCategory="home_screen" />
`);


// the large "My Codes" widget was removed: delete leftovers from older builds
for (const f of [path.join(dir, "CodesWidgetProvider.java"), R + "layout/widget_codes.xml", R + "xml/codes_widget_info.xml", R + "drawable/ic_codes.xml", R + "drawable/widget_item_bg.xml"]) fs.rmSync(f, { force: true });
// ads were removed: clean leftovers from older builds
fs.rmSync("www/ads-config.js", { force: true });
if (fs.existsSync(strs)) {
  let t = fs.readFileSync(strs, "utf8");
  t = t.replace(/[ \t]*<string name="admob_app_id">[^<]*<\/string>\n?/g, "");
  fs.writeFileSync(strs, t);
}
const mf = "android/app/src/main/AndroidManifest.xml";
if (fs.existsSync(mf)) {
  let t = fs.readFileSync(mf, "utf8");
  const u = t.replace(/[ \t]*<meta-data android:name="com\.google\.android\.gms\.ads\.APPLICATION_ID"[^>]*\/>\n?/g, "");
  if (u !== t) fs.writeFileSync(mf, u);
}

// remove the unused flatDir repository (silences the "Using flatDir should be avoided" Gradle warning)
const gradleApp = "android/app/build.gradle";
if (fs.existsSync(gradleApp)) {
  const g = fs.readFileSync(gradleApp, "utf8");
  const g2 = g.replace(/repositories\s*\{\s*flatDir\s*\{[^}]*\}\s*\}\s*/g, "");
  if (g2 !== g) { fs.writeFileSync(gradleApp, g2); console.log("Removed flatDir repository from app/build.gradle"); }
}

require("./make-assets.js")(base + "/res");
// Android 12+ system splash shows only a plain colour; the animated splash is drawn by the web app
fs.writeFileSync(base + "/res/drawable/splash_blank.xml", '<?xml version="1.0" encoding="utf-8"?>\n<shape xmlns:android="http://schemas.android.com/apk/res/android" android:shape="rectangle"><solid android:color="#00000000" /><size android:width="1dp" android:height="1dp" /></shape>\n');
require("./theme-icons.js")(base + "/res", base + "/AndroidManifest.xml");
