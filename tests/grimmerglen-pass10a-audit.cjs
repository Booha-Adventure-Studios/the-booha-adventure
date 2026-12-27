// Pass 10A: Grimmerglen is released as a live weekly world through the
// Karasuki entrance, with distinct locked and unlocked portal treatments.
const assert = require('assert');
const fs = require('fs');
const path = require('path');

const root = path.resolve(__dirname, '..');
const karasuki = fs.readFileSync(path.join(root, 'js', 'karasuki.js'), 'utf8');
const unlock = fs.readFileSync(path.join(root, 'js', 'core', 'unlock-system.js'), 'utf8');
const verify = fs.readFileSync(path.join(root, 'verify.sh'), 'utf8');
const doors = fs.readFileSync(path.join(root, 'js', 'karasuki-doors.js'), 'utf8');

assert(karasuki.includes('roomId: "room_14"'), 'Karasuki must retain the Grimmerglen entrance room');
assert(karasuki.includes('href  : "grimmerglen.html?from=karasuki"'), 'Karasuki must route the live entrance into Grimmerglen');
assert(karasuki.includes('function grimmerglenUnlocked()'), 'Karasuki must expose the Grimmerglen gate check');
assert(karasuki.includes('BoohaUnlockSystem.isGrimmerglenUnlocked()'), 'Karasuki must use the shared weekly Grimmerglen unlock API');
assert(/grimmerglen: \{[\s\S]{0,120}room: 'room_14'|grimmerglen: \{[\s\S]{0,400}room_14/.test(doors), 'the Grimmerglen door is drawn in its room');
assert(doors.includes("const awake = d.kind === 'house' || env.unlocked(id);"), 'open and locked doors must look different');
assert(karasuki.includes('function openGrimmerglenPopup()'), 'Grimmerglen must retain its gate popup');
assert(karasuki.includes("openDoor('grimmerglen', grimmerglenUnlocked(), enterGrimmerglen,"), 'the door asks the weekly gate, and Yes uses the one way in');
assert(unlock.includes('function isGrimmerglenUnlocked()'), 'unlock system must retain the Grimmerglen world API');
assert(unlock.includes('return isWeeklyWorldGateOpen();'), 'Grimmerglen must unlock with the same weekly gate as Utsuroba and Muenba');
assert(!unlock.includes('GRIMMERGLEN_BUILD_READY'), 'the released world must not retain a build-only gate');
assert(verify.includes('tests/grimmerglen-pass10a-audit.cjs'), 'verify.sh must run the final Grimmerglen release audit');

console.log('Grimmerglen Pass 10A audit passed: live weekly entrance, a door that looks open or asleep, and its gate are wired.');
