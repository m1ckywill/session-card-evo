'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createRendererEnv } = require('./helpers/renderer-env');
const {
  htmlIncludes,
  htmlExcludes,
  valueEquals,
  countMatches,
  assertOrder,
} = require('./helpers/assert-html');

function withState(block, state) {
  if (state !== undefined) block.state = state;
  return block;
}

test('back renders all rows, optional ago and markdown', () => {
  const env = createRendererEnv();
  const html = env.renderHtml({
    blocks: [{
      type: 'back',
      ago: '**42** min ago',
      doing: '**Voice** messages',
      last: 'Tests pass & `green`',
      now: 'Try the mic <now>',
    }],
  });

  htmlIncludes(html, '<div class="sc-back idle"><div class="sc-h"><i class="ti ti-history" aria-hidden="true"></i>Where you left off<span class="sc-meta" style="margin-left:auto">**42** min ago</span></div>');
  htmlIncludes(html, '<div class="sc-bl "><span>Doing</span><b>Voice</b> messages</div>');
  htmlIncludes(html, '<div class="sc-bl "><span>Last</span>Tests pass &amp; <code>green</code></div>');
  htmlIncludes(html, '<div class="sc-bl you"><span>Now</span><b>Try the mic &lt;now&gt;</b></div>');
});

test('back omits missing fields and ignores state', () => {
  const env = createRendererEnv();
  const minimal = env.renderHtml({ blocks: [{ type: 'back', state: 'stop' }] }, { id: 'back-minimal' });

  htmlIncludes(minimal, '<div class="sc-back idle"><div class="sc-h"><i class="ti ti-history" aria-hidden="true"></i>Where you left off</div></div>');
  htmlExcludes(minimal, 'sc-meta');
  htmlExcludes(minimal, 'sc-bl');

  const emptyFields = env.renderHtml({
    blocks: [{ type: 'back', ago: '', doing: '', last: '', now: '' }],
  }, { id: 'back-empty-fields' });

  htmlIncludes(emptyFields, '<div class="sc-back idle"><div class="sc-h"><i class="ti ti-history" aria-hidden="true"></i>Where you left off</div></div>');
  htmlExcludes(emptyFields, 'sc-bl');
});

test('lanes renders you and stop lines with arrows, markdown and costs', () => {
  const env = createRendererEnv();
  const html = env.renderHtml({
    blocks: [{
      type: 'lanes',
      lanes: [
        {
          state: 'you',
          items: [
            { lead: 'Try', text: '**it** on the phone', cost: '2 min', effort: 2 },
            'plain **you** item',
            'third item',
          ],
        },
        { state: 'stop', items: [{ lead: 'Key', text: 'is missing' }] },
      ],
    }],
  });

  htmlIncludes(html, '<div class="sc-lines"><div class="sc-ln you"><span class="sc-ar">→</span><span><b>Try</b> <span class="sc-tx2"><b>it</b> on the phone</span><span class="sc-cost"><i class="ti ti-clock" aria-hidden="true"></i>2 min<i class="sc-e" title="effort 2 of 3" aria-label="effort 2 of 3"><s class="on"></s><s class="on"></s><s></s></i></span></span></div>');
  htmlIncludes(html, '<div class="sc-ln you"><span class="sc-ar">→</span><span><span class="sc-tx2">plain <b>you</b> item</span></span></div>');
  htmlIncludes(html, '<div class="sc-ln you"><span class="sc-ar">→</span><span><span class="sc-tx2">third item</span></span></div>');
  htmlIncludes(html, '<div class="sc-ln stop"><span class="sc-ar">!</span><span><b>Key</b> <span class="sc-tx2">is missing</span></span></div>');
  htmlExcludes(html, 'sc-fold');
  htmlExcludes(html, 'sc-sums');
  valueEquals(countMatches(html, /<div class="sc-lines">/g), 2, html, 'one line group per lane');
});

