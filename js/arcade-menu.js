/* Arcade menus: the small parts that Booha's arcade games share. The look is in
   theme/arcade-menu.css. Each game keeps its own colors for its big letters. */
(function (root) {
  'use strict';

  const COLORS = {
    booha_dash: ['#ffd66b', '#ffa552', '#8fd0ff', '#fff0c2', '#c3b1ff'],               // lanterns and moonlight
    booha_blocks: ['#7dd3fc', '#c084fc', '#ff8dc7', '#ffd166', '#7ee7c1', '#ff7a90']   // the falling blocks
  };

  // Big letters that drop in one after another and keep bobbing.
  function title(box, text, game) {
    const colors = COLORS[game];
    let n = 0;
    box.setAttribute('aria-label', text);
    box.replaceChildren(...text.split(' ').map(word => {
      const group = document.createElement('span');
      group.className = 'arc-word';
      group.setAttribute('aria-hidden', 'true');
      group.append(...Array.from(word).map(letter => {
        const el = document.createElement('span');
        el.className = 'arc-letter';
        el.textContent = letter;
        el.style.color = colors[n % colors.length];
        el.style.setProperty('--n', n++);
        return el;
      }));
      return group;
    }));
  }

  // English, with the Japanese small underneath.
  function label(el, en, jp) {
    const small = document.createElement('small');
    small.lang = 'ja';
    small.textContent = jp;
    el.replaceChildren(document.createTextNode(en), small);
  }

  // items: [value, English, Japanese, color name]
  function stats(list, items) {
    list.replaceChildren(...items.map(([value, en, jp, color]) => {
      const li = document.createElement('li'), name = document.createElement('span'), small = document.createElement('small');
      li.className = 'is-' + color;
      name.textContent = en;
      small.lang = 'ja'; small.textContent = jp;
      li.append(document.createTextNode(value), name, small);
      return li;
    }));
  }

  // Where Exit leads: back to the profile's arcade if the player came from
  // there, otherwise to the game's own room in Karasuki.
  function exit(room) {
    return /\/adventure-profile\.html/.test(document.referrer || '')
      ? { url: 'adventure-profile.html#arcade', jp: 'プロフィールに もどる' }
      : { url: 'karasuki.html?room=' + room, jp: 'カラスキーに もどる' };
  }

  // Is this week's unlock still good? A page can stay open past the weekly
  // reset, so ask before each run. The answer is no if the save is from last week.
  function unlocked(game) {
    try {
      const adventure = root.BoohaAdventure, calendar = root.CALENDAR;
      if (!adventure.unlocks.isBonusGameUnlocked(game)) return false;
      if (!calendar || !adventure.save) return true;
      const week = calendar.getCurriculumWeekOccurrenceKey(calendar.getCurrentCurriculumWeek());
      return adventure.save.load().meta?.lastWeeklyKey === week;
    } catch (_) { return false; }
  }

  root.ArcadeMenu = { title, label, stats, exit, unlocked, COLORS };
})(window);
