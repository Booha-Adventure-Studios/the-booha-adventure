/* Feed Booha: the room's rank and the shelf on the card at its end. One button for each
   level with the stars it has; tapping one plays that level again. */
(function () {
  'use strict';

  let shelf = null, stamp = null;

  // items: [{ index, number, stars }]; rank: { en, jp, color } for the whole room
  function show(after, items, rank, onPick) {
    if (!shelf) {
      shelf = document.createElement('div');
      shelf.id = 'levelShelf';
      stamp = document.createElement('div');
      stamp.id = 'roomRank';
      after.after(stamp, shelf);
    }
    const en = document.createElement('strong'), jp = document.createElement('span');
    en.textContent = rank.en; jp.textContent = rank.jp;
    stamp.className = `rank-${rank.color}`;
    stamp.replaceChildren(en, jp);
    stamp.hidden = false;
    shelf.replaceChildren();
    items.forEach(item => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'shelf-level' + (item.stars === 3 ? ' is-full' : '');
      button.setAttribute('aria-label', `Level ${item.number}, ${item.stars} of 3 stars. Play again / もういちど`);
      const number = document.createElement('strong'), stars = document.createElement('span');
      number.textContent = String(item.number);
      [0, 1, 2].forEach(i => {
        const star = document.createElement('i');
        star.className = i < item.stars ? 'on' : '';
        star.textContent = '★';
        stars.append(star);
      });
      button.append(number, stars);
      button.addEventListener('click', () => onPick(item.index));
      shelf.append(button);
    });
    shelf.style.setProperty('--columns', items.length > 6 ? 5 : 3);
    shelf.style.setProperty('--columns-wide', items.length > 6 ? 5 : 6);
    shelf.hidden = false;
  }

  window.FeedShelf = { show, hide() { if (shelf) shelf.hidden = stamp.hidden = true; } };
})();
