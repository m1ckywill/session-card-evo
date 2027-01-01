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
  headerLoad,
} = require('./helpers/assert-html');
const { questions } = require('./fixtures');

function questionNumbers(html) {
  return [...html.matchAll(/<span class="sc-qn">(\d+)<\/span>/g)].map((match) => match[1]);
}

function assertNoControls(html, label = 'rendered HTML') {
  htmlNotMatch(html, /<(button|input|textarea|form)\b/i, label);
}

test('decide renders a numbered read-only question with lettered options and a recommendation', () => {
  const env = createRendererEnv();
  const html = env.renderHtml({
    blocks: [{
      type: 'decide',
      title: 'Should “UI,” work on the planning page?',
      other: true,
      options: [
        { label: 'Yes, same rule', why: 'Consistent; small risk of accidental UI changes', rec: true },
        { label: 'No', why: 'Planning stays focused on answers' },
      ],
    }],
  });

  htmlIncludes(html, '<div class="sc-q you"><div class="sc-qt"><span class="sc-qn">1</span>Should “UI,” work on the planning page?</div>');
  htmlIncludes(html, '<div class="sc-op sc-rec"><span class="sc-ol">a</span><span><b>Yes, same rule</b> <span class="sc-pill you">Recommended</span><span class="sc-ow">Consistent; small risk of accidental UI changes</span></span></div>');
  htmlIncludes(html, '<div class="sc-op"><span class="sc-ol">b</span><span><b>No</b><span class="sc-ow">Planning stays focused on answers</span></span></div>');
  htmlIncludes(html, '<div class="sc-hint">Reply “1a”, or say what you want instead.</div>');
  valueEquals(countMatches(html, /class="sc-op sc-rec"/g), 1, html, 'recommended option count');
  assertNoControls(html);
});

test('decide supports plain options, defaults and non-first recommendations', () => {
  const env = createRendererEnv();

  const plain = env.renderHtml({
    blocks: [{ type: 'decide', title: 'Plain', options: ['First', 'Second'] }],
  }, { id: 'decide-plain' });
  htmlIncludes(plain, '<div class="sc-op"><span class="sc-ol">a</span><span><b>First</b></span></div>');
  htmlIncludes(plain, '<div class="sc-op"><span class="sc-ol">b</span><span><b>Second</b></span></div>');
  htmlIncludes(plain, '<div class="sc-hint">Reply “1a”.</div>');
  htmlExcludes(plain, 'sc-rec');
  htmlExcludes(plain, 'Recommended');
  htmlExcludes(plain, 'say what you want instead');

  const secondRec = env.renderHtml({
    blocks: [{
      type: 'decide',
      title: 'Second',
      options: [{ label: 'First' }, { label: 'Second', rec: true }, { label: 'Third', rec: true }],
    }],
  }, { id: 'decide-second-rec' });
  htmlIncludes(secondRec, '<div class="sc-op"><span class="sc-ol">a</span><span><b>First</b></span></div>');
  htmlIncludes(secondRec, '<div class="sc-op sc-rec"><span class="sc-ol">b</span><span><b>Second</b> <span class="sc-pill you">Recommended</span></span></div>');
  htmlIncludes(secondRec, '<div class="sc-hint">Reply “1b”.</div>');

  const otherOnly = env.renderHtml({
    blocks: [{
      type: 'decide',
      title: 'Other',
      other: true,
      options: [{ label: 'First' }],
    }],
  }, { id: 'decide-other' });
  htmlIncludes(otherOnly, '<div class="sc-hint">Reply “1a”, or say what you want instead.</div>');
});

test('ask renders one numbered entry per question with suggestions and choice defaults', () => {
  const env = createRendererEnv();
  const html = env.renderHtml({
    blocks: [{
      type: 'ask',
      questions: [
        { text: 'Publish the APK now?', rec: 'yes' },
        { text: 'Update CLAUDE.md?' },
      ],
    }],
  });

  htmlIncludes(html, '<div class="sc-q you"><div class="sc-ql"><span class="sc-qn">1</span><span>Publish the APK now? <span class="sc-ow2">suggested: yes</span></span></div>');
  htmlIncludes(html, '<div class="sc-ql"><span class="sc-qn">2</span><span>Update CLAUDE.md?</span></div>');
  htmlIncludes(html, '<div class="sc-hint">Reply with yes / no / later for each, or just “ok” to take the suggestions.</div>');
  valueEquals(countMatches(html, /class="sc-ow2"/g), 1, html, 'suggestion marker count');
  assertNoControls(html);
});

