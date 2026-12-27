#!/usr/bin/env node
'use strict';

// Pass 23E: show the landing burst before any checkpoint or tree popup opens.
const assert = require('assert');
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const maze = fs.readFileSync(path.join(root, 'maze.html'), 'utf8');
const sw = fs.readFileSync(path.join(root, 'sw.js'), 'utf8');

assert(maze.includes('const ARRIVAL_POPUP_DELAY_MS = 650;'), 'arrival celebration must have a visible hold');
assert(maze.includes('function queueArrivalPopup(openPopup)'), 'arrivals must use one shared popup queue');
assert(maze.includes("setTravelLock(true);\n  MUSIC.sound('land');\n  window.setTimeout(()=>{"), 'input must stay locked during the arrival hold');
assert(maze.includes('setTravelLock(false);\n    openPopup();'), 'the popup must open only after the arrival hold');

// The opening lands Booha beside the This Week lantern; the student opens the card.
const landing = maze.slice(maze.indexOf('function endOpening(){'), maze.indexOf('\n}\n', maze.indexOf('function endOpening(){')));
assert(landing.includes('addGhostFlightBurst(ghostIX,ghostIY,20);'), 'the opening must end with a landing burst');
assert(!landing.includes('showPopupAtCP'), 'the opening must not cover the Maze with a card');

const normal = maze.indexOf('addGhostFlightBurst(ghostIX,ghostIY,20);\n        queueArrivalPopup(()=>{');
assert(normal >= 0, 'normal arrivals must burst before their popup callback');

assert(/pages:\s*'booha-pages-2026-\d+'/.test(sw), 'service-worker page cache must declare a year-scoped numeric version');
assert(/assets:\s*'booha-assets-2026-\d+'/.test(sw), 'service-worker asset cache must include the current canonical target asset bump');

console.log('Maze 23E arrival audit passed: landing bursts are visible before popups open.');
