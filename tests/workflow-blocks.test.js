'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createRendererEnv } = require('./helpers/renderer-env');
const {
  htmlIncludes,
  htmlExcludes,
  htmlNotMatch,
  countMatches,
  valueEquals,
  assertNoControls,
  assertOrder,
} = require('./helpers/assert-html');
const {
  progressTrack,
  scoreboardRows,
  shipCheck,
  readyForReview,
  reportAndReorder,
} = require('./fixtures');

// ---------------------------------------------------------------------------
// step
// ---------------------------------------------------------------------------

test('step renders title, default label, checks, cost and effort with markdown', () => {
  const env = createRendererEnv();
  const html = env.renderHtml({
    blocks: [{
      type: 'step',
      title: 'Try **voice** on the phone',
      cost: '2 min',
      effort: 2,
      checks: ['Open the planning page', { text: 'Hold and **talk**' }],
    }],
  });

  assert.equal(
    html,
    '<div class="sc-step you">'
      + '<span class="sc-pill">Your one next step</span>'
      + '<span class="sc-cost"><i class="ti ti-clock" aria-hidden="true"></i>2 min<i class="sc-e" title="effort 2 of 3" aria-label="effort 2 of 3"><s class="on"></s><s class="on"></s><s></s></i></span>'
      + '<div class="sc-big">Try <b>voice</b> on the phone</div>'
      + '<div class="sc-ck"><span class="sc-box2" aria-hidden="true"></span>Open the planning page</div>'
      + '<div class="sc-ck"><span class="sc-box2" aria-hidden="true"></span>Hold and <b>talk</b></div>'
      + '</div>',
  );
});

test('step supports states, custom escaped label and report hint', () => {
  const env = createRendererEnv();

  const states = [
    ['done', 'done'],
    ['you', 'you'],
    ['next', 'next'],
    ['stop', 'stop'],
    ['idle', 'idle'],
    ['bogus', 'you'],
  ];
  states.forEach(([state, expected], index) => {
    const html = env.renderHtml({ blocks: [{ type: 'step', state }] }, { id: `step-state-${index}` });
    htmlIncludes(html, `<div class="sc-step ${expected}">`, `state ${String(state)}`);
    htmlIncludes(html, '<span class="sc-pill">Your one next step</span>');
    htmlIncludes(html, '<div class="sc-big"></div>');
  });

  const custom = env.renderHtml({
    blocks: [{
      type: 'step',
      state: 'next',
      label: '**Check** <x>',
      title: 'Do **this** & <that>',
      report: true,
      checks: ['one'],
    }],
  }, { id: 'step-custom' });
  htmlIncludes(custom, '<div class="sc-step next"><span class="sc-pill">**Check** &lt;x&gt;</span>');
  htmlIncludes(custom, '<div class="sc-big">Do <b>this</b> &amp; &lt;that&gt;</div>');
  htmlIncludes(custom, '<div class="sc-ck"><span class="sc-box2" aria-hidden="true"></span>one</div>');
  htmlIncludes(custom, '<div class="sc-hint">Reply with what worked, what broke and what you didn\'t try.</div>');
});

test('step report hint does not consume question numbering', () => {
  const env = createRendererEnv();
  const html = env.renderHtml({
    blocks: [
      { type: 'step', title: 'Try it', report: true },
      { type: 'ask', questions: [{ text: 'Did it work?' }] },
    ],
  });

  htmlIncludes(html, '<div class="sc-hint">Reply with what worked, what broke and what you didn\'t try.</div>');
  htmlIncludes(html, '<span class="sc-qn">1</span>');
});

// ---------------------------------------------------------------------------
// track
// ---------------------------------------------------------------------------

test('track renders every state with its icon and defaults unknown states to idle', () => {
  const env = createRendererEnv();
  const html = env.renderHtml({
    blocks: [{
      type: 'track',
      stages: [
        { label: 'Done', state: 'done' },
        { label: 'You', state: 'you' },
        { label: 'Next', state: 'next' },
        { label: 'Stop', state: 'stop' },
        { label: 'Idle', state: 'idle' },
        { label: 'Bogus', state: 'bogus' },
        { label: 'Missing' },
      ],
    }],
  });

  assert.equal(
    html,
    '<div class="sc-trk">'
      + '<div class="done"><i class="sc-dot2"><i class="ti ti-check" aria-hidden="true"></i></i>Done</div>'
      + '<div class="you"><i class="sc-dot2"><i class="ti ti-user" aria-hidden="true"></i></i>You</div>'
      + '<div class="next"><i class="sc-dot2"><i class="ti ti-player-play" aria-hidden="true"></i></i>Next</div>'
      + '<div class="stop"><i class="sc-dot2"><i class="ti ti-x" aria-hidden="true"></i></i>Stop</div>'
      + '<div class="idle"><i class="sc-dot2"></i>Idle</div>'
      + '<div class="idle"><i class="sc-dot2"></i>Bogus</div>'
      + '<div class="idle"><i class="sc-dot2"></i>Missing</div>'
      + '</div>',
  );
});

test('track handles markdown, missing labels and an empty stage list', () => {
  const env = createRendererEnv();

  const marked = env.renderHtml({
    blocks: [{
      type: 'track',
      stages: [{ label: '**Long** stage & <x>', state: 'you' }, {}],
    }],
  }, { id: 'track-marked' });
  htmlIncludes(marked, '<div class="you"><i class="sc-dot2"><i class="ti ti-user" aria-hidden="true"></i></i><b>Long</b> stage &amp; &lt;x&gt;</div>');
  htmlIncludes(marked, '<div class="idle"><i class="sc-dot2"></i></div>');

  assert.equal(env.renderHtml({ blocks: [{ type: 'track', stages: [] }] }, { id: 'track-empty' }), '<div class="sc-trk"></div>');
});

// ---------------------------------------------------------------------------
// tiles
// ---------------------------------------------------------------------------

