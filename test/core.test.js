const assert = require('node:assert/strict');
const core = require('../core');

assert.equal(core.slugify('Lab Notes 2026'), 'lab-notes-2026');
const files = core.initialFiles('qa', 'QA');
assert.ok(files['projects/qa/manifest.json']);
assert.equal(core.parseManifest(files['projects/qa/manifest.json']).title, 'QA');
assert.ok(!core.stripReviews('Keep.\n<!-- NORDIC_REVIEW PI -->\nDrop.\n<!-- /NORDIC_REVIEW -->').includes('Drop.'));
assert.equal(core.cacheKey('10.1000/abc'), '10.1000_abc');
assert.equal(core.buildJobPayload({ slug: 'qa', draft: 'x', format: 'tex' }).type, 'publish');
assert.equal(core.isConfidential({ confidential: true }), true);
assert.equal(core.moduleActive({ modules: { search: { active: true } } }, 'search'), true);
assert.equal(core.resultFileName('j1', 'tex'), 'result-j1.tex');
console.log('Nordic CLI core tests: 8 assertions OK');
