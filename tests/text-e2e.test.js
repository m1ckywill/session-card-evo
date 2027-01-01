'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createRendererEnv } = require('./helpers/renderer-env');
const {
  htmlIncludes,
  htmlExcludes,
  htmlNotMatch,
  valueEquals,
  countMatches,
  assertNoControls,
  assertOrder,
} = require('./helpers/assert-html');
const {
  yourTurn,
  waitingOnGo,
  blocked,
  backFromBreak,
  shipCheck,
  readyForReview,
  questions,
  reportAndReorder,
  allDone,
  quickAnswer,
  longListsFold,
} = require('./fixtures');

// --- Plain-text fallback: SessionCard.text(spec) ---

test('text maps banner states to markers and default state words', () => {
  const env = createRendererEnv();
  const cases = [
    [{ type: 'banner' }, '🟠 Your turn'],
    [{ type: 'banner', state: 'bogus' }, '🟠 Your turn'],
    [{ type: 'banner', state: null }, '🟠 Your turn'],
    [{ type: 'banner', state: 'you' }, '🟠 Your turn'],
    [{ type: 'banner', state: 'done' }, '🟢 All done'],
    [{ type: 'banner', state: 'next' }, "🔵 Claude's on it"],
    [{ type: 'banner', state: 'stop' }, '🔴 Blocked'],
    [{ type: 'banner', state: 'idle' }, '⚪ Paused'],
  ];

  for (const [block, expected] of cases) {
    assert.equal(env.SessionCard.text({ blocks: [block] }), expected, JSON.stringify(block));
  }
});

test('text banner uses custom titles, subtitles and leaves raw text unprocessed', () => {
  const env = createRendererEnv();
  const cases = [
    [{ type: 'banner', state: 'done', title: 'Answered' }, '🟢 Answered'],
    [{ type: 'banner', state: 'you', title: 'review' }, '🟠 review'],
    [{ type: 'banner', state: 'you', title: '', sub: 'still shown' }, '🟠 Your turn: still shown'],
    [
      { type: 'banner', state: 'you', title: 'review', sub: '**bold** <tag> & "q"' },
      '🟠 review: **bold** <tag> & "q"',
    ],
    [{ type: 'banner', state: 'stop', sub: '' }, '🔴 Blocked'],
    [{ type: 'banner', state: 'next', sub: 'Line' }, "🔵 Claude's on it: Line"],
  ];

  for (const [block, expected] of cases) {
    assert.equal(env.SessionCard.text({ blocks: [block] }), expected, JSON.stringify(block));
  }
});

test('text keeps multiple blocks in order and ignores spec-level metadata', () => {
  const env = createRendererEnv();
  const spec = {
    title: 'Spec title',
    project: 'project',
    about: 'about',
    summary: 'summary',
    blocks: [
      { type: 'banner', state: 'you', sub: 'first' },
      { type: 'note', text: 'between' },
      { type: 'banner', state: 'done', title: 'Answered' },
    ],
  };

  const output = env.SessionCard.text(spec);
  assert.equal(output, '🟠 Your turn: first\n🔴 between\n🟢 Answered');
  assert.equal(output.endsWith('\n'), false);
});

test('text renders lanes with per-state markers, lead/text joining and idle defaults', () => {
  const env = createRendererEnv();
  const spec = {
    blocks: [
      {
        type: 'lanes',
        lanes: [
          { state: 'done', items: ['done a', 'done b'] },
          {
            state: 'you',
            items: [
              'try it',
              { lead: 'Decide:', text: 'which one' },
              { lead: 'Lead only' },
              { text: 'Text only' },
            ],
          },
          { state: 'next', items: ['ship it'] },
          { state: 'stop', items: ['blocked'] },
          { state: 'idle', items: ['waiting'] },
          { state: 'bogus', items: ['fallback idle'] },
          { items: ['missing state'] },
          { state: 'you', items: [] },
          { state: 'you' },
        ],
      },
      { type: 'lanes', lanes: [] },
    ],
  };

  assert.equal(
    env.SessionCard.text(spec),
    [
      '🟢 done a',
      '🟢 done b',
      '🟠 try it',
      '🟠 Decide: which one',
      '🟠 Lead only',
      '🟠 Text only',
      '🔵 ship it',
      '🔴 blocked',
      '⚪ waiting',
      '⚪ fallback idle',
      '⚪ missing state',
    ].join('\n'),
  );
});

