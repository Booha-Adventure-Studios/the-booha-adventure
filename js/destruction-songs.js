/* Booha Destruction: five songs, one for each chapter (later, each room).

   chords  one per bar: C, Cm, C#, Bdim...
   tune    one line per bar, one word per half beat; a dot is a rest.
           Write a note as its letter, # or b, and octave: F#5, Bb4.
   steps   half beats in a bar.
   home    the major key rewards ring in (0 = C, 5 = F ...). Popup letters,
           climbing bells and fanfares use it.
   band    how it is played: see the players in destruction-music.js. */
window.DESTRUCTION_SONGS = [
  {
    name: 'The Midnight Wrecking Crew', home: 3, tempo: 116, steps: 8, band: 'stomp',
    chords: 'Cm Cm Fm Cm Ab Fm G G   Eb Bb Ab Eb Fm Cm G Cm',
    tune: [
      'C5 . . G4 C5 . Eb5 .',    'D5 C5 . G4 . . . .',      'F5 . . C5 F5 . Ab5 .',    'G5 F5 Eb5 . C5 . . .',
      'Eb5 . . C5 Eb5 . Ab5 .',  'G5 F5 . C5 . Ab4 . .',    'B4 . D5 . G5 . F5 D5',    'B4 . G4 . . . . .',
      'G5 . Eb5 . Bb4 . Eb5 G5', 'F5 . D5 . Bb4 . . .',     'Eb5 . C5 . Ab4 . C5 Eb5', 'G5 . . Bb4 Eb5 . . .',
      'Ab5 . F5 . C5 . F5 Ab5',  'G5 . Eb5 . C5 . G4 .',    'B4 C5 D5 . F5 . B4 .',    'C5 . . G4 C5 . . .'
    ]
  },
  {
    name: 'Cracker Barrel Stomp', home: 7, tempo: 128, steps: 8, band: 'jug',
    chords: 'G G C G Em A D D   C G B Em Am D G G',
    tune: [
      'D5 . B4 D5 . G4 B4 .',    'D5 E5 D5 B4 . G4 . .',    'E5 . C5 E5 . G4 C5 .',    'D5 . B4 . G4 . . .',
      'G5 . E5 G5 . B4 E5 .',    'A5 G5 E5 C#5 . A4 . .',   'F#5 . A5 . D5 . F#5 .',   'A5 . F#5 D5 . . . .',
      'E5 . G5 . C6 . G5 E5',    'D5 . G5 . B5 . . .',      'D#5 . F#5 . B5 . A5 F#5', 'G5 . E5 . B4 . . .',
      'C5 E5 A5 . E5 . C5 .',    'D5 F#5 A5 . F#5 . D5 .',  'G5 . D5 B4 . D5 G5 .',    'G5 . . . G4 . . .'
    ]
  },
  {
    name: 'Something in the Greenhouse', home: 5, tempo: 108, steps: 8, band: 'glass',
    chords: 'Dm A Dm Gm Bb F Edim A   F C Bb F Gm Dm A Dm',
    tune: [
      'A5 . F5 . D5 . A4 .',     'C#5 . E5 . A5 . . .',     'F5 . A5 . D6 . A5 F5',    'G5 . . D5 Bb4 . . .',
      'D5 . F5 . Bb5 . F5 D5',   'C5 . F5 . A5 . . .',      'G5 . E5 . Bb4 . E5 .',    'C#5 . . . E5 . A4 .',
      'A5 . C6 . F5 . A5 .',     'G5 . E5 . C5 . . .',      'F5 . D5 . Bb4 . D5 F5',   'A5 . . F5 C5 . . .',
      'Bb5 . G5 . D5 . G5 .',    'A5 . F5 . D5 . F5 .',     'E5 . C#5 . A4 . C#5 E5',  'D5 . . . D6 . . .'
    ]
  },
  {
    name: 'Clockwork Tumble', home: 0, tempo: 134, steps: 8, band: 'clock',
    chords: 'Am Am F E Am Dm B E   C G F C Dm Am E Am',
    tune: [
      'A4 C5 E5 C5 A5 . E5 .',   'A4 C5 E5 C5 B4 A4 . .',   'F4 A4 C5 A4 F5 . C5 .',   'E5 . G#5 . B5 . . .',
      'C6 . A5 . E5 . C5 .',     'D5 F5 A5 F5 D6 . A5 .',   'B4 D#5 F#5 D#5 B5 . . .', 'G#5 E5 B4 . E5 . . .',
      'E5 G5 C6 G5 E5 . C5 .',   'D5 G5 B5 G5 D5 . B4 .',   'C5 F5 A5 F5 C5 . A4 .',   'G5 . E5 . C5 . . .',
      'F5 . D5 . A5 . F5 .',     'E5 . C5 . A5 . E5 .',     'G#5 B5 E5 . B4 . G#4 .',  'A4 . E5 . A5 . . .'
    ]
  },
  {
    name: 'The Last Tower Standing', home: 8, tempo: 142, steps: 8, band: 'feast',
    chords: 'Fm Fm Db C Fm Bbm G C   Ab Eb Fm Db Bbm Fm C Fm',
    tune: [
      'F5 . C5 F5 Ab5 . F5 .',   'C6 . Ab5 . F5 . C5 .',    'Db5 . F5 . Ab5 . F5 Db5', 'E5 . G5 . C6 . . .',
      'Ab5 . F5 Ab5 C6 . Ab5 .', 'Bb5 . F5 . Db5 . F5 .',   'B5 . G5 . D5 . G5 B5',    'C6 . . G5 E5 . . .',
      'C6 . Ab5 . Eb5 . Ab5 C6', 'Bb5 . G5 . Eb5 . . .',    'Ab5 . F5 . C5 . F5 Ab5',  'F5 . Db5 . Ab4 . . .',
      'Db6 . Bb5 . F5 . Bb5 .',  'C6 . Ab5 . F5 . Ab5 .',   'G5 . E5 . C5 E5 G5 .',    'F5 . . C5 F5 . . .'
    ]
  }
];
