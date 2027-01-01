'use strict';

const assert = require('node:assert/strict');

function dumpHtml(html) {
  return `\n--- rendered HTML ---\n${html}`;
}

function htmlIncludes(html, expected, label = 'rendered HTML') {
  assert.ok(html.includes(expected), `${label} should include:\n  ${expected}${dumpHtml(html)}`);
}

function htmlExcludes(html, unexpected, label = 'rendered HTML') {
  assert.ok(!html.includes(unexpected), `${label} should not include:\n  ${unexpected}${dumpHtml(html)}`);
}

function htmlMatch(html, pattern, label = 'rendered HTML') {
  assert.match(html, pattern, `${label} should match ${pattern}${dumpHtml(html)}`);
}

function htmlNotMatch(html, pattern, label = 'rendered HTML') {
  assert.doesNotMatch(html, pattern, `${label} should not match ${pattern}${dumpHtml(html)}`);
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
      `${label} should include ${JSON.stringify(part)} after index ${position}${dumpHtml(html)}`,
    );
    position = index + part.length;
  }
}

module.exports = {
  htmlIncludes,
  htmlExcludes,
  htmlMatch,
  assertNoControls,
  assertOrder,
};