test('lanes folds you and stop items after three with state-specific summaries', () => {
  const env = createRendererEnv();
  const html = env.renderHtml({
    blocks: [{
      type: 'lanes',
      lanes: [
        { state: 'you', items: ['you 1', 'you 2', 'you 3', 'you 4', 'you 5'] },
        { state: 'stop', items: ['stop 1', 'stop 2', 'stop 3', 'stop 4'] },
      ],
    }],
  });

  htmlIncludes(html, '<details class="sc-fold"><summary>+2 more for you<span class="sc-sh"></span></summary><div class="sc-ln you"><span class="sc-ar">→</span><span><span class="sc-tx2">you 4</span></span></div><div class="sc-ln you"><span class="sc-ar">→</span><span><span class="sc-tx2">you 5</span></span></div></details>');
  htmlIncludes(html, '<details class="sc-fold"><summary>+1 more blocked<span class="sc-sh"></span></summary><div class="sc-ln stop"><span class="sc-ar">!</span><span><span class="sc-tx2">stop 4</span></span></div></details>');

  assertOrder(html, ['you 3', '<details class="sc-fold">', 'you 4'], 'lanes fold placement');
});

test('lanes renders done summaries with gist, ellipsis, foldSummary and the full list', () => {
  const env = createRendererEnv();
  const gist = env.renderHtml({
    blocks: [{
      type: 'lanes',
      lanes: [{ state: 'done', items: ['Alpha', 'Beta', 'Gamma'] }],
    }],
  }, { id: 'done-gist' });

  htmlIncludes(gist, '<div class="sc-sums"><details class="done"><summary><span class="sc-k">✓ 3 done</span> · Alpha, Beta, Gamma<span class="sc-sh"></span></summary><ul><li>Alpha</li><li>Beta</li><li>Gamma</li></ul></details></div>');
  htmlExcludes(gist, 'sc-lines');
  htmlExcludes(gist, '…');

  const ellipsis = env.renderHtml({
    blocks: [{
      type: 'lanes',
      lanes: [{
        state: 'done',
        items: ['Alpha', 'Beta', 'Gamma', 'Delta', { lead: 'Added', text: 'Epsilon' }],
      }],
    }],
  }, { id: 'done-ellipsis' });

  htmlIncludes(ellipsis, '<details class="done"><summary><span class="sc-k">✓ 5 done</span> · Alpha, Beta, Gamma, …<span class="sc-sh"></span></summary><ul><li>Alpha</li><li>Beta</li><li>Gamma</li><li>Delta</li><li>Added Epsilon</li></ul></details>');

  const override = env.renderHtml({
    blocks: [{
      type: 'lanes',
      lanes: [{
        state: 'done',
        foldSummary: '**All** <done> & `clean`',
        items: ['A', 'B', 'C', 'D'],
      }],
    }],
  }, { id: 'done-override' });

  htmlIncludes(override, '<details class="done"><summary><span class="sc-k">✓ 4 done</span> · <b>All</b> &lt;done&gt; &amp; <code>clean</code><span class="sc-sh"></span></summary>');
  htmlIncludes(override, '<ul><li>A</li><li>B</li><li>C</li><li>D</li></ul>');
  htmlExcludes(override, '…');
});

test('lanes renders next and idle summaries with labels, joins, defaults and invalid states', () => {
  const env = createRendererEnv();
  const html = env.renderHtml({
    blocks: [{
      type: 'lanes',
      lanes: [
        { state: 'next', items: ['Publish the APK', { lead: 'Update', text: 'CLAUDE.md' }] },
        { state: 'next', title: '**Claude**, next', items: ['Ship it'] },
        { state: 'idle', items: ['Some day', 'Maybe later'] },
        { state: 'idle', title: 'On hold', items: ['One'] },
        { state: 'bogus', items: ['Defaulted to idle'] },
      ],
    }],
  });

  htmlIncludes(html, '<div class="next"><span class="sc-k">↳ Then Claude:</span> Publish the APK; then Update CLAUDE.md</div>');
  htmlIncludes(html, '<div class="next"><span class="sc-k">↳ <b>Claude</b>, next:</span> Ship it</div>');
  htmlIncludes(html, '<div class="idle"><span class="sc-k">· Waiting:</span> Some day, Maybe later</div>');
  htmlIncludes(html, '<div class="idle"><span class="sc-k">· On hold:</span> One</div>');
  htmlIncludes(html, '<div class="idle"><span class="sc-k">· Waiting:</span> Defaulted to idle</div>');
  htmlExcludes(html, 'sc-lines');
  htmlExcludes(html, 'bogus');
});