test('ask lowercases custom choices in the hint', () => {
  const env = createRendererEnv();
  const html = env.renderHtml({
    blocks: [{
      type: 'ask',
      questions: [{ text: 'Ship it?' }],
      choices: ['Ship', 'Hold', 'Postpone'],
    }],
  });

  htmlIncludes(html, '<div class="sc-hint">Reply with ship / hold / postpone for each, or just “ok” to take the suggestions.</div>');
});

test('reply renders a numbered question with an optional example hint', () => {
  const env = createRendererEnv();

  const withPlaceholder = env.renderHtml({
    blocks: [{ type: 'reply', title: 'Anything else?', placeholder: 'Optional' }],
  }, { id: 'reply-example' });
  htmlIncludes(withPlaceholder, '<div class="sc-q you"><div class="sc-qt"><span class="sc-qn">1</span>Anything else?</div><div class="sc-hint">For example: Optional</div></div>');
  assertNoControls(withPlaceholder);

  const withoutPlaceholder = env.renderHtml({
    blocks: [{ type: 'reply', title: 'Only a title' }],
  }, { id: 'reply-no-example' });
  htmlIncludes(withoutPlaceholder, '<div class="sc-q you"><div class="sc-qt"><span class="sc-qn">1</span>Only a title</div></div>');
  htmlExcludes(withoutPlaceholder, 'For example');
  htmlExcludes(withoutPlaceholder, 'sc-hint');
  assertNoControls(withoutPlaceholder);
});

test('approve renders a numbered title, optional text and fixed hint', () => {
  const env = createRendererEnv();

  const withText = env.renderHtml({
    blocks: [{
      type: 'approve',
      title: 'Voice replies with ElevenLabs, text fallback',
      text: 'Check the fallback stays text-only.',
    }],
  }, { id: 'approve-text' });
  htmlIncludes(withText, '<div class="sc-q you"><div class="sc-qt"><span class="sc-qn">1</span>Voice replies with ElevenLabs, text fallback</div><div class="sc-li">Check the fallback stays text-only.</div><div class="sc-hint">Reply approve, approve with a change, or no.</div></div>');
  assertNoControls(withText);

  const withoutText = env.renderHtml({
    blocks: [{ type: 'approve', title: 'Approve this' }],
  }, { id: 'approve-no-text' });
  htmlIncludes(withoutText, '<div class="sc-q you"><div class="sc-qt"><span class="sc-qn">1</span>Approve this</div><div class="sc-hint">Reply approve, approve with a change, or no.</div></div>');
  htmlExcludes(withoutText, '<div class="sc-li">');
  assertNoControls(withoutText);
});

test('rank renders numbered items with a default or custom title', () => {
  const env = createRendererEnv();

  const defaults = env.renderHtml({
    blocks: [{
      type: 'rank',
      items: ['Publish the APK', { label: 'Update CLAUDE.md' }, 'Add vocab words'],
    }],
  }, { id: 'rank-default-title' });
  htmlIncludes(defaults, '<div class="sc-q you"><div class="sc-qt"><span class="sc-qn">1</span>What first?</div>');
  htmlIncludes(defaults, '<div class="sc-ql"><span class="sc-ol">1</span><span>Publish the APK</span></div>');
  htmlIncludes(defaults, '<div class="sc-ql"><span class="sc-ol">2</span><span>Update CLAUDE.md</span></div>');
  htmlIncludes(defaults, '<div class="sc-ql"><span class="sc-ol">3</span><span>Add vocab words</span></div>');
  htmlIncludes(defaults, '<div class="sc-hint">Reply with the order you want, e.g. “2 1 3”, leaving out any to drop.</div>');
  assertNoControls(defaults);

  const custom = env.renderHtml({
    blocks: [{ type: 'rank', title: 'What next?', items: ['One'] }],
  }, { id: 'rank-custom-title' });
  htmlIncludes(custom, '<div class="sc-qt"><span class="sc-qn">1</span>What next?</div>');
  assertNoControls(custom);
});

test('park renders open threads in the idle state without a question number', () => {
  const env = createRendererEnv();
  const html = env.renderHtml({
    blocks: [{
      type: 'park',
      items: [{ text: 'Beeper send flow' }, { text: 'Run the email rules eval' }],
    }],
  });

  htmlIncludes(html, '<div class="sc-q idle"><div class="sc-qt">Still open</div>');
  htmlIncludes(html, '<div class="sc-ql"><span class="sc-ar">·</span><span>Beeper send flow</span></div>');
  htmlIncludes(html, '<div class="sc-ql"><span class="sc-ar">·</span><span>Run the email rules eval</span></div>');
  htmlIncludes(html, '<div class="sc-hint">Say now, park or drop for each, or “park all”.</div>');
  htmlExcludes(html, 'sc-qn');
  htmlExcludes(html, 'sc-q you');
  assertNoControls(html);
});

