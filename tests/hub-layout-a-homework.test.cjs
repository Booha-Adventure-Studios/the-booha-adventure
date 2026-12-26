#!/usr/bin/env node
'use strict';

// Forest Hub: Homework is a paper notebook on the Hub, with the count of items
// left to copy (see homework-count-badge.test.cjs).
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { readFamily } = require('./lib/source-family.cjs');

const root = path.join(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');
const index = readFamily('index.html');
const css = read('theme/hub-forest.css');
const verify = read('verify.sh');

const rule = css.slice(css.indexOf('\n.hubHomeworkBtn {'), css.indexOf('}', css.indexOf('\n.hubHomeworkBtn {')));
assert.match(rule, /background-color: #f4ecd8;/, 'cream paper');
assert.match(rule, /rgba\(190,60,60,\.55\)/, 'red margin line');
assert.match(rule, /repeating-linear-gradient\(180deg/, 'ruled lines');
assert.match(rule, /min-height: 118px;/);
const button = index.match(/<button id="hubHomeworkBtn"[\s\S]*?<\/button>/)[0];
assert.match(button, /<span id="hubHomeworkCount" class="hubHomeworkCount" hidden><\/span>/, 'the count starts hidden');
assert.match(button, /Homework <span>しゅくだい<\/span>/, 'bilingual label');
assert.match(index, /hubHomeworkBtn\.addEventListener\('click', \(\) => \{\s*openHomeworkList\(\);/, 'it opens the list');

console.log('hub homework notebook: ok');
