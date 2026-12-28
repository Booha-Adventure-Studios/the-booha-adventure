/* What the ghosts say when Booha finds them: js/muenba-catch.js plays it.

   Recorded voices on R2 under muenba/<folder>/. All five ghosts are caught by listening. The
   reading cards (js/muenba-data.js) are only for a device that cannot make the song.
     start, fresh, deep   the three reading levels (Starter, Case, Deep), file = clip name
     t      the line; * marks a strong word, the ones to tap
     say    seconds of the natural clip     s  seconds of the chanted clip, and for that one:
     lead   seconds before its first strong beat     beats  where the strong words land, 100 a minute
     w      when each word starts and ends
     gap    [number of the missing word, right, wrong, wrong]     at  its beat, if it is not a strong word
     hear   what is heard in the dark, round and round: [sound, seconds until the next]
     q, a   her question; the first answer is right     key  the line that answers it
   Times come from the recordings. A new recording needs new times. */
(function (root) {
  'use strict';
  root.MuenbaStories = Object.freeze({
    tinklet: {
      folder: 'tinkley', jp: 'ティンクリー', hunt: 'hunt-tinkley',
      ask: ['Listen for her bell', 'ベルの おとを さがして'], move: ['Move your lantern', 'ランタンを うごかして、ベルに ちかづこう'],
      end: ['She can wait now', 'もう まてるよ'],
      hear: [['b76', 1.02], ['b72', 1.02], ['b81', 0.5]],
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
    fuzzle: {
      folder: 'fuzzle', jp: 'ファズル', hunt: 'hunt-fuzzle',
      ask: ['Listen for the drum', 'たいこの おとを さがして'], move: ['Move your lantern', 'ランタンを うごかして、たいこに ちかづこう'],
      end: ['Fuzzle finished it!', 'さいごまで できた！'],
      hear: [['b72', 0.24], ['b72', 0.24], ['b74', 0.24], ['b76', 1.5]],
      start: {
        file: 'starter',
        lines: [
          { t: 'I *know *three ways to *scare you.', say: 3.443, s: 3.15, lead: 0.453, beats: [0, 2, 3.5], w: [[0.03, 0.32], [0.32, 0.89], [1.27, 1.8], [1.8, 2.25], [2.25, 2.35], [2.35, 2.77], [2.77, 3.03]], gap: [5, 'scare', 'share', 'stare'] },
          { t: 'I *jump. I *hiss. I *stop.', say: 3.017, s: 4.045, lead: 0.549, beats: [0, 2.5, 5], w: [[0.03, 0.31], [0.31, 0.86], [1.55, 1.87], [1.87, 2.48], [2.96, 3.25], [3.25, 3.86]], gap: [3, 'hiss', 'kiss', 'miss'] },
          { t: 'I *never *say *Boo!', say: 2.235, s: 2.632, lead: 0.951, beats: [0, 1, 2], w: [[0.02, 0.54], [0.71, 1.35], [1.35, 1.92], [2.04, 2.56]], gap: [1, 'never', 'always', 'often'] },
        ],
        q: "What can't I do?", qs: 2.371, a: ['Finish', 'Jump', 'Stop'], key: 2, r: "Right. I can't finish a scare.", rs: 2.99,
      },
      fresh: {
        file: 'case',
        lines: [
          { t: 'I *hid *behind a *stone and *waited for *Nuppi.', say: 3.544, s: 5.289, lead: 0.855, beats: [0, 1.5, 2.5, 4.5, 6.5], w: [[0.03, 0.53], [0.71, 1.4], [1.4, 2.02], [2.02, 2.06], [2.06, 2.85], [3.12, 3.31], [3.31, 3.97], [4.27, 4.57], [4.57, 5.24]], gap: [1, 'hid', 'hit', 'had'] },
          { t: 'I *started to *pop, then I *started to *hiss.', say: 3.598, s: 3.405, lead: 0.461, beats: [0, 1, 3, 4], w: [[0.03, 0.23], [0.23, 0.79], [0.79, 0.91], [0.91, 1.36], [1.77, 2.01], [2.01, 2.11], [2.11, 2.6], [2.6, 2.76], [2.76, 3.24]], gap: [1, 'started', 'stopped', 'stared'] },
          { t: '*Nuppi *looked at me and *said, are you *okay?', say: 3.926, s: 3.2, lead: 0.178, beats: [0, 1, 3, 4], w: [[0.08, 0.57], [0.57, 0.99], [0.99, 1.11], [1.11, 1.44], [1.67, 1.85], [1.85, 2.15], [2.15, 2.33], [2.33, 2.59], [2.59, 3.08]], gap: [1, 'looked', 'locked', 'liked'] },
        ],
        q: 'Did my scare work?', qs: 1.629, a: ['No. Nuppi was worried.', 'Yes. Nuppi ran away.', 'No. Nuppi was asleep.'], key: 2, r: "Nuppi wasn't scared. Nuppi was worried about me.", rs: 3.956,
      },
      deep: {
        file: 'deep',
        lines: [
          { t: 'I had *one good *scare, but I *thought of a *better one.', say: 4.231, s: 4.794, lead: 1.068, beats: [0, 1, 3.5, 5], w: [[0.04, 0.28], [0.28, 0.65], [0.65, 1.21], [1.21, 1.47], [1.47, 2], [2.63, 2.81], [2.81, 2.98], [2.98, 3.5], [3.5, 3.7], [3.7, 3.81], [3.81, 4.3], [4.3, 4.68]], gap: [10, 'better', 'bitter', 'butter'] },
          { t: 'Then I *thought of *another, and the *first one *fell *apart.', say: 4.474, s: 4.11, lead: 0.673, beats: [0, 1, 3, 4.5, 5], w: [[0.03, 0.39], [0.39, 0.53], [0.53, 0.9], [0.9, 1.07], [1.07, 1.62], [2.01, 2.2], [2.2, 2.28], [2.28, 2.69], [2.69, 3.03], [3.19, 3.53], [3.53, 3.98]], gap: [10, 'apart', 'about', 'along'] },
          { t: '*Now I have a *hundred *beginnings and *not one *end.', say: 3.915, s: 5.546, lead: 0.185, beats: [0, 3, 4, 6, 8], w: [[0.05, 0.65], [0.65, 0.93], [0.93, 1.49], [1.66, 1.79], [1.79, 2.35], [2.35, 3.13], [3.42, 3.71], [3.71, 4.22], [4.22, 4.71], [4.97, 5.42]], gap: [5, 'beginnings', 'buildings', 'belongings'] },
        ],
        q: 'What is my real problem?', qs: 2.482, a: ['I keep changing my plan.', 'I have no ideas.', 'I finish too fast.'], key: 1, r: 'I need one scare, from start to finish.', rs: 3.535,
      },
    },
    glimmer: {
      folder: 'glimmer', jp: 'グリマー', hunt: 'hunt-glimmer',
      ask: ['Listen for the echo', 'こだまを さがして'], move: ['Move your lantern', 'ランタンを うごかして、こだまに ちかづこう'],
      end: ['One light is enough', 'ひかりは ひとつで いい'],
      hear: [['b81', 1.5], ['b76', 1.1]],
      start: {
        file: 'starter',
        lines: [
          { t: 'I *have one *little *light.', say: 1.466, s: 1.918, lead: 0.309, beats: [0, 1.5, 2], w: [[0.03, 0.21], [0.21, 0.67], [0.67, 1.11], [1.11, 1.44], [1.44, 1.77]], gap: [4, 'light', 'right', 'night'] },
          { t: 'I *see it *here. I *see it *there.', say: 2.345, s: 3.544, lead: 0.699, beats: [0, 0.5, 3, 4], w: [[0.02, 0.51], [0.51, 0.81], [0.81, 0.93], [0.93, 1.31], [2.04, 2.32], [2.32, 2.61], [2.61, 2.98], [2.98, 3.46]], gap: [7, 'there', 'bear', 'chair'] },
          { t: "I *run and *run, but it's *only *glass.", say: 3.073, s: 3.152, lead: 0.306, beats: [0, 1, 2.5, 3.5], w: [[0.02, 0.16], [0.16, 0.58], [0.58, 0.79], [0.79, 1.2], [1.48, 1.61], [1.61, 1.78], [1.78, 2.27], [2.27, 2.86]], gap: [7, 'glass', 'grass', 'class'] },
        ],
        q: 'What do I run after?', qs: 1.4, a: ['Light in the glass', 'Light in the grass', 'A friend in class'], key: 2, r: 'It was only light in the glass.', rs: 2.365,
      },
      fresh: {
        file: 'case',
        lines: [
          { t: 'I *put my *light on a *stone to *watch it *shine.', say: 2.851, s: 4.254, lead: 0.419, beats: [0, 1, 2.5, 4.5, 5.5], w: [[0.03, 0.29], [0.29, 0.58], [0.58, 0.88], [0.88, 1.47], [1.47, 1.64], [1.64, 1.67], [1.67, 2.33], [2.81, 2.95], [2.95, 3.37], [3.37, 3.53], [3.53, 4.12]], gap: [6, 'stone', 'storm', 'spoon'] },
          { t: 'Then it *danced on the *leaves and the *lake and the *bells.', say: 3.43, s: 4.178, lead: 0.935, beats: [0, 1, 3, 4.5], w: [[0.01, 0.47], [0.47, 0.77], [0.77, 1.28], [1.28, 1.38], [1.38, 1.46], [1.46, 2.01], [2.33, 2.55], [2.55, 2.65], [2.65, 3.05], [3.31, 3.52], [3.52, 3.6], [3.6, 4.11]], gap: [8, 'lake', 'rake', 'wake'] },
          { t: 'I *chased every *one, and I *lost the *first.', say: 3.059, s: 4.064, lead: 0.547, beats: [0, 2, 4, 5], w: [[0.02, 0.32], [0.32, 0.98], [1.15, 1.57], [1.57, 2], [2.49, 2.68], [2.68, 2.82], [2.82, 3.31], [3.31, 3.45], [3.45, 3.95]], gap: [6, 'lost', 'last', 'list'] },
        ],
        q: 'Where is my real light?', qs: 1.529, a: ['Still on the stone', 'Down in the lake', 'Inside the bell'], key: 0, r: "It never moved. It's still on the stone.", rs: 2.786,
      },
      deep: {
        file: 'deep',
        lines: [
          { t: 'Every *puddle *showed me a *light that was *brighter than *mine.', say: 3.267, s: 4.339, lead: 0.55, beats: [0, 1.5, 2.5, 4.5, 5.5], w: [[0.03, 0.4], [0.4, 0.93], [1.22, 1.68], [1.68, 1.87], [1.87, 1.93], [1.93, 2.63], [2.63, 2.83], [2.83, 3.05], [3.05, 3.55], [3.55, 3.73], [3.73, 4.19]], gap: [8, 'brighter', 'lighter', 'tighter'] },
          { t: 'I *followed them *all, and they *all went *out.', say: 2.868, s: 3.335, lead: 0.447, beats: [0, 1, 3, 4], w: [[0.03, 0.27], [0.27, 0.83], [0.83, 1.04], [1.04, 1.46], [1.83, 2], [2, 2.24], [2.24, 2.55], [2.55, 2.85], [2.85, 3.22]], gap: [1, 'followed', 'borrowed', 'swallowed'] },
          { t: 'The *only one that *stayed was the *one I had *forgotten.', say: 3.301, s: 4.088, lead: 0.294, beats: [0, 2, 4, 5.5], w: [[0.03, 0.29], [0.29, 0.8], [0.8, 1.12], [1.12, 1.28], [1.28, 1.81], [2.18, 2.4], [2.4, 2.49], [2.49, 2.93], [2.93, 3.14], [3.14, 3.34], [3.34, 3.99]], gap: [4, 'stayed', 'strayed', 'played'] },
        ],
        q: 'What did I learn?', qs: 1.412, a: ['My own light was enough.', 'The puddles were too deep.', 'Brighter lights stay longer.'], key: 2, r: 'I had the real one all along.', rs: 2.063,
      },
    },
    nibsy: {
      folder: 'nibsy', jp: 'ニブシー', hunt: 'hunt-nibsy',
      ask: ['Listen for odd noises', 'へんな おとを さがして'], move: ['Move your lantern', 'ランタンを うごかして、へんな おとに ちかづこう'],
      end: ['Every sound is home', 'おとが みんな かえってきた'],
      hear: [['plip', 0.8], ['creak', 0.7], ['cough', 1.2], ['plip', 0.5]],
      start: {
        file: 'starter',
        lines: [
          { t: 'I *keep *sounds in my *bag.', say: 3.122, s: 3.043, lead: 0.609, beats: [0, 0.5, 3], w: [[0.03, 0.42], [0.42, 0.76], [0.76, 1.62], [1.87, 2.08], [2.08, 2.33], [2.33, 2.81]], gap: [5, 'bag', 'back', 'bug'] },
          { t: '*Drip goes the *rain. *Tap goes the *door.', say: 3.423, s: 4.056, lead: 0.324, beats: [0, 2, 3.5, 5.5], w: [[0.08, 0.62], [0.81, 1.29], [1.29, 1.39], [1.39, 1.87], [2.31, 2.71], [2.95, 3.4], [3.4, 3.5], [3.5, 3.99]], gap: [3, 'rain', 'lane', 'train'] },
          { t: 'Oh *no! *Now the *rain goes *tap!', say: 3.825, s: 3.54, lead: 0.378, beats: [0, 2, 3, 4.5], w: [[0.03, 0.27], [0.27, 0.73], [1.5, 1.83], [1.83, 2], [2, 2.51], [2.51, 2.94], [2.94, 3.26]], gap: [6, 'tap', 'top', 'cap'] },
        ],
        q: 'What happened to my sounds?', qs: 2.052, a: ['They got mixed up.', 'They got too loud.', 'They ran away.'], key: 2, r: "Yes. They're all mixed up.", rs: 2.654,
      },
      fresh: {
        file: 'case',
        lines: [
          { t: 'I *picked up a *drip, a *creak, and a *tiny little *cough.', say: 3.945, s: 4.54, lead: 0.398, beats: [0, 1.5, 3, 5, 6], w: [[0.03, 0.26], [0.26, 0.67], [0.67, 0.83], [0.83, 1.03], [1.03, 1.53], [1.91, 1.99], [1.99, 2.54], [2.93, 3.13], [3.13, 3.2], [3.2, 3.66], [3.66, 3.89], [3.89, 4.44]], gap: [11, 'cough', 'coffee', 'calf'] },
          { t: 'I *wrote their *names, but the *rain washed them *away.', say: 3.845, s: 4.906, lead: 0.597, beats: [0, 1, 4, 6.5], w: [[0.03, 0.37], [0.37, 0.81], [0.81, 1.09], [1.09, 1.8], [2.25, 2.58], [2.58, 2.72], [2.72, 3.4], [3.62, 4.11], [4.11, 4.3], [4.3, 4.82]], gap: [7, 'washed', 'watched', 'wished'], at: 5 },
          { t: '*Now the *door goes *drip and the *cat goes *creak.', say: 4.001, s: 4.191, lead: 0.162, beats: [0, 1, 2.5, 4.5, 6], w: [[0.04, 0.54], [0.54, 0.65], [0.65, 1.07], [1.07, 1.42], [1.42, 1.93], [2.38, 2.6], [2.6, 2.68], [2.68, 3.08], [3.08, 3.52], [3.52, 4.06]], gap: [2, 'door', 'floor', 'drawer'] },
        ],
        q: 'Which sound does the cat need back?', qs: 2.717, a: ['The cough', 'The drip', 'The creak'], key: 2, r: 'The cat coughs. The door creaks. Of course!', rs: 3.939,
      },
      deep: {
        file: 'deep',
        lines: [
          { t: 'I *borrowed a *laugh from an *old empty *house.', say: 4.154, s: 4.081, lead: 0.49, beats: [0, 1, 3, 5], w: [[0.02, 0.3], [0.3, 0.9], [0.9, 0.96], [0.96, 1.51], [1.83, 2.05], [2.05, 2.16], [2.27, 2.75], [2.86, 3.34], [3.34, 3.97]], gap: [3, 'laugh', 'luck', 'leaf'] },
          { t: 'I *gave it to a *clock, because the *clock looked *lonely.', say: 4.735, s: 5.191, lead: 0.338, beats: [0, 2, 5, 7], w: [[0.03, 0.23], [0.23, 0.54], [0.54, 0.72], [1.01, 1.27], [1.27, 1.32], [1.32, 1.93], [2.66, 3.05], [3.05, 3.15], [3.15, 3.73], [3.99, 4.37], [4.37, 5.12]], gap: [10, 'lonely', 'lovely', 'only'] },
          { t: '*Now the clock *laughs at *midnight, and the *house is *silent.', say: 4.46, s: 4.931, lead: 0.129, beats: [0, 1.5, 3, 5.5, 7], w: [[0.04, 0.41], [0.41, 0.51], [0.51, 0.91], [0.91, 1.47], [1.64, 1.83], [1.83, 2.49], [2.96, 3.16], [3.16, 3.22], [3.22, 3.79], [4.01, 4.15], [4.15, 4.83]], gap: [10, 'silent', 'silver', 'island'] },
        ],
        q: 'Why is the house so quiet now?', qs: 2.926, a: ['I took its laugh.', 'The clock broke it.', 'Everyone is asleep.'], key: 0, r: 'The laugh belongs to the house. I should take it back.', rs: 3.609,
      },
    },
    twiddle: {
      folder: 'twiddle', jp: 'トゥイドル', hunt: 'hunt-twiddle',
      ask: ['Listen for the turning tune', 'ぐるぐる まわる うたを さがして'], move: ['Move your lantern', 'ランタンを うごかして、うたに ちかづこう'],
      end: ['Twiddle picked one!', 'ひとつ えらべた！'],
      hear: [['b72', 0.3], ['b74', 0.3], ['b76', 0.3], ['b74', 0.3], ['b72', 0.9]],
      start: {
        file: 'starter',
        lines: [
          { t: 'I *see *two *roads.', say: 1.574, s: 3.083, lead: 0.623, beats: [0, 1.5, 3], w: [[0.03, 0.41], [0.41, 1.1], [1.37, 2.07], [2.23, 2.99]], gap: [3, 'roads', 'loads', 'toads'] },
          { t: 'I go *left. I come *back.', say: 2.075, s: 2.897, lead: 0.869, beats: [0, 2.5], w: [[0.03, 0.37], [0.37, 0.65], [0.65, 1.28], [1.62, 1.91], [1.91, 2.31], [2.31, 2.82]], gap: [2, 'left', 'lift', 'last'] },
          { t: 'I go *right. I come *back.', say: 2.189, s: 2.283, lead: 0.615, beats: [0, 2], w: [[0.03, 0.23], [0.23, 0.46], [0.46, 0.96], [1.31, 1.47], [1.47, 1.76], [1.76, 2.19]], gap: [2, 'right', 'light', 'white'] },
        ],
        q: 'Where am I now?', qs: 1.547, a: ['At the start', 'On the left', 'On the right'], key: 1, r: "I'm back at the start again!", rs: 1.941,
      },
      fresh: {
        file: 'case',
        lines: [
          { t: 'I *walked down the *crooked road for *one whole *minute.', say: 3.661, s: 4.356, lead: 0.264, beats: [0, 2, 4, 6], w: [[0.02, 0.13], [0.13, 0.85], [0.85, 1.15], [1.15, 1.25], [1.25, 1.66], [1.66, 2.27], [2.27, 2.43], [2.43, 2.91], [3.14, 3.63], [3.78, 4.22]], gap: [1, 'walked', 'worked', 'woke'] },
          { t: 'Then I *thought, maybe the *mossy road is *better.', say: 3.399, s: 3.408, lead: 0.545, beats: [0, 2, 4], w: [[0.03, 0.3], [0.3, 0.44], [0.44, 0.85], [1.06, 1.54], [1.54, 1.62], [1.62, 2.13], [2.13, 2.61], [2.61, 2.88], [2.88, 3.25]], gap: [5, 'mossy', 'messy', 'mousy'] },
          { t: "I've *walked all *night, and I'm *still at the *sign.", say: 3.486, s: 3.235, lead: 0.382, beats: [0, 1, 3, 4], w: [[0.03, 0.31], [0.31, 0.68], [0.68, 0.94], [0.94, 1.38], [1.68, 1.81], [1.81, 1.96], [1.96, 2.38], [2.38, 2.5], [2.5, 2.59], [2.59, 3.12]], gap: [9, 'sign', 'shine', 'sing'] },
        ],
        q: 'Why am I still here?', qs: 1.578, a: ['I keep turning back.', 'The roads are closed.', "I can't read the sign."], key: 2, r: 'I walk and walk, but I always turn back.', rs: 3.598,
      },
      deep: {
        file: 'deep',
        lines: [
          { t: "If I *choose the *left road, I'll *miss what's on the *right.", say: 3.34, s: 4.05, lead: 0.604, beats: [0, 1, 3.5, 5], w: [[0.03, 0.2], [0.2, 0.39], [0.39, 0.92], [0.92, 1.03], [1.03, 1.5], [1.5, 1.94], [2.39, 2.54], [2.54, 2.98], [2.98, 3.23], [3.23, 3.38], [3.38, 3.45], [3.45, 3.93]], gap: [7, 'miss', 'mix', 'mess'] },
          { t: "If I *choose the *right road, I'll *wonder about the *left.", say: 3.648, s: 4.249, lead: 0.676, beats: [0, 1, 3.5, 5], w: [[0.02, 0.23], [0.23, 0.44], [0.44, 1.01], [1.01, 1.1], [1.1, 1.51], [1.51, 2.02], [2.38, 2.6], [2.6, 3.15], [3.15, 3.47], [3.47, 3.55], [3.55, 4.14]], gap: [7, 'wonder', 'wander', 'winter'] },
          { t: "So I *stand here *choosing, and *that's a choice *too.", say: 3.626, s: 5.211, lead: 1.197, beats: [0, 1.5, 4, 6], w: [[0.03, 0.76], [0.76, 0.94], [0.94, 1.52], [1.52, 1.89], [1.89, 2.73], [3.3, 3.55], [3.55, 3.98], [3.98, 4.07], [4.07, 4.65], [4.65, 5.09]], gap: [8, 'choice', 'voice', 'chase'], at: 5 },
        ],
        q: 'What am I really afraid of?', qs: 1.832, a: ['Choosing wrong', 'Walking alone', 'The dark road'], key: 0, r: "I'm not afraid of the road. I'm afraid of being wrong.", rs: 3.495,
      },
    },
  });
})(typeof window !== 'undefined' ? window : globalThis);