test('text lanes are never folded and accept wrapped lane/item shapes', () => {
  const env = createRendererEnv();
  const spec = {
    blocks: [
      { type: 'lanes', lanes: { state: 'you', items: ['one', 'two', 'three', 'four', 'five'] } },
      { type: 'lanes', lanes: { state: 'next', items: 'go' } },
    ],
  };

  assert.equal(
    env.SessionCard.text(spec),
    ['🟠 one', '🟠 two', '🟠 three', '🟠 four', '🟠 five', '🔵 go'].join('\n'),
  );
});

test('text renders step always orange and notes with state markers and raw text', () => {
  const env = createRendererEnv();
  const spec = {
    blocks: [
      { type: 'step', title: 'Try the phone', state: 'done', cost: '2 min', checks: ['ignored'] },
      { type: 'step', state: 'stop', title: '**Bold** & <tag>' },
      { type: 'note', text: 'Raw **markdown** <tag>' },
      { type: 'note', state: 'bogus', text: 'bad state' },
      { type: 'note', state: 'you', text: 'on you' },
      { type: 'note', state: 'next', text: 'on next' },
      { type: 'note', state: 'idle', text: 'idle' },
      { type: 'note', state: 'done', text: 'done' },
    ],
  };

  assert.equal(
    env.SessionCard.text(spec),
    [
      '🟠 Try the phone',
      '🟠 **Bold** & <tag>',
      '🔴 Raw **markdown** <tag>',
      '🔴 bad state',
      '🟠 on you',
      '🔵 on next',
      '⚪ idle',
      '🟢 done',
    ].join('\n'),
  );
});

test('text ignores unsupported, interactive and legacy blocks', () => {
  const env = createRendererEnv();
  const unsupported = [
    { type: 'back', ago: '1m', doing: 'a', last: 'b', now: 'c' },
    { type: 'track', stages: [{ label: 'a', state: 'done' }] },
    { type: 'tiles', tiles: [{ label: 'a', value: 1 }] },
    { type: 'rows', rows: [{ state: 'you', text: 'a' }] },
    { type: 'win', text: 'a' },
    { type: 'exit', text: 'a' },
    { type: 'skip', text: 'a' },
    { type: 'later', text: 'a' },
    { type: 'fold', summary: 'a', items: ['a'] },
    { type: 'chips', chips: [{ text: 'a' }] },
    { type: 'meta', text: 'a' },
    { type: 'cmd', cmd: 'ls' },
    { type: 'git', branch: 'main' },
    { type: 'pr', number: 1, title: 'a' },
    { type: 'checks', rows: [{ state: 'done', name: 'a' }] },
    { type: 'proof', rows: [{ grade: 'tested', text: 'a' }] },
    { type: 'env', envs: [{ name: 'a' }] },
    { type: 'diff', files: [{ path: 'a', add: 1, del: 0 }] },
    { type: 'risk', items: ['a'] },
    { type: 'actions', buttons: [{ label: 'Go', primary: true }] },
    { type: 'decide', title: 'a', options: ['a'] },
    { type: 'ask', questions: [{ text: 'a' }] },
    { type: 'reply', title: 'a' },
    { type: 'approve', title: 'a' },
    { type: 'rank', items: ['a'] },
    { type: 'park', items: [{ text: 'a' }] },
    { type: 'unknown' },
    { type: 'bogus', text: 'ignored' },
  ];

  assert.equal(env.SessionCard.text({ blocks: unsupported }), '');

  assert.equal(
    env.SessionCard.text({
      blocks: [
        { type: 'meta', text: 'ignored' },
        { type: 'note', text: 'kept' },
        { type: 'decide', title: 'ignored', options: ['x'] },
        { type: 'step', title: 'kept step' },
        { type: 'actions', buttons: [{ label: 'Go', primary: true }] },
        { type: 'banner', state: 'you' },
      ],
    }),
    '🔴 kept\n🟠 kept step\n🟠 Your turn',
  );
});

