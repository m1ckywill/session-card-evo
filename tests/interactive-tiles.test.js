'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createInteractiveEnv } = require('./helpers/interactive-env');
const {
  htmlIncludes,
  htmlExcludes,
} = require('./helpers/assert-html');
const { assertGuardOffVariants } = require('./helpers/guard-cases');
const { previewOf, sendButton } = require('./helpers/card-queries');

function tileBlocks() {
  return [
    { type: 'decide', title: 'Choose path', q: 'Path', options: ['A', { label: 'B', rec: true }] },
    { type: 'ask', questions: [{ q: 'Deploy?', text: 'Deploy now?' }] },
    { type: 'approve', title: 'Approve release?', q: 'Approval' },
  ];
}

test('answer tiles render for decide, ask and approve blocks only when interactive is on', () => {
  const env = createInteractiveEnv();
  const html = env.renderHtml({ interactive: true, blocks: tileBlocks() });

  // decide tiles: one per option, rec pill carried over
  htmlIncludes(html, '<div class="sc-tile" data-value="A">A</div>');
  htmlIncludes(html, '<div class="sc-tile" data-value="B">B <span class="sc-pill you">Recommended</span></div>');
  // ask tiles: one per default choice, scoped to the question row
  htmlIncludes(html, '<div class="sc-tiles" data-qid="');
  htmlIncludes(html, '<div class="sc-tile" data-value="yes">Yes</div>');
  htmlIncludes(html, '<div class="sc-tile" data-value="no">No</div>');
  htmlIncludes(html, '<div class="sc-tile" data-value="later">Later</div>');
  // approve tiles
  htmlIncludes(html, '<div class="sc-tile" data-value="approved">Approve</div>');
  htmlIncludes(html, '<div class="sc-tile" data-value="approved with a change">With a tweak</div>');
  htmlIncludes(html, '<div class="sc-tile" data-value="rejected">No</div>');

  // reply, rank and park must not get answer tiles
  const otherHtml = env.renderHtml({
    interactive: true,
    blocks: [
      { type: 'reply', title: 'Notes', q: 'Notes' },
      { type: 'rank', title: 'Order', q: 'Order', items: ['a', 'b'] },
      { type: 'park', items: [{ text: 'idea' }] },
    ],
  });
  htmlExcludes(otherHtml, 'sc-tile');
  htmlExcludes(otherHtml, 'sc-tiles');
});

test('selecting a decide tile chooses it and composes into the preview without sending', () => {
  const env = createInteractiveEnv();
  const root = env.render({
    interactive: true,
    blocks: [{ type: 'decide', title: 'Choose path', q: 'Path', options: ['A', { label: 'B', rec: true }] }],
  });

  const tiles = root.querySelectorAll('.sc-tile');
  const tileA = tiles[0]; // data-value="A"
  const tileB = tiles[1]; // data-value="B", recommended and pre-selected

  assert.equal(env.sendPromptCalls.length, 0);
  assert.equal(previewOf(root).split('\n')[1], '- Path: B (as you suggested)');

  env.click(tileA);
  assert.ok(tileA.classList.contains('chosen'), 'tile A should be chosen');
  assert.ok(!tileB.classList.contains('chosen'), 'tile B should no longer be chosen');
  assert.equal(root.querySelector('input[value="A"]').checked, true);
  assert.equal(root.querySelector('input[value="B"]').checked, false);
  assert.equal(previewOf(root).split('\n')[1], '- Path: A');
  assert.equal(env.sendPromptCalls.length, 0, 'selecting a tile must not auto-send');

  env.click(sendButton(root));
  assert.deepEqual(env.sendPromptCalls, [['My answers:\n- Path: A\n']]);
});