test('tiles renders states, markdown labels, escaped values and missing fields', () => {
  const env = createRendererEnv();
  const html = env.renderHtml({
    blocks: [{
      type: 'tiles',
      tiles: [
        { state: 'done', label: 'Done', value: 3 },
        { state: 'you', label: 'On **you**', value: 2 },
        { state: 'next', label: 'On Claude', value: 0 },
        { state: 'stop', label: 'Blocked', value: 1 },
        { state: 'idle', label: 'Idle', value: 4 },
        { state: 'bogus', label: 'Weird', value: '<x>' },
        { label: 'No value' },
        {},
      ],
    }],
  });

  assert.equal(
    html,
    '<div class="sc-tiles">'
      + '<div class="sc-tile done">Done<strong>3</strong></div>'
      + '<div class="sc-tile you">On <b>you</b><strong>2</strong></div>'
      + '<div class="sc-tile next">On Claude<strong>0</strong></div>'
      + '<div class="sc-tile stop">Blocked<strong>1</strong></div>'
      + '<div class="sc-tile idle">Idle<strong>4</strong></div>'
      + '<div class="sc-tile idle">Weird<strong>&lt;x&gt;</strong></div>'
      + '<div class="sc-tile idle">No value<strong></strong></div>'
      + '<div class="sc-tile idle"><strong></strong></div>'
      + '</div>',
  );
});

test('tiles handles an explicit empty array', () => {
  const env = createRendererEnv();
  assert.equal(env.renderHtml({ blocks: [{ type: 'tiles', tiles: [] }] }, { id: 'tiles-empty' }), '<div class="sc-tiles"></div>');
});

// ---------------------------------------------------------------------------
// rows
// ---------------------------------------------------------------------------

test('rows renders all states with default tags, hot styling and unknown states as idle', () => {
  const env = createRendererEnv();
  const html = env.renderHtml({
    blocks: [{
      type: 'rows',
      rows: [
        { state: 'done', text: 'Finished' },
        { state: 'you', text: 'Mine' },
        { state: 'next', text: 'Then Claude' },
        { state: 'stop', text: 'Blocked' },
        { state: 'idle', text: 'Later' },
        { state: 'bogus', text: 'Bogus' },
        { text: 'Missing state' },
      ],
    }],
  });

  htmlIncludes(html, '<div class="sc-row done"><span class="sc-tag">Done</span><span class="sc-tx">Finished</span></div>');
  htmlIncludes(html, '<div class="sc-row you sc-on"><span class="sc-tag">You</span><span class="sc-tx">Mine</span></div>');
  htmlIncludes(html, '<div class="sc-row next"><span class="sc-tag">Claude</span><span class="sc-tx">Then Claude</span></div>');
  htmlIncludes(html, '<div class="sc-row stop"><span class="sc-tag">Blocked</span><span class="sc-tx">Blocked</span></div>');
  htmlIncludes(html, '<div class="sc-row idle"><span class="sc-tag">Later</span><span class="sc-tx">Later</span></div>');
  htmlIncludes(html, '<div class="sc-row idle"><span class="sc-tag">Later</span><span class="sc-tx">Bogus</span></div>');
  htmlIncludes(html, '<div class="sc-row idle"><span class="sc-tag">Later</span><span class="sc-tx">Missing state</span></div>');
});

test('rows handles markdown, custom tags, hot overrides, cost, ignored buttons and missing fields', () => {
  const env = createRendererEnv();
  const html = env.renderHtml({
    blocks: [{
      type: 'rows',
      rows: [
        { state: 'you', text: 'Try **mic**', cost: '2 min', effort: 1 },
        { state: 'you', text: 'Custom **tag**', tag: '**Mine** <x>' },
        { state: 'you', text: 'Not hot', hot: false },
        { state: 'idle', text: 'Hot idle', hot: true },
        { state: 'idle', text: 'Hot zero', hot: 0 },
        { state: 'done', text: 'With buttons', buttons: [{ label: 'Ship it', primary: true }, { label: 'Again' }] },
        { state: 'idle' },
      ],
    }],
  });

  htmlIncludes(html, '<div class="sc-row you sc-on"><span class="sc-tag">You</span><span class="sc-tx">Try <b>mic</b><span class="sc-cost"><i class="ti ti-clock" aria-hidden="true"></i>2 min<i class="sc-e" title="effort 1 of 3" aria-label="effort 1 of 3"><s class="on"></s><s></s><s></s></i></span></span></div>');
  htmlIncludes(html, '<div class="sc-row you sc-on"><span class="sc-tag">**Mine** &lt;x&gt;</span><span class="sc-tx">Custom <b>tag</b></span></div>');
  htmlIncludes(html, '<div class="sc-row you"><span class="sc-tag">You</span><span class="sc-tx">Not hot</span></div>');
  htmlIncludes(html, '<div class="sc-row idle sc-on"><span class="sc-tag">Later</span><span class="sc-tx">Hot idle</span></div>');
  htmlIncludes(html, '<div class="sc-row idle"><span class="sc-tag">Later</span><span class="sc-tx">Hot zero</span></div>');
  htmlIncludes(html, '<div class="sc-row done"><span class="sc-tag">Done</span><span class="sc-tx">With buttons</span></div>');
  htmlIncludes(html, '<div class="sc-row idle"><span class="sc-tag">Later</span><span class="sc-tx"></span></div>');
  htmlExcludes(html, 'Ship it');
  htmlExcludes(html, 'Again');
  assertNoControls(html);

  assert.equal(env.renderHtml({ blocks: [{ type: 'rows', rows: [] }] }, { id: 'rows-empty' }), '<div class="sc-rows"></div>');
});

// ---------------------------------------------------------------------------
// git
// ---------------------------------------------------------------------------