test('text handles empty, missing, primitive and wrapped block shapes safely', () => {
  const env = createRendererEnv();
  const cases = [
    ['no argument', () => env.SessionCard.text()],
    ['null', () => env.SessionCard.text(null)],
    ['undefined', () => env.SessionCard.text(undefined)],
    ['empty object', () => env.SessionCard.text({})],
    ['empty blocks', () => env.SessionCard.text({ blocks: [] })],
    ['null blocks', () => env.SessionCard.text({ blocks: null })],
    ['undefined blocks', () => env.SessionCard.text({ blocks: undefined })],
    ['unsupported blocks', () => env.SessionCard.text({ blocks: [{ type: 'meta', text: 'x' }, { type: 'actions' }] })],
    ['unknown and action blocks', () => env.SessionCard.text({ blocks: [{ type: 'unknown' }, { type: 'actions' }] })],
    ['string blocks', () => env.SessionCard.text({ blocks: 'nope' })],
    ['number blocks', () => env.SessionCard.text({ blocks: 42 })],
    ['primitive spec', () => env.SessionCard.text('')],
  ];

  for (const [label, run] of cases) {
    assert.equal(run(), '', label);
  }

  assert.equal(env.SessionCard.text({ blocks: { type: 'banner', state: 'you' } }), '🟠 Your turn');
  assert.equal(env.SessionCard.text({ blocks: { type: 'step', title: 'Solo' } }), '🟠 Solo');
});

test('text tolerates missing optional block fields', () => {
  const env = createRendererEnv();
  const cases = [
    [{ type: 'banner' }, '🟠 Your turn'],
    [{ type: 'banner', state: 'done' }, '🟢 All done'],
    [{ type: 'banner', state: 'you', title: '', sub: '' }, '🟠 Your turn'],
    [{ type: 'lanes' }, ''],
    [{ type: 'lanes', lanes: [] }, ''],
    [{ type: 'lanes', lanes: [{ state: 'you' }] }, ''],
    [{ type: 'lanes', lanes: [{ state: 'you', items: [{ lead: 'Lead' }] }] }, '🟠 Lead'],
    [{ type: 'lanes', lanes: [{ state: 'you', items: [{ text: 'Text' }] }] }, '🟠 Text'],
    [{ type: 'note', text: 'Note' }, '🔴 Note'],
    [{ type: 'note', state: 'bogus', text: 'Note' }, '🔴 Note'],
    [{ type: 'step', title: 'Step' }, '🟠 Step'],
  ];

  for (const [block, expected] of cases) {
    assert.equal(env.SessionCard.text({ blocks: [block] }), expected, JSON.stringify(block));
  }
});

test('text pins literal undefined output for a missing step title or note text (known limitation, follow-up #15)', () => {
  const env = createRendererEnv();

  // Ticket #9 asks missing optional fields to degrade gracefully. The shipped renderer
  // interpolates these fields directly, so it emits the literal text "undefined".
  // Pin that behavior as a known limitation rather than treating it as desired output.
  // Follow-up: #15 tracks fixing this in the renderer.
  assert.equal(env.SessionCard.text({ blocks: [{ type: 'step', title: 'Step' }] }), '🟠 Step');
  assert.equal(env.SessionCard.text({ blocks: [{ type: 'step' }] }), '🟠 undefined');
  assert.equal(env.SessionCard.text({ blocks: [{ type: 'note', text: 'Note' }] }), '🔴 Note');
  assert.equal(env.SessionCard.text({ blocks: [{ type: 'note' }] }), '🔴 undefined');
});

test('text throws on null block entries (known renderer limitation, follow-up #15; render ignores them)', () => {
  const env = createRendererEnv();

  // Ticket #9 also asks malformed specs to degrade gracefully in text(). The shipped
  // renderer lacks a falsy-block guard in text() (render() has one). This pins the
  // current throw as a known limitation, not a desired feature.
  // Follow-up: #15 tracks fixing this in the renderer.
  assert.throws(() => env.SessionCard.text({ blocks: [null] }), { name: 'TypeError' });
  assert.throws(() => env.SessionCard.text({ blocks: [undefined] }), { name: 'TypeError' });

  const html = env.renderHtml({
    title: 'Malformed entries',
    blocks: [null, undefined, { type: 'bogus' }, { type: 'meta', text: 'kept' }],
  });
  htmlIncludes(html, '<span class="sc-tt">Malformed entries</span>');
  htmlIncludes(html, '<div class="sc-body"><div class="sc-meta">kept</div></div>');
  htmlExcludes(html, 'undefined');
});

// --- End-to-end full cards ---

