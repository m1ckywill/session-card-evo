'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createRendererEnv } = require('./helpers/renderer-env');
const {
  htmlIncludes,
  htmlExcludes,
  valueEquals,
  countMatches,
  headerLoad,
} = require('./helpers/assert-html');
const { allDone } = require('./fixtures');

test('header renders title, project, about, state word and load when a title is set', () => {
  const env = createRendererEnv();
  const html = env.renderHtml({
    title: '**Session**',
    project: 'repo <1>',
    about: 'About **this**',
    blocks: [{ type: 'banner', state: 'you' }, { type: 'meta', text: 'body' }],
  });

  htmlIncludes(html, '<div class="sc-hd you"><span class="sc-dot"></span><span class="sc-st">Your turn</span><span class="sc-tt"><b>Session</b></span><span class="sc-proj">repo &lt;1&gt;</span><span class="sc-hm">Nothing needs you</span></div>');
  htmlIncludes(html, '<div class="sc-ab">About <b>this</b></div>');
  htmlIncludes(html, '<div class="sc-body"><div class="sc-meta">body</div></div>');
});

test('a header without a banner has no state word or load', () => {
  const env = createRendererEnv();
  const html = env.renderHtml({ title: 'No banner', blocks: [{ type: 'meta', text: 'body' }] });

  htmlIncludes(html, '<div class="sc-hd idle"><span class="sc-dot"></span><span class="sc-tt">No banner</span></div>');
  htmlIncludes(html, '<div class="sc-body"><div class="sc-meta">body</div></div>');
  htmlExcludes(html, 'sc-st');
  htmlExcludes(html, 'sc-st2');
  htmlExcludes(html, 'sc-hm');
});

test('without a title there is no header, body wrapper or about/project', () => {
  const env = createRendererEnv();
  const html = env.renderHtml({
    about: 'ignored-about',
    project: 'ignored-project',
    blocks: [{ type: 'meta', text: 'body' }],
  });

  htmlExcludes(html, 'sc-tt');
  htmlExcludes(html, 'sc-ab');
  htmlExcludes(html, 'sc-proj');
  htmlExcludes(html, 'sc-body');
  htmlExcludes(html, 'ignored');
  htmlIncludes(html, '<div class="sc-meta">body</div>');
});

test('without a title a banner renders in the body', () => {
  const env = createRendererEnv();
  const html = env.renderHtml({ blocks: [{ type: 'banner', state: 'you' }] });

  htmlIncludes(html, '<div class="sc-hd you"><span class="sc-dot"></span><span class="sc-st">Your turn</span><span class="sc-hm">Nothing needs you</span></div>');
  htmlExcludes(html, 'sc-tt');
  htmlExcludes(html, 'sc-body');
});

