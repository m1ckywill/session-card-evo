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

module.exports = {
  htmlIncludes,
  htmlExcludes,
  htmlMatch,
  htmlNotMatch,
  valueEquals,
  countMatches,
  headerLoad,
};
