/* What the ghosts say when Booha finds them: js/muenba-catch.js plays it.

   Recorded voices on R2 under muenba/<folder>/. A ghost listed here is caught by listening;
   one that is not listed yet still has the reading cards (js/muenba-data.js).
     start, fresh, deep   the three reading levels (Starter, Case, Deep), file = clip name
     t      the line; * marks a strong word, the ones to tap
     say    seconds of the natural clip     s  seconds of the chanted clip, and for that one:
     lead   seconds before its first strong beat     beats  where the strong words land, 100 a minute
     w      when each word starts and ends
     gap    [number of the missing word, right, wrong, wrong]
     q, a   her question; the first answer is right     key  the line that answers it
   Times come from the recordings. A new recording needs new times. */
(function (root) {
  'use strict';
  root.MuenbaStories = Object.freeze({
    tinklet: {
      folder: 'tinkley', jp: 'ティンクリー', hunt: 'hunt-tinkley',
      ask: ['Listen for her bell', 'ベルの おとを さがして'], move: ['Move your lantern', 'ランタンを うごかして、ベルに ちかづこう'],
      end: ['She can wait now', 'もう まてるよ'],
      start: {
        file: 'starter',
        lines: [
          { t: '*Nobody can *see my *bell.', say: 2.066, s: 2.465, lead: 0.223, beats: [0, 2, 3], w: [[.03, .97], [.97, 1.22], [1.22, 1.62], [1.62, 1.95], [1.95, 2.40]], gap: [4, 'bell', 'ball', 'belt'] },
          { t: 'It *rings and *rings and *rings.', say: 2.41, s: 3.339, lead: 0.329, beats: [0, 2, 4], w: [[0, .22], [.22, .92], [1.19, 1.4], [1.4, 2.15], [2.39, 2.62], [2.62, 3.28]], gap: [5, 'rings', 'sings', 'wings'] },
          { t: 'It *rings *before my *friends *come.', say: 2.368, s: 2.891, lead: 0.354, beats: [0, 1.5, 3, 3.5], w: [[0, .25], [.25, .79], [.95, 1.72], [1.72, 1.92], [1.92, 2.36], [2.36, 2.8]], gap: [2, 'before', 'behind', 'below'] },
        ],
        q: 'What is wrong with my bell?', qs: 2.839, a: ["It can't wait.", "It can't ring.", 'It is too small.'], key: 2, r: "Yes. My bell can't wait.", rs: 2.422,
      },
      fresh: {
        file: 'case',
        lines: [
          { t: 'I *practiced with a *bell that *nobody could *see.', say: 3.515, s: 4.151, lead: 0.435, beats: [0, 2, 4, 5.5], w: [[0, .24], [.24, 1.22], [1.22, 1.41], [1.41, 1.48], [1.48, 2.08], [2.4, 2.61], [2.61, 3.29], [3.29, 3.53], [3.53, 4.1]], gap: [1, 'practiced', 'promised', 'pressed'] },
          { t: 'It *rang when I *waited, and it *rang when I *yawned.', say: 3.683, s: 3.573, lead: 0.339, beats: [0, 1, 3, 4.5], w: [[0, .23], [.23, .55], [.55, .77], [.77, .85], [.85, 1.29], [1.74, 1.91], [1.91, 2.02], [2.02, 2.44], [2.44, 2.76], [2.76, 2.92], [2.92, 3.5]], gap: [10, 'yawned', 'yelled', 'walked'] },
          { t: 'When *Nuppi *came, it had *rung *three *times.', say: 3.188, s: 3.437, lead: 0.393, beats: [0, .5, 2.5, 3.5, 4], w: [[0, .33], [.33, .61], [.61, 1.05], [1.39, 1.53], [1.53, 1.71], [1.71, 2.18], [2.18, 2.66], [2.66, 3.32]], gap: [6, 'three', 'free', 'tree'] },
        ],
        q: "Why wasn't Nuppi surprised?", qs: 1.985, a: ['Nuppi heard it already.', 'Nuppi saw the bell.', 'Nuppi came too early.'], key: 2, r: 'Nuppi heard my bell three times already.', rs: 3.339,
      },
      deep: {
        file: 'deep',
        lines: [
          { t: 'I *saved *one perfect *ring for the *moment Nuppi *arrived.', say: 4.448, s: 4.505, lead: 0.367, beats: [0, 1.5, 3, 4, 6], w: [[0, .18], [.18, .87], [1.06, 1.52], [1.52, 2.03], [2.03, 2.4], [2.4, 2.57], [2.57, 2.66], [2.66, 3.23], [3.23, 3.79], [3.79, 4.45]], gap: [1, 'saved', 'shaved', 'served'] },
          { t: 'But I *rang it for the *footsteps, the *wind, and a *leaf.', say: 4.233, s: 4.241, lead: 0.745, beats: [0, 1.5, 3.5, 5], w: [[0, .39], [.39, .58], [.58, 1.01], [1.01, 1.16], [1.16, 1.4], [1.4, 1.5], [1.5, 2.29], [2.29, 2.73], [2.73, 3.2], [3.41, 3.61], [3.61, 3.66], [3.66, 4.15]], gap: [8, 'wind', 'window', 'wing'] },
          { t: 'By the *time it *mattered, *nobody was *listening.', say: 2.954, s: 2.714, lead: 0.403, beats: [0, .5, 2, 3], w: [[0, .16], [.16, .26], [.26, .54], [.54, .65], [.65, 1.12], [1.5, 1.97], [1.97, 2.16], [2.16, 2.66]], gap: [7, 'listening', 'leaving', 'whistling'] },
        ],
        q: 'Why did nobody listen in the end?', qs: 2.404, a: ['It rang too often.', 'It rang too softly.', 'It never rang.'], key: 1, r: 'If a bell rings for everything, it means nothing.', rs: 3.743,
      },
    },
  });
})(typeof window !== 'undefined' ? window : globalThis);