test('hoists the first banner into the header and removes only that banner from the body', () => {
  const env = createRendererEnv();
  const html = env.renderHtml({
    title: 'Session',
    blocks: [
      { type: 'banner', state: 'you', title: 'review', sub: 'Custom **load**' },
      { type: 'meta', text: 'body' },
      { type: 'banner', state: 'stop', title: 'Second banner' },
    ],
  });

  htmlIncludes(html, '<div class="sc-hd you"><span class="sc-dot"></span><span class="sc-st">Your turn</span><span class="sc-st2">· review</span><span class="sc-tt">Session</span><span class="sc-hm">Custom <b>load</b></span></div>');
  htmlIncludes(html, '<div class="sc-body"><div class="sc-meta">body</div>');
  htmlIncludes(html, '<div class="sc-hd stop"><span class="sc-dot"></span><span class="sc-st">Blocked</span><span class="sc-st2">· Second banner</span>');
  valueEquals(countMatches(html, /<div class="sc-hd /g), 2, html, 'header + remaining banner count');
  valueEquals(countMatches(html, /Custom <b>load<\/b>/g), 1, html, 'first banner appearance count');
});

test('a card with a title and only one banner has no body wrapper', () => {
  const env = createRendererEnv();
  const html = env.renderHtml({ title: 'Only banner', blocks: [{ type: 'banner', state: 'done' }] });

  htmlIncludes(html, '<div class="sc-hd done"><span class="sc-dot"></span><span class="sc-st">All done</span><span class="sc-tt">Only banner</span><span class="sc-hm">Nothing needs you</span></div>');
  htmlExcludes(html, 'sc-body');
});

test('derives banner state from the first banner and the card blocks', () => {
  const env = createRendererEnv();
  const cases = [
    ['given you, no other blocks', [{ type: 'banner', state: 'you' }], 'you'],
    ['given done, no open blocks', [{ type: 'banner', state: 'done' }], 'done'],
    ['given done with park makes it you', [{ type: 'banner', state: 'done' }, { type: 'park', items: [{ text: 'x' }] }], 'you'],
    ['given done with step makes it you', [{ type: 'banner', state: 'done' }, { type: 'step', title: 'x' }], 'you'],
    ['given done with cmd makes it you', [{ type: 'banner', state: 'done' }, { type: 'cmd', cmd: 'ls' }], 'you'],
    ['given done with decide makes it you', [{ type: 'banner', state: 'done' }, { type: 'decide', title: 'x', options: ['a'] }], 'you'],
    ['given done with lanes you makes it you', [{ type: 'banner', state: 'done' }, { type: 'lanes', lanes: [{ state: 'you', items: ['a'] }] }], 'you'],
    ['given done with lanes stop makes it stop', [{ type: 'banner', state: 'done' }, { type: 'lanes', lanes: [{ state: 'stop', items: ['a'] }] }], 'stop'],
    ['given done with lanes next makes it next', [{ type: 'banner', state: 'done' }, { type: 'lanes', lanes: [{ state: 'next', items: ['a'] }] }], 'next'],
    ['given done with non-empty lanes idle makes it next', [{ type: 'banner', state: 'done' }, { type: 'lanes', lanes: [{ state: 'idle', items: ['a'] }] }], 'next'],
    ['given done with empty lanes idle stays done', [{ type: 'banner', state: 'done' }, { type: 'lanes', lanes: [{ state: 'idle', items: [] }] }], 'done'],
    ['given done with empty lanes you stays done', [{ type: 'banner', state: 'done' }, { type: 'lanes', lanes: [{ state: 'you', items: [] }] }], 'done'],
    ['given done with lanes stop and next makes it stop', [{ type: 'banner', state: 'done' }, { type: 'lanes', lanes: [{ state: 'stop', items: ['a'] }, { state: 'next', items: ['b'] }] }], 'stop'],
    ['given done with rows you makes it you', [{ type: 'banner', state: 'done' }, { type: 'rows', rows: [{ state: 'you', text: 'a' }] }], 'you'],
    ['given done with rows stop makes it stop', [{ type: 'banner', state: 'done' }, { type: 'rows', rows: [{ state: 'stop', text: 'a' }] }], 'stop'],
    ['given done with rows next makes it next', [{ type: 'banner', state: 'done' }, { type: 'rows', rows: [{ state: 'next', text: 'a' }] }], 'next'],
    ['given done with rows idle stays done', [{ type: 'banner', state: 'done' }, { type: 'rows', rows: [{ state: 'idle', text: 'a' }] }], 'done'],
    ['you beats stop', [{ type: 'banner', state: 'done' }, { type: 'lanes', lanes: [{ state: 'you', items: ['a'] }, { state: 'stop', items: ['b'] }] }], 'you'],
    ['you beats a given next', [{ type: 'banner', state: 'next' }, { type: 'lanes', lanes: [{ state: 'you', items: ['a'] }] }], 'you'],
    ['missing banner state defaults to you', [{ type: 'banner' }], 'you'],
    ['invalid banner state defaults to you', [{ type: 'banner', state: 'bogus' }], 'you'],
    ['actions do not affect derivation', [{ type: 'banner', state: 'done' }, { type: 'actions', buttons: [{ label: 'Go', primary: true }] }], 'done'],
  ];

  cases.forEach(([label, blocks, expected], index) => {
    const html = env.renderHtml({ title: 'T', blocks }, { id: `derive-${index}` });
    htmlIncludes(html, `<div class="sc-hd ${expected}">`, `${label}: header state`);
  });
});

test('body banner without a header derives its state the same way', () => {
  const env = createRendererEnv();
  const html = env.renderHtml({
    blocks: [{ type: 'banner', state: 'done' }, { type: 'park', items: [{ text: 'Open' }] }],
  });

  htmlIncludes(html, '<div class="sc-hd you"><span class="sc-dot"></span><span class="sc-st">Your turn</span>');
  htmlExcludes(html, 'All done');
});

test('allDone fixture: park forces the rendered banner to you while text still shows done', () => {
  const env = createRendererEnv();
  const html = env.renderHtml(allDone);

  htmlIncludes(html, '<div class="sc-hd you"><span class="sc-dot"></span><span class="sc-st">Your turn</span>');
  htmlIncludes(html, '<span class="sc-hm">Nothing needs you. Safe to close this session.</span>');
  htmlExcludes(html, 'All done');
  assert.equal(env.SessionCard.text(allDone), '🟢 All done: Nothing needs you. Safe to close this session.');
});

test('renders fixed state words with no suffix', () => {
  const env = createRendererEnv();
  const cases = [
    ['you', 'Your turn'],
    ['stop', 'Blocked'],
    ['next', "Claude's on it"],
    ['done', 'All done'],
    ['idle', 'Paused'],
  ];

  for (const [state, word] of cases) {
    const html = env.renderHtml({ blocks: [{ type: 'banner', state }] }, { id: `word-${state}` });
    htmlIncludes(html, `<div class="sc-hd ${state}"><span class="sc-dot"></span><span class="sc-st">${word}</span>`, `${state} banner`);
    htmlExcludes(html, 'sc-st2', `${state} banner`);
  }
});

test('keeps custom banner titles as a quieter suffix after the state word', () => {
  const env = createRendererEnv();
  const plain = env.renderHtml({ blocks: [{ type: 'banner', state: 'you', title: 'review' }] });
  htmlIncludes(plain, '<span class="sc-st">Your turn</span><span class="sc-st2">· review</span>');

  const marked = env.renderHtml({ blocks: [{ type: 'banner', state: 'you', title: '**review** <now>' }] });
  htmlIncludes(marked, '<span class="sc-st2">· <b>review</b> &lt;now&gt;</span>');
});

test('supports the Answered and All done alternatives for done', () => {
  const env = createRendererEnv();

  const answered = env.renderHtml({ blocks: [{ type: 'banner', state: 'done', title: 'Answered' }] });
  htmlIncludes(answered, '<span class="sc-st">Answered</span>');
  htmlExcludes(answered, 'sc-st2');

  const allDoneWord = env.renderHtml({ blocks: [{ type: 'banner', state: 'done', title: 'All done' }] });
  htmlIncludes(allDoneWord, '<span class="sc-st">All done</span>');
  htmlExcludes(allDoneWord, 'sc-st2');

  const custom = env.renderHtml({ blocks: [{ type: 'banner', state: 'done', title: 'Finished' }] });
  htmlIncludes(custom, '<span class="sc-st">All done</span><span class="sc-st2">· Finished</span>');

  const firstWord = env.renderHtml({ blocks: [{ type: 'banner', state: 'you', title: 'Your turn' }] });
  htmlIncludes(firstWord, '<span class="sc-st">Your turn</span>');
  htmlExcludes(firstWord, 'sc-st2');
});

test('calculates the right-hand load from what is on the user', () => {
  const env = createRendererEnv();
  const cases = [
    ['nothing counted', [], 'Nothing needs you'],
    ['a string lane item has unknown cost', [{ type: 'lanes', lanes: [{ state: 'you', items: ['Try it'] }] }], '1 thing'],
    ['two lane items with costs', [{ type: 'lanes', lanes: [{ state: 'you', items: [{ text: 'a', cost: '2 min' }, { text: 'b', cost: '1 min' }] }] }], '2 things · about 3 min'],
    ['a lane item with no cost makes the total open-ended', [{ type: 'lanes', lanes: [{ state: 'you', items: [{ text: 'a', cost: '3 min' }, { text: 'b' }] }] }], '2 things · about 3+ min'],
    ['a zero cost does not add minutes', [{ type: 'lanes', lanes: [{ state: 'you', items: [{ text: 'a', cost: '0' }] }] }], '1 thing'],
    ['a non-numeric cost does not add minutes', [{ type: 'lanes', lanes: [{ state: 'you', items: [{ text: 'a', cost: '2 min' }, { text: 'b', cost: 'soon' }] }] }], '2 things · about 2+ min'],
    ['non-you lanes are ignored', [{ type: 'lanes', lanes: [{ state: 'done', items: [{ text: 'a', cost: '2 min' }] }, { state: 'next', items: ['b'] }, { state: 'stop', items: ['c'] }] }], 'Nothing needs you'],
    ['empty you lanes are ignored', [{ type: 'lanes', lanes: [{ state: 'you', items: [] }] }], 'Nothing needs you'],
    ['you rows count and use their costs', [{ type: 'rows', rows: [{ state: 'you', text: 'a', cost: '5 min' }, { state: 'you', text: 'b', cost: '10 min' }, { state: 'stop', text: 'c', cost: '1 min' }] }], '2 things · about 15 min'],
    ['ask counts questions', [{ type: 'ask', questions: [{ text: 'a' }, { text: 'b' }] }], '2 things'],
    ['ask prefers questions over items', [{ type: 'ask', questions: [{ text: 'a' }], items: [{ text: 'b' }, { text: 'c' }] }], '1 thing'],
    ['ask falls back to items', [{ type: 'ask', items: [{ text: 'a' }, { text: 'b' }] }], '2 things'],
    ['park counts items', [{ type: 'park', items: [{ text: 'a' }, { text: 'b' }] }], '2 things'],
    ['decide, reply and approve each count once', [{ type: 'decide', title: 'a', options: ['x'] }, { type: 'reply', title: 'b' }, { type: 'approve', title: 'c' }], '3 things'],
    ['rank and step have an open-ended total', [{ type: 'rank', items: ['a'] }, { type: 'step', title: 'b', cost: '2 min' }], '2 things · about 2+ min'],
    ['cmd counts once with its cost', [{ type: 'cmd', cmd: 'ls', cost: '3 min' }], '1 thing · about 3 min'],
    ['actions primary with nothing else says go', [{ type: 'actions', buttons: [{ label: 'Go', primary: true }] }], '1 thing · say go'],
    ['actions without a primary says nothing needs you', [{ type: 'actions', buttons: [{ label: 'Go' }] }], 'Nothing needs you'],
    ['actions primary does not replace a real item', [{ type: 'actions', buttons: [{ label: 'Go', primary: true }] }, { type: 'lanes', lanes: [{ state: 'you', items: [{ text: 'a', cost: '2 min' }] }] }], '1 thing · about 2 min'],
  ];

  cases.forEach(([label, blocks, expected], index) => {
    const html = env.renderHtml({
      title: 'Load',
      blocks: [{ type: 'banner', state: 'you' }, ...blocks],
    }, { id: `load-${index}` });
    valueEquals(headerLoad(html), expected, html, label);
  });
});

test('explicit banner sub overrides load and supports markdown', () => {
  const env = createRendererEnv();
  const html = env.renderHtml({
    title: 'Load',
    blocks: [{ type: 'banner', state: 'you', sub: '**Custom** load' }],
  });

  valueEquals(headerLoad(html), '<b>Custom</b> load', html, 'explicit banner sub');
});

test('body banner falls back to the calculated load', () => {
  const env = createRendererEnv();
  const html = env.renderHtml({
    blocks: [
      { type: 'banner', state: 'you' },
      { type: 'lanes', lanes: [{ state: 'you', items: [{ text: 'a', cost: '2 min' }] }] },
    ],
  });

  htmlIncludes(html, '<span class="sc-hm">1 thing · about 2 min</span>');
});
