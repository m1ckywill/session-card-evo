'use strict';

const assert = require('node:assert/strict');
const { createInteractiveEnv } = require('./interactive-env');
const { assertNoControls, htmlExcludes } = require('./assert-html');

const OMITTED = Symbol('omitted');

const GUARD_OFF_VARIANTS = [
  ['omitted', OMITTED],
  ['false', false],
  ['0', 0],
  ['1', 1],
  ['string "true"', 'true'],
  ['string "false"', 'false'],
  ['null', null],
  ['object', {}],
  ['array', []],
  ['true Boolean object', new Boolean(true)],
];

// Every non-strictly-true interactive value must render exact v3 read-only output.
function assertGuardOffVariants({ spec, baseline, variants = GUARD_OFF_VARIANTS, excludes = [] }) {
  for (const [label, value] of variants) {
    const candidate = value === OMITTED ? { ...spec } : { ...spec, interactive: value };
    const html = createInteractiveEnv().renderHtml(candidate);
    assert.equal(html, baseline, `${label}: output should match v3 baseline exactly`);
    assertNoControls(html, `${label}: rendered HTML`);
    for (const needle of excludes) {
      htmlExcludes(html, needle, `${label}: rendered HTML`);
    }
  }
}

module.exports = { OMITTED, GUARD_OFF_VARIANTS, assertGuardOffVariants };
