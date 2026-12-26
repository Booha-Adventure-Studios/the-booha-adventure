/* Arcade menus: the small parts that Booha's arcade games share. The look is in
   theme/arcade-menu.css. Each game keeps its own colors for its big letters. */
(function (root) {
  'use strict';

  const COLORS = {
    booha_dash: ['#ffd66b', '#ffa552', '#8fd0ff', '#fff0c2', '#c3b1ff']   // lanterns and moonlight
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

  root.ArcadeMenu = { title, label, stats, COLORS };
})(window);
