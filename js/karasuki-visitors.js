/*
 * What the others in Karasuki say when they come up close: the Observers,
 * Nuppi, the season's visitor, and Ambrose with his oddities.
 *
 * Each function returns what KarasukiMeet.open() shows (js/karasuki-meet.js):
 * no box, the same stage the Wanderers use. Nothing here reads or writes the
 * save; js/karasuki.js does that and passes the numbers in.
 */
(function (root) {
  'use strict';

  const line = (en, jpHTML) => [{ en, jpHTML }];
  const esc = text => String(text == null ? '' : text).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const BYE = { en: 'Bye', jp: 'バイバイ' };
  const both = (en, jp) => `<p>${en}</p><p class="mt-moreJp" lang="ja">${jp}</p>`;

  // Their lines carry {name}. Without a name the sentence starts after it.
  function said(text, name) {
    const put = (s, gap) => (name ? s.split('{name}').join(name) : s.split(`{name}${gap}`).join(''));
    const en = put(text.en, ', ');
    return { en: en.charAt(0).toUpperCase() + en.slice(1), jp: put(text.jp, '、') };
  }

  /* The Observers count games. Nine lights, like the doors. */
  function observer({ games, en, jpHTML, from }) {
    const n = Math.max(0, Math.round(Number(games) || 0)), lights = Array.from({ length: 9 }, (_, i) => `<i class="${i < n ? 'on' : ''}"></i>`).join('');
    return {
      tag: 'Observer log<span lang="ja"><ruby>観察記録<rt>かんさつきろく</rt></ruby></span>',
      name: 'The Observers', alt: 'The Observers: four tall black figures with pale faces', jpHTML: '<ruby>観察者<rt>かんさつしゃ</rt></ruby>たち', color: '#a3e635', from,
      art: ['assets/img/karasuki/observer-1.webp', 'assets/img/karasuki/observer-2.webp'], tall: 0.8,
      pages: line(en, jpHTML),
      more: `<div class="mt-lights" role="img" aria-label="${Math.min(n, 9)} of 9">${lights}</div>${n > 9 ? both(`${n} games played this week`, `<ruby>今週<rt>こんしゅう</rt></ruby> ${n}この ゲームを あそんだ`) : both(`${n} of 9 games with a star this week`, `<ruby>今週<rt>こんしゅう</rt></ruby> 9つのゲームの うち ${n}つで <ruby>星<rt>ほし</rt></ruby>を とった`)}`,
      actions: [BYE],
    };
  }

  /* Nuppi, and the flashlight charges she gives once a week.
     gift: 'ready' | 'got' | 'done' | 'full' | 'failed', amount: how many. */
  function nuppiGift(gift, amount, take) {
    const many = amount === 1 ? '1 flashlight charge' : `${amount} flashlight charges`;
    const text = {
      ready: both('Something walks in the Akiya. A flashlight charge makes it vanish, but only for a little while.', 'あきやには なにかが いる。フラッシュライトを つかうと きえる。でも、すこしの あいだだけ。'),
      got: both(`${amount === 1 ? 'A flashlight charge is' : `${amount} flashlight charges are`} tucked into Booha's light.`, `フラッシュライトが ${amount}つ ふえたよ。`),
      done: both('Nuppi has already given Booha this week\'s charges.', '<ruby>今週<rt>こんしゅう</rt></ruby>の ぶんは もう もらったよ。'),
      full: both('Booha\'s charge pouch is full.', 'フラッシュライトは もう いっぱいだよ。'),
      failed: both('Nuppi could not pass the charge right now.', 'いまは わたせなかったよ。もう いちど ためしてね。'),
    }[gift] || '';
    const button = { en: `Take ${many}`, jp: `フラッシュライトを ${amount}つ もらう`, onClick: take, stay: true };
    return { more: text, actions: gift === 'ready' || gift === 'failed' ? [button, BYE] : [BYE] };
  }
  function nuppi({ en, jpHTML, from, gift, amount, take }) {
    return Object.assign({
      tag: 'Nuppi says<span lang="ja">ヌーピーからの ひとこと</span>', name: 'Nuppi', alt: 'Nuppi', jpHTML: 'ヌーピー', color: '#ff77c8', from,
      art: ['assets/img/wanderers/nuppi-1.webp', 'assets/img/wanderers/nuppi-2.webp'], tall: 0.8, pages: line(en, jpHTML),
    }, nuppiGift(gift, amount, take));
  }

  /* Barba, Grubb, Marshy: whoever the season brings. */
  function visitor({ config, en, jpHTML, from }) {
    return {
      tag: 'Visiting Karasuki<span lang="ja">カラスキーに あそびに きたよ</span>', name: config.name || 'Barba', alt: config.name || 'Barba', jpHTML: esc(config.nameJp || ''), color: config.color || '#b44dff', from,
      art: [config.asset, config.asset], tall: 0.8, pages: line(en, jpHTML), actions: [BYE],
    };
  }

  /* Ambrose: something is hiding, and which way it is. */
  function clue({ art, many, arrow, en, jp, from }) {
    return {
      tag: 'Ambrose noticed something<span lang="ja">アンブローズが きづいた</span>', name: 'Something Strange', alt: 'Ambrose, reading', jpHTML: 'ふしぎな もの', color: '#ffe270', from,
      art: [art, art], tall: 0.82,
      pages: line(`${many ? 'Things that do not belong here are' : 'Something that does not belong here is'} hiding in Karasuki.`, 'からすきに ふしぎな ものが かくれているよ。'),
      more: `<div class="mt-way"><b aria-hidden="true">${arrow}</b><div>${both(en, jp)}</div></div>`,
      actions: [{ en: 'OK', jp: 'わかった' }],
    };
  }

  /* An oddity, picked up: what it is, and Ambrose puts it away. */
  function found({ item, duplicate, copies, ambrose, from, seeCabinet }) {
    const special = item.pool === 'special', n = Math.max(2, Number(copies) || 2);
    const en = item.discovery || `You found ${item.name}.`, jp = item.discoveryJp || '';
    return {
      fresh: true, quick: true,
      tag: duplicate ? 'Another one!<span lang="ja">もう ひとつ！</span>' : special ? 'Special oddity found!<span lang="ja">とくべつな ふしぎな もの！</span>' : 'Oddity found!<span lang="ja">ふしぎな もの みつけた！</span>',
      name: item.name, alt: item.name, jpHTML: esc(item.nameJp || ''), color: special ? '#ff9ae0' : '#ffe270', from,
      art: [item.asset, item.asset], tall: 0.6, pages: line(en, esc(jp)),
      more: `<div class="mt-ambrose"><img src="${ambrose}" alt="Ambrose"><div>${duplicate
        ? both(`Ambrose adds it to your cabinet: ×${n}.`, `キャビネットに ついか。これで ×${n}。`)
        : both('Ambrose puts it in your Oddities Cabinet.', 'ふしぎな もの キャビネットに はいったよ。')}</div></div>`,
      actions: [{ en: 'Keep exploring', jp: 'たんけんを つづける' }, { en: 'See my cabinet', jp: 'キャビネットを みる', onClick: seeCabinet }],
    };
  }

  root.KarasukiVisitors = Object.freeze({ said, observer, nuppi, nuppiGift, visitor, clue, found });
})(typeof window !== 'undefined' ? window : globalThis);