test('question numbers run across mixed blocks while park consumes none', () => {
  const env = createRendererEnv();
  const html = env.renderHtml({
    blocks: [
      { type: 'decide', title: 'Decide title', options: ['A'] },
      { type: 'ask', questions: [{ text: 'Ask first' }, { text: 'Ask second' }] },
      { type: 'park', items: [{ text: 'Parked thread' }] },
      { type: 'reply', title: 'Reply title' },
      { type: 'approve', title: 'Approve title' },
      { type: 'rank', title: 'Rank title', items: ['One'] },
      { type: 'ask', questions: [{ text: 'Ask last' }] },
    ],
  });

  assert.deepEqual(questionNumbers(html), ['1', '2', '3', '4', '5', '6', '7']);
  const markers = [
    'Decide title',
    'Ask first',
    'Ask second',
    'Parked thread',
    'Reply title',
    'Approve title',
    'Rank title',
    'Ask last',
  ];
  const positions = markers.map((marker) => html.indexOf(marker));
  positions.forEach((position, index) => {
    assert.notEqual(position, -1, `${markers[index]} should be rendered\n${html}`);
    if (index > 0) {
      assert.ok(position > positions[index - 1], `${markers[index]} should render after ${markers[index - 1]}\n${html}`);
    }
  });
  valueEquals(countMatches(html, /class="sc-q idle"/g), 1, html, 'park block count');
  valueEquals(countMatches(html, /class="sc-q you"/g), 6, html, 'numbered question block count');
});

test('question numbering restarts on redraw', () => {
  const env = createRendererEnv();
  const target = env.mount('sc');
  const spec = {
    blocks: [
      { type: 'decide', title: 'Decide', options: ['A'] },
      { type: 'ask', questions: [{ text: 'Ask' }] },
    ],
  };

  env.window.SessionCard.render(target, spec);
  assert.deepEqual(questionNumbers(target.innerHTML), ['1', '2']);

  env.window.SessionCard.render(target, spec);
  const fresh = env.document.getElementById('sc');
  assert.notEqual(fresh, target);
  assert.deepEqual(questionNumbers(fresh.innerHTML), ['1', '2']);
  valueEquals(fresh.innerHTML, target.innerHTML, fresh.innerHTML, 'redraw should match first render');
});

test('questions fixture renders its four numbered questions without controls', () => {
  const env = createRendererEnv();
  const html = env.renderHtml(questions);

  assert.deepEqual(questionNumbers(html), ['1', '2', '3', '4']);
  htmlIncludes(html, 'Should “UI,” work on the planning page?');
  htmlIncludes(html, 'Publish the APK now?');
  htmlIncludes(html, 'Update CLAUDE.md?');
  htmlIncludes(html, 'Voice replies with ElevenLabs, text fallback');
  valueEquals(countMatches(html, /class="sc-q you"/g), 3, html, 'question block count');
  assertNoControls(html);
});

test('actions blocks render nothing and legacy button payloads do not leak', () => {
  const env = createRendererEnv();
  const html = env.renderHtml({
    title: 'Actions only',
    blocks: [{
      type: 'actions',
      buttons: [
        { label: 'Ship it', send: 'legacy-send', primary: true, value: 'legacy-value' },
        { label: 'Help me decide', send: 'legacy-help' },
      ],
      q: 'legacy-q',
      value: 'legacy-value',
      send: 'legacy-send',
    }],
  });

  htmlIncludes(html, '<span class="sc-tt">Actions only</span>');
  htmlExcludes(html, 'sc-body');
  htmlExcludes(html, 'Ship it');
  htmlExcludes(html, 'Help me decide');
  htmlExcludes(html, 'legacy-');
  assertNoControls(html);
});

test('actions primary still contributes to the load fallback without rendering a control', () => {
  const env = createRendererEnv();
  const html = env.renderHtml({
    title: 'Waiting on go',
    blocks: [
      { type: 'banner', state: 'you' },
      { type: 'actions', buttons: [{ label: 'Ship it', send: 'Go.', primary: true }] },
    ],
  });

  valueEquals(headerLoad(html), '1 thing · say go', html, 'load fallback');
  htmlExcludes(html, 'Ship it');
  htmlExcludes(html, 'sc-body');
  assertNoControls(html);
});