test('git renders branch, worktree, ahead/behind, dirty, merged and asOf in order', () => {
  const env = createRendererEnv();
  const html = env.renderHtml({
    blocks: [{
      type: 'git',
      branch: 'claude/voice-support',
      worktree: 'voice-support-9747e6',
      ahead: 3,
      behind: 2,
      base: 'main',
      dirty: 2,
      dirtyState: 'stop',
      merged: true,
      asOf: 'As of **fetch** at 14:02',
    }],
  });

  assert.equal(
    html,
    '<div><div class="sc-chips" style="gap:6px">'
      + '<span class="sc-kk idle"><i class="ti ti-git-branch" aria-hidden="true"></i><code style="color:var(--text-primary)">claude/voice-support</code></span>'
      + '<span class="sc-kk idle"><i class="ti ti-folders" aria-hidden="true"></i>voice-support-9747e6</span>'
      + '<span class="sc-kk idle"><i class="ti ti-arrow-up" aria-hidden="true"></i>3 ahead</span>'
      + '<span class="sc-kk you"><i class="ti ti-arrow-down" aria-hidden="true"></i>2 behind main</span>'
      + '<span class="sc-kk stop"><i class="ti ti-pencil" aria-hidden="true"></i>2 uncommitted</span>'
      + '<span class="sc-kk idle"><i class="ti ti-git-merge" aria-hidden="true"></i>Merged</span>'
      + '</div>'
      + '<div class="sc-meta" style="margin-top:6px">As of <b>fetch</b> at 14:02</div>'
      + '</div>',
  );
});

test('git covers clean, unmerged, missing base, dirtyState fallback and absent fields', () => {
  const env = createRendererEnv();

  const clean = env.renderHtml({
    blocks: [{ type: 'git', branch: 'main', behind: 1, dirty: 0, merged: false }],
  }, { id: 'git-clean' });
  htmlIncludes(clean, '<span class="sc-kk idle"><i class="ti ti-git-branch" aria-hidden="true"></i><code style="color:var(--text-primary)">main</code></span>');
  htmlIncludes(clean, '<span class="sc-kk you"><i class="ti ti-arrow-down" aria-hidden="true"></i>1 behind main</span>');
  htmlIncludes(clean, '<span class="sc-kk idle"><i class="ti ti-check" aria-hidden="true"></i>Clean</span>');
  htmlIncludes(clean, '<span class="sc-kk idle"><i class="ti ti-git-merge" aria-hidden="true"></i>Not merged</span>');
  htmlExcludes(clean, 'uncommitted');

  const defaults = env.renderHtml({
    blocks: [{ type: 'git', dirty: 1 }],
  }, { id: 'git-dirty-default' });
  htmlIncludes(defaults, '<span class="sc-kk you"><i class="ti ti-pencil" aria-hidden="true"></i>1 uncommitted</span>');

  const customDirtyState = env.renderHtml({
    blocks: [{ type: 'git', dirty: 1, dirtyState: 'done' }],
  }, { id: 'git-dirty-state' });
  htmlIncludes(customDirtyState, '<span class="sc-kk done"><i class="ti ti-pencil" aria-hidden="true"></i>1 uncommitted</span>');

  const invalidDirtyState = env.renderHtml({
    blocks: [{ type: 'git', dirty: 1, dirtyState: 'bogus' }],
  }, { id: 'git-dirty-invalid' });
  htmlIncludes(invalidDirtyState, '<span class="sc-kk you"><i class="ti ti-pencil" aria-hidden="true"></i>1 uncommitted</span>');

  const absent = env.renderHtml({
    blocks: [{ type: 'git', ahead: 0, behind: 0 }],
  }, { id: 'git-absent' });
  assert.equal(absent, '<div><div class="sc-chips" style="gap:6px"></div></div>');
});

test('git escapes branch and worktree text and leaves branch markdown literal', () => {
  const env = createRendererEnv();
  const html = env.renderHtml({
    blocks: [{
      type: 'git',
      branch: 'feat/**main**<x>&"q"',
      worktree: 'wt<1>&',
      ahead: '<b>',
      behind: '<i>',
      base: 'dev&',
      asOf: '**As of** `now` <x>',
    }],
  });

  htmlIncludes(html, '<span class="sc-kk idle"><i class="ti ti-git-branch" aria-hidden="true"></i><code style="color:var(--text-primary)">feat/**main**&lt;x&gt;&amp;&quot;q&quot;</code></span>');
  htmlIncludes(html, '<span class="sc-kk idle"><i class="ti ti-folders" aria-hidden="true"></i>wt&lt;1&gt;&amp;</span>');
  htmlIncludes(html, '<span class="sc-kk idle"><i class="ti ti-arrow-up" aria-hidden="true"></i>&lt;b&gt; ahead</span>');
  htmlIncludes(html, '<span class="sc-kk you"><i class="ti ti-arrow-down" aria-hidden="true"></i>&lt;i&gt; behind dev&amp;</span>');
  htmlIncludes(html, '<div class="sc-meta" style="margin-top:6px"><b>As of</b> <code>now</code> &lt;x&gt;</div>');
  htmlNotMatch(html, /<b>main<\/b>/);
});

// ---------------------------------------------------------------------------
// pr
// ---------------------------------------------------------------------------