test('clicking the chosen decide tile again toggles it off', () => {
  const env = createInteractiveEnv();
  const root = env.render({
    interactive: true,
    blocks: [{
      type: 'decide', title: 'Choose path', q: 'Path', required: false,
      options: ['A', { label: 'B', rec: true }],
    }],
  });

  const tileA = root.querySelectorAll('.sc-tile')[0]; // data-value="A"

  env.click(tileA);
  assert.ok(tileA.classList.contains('chosen'));
  assert.equal(previewOf(root).split('\n')[1], '- Path: A');

  env.click(tileA);
  assert.ok(!tileA.classList.contains('chosen'), 'second click should toggle the tile off');
  assert.equal(root.querySelector('input[value="A"]').checked, false);
  assert.equal(root.querySelector('input[value="B"]').checked, false);
  assert.equal(previewOf(root).split('\n')[1], '- Path: skipped');
  assert.equal(env.sendPromptCalls.length, 0, 'toggling off must not auto-send');

  env.click(sendButton(root));
  assert.deepEqual(env.sendPromptCalls, [['My answers:\n- Path: skipped\n']]);
});

test('selecting an ask tile composes into the message and can be toggled off', () => {
  const env = createInteractiveEnv();
  const root = env.render({
    interactive: true,
    blocks: [{ type: 'ask', questions: [{ q: 'Deploy?', text: 'Deploy now?' }] }],
  });

  const tileYes = root.querySelector('.sc-tiles[data-qid] .sc-tile[data-value="yes"]');

  assert.equal(env.sendPromptCalls.length, 0);
  assert.equal(previewOf(root).split('\n')[1], '- Deploy?: skipped');

  env.click(tileYes);
  assert.ok(tileYes.classList.contains('chosen'));
  assert.equal(root.querySelector('input[value="yes"]').checked, true);
  assert.equal(previewOf(root).split('\n')[1], '- Deploy?: yes');
  assert.equal(env.sendPromptCalls.length, 0);

  // same tile again toggles it off
  env.click(tileYes);
  assert.ok(!tileYes.classList.contains('chosen'));
  assert.equal(root.querySelector('input[value="yes"]').checked, false);
  assert.equal(previewOf(root).split('\n')[1], '- Deploy?: skipped');

  env.click(sendButton(root));
  assert.deepEqual(env.sendPromptCalls, [['My answers:\n- Deploy?: skipped\n']]);
});

test('selecting an approve tile composes into the message via sendPrompt', () => {
  const env = createInteractiveEnv();
  const root = env.render({
    interactive: true,
    blocks: [{ type: 'approve', title: 'Approve release?', q: 'Approval' }],
  });

  const tileReject = root.querySelector('.sc-tile[data-value="rejected"]');
  const tileChange = root.querySelector('.sc-tile[data-value="approved with a change"]');

  assert.equal(env.sendPromptCalls.length, 0);

  env.click(tileReject);
  assert.ok(tileReject.classList.contains('chosen'));
  assert.equal(previewOf(root).split('\n')[1], '- Approval: rejected');
  assert.equal(env.sendPromptCalls.length, 0);

  env.click(sendButton(root));
  assert.deepEqual(env.sendPromptCalls, [['My answers:\n- Approval: rejected\n']]);

  // 'with a change' is only sendable once the tweak text is supplied
  env.click(tileChange);
  assert.equal(previewOf(root).split('\n')[1], '- Approval: approved with a change');
  env.click(sendButton(root));
  assert.equal(env.sendPromptCalls.length, 1, 'with-a-change without tweak text is not sent');
  assert.equal(root.querySelector('.sc-err').textContent, 'Say what to change.');
});

test('no tiles when interactive is off or the guard is absent — exact v3 output', () => {
  const blocks = tileBlocks();
  const baseline = createInteractiveEnv().renderHtml({ blocks });

  // missing / false / non-boolean interactive values all keep exact v3 markup and no tiles
  assertGuardOffVariants({
    spec: { blocks },
    baseline,
    excludes: ['sc-tile', 'sc-tiles', 'data-chosen', 'sc-form'],
  });

  // explicitly interactive:false also excludes tiles
  const off = createInteractiveEnv().renderHtml({ interactive: false, blocks });
  assert.equal(off, baseline);
  htmlExcludes(off, 'sc-tile');
  htmlExcludes(off, 'sc-tiles');
});
