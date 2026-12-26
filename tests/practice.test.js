// Unit test for practice mode's address check: node tests/practice.test.js
const { isPracticeUrl } = require('../practice.js');
let bad = 0;
const check = (name, cond) => { if (!cond) bad++; console.log((cond ? 'PASS ' : 'FAIL ') + name); };
check('localhost with the flag', isPracticeUrl('localhost', '?practice=1') === true);
check('127.0.0.1 with other parts in the address', isPracticeUrl('127.0.0.1', '?a=b&practice=1') === true);
check('the live site ignores the flag', isPracticeUrl('dungeons-and-dragons-edd42.web.app', '?practice=1') === false);
check('a lookalike host ignores the flag', isPracticeUrl('localhost.evil.com', '?practice=1') === false);
check('practice=0 is off', isPracticeUrl('localhost', '?practice=0') === false);
check('no flag is off', isPracticeUrl('localhost', '') === false);
console.log(`\n${6 - bad} passed, ${bad} failed`);
process.exit(bad ? 1 : 0);