test('pr renders state, number, title, status and meta with icons and fallbacks', () => {
  const env = createRendererEnv();
  const html = env.renderHtml({
    blocks: [{
      type: 'pr',
      state: 'done',
      number: 42,
      title: 'Voice messages',
      status: 'Merged',
      meta: [
        { state: 'done', text: 'Checks **6/6**' },
        { state: 'idle', icon: 'eye', text: 'No review yet' },
        { state: 'stop', text: '<x>' },
        { state: 'you' },
        { text: 'No state' },
      ],
    }],
  });

  htmlIncludes(html, '<div class="sc-box done" style="border-color:var(--l)">');
  htmlIncludes(html, '<div class="sc-pr-h"><i class="ti ti-git-pull-request" aria-hidden="true"></i><code>#42</code><b>Voice messages</b><span class="sc-pill">Merged</span></div>');
  htmlIncludes(html, '<div class="sc-pr-m">'
    + '<span class="done"><i class="ti ti-circle-check" aria-hidden="true"></i>Checks <b>6/6</b></span>'
    + '<span class="idle"><i class="ti ti-eye" aria-hidden="true"></i>No review yet</span>'
    + '<span class="stop"><i class="ti ti-circle-x" aria-hidden="true"></i>&lt;x&gt;</span>'
    + '<span class="you"><i class="ti ti-clock" aria-hidden="true"></i></span>'
    + '<span class="idle"><i class="ti ti-circle-dashed" aria-hidden="true"></i>No state</span>'
    + '</div>');
});

test('pr handles empty meta, invalid state and escaping', () => {
  const env = createRendererEnv();

  const emptyMeta = env.renderHtml({
    blocks: [{ type: 'pr', state: 'bogus', number: 7, title: 'T', status: 'Draft', meta: [] }],
  }, { id: 'pr-empty-meta' });
  htmlIncludes(emptyMeta, '<div class="sc-box next" style="border-color:var(--l)">');
  htmlIncludes(emptyMeta, '<span class="sc-pill">Draft</span>');
  htmlExcludes(emptyMeta, 'sc-pr-m');

  const escaped = env.renderHtml({
    blocks: [{
      type: 'pr',
      state: 'you',
      number: 'a<b>',
      title: '**Voice** & <x>',
      status: '**Open**',
      meta: [{ state: 'bogus', text: 'meta **md**' }],
    }],
  }, { id: 'pr-escaped' });
  htmlIncludes(escaped, '<div class="sc-box you" style="border-color:var(--l)">');
  htmlIncludes(escaped, '<code>#a&lt;b&gt;</code><b><b>Voice</b> &amp; &lt;x&gt;</b><span class="sc-pill">**Open**</span>');
  htmlIncludes(escaped, '<span class="idle"><i class="ti ti-circle-dashed" aria-hidden="true"></i>meta <b>md</b></span>');
});

// ---------------------------------------------------------------------------
// checks
// ---------------------------------------------------------------------------

test('checks renders title, all states, icons, scope and evidence', () => {
  const env = createRendererEnv();
  const html = env.renderHtml({
    blocks: [{
      type: 'checks',
      title: 'Ship gate',
      rows: [
        { state: 'done', name: 'Unit tests', scope: 'app/src/test', evidence: '142 passed · 0 failed' },
        { state: 'stop', name: 'Typecheck', scope: 'worker', evidence: '<2> errors' },
        { state: 'you', name: 'On phone', scope: '**device**' },
        { state: 'next', name: 'Loading' },
        { state: 'idle', name: 'Stale' },
        { state: 'bogus', name: 'Bad state' },
        { name: 'Missing state' },
      ],
    }],
  });

  htmlIncludes(html, '<div class="sc-rows sc-ver"><div class="idle"><b>Ship gate</b></div>');
  htmlIncludes(html, '<div class="done"><i class="ti ti-circle-check" aria-hidden="true"></i><span><b>Unit tests</b>app/src/test</span><code>142 passed · 0 failed</code></div>');
  htmlIncludes(html, '<div class="stop"><i class="ti ti-circle-x" aria-hidden="true"></i><span><b>Typecheck</b>worker</span><code>&lt;2&gt; errors</code></div>');
  htmlIncludes(html, '<div class="you"><i class="ti ti-clock" aria-hidden="true"></i><span><b>On phone</b><b>device</b></span></div>');
  htmlIncludes(html, '<div class="next"><i class="ti ti-loader" aria-hidden="true"></i><span><b>Loading</b></span></div>');
  htmlIncludes(html, '<div class="idle"><i class="ti ti-circle-dashed" aria-hidden="true"></i><span><b>Stale</b></span></div>');
  htmlIncludes(html, '<div class="idle"><i class="ti ti-circle-dashed" aria-hidden="true"></i><span><b>Bad state</b></span></div>');
  htmlIncludes(html, '<div class="idle"><i class="ti ti-circle-dashed" aria-hidden="true"></i><span><b>Missing state</b></span></div>');
});

test('checks handles markdown, missing title/fields and an empty row list', () => {
  const env = createRendererEnv();

  const marked = env.renderHtml({
    blocks: [{
      type: 'checks',
      title: 'Ship **gate**',
      rows: [
        { state: 'done', name: '**Unit** tests', scope: '**app**/src', evidence: '**ev** <x>' },
        { state: 'idle' },
      ],
    }],
  }, { id: 'checks-marked' });
  htmlIncludes(marked, '<div class="idle"><b>Ship <b>gate</b></b></div>');
  htmlIncludes(marked, '<div class="done"><i class="ti ti-circle-check" aria-hidden="true"></i><span><b><b>Unit</b> tests</b><b>app</b>/src</span><code>**ev** &lt;x&gt;</code></div>');
  htmlIncludes(marked, '<div class="idle"><i class="ti ti-circle-dashed" aria-hidden="true"></i><span><b></b></span></div>');

  const noTitle = env.renderHtml({
    blocks: [{ type: 'checks', rows: [{ state: 'done', name: 'Only row' }] }],
  }, { id: 'checks-no-title' });
  htmlExcludes(noTitle, '<div class="idle"><b>');
  htmlIncludes(noTitle, '<div class="done"><i class="ti ti-circle-check" aria-hidden="true"></i><span><b>Only row</b></span></div>');

  assert.equal(env.renderHtml({ blocks: [{ type: 'checks', rows: [] }] }, { id: 'checks-empty' }), '<div class="sc-rows sc-ver"></div>');
});

// ---------------------------------------------------------------------------
// proof
// ---------------------------------------------------------------------------

