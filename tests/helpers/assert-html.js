'use strict';

const assert = require('node:assert/strict');

function show(html) {
  return `\n--- rendered HTML ---\n${html}`;
}

function htmlIncludes(html, expected, label = 'rendered HTML') {
  assert.ok(html.includes(expected), `${label} should include:\n  ${expected}${show(html)}`);
}

function htmlExcludes(html, unexpected, label = 'rendered HTML') {
  assert.ok(!html.includes(unexpected), `${label} should not include:\n  ${unexpected}${show(html)}`);
}

function htmlMatch(html, pattern, label = 'rendered HTML') {
  assert.match(html, pattern, `${label} should match ${pattern}${show(html)}`);
}

function htmlNotMatch(html, pattern, label = 'rendered HTML') {
  assert.doesNotMatch(html, pattern, `${label} should not match ${pattern}${show(html)}`);
}

function valueEquals(actual, expected, html, label = 'value') {
  assert.equal(actual, expected, `${label} should be ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}${show(html)}`);
}

function countMatches(html, pattern, label = 'rendered HTML') {
  const flags = pattern.flags.includes('g') ? pattern.flags : `${pattern.flags}g`;
  const matches = html.match(new RegExp(pattern.source, flags));
  return matches ? matches.length : 0;
}

function headerLoad(html) {
  const match = html.match(/<span class="sc-hm">([\s\S]*?)<\/span>/);
  return match ? match[1] : null;
}

// Every v3 default card is information-only: no buttons, inputs or form controls are emitted.
const CONTROL_TAG = /<(?:button|input|textarea|select|option|label|form)\b/i;

function assertNoControls(html, label = 'rendered HTML') {
  htmlNotMatch(html, CONTROL_TAG, label);
}

function assertOrder(html, parts, label = 'rendered HTML') {
  let position = 0;
  for (const part of parts) {
    const index = html.indexOf(part, position);
    assert.ok(
      index !== -1,
      `${label} should include ${JSON.stringify(part)} after index ${position}${show(html)}`,
    );
    position = index + part.length;
  }
}

module.exports = {
  htmlIncludes,
  htmlExcludes,
  htmlMatch,
  htmlNotMatch,
  valueEquals,
  countMatches,
  headerLoad,
  assertNoControls,
  assertOrder,
};