test('E2E your-turn card: header, ordered body, removed banner, ignored actions and fallback', () => {
  const env = createRendererEnv();
  const html = env.renderHtml(yourTurn, { id: 'your-turn' });

  htmlIncludes(
    html,
    '<div class="sc-hd you"><span class="sc-dot"></span><span class="sc-st">Your turn</span><span class="sc-tt">Voice messages on the planning page</span><span class="sc-proj">tims-home</span><span class="sc-hm">2 things · about 3 min</span></div>',
  );
  htmlIncludes(
    html,
    '<div class="sc-ab">Hold-to-talk on the planning page, transcribed by Whisper and sent as answers. Built and tested; waiting on a phone check.</div>',
  );
  assertOrder(html, [
    'class="sc-body"',
    'class="sc-lines"',
    'class="sc-sums"',
    'class="sc-note stop"',
    'class="sc-skip"',
  ]);
  valueEquals(countMatches(html, /class="sc-hd /g), 1, html, 'banner header count');
  htmlIncludes(html, '<b>Heads up:</b>');
  htmlIncludes(html, 'Safe to ignore:');
  htmlExcludes(html, 'Tested it, ship it');
  htmlExcludes(html, 'Help me decide');
  assertNoControls(html);

  const fallback = env.SessionCard.text(yourTurn);
  assert.equal(
    fallback,
    [
      '🟠 Your turn',
      '🟢 Hold-to-talk mic on the planning page',
      '🟢 Whisper transcription wired up',
      '🟢 14 unit tests pass',
      '🟢 Slide left cancels',
      '🟢 Vocab in the Whisper prompt',
      '🟠 Try it on the phone. Slide left to cancel.',
      '🟠 Decide: “UI,” on the planning page?',
      '🔵 Publish the APK once you say go',
      '🔵 Update CLAUDE.md',
      "🔴 **Heads up:** the ElevenLabs key isn't set, so replies stay text-only.",
    ].join('\n'),
  );
  assert.ok(fallback.includes('**Heads up:**'));
});

test('E2E waiting-on-go card: explicit sub load and done/next lanes in both paths', () => {
  const env = createRendererEnv();
  const html = env.renderHtml(waitingOnGo, { id: 'waiting-on-go' });

  htmlIncludes(
    html,
    '<div class="sc-hd you"><span class="sc-dot"></span><span class="sc-st">Your turn</span><span class="sc-tt">Voice messages on the planning page</span><span class="sc-proj">tims-home</span><span class="sc-hm">Say go</span></div>',
  );
  htmlIncludes(html, '<div class="sc-ab">Built and tested; waiting on go to publish the APK.</div>');
  assertOrder(html, ['class="sc-body"', '<details class="done">', 'class="next"']);
  htmlExcludes(html, 'sc-lines');
  valueEquals(countMatches(html, /class="sc-hd /g), 1, html, 'banner header count');

  assert.equal(
    env.SessionCard.text(waitingOnGo),
    [
      '🟠 Your turn: Say go',
      '🟢 Mic on the planning page',
      '🟢 Whisper transcription wired up',
      '🟢 14 unit tests pass',
      '🔵 Publish the APK once you say go',
      '🔵 Update CLAUDE.md',
    ].join('\n'),
  );
});

test('E2E blocked card: stop lane and cmd, with cmd forcing the rendered banner to you', () => {
  const env = createRendererEnv();
  const html = env.renderHtml(blocked, { id: 'blocked' });

  // Documented blocked shape is banner -> lanes (stop item) -> cmd. Because cmd is in
  // YOU_BLOCKS, the rendered banner derives to you ("Your turn") while text() keeps
  // the declared stop state; cmd also counts as one thing in the calculated load.
  htmlIncludes(
    html,
    '<div class="sc-hd you"><span class="sc-dot"></span><span class="sc-st">Your turn</span><span class="sc-tt">Venue scraper</span><span class="sc-proj">whats-on</span><span class="sc-hm">1 thing</span></div>',
  );
  htmlIncludes(html, '<div class="sc-ab">Adding Eventbrite listings to the Illawarra events index.</div>');
  assertOrder(html, ['class="sc-body"', 'class="sc-ln stop"', 'class="sc-cmd"']);
  valueEquals(countMatches(html, /class="sc-hd /g), 1, html, 'banner header count');
  htmlIncludes(html, 'Eventbrite API key');
  htmlIncludes(html, '<div class="sc-cmd"><code>wrangler secret put EVENTBRITE_API_KEY</code></div>');
  htmlExcludes(html, 'sc-note');
  assertNoControls(html);

  assert.equal(
    env.SessionCard.text(blocked),
    [
      '🔴 Blocked',
      '🔴 Eventbrite API key missing in the Worker secrets',
    ].join('\n'),
  );
});

test('E2E back-from-break card: no title or banner, so blocks render directly in order', () => {
  const env = createRendererEnv();
  const html = env.renderHtml(backFromBreak, { id: 'back-from-break' });

  htmlExcludes(html, 'class="sc-hd ');
  htmlExcludes(html, 'sc-tt');
  htmlExcludes(html, 'sc-body');
  assertOrder(html, [
    'class="sc-back idle"',
    'class="sc-step you"',
    'class="sc-win done"',
    'class="sc-exit idle"',
  ]);
  htmlIncludes(html, 'Open the planning page');
  htmlIncludes(html, 'Try the voice button on your phone');

  assert.equal(env.SessionCard.text(backFromBreak), '🟠 Try the voice button on your phone');
});

test('E2E ship-check card: derived next state, custom banner title and workflow blocks', () => {
  const env = createRendererEnv();
  const html = env.renderHtml(shipCheck, { id: 'ship-check' });

  htmlIncludes(
    html,
    '<div class="sc-hd next"><span class="sc-dot"></span><span class="sc-st">Claude\'s on it</span><span class="sc-st2">· Ready to ship</span><span class="sc-tt">Voice messages on the planning page</span><span class="sc-proj">tims-home</span><span class="sc-hm">Waiting on one phone check</span></div>',
  );
  htmlIncludes(html, '<div class="sc-ab">Getting the voice feature merged and onto the phone.</div>');
  assertOrder(html, [
    'class="sc-body"',
    'class="sc-kk idle"',
    'class="sc-box next"',
    'class="sc-rows sc-ver"',
    'class="sc-env"',
  ]);
  valueEquals(countMatches(html, /class="sc-hd /g), 1, html, 'banner header count');

  assert.equal(env.SessionCard.text(shipCheck), '🔵 Ready to ship: Waiting on one phone check');
});

test('E2E ready-for-review card: without a title the banner stays in the body before the blocks', () => {
  const env = createRendererEnv();
  const html = env.renderHtml(readyForReview, { id: 'ready-for-review' });

  htmlExcludes(html, 'sc-tt');
  htmlExcludes(html, 'sc-body');
  valueEquals(countMatches(html, /class="sc-hd /g), 1, html, 'banner count');
  htmlIncludes(
    html,
    '<div class="sc-hd you"><span class="sc-dot"></span><span class="sc-st">Your turn</span><span class="sc-st2">· Ready for your review</span><span class="sc-hm">7 files · about 10 min</span></div>',
  );
  assertOrder(html, ['class="sc-hd you"', 'class="sc-diff"', 'class="sc-proof"', 'class="sc-box you"']);

  assert.equal(env.SessionCard.text(readyForReview), '🟠 Ready for your review: 7 files · about 10 min');
});

test('E2E questions card: numbered read-only questions and empty fallback', () => {
  const env = createRendererEnv();
  const html = env.renderHtml(questions, { id: 'questions' });

  htmlExcludes(html, 'sc-hd');
  htmlExcludes(html, 'sc-tt');
  htmlExcludes(html, 'sc-body');
  assert.deepEqual(
    [...html.matchAll(/<span class="sc-qn">(\d+)<\/span>/g)].map((match) => match[1]),
    ['1', '2', '3', '4'],
  );
  valueEquals(countMatches(html, /class="sc-q you"/g), 3, html, 'question block count');
  htmlIncludes(html, '<div class="sc-qt"><span class="sc-qn">1</span>Should “UI,” work on the planning page?</div>');
  htmlIncludes(html, '<span class="sc-qn">2</span><span>Publish the APK now?');
  htmlIncludes(html, '<span class="sc-qn">3</span><span>Update CLAUDE.md?');
  htmlIncludes(html, '<div class="sc-qt"><span class="sc-qn">4</span>Voice replies with ElevenLabs, text fallback</div>');
  assertNoControls(html);

  assert.equal(env.SessionCard.text(questions), '');
});

test('E2E questions card with a title and banner hoists the banner and keeps numbering', () => {
  const env = createRendererEnv();
  const spec = {
    ...structuredClone(questions),
    title: 'Questions for you',
    project: 'tims-home',
    blocks: [{ type: 'banner', state: 'you' }, ...structuredClone(questions.blocks)],
  };
  const html = env.renderHtml(spec, { id: 'questions-with-header' });

  htmlIncludes(
    html,
    '<div class="sc-hd you"><span class="sc-dot"></span><span class="sc-st">Your turn</span><span class="sc-tt">Questions for you</span><span class="sc-proj">tims-home</span><span class="sc-hm">4 things</span></div>',
  );
  valueEquals(countMatches(html, /class="sc-hd /g), 1, html, 'banner header count');
  assertOrder(html, [
    'class="sc-body"',
    'class="sc-q you"',
    '<span class="sc-qn">1</span>',
    '<span class="sc-qn">4</span>',
  ]);
  assert.equal(env.SessionCard.text(spec), '🟠 Your turn');
});

test('E2E all-done card: park forces a you banner while text still reports done', () => {
  const env = createRendererEnv();
  const html = env.renderHtml(allDone, { id: 'all-done' });

  htmlExcludes(html, 'sc-tt');
  htmlExcludes(html, 'sc-body');
  valueEquals(countMatches(html, /class="sc-hd /g), 1, html, 'banner count');
  htmlIncludes(
    html,
    '<div class="sc-hd you"><span class="sc-dot"></span><span class="sc-st">Your turn</span><span class="sc-hm">Nothing needs you. Safe to close this session.</span></div>',
  );
  htmlExcludes(html, 'All done');
  assertOrder(html, [
    'class="sc-hd you"',
    '<details class="sc-fold">',
    'class="sc-q idle"',
    'class="sc-later"',
  ]);

  assert.equal(
    env.SessionCard.text(allDone),
    '🟢 All done: Nothing needs you. Safe to close this session.',
  );
});

test('E2E all-done card with a title hoists the derived you banner and keeps body order', () => {
  const env = createRendererEnv();
  const spec = { ...structuredClone(allDone), title: 'Session wrap' };
  const html = env.renderHtml(spec, { id: 'all-done-titled' });

  htmlIncludes(
    html,
    '<div class="sc-hd you"><span class="sc-dot"></span><span class="sc-st">Your turn</span><span class="sc-tt">Session wrap</span><span class="sc-hm">Nothing needs you. Safe to close this session.</span></div>',
  );
  htmlExcludes(html, 'All done');
  assertOrder(html, [
    'class="sc-hd you"',
    'class="sc-body"',
    '<details class="sc-fold">',
    'class="sc-q idle"',
    'class="sc-later"',
  ]);
  valueEquals(countMatches(html, /class="sc-hd /g), 1, html, 'banner header count');
});

test('E2E quick answer is header-only and long lists fold in HTML but not in text', () => {
  const env = createRendererEnv();

  const quickHtml = env.renderHtml(quickAnswer, { id: 'quick-answer' });
  htmlIncludes(
    quickHtml,
    '<div class="sc-hd done"><span class="sc-dot"></span><span class="sc-st">Answered</span><span class="sc-tt">Session status card plugin</span><span class="sc-proj">session-card</span><span class="sc-hm">Nothing waiting on you</span></div>',
  );
  htmlExcludes(quickHtml, 'sc-body');
  valueEquals(countMatches(quickHtml, /class="sc-hd /g), 1, quickHtml, 'banner header count');
  assert.equal(env.SessionCard.text(quickAnswer), '🟢 Answered: Nothing waiting on you');

  const longHtml = env.renderHtml(longListsFold, { id: 'long-lists' });
  htmlIncludes(longHtml, '<span class="sc-hm">5 things</span>');
  htmlIncludes(longHtml, '<details class="sc-fold"><summary>+2 more for you');
  htmlIncludes(longHtml, '<details class="done"><summary><span class="sc-k">✓ 7 done</span>');
  const longText = env.SessionCard.text(longListsFold);
  assert.equal(longText.split('\n').length, 15);
  assert.ok(longText.includes('🟠 Check safe mode still works'));
  assert.ok(!longText.includes('more'));
  assert.ok(!longText.includes('fold'));
});

test('E2E report and reorder card: report step, rank and reply render in order', () => {
  const env = createRendererEnv();
  const html = env.renderHtml(reportAndReorder, { id: 'report-reorder' });

  assertOrder(html, ['class="sc-step you"', 'class="sc-q you"', 'class="sc-q you"']);
  htmlIncludes(html, "Reply with what worked, what broke and what you didn't try.");
  htmlIncludes(html, '<span class="sc-qn">1</span>What first?');
  htmlIncludes(html, '<span class="sc-qn">2</span>Anything else?');
  htmlIncludes(html, 'For example: Optional');
  assertNoControls(html);

  assert.equal(env.SessionCard.text(reportAndReorder), '🟠 Try the voice button');
});

test('E2E banner hoisting removes only the first banner and preserves order around it', () => {
  const env = createRendererEnv();
  const spec = {
    title: 'Ordering',
    blocks: [
      { type: 'meta', text: 'first marker' },
      { type: 'banner', state: 'you', title: 'review', sub: '2 things' },
      { type: 'meta', text: 'second marker' },
      { type: 'banner', state: 'stop', title: 'Second banner' },
    ],
  };
  const html = env.renderHtml(spec, { id: 'ordering' });

  assertOrder(html, [
    'class="sc-hd you"',
    '<span class="sc-st2">· review</span>',
    '<span class="sc-tt">Ordering</span>',
    '<span class="sc-hm">2 things</span>',
    'class="sc-body"',
    'first marker',
    'second marker',
    'class="sc-hd stop"',
  ]);
  valueEquals(countMatches(html, /class="sc-hd /g), 2, html, 'header + remaining banner count');
  valueEquals(countMatches(html, /2 things/g), 1, html, 'first banner sub count');

  const bodyOnly = env.renderHtml(
    {
      blocks: [
        { type: 'banner', state: 'you', sub: 'one' },
        { type: 'meta', text: 'middle' },
        { type: 'banner', state: 'done', sub: 'two' },
      ],
    },
    { id: 'body-only' },
  );
  htmlExcludes(bodyOnly, 'sc-tt');
  htmlExcludes(bodyOnly, 'sc-body');
  assertOrder(bodyOnly, [
    'class="sc-hd you"',
    'one',
    'class="sc-meta"',
    'class="sc-hd done"',
    'two',
  ]);
  valueEquals(countMatches(bodyOnly, /class="sc-hd /g), 2, bodyOnly, 'both body banners');
});

test('E2E text uses the declared banner state while render derives state from open blocks', () => {
  const env = createRendererEnv();
  const spec = {
    blocks: [
      { type: 'banner', state: 'done', sub: 'Nothing open' },
      { type: 'lanes', lanes: [{ state: 'you', items: ['Check it'] }] },
    ],
  };

  assert.equal(env.SessionCard.text(spec), '🟢 All done: Nothing open\n🟠 Check it');

  const html = env.renderHtml(spec);
  htmlIncludes(html, '<div class="sc-hd you">');
  htmlExcludes(html, 'All done');
  htmlIncludes(html, 'Check it');
});

test('E2E missing optional fields and malformed specs degrade where supported in both paths', () => {
  const env = createRendererEnv();

  for (const [index, spec] of [null, undefined, {}, { blocks: null }, { blocks: [] }].entries()) {
    const html = env.renderHtml(spec, { id: `empty-${index}` });
    assert.equal(html, '', `render ${index}`);
    assert.equal(env.SessionCard.text(spec), '', `text ${index}`);
  }

  const safeBlocks = [
    { type: 'banner' },
    { type: 'lanes', lanes: [] },
    { type: 'bogus' },
    { type: 'note', text: 'Kept' },
    { type: 'step', title: 'Step' },
    { type: 'actions' },
  ];
  const html = env.renderHtml({ title: 'Partial', blocks: safeBlocks }, { id: 'partial' });
  htmlIncludes(
    html,
    '<div class="sc-hd you"><span class="sc-dot"></span><span class="sc-st">Your turn</span><span class="sc-tt">Partial</span><span class="sc-hm">1 thing</span></div>',
  );
  htmlIncludes(html, '<div class="sc-body">');
  htmlIncludes(html, '<div class="sc-note stop">');
  htmlIncludes(html, '<div class="sc-step you">');
  valueEquals(countMatches(html, /class="sc-hd /g), 1, html, 'banner count');
  assertNoControls(html);

  assert.equal(
    env.SessionCard.text({ blocks: safeBlocks }),
    '🟠 Your turn\n🔴 Kept\n🟠 Step',
  );

  const headerOnly = env.renderHtml({ title: 'Only title' }, { id: 'header-only' });
  htmlIncludes(headerOnly, '<span class="sc-tt">Only title</span>');
  htmlExcludes(headerOnly, 'sc-body');
  assert.equal(env.SessionCard.text({ title: 'Only title' }), '');
});
