/* ============================================================
   Family Room room content (data only)
   family-room-rooms.js

   Each built room's anchors, changes (anomalies) and Pataskala spawn
   points, moved out of family-room.js so the game logic stays inside its
   line budget. family-room.js reads window.FamilyRoomRooms.
   ============================================================ */
(function () {
  'use strict';

  const CHANOMA_ROOM_ANCHORS = Object.freeze({
    tableLeft: Object.freeze({ u: .23, v: .48, radius: .09, scale: .94, region: 'middle-left' }),
    tableCenter: Object.freeze({ u: .35, v: .49, radius: .1, scale: 1, region: 'middle-center' }),
    tableRight: Object.freeze({ u: .45, v: .49, radius: .1, scale: .96, region: 'middle-right' }),
    shojiLeft: Object.freeze({ u: .36, v: .25, radius: .11, scale: .94, region: 'upper-left' }),
    shojiCenter: Object.freeze({ u: .54, v: .25, radius: .11, scale: 1, region: 'upper-center' }),
    shojiRight: Object.freeze({ u: .7, v: .25, radius: .12, scale: .98, region: 'upper-right' }),
    alcove: Object.freeze({ u: .23, v: .24, radius: .12, scale: 1, region: 'upper-left' }),
    futonFar: Object.freeze({ u: .74, v: .37, radius: .15, scale: .96, region: 'middle-right' }),
    futonNear: Object.freeze({ u: .74, v: .55, radius: .18, scale: 1.08, region: 'lower-right' }),
    tatamiFar: Object.freeze({ u: .55, v: .61, radius: .14, scale: .9, region: 'middle-center' }),
    tatamiNear: Object.freeze({ u: .55, v: .7, radius: .16, scale: 1.05, region: 'lower-center' }),
  });

  const CHANOMA_ANOMALY_ANCHORS = Object.freeze({
    bowl: ['tableRight', 'tableCenter'],
    cup: ['tableLeft', 'tableCenter', 'tableRight'],
    eyes: ['shojiLeft', 'shojiCenter', 'shojiRight'],
    shadow: ['shojiLeft', 'shojiCenter', 'shojiRight'],
    talisman: ['alcove'],
    lantern: ['alcove'],
    futon: ['futonFar', 'futonNear'],
    seams: ['tatamiFar', 'tatamiNear'],
    teapot: ['tableLeft', 'tableCenter'],
    crescent: ['shojiLeft', 'shojiCenter', 'shojiRight'],
  });
  const CHANOMA_PATASKALA_SPAWN_ANCHORS = Object.freeze([
    Object.freeze({ id: 'rear-shoji', u: .52, v: .22, region: 'upper-center' }),
    Object.freeze({ id: 'rear-right', u: .75, v: .31, region: 'upper-right' }),
    Object.freeze({ id: 'left-alcove', u: .23, v: .28, region: 'upper-left' }),
    Object.freeze({ id: 'far-doorway', u: .58, v: .38, region: 'middle-center' }),
  ]);

  const CHANOMA_ANOMALIES = [
    { id: 'bowl', target: [.74, .51, .09], artSize: .09, en: "The bowl wasn't there before.", jp: 'おわんが なかった。', labelEn: 'BOWL', labelJp: 'おわん', kind: 'added' },
    { id: 'cup', target: [.35, .49, .1], artSize: .075, en: 'There is one cup too many.', jp: 'コップが ひとつ おおい。', labelEn: 'CUP', labelJp: 'コップ', kind: 'duplicated' },
    { id: 'eyes', target: [.73, .25, .12], artSize: .08, en: 'Something is watching from the shoji.', jp: 'しょうじから だれかが みている。', labelEn: 'SHOJI', labelJp: 'しょうじ', kind: 'watching' },
    { id: 'shadow', target: [.68, .23, .18], artSize: .25, en: 'The shadow behind the shoji moved.', jp: 'しょうじの かげが うごいた。', labelEn: 'SHOJI SHADOW', labelJp: 'しょうじの かげ', kind: 'state' },
    { id: 'talisman', target: [.23, .23, .12], artSize: .09, en: 'A paper charm was not there before.', jp: 'おふだが なかった。', labelEn: 'PAPER CHARM', labelJp: 'おふだ', kind: 'added' },
    { id: 'lantern', target: [.23, .31, .12], artSize: .075, en: 'The lantern flame is looking the wrong way.', jp: 'あんどんの ほのおが ちがう。', labelEn: 'LANTERN', labelJp: 'あんどん', kind: 'state' },
    { id: 'futon', target: [.76, .37, .16], artSize: .2, en: 'The futon is facing the room.', jp: 'ふとんが へやを むいている。', labelEn: 'FUTON', labelJp: 'ふとん', kind: 'moved' },
    { id: 'seams', target: [.55, .68, .16], artSize: .06, en: 'One tatami seam has disappeared.', jp: 'たたみの めが ひとつ きえた。', labelEn: 'TATAMI SEAM', labelJp: 'たたみの め', kind: 'missing' },
    { id: 'teapot', target: [.29, .44, .12], artSize: .095, en: 'The teapot has turned toward you.', jp: 'きゅうすが こちらを むいた。', labelEn: 'TEAPOT', labelJp: 'きゅうす', kind: 'moved' },
    { id: 'crescent', target: [.77, .30, .1], artSize: .08, en: 'A small moon is inside the room.', jp: 'へやの なかに つきが ある。', labelEn: 'MOON', labelJp: 'つき', kind: 'added' },
  ];

  const GENKAN_ROOM_ANCHORS = Object.freeze({
    cabinetTop: Object.freeze({ u: .27, v: .41, radius: .11, scale: .95, region: 'upper-left' }),
    cabinetFace: Object.freeze({ u: .27, v: .55, radius: .12, scale: 1, region: 'middle-left' }),
    shoes: Object.freeze({ u: .35, v: .69, radius: .12, scale: .96, region: 'lower-left' }),
    tileLeft: Object.freeze({ u: .39, v: .61, radius: .13, scale: .94, region: 'middle-left' }),
    tileCenter: Object.freeze({ u: .53, v: .62, radius: .14, scale: 1, region: 'middle-center' }),
    tileRight: Object.freeze({ u: .68, v: .61, radius: .14, scale: .98, region: 'middle-right' }),
    threshold: Object.freeze({ u: .53, v: .8, radius: .1, scale: .92, region: 'lower-center' }),
    doorLeft: Object.freeze({ u: .4, v: .39, radius: .12, scale: .94, region: 'upper-left' }),
    doorOpen: Object.freeze({ u: .63, v: .4, radius: .15, scale: 1, region: 'upper-center' }),
    doorRight: Object.freeze({ u: .74, v: .43, radius: .14, scale: .98, region: 'upper-right' }),
    coatHook: Object.freeze({ u: .74, v: .33, radius: .12, scale: .9, region: 'upper-right' }),
  });

  const GENKAN_ANOMALY_ANCHORS = Object.freeze({
    shoes_extra: ['shoes', 'tileLeft'],
    umbrella_floor: ['tileRight', 'tileCenter'],
    door_shadow: ['doorOpen', 'doorRight'],
    coat_turn: ['coatHook'],
    threshold_talisman: ['threshold'],
    wet_footprints: ['tileCenter', 'threshold'],
  });

  const GENKAN_PATASKALA_SPAWN_ANCHORS = Object.freeze([
    Object.freeze({ id: 'open-front-door', u: .63, v: .38, region: 'upper-center' }),
    Object.freeze({ id: 'door-right', u: .74, v: .43, region: 'upper-right' }),
    Object.freeze({ id: 'cabinet-shadow', u: .27, v: .48, region: 'middle-left' }),
    Object.freeze({ id: 'threshold-edge', u: .53, v: .78, region: 'lower-center' }),
  ]);

  const GENKAN_ANOMALIES = [
    { id: 'shoes_extra', assetId: 'genkan_shoes_extra', target: [.35, .69, .12], artSize: .15, en: 'There is another pair of shoes.', jp: 'くつが もう ひとそろい ある。', labelEn: 'EXTRA SHOES', labelJp: 'もうひとそろいの くつ', kind: 'added' },
    { id: 'umbrella_floor', assetId: 'genkan_umbrella_floor', target: [.68, .61, .14], artSize: .18, en: 'An umbrella is lying where nobody left it.', jp: 'だれも おいていない かさが おちている。', labelEn: 'FLOOR UMBRELLA', labelJp: 'ゆかの かさ', kind: 'added' },
    { id: 'door_shadow', assetId: 'genkan_door_shadow', target: [.63, .4, .15], artSize: .2, en: 'A shadow is standing outside the open door.', jp: 'あいた ドアの そとに かげが たっている。', labelEn: 'DOOR SHADOW', labelJp: 'ドアの かげ', kind: 'watching' },
    { id: 'coat_turn', assetId: 'genkan_coat_turn', target: [.74, .33, .12], artSize: .17, en: 'The hanging cloth is facing the wrong way.', jp: 'かかっている ぬのが ちがう ほうを むいている。', labelEn: 'COAT HOOK', labelJp: 'コートかけ', kind: 'state' },
    { id: 'threshold_talisman', assetId: 'genkan_threshold_talisman', target: [.53, .8, .1], artSize: .11, en: 'A paper charm has appeared on the threshold.', jp: 'しきいに おふだが あらわれた。', labelEn: 'THRESHOLD CHARM', labelJp: 'しきいの おふだ', kind: 'added' },
    { id: 'wet_footprints', assetId: 'genkan_wet_footprints', target: [.53, .7, .14], artSize: .17, en: 'Wet footprints lead in from the garden.', jp: 'ぬれた あしあとが にわから つづいている。', labelEn: 'WET FOOTPRINTS', labelJp: 'ぬれた あしあと', kind: 'state' },
  ];

  const CASE_CONTENT = Object.freeze({
    chanoma: Object.freeze({ base: 'assets/family-room/living_base.webp', roomAnchors: CHANOMA_ROOM_ANCHORS, anomalyAnchors: CHANOMA_ANOMALY_ANCHORS, pataskalaSpawnAnchors: CHANOMA_PATASKALA_SPAWN_ANCHORS, anomalies: CHANOMA_ANOMALIES }),
    genkan: Object.freeze({ base: 'assets/family-room/genkan_base.webp', roomAnchors: GENKAN_ROOM_ANCHORS, anomalyAnchors: GENKAN_ANOMALY_ANCHORS, pataskalaSpawnAnchors: GENKAN_PATASKALA_SPAWN_ANCHORS, anomalies: GENKAN_ANOMALIES }),
  });

  // Reciprocal doorways in room-normalized coordinates. Arrivals sit clear of
  // the trigger so returning through the same door is always intentional.
  const HOUSE_DOORS = Object.freeze({
    genkan: Object.freeze({ to: 'chanoma', point: [.5, .78], arrival: [.5, .53], label: 'CHANOMA / ちゃのま' }),
    chanoma: Object.freeze({ to: 'genkan', point: [.5, .86], arrival: [.5, .68], label: 'GENKAN / げんかん' }),
  });

  // The opening mystery unfolds through repeat visits. Each clue uses its
  // original authored positions and remains visible after investigation.
  const HOUSE_EVIDENCE = Object.freeze([
    Object.freeze({ id: 'wet-tracks', room: 'genkan', anomaly: 'wet_footprints',
      hint: 'Something came in from outside. / そとから なにかが はいってきた。',
      en: 'Fresh wet footprints lead in from the garden. Someone came inside.',
      jp: 'ぬれた あしあとが にわから つづいている。だれかが はいってきた。' }),
    Object.freeze({ id: 'extra-cup', room: 'chanoma', anomaly: 'cup',
      hint: 'Follow the trail into the Chanoma. / あしあとを おって ちゃのまへ。',
      en: 'An extra cup sits at the table. Was somebody waiting for a visitor?',
      jp: 'コップが ひとつ おおい。だれかを まっていたのかな？' }),
    Object.freeze({ id: 'new-shoes', room: 'genkan', anomaly: 'shoes_extra',
      hint: 'Did something change in the Genkan? / げんかんで なにかが かわった？',
      en: 'Another pair of shoes has appeared since you were here. Someone is still inside.',
      jp: 'さっきは なかった くつが ある。まだ だれかが いる。' }),
    Object.freeze({ id: 'paper-charm', room: 'chanoma', anomaly: 'talisman',
      hint: 'Look around the lantern in the Chanoma. / ちゃのまの あかりの まわりを しらべよう。',
      en: 'A paper charm has appeared beside the lantern. The family may have been trying to keep something away.',
      jp: 'あかりの そばに おふだが ある。かぞくは なにかを ふせごうと していたのかも。' }),
  ]);

  // These apparitions use the room's original transparency overlays. They are
  // independent of scored abnormalities and become eligible as evidence grows.
  const HOUSE_HAUNTINGS = Object.freeze([
    Object.freeze({ id: 'watcher', assetId: 'genkan_door_shadow', afterEvidence: 0, artSize: .58,
      rooms: Object.freeze({ genkan: [[.61, .35]] }) }),
    Object.freeze({ id: 'eyes', assetId: 'eyes', afterEvidence: 0, artSize: .27,
      rooms: Object.freeze({ chanoma: [[.36, .23], [.54, .23], [.72, .23]] }) }),
    Object.freeze({ id: 'follower', assetId: 'shadow', afterEvidence: 2, artSize: .34,
      rooms: Object.freeze({ genkan: [[.25, .48], [.77, .52], [.72, .72]], chanoma: [[.24, .35], [.76, .42], [.7, .69]] }) }),
  ]);

  window.FamilyRoomRooms = Object.freeze({
    HOUSE_HAUNTINGS,
    HOUSE_EVIDENCE,
    HOUSE_DOORS,
    CHANOMA_ROOM_ANCHORS, CHANOMA_ANOMALY_ANCHORS, CHANOMA_PATASKALA_SPAWN_ANCHORS, CHANOMA_ANOMALIES,
    GENKAN_ROOM_ANCHORS, GENKAN_ANOMALY_ANCHORS, GENKAN_PATASKALA_SPAWN_ANCHORS, GENKAN_ANOMALIES,
    CASE_CONTENT,
  });
})();