test('proof maps grades to classes and display labels', () => {
  const env = createRendererEnv();
  const html = env.renderHtml({
    blocks: [{
      type: 'proof',
      rows: [
        { grade: 'observed', text: 'Observed text' },
        { grade: 'tested', text: 'Tested text' },
        { grade: 'inferred', text: 'Inferred text' },
        { grade: 'unchecked', text: 'Unchecked text' },
        { grade: 'failed', text: 'Failed text' },
        { text: 'Missing grade' },
      ],
    }],
  });

  assert.equal(
    html,
    '<div class="sc-proof">'
      + '<div><span class="sc-tag done">Observed</span><span>Observed text</span></div>'
      + '<div><span class="sc-tag done">Tested</span><span>Tested text</span></div>'
      + '<div><span class="sc-tag you">Inferred</span><span>Inferred text</span></div>'
      + '<div><span class="sc-tag idle">Unchecked</span><span>Unchecked text</span></div>'
      + '<div><span class="sc-tag stop">Failed</span><span>Failed text</span></div>'
      + '<div><span class="sc-tag idle">Unchecked</span><span>Missing grade</span></div>'
      + '</div>',
  );
});

test('proof handles unknown or uppercase grades, markdown, how, missing fields and an empty row list', () => {
  const env = createRendererEnv();

  const html = env.renderHtml({
    blocks: [{
      type: 'proof',
      rows: [
        { grade: 'Weird', text: 'Mystery' },
        { grade: 'OBSERVED', text: 'Upper' },
        { grade: 'tested', text: '**Bold** & <x>', how: '**ran** on emulator' },
        {},
      ],
    }],
  }, { id: 'proof-edge' });

  htmlIncludes(html, '<div><span class="sc-tag idle">Weird</span><span>Mystery</span></div>');
  htmlIncludes(html, '<div><span class="sc-tag done">Observed</span><span>Upper</span></div>');
  htmlIncludes(html, '<div><span class="sc-tag done">Tested</span><span><b>Bold</b> &amp; &lt;x&gt;</span><span class="sc-meta"><b>ran</b> on emulator</span></div>');
  htmlIncludes(html, '<div><span class="sc-tag idle">Unchecked</span><span></span></div>');

  assert.equal(env.renderHtml({ blocks: [{ type: 'proof', rows: [] }] }, { id: 'proof-empty' }), '<div class="sc-proof"></div>');
});

// ---------------------------------------------------------------------------
// env
// ---------------------------------------------------------------------------

test('env renders state, optional fields and missing-field omissions', () => {
  const env = createRendererEnv();
  const html = env.renderHtml({
    blocks: [{
      type: 'env',
      envs: [
        { state: 'done', name: 'Worker', where: 'production', version: 'db4d737', status: 'Deployed 14:05' },
        { state: 'you', name: 'APK', where: 'phone', status: 'Published' },
        { state: 'idle', name: 'Surface' },
        { state: 'bogus', name: 'Bogus state' },
        { name: 'Missing state' },
        { state: 'next', name: 'No optional' },
        { state: 'stop' },
      ],
    }],
  });

  htmlIncludes(html, '<div class="done"><b>Worker</b><span>production</span><code>db4d737</code><em>Deployed 14:05</em></div>');
  htmlIncludes(html, '<div class="you"><b>APK</b><span>phone</span><em>Published</em></div>');
  htmlIncludes(html, '<div class="idle"><b>Surface</b></div>');
  htmlIncludes(html, '<div class="idle"><b>Bogus state</b></div>');
  htmlIncludes(html, '<div class="idle"><b>Missing state</b></div>');
  htmlIncludes(html, '<div class="next"><b>No optional</b></div>');
  htmlIncludes(html, '<div class="stop"><b></b></div>');

  assert.equal(env.renderHtml({ blocks: [{ type: 'env', envs: [] }] }, { id: 'env-empty' }), '<div class="sc-env"></div>');
});

test('env applies markdown to name/where/status and escapes version', () => {
  const env = createRendererEnv();
  const html = env.renderHtml({
    blocks: [{
      type: 'env',
      envs: [{
        state: 'done',
        name: '**Worker**',
        where: 'prod **east**',
        version: '**v1** <&> "q"',
        status: '**Ready** & <x>',
      }],
    }],
  });

  htmlIncludes(html, '<div class="done"><b><b>Worker</b></b><span>prod <b>east</b></span><code>**v1** &lt;&amp;&gt; &quot;q&quot;</code><em><b>Ready</b> &amp; &lt;x&gt;</em></div>');
});

// ---------------------------------------------------------------------------
// diff
// ---------------------------------------------------------------------------

test('diff renders paths, add/del counts and bar widths relative to the largest file', () => {
  const env = createRendererEnv();
  const html = env.renderHtml({
    blocks: [{
      type: 'diff',
      files: [
        { path: 'a.ts', add: 120, del: 40 },
        { path: 'b.ts', add: 30, del: 10 },
        { path: 'empty.ts' },
        { path: 'strings.ts', add: '30', del: '10' },
        { path: 'bold **name**.ts', add: 1, del: 1 },
      ],
    }],
  });

  htmlIncludes(html, '<div><code title="a.ts">a.ts</code><span class="sc-pm"><ins>+120</ins><del>−40</del></span><span class="sc-db"><i style="width:75%"></i><s style="width:25%"></s></span></div>');
  htmlIncludes(html, '<div><code title="b.ts">b.ts</code><span class="sc-pm"><ins>+30</ins><del>−10</del></span><span class="sc-db"><i style="width:19%"></i><s style="width:6%"></s></span></div>');
  htmlIncludes(html, '<div><code title="empty.ts">empty.ts</code><span class="sc-pm"><ins>+0</ins><del>−0</del></span><span class="sc-db"><i style="width:0%"></i><s style="width:0%"></s></span></div>');
  htmlIncludes(html, '<div><code title="strings.ts">strings.ts</code><span class="sc-pm"><ins>+30</ins><del>−10</del></span><span class="sc-db"><i style="width:19%"></i><s style="width:6%"></s></span></div>');
  htmlIncludes(html, '<div><code title="bold **name**.ts">bold **name**.ts</code><span class="sc-pm"><ins>+1</ins><del>−1</del></span><span class="sc-db"><i style="width:1%"></i><s style="width:1%"></s></span></div>');
});