test('legacy interactive fields are ignored across question and row blocks', () => {
  const env = createRendererEnv();
  const html = env.renderHtml({
    title: 'Legacy fields',
    blocks: [
      { type: 'banner', state: 'you' },
      {
        type: 'rows',
        rows: [{
          state: 'you',
          text: 'Try the mic on the phone',
          buttons: [{ label: 'Works', send: 'legacy-send', value: 'legacy-value' }],
        }],
      },
      {
        type: 'actions',
        buttons: [{ label: 'Ship it', send: 'legacy-send', primary: true }],
        q: 'legacy-q',
        value: 'legacy-value',
      },
      {
        type: 'decide',
        title: 'Decide legacy',
        options: ['Option A', 'Option B'],
        q: 'legacy-q',
        value: 'legacy-value',
        send: 'legacy-send',
      },
      {
        type: 'park',
        items: [{ text: 'Open thread', q: 'legacy-q' }],
        parkAll: true,
        q: 'legacy-q',
      },
      { type: 'ask', questions: [{ text: 'Ask legacy' }], q: 'legacy-q', value: 'legacy-value' },
      { type: 'reply', title: 'Reply legacy', q: 'legacy-q', value: 'legacy-value', send: 'legacy-send' },
      { type: 'approve', title: 'Approve legacy', q: 'legacy-q', value: 'legacy-value', send: 'legacy-send' },
      { type: 'rank', title: 'Rank legacy', items: ['Ranked one'], q: 'legacy-q', value: 'legacy-value', send: 'legacy-send' },
    ],
  });

  htmlIncludes(html, 'Try the mic on the phone');
  htmlIncludes(html, 'Open thread');
  htmlIncludes(html, 'Decide legacy');
  htmlIncludes(html, 'Ask legacy');
  htmlIncludes(html, 'Reply legacy');
  htmlIncludes(html, 'Approve legacy');
  htmlIncludes(html, 'Rank legacy');
  htmlExcludes(html, 'Works');
  htmlExcludes(html, 'Ship it');
  htmlExcludes(html, 'legacy-');
  assertNoControls(html);
});

test('unknown and malformed block entries are ignored without disturbing question numbering', () => {
  const env = createRendererEnv();
  const spec = {
    blocks: [
      null,
      undefined,
      'not a block',
      42,
      {},
      { type: 'unknown' },
      { type: 'actions', buttons: [{ label: 'Ship it', primary: true }] },
      { type: 'decide', title: 'First', options: ['A'] },
      { type: 'bogus', text: 'ignored' },
      [],
      { type: 'ask', questions: [{ text: 'Second' }, { text: 'Third' }] },
      { type: 'park', items: [{ text: 'Parked' }] },
      { type: 'reply', title: 'Fourth' },
    ],
  };

  let root;
  assert.doesNotThrow(() => {
    root = env.renderCard(spec);
  });
  const html = root.innerHTML;

  assert.deepEqual(questionNumbers(html), ['1', '2', '3', '4']);
  htmlIncludes(html, 'First');
  htmlIncludes(html, 'Second');
  htmlIncludes(html, 'Third');
  htmlIncludes(html, 'Parked');
  htmlIncludes(html, 'Fourth');
  htmlExcludes(html, 'Ship it');
  htmlExcludes(html, 'ignored');
  assertNoControls(html);
});

test('unknown-only and malformed block entries render an empty card', () => {
  const env = createRendererEnv();
  let root;
  assert.doesNotThrow(() => {
    root = env.renderCard({
      blocks: [
        null,
        undefined,
        { type: 'unknown' },
        { type: 'bogus' },
        { type: 'actions', buttons: [{ label: 'Ship it', primary: true }] },
        {},
        [],
      ],
    }, { id: 'malformed-only' });
  });

  valueEquals(root.innerHTML, '', root.innerHTML, 'malformed-only HTML');
  assertNoControls(root.innerHTML);
});

