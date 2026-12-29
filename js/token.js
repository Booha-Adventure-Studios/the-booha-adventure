
// js/token.js
// Token gate for The Booha Adventure
// Runs at top of every protected page before content is shown.

(function () {

  // Booha is a touch-first app. Keep browser selection, callouts, tap flashes,
  // and automatic page translation from changing the game surface. Text-entry
  // controls remain selectable so typing, paste, and teacher PIN entry work.
  function installInteractionGuards() {
    const root = document.documentElement;
    if (!root) return;
    if (typeof root.setAttribute === 'function') root.setAttribute('translate', 'no');
    if (root.classList && typeof root.classList.add === 'function') root.classList.add('notranslate');

    if (typeof document.addEventListener === 'function') {
      document.addEventListener('gesturestart', event => event.preventDefault(), { passive: false });
    }

    const parent = document.head && typeof document.head.appendChild === 'function'
      ? document.head
      : (typeof root.appendChild === 'function' ? root : null);
    if (!parent || typeof document.createElement !== 'function') return;

    let viewport = typeof document.querySelector === 'function'
      ? document.querySelector('meta[name="viewport"]')
      : null;
    if (!viewport) {
      viewport = document.createElement('meta');
      viewport.name = 'viewport';
      parent.appendChild(viewport);
    }
    if (typeof viewport.getAttribute === 'function' && typeof viewport.setAttribute === 'function') {
      const current = viewport.getAttribute('content') || '';
      const settings = current.split(',')
        .map(part => part.trim())
        .filter(part => part && !/^(?:maximum-scale|user-scalable)\s*=/i.test(part));
      settings.push('maximum-scale=1', 'user-scalable=no');
      viewport.setAttribute('content', settings.join(', '));
    }

    const meta = document.createElement('meta');
    meta.name = 'google';
    meta.content = 'notranslate';
    parent.appendChild(meta);

    const style = document.createElement('style');
    style.id = 'booha-interaction-guard';
    style.textContent = `
      html, body, body * {
        -webkit-tap-highlight-color: transparent;
        -webkit-touch-callout: none;
        touch-action: manipulation;
      }
      body, body * {
        -webkit-user-select: none;
        user-select: none;
      }
      input, textarea, [contenteditable]:not([contenteditable="false"]) {
        -webkit-user-select: text;
        user-select: text;
        -webkit-touch-callout: default;
      }
      img, svg, canvas {
        -webkit-user-drag: none;
        user-drag: none;
      }
    `;
    parent.appendChild(style);
  }

  installInteractionGuards();

  const GATE_URL      = 'https://www.bryanharper.tokyo/booha-gate';
  const VERIFY_URL    = 'https://www.bryanharper.tokyo/_functions/verifyToken';
  const VERIFY_AND_LOAD_URL = 'https://www.bryanharper.tokyo/_functions/verifyAndLoad';
  const GRACE_MS      = 12 * 60 * 60 * 1000; // 12 hours offline grace
  const SESSION_RESTORE_KEY = 'booha_sync_session:v1';
  const SESSION_RESTORE_TTL_MS = 15 * 60 * 1000;

  const KEY_TOKEN     = 'booha_token';
  const KEY_EXPIRES   = 'booha_token_expires';
  const KEY_VALIDATED = 'booha_last_validated_at';
  const KEY_FIRST     = 'booha_first_name';
  const KEY_JUKU      = 'booha_is_juku';
  const KEY_USER_ID   = 'booha_userid';
  const KEY_CURRICULUM = 'booha_last_curr';
  // Older builds persisted the full display name. Scrub every known legacy
  // name key on the next valid boot so a shared tablet does not retain it.
  const LEGACY_NAME_KEYS = [
    'booha_user_name', 'boohaUserName', 'booha_display_name', 'booha_name'
  ];

  function clearSession() {
    localStorage.removeItem(KEY_TOKEN);
    localStorage.removeItem(KEY_EXPIRES);
    localStorage.removeItem(KEY_VALIDATED);
    localStorage.removeItem(KEY_FIRST);
    localStorage.removeItem(KEY_JUKU);
    localStorage.removeItem(KEY_USER_ID);
    localStorage.removeItem(KEY_CURRICULUM);
    LEGACY_NAME_KEYS.forEach(key => localStorage.removeItem(key));
 }

 // ── Identity gate ─────────────────────────────────────────────────────────
  // Storage keys are scoped to booha_userid, which is written below only after
  // the async verify returns. Systems that read or write the save must wait for
  // this signal, or they operate on the legacy key and can mutate the previous
  // student's data before anyone is identified.

  let _identitySignalled = false;

  // token.js runs in <head>. On the synchronous offline path (and any early
  // banner) document.body does not exist yet, and appending to it threw —
  // the offline banner never showed, and an expired offline session got a
  // blank page instead of the "connection needed" screen. Every banner and
  // overlay waits for the body.
  function whenBody(fn) {
    if (document.body) { fn(); return; }
    document.addEventListener('DOMContentLoaded', fn, { once: true });
  }

  function signalIdentityReady() {
    if (_identitySignalled) return;
    _identitySignalled = true;
    window.BOOHA_IDENTITY_READY = true;
    document.dispatchEvent(new Event('booha:identityReady'));
  }

  function redirect(reason) {
    clearSession();
    window.location.replace(GATE_URL + '?reason=' + reason);
  }

  // The waiting screen in this world's own look (js/ui/world-screens.js). It
  // opens and closes itself with the class token-checking, so nothing here depends
  // on it having loaded.
  function loadWaitScreen() {
    try {
      const own = document.currentScript && document.currentScript.src || '';
      if (window.BoohaWait || !/\/token\.js(?:[?#]|$)/.test(own)) return;
      const script = document.createElement('script');
      script.src = own.replace(/token\.js.*$/, 'ui/world-screens.js');
      document.head.appendChild(script);
    } catch (e) { console.warn('[token] waiting screen unavailable:', e); }
  }
  loadWaitScreen();

  function unlock() {
    document.documentElement.classList.remove('token-checking');
  }

  function tokenFingerprint(value) {
    let text;
    try { text = JSON.stringify(String(value || '')); }
    catch (e) { return ''; }
    let hash = 2166136261;
    for (let i = 0; i < text.length; i++) {
      hash ^= text.charCodeAt(i);
      hash = Math.imul(hash, 16777619);
    }
    return `${text.length}:${(hash >>> 0).toString(36)}`;
  }

  function hasSyncClientScript() {
    const scripts = document.scripts ? Array.from(document.scripts) : [];
    return scripts.some(script =>
      /(?:^|\/)sync-client\.js(?:[?#]|$)/.test(script.src || '')
    );
  }

  function hasFreshSessionRestore(token) {
    if (!hasSyncClientScript()) return false;
    try {
      const record = JSON.parse(
        sessionStorage.getItem(SESSION_RESTORE_KEY) || 'null'
      );
      return !!record &&
        record.tokenFingerprint === tokenFingerprint(token) &&
        Number.isFinite(Number(record.restoredAt)) &&
        Date.now() - Number(record.restoredAt) <= SESSION_RESTORE_TTL_MS;
    } catch (e) {
      return false;
    }
  }

  function takeInitialSync(data, token) {
    if (!data || data.ok !== true || !data.adventure || !data.juku) return;
    window.BOOHA_INITIAL_SYNC = Object.assign({}, data, {
      _tokenFingerprint: tokenFingerprint(token)
    });
  }

  function handleOffline(token) {
    const last = parseInt(localStorage.getItem(KEY_VALIDATED) || '0', 10);
    const age  = Date.now() - last;

    if (last && age < GRACE_MS) {
      
      // Within grace period — show page with offline banner.
      // booha_userid is already cached from the last successful verify, so
      // identity is known and boot can proceed.
      // Offline grace is valid ONLY with a cached userId. Without one there is
      // no key to write to and nothing can be saved, so treat it as a blocked
      // session rather than letting a student play a lesson into the void.
      if (!localStorage.getItem(KEY_USER_ID)) {
        console.error('[token] Offline with no cached userId — session unavailable.');
        showOfflineBlock();
        waitForConnection(() => redirect('offline'));
        return;
      }
      signalIdentityReady();
      unlock();
      showOfflineBanner();
      
    } else {
      // Grace expired — block and redirect when connection returns
      showOfflineBlock();
      waitForConnection(() => redirect('offline'));
    }
  }

  // Keep the status visible while saving is genuinely locked or unhealthy,
  // but make the normal boot/restore lock feel like a calm Booha status.
  const saveHealth = {
    locked: false,
    adventure: false,
    juku: false
  };

  function renderSaveFailedBanner() {
    const failing = saveHealth.locked || saveHealth.adventure || saveHealth.juku;
    let el = document.getElementById('booha-savefail-banner');
    if (!failing) {
      if (el) el.remove();
      return;
    }
    if (!el) {
      el = document.createElement('div');
      el.id = 'booha-savefail-banner';
      el.style.cssText = [
        'position:fixed', 'bottom:0', 'left:0', 'right:0',
        'background:#6f3155', 'color:#ffe8f4',
        'border-top:1px solid rgba(255,184,220,.65)',
        'text-align:center', 'padding:10px 16px',
        'box-shadow:0 -4px 18px rgba(229,116,170,.2)',
        'font:600 14px/1.4 sans-serif', 'z-index:99999'
      ].join(';');
      whenBody(() => document.body.appendChild(el));
    }
    const preparing = saveHealth.locked && !saveHealth.adventure && !saveHealth.juku;
    el.textContent = preparing
      ? 'ブーハーが じゅんびちゅう… / Booha is getting things ready…'
      : 'ブーハーが きろくできません。せんせいに おしえてね / Booha can\'t save right now — please tell your teacher.';
  }

  function noteSaveProblem(kind) {
    saveHealth[kind] = true;
    renderSaveFailedBanner();
  }

  function clearSaveProblem(kind) {
    saveHealth[kind] = false;
    renderSaveFailedBanner();
  }

  document.addEventListener('booha:saveLocked', () => noteSaveProblem('locked'));
  document.addEventListener('booha:saveFailed', () => noteSaveProblem('adventure'));
  document.addEventListener('juku:saveFailed',  () => noteSaveProblem('juku'));

  // Sync-ready proves the temporary no-identity lock has been resolved. A real
  // storage failure remains visible until that same storage engine successfully
  // writes again.
  document.addEventListener('booha:syncReady', () => clearSaveProblem('locked'));
  document.addEventListener('booha:syncReady', () => {
    // The synced save is authoritative. A missing curriculum gets the quiet
    // Pre-Boo default instead of interrupting the student with a picker.
    try {
      window.BoohaCurriculum?.hydrateMirror?.() || window.BoohaCurriculum?.ensureDefault?.();
    } catch (error) {
      console.warn('[token] Curriculum mirror hydration failed:', error);
    }
  });
  document.addEventListener('booha:saved', () => {
    clearSaveProblem('locked');
    clearSaveProblem('adventure');
  });
  document.addEventListener('juku:saved', () => {
    clearSaveProblem('locked');
    clearSaveProblem('juku');
  });

  function showConnectingBanner() {
    if (document.getElementById('booha-connecting-banner')) return;
    const el = document.createElement('div');
    el.id = 'booha-connecting-banner';
    el.style.cssText = [
      'position:fixed', 'top:0', 'left:0', 'right:0',
      'background:#334', 'color:#fff',
      'text-align:center', 'padding:8px 16px',
      'font:600 14px/1.4 sans-serif', 'z-index:99999'
    ].join(';');
    el.textContent = 'せつぞくちゅう… / Connecting — saves are paused.';
    whenBody(() => document.body.appendChild(el));
  }

  function clearConnectingBanner() {
    const el = document.getElementById('booha-connecting-banner');
    if (el) el.remove();
  }

  function showIdentityBanner() {
    const el = document.createElement('div');
    el.id = 'booha-identity-banner';
    el.style.cssText = [
      'position:fixed', 'top:0', 'left:0', 'right:0',
      'background:#8a5a00', 'color:#fff',
      'text-align:center', 'padding:8px 16px',
      'font:600 14px/1.4 sans-serif', 'z-index:99999'
    ].join(';');
    el.textContent = 'Save identity unavailable — tell your teacher.';
    whenBody(() => document.body.appendChild(el));
  }

  function showOfflineBanner() {
    if (document.getElementById('booha-offline-banner')) return;
    const el = document.createElement('div');
    el.id = 'booha-offline-banner';
    el.style.cssText = [
      'position:fixed', 'top:0', 'left:0', 'right:0',
      'background:#b00020', 'color:#fff',
      'text-align:center', 'padding:8px 16px',
      'font:600 14px/1.4 sans-serif', 'z-index:99999'
    ].join(';');
    el.textContent = 'No connection — playing from last session.';
    whenBody(() => document.body.appendChild(el));
  }

  function showOfflineBlock() {
    if (window.BoohaWait) {
      window.BoohaWait.stop({
        en: 'We need Wi-Fi to play.', jp: 'あそぶには Wi-Fiが いるよ。',
        noteEn: 'Connect, and we can start.', noteJp: 'つながったら はじまるよ。'
      });
    }
    document.documentElement.style.background    = '#000';
    document.documentElement.style.visibility   = 'visible';
    whenBody(() => {
      document.body.style.cssText = [
        'background:#000', 'color:#fff', 'margin:0',
        'display:flex', 'align-items:center', 'justify-content:center',
        'height:100vh', 'font:400 18px/1.6 sans-serif', 'text-align:center'
      ].join(';');
      document.body.innerHTML =
        '<div><p>接続が必要です</p><p>Connection needed to verify your session.</p></div>';
    });
  }

  function waitForConnection(cb) {
    const check = setInterval(() => {
      if (navigator.onLine) {
        clearInterval(check);
        cb();
      }
    }, 3000);
  }

  // ── Install overlay ───────────────────────────────────────────────────────

  const INSTALL_KEY = 'booha_install_shown';

  function isStandalone() {
    return window.matchMedia('(display-mode: standalone)').matches
      || window.navigator.standalone === true;
  }

  function showInstallOverlay() {
    return new Promise(resolve => {
      const overlay = document.createElement('div');
      overlay.id = 'booha-install-overlay';
      overlay.style.cssText = [
        'position:fixed', 'inset:0', 'background:#0e0f1a',
        'color:#fff', 'z-index:99998',
        'display:flex', 'flex-direction:column',
        'align-items:center', 'justify-content:center',
        'padding:32px', 'text-align:center',
        'font:400 16px/1.6 "DM Sans",sans-serif'
      ].join(';');

      const isIOS = /iphone|ipad|ipod/i.test(navigator.userAgent);
      const deferBtn = `<button id="booha-install-skip"
        style="margin-top:24px;padding:12px 28px;background:transparent;
        border:1px solid #555;color:#aaa;border-radius:8px;
        font:400 14px sans-serif;cursor:pointer;">
        続ける / Continue anyway
      </button>`;

      let installBtn = '';
      let deferPromptRef = null;

      if (isIOS) {
        overlay.innerHTML = `
          <p style="font-size:22px;margin-bottom:8px;">📲</p>
          <p style="font-size:18px;font-weight:600;margin-bottom:8px;">
            ホーム画面に追加してね<br>Add to Home Screen
          </p>
          <p style="color:#aaa;max-width:320px;">
            Safari の <strong>共有ボタン</strong>（□↑）をタップして<br>
            「ホーム画面に追加」を選んでください。<br><br>
            Tap the <strong>Share button</strong> (□↑) in Safari,<br>
            then choose <em>Add to Home Screen</em>.
          </p>
          ${deferBtn}`;
      } else {
        installBtn = `<button id="booha-install-btn"
          style="margin-top:24px;padding:14px 32px;background:#6c63ff;
          border:none;color:#fff;border-radius:10px;
          font:600 16px sans-serif;cursor:pointer;">
          ホーム画面に追加 / Install
        </button>`;
        overlay.innerHTML = `
          <p style="font-size:22px;margin-bottom:8px;">📲</p>
          <p style="font-size:18px;font-weight:600;margin-bottom:8px;">
            ホーム画面に追加してね<br>Add to Home Screen
          </p>
          <p style="color:#aaa;max-width:320px;">
            アプリとして保存すると、もっと楽しめます。<br>
            Save it as an app for the best experience.
          </p>
          ${installBtn}
          ${deferBtn}`;
      }

      whenBody(() => document.body.appendChild(overlay));
      unlock(); // show overlay, still blocks game content underneath

      // Android install prompt
      window.addEventListener('beforeinstallprompt', e => {
        e.preventDefault();
        deferPromptRef = e;
        const btn = document.getElementById('booha-install-btn');
        if (btn) {
          btn.addEventListener('click', async () => {
            deferPromptRef.prompt();
            await deferPromptRef.userChoice;
            localStorage.setItem(INSTALL_KEY, '1');
            overlay.remove();
            resolve();
          });
        }
      });

      document.getElementById('booha-install-skip')
        ?.addEventListener('click', () => {
          localStorage.setItem(INSTALL_KEY, '1');
          overlay.remove();
          resolve();
        });
    });
  }

  // ── Token verification request ───────────────────────────────────────────
  // The token travels in a POST body so it never appears in a URL, where it
  // would be written to server, proxy and browser history logs. Until the Wix
  // POST route is confirmed live in production, a 404/405 falls back once to
  // the legacy GET. Remove the fallback (and its test allowance) in a later
  // release.
  async function fetchVerifyToken(token) {
    const res = await fetch(VERIFY_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token })
    });
    if (res.status === 404 || res.status === 405) {
      return fetch(`${VERIFY_URL}?token=${encodeURIComponent(token)}`); // LEGACY_GET_FALLBACK
    }
    return res;
  }

  // ── Main boot ─────────────────────────────────────────────────────────────

  async function boot() {
    const token = localStorage.getItem(KEY_TOKEN);

    if (!token) {
      redirect('missing');
      return;
    }

    // Offline handling
    if (!navigator.onLine) {
      handleOffline(token);
      return;
    }

    // Slow verify gets a visible, self-clearing state. School wifi trips the
    // 8s boot fallback regularly; a terminal error screen would just train
    // students to reload past it.
    const slowTimer = setTimeout(showConnectingBanner, 4000);

    // The first full page of a tab can combine identity verification and both
    // save loads. Later hops still verify the token, while sync-client.js uses
    // its own dirty/conflict-aware session shortcut for the save data.
    const useCombinedBootstrap = hasSyncClientScript() &&
      !hasFreshSessionRestore(token);

    // Validate with Wix
    let data;
    try {
      let res;
      if (useCombinedBootstrap) {
        res = await fetch(VERIFY_AND_LOAD_URL, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ token })
        });

        // Publish order can briefly leave the new frontend ahead of Wix. A
        // missing route falls back to the established identity-only gate.
        if (res.status === 404 || res.status === 405) {
          res = await fetchVerifyToken(token);
        }
      } else {
        res = await fetchVerifyToken(token);
      }
      data = await res.json();
      
   } catch (err) {
      // Network error — treat as offline
      clearTimeout(slowTimer);
      clearConnectingBanner();
      handleOffline(token);
      return;
    }
    clearTimeout(slowTimer);
    clearConnectingBanner();

    if (!data.ok) {
      const reason = (data.reason || 'invalid').toLowerCase();
      redirect(reason);
      return;
    }

    // Valid — update storage
    localStorage.setItem(KEY_VALIDATED, String(Date.now()));
    if (data.expiresAt) localStorage.setItem(KEY_EXPIRES, data.expiresAt);
    
    // Shared classroom tablets only need a first-name greeting. Clear both
    // the canonical value and every legacy full-name alias before writing the
    // new identity, preventing a previous student's name from surviving a
    // re-login or an old build from leaving PII behind.
    localStorage.removeItem(KEY_FIRST);
    LEGACY_NAME_KEYS.forEach(key => localStorage.removeItem(key));
    localStorage.removeItem(KEY_CURRICULUM);
    if (data.displayName) {
      const firstName = String(data.displayName).trim().split(/\s+/)[0];
      if (firstName) localStorage.setItem(KEY_FIRST, firstName);
    }
    localStorage.setItem(KEY_JUKU, data.isJuku === true ? '1' : '0');

    if (data.userId) {
      localStorage.setItem(KEY_USER_ID, data.userId);
    } else {
      // Not fatal — a lockout over a save-keying field would be worse than
      // degrading to the old behaviour. But it must never be silent.
      console.error('[token] No userId in verify response — saves stay on the legacy key.');
      localStorage.removeItem(KEY_USER_ID);
      showIdentityBanner();
    }

    takeInitialSync(data, token);

    signalIdentityReady();

    // Install overlay — once only, not in standalone
    if (!isStandalone() && !localStorage.getItem(INSTALL_KEY)) {
      await showInstallOverlay();
    }

    unlock();
  }

  boot();

})();
