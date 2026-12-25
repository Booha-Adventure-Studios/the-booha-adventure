/* Feed Booha: five songs, one for each room. Ten levels each until the rooms
   are built.

   chords  one per bar: C, Cm, C#, Bdim...
   tune    one line per bar, one word per half beat; a dot is a rest.
           Write a note as its letter, # or b, and octave: F#5, Bb4.
   steps   half beats in a bar: 8, or 6 for a waltz.
   home    the major key rewards ring in (0 = C, 5 = F ...). Popup letters and
           fanfares use it, so a win sounds bright even over a minor tune.
   band    how it is played: see the players in feed-music.js. */
window.FEED_SONGS = [
  {
    name: 'Sweet Tooth in the Woods', home: 5, tempo: 104, steps: 8, band: 'wood',
    chords: 'Dm Dm Bb F Gm Dm A A   F C Gm Dm Bb F A Dm',
    tune: [
      'D5 . F5 . A5 . F5 .',     'E5 F5 E5 D5 . A4 . .',    'Bb4 . D5 . F5 . D5 .',    'C5 D5 C5 A4 . F4 . .',
      'G4 . Bb4 . D5 . G5 .',    'F5 E5 D5 . A4 . D5 .',    'C#5 . E5 . G5 F5 E5 .',   'A5 . . E5 C#5 . . .',
      'C5 . F5 . A5 . C6 .',     'Bb5 A5 G5 . E5 . . .',    'D5 . G5 . Bb5 . A5 .',    'F5 G5 A5 . D5 . . .',
      'D5 . F5 . Bb5 . A5 G5',   'A5 . F5 . C5 . . .',      'E5 . G5 . C#5 . E5 .',    'D5 . . A4 D5 . . .'
    ]
  },
  {
    name: 'Jelly Jars', home: 0, tempo: 126, steps: 8, band: 'rubber',
    chords: 'C Am Dm G C E F G   F Fm C A Dm G C G',
    tune: [
      'G5 . E5 . C5 . E5 G5',    'A5 . E5 . C5 . . .',      'F5 . D5 . A4 . D5 F5',    'G5 . D5 . B4 . . .',
      'G5 . E5 . C6 . G5 E5',    'G#5 . E5 . B4 . . .',     'A5 . F5 . C6 . A5 .',     'B5 A5 G5 F5 D5 . . .',
      'A5 . C6 . A5 . F5 .',     'G#5 . C6 . G#5 . F5 .',   'G5 . E5 . C5 . G5 .',     'A5 . G5 . C#5 . E5 .',
      'F5 E5 D5 . A5 . F5 .',    'D5 . G5 . B5 . G5 .',     'C6 . G5 . E5 . C5 .',     'B4 . D5 . G5 . . .'
    ]
  },
  {
    name: 'The Moth Waltz', home: 0, tempo: 138, steps: 6, band: 'glass',
    chords: 'Am Em F C Dm Am E E   F G C Am Dm Bdim E Am',
    tune: [
      'A5 . E5 . C5 .',   'B5 . G5 . E5 .',   'C6 . A5 . F5 .',   'G5 . . E5 . .',
      'F5 . A5 . D6 .',   'C6 . B5 A5 . .',   'G#5 . B5 . E5 .',  'E5 . . . . .',
      'A5 . C6 . F6 .',   'D6 . B5 . G5 .',   'C6 . G5 . E5 .',   'A5 . . E5 . .',
      'D5 . F5 . A5 .',   'B5 . A5 . F5 .',   'E5 . G#5 . B5 .',  'A5 . . . . .'
    ]
  },
  {
    name: 'Tick, Tock, Drop', home: 10, tempo: 120, steps: 8, band: 'clock',
    chords: 'Gm Gm Eb Eb Cm Gm D D   Bb F Cm Gm Eb Cm D Gm',
    tune: [
      'G4 D5 G4 Bb4 D5 . Bb4 .', 'G4 D5 G4 C5 Bb4 A4 G4 .', 'Eb5 . Bb4 . G4 Bb4 Eb5 .', 'F5 Eb5 D5 . Bb4 . . .',
      'C5 G5 C5 Eb5 G5 . Eb5 .', 'D5 . Bb4 . G4 Bb4 D5 .',  'F#5 . A5 . D5 F#5 A5 .',   'C6 . A5 . F#5 . . .',
      'D5 F5 Bb5 . F5 . D5 .',   'C5 F5 A5 . C6 . A5 .',    'G5 Eb5 C5 . G5 . Eb5 .',   'D5 . G5 . Bb5 . . .',
      'G5 . Bb5 . Eb6 D6 Bb5 .', 'C6 Bb5 G5 . Eb5 . C5 .',  'D5 F#5 A5 C6 . A5 F#5 .',  'G5 . D5 . G4 . . .'
    ]
  },
  {
    name: 'The Midnight Banquet', home: 7, tempo: 138, steps: 8, band: 'feast',
    chords: 'Em Em Am Em B Em F# B   G D G B Em Am B Em',
    tune: [
      'E5 . G5 . B5 . G5 E5',    'F#5 E5 D#5 E5 . B4 . .',  'A5 . C6 . E6 . C6 A5',    'B5 A5 G5 . E5 . . .',
      'D#5 . F#5 . A5 . F#5 .',  'G5 F#5 E5 . B4 . E5 .',   'C#5 . E5 . A#5 . E5 .',   'F#5 . A5 . B5 . . .',
      'D5 G5 B5 . D6 . B5 .',    'A5 F#5 D5 . A5 . F#5 .',  'B5 . G5 . D5 G5 B5 .',    'A5 . F#5 . D#5 . . .',
      'E5 G5 B5 . E6 . D6 B5',   'C6 . A5 . E5 . A5 .',     'B5 A5 F#5 . D#5 . F#5 .', 'E5 . B4 . E5 . . .'
    ]
  }
];