test('diff escapes paths, handles zero/malformed counts, meta and empty files', () => {
  const env = createRendererEnv();

  const escaped = env.renderHtml({
    blocks: [{
      type: 'diff',
      files: [
        { path: 'a"<b>.ts', add: 'nope', del: undefined },
        { path: 'only-del.ts', del: 5 },
      ],
      meta: '**7 files** · +212 −40',
    }],
  }, { id: 'diff-escaped' });
  htmlIncludes(escaped, '<div><code title="a&quot;&lt;b&gt;.ts">a&quot;&lt;b&gt;.ts</code><span class="sc-pm"><ins>+0</ins><del>−0</del></span><span class="sc-db"><i style="width:0%"></i><s style="width:0%"></s></span></div>');
  htmlIncludes(escaped, '<div><code title="only-del.ts">only-del.ts</code><span class="sc-pm"><ins>+0</ins><del>−5</del></span><span class="sc-db"><i style="width:0%"></i><s style="width:100%"></s></span></div>');
  htmlIncludes(escaped, '<div class="sc-meta" style="margin-top:6px"><b>7 files</b> · +212 −40</div>');

  const noMeta = env.renderHtml({
    blocks: [{ type: 'diff', files: [{ path: 'x', add: 2, del: 2 }] }],
  }, { id: 'diff-no-meta' });
  htmlExcludes(noMeta, 'sc-meta');

  assert.equal(env.renderHtml({ blocks: [{ type: 'diff', files: [] }] }, { id: 'diff-empty' }), '<div><div class="sc-diff"></div></div>');
});

// ---------------------------------------------------------------------------
// risk
// ---------------------------------------------------------------------------

test('risk defaults to you and renders title, items, rollback and no copy button', () => {
  const env = createRendererEnv();
  const html = env.renderHtml({
    blocks: [{
      type: 'risk',
      items: [
        { lead: 'Live now:', text: '/voice changed for every client' },
        { text: 'Second', cost: '2 min', effort: 1, meta: 'meta' },
        'plain item',
      ],
      rollback: 'git revert <db4d737> & **nothing**',
    }],
  });

  assert.equal(
    html,
    '<div class="sc-box you" style="border-color:var(--l)">'
      + '<div class="sc-h"><i class="ti ti-shield-exclamation" aria-hidden="true"></i>Risk and rollback</div>'
      + '<div class="sc-li"><span><b>Live now:</b> /voice changed for every client</span></div>'
      + '<div class="sc-li"><span>Second<span class="sc-cost"><i class="ti ti-clock" aria-hidden="true"></i>2 min<i class="sc-e" title="effort 1 of 3" aria-label="effort 1 of 3"><s class="on"></s><s></s><s></s></i></span><div class="sc-meta">meta</div></span></div>'
      + '<div class="sc-li"><span>plain item</span></div>'
      + '<div class="sc-cmd" style="margin-top:10px"><code>git revert &lt;db4d737&gt; &amp; **nothing**</code></div>'
      + '</div>',
  );
  htmlNotMatch(html, /copy/i, 'risk rollback');
  assertNoControls(html);
});

test('risk handles irreversible, explicit states, custom title and missing fields', () => {
  const env = createRendererEnv();

  const irreversible = env.renderHtml({
    blocks: [{ type: 'risk', irreversible: true, items: ['a'] }],
  }, { id: 'risk-irreversible' });
  htmlIncludes(irreversible, '<div class="sc-box stop" style="border-color:var(--l)">');
  htmlIncludes(irreversible, '<div class="sc-h"><i class="ti ti-shield-exclamation" aria-hidden="true"></i>Risk and rollback<span class="sc-pill" style="margin-left:auto">Irreversible</span></div>');
  htmlIncludes(irreversible, '<div class="sc-li"><span>a</span></div>');

  const explicit = env.renderHtml({
    blocks: [{ type: 'risk', irreversible: true, state: 'done', title: '**Custom** & <x>' }],
  }, { id: 'risk-explicit' });
  htmlIncludes(explicit, '<div class="sc-box done" style="border-color:var(--l)">');
  htmlIncludes(explicit, '<div class="sc-h"><i class="ti ti-shield-exclamation" aria-hidden="true"></i><b>Custom</b> &amp; &lt;x&gt;<span class="sc-pill" style="margin-left:auto">Irreversible</span></div>');
  htmlExcludes(explicit, 'sc-li');
  htmlExcludes(explicit, 'sc-cmd');

  const invalid = env.renderHtml({
    blocks: [{ type: 'risk', state: 'bogus', irreversible: false }],
  }, { id: 'risk-invalid' });
  htmlIncludes(invalid, '<div class="sc-box you" style="border-color:var(--l)">');

  const invalidIrreversible = env.renderHtml({
    blocks: [{ type: 'risk', state: 'bogus', irreversible: true }],
  }, { id: 'risk-invalid-irreversible' });
  htmlIncludes(invalidIrreversible, '<div class="sc-box stop" style="border-color:var(--l)">');
});