test('question blocks render defaults when optional fields are missing', () => {
  const env = createRendererEnv();
  const cases = [
    [
      'decide without options',
      { type: 'decide', title: 'Empty decide' },
      '<div class="sc-q you"><div class="sc-qt"><span class="sc-qn">1</span>Empty decide</div><div class="sc-hint">Reply “1a”.</div></div>',
    ],
    [
      'ask without questions or choices',
      { type: 'ask' },
      '<div class="sc-q you"><div class="sc-hint">Reply with yes / no / later for each, or just “ok” to take the suggestions.</div></div>',
    ],
    [
      'reply without placeholder',
      { type: 'reply', title: 'Empty reply' },
      '<div class="sc-q you"><div class="sc-qt"><span class="sc-qn">1</span>Empty reply</div></div>',
    ],
    [
      'approve without text',
      { type: 'approve', title: 'Empty approve' },
      '<div class="sc-q you"><div class="sc-qt"><span class="sc-qn">1</span>Empty approve</div><div class="sc-hint">Reply approve, approve with a change, or no.</div></div>',
    ],
    [
      'rank without title or items',
      { type: 'rank' },
      '<div class="sc-q you"><div class="sc-qt"><span class="sc-qn">1</span>What first?</div><div class="sc-hint">Reply with the order you want, e.g. “2 1 3”, leaving out any to drop.</div></div>',
    ],
    [
      'park without items',
      { type: 'park' },
      '<div class="sc-q idle"><div class="sc-qt">Still open</div><div class="sc-hint">Say now, park or drop for each, or “park all”.</div></div>',
    ],
  ];

  cases.forEach(([label, block, expected], index) => {
    const html = env.renderHtml({ blocks: [block] }, { id: `defaults-${index}` });
    htmlIncludes(html, expected, label);
    assertNoControls(html, label);
  });

  const askThenReply = env.renderHtml({
    blocks: [{ type: 'ask' }, { type: 'reply', title: 'After empty ask' }],
  }, { id: 'ask-empty-number' });
  assert.deepEqual(questionNumbers(askThenReply), ['1']);
});

test('question blocks apply inline markdown and escape HTML', () => {
  const env = createRendererEnv();
  const html = env.renderHtml({
    blocks: [
      {
        type: 'decide',
        title: 'Pick **one** & <script>',
        options: [
          { label: 'Yes & <x>', why: 'Use `code`', rec: true },
          { label: 'No <y>' },
        ],
      },
      {
        type: 'ask',
        questions: [{ text: 'Ship **now**?', rec: '**yes** <x>' }],
        choices: ['Yes', 'No'],
      },
      {
        type: 'reply',
        title: '**Reply** <x>',
        placeholder: 'Use **words**',
      },
      {
        type: 'approve',
        title: '**Approve** <x>',
        text: '**Details** <x>',
      },
      {
        type: 'rank',
        title: '**Rank** <x>',
        items: ['**One**', { label: 'Two <x>' }],
      },
      {
        type: 'park',
        items: [{ text: '**Parked** <x>' }],
      },
    ],
  });

  htmlIncludes(html, '<div class="sc-qt"><span class="sc-qn">1</span>Pick <b>one</b> &amp; &lt;script&gt;</div>');
  htmlIncludes(html, '<div class="sc-op sc-rec"><span class="sc-ol">a</span><span><b>Yes &amp; &lt;x&gt;</b> <span class="sc-pill you">Recommended</span><span class="sc-ow">Use <code>code</code></span></span></div>');
  htmlIncludes(html, '<span class="sc-qn">2</span><span>Ship <b>now</b>? <span class="sc-ow2">suggested: **yes** &lt;x&gt;</span></span>');
  htmlIncludes(html, '<div class="sc-hint">Reply with yes / no for each, or just “ok” to take the suggestions.</div>');
  htmlIncludes(html, '<div class="sc-qt"><span class="sc-qn">3</span><b>Reply</b> &lt;x&gt;</div><div class="sc-hint">For example: Use <b>words</b></div>');
  htmlIncludes(html, '<div class="sc-qt"><span class="sc-qn">4</span><b>Approve</b> &lt;x&gt;</div><div class="sc-li"><b>Details</b> &lt;x&gt;</div>');
  htmlIncludes(html, '<div class="sc-qt"><span class="sc-qn">5</span><b>Rank</b> &lt;x&gt;</div><div class="sc-ql"><span class="sc-ol">1</span><span><b>One</b></span></div><div class="sc-ql"><span class="sc-ol">2</span><span>Two &lt;x&gt;</span></div>');
  htmlIncludes(html, '<div class="sc-q idle"><div class="sc-qt">Still open</div><div class="sc-ql"><span class="sc-ar">·</span><span><b>Parked</b> &lt;x&gt;</span></div>');
  htmlNotMatch(html, /<script\b|<x\b|<y\b/i);
  assertNoControls(html);
});
