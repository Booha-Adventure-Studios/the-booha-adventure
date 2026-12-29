/* ============================================================
   A world's own medals, on its own page
   js/ui/world-medals.js   (muenba-profile.html, grimmerglen-profile.html)

   Fills #world-medals[data-world] with that world's medals from
   js/core/trophy-case.js. Tap one and it opens (js/ui/medal-voice.js).
   Reads the save, never writes to it.
   ============================================================ */
(function () {
  'use strict';

  const host = document.getElementById('world-medals');
  if (!host) return;
  const esc = value => String(value == null ? '' : value).replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
  const art = file => window.BoohaProfileArt.url(file);
  function medals() {
    try { return window.BoohaTrophies.evaluate().groups.find(g => g.id === host.dataset.world).items; } catch (_) { return []; }
  }
  let drawn = '';
  function render() {
    const html = medals().map(m => `
      <button type="button" class="wm${m.on ? ' on' : ''}" data-medal="${esc(m.id)}" aria-label="${esc(`${m.en}. ${m.on ? 'You have it' : m.how}`)}">
        <img src="${esc(art(m.img))}" alt="" width="256" height="256" loading="lazy" decoding="async">
        <b>${esc(m.en)}</b><span class="jp" lang="ja">${esc(m.jp)}</span>
      </button>`).join('');
    if (html !== drawn) host.innerHTML = drawn = html;
  }
  host.addEventListener('click', event => {
    const button = event.target.closest('[data-medal]');
    const medal = button && medals().find(m => m.id === button.dataset.medal);
    if (medal) window.BoohaMedalVoice.show(medal, { img: art(medal.img) });
  });
  ['booha:ready', 'booha:saved', 'booha:unlocked'].forEach(name => document.addEventListener(name, render));
  render();
})();