test('risk shows six items unfolded and folds the rest', () => {
  const env = createRendererEnv();

  const six = env.renderHtml({
    blocks: [{ type: 'risk', items: Array.from({ length: 6 }, (_, i) => `item ${i + 1}`) }],
  }, { id: 'risk-six' });
  htmlExcludes(six, 'sc-fold');
  valueEquals(countMatches(six, /<div class="sc-li">/g), 6, six, 'six unfolded items');

  const seven = env.renderHtml({
    blocks: [{ type: 'risk', items: Array.from({ length: 7 }, (_, i) => `item ${i + 1}`) }],
  }, { id: 'risk-seven' });
  htmlIncludes(seven, '<details class="sc-fold"><summary>1 more<span class="sc-sh"></span></summary>');
  valueEquals(countMatches(seven, /<div class="sc-li">/g), 7, seven, 'seven items including fold');
  assertOrder(seven, [
    '<div class="sc-li"><span>item 6</span></div>',
    '<details class="sc-fold">',
    '<div class="sc-li"><span>item 7</span></div>',
  ], 'risk fold placement');

  const eight = env.renderHtml({
    blocks: [{
      type: 'risk',
      items: Array.from({ length: 8 }, (_, i) => ({ lead: `L${i + 1}`, text: `**item** ${i + 1}` })),
    }],
  }, { id: 'risk-eight' });
  htmlIncludes(eight, '<details class="sc-fold"><summary>2 more<span class="sc-sh"></span></summary>');
  valueEquals(countMatches(eight, /<div class="sc-li">/g), 8, eight, 'eight items including fold');
});

// ---------------------------------------------------------------------------
// cmd
// ---------------------------------------------------------------------------

test('cmd renders read-only escaped code with no copy button', () => {
  const env = createRendererEnv();
  const html = env.renderHtml({
    blocks: [{ type: 'cmd', cmd: 'echo "**not bold**" <tag> & \'q\'' }],
  });

  assert.equal(
    html,
    '<div class="sc-cmd"><code>echo &quot;**not bold**&quot; &lt;tag&gt; &amp; &#39;q&#39;</code></div>',
  );
  htmlNotMatch(html, /copy/i, 'cmd block');
  assertNoControls(html);

  const longCommand = 'find . -name "*.ts" -not -path "./node_modules/*" | xargs grep -n "TODO" | head -50';
  const longHtml = env.renderHtml({ blocks: [{ type: 'cmd', cmd: longCommand }] }, { id: 'cmd-long' });
  assert.equal(
    longHtml,
    `<div class="sc-cmd"><code>${longCommand.replace(/"/g, '&quot;')}</code></div>`,
  );
});

// ---------------------------------------------------------------------------
// edge cases and fixture integration
// ---------------------------------------------------------------------------

test('workflow blocks with only a type render safe defaults', () => {
  const env = createRendererEnv();
  const cases = [
    ['step', '<div class="sc-step you"><span class="sc-pill">Your one next step</span><div class="sc-big"></div></div>'],
    ['track', '<div class="sc-trk"></div>'],
    ['tiles', '<div class="sc-tiles"></div>'],
    ['rows', '<div class="sc-rows"></div>'],
    ['git', '<div><div class="sc-chips" style="gap:6px"></div></div>'],
    ['pr', '<div class="sc-box next" style="border-color:var(--l)"><div class="sc-pr-h"><i class="ti ti-git-pull-request" aria-hidden="true"></i><code>#</code><b></b><span class="sc-pill">Open</span></div></div>'],
    ['checks', '<div class="sc-rows sc-ver"></div>'],
    ['proof', '<div class="sc-proof"></div>'],
    ['env', '<div class="sc-env"></div>'],
    ['diff', '<div><div class="sc-diff"></div></div>'],
    ['risk', '<div class="sc-box you" style="border-color:var(--l)"><div class="sc-h"><i class="ti ti-shield-exclamation" aria-hidden="true"></i>Risk and rollback</div></div>'],
    ['cmd', '<div class="sc-cmd"><code></code></div>'],
  ];

  cases.forEach(([type, expected], index) => {
    const html = env.renderHtml({ blocks: [{ type }] }, { id: `minimal-${type}-${index}` });
    assert.equal(html, expected, `minimal ${type}`);
    assertNoControls(html, `minimal ${type}`);
  });
});

test('malformed entries around workflow blocks are ignored safely', () => {
  const env = createRendererEnv();
  const html = env.renderHtml({
    blocks: [
      null,
      undefined,
      { type: 'bogus' },
      { type: 'cmd', cmd: 'echo hi' },
      { type: 'tiles', tiles: [] },
      {},
    ],
  });

  htmlIncludes(html, '<div class="sc-cmd"><code>echo hi</code></div>');
  htmlIncludes(html, '<div class="sc-tiles"></div>');
  htmlExcludes(html, 'bogus');
  assertNoControls(html);
});

test('single-object list fields normalize to one entry', () => {
  const env = createRendererEnv();
  const cases = [
    ['step', { checks: 'one check' }, '<div class="sc-ck"><span class="sc-box2" aria-hidden="true"></span>one check</div>'],
    ['track', { stages: { label: 'Solo', state: 'done' } }, '<div class="done"><i class="sc-dot2"><i class="ti ti-check" aria-hidden="true"></i></i>Solo</div>'],
    ['tiles', { tiles: { state: 'done', label: 'One', value: 1 } }, '<div class="sc-tile done">One<strong>1</strong></div>'],
    ['rows', { rows: { state: 'you', text: 'Solo' } }, '<div class="sc-row you sc-on"><span class="sc-tag">You</span><span class="sc-tx">Solo</span></div>'],
    ['checks', { rows: { state: 'done', name: 'Solo' } }, '<div class="done"><i class="ti ti-circle-check" aria-hidden="true"></i><span><b>Solo</b></span></div>'],
    ['proof', { rows: { grade: 'tested', text: 'Solo' } }, '<div><span class="sc-tag done">Tested</span><span>Solo</span></div>'],
    ['env', { envs: { state: 'idle', name: 'Solo' } }, '<div class="idle"><b>Solo</b></div>'],
    ['diff', { files: { path: 'solo.ts', add: 1, del: 1 } }, '<div><code title="solo.ts">solo.ts</code><span class="sc-pm"><ins>+1</ins><del>−1</del></span><span class="sc-db"><i style="width:50%"></i><s style="width:50%"></s></span></div>'],
  ];

  cases.forEach(([type, fields, expected], index) => {
    const html = env.renderHtml({ blocks: [{ type, ...fields }] }, { id: `single-${type}-${index}` });
    htmlIncludes(html, expected, `single-object ${type}`);
  });
});

