/* Fylunor — the Vault.
 *
 * Real encryption, not a screen that hides things. A file put in the Vault is
 * encrypted with AES-256-GCM and its plaintext is erased; without the
 * passphrase the bytes on disk are unreadable to anything, including Fylunor.
 * A "vault" that only hid files from a list would be a lie told to people
 * about their most sensitive documents.
 *
 * The key is derived from the passphrase with PBKDF2-SHA256 and lives in memory
 * only — never written down, never in localStorage, gone on reload. There is no
 * recovery: forgetting the passphrase means the files are gone, and the setup
 * screen says so before anything is encrypted.
 *
 * WebCrypto needs a secure context (https, or localhost). On plain http over a
 * LAN address it is absent, and the Vault says it is unavailable rather than
 * pretending to protect anything.
 */

const VAULT_ITERATIONS = 310000;         // OWASP guidance for PBKDF2-HMAC-SHA256
const VAULT_VERIFIER = 'fylunor-vault-v1';

const Vault = {
  key: null,           // CryptoKey — memory only
  config: null,        // { salt, verifier, iterations }
  hideTimer: null,

  get supported() { return Boolean(globalThis.crypto?.subtle); },
  get isConfigured() { return Boolean(this.config); },
  get isLocked() { return this.key === null; },

  /** Is screenshot blocking actually available here? Android only. */
  get canBlockScreenshots() { return Boolean(window.Capacitor?.Plugins?.SecureScreen); },

  /**
   * FLAG_SECURE, on while the Vault is open and off the moment it closes.
   *
   * Deliberately not app-wide: Fylunor is a document workspace where taking a
   * screenshot of a page is an ordinary thing to want, and blocking it
   * everywhere would take that from everyone to protect the few files the user
   * actually asked us to protect.
   *
   * A browser cannot do this at all, so on the web it is a no-op rather than a
   * pretence — and `canBlockScreenshots` is what the UI asks before claiming it.
   */
  secureScreen(on) {
    const plugin = window.Capacitor?.Plugins?.SecureScreen;
    if (!plugin) return Promise.resolve(false);
    return plugin.set({ secure: Boolean(on) })
      .then(() => true)
      .catch(err => { console.warn('Could not change the secure-screen flag', err); return false; });
  },

  async load() {
    try { this.config = await Storage.getVaultConfig(); } catch { this.config = null; }
    return this.config;
  },

  /* ---------- key handling ---------- */

  async deriveKey(passphrase, salt, iterations = VAULT_ITERATIONS) {
    const base = await crypto.subtle.importKey(
      'raw', new TextEncoder().encode(passphrase), 'PBKDF2', false, ['deriveKey']);
    return crypto.subtle.deriveKey(
      { name: 'PBKDF2', salt, iterations, hash: 'SHA-256' },
      base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
  },

  /** First-time setup. Stores a salt and a verifier, never the passphrase. */
  async setup(passphrase) {
    const salt = crypto.getRandomValues(new Uint8Array(16));
    const key = await this.deriveKey(passphrase, salt);
    const verifier = await this.sealWith(key, new TextEncoder().encode(VAULT_VERIFIER));
    this.config = { salt, verifier, iterations: VAULT_ITERATIONS };
    await Storage.setVaultConfig(this.config);
    this.key = key;
    this.secureScreen(true);
    return true;
  },

  /**
   * Unlock. The GCM authentication tag is what proves the passphrase: a wrong
   * key fails to decrypt rather than producing garbage, so no separate hash of
   * the passphrase is stored anywhere.
   */
  async unlock(passphrase) {
    if (!this.config) return false;
    const key = await this.deriveKey(passphrase, this.config.salt, this.config.iterations);
    try {
      const plain = await this.openWith(key, this.config.verifier);
      if (new TextDecoder().decode(plain) !== VAULT_VERIFIER) return false;
    } catch {
      return false;                       // wrong passphrase
    }
    this.key = key;
    this.secureScreen(true);
    return true;
  },

  lock() {
    this.key = null;
    clearTimeout(this.hideTimer);
    // Cleared on the way out, so an ordinary document is screenshotable again
    // the instant the Vault closes.
    this.secureScreen(false);
  },

  /* ---------- sealing ----------
     Layout is [12-byte IV][ciphertext]. A fresh IV per file is required: GCM
     leaks plaintext relationships if an IV is ever reused with the same key. */

  async sealWith(key, bytes) {
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, bytes);
    const out = new Uint8Array(12 + ct.byteLength);
    out.set(iv, 0);
    out.set(new Uint8Array(ct), 12);
    return out;
  },

  async openWith(key, sealed) {
    const buf = sealed instanceof Uint8Array ? sealed : new Uint8Array(sealed);
    const iv = buf.slice(0, 12);
    const ct = buf.slice(12);
    return new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, key, ct));
  },

  seal(bytes) { return this.sealWith(this.key, bytes); },
  open(sealed) { return this.openWith(this.key, sealed); },

  /* ---------- moving files in and out ---------- */

  /**
   * Encrypt a file in place. The thumbnail and any recognised OCR text are
   * stripped too — a preview image and a searchable transcript of a document
   * you chose to lock away would give it straight back.
   */
  async add(id) {
    if (this.isLocked) throw new Error('The Vault is locked');
    const rec = await Storage.get(id);
    if (!rec || rec.vault) return null;
    const bytes = await Storage.bytes(id);
    if (!bytes) throw new Error('That file has no contents to encrypt');
    const sealed = await this.seal(new Uint8Array(bytes));

    const props = { ...(rec.props || {}) };
    delete props.ocrText;
    delete props.ocrConfidence;

    await Storage.putBlob(id, new Blob([sealed]));
    return Storage.patch(id, {
      vault: true, thumb: null, props,
      // Encrypted bytes are meaningless to Drive, and uploading someone's
      // sealed private documents is not a default to choose for them.
      backup: 'disabled', driveId: null,
      // Which copy in Drive was this one, so that Sync never brings it back unsealed.
      wasDrive: rec.driveId || rec.wasDrive || null,
      updatedAt: rec.updatedAt
    });
  },

  /** Decrypt back into the ordinary workspace. */
  async remove(id) {
    if (this.isLocked) throw new Error('The Vault is locked');
    const rec = await Storage.get(id);
    if (!rec || !rec.vault) return null;
    const sealed = await Storage.bytes(id);
    const plain = await this.open(new Uint8Array(sealed));
    await Storage.putBlob(id, new Blob([plain]));
    return Storage.patch(id, { vault: false, backup: 'pending', driveId: rec.driveId || rec.wasDrive || null, wasDrive: null, updatedAt: rec.updatedAt });
  },

  /** Plaintext bytes for a vault file, without changing what is stored. */
  async bytesOf(id) {
    if (this.isLocked) throw new Error('The Vault is locked');
    const sealed = await Storage.bytes(id);
    return this.open(new Uint8Array(sealed)).then(u => u.buffer);
  },

  /* Leaving the app locks it. The key is only ever in memory, so a reload
     locks it anyway; this covers switching away and coming back. */
  watchVisibility() {
    document.addEventListener('visibilitychange', () => {
      if (this.isLocked) return;
      if (document.hidden) {
        this.hideTimer = setTimeout(() => {
          this.lock();
          Workspace.reload().then(() => App.refresh?.());
        }, 60000);
      } else {
        clearTimeout(this.hideTimer);
      }
    });
  }
};