test('lanes omits empty lanes and renders lines before sums regardless of lane order', () => {
  const env = createRendererEnv();
  const html = env.renderHtml({
    blocks: [{
      type: 'lanes',
      lanes: [
        { state: 'done', items: ['Earlier done'] },
        { state: 'you', items: [] },
        { state: 'stop', items: null },
        { state: 'done', items: [] },
        { state: 'next', items: [] },
        { state: 'idle', items: [] },
        { state: 'you', hot: true, items: ['Your line'] },
        { state: 'next', items: ['Next line'] },
      ],
    }],
  }, { id: 'lanes-order' });

  assertOrder(html, ['<div class="sc-lines">', '<div class="sc-sums">'], 'lanes lines before sums');
  htmlIncludes(html, '<div class="sc-lines"><div class="sc-ln you"><span class="sc-ar">→</span><span><span class="sc-tx2">Your line</span></span></div></div>');
  htmlIncludes(html, '<div class="sc-sums"><details class="done"><summary><span class="sc-k">✓ 1 done</span> · Earlier done<span class="sc-sh"></span></summary><ul><li>Earlier done</li></ul></details><div class="next"><span class="sc-k">↳ Then Claude:</span> Next line</div></div>');
  htmlExcludes(html, 'sc-fold');
  htmlExcludes(html, 'Waiting');
  htmlExcludes(html, 'sc-ar">!');
  htmlExcludes(html, 'sc-hot');
});

test('lanes renders nothing when every lane is empty or missing', () => {
  const env = createRendererEnv();
  const html = env.renderHtml({
    blocks: [
      {
        type: 'lanes',
        lanes: [
          { state: 'you', items: [] },
          { state: 'done' },
          { state: 'next', items: null },
        ],
      },
      { type: 'lanes' },
    ],
  }, { id: 'lanes-empty' });

  valueEquals(html, '', html, 'empty lanes HTML');
});

test('lanes normalizes a single lane object and single string item list', () => {
  const env = createRendererEnv();
  const html = env.renderHtml({
    blocks: [{ type: 'lanes', lanes: { state: 'you', items: 'one line' } }],
  });

  htmlIncludes(html, '<div class="sc-lines"><div class="sc-ln you"><span class="sc-ar">→</span><span><span class="sc-tx2">one line</span></span></div></div>');
  htmlExcludes(html, 'sc-sums');
});

test('exit renders state classes, default icons, text and optional sub', () => {
  const env = createRendererEnv();
  const cases = [
    ['default idle', undefined, 'idle', 'door-exit'],
    ['stop', 'stop', 'stop', 'alert-octagon'],
    ['next', 'next', 'next', 'hourglass'],
    ['you', 'you', 'you', 'door-exit'],
    ['done', 'done', 'done', 'door-exit'],
    ['invalid', 'bogus', 'idle', 'door-exit'],
  ];

  cases.forEach(([label, state, expectedState, expectedIcon], index) => {
    const block = withState({ type: 'exit', text: '**Safe** <stop>' }, state);
    const html = env.renderHtml({ blocks: [block] }, { id: `exit-${index}` });
    htmlIncludes(html, `<div class="sc-exit ${expectedState}"><i class="ti ti-${expectedIcon}" aria-hidden="true"></i><div><b>Safe</b> &lt;stop&gt;</div></div>`, label);
    htmlExcludes(html, 'sc-meta', label);
  });
});

test('exit custom icon overrides the default and sub supports markdown', () => {
  const env = createRendererEnv();
  const html = env.renderHtml({
    blocks: [{
      type: 'exit',
      state: 'stop',
      icon: 'door-enter',
      text: 'Stopping now',
      sub: 'Pick up with **`carry on`**',
    }],
  });

  htmlIncludes(html, '<div class="sc-exit stop"><i class="ti ti-door-enter" aria-hidden="true"></i><div>Stopping now<div class="sc-meta">Pick up with <b><code>carry on</code></b></div></div></div>');
});

test('exit renders missing text and sub as empty fields', () => {
  const env = createRendererEnv();
  const html = env.renderHtml({ blocks: [{ type: 'exit' }] });

  htmlIncludes(html, '<div class="sc-exit idle"><i class="ti ti-door-exit" aria-hidden="true"></i><div></div></div>');
  htmlExcludes(html, 'sc-meta');
});

