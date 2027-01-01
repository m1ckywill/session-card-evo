'use strict';

// Release regression tests for the 3.2.0 interactive release.
//
// These tests guard the guarantees that the v3 default card stays byte-identical
// regardless of the interactive guard, that interactive controls are gated on the
// strict `spec.interactive === true`, and that park defaults / local step tick
// state never leak into composed replies sent through the public `sendPrompt`
// seam.

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createInteractiveEnv } = require('./helpers/interactive-env');
const {
  assertNoControls,
  htmlExcludes,
} = require('./helpers/assert-html');
const { sendButton } = require('./helpers/card-queries');

const baseSpec = {
  title: 'Release regression',
  blocks: [
    { type: 'cmd', cmd: 'npm test' },
    { type: 'lanes', lanes: [{ state: 'you', items: ['Ship it'] }] },
  ],
};

// Every value that is not strictly `true` must render exact v3 read-only output.
const GUARD_OFF_VALUES = [undefined, false, 0, 1, 'true', 'false', null, {}, [], new Boolean(true)];

function specWith(guard) {
  return guard === undefined ? { ...baseSpec } : { ...baseSpec, interactive: guard };
}

// AC #4: default information-only v3 output is byte-identical for every
// non-strictly-true interactive guard value (omitted / false / 0 / 1 / 'true' / null / object / array).
test('default v3 output is byte-identical for every non-true interactive guard', () => {
  const baseline = createInteractiveEnv().renderHtml(baseSpec);
  for (const guard of GUARD_OFF_VALUES) {
    const html = createInteractiveEnv().renderHtml(specWith(guard));
    assert.equal(
      html,
      baseline,
      `guard ${String(guard)}: output must be byte-identical to the v3 baseline`,
    );
    assertNoControls(html);
  }
});

// AC #5: interactive controls (cmd copy buttons, row/action send buttons) appear
// only under the strict spec.interactive === true guard.
test('interactive controls appear only under spec.interactive === true', () => {
  const interactiveHtml = createInteractiveEnv().renderHtml({ ...baseSpec, interactive: true });
  assert.ok(
    interactiveHtml.includes('data-copy="npm test"'),
    'interactive cmd copy button missing',
  );

  for (const guard of GUARD_OFF_VALUES) {
    const html = createInteractiveEnv().renderHtml(specWith(guard));
    // No copy buttons, no send-text buttons, and no form controls of any kind.
    htmlExcludes(html, 'data-copy');
    htmlExcludes(html, 'data-p');
    assertNoControls(html);
  }
});

// AC #6: park defaults are never auto-sent into a composed reply. Rendering a park
// card must not produce a composed reply (sendPrompt stays empty) until the user
// explicitly sends.
test('park defaults are never auto-sent into a composed reply', () => {
  const env = createInteractiveEnv();
  env.render({
    interactive: true,
    blocks: [{ type: 'park', items: [{ q: 'CI', text: 'Fix CI' }] }],
  });
  assert.equal(
    env.sendPromptCalls.length,
    0,
    'rendering a park card must not auto-send its defaults',
  );
});

// AC #6: local step checkbox tick state never appears in composed replies. A
// non-report step checklist stays local to the card and is not sent.
test('local step checkbox ticks never appear in composed replies', () => {
  const env = createInteractiveEnv();
  const root = env.render({
    interactive: true,
    blocks: [
      { type: 'step', title: 'Local checks', checks: ['One', 'Two'] },
      { type: 'reply', title: 'Notes', q: 'Notes' },
    ],
  });

  const box = root.querySelector('input[type=checkbox]');
  assert.ok(box, 'local step checkbox missing');
  env.click(box);
  assert.equal(box.checked, true, 'local step checkbox should tick');

  env.input(root.querySelector('textarea.sc-in'), 'Ready');
  env.click(sendButton(root));

  assert.deepEqual(env.sendPromptCalls, [['My answers:\n- Notes: Ready\n']]);
  assert.ok(
    env.sendPromptCalls.every((call) => !/One|Two/.test(String(call[0]))),
    'local step tick state must not leak into the composed reply',
  );
});

// AC #7: answer tiles compose into the preview but never auto-send; the only way a
// message reaches the host is the public sendPrompt seam, once per send click, and
// no plugin-only message-box or clipboard API is used in the flow.
test('answer tiles compose but never auto-send; only sendPrompt delivers messages', () => {
  const env = createInteractiveEnv();
  const root = env.render({
    interactive: true,
    blocks: [{ type: 'decide', title: 'Choose path', q: 'Path', options: ['A', { label: 'B', rec: true }] }],
  });

  const tiles = root.querySelectorAll('.sc-tile');
  assert.ok(tiles.length >= 2, 'answer tiles should render');
  const tileA = tiles[0];

  // Choosing a tile composes into the preview but does not send.
  env.click(tileA);
  assert.equal(env.sendPromptCalls.length, 0, 'selecting an answer tile must not auto-send');

  // Only the public sendPrompt seam delivers the composed message, once per send click.
  const send = sendButton(root);
  assert.ok(send, 'send footer button missing');
  env.click(send);
  assert.equal(env.sendPromptCalls.length, 1, 'exactly one send through sendPrompt');
  const sent = String(env.sendPromptCalls[0][0]);
  assert.ok(sent.endsWith('\n'), 'composed message ends with a trailing newline');
  assert.ok(sent.includes('- Path: A'), 'chosen tile is included in the composed message');

  // No plugin-only message-box or clipboard surface is used in the send flow.
  assert.equal(env.document.execCommandCalls.length, 0);
  assert.equal(env.clipboardCalls.length, 0);
});
