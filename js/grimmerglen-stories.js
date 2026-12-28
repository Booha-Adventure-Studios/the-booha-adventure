/* Marietta's daydreams: what she says, and when each word starts. js/grimmerglen-daydream.js plays them.

   Recorded voice on R2 under grimmerglen/<folder>/. Only the memories in this file are daydreams;
   the others are still found the older way (js/grimmerglen.js). For each level (Starter, Case, Deep):
     clue    she remembers the place     steps   two sentences, each with one lost word
     t       the sentence; [word] is the lost one     also    accepted too
     silly   real words that make the wrong daydream     ja    the hint
     lost, full, at, clueAt    seconds at which each word starts, without and with the word
     whole   the last sentence; parts: how many words are in each piece that hides in the rooms;
             type: the two short words Starter types, seen on the screen, once the sentence is in order
   For each memory: phrase, the part of the garden's tune that is missing until it is remembered (0 to 7);
   others, the two wrong places to choose from; friend, who is with her and in which levels from the start.
   What the words do: js/grimmerglen-acts.js.
   Times come from the recordings. A new recording needs new times.
   Never cut one word out of a sentence: its neighbors are heard with it. */
(function (root) {
  'use strict';
  const MEMORIES = {
    ticket: {
      folder: 'ticket', room: 'room_03', name: 'station', saved: ['The station has its color back.', 'えきに いろが もどったよ。'],
      search: true,        // her last words hide in the rooms: only some memories do this, so it stays special
      look: ['78%', '45% 22%'], others: ['book', 'ball'], phrase: 1, friend: { id: 'uhibon', high: .92, dance: .98, there: ['case', 'deep'] }, cast: ['uhibon', 'bryan'],
      starter: {
        clue: 'I heard a bell. Ding, ding! Then something pink came very slowly. Where was I?', clueAt: [0, .16, .39, .44, 1.34, 1.97, 3.11, 3.27, 3.72, 4.15, 4.45, 4.75, 6, 6.2, 6.45],
        steps: [
          { t: 'I had a [ticket] in my paw.', also: [], silly: ['pillow', 'bear'], ja: 'きっぷ', lost: [0, .24, .55, .63, 1.19, 1.36, 1.52], full: [0, .15, .37, .45, .97, 1.11, 1.29] },
          { t: 'I [waited] for my friend.', also: [], silly: ['danced', 'slept'], ja: 'まった', lost: [0, .58, 1.33, 1.48, 1.65], full: [0, .21, .68, .85, 1.03] }],
        whole: { t: 'The train was late, but my friend came.', parts: [2, 2, 1, 2, 1], type: ['late', 'came'], at: [0, .18, .7, .91, 1.9, 2.05, 2.23, 2.65], end: 3.1 },
        thanks: { t: 'He came! He really came!', at: [0, .18, 1.6, 1.8, 2.33] } },
      case: {
        clue: 'The bench was cold, and the tracks were humming. Where was I?',
        steps: [
          { t: 'I went to the [station] to meet Uhibon.', also: ['train'], silly: ['library', 'cafe'], ja: 'えき', lost: [0, .66, .97, 1.12, 1.22, 2.04, 2.18, 2.94], full: [0, .2, .57, .75, .85, 1.62, 1.75, 2.36] },
          { t: 'He [laughed] when he saw me. Uh-hi-hi-hi!', also: ['smiled'], silly: ['cried', 'hid'], ja: 'わらった', lost: [0, .3, 1.22, 1.42, 1.59, 1.88, 2.9], full: [0, .3, 1.18, 1.32, 1.46, 1.76, 2.6] }],
        whole: { t: 'We took the pink train to Utsuroba to find Bryan.', parts: [2, 3, 2, 2, 1], at: [0, .37, .75, .85, 1.35, 1.88, 2.25, 3.55, 3.68, 4.39], end: 5.02 },
        thanks: { t: 'And did we find Bryan? I forgot that part.', at: [0, .45, .68, .89, 1.29, 2.46, 2.55, 2.94, 3.12] } },
      deep: {
        clue: 'Everyone was leaving, and nobody was going home. Where was I?',
        steps: [
          { t: 'I kept my [ticket] safe, because it was the only way back.', also: [], silly: ['ball', 'cup'], ja: 'きっぷ', lost: [0, .22, .66, .83, 1.25, 2.3, 2.59, 2.65, 2.79, 2.95, 3.3, 3.53], full: [0, .21, .71, .9, 1.31, 2.35, 2.66, 2.72, 2.88, 3.09, 3.49, 3.72] },
          { t: 'Uhibon [forgot] his, so I tore mine in half.', also: ['lost', 'dropped'], silly: ['ate', 'painted'], ja: 'わすれた', lost: [0, .85, 1.23, 1.91, 2.16, 2.27, 2.58, 2.88, 2.99], full: [.05, .77, 1.19, 2.13, 2.34, 2.44, 2.72, 2.96, 3.05] }],
        whole: { t: 'Half a ticket takes you halfway, and that was far enough for us.', at: [0, .41, .49, .94, 1.33, 1.52, 3.03, 3.22, 3.41, 3.64, 3.94, 4.2, 4.41], end: 4.78 },
        thanks: { t: 'I still have my half. I think.', at: [0, .3, .82, 1.13, 1.35, 2.17, 2.3] } },
    },
    ball: {
      folder: 'ball', room: 'room_09', name: 'playground', saved: ['The playground has its color back.', 'こうえんに いろが もどったよ。'], search: true,
      look: ['4%', '55% 14%'], others: ['ticket', 'book'], phrase: 3, friend: { id: 'columbus', high: .62, dance: .66, there: ['starter', 'case', 'deep'] }, cast: ['columbus'],
      starter: {
        clue: 'I went up. I came down. Up, down, up, down! Where was I?', clueAt: [0, .14, .4, .96, 1.1, 1.39, 2.22, 2.44, 2.89, 3.13, 3.78, 4.05, 4.3],
        steps: [
          { t: 'I threw the [ball] to Columbus.', also: [], silly: ['bear', 'pillow'], ja: 'ボール', lost: [0, .29, .66, .76, 1.5, 1.59], full: [0, .31, .95, 1.08, 1.56, 1.7] },
          { t: 'He [ran] the wrong way.', also: ['went'], silly: ['slept', 'read'], ja: 'はしった', lost: [0, .35, 1.16, 1.26, 1.69], full: [0, .4, .82, .93, 1.42] }],
        whole: { t: 'He came back with a shoe.', parts: [1, 1, 1, 1, 2], type: ['back', 'shoe'], at: [0, .24, .68, 1.07, 1.23, 1.27], end: 1.96 },
        thanks: { t: "It wasn't my shoe. I don't have shoes!", at: [0, .16, .64, .87, 1.86, 1.99, 2.15, 2.34] } },
      case: {
        clue: 'The swings were moving, but there was no wind. Where was I?', clueAt: [0, .14, .76, .88, 1.7, 1.86, 2.02, 2.21, 2.54, 3.52, 3.76, 4.06],
        steps: [
          { t: 'Columbus barked at the empty [swing].', also: [], silly: ['cup', 'book'], ja: 'ブランコ', lost: [0, .58, .95, 1.04, 1.22, 1.59], full: [0, .75, 1.48, 1.66, 1.82, 2.23] },
          { t: 'Then he [wagged] his tail, so I knew it was a friend.', also: [], silly: ['ate', 'read'], ja: 'ふった', lost: [0, .35, .59, 1.05, 1.29, 2, 2.2, 2.3, 2.7, 2.77, 2.95, 2.99], full: [0, .38, .62, 1.06, 1.28, 2.22, 2.42, 2.53, 2.82, 2.91, 3.09, 3.13] }],
        whole: { t: 'We threw the ball, and somebody threw it back.', parts: [2, 2, 2, 2, 1], at: [0, .29, .83, .93, 1.77, 1.95, 2.49, 2.78, 2.92], end: 3.48 },
        thanks: { t: 'Good throw, whoever you are!', at: [0, .37, 1.27, 1.64, 1.86] } },
      deep: {
        clue: 'It was after school, and the slide was still warm from somebody. Where was I?', clueAt: [0, .24, .58, 1.01, 1.79, 1.97, 2.04, 2.63, 2.74, 3.25, 3.68, 3.88, 5.1, 5.34, 5.61],
        steps: [
          { t: 'Columbus never brings back the [ball] I threw.', also: [], silly: ['ticket', 'pillow'], ja: 'ボール', lost: [0, .61, .92, 1.32, 1.59, 1.7, 2.06, 2.19], full: [0, .64, 1.11, 1.47, 1.76, 1.87, 2.2, 2.32] },
          { t: 'Yesterday he [found] a game that nobody had played for years.', also: ['discovered'], silly: ['ate', 'painted'], ja: 'みつけた', lost: [0, .75, .98, 1.48, 1.52, 2.12, 2.27, 2.96, 3.12, 3.57, 3.73], full: [0, .95, 1.09, 1.42, 1.47, 1.95, 2.13, 2.82, 2.99, 3.57, 3.78] }],
        whole: { t: "We didn't know the rules, so we laughed until we made some.", at: [0, .2, .62, .82, .93, 2.04, 2.25, 2.38, 3.09, 3.4, 3.52, 3.83], end: 4.34 },
        thanks: { t: 'Rule one. Everybody gets a turn. Even the quiet ones.', at: [0, .48, 1.37, 1.91, 2.17, 2.23, 3.21, 3.48, 3.58, 3.97] } },
    },
    book: {
      folder: 'book', room: 'room_06', name: 'library', saved: ['The library has its color back.', 'としょかんに いろが もどったよ。'], search: true,
      look: ['92%', '60% 18%'], others: ['ball', 'ticket'], phrase: 5, friend: { id: 'october', high: 1, dance: 1, there: ['deep'] }, cast: ['october', 'columbus', 'uhibon'],
      starter: {
        clue: 'Shh! I had to be very quiet. There were stories everywhere. Where was I?', clueAt: [0, 1.28, 1.37, 1.59, 1.69, 1.86, 2.4, 3.55, 3.76, 3.86, 4.85, 6.04, 6.28, 6.57],
        steps: [
          { t: 'I wrote a [book] for my friend.', also: ['story'], silly: ['ball', 'ticket'], ja: 'ほん', lost: [0, .26, .69, .75, 1.49, 1.61, 1.76], full: [0, .15, .49, .55, .89, 1.05, 1.2] },
          { t: 'I [gave] it to her in the fall.', also: ['read', 'showed', 'sent'], silly: ['threw', 'danced'], ja: 'あげた', lost: [0, .16, .64, .79, .95, 1.42, 1.55, 1.62], full: [0, .41, .69, .84, .97, 1.57, 1.75, 1.83] }],
        whole: { t: 'She read it three times.', parts: [1, 1, 1, 1, 1], type: ['read', 'three'], at: [0, .35, .63, .82, 1.1], end: 1.85 },
        thanks: { t: 'Three times! She liked it!', at: [0, .39, 1.56, 1.91, 2.3] } },
      case: {
        clue: 'I climbed a tall shelf to find an empty page. Where was I?', clueAt: [0, .15, .69, .77, 1.19, 1.62, 1.74, 2.07, 2.19, 2.65, 3.92, 4.15, 4.41],
        steps: [
          { t: "I wrote a book about [October], because she's always fine.", also: [], silly: ['Columbus', 'Uhibon'], ja: 'オクトーバー', lost: [0, .13, .43, .48, .79, 1.04, 1.75, 2.05, 2.36, 2.87], full: [0, .21, .63, .68, 1.07, 1.39, 2.51, 2.78, 3.07, 3.81] },
          { t: 'I [drew] a door on the last page.', also: ['painted', 'made'], silly: ['ate', 'slept'], ja: 'かいた', lost: [0, .23, .9, .97, 1.83, 2.01, 2.09, 2.56], full: [0, .17, .58, .75, 1.27, 1.42, 1.48, 1.84] }],
        whole: { t: 'She opened the book, and then she opened the door.', parts: [1, 3, 2, 2, 2], at: [0, .41, .85, .93, 1.81, 2.03, 2.21, 2.51, 2.9, 2.99], end: 3.56 },
        thanks: { t: 'She came back. She always comes back.', at: [0, .25, .57, 1.56, 1.89, 2.4, 2.75] } },
      deep: {
        clue: 'Somewhere on the tallest shelf, a book was breathing. Where was I?', clueAt: [0, .92, 1.06, 1.14, 1.79, 2.53, 2.61, 3, 3.2, 4.52, 4.76, 5.02],
        steps: [
          { t: 'I gave October a book full of empty [pages].', also: [], silly: ['cups', 'pillows'], ja: 'ページ', lost: [0, .26, .7, 1.53, 1.58, 1.91, 2.24, 2.46, 3.23], full: [0, .23, .55, 1.21, 1.29, 1.6, 1.86, 1.95, 2.34] },
          { t: 'She [asked] me why, and I said it was waiting for her.', also: [], silly: ['painted', 'chased'], ja: 'きいた', lost: [0, .28, .81, 1, 1.93, 2.06, 2.18, 2.52, 2.61, 2.78, 3.09, 3.25], full: [0, .34, .84, 1.54, 2.43, 2.56, 2.7, 3.39, 3.51, 3.67, 4.01, 4.16] }],
        whole: { t: 'A week later she gave it back, and every page was full.', at: [0, .11, .51, 1.13, 1.34, 1.56, 1.67, 2.25, 2.5, 2.88, 3.24, 3.45], end: 3.9 },
        thanks: { t: "I can't read it. The letters keep moving.", at: [0, .14, .64, .91, 1.84, 1.95, 2.43, 2.67] } },
    },
  };
  const LINES = {
    find: ['This is the place! Can you find it?', [0, .46, .77, .86, 2.02, 2.24, 2.39, 2.8]], catch: ['My words are all over the place! Can you catch them?', [0, .26, .71, .86, 1.08, 1.25, 1.34, 2.13, 2.29, 2.4, 2.73]],
    order: ['Listen. Then put my words in order.', [0, 1.3, 1.5, 1.75, 1.94, 2.39, 2.53]], follow: ["I'm coming, too!"],
    hello: ['Oh! Hello, hello! You found me.', [0, .77, 1.25, 2.02, 2.14, 2.53]],
    wibble: ['When I lose a word, I say wibble. Help me find the real word!', [0, .23, .34, .65, .7, 1.46, 1.59, 2.17, 3.12, 3.37, 3.49, 3.83, 3.92, 4.22]],
    'not-here': ["Hmm. No. It didn't look like this.", [0, 1.19, 1.83, 2.03, 2.36, 2.59, 2.79]],
    here: ['Oh! It was here! Look, the color is gone.', [0, 1.14, 1.28, 1.53, 2.76, 3.56, 3.67, 4.08, 4.23]],
    'type-word': ['What was the word? Type it!', [0, .31, .71, .81, 2.11, 2.4]], back: ['You came back! I saved a wibble for you.', [0, .28, .56, 1.46, 1.58, 1.97, 2.01, 2.33, 2.49]], 'type-action': ['What happened? Type it!', [0, .26, 1.25, 1.57]],
    'type-whole': ['Now listen to the last part, and type all of it.', [0, .66, 1.15, 1.28, 1.39, 1.81, 2.67, 2.89, 3.31, 3.54, 3.63]],
    pop: ['Pop! Oh no, it floated away. Let me tell you again.', [0, .87, 1, 1.63, 1.76, 2.14, 3.1, 3.22, 3.33, 3.52, 3.67]],
    'silly-1': ["A what? That's not my daydream!"], 'silly-2': ["No, no! But it's very cute."], 'silly-3': ["Ha! I don't think so!"],
    close: ['So close! Look at the letters.'], petals: ['Oops! It fell apart. Try again.'],
    'yes-1': ["Yes! That's the word!"], 'yes-2': ['Oh! Of course!'], 'yes-3': ['You found it!'], also: ['That works, too! I like your word.'], remember: ['I remember!'],
  };
  const REACT = ['silly-1', 'silly-2', 'silly-3', 'close', 'petals', 'yes-1', 'yes-2', 'yes-3', 'also', 'remember'];
  const PARTS = ['clue', 'thing-lost', 'thing', 'action-lost', 'action', 'whole', 'thanks'];
  const guide = Object.keys(LINES).map(name => (REACT.includes(name) ? 'react/' : 'guide/') + name);
  root.GrimmerglenStories = Object.freeze({
    MEMORIES, LINES,
    clips: (memory, level) => guide.concat(PARTS.map(part => `${MEMORIES[memory].folder}/${level}-${part}`)),
    clip: name => (LINES[name] ? (REACT.includes(name) ? 'react/' : 'guide/') + name : name),
  });
})(typeof window !== 'undefined' ? window : globalThis);
