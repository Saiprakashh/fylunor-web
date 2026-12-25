/* Fylunor — deployment configuration.
 *
 * googleClientId: an OAuth 2.0 **Web application** client ID from
 *   https://console.cloud.google.com → APIs & Services → Credentials.
 *   Leave it empty to run in demo mode (mock sign-in, local-only storage).
 *   See docs/GOOGLE_SETUP.md for the full walkthrough.
 *
 * Nothing secret belongs in this file. A web OAuth client ID is public by
 * design — it is safe in the bundle. There is no client *secret* here, and
 * there must never be one: the browser cannot keep it.
 */

const FYLUNOR_CONFIG = {
  /* The one place the version lives. Every screen that shows it reads from
     here — hard-coding it in markup meant three copies drifting apart.
     Zero-padded to five digits: major(2).minor(2).patch(1). */
  version: 'v00.01.0',

  googleClientId: '810726940788-b63ev3mk945mhvfl2r3v9g559l4tuto1.apps.googleusercontent.com',

  // Drive scope. `drive.file` is the narrow one: Fylunor can only ever see
  // files it created itself, never the rest of the user's Drive.
  driveScope: 'https://www.googleapis.com/auth/drive.file',
  profileScope: 'openid email profile',

  // Folder created inside the user's own Drive.
  driveFolderName: 'Fylunor',

  // Autosave debounce for editors, in milliseconds.
  autosaveMs: 900,

  /* AdMob. Native builds only — see js/ads.js.
   *
   * These are Google's OFFICIAL TEST unit ids. They are safe to ship in
   * development and they never earn anything. Replace them with your own ids
   * from https://apps.admob.com and set testMode to false before release —
   * serving test ads in production earns nothing, and serving live ads to
   * yourself while testing gets the account suspended.
   */
  billing: {
    /* The entitlement server — projects/fylunor-server, deployed on Railway
       on its own. The app shows no Google Play price until the server says it
       can check a purchase with Google. See docs/BILLING.md. */
    entitlementUrl: 'https://fylunor-entitlements-production.up.railway.app'
  },

  admob: {
    appId: 'ca-app-pub-3940256099942544~3347511713',
    bannerId: 'ca-app-pub-3940256099942544/6300978111',
    testMode: true
  }
};

const isConfigured = () => Boolean(FYLUNOR_CONFIG.googleClientId);
