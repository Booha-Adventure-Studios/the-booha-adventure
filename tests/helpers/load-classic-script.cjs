'use strict';

const fs = require('node:fs');
const vm = require('node:vm');

// Load the CommonJS branch of a classic browser script independently of
// any parent package.json. Keep its values in the test's realm for assertions.
module.exports = function loadClassicScript(filename) {
  const module = { exports: {} };
  const run = vm.compileFunction(fs.readFileSync(filename, 'utf8'), ['module'], { filename });
  run(module);
  return module.exports;
};
