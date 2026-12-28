/* Marietta's daydreams: what she says, and when each word starts. js/grimmerglen-daydream.js plays them.

   Recorded voice on R2 under grimmerglen/<folder>/. Only the memories in this file are daydreams;
   the others are still found the older way (js/grimmerglen.js). For each level (Starter, Case, Deep):
     clue    she remembers the place     steps   two sentences, each with one lost word
     t       the sentence; [word] is the lost one     also    accepted too
     silly   real words that make the wrong daydream     ja    the hint
     lost, full, at, clueAt    seconds at which each word starts, without and with the word
     whole   the last sentence; parts: how many words are in each piece that hides in the rooms;
             type: the two short words Starter types, seen on the screen, once the sentence is in order
   For each memory: search (words hide in the rooms) or task (js/grimmerglen-tasks.js); phrase, the part of the garden's tune that is missing until it is remembered (0 to 7);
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
    banner: {
      folder: 'banner', room: 'room_02', name: 'flags', saved: ['The flags have their color back.', 'はたに いろが もどったよ。'], task: 'behind',
      look: ['100%', '60% 66%'], others: ['pillow', 'ticket'], phrase: 0, friend: { id: 'jamariko', high: .74, dance: .74, there: ['starter', 'case', 'deep'] }, cast: ['jamariko'],
      starter: {
        clue: 'There were flags in all the trees. Pink ones! Blue ones! Where was I?', clueAt: [0, .37, .55, 1.22, 1.35, 1.72, 1.8, 2.68, 2.98, 3.62, 3.94, 4.69, 4.93, 5.16],
        steps: [
          { t: 'I made a [banner] with my friend.', also: [], silly: ['pillow', 'ball'], ja: 'はた', lost: [0, .14, .34, .4, .82, 1, 1.12], full: [0, .24, .6, .65, 1.25, 1.46, 1.62] },
          { t: 'We [hung] it in a tree.', also: ['put'], silly: ['ate', 'lost'], ja: 'かけた', lost: [0, .27, .75, 1, 1.14, 1.22], full: [0, .24, .61, 1.04, 1.18, 1.24] }],
        whole: { t: 'The tree looked so happy.', parts: [1, 1, 1, 1, 1], type: ['tree', 'happy'], at: [0, .14, .68, .97, 1.65], end: 2.33 },
        thanks: { t: 'Yes! A happy tree! I remember!', at: [0, 1.12, 1.21, 1.66, 2.36, 2.53] } },
      case: {
        clue: 'I was under the flags, and Jamariko stood right in front of me. Where was I?', clueAt: [0, .16, .41, .69, .8, 1.74, 2, 2.79, 3.19, 3.47, 3.59, 3.84, 3.96, 4.77, 4.97, 5.28],
        steps: [
          { t: 'Jamariko sat on the [banner] before it was dry.', also: ['flag'], silly: ['bear', 'book'], ja: 'はた', lost: [0, 1.55, 1.99, 2.16, 2.25, 3.05, 3.48, 3.55, 3.77], full: [0, 1.82, 2.29, 2.48, 2.56, 3.14, 3.54, 3.61, 3.79] },
          { t: 'I [painted] around her, because she never moves.', also: ['drew'], silly: ['danced', 'slept'], ja: 'いろを ぬった', lost: [0, .24, .96, 1.4, 2.16, 2.45, 2.65, 3.02], full: [0, .14, .82, 1.31, 2.03, 2.31, 2.49, 2.8] }],
        whole: { t: 'Now the banner has a hole in the shape of Jamariko.', parts: [2, 2, 2, 3, 2], at: [0, .77, .91, 1.35, 1.62, 1.68, 2.33, 2.45, 2.52, 2.98, 3.17], end: 4.21 },
        thanks: { t: "It's the best banner in the world.", at: [0, .29, .39, .94, 1.34, 1.46, 1.53] } },
      deep: {
        clue: 'The wind was pulling at every flag, and one of them was ours. Where was I?', clueAt: [0, .18, .59, .8, 1.21, 1.36, 1.66, 2.13, 2.23, 2.44, 2.53, 2.69, 2.86, 3.97, 4.2, 4.47],
        steps: [
          { t: "Jamariko's purple [room] felt too quiet, so we made something loud.", also: ['bedroom'], silly: ['cup', 'ticket'], ja: 'へや', lost: [0, 1.42, 1.89, 2.58, 2.81, 3.02, 3.76, 3.97, 4.11, 4.42, 4.83], full: [0, 1.57, 2.07, 2.35, 2.69, 2.95, 4.09, 4.51, 4.65, 4.99, 5.49] },
          { t: 'We [hung] the banner above her bed, where the wind could never find it.', also: ['put'], silly: ['ate', 'planted'], ja: 'かけた', lost: [0, .36, .91, 1, 1.44, 1.75, 1.89, 2.69, 2.82, 2.92, 3.32, 3.54, 3.85, 4.23], full: [0, .21, .82, .91, 1.56, 1.93, 2.06, 2.79, 2.91, 3.03, 3.57, 3.79, 4.3, 4.73] }],
        whole: { t: "When I can't sleep, I still hear the flags laughing in that room.", parts: [4, 3, 3, 3], at: [0, .15, .26, .63, 1.67, 1.78, 2.25, 2.51, 2.61, 3.67, 4.11, 4.19, 4.36], end: 4.9 },
        thanks: { t: "Shh. Listen. They're laughing now.", at: [0, 1.39, 2.5, 2.71, 3.21] } },
    },
    pillow: {
      folder: 'pillow', room: 'room_04', name: 'sofas', saved: ['The sofas have their color back.', 'ソファに いろが もどったよ。'], task: 'tiptoe',
      look: ['0%', '12% 42%'], others: ['backpack', 'ball'], phrase: 2, friend: { id: 'chillicothe', high: .98, dance: 1, there: ['case', 'deep'] }, cast: ['chillicothe'],
      starter: {
        clue: 'Everything was soft. The grass was soft, and the chairs were soft! Where was I?', clueAt: [0, .58, .75, 1.96, 2.05, 2.55, 2.66, 3.42, 3.59, 3.66, 4.17, 4.28, 5.63, 5.86, 6.12],
        steps: [
          { t: 'I put my [pillow] on the grass.', also: [], silly: ['train', 'book'], ja: 'まくら', lost: [0, .28, .65, .93, 1.76, 1.99, 2.13], full: [0, .22, .58, .78, 1.67, 1.89, 1.97] },
          { t: 'I [slept] all day.', also: ['rested'], silly: ['ran', 'danced'], ja: 'ねむった', lost: [0, .27, .85, 1.32], full: [0, .64, 1.51, 1.96] }],
        whole: { t: 'I had a dream about a giant bear.', parts: [2, 2, 1, 2, 1], type: ['dream', 'bear'], at: [0, .62, .83, .9, 1.99, 2.23, 2.48, 3.4], end: 3.97 },
        thanks: { t: 'The bear was very nice. Big, but nice.', at: [0, .16, .62, .88, 1.17, 2.3, 2.73, 3.27] } },
      case: {
        clue: 'I was tired, so I walked until I found a sofa under a tree. Where was I?', clueAt: [0, .13, .34, 1.18, 1.33, 1.42, 1.82, 2.04, 2.12, 2.41, 2.44, 3.12, 3.41, 3.44, 4.57, 4.74, 4.99],
        steps: [
          { t: 'Chillicothe used me as his [pillow].', also: ['bed'], silly: ['banner', 'backpack'], ja: 'まくら', lost: [0, .68, 1.2, 1.4, 1.63, 1.84], full: [0, .75, 1.11, 1.29, 2, 2.27] },
          { t: 'He [snored] so loudly that the flowers moved.', also: [], silly: ['danced', 'read'], ja: 'いびきを かいた', lost: [0, .22, .84, 1.3, 2.56, 2.7, 2.78, 3.43], full: [0, .12, .57, .92, 1.83, 2.01, 2.09, 2.68] }],
        whole: { t: "I didn't wake him up, because he was smiling.", parts: [2, 1, 2, 2, 2], at: [0, .16, .47, .76, .9, 1.12, 1.8, 1.9, 2.03], end: 2.79 },
        thanks: { t: "He's very heavy. And very warm.", at: [0, .27, .62, 1.67, 1.85, 2.18] } },
      deep: {
        clue: 'It was the end of a long day, and someone had left sofas for the sky to sit on. Where was I?', clueAt: [0, .17, .64, .84, 1.25, 1.36, 1.4, 1.93, 2.67, 2.81, 3.31, 3.51, 3.8, 4.44, 4.55, 4.65, 5.17, 5.33, 5.59, 6.9, 7.12, 7.32],
        steps: [
          { t: 'Chillicothe told me a story about a girl who had an imaginary [friend].', also: [], silly: ['train', 'pillow'], ja: 'ともだち', lost: [0, 1.45, 1.76, 1.91, 1.95, 2.48, 2.7, 2.74, 3.48, 3.57, 3.92, 4.04, 4.73], full: [0, .67, .96, 1.07, 1.1, 1.59, 1.83, 1.88, 2.25, 2.39, 2.55, 2.65, 3.31] },
          { t: 'I [rested] my head on his arm so he could finish it.', also: ['put', 'laid'], silly: ['dropped', 'hid'], ja: 'のせた', lost: [0, .15, .65, .86, 1.17, 1.3, 1.53, 2.2, 2.39, 2.53, 2.67, 3.1], full: [0, .15, .77, .97, 1.37, 1.55, 1.79, 2.57, 2.72, 2.85, 2.99, 3.42] }],
        whole: { t: 'He never said her name, but I think he misses her every day.', parts: [5, 3, 3, 2], at: [0, .15, .66, .95, 1.09, 1.88, 2.01, 2.18, 2.43, 2.57, 3.01, 3.3, 3.61], end: 4.1 },
        thanks: { t: "Don't tell him that I noticed.", at: [0, .43, .68, .94, 1.07, 1.18] } },
    },
    backpack: {
      folder: 'backpack', room: 'room_05', name: 'school', saved: ['The little school has its color back.', 'ちいさな がっこうに いろが もどったよ。'], task: 'knock',
      look: ['0%', '45% 82%'], others: ['book', 'pillow'], phrase: 4, friend: { id: 'gorogui', high: .9, dance: .95, there: [] }, cast: ['gorogui'],
      starter: {
        clue: 'I saw many little desks, but no teacher! Where was I?', clueAt: [0, .2, .51, .89, 1.16, 2, 2.16, 2.47, 3.57, 3.76, 4.06],
        steps: [
          { t: 'I put a daydream in my [backpack].', also: ['bag'], silly: ['cup', 'ball'], ja: 'リュック', lost: [0, .31, .63, .7, 1.79, 1.94, 2.16], full: [0, .21, .7, .76, 1.67, 1.79, 1.96] },
          { t: 'It [jumped] out!', also: ['flew', 'hopped', 'popped', 'ran'], silly: ['slept', 'read'], ja: 'とびだした', lost: [0, .2, .67], full: [0, .3, .69] }],
        whole: { t: 'Now it lives under my desk.', parts: [1, 1, 1, 1, 2], type: ['lives', 'desk'], at: [0, .61, .75, 1.21, 1.48, 1.68], end: 2.33 },
        thanks: { t: "Please don't sit on it.", at: [0, .55, .85, 1.1, 1.28] } },
      case: {
        clue: 'The bell rang, but every chair was empty. Where was I?', clueAt: [0, .16, .62, 1.32, 1.65, 2.09, 2.47, 2.69, 3.78, 4.12, 4.47],
        steps: [
          { t: 'Some of my dreams are scary, so I keep them in my [backpack].', also: ['bag'], silly: ['library', 'bear'], ja: 'リュック', lost: [0, .5, .81, 1.03, 1.45, 1.53, 2.81, 2.99, 3.08, 3.4, 3.65, 3.88, 4.06], full: [0, .37, .47, .62, 1.02, 1.07, 2.01, 2.17, 2.25, 2.59, 2.83, 3.06, 3.22] },
          { t: 'At night they [knock], and I say, not now.', also: ['call', 'tap'], silly: ['read', 'swim'], ja: 'ノックする', lost: [0, .23, .99, 1.23, 2.24, 2.39, 2.51, 3.33, 3.64], full: [0, .19, .84, 1, 1.92, 2.07, 2.2, 3.06, 3.45] }],
        whole: { t: 'If you are kind to a scary dream, it gets smaller.', parts: [3, 2, 3, 1, 2], at: [0, .19, .47, .58, 1.08, 1.2, 1.24, 1.73, 2.57, 2.7, 3.02], end: 3.64 },
        thanks: { t: 'Some of them are very small now.', at: [0, .39, .52, 1.13, 1.26, 1.71, 2.13] } },
      deep: {
        clue: 'I was the only student, and my daydreams were the whole class. Where was I?', clueAt: [0, .18, .4, .59, .95, 2.01, 2.16, 2.3, 3.05, 3.19, 3.28, 3.59, 4.94, 5.18, 5.46],
        steps: [
          { t: 'I carried my favorite daydreams home, but the scary ones followed my [shadow].', also: [], silly: ['train', 'ticket'], ja: 'かげ', lost: [0, .16, .72, .88, 1.42, 2.12, 2.96, 3.11, 3.19, 3.69, 4.04, 4.38, 4.54], full: [0, .2, .82, 1, 1.57, 2.13, 2.89, 3.05, 3.12, 3.63, 3.98, 4.36, 4.51] },
          { t: 'I [opened] my backpack and asked them to come in.', also: [], silly: ['ate', 'lost'], ja: 'あけた', lost: [0, .27, .91, 1.12, 2.16, 2.31, 2.86, 3.14, 3.3, 3.64], full: [0, .27, .73, .91, 1.91, 2.09, 2.47, 2.72, 2.87, 3.13] }],
        whole: { t: 'My backpack is heavier now, but nobody has to walk home alone.', parts: [2, 3, 2, 3, 2], at: [0, .36, 1.02, 1.21, 1.62, 2.32, 2.46, 3.12, 3.37, 3.47, 3.8, 4.05], end: 4.65 },
        thanks: { t: "There's room for yours, too.", at: [0, .29, .71, .88, 1.42] } },
    },
    teddyBear: {
      folder: 'bear', room: 'room_07', name: 'bears', saved: ['The bears have their color back.', 'くまたちに いろが もどったよ。'], task: 'moved',
      look: ['0%', '22% 60%'], others: ['banner', 'toGoCoffeeCup'], phrase: 6, friend: { id: 'teddy', high: .8, dance: .72, there: [] }, cast: ['gorogui', 'columbus', 'takachika'],
      starter: {
        clue: 'Someone soft was looking at me. No, everyone soft was looking at me! Where was I?', clueAt: [0, .54, 1.21, 1.43, 1.73, 1.83, 2.47, 3.11, 3.53, 3.93, 4.08, 4.34, 4.45, 5.27, 5.45, 5.69],
        steps: [
          { t: 'I hug my [bear] at night.', also: ['pillow'], silly: ['train', 'book'], ja: 'くま', lost: [0, .29, 1, 1.24, 2.01, 2.19], full: [0, .35, .75, 1, 1.6, 1.76] },
          { t: 'He watches the door when I [sleep].', also: ['dream', 'rest'], silly: ['fly', 'cook'], ja: 'ねむる', lost: [0, .25, .9, .98, 1.46, 1.69, 1.82], full: [0, .23, .8, .9, 1.32, 1.65, 1.77] }],
        whole: { t: 'Good night, bear, and good night, door.', parts: [2, 1, 1, 2, 1], type: ['bear', 'door'], at: [0, .38, 1.18, 2.05, 2.24, 2.52, 2.95], end: 3.63 },
        thanks: { t: 'The door said good night, too. He he!', at: [0, .21, .69, 1.07, 1.38, 1.7, 2.65, 2.94] } },
      case: {
        clue: 'It was dark, and a hundred button eyes were shining. Where was I?', clueAt: [0, .13, .39, 1.26, 1.41, 1.46, 2.05, 2.39, 2.76, 2.85, 3.79, 4.09, 4.37],
        steps: [
          { t: 'I heard [Gorogui], the hungry ghost, outside, so I held my bear.', also: [], silly: ['Columbus', 'Takachika'], ja: 'ゴログイ', lost: [0, .21, .75, 1.41, 1.48, 1.93, 2.47, 3.64, 3.85, 3.96, 4.27, 4.46], full: [0, .19, .85, 2, 2.2, 2.64, 3.36, 4.55, 4.72, 4.82, 5.18, 5.39] },
          { t: 'My bear [stood] in front of me.', also: ['jumped', 'sat'], silly: ['danced', 'melted'], ja: 'たった', lost: [0, .36, .78, 1.37, 1.5, 1.75, 1.86], full: [0, .43, .9, 1.44, 1.63, 1.98, 2.09] }],
        whole: { t: 'Gorogui took one button and quietly went away.', parts: [1, 1, 2, 2, 2], at: [0, .97, 1.23, 1.63, 1.99, 2.42, 2.96, 3.21], end: 3.7 },
        thanks: { t: "Now my bear winks. He's proud of it.", at: [0, .43, .67, 1.03, 2.13, 2.39, 2.87, 2.98] } },
      deep: {
        clue: 'They all sat very still, as if someone had just told them to stop moving. Where was I?', clueAt: [0, .33, .69, 1.08, 1.52, 2.24, 2.42, 2.5, 2.89, 3.07, 3.36, 3.61, 3.77, 3.89, 4.31, 5.24, 5.54, 5.88],
        steps: [
          { t: 'I hugged my bear whenever the [night] felt too big.', also: ['world'], silly: ['pillow', 'train'], ja: 'よる', lost: [0, .2, .62, .8, 1.31, 1.68, 1.79, 2.48, 2.75, 3.03], full: [0, .24, .67, .89, 1.87, 2.32, 2.42, 2.77, 3.09, 3.44] },
          { t: 'Although I heard Gorogui outside, I never [closed] the window.', also: ['shut', 'locked'], silly: ['ate', 'painted'], ja: 'しめた', lost: [0, .47, .59, .97, 1.86, 2.77, 2.87, 3.19, 3.65, 3.73], full: [0, .47, .63, .96, 1.81, 2.78, 2.88, 3.3, 3.84, 3.92] }],
        whole: { t: 'Hungry things are less scary when you leave them a cookie.', parts: [2, 3, 2, 2, 2], at: [0, .57, 1.36, 1.51, 1.87, 2.29, 2.45, 2.61, 2.83, 2.96, 3.01], end: 3.57 },
        thanks: { t: 'The plate is always empty in the morning.', at: [0, .12, .58, .82, 1.42, 2.04, 2.15, 2.21] } },
    },
    toGoCoffeeCup: {
      folder: 'cup', room: 'room_08', name: 'cafe', saved: ['The cafe has its color back.', 'カフェに いろが もどったよ。'], task: 'steam',
      look: ['0%', '52% 12%'], others: ['teddyBear', 'backpack'], phrase: 7, friend: { id: 'takachika', high: .98, dance: .9, spot: 60, there: ['case', 'deep'] }, cast: ['takachika', 'gorogui'],
      starter: {
        clue: 'I smelled something warm and sweet. Every table was ready! Where was I?', clueAt: [0, .27, .82, 1.33, 1.79, 1.98, 2.92, 3.25, 3.64, 3.83, 4.62, 4.82, 5.01],
        steps: [
          { t: 'I drink pamuri from a big [cup].', also: [], silly: ['backpack', 'bear'], ja: 'コップ', lost: [0, .38, .9, 1.97, 2.19, 2.24, 2.86], full: [0, .33, .94, 2.06, 2.28, 2.33, 2.7] },
          { t: "I [blow] on it because it's hot.", also: [], silly: ['sit', 'sleep'], ja: 'ふーっと ふく', lost: [0, .25, .74, .96, 1.11, 1.66, 1.82], full: [0, .14, .46, .63, 1.05, 1.36, 1.5] }],
        whole: { t: 'Pamuri makes my tail curly.', parts: [1, 1, 1, 1, 1], type: ['tail', 'curly'], at: [0, .65, .96, 1.12, 1.5], end: 2.13 },
        thanks: { t: 'Look at my tail! So curly!', at: [0, .28, .35, .56, 1.36, 1.72] } },
      case: {
        clue: 'The cups were singing, and someone had saved me a chair. Where was I?', clueAt: [0, .11, .59, .7, 1.72, 1.86, 2.3, 2.48, 2.91, 3.06, 3.1, 4.24, 4.45, 4.71],
        steps: [
          { t: 'Takachika looked into his [cup], and something looked back.', also: ['drink'], silly: ['train', 'pillow'], ja: 'コップ', lost: [0, 1.35, 1.7, 2.03, 2.23, 2.99, 3.14, 3.62, 3.94], full: [0, 1.48, 1.78, 2.01, 2.18, 2.89, 3.05, 3.46, 3.74] },
          { t: 'Booha [danced] on the table until the sugar fell.', also: ['jumped'], silly: ['slept', 'read'], ja: 'おどった', lost: [0, 1.07, 1.58, 1.79, 1.88, 2.59, 2.86, 2.94, 3.3], full: [0, .6, 1.11, 1.19, 1.27, 1.8, 2.04, 2.1, 2.48] }],
        whole: { t: 'We laughed so much that the pamuri got cold.', parts: [2, 2, 1, 2, 2], at: [0, .25, .81, 1.19, 1.81, 2, 2.08, 3.1, 3.35], end: 3.98 },
        thanks: { t: 'Cold pamuri is good, too. A little sad, but good.', at: [0, .55, 1.62, 1.79, 2.1, 3.1, 3.17, 3.41, 4.5, 4.69] } },
      deep: {
        clue: 'The sun was going down, and nobody had asked for the bill. Where was I?', clueAt: [0, .1, .47, .66, .93, 1.88, 2.07, 2.42, 2.55, 2.86, 2.93, 3.02, 4.06, 4.26, 4.52],
        steps: [
          { t: 'We drank warm pamuri while the [clouds] turned pink.', also: [], silly: ['trains', 'bears'], ja: 'くも', lost: [0, .21, .64, 1.18, 2.3, 2.43, 2.52, 3.1, 3.44], full: [0, .29, .85, 1.45, 2.58, 2.78, 2.87, 3.47, 3.84] },
          { t: 'Takachika [pointed] at an empty chair and said hello.', also: ['looked', 'waved', 'smiled'], silly: ['slept', 'sang'], ja: 'ゆびさした', lost: [0, 1.94, 2.42, 2.55, 2.65, 3.01, 3.69, 3.88, 4.4], full: [0, 1.48, 1.93, 2.1, 2.24, 2.6, 3.41, 3.6, 3.88] }],
        whole: { t: "It's polite to say hello, even to someone you can't see.", parts: [2, 3, 2, 1, 3], at: [0, .22, .97, 1.09, 1.34, 2.36, 2.68, 2.77, 3.11, 3.24, 3.56], end: 4.03 },
        thanks: { t: 'The chair had pamuri, too. Its cup was empty.', at: [0, .17, .83, 1.19, 2.44, 3.19, 3.42, 3.76, 3.96] } },
    },
  };
  const LINES = {
    next: ['I feel another one coming. Listen!', [0, .25, .74, 1.14, 1.38, 2.46]],
    half: ["Four daydreams! Can you hear my song? It's growing.", [0, .67, 1.86, 2.04, 2.14, 2.31, 2.45, 3.35, 3.55]],
    all: ["That was all of them. I remember everything! Let's dance!", [0, .26, .45, .77, .88, 1.49, 1.65, 2.13, 3.08, 3.37]],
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
  Object.assign(LINES, {                           // her welcome, the change, and goodbye
    welcome: ['Welcome to Grimmerglen. This is where daydreams end up.'], arrive: ['Nobody knows why. They just arrive, one after another.'], name: ["I'm a Marietta. That's my name, and it's also what I am. Funny, right?"], safe: ['Nothing here can hurt you. Probably!'],
    words: ['I remember every daydream. But sometimes a word falls out.'], ask: ['Will you help me?'], change: ['Grimmerglen changes everyone who comes in. Are you ready to be cute?'], bye: ['Goodbye! If you have a daydream, think of me.'],
  });
  Object.assign(LINES, {                           // the Daydream maker
    'make-open': ["Now it's your turn. Make a daydream for me!"], 'make-who': ['Who is in your daydream?'], 'make-did': ['What did they do?'], 'make-where': ['Where were they?'], 'make-keep': ["I love it! I'll keep this one all week."], see: ['Ooh, I can see it!'],
  });
  const REACT = ['see', 'silly-1', 'silly-2', 'silly-3', 'close', 'petals', 'yes-1', 'yes-2', 'yes-3', 'also', 'remember'];
  const PARTS = ['clue', 'thing-lost', 'thing', 'action-lost', 'action', 'whole', 'thanks'];
  const guide = Object.keys(LINES).map(name => (REACT.includes(name) ? 'react/' : 'guide/') + name);
  /* What a clip says, for the times her voice cannot come (offline): 'hello', 'ticket/case-whole' ... */
  function textOf(name) {
    if (LINES[name]) return LINES[name][0];
    const [folder, part] = name.split('/'), memory = Object.values(MEMORIES).find(m => m.folder === folder); if (!memory || !part) return '';
    const [level, what, lost] = part.split('-'), d = memory[level]; if (!d) return '';
    if (what === 'clue') return d.clue; if (what === 'whole' || what === 'thanks') return d[what].t;
    return d.steps[what === 'action' ? 1 : 0].t.replace(/\[(.+?)\]/, lost ? 'wibble' : '$1');
  }
  root.GrimmerglenStories = Object.freeze({
    textOf,
    MEMORIES, LINES,
    clips: (memory, level) => guide.concat(PARTS.map(part => `${MEMORIES[memory].folder}/${level}-${part}`)),
    clip: name => (LINES[name] ? (REACT.includes(name) ? 'react/' : 'guide/') + name : name),
  });
})(typeof window !== 'undefined' ? window : globalThis);