test('win renders default done state, icon, markdown and optional meta', () => {
  const env = createRendererEnv();
  const html = env.renderHtml({
    blocks: [{ type: 'win', text: '**+3** done & <shipped>', meta: '5 of **7** overall' }],
  });

  htmlIncludes(html, '<div class="sc-win done"><i class="ti ti-trending-up" aria-hidden="true"></i><span><b>+3</b> done &amp; &lt;shipped&gt;</span><span class="sc-meta">5 of <b>7</b> overall</span></div>');
});

test('win accepts state classes, omits meta and defaults invalid states to done', () => {
  const env = createRendererEnv();
  const cases = [
    ['you', 'you'],
    ['done', 'done'],
    ['stop', 'stop'],
    ['next', 'next'],
    ['idle', 'idle'],
    ['bogus', 'done'],
    [undefined, 'done'],
  ];

  cases.forEach(([state, expected], index) => {
    const block = withState({ type: 'win', text: 'Done' }, state);
    const html = env.renderHtml({ blocks: [block] }, { id: `win-${index}` });
    htmlIncludes(html, `<div class="sc-win ${expected}"><i class="ti ti-trending-up" aria-hidden="true"></i><span>Done</span></div>`, String(state));
    htmlExcludes(html, 'sc-meta', String(state));
  });

  const minimal = env.renderHtml({ blocks: [{ type: 'win' }] }, { id: 'win-minimal' });
  htmlIncludes(minimal, '<div class="sc-win done"><i class="ti ti-trending-up" aria-hidden="true"></i><span></span></div>');
});

test('note defaults to stop state and alert-triangle icon', () => {
  const env = createRendererEnv();
  const html = env.renderHtml({
    blocks: [{ type: 'note', text: '**Heads up:** <key> & `missing`' }],
  });

  htmlIncludes(html, '<div class="sc-note stop"><i class="ti ti-alert-triangle" aria-hidden="true"></i><span><b>Heads up:</b> &lt;key&gt; &amp; <code>missing</code></span></div>');
});

test('note uses info-circle for raw next and normalizes invalid states to stop', () => {
  const env = createRendererEnv();
  const cases = [
    ['next', 'next', 'info-circle'],
    ['stop', 'stop', 'alert-triangle'],
    ['you', 'you', 'alert-triangle'],
    ['done', 'done', 'alert-triangle'],
    ['idle', 'idle', 'alert-triangle'],
    ['bogus', 'stop', 'alert-triangle'],
    [undefined, 'stop', 'alert-triangle'],
  ];

  cases.forEach(([state, expectedState, expectedIcon], index) => {
    const block = withState({ type: 'note', text: 'Text' }, state);
    const html = env.renderHtml({ blocks: [block] }, { id: `note-${index}` });
    htmlIncludes(html, `<div class="sc-note ${expectedState}"><i class="ti ti-${expectedIcon}" aria-hidden="true"></i><span>Text</span></div>`, String(state));
  });
});

test('note custom icon overrides the default and missing text is empty', () => {
  const env = createRendererEnv();
  const custom = env.renderHtml({
    blocks: [{ type: 'note', state: 'next', icon: 'bug', text: 'Bug' }],
  }, { id: 'note-custom' });
  htmlIncludes(custom, '<div class="sc-note next"><i class="ti ti-bug" aria-hidden="true"></i><span>Bug</span></div>');

  const missing = env.renderHtml({ blocks: [{ type: 'note' }] }, { id: 'note-missing' });
  htmlIncludes(missing, '<div class="sc-note stop"><i class="ti ti-alert-triangle" aria-hidden="true"></i><span></span></div>');
});

test('skip renders the fixed safe-to-ignore label, icon and markdown while ignoring state', () => {
  const env = createRendererEnv();
  const html = env.renderHtml({
    blocks: [{ type: 'skip', state: 'stop', text: '**2 lint warnings** & <notice>' }],
  });

  htmlIncludes(html, '<div class="sc-skip"><i class="ti ti-eye-off" aria-hidden="true"></i><span><b>Safe to ignore:</b> <b>2 lint warnings</b> &amp; &lt;notice&gt;</span></div>');
  htmlExcludes(html, 'stop');
});