test('malformed null nested entries in workflow list fields throw in the current renderer (known limitation, follow-up #15)', () => {
  const env = createRendererEnv();
  const cases = [
    ['step checks', { type: 'step', checks: [null] }],
    ['track stages', { type: 'track', stages: [null] }],
    ['tiles tiles', { type: 'tiles', tiles: [null] }],
    ['rows rows', { type: 'rows', rows: [null] }],
    ['checks rows', { type: 'checks', rows: [null] }],
    ['proof rows', { type: 'proof', rows: [null] }],
    ['env envs', { type: 'env', envs: [null] }],
    ['diff files', { type: 'diff', files: [null] }],
    ['risk items', { type: 'risk', items: [null] }],
  ];

  cases.forEach(([label, block], index) => {
    // Ticket #9 asks malformed specs to degrade gracefully, but the shipped renderer
    // dereferences nested entries without a guard. Pin the throw as current behavior.
    // Follow-up: #15 tracks fixing this in the renderer.
    assert.throws(
      () => env.renderCard({ blocks: [block] }, { id: `malformed-workflow-${index}` }),
      { name: 'TypeError' },
      `${label}: current renderer throws on a null nested entry (known limitation, follow-up #15)`,
    );
  });
});

test('primitive malformed nested entries in workflow list fields render empty/default fields', () => {
  const env = createRendererEnv();
  const cases = [
    ['step checks', { type: 'step', checks: [42] }, '<div class="sc-step you"><span class="sc-pill">Your one next step</span><div class="sc-big"></div><div class="sc-ck"><span class="sc-box2" aria-hidden="true"></span>42</div></div>'],
    ['track stages', { type: 'track', stages: ['x'] }, '<div class="sc-trk"><div class="idle"><i class="sc-dot2"></i></div></div>'],
    ['tiles tiles', { type: 'tiles', tiles: [42] }, '<div class="sc-tiles"><div class="sc-tile idle"><strong></strong></div></div>'],
    ['rows rows', { type: 'rows', rows: [42] }, '<div class="sc-rows"><div class="sc-row idle"><span class="sc-tag">Later</span><span class="sc-tx"></span></div></div>'],
    ['checks rows', { type: 'checks', rows: [42] }, '<div class="sc-rows sc-ver"><div class="idle"><i class="ti ti-circle-dashed" aria-hidden="true"></i><span><b></b></span></div></div>'],
    ['proof rows', { type: 'proof', rows: [42] }, '<div class="sc-proof"><div><span class="sc-tag idle">Unchecked</span><span></span></div></div>'],
    ['env envs', { type: 'env', envs: [42] }, '<div class="sc-env"><div class="idle"><b></b></div></div>'],
    ['diff files', { type: 'diff', files: [42] }, '<div><div class="sc-diff"><div><code title=""></code><span class="sc-pm"><ins>+0</ins><del>−0</del></span><span class="sc-db"><i style="width:0%"></i><s style="width:0%"></s></span></div></div></div>'],
  ];

  cases.forEach(([label, block, expected], index) => {
    const html = env.renderHtml({ blocks: [block] }, { id: `primitive-workflow-${index}` });
    valueEquals(html, expected, html, `${label}: current renderer output`);
  });
});

test('workflow blocks render from the shared fixtures', () => {
  const trackEnv = createRendererEnv();
  const trackHtml = trackEnv.renderHtml(progressTrack);
  htmlIncludes(trackHtml, '<div class="sc-trk">');
  htmlIncludes(trackHtml, '<div class="done"><i class="sc-dot2"><i class="ti ti-check" aria-hidden="true"></i></i>Built</div>');

  const scoreEnv = createRendererEnv();
  const scoreHtml = scoreEnv.renderHtml(scoreboardRows);
  htmlIncludes(scoreHtml, '<div class="sc-tiles">');
  htmlIncludes(scoreHtml, '<div class="sc-tile done">Done<strong>3</strong></div>');
  htmlIncludes(scoreHtml, '<div class="sc-row you sc-on"><span class="sc-tag">You</span><span class="sc-tx"><b>Try the mic on the phone</b>');

  const shipEnv = createRendererEnv();
  const shipHtml = shipEnv.renderHtml(shipCheck);
  htmlIncludes(shipHtml, '<span class="sc-kk idle"><i class="ti ti-git-branch" aria-hidden="true"></i><code style="color:var(--text-primary)">claude/voice-support</code></span>');
  htmlIncludes(shipHtml, '<code>#42</code><b>Voice messages on the planning page</b>');
  htmlIncludes(shipHtml, '<div class="idle"><b>Ship gate</b></div>');
  htmlIncludes(shipHtml, '<div class="done"><b>Worker</b><span>production</span><code>db4d737</code><em>Deployed 14:05</em></div>');

  const reviewEnv = createRendererEnv();
  const reviewHtml = reviewEnv.renderHtml(readyForReview);
  htmlIncludes(reviewHtml, '<div class="sc-diff">');
  htmlIncludes(reviewHtml, '<div><span class="sc-tag done">Observed</span><span>Mic posts WAV, text comes back</span>');
  htmlIncludes(reviewHtml, '<div class="sc-box you" style="border-color:var(--l)">');

  const reportEnv = createRendererEnv();
  const reportHtml = reportEnv.renderHtml(reportAndReorder);
  htmlIncludes(reportHtml, '<span class="sc-pill">Test on the phone</span>');
  htmlIncludes(reportHtml, '<div class="sc-hint">Reply with what worked, what broke and what you didn\'t try.</div>');
});
