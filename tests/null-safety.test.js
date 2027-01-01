'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createInteractiveEnv } = require('./helpers/interactive-env');

test('text() ignores null block entries without throwing', () => {
  const env = createInteractiveEnv();
  assert.doesNotThrow(() => env.SessionCard.text({ blocks: [null] }));
  assert.doesNotThrow(() => env.SessionCard.text({ blocks: [undefined] }));
  assert.doesNotThrow(() =>
    env.SessionCard.text({ blocks: [null, { type: 'banner', title: 'Hi', state: 'you' }] }),
  );
  assert.doesNotThrow(() => env.SessionCard.text({ blocks: [] }));
  assert.doesNotThrow(() => env.SessionCard.text({}));
  assert.doesNotThrow(() => env.SessionCard.text(null));
  assert.doesNotThrow(() => env.SessionCard.text(undefined));
});

test('text() does not render literal undefined for missing step.title', () => {
  const env = createInteractiveEnv();
  const out = env.SessionCard.text({ blocks: [{ type: 'step', state: 'you' }] });
  assert.ok(out.indexOf('undefined') === -1, 'output should not contain undefined');
  assert.ok(out.indexOf('null') === -1, 'output should not contain null');
});

test('text() does not render literal undefined for missing note.text', () => {
  const env = createInteractiveEnv();
  const out = env.SessionCard.text({ blocks: [{ type: 'note', state: 'stop' }] });
  assert.ok(out.indexOf('undefined') === -1, 'output should not contain undefined');
  assert.ok(out.indexOf('null') === -1, 'output should not contain null');
});

test('text() renders valid specs unchanged', () => {
  const env = createInteractiveEnv();
  const out = env.SessionCard.text({
    blocks: [
      { type: 'banner', title: 'Deploy', state: 'you', sub: 'main → prod' },
      { type: 'step', title: 'Run migration', state: 'you' },
      { type: 'note', text: 'Check the logs', state: 'stop' },
    ],
  });
  assert.ok(out.includes('🟠 Deploy'), 'should contain banner title');
  assert.ok(out.includes('main → prod'), 'should contain banner sub');
  assert.ok(out.includes('🟠 Run migration'), 'should contain step title');
  assert.ok(out.includes('🔴 Check the logs'), 'should contain note text');
});

test('render() ignores null block entries without throwing', () => {
  const env = createInteractiveEnv();
  assert.doesNotThrow(() => env.SessionCard.render(env.target, { blocks: [null] }));
  assert.doesNotThrow(() => env.SessionCard.render(env.target, { blocks: [undefined] }));
  assert.doesNotThrow(() => env.SessionCard.render(env.target, { blocks: [] }));
  assert.doesNotThrow(() => env.SessionCard.render(env.target, {}));
});

test('render() ignores null tiles without throwing', () => {
  const env = createInteractiveEnv();
  assert.doesNotThrow(() =>
    env.SessionCard.render(env.target, { blocks: [{ type: 'tiles', tiles: [null] }] }),
  );
  assert.doesNotThrow(() =>
    env.SessionCard.render(env.target, {
      blocks: [{ type: 'tiles', tiles: [null, { label: 'A', value: 'a', state: 'done' }] }],
    }),
  );
});

test('render() ignores null lane items without throwing', () => {
  const env = createInteractiveEnv();
  assert.doesNotThrow(() =>
    env.SessionCard.render(env.target, {
      blocks: [{ type: 'lanes', lanes: [{ state: 'you', items: [null] }] }],
    }),
  );
  assert.doesNotThrow(() =>
    env.SessionCard.render(env.target, {
      blocks: [{ type: 'lanes', lanes: [{ state: 'you', items: [null, { text: 'real item' }] }] }],
    }),
  );
});

test('render() ignores null chips without throwing', () => {
  const env = createInteractiveEnv();
  assert.doesNotThrow(() =>
    env.SessionCard.render(env.target, { blocks: [{ type: 'chips', chips: [null] }] }),
  );
  assert.doesNotThrow(() =>
    env.SessionCard.render(env.target, {
      blocks: [{ type: 'chips', chips: [null, { text: 'real chip', state: 'done' }] }],
    }),
  );
});

test('render() ignores null entries across block types without throwing', () => {
  const env = createInteractiveEnv();
  const specs = [
    { blocks: [{ type: 'rows', rows: [null] }] },
    { blocks: [{ type: 'checks', rows: [null] }] },
    { blocks: [{ type: 'proof', rows: [null] }] },
    { blocks: [{ type: 'env', envs: [null] }] },
    { blocks: [{ type: 'diff', files: [null] }] },
    { blocks: [{ type: 'risk', items: [null] }] },
    { blocks: [{ type: 'track', stages: [null] }] },
    { blocks: [{ type: 'decide', options: [null] }] },
    { blocks: [{ type: 'ask', questions: [null] }] },
    { blocks: [{ type: 'rank', items: [null] }] },
    { blocks: [{ type: 'park', items: [null] }] },
  ];
  for (const spec of specs) {
    assert.doesNotThrow(() => env.SessionCard.render(env.target, spec));
  }
});

test('render() valid specs still produce interactive controls', () => {
  const env = createInteractiveEnv();
  const html = env.renderHtml({
    interactive: true,
    blocks: [{ type: 'decide', title: 'Choose', options: ['A', 'B'] }],
  });
  assert.ok(html.includes('sc-tile'), 'should render answer tiles');
});