test('skip renders missing text with the fixed label and no content', () => {
  const env = createRendererEnv();
  const html = env.renderHtml({ blocks: [{ type: 'skip' }] });

  htmlIncludes(html, '<div class="sc-skip"><i class="ti ti-eye-off" aria-hidden="true"></i><span><b>Safe to ignore:</b> </span></div>');
});

test('later renders defaults cleanly when optional fields are omitted', () => {
  const env = createRendererEnv();
  const empty = env.renderHtml({ blocks: [{ type: 'later' }] }, { id: 'later-empty' });
  htmlIncludes(empty, '<div class="sc-later"><div>Ideas for later, no rush</div></div>');

  const nullItems = env.renderHtml({ blocks: [{ type: 'later', items: null }] }, { id: 'later-null' });
  htmlIncludes(nullItems, '<div class="sc-later"><div>Ideas for later, no rush</div></div>');
});

test('later renders a custom markdown title and normalizes a single string item', () => {
  const env = createRendererEnv();
  const html = env.renderHtml({
    blocks: [{ type: 'later', title: '**Later** <ideas>', items: 'single item' }],
  });

  htmlIncludes(html, '<div class="sc-later"><div><b>Later</b> &lt;ideas&gt;</div><div class="sc-li"><span>single item</span></div></div>');
  htmlExcludes(html, 'sc-fold');
});

test('later text wins over items and supports markdown', () => {
  const env = createRendererEnv();
  const html = env.renderHtml({
    blocks: [{ type: 'later', title: 'Custom', text: '**Text** <x> & `y`', items: ['ignored item'] }],
  });

  htmlIncludes(html, '<div class="sc-later"><div>Custom</div><b>Text</b> &lt;x&gt; &amp; <code>y</code></div>');
  htmlExcludes(html, 'ignored item');
  htmlExcludes(html, 'sc-li');
});

test('later falls back to items, shows five without folding and folds the rest after five', () => {
  const env = createRendererEnv();

  const five = env.renderHtml({
    blocks: [{ type: 'later', title: '', text: '', items: ['one', 'two', 'three', 'four', 'five'] }],
  }, { id: 'later-five' });
  htmlIncludes(five, '<div class="sc-later"><div>Ideas for later, no rush</div>');
  htmlExcludes(five, 'sc-fold');
  valueEquals(countMatches(five, /<div class="sc-li">/g), 5, five, 'later five item count');

  const sevenItems = ['one', 'two', 'three', 'four', 'five', 'six', 'seven'];
  const seven = env.renderHtml({
    blocks: [{ type: 'later', title: '', text: '', items: sevenItems }],
  }, { id: 'later-seven' });
  htmlIncludes(seven, '<div class="sc-later"><div>Ideas for later, no rush</div>');
  htmlIncludes(seven, '<details class="sc-fold"><summary>2 more<span class="sc-sh"></span></summary>');
  valueEquals(countMatches(seven, /<div class="sc-li">/g), 7, seven, 'later seven item count');
  assertOrder(seven, [
    '<div class="sc-li"><span>five</span></div>',
    '<details class="sc-fold"><summary>2 more',
    '<div class="sc-li"><span>six</span></div>',
  ], 'later fold placement');
});

test('fold supports markdown summary, missing fields and a single string item list', () => {
  const env = createRendererEnv();
  const empty = env.renderHtml({ blocks: [{ type: 'fold' }] }, { id: 'fold-empty' });
  htmlIncludes(empty, '<details class="sc-fold"><summary><span class="sc-sh"></span></summary></details>');

  const single = env.renderHtml({
    blocks: [{ type: 'fold', summary: '**One** & <two>', items: 'only item' }],
  }, { id: 'fold-single' });

  htmlIncludes(single, '<details class="sc-fold"><summary><b>One</b> &amp; &lt;two&gt;<span class="sc-sh"></span></summary><div class="sc-li"><span>only item</span></div></details>');

  const marked = env.renderHtml({
    blocks: [{
      type: 'fold',
      summary: '**More**',
      items: Array.from({ length: 8 }, (_, i) => `item ${i + 1}`),
    }],
  }, { id: 'fold-marked' });
  htmlIncludes(marked, '<details class="sc-fold"><summary><b>More</b><span class="sc-sh"></span></summary>');
  valueEquals(countMatches(marked, /<details class="sc-fold">/g), 1, marked, 'single fold element');
  valueEquals(countMatches(marked, /<div class="sc-li">/g), 8, marked, 'fold item count');
});

test('chips renders all states, defaults and markdown', () => {
  const env = createRendererEnv();
  const html = env.renderHtml({
    blocks: [{
      type: 'chips',
      chips: [
        { state: 'done', text: 'Done **1**' },
        { state: 'you', text: 'You' },
        { state: 'next', text: 'Next' },
        { state: 'stop', text: 'Stop' },
        { state: 'idle', text: 'Idle' },
        { text: 'No state' },
        { state: 'bogus', text: 'Invalid state' },
      ],
    }],
  });

  htmlIncludes(html, '<div class="sc-chips"><span class="sc-pill done">Done <b>1</b></span><span class="sc-pill you">You</span><span class="sc-pill next">Next</span><span class="sc-pill stop">Stop</span><span class="sc-pill idle">Idle</span><span class="sc-pill idle">No state</span><span class="sc-pill idle">Invalid state</span></div>');
});

test('chips handles missing chips, string entries, single objects and omitted text', () => {
  const env = createRendererEnv();
  const empty = env.renderHtml({ blocks: [{ type: 'chips' }] }, { id: 'chips-empty' });
  htmlIncludes(empty, '<div class="sc-chips"></div>');

  const strings = env.renderHtml({
    blocks: [{ type: 'chips', chips: ['plain string', { state: 'you' }] }],
  }, { id: 'chips-strings' });
  htmlIncludes(strings, '<div class="sc-chips"><span class="sc-pill idle"></span><span class="sc-pill you"></span></div>');

  const single = env.renderHtml({
    blocks: [{ type: 'chips', state: 'ignored', chips: { state: 'next', text: 'Single <chip>' } }],
  }, { id: 'chips-single' });
  htmlIncludes(single, '<div class="sc-chips"><span class="sc-pill next">Single &lt;chip&gt;</span></div>');
});

test('meta renders markdown, missing text and zero values', () => {
  const env = createRendererEnv();
  const markdown = env.renderHtml({
    blocks: [{ type: 'meta', text: '**3 turns** · <41 min> & `ok`' }],
  }, { id: 'meta-md' });
  htmlIncludes(markdown, '<div class="sc-meta"><b>3 turns</b> · &lt;41 min&gt; &amp; <code>ok</code></div>');

  const empty = env.renderHtml({ blocks: [{ type: 'meta' }] }, { id: 'meta-empty' });
  htmlIncludes(empty, '<div class="sc-meta"></div>');

  const zero = env.renderHtml({ blocks: [{ type: 'meta', text: 0 }] }, { id: 'meta-zero' });
  htmlIncludes(zero, '<div class="sc-meta">0</div>');
});

test('malformed null entries in status list fields throw in the current renderer (known limitation, follow-up #15)', () => {
  const env = createRendererEnv();
  const cases = [
    ['lanes null lane', { type: 'lanes', lanes: [null] }],
    ['lanes you null item', { type: 'lanes', lanes: [{ state: 'you', items: [null] }] }],
    ['lanes done null item', { type: 'lanes', lanes: [{ state: 'done', items: [null] }] }],
    ['lanes next null item', { type: 'lanes', lanes: [{ state: 'next', items: [null] }] }],
    ['chips null chip', { type: 'chips', chips: [null] }],
    ['later null item', { type: 'later', items: [null] }],
    ['fold null item', { type: 'fold', items: [null] }],
  ];

  cases.forEach(([label, block], index) => {
    // Ticket #9 asks malformed specs to degrade gracefully, but the shipped renderer
    // dereferences nested entries without a guard. Pin the throw as current behavior.
    // Follow-up: #15 tracks fixing this in the renderer.
    assert.throws(
      () => env.renderCard({ blocks: [block] }, { id: `malformed-status-${index}` }),
      { name: 'TypeError' },
      `${label}: current renderer throws on a null nested entry (known limitation, follow-up #15)`,
    );
  });
});
