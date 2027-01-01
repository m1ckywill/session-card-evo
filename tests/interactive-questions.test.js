'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createInteractiveEnv } = require('./helpers/interactive-env');
const {
  htmlIncludes,
  htmlExcludes,
  htmlMatch,
  assertNoControls,
  assertOrder,
} = require('./helpers/assert-html');

function questionBlocks() {
  return [
    {
      type: 'decide',
      title: 'Choose path',
      q: 'Path',
      options: ['A', { label: 'B', rec: true, why: 'Faster' }],
    },
    {
      type: 'ask',
      questions: [{ q: 'Deploy?', text: 'Deploy now?', rec: 'Yes' }],
    },
    { type: 'reply', title: 'Anything else?', q: 'Notes' },
    { type: 'approve', title: 'Approve?', q: 'Approval', text: 'Ships v1' },
  ];
}

function previewOf(root) {
  return root.querySelector('.sc-prev').textContent;
}

function sendButton(root) {
  return root.querySelector('[data-send]');
}

test('guard off keeps v3 read-only question markup and no footer', () => {
  const blocks = questionBlocks();
  const baselineEnv = createInteractiveEnv();
  const baseline = baselineEnv.renderHtml({ blocks });

  htmlIncludes(
    baseline,
    '<div class="sc-q you"><div class="sc-qt"><span class="sc-qn">1</span>Choose path</div>',
  );
  htmlIncludes(
    baseline,
    '<div class="sc-ql"><span class="sc-qn">2</span><span>Deploy now? <span class="sc-ow2">suggested: Yes</span></span></div>',
  );
  htmlIncludes(
    baseline,
    '<div class="sc-q you"><div class="sc-qt"><span class="sc-qn">3</span>Anything else?</div></div>',
  );
  htmlIncludes(
    baseline,
    '<div class="sc-q you"><div class="sc-qt"><span class="sc-qn">4</span>Approve?</div><div class="sc-li">Ships v1</div><div class="sc-hint">Reply approve, approve with a change, or no.</div></div>',
  );
  assertNoControls(baseline);
  htmlExcludes(baseline, 'sc-form');
  htmlExcludes(baseline, 'sc-hot');
  htmlExcludes(baseline, 'data-qid');
  htmlExcludes(baseline, 'sc-err');
  htmlExcludes(baseline, 'sc-pv');
  htmlExcludes(baseline, 'sc-prev');
  htmlExcludes(baseline, 'data-send');
  htmlExcludes(baseline, 'data-reset');
  htmlExcludes(baseline, 'Put in my reply');

  for (const value of [false, 0, 1, 'true', null, {}]) {
    const env = createInteractiveEnv();
    const html = env.renderHtml({ ...baselineSpec(blocks), interactive: value });
    assert.equal(html, baseline, `interactive=${JSON.stringify(value)} should remain v3`);
    assertNoControls(html);
  }
});

function baselineSpec(blocks) {
  return { blocks };
}

test('interactive decide renders pre-v3 radios, recommendation, other input and error', () => {
  const env = createInteractiveEnv();
  const html = env.renderHtml({
    interactive: true,
    blocks: [
      {
        type: 'decide',
        title: 'Choose path',
        q: 'Path',
        options: [
          'A',
          { label: 'B', rec: true, why: 'Faster' },
          { label: 'C', value: 'c-val' },
        ],
        other: true,
        otherPlaceholder: 'Custom path',
      },
    ],
  });

  htmlMatch(html, /<div class="sc-box sc-form you sc-hot" data-qid="sc[a-z0-9]+q0">/);
  htmlIncludes(
    html,
    '<div class="sc-qt"><i class="ti ti-arrows-split" aria-hidden="true"></i>Choose path</div>',
  );
  htmlMatch(
    html,
    /<label class="sc-opt"><input type="radio" name="sc[a-z0-9]+q0" value="A"><span><b>A<\/b><\/span><\/label>/,
  );
  htmlMatch(
    html,
    /<label class="sc-opt"><input type="radio" name="sc[a-z0-9]+q0" value="B" data-rec="" checked=""><span><b>B<\/b> <span class="sc-pill you">Recommended<\/span><br>Faster<\/span><\/label>/,
  );
  htmlMatch(
    html,
    /<label class="sc-opt"><input type="radio" name="sc[a-z0-9]+q0" value="c-val"><span><b>C<\/b><\/span><\/label>/,
  );
  htmlIncludes(html, '<input class="sc-in" placeholder="Custom path">');
  htmlIncludes(html, '<div class="sc-err"></div>');
  htmlExcludes(html, 'sc-qn');
  htmlExcludes(html, 'sc-hint');
});

test('interactive ask renders pre-v3 segmented rows with safe defaults and rec matching', () => {
  const env = createInteractiveEnv();
  const html = env.renderHtml({
    interactive: true,
    blocks: [
      {
        type: 'ask',
        questions: [
          { q: 'Deploy?', text: 'Deploy now?', rec: 'yEs', state: 'you' },
          { q: 'Notify?', text: 'Notify team?', required: true, state: 'next' },
        ],
      },
      {
        type: 'ask',
        choices: ['Go', 'Stay'],
        classes: ['you', 'idle'],
        questions: [{ q: 'Mode?', text: 'Which mode?', rec: 'STAY' }],
      },
    ],
  });

  htmlIncludes(html, '<div class="sc-rows sc-form">');
  htmlMatch(
    html,
    /<div class="sc-row you" data-qid="sc[a-z0-9]+q0"><span class="sc-tx">Deploy now\?<\/span><span class="sc-seg"><label class="done"><input type="radio" name="sc[a-z0-9]+q0" value="yes" data-rec="" checked="">Yes<\/label><label class="stop"><input type="radio" name="sc[a-z0-9]+q0" value="no">No<\/label><label class="idle"><input type="radio" name="sc[a-z0-9]+q0" value="later">Later<\/label><\/span><div class="sc-err" style="flex-basis:100%"><\/div><\/div>/,
  );
  htmlMatch(
    html,
    /<div class="sc-row next" data-qid="sc[a-z0-9]+q1"><span class="sc-tx">Notify team\?<\/span><span class="sc-seg"><label class="done"><input type="radio" name="sc[a-z0-9]+q1" value="yes">Yes<\/label><label class="stop"><input type="radio" name="sc[a-z0-9]+q1" value="no">No<\/label><label class="idle"><input type="radio" name="sc[a-z0-9]+q1" value="later">Later<\/label><\/span><div class="sc-err" style="flex-basis:100%"><\/div><\/div>/,
  );
  htmlMatch(
    html,
    /<div class="sc-row you" data-qid="sc[a-z0-9]+q2"><span class="sc-tx">Which mode\?<\/span><span class="sc-seg"><label class="you"><input type="radio" name="sc[a-z0-9]+q2" value="go">Go<\/label><label class="idle"><input type="radio" name="sc[a-z0-9]+q2" value="stay" data-rec="" checked="">Stay<\/label><\/span><div class="sc-err" style="flex-basis:100%"><\/div><\/div>/,
  );
  htmlExcludes(html, 'sc-qn');
});

test('interactive reply renders pre-v3 textarea with rows, placeholder and defaults', () => {
  const env = createInteractiveEnv();
  const html = env.renderHtml({
    interactive: true,
    blocks: [
      {
        type: 'reply',
        title: 'Anything else?',
        q: 'Notes',
        rows: 4,
        placeholder: 'Add context',
        min: 12,
        minMessage: 'Too short',
      },
      { type: 'reply', title: 'Optional note' },
    ],
  });

  htmlMatch(html, /<div class="sc-box sc-form you sc-hot" data-qid="sc[a-z0-9]+q0">/);
  htmlIncludes(
    html,
    '<div class="sc-qt"><i class="ti ti-message" aria-hidden="true"></i>Anything else?</div>',
  );
  htmlMatch(
    html,
    /<textarea class="sc-in" rows="4" placeholder="Add context" aria-label="Anything else\?"><\/textarea><div class="sc-err"><\/div><\/div>/,
  );
  htmlMatch(
    html,
    /<div class="sc-box sc-form you sc-hot" data-qid="sc[a-z0-9]+q1"><div class="sc-qt"><i class="ti ti-message" aria-hidden="true"><\/i>Optional note<\/div><textarea class="sc-in" rows="3" placeholder="" aria-label="Optional note"><\/textarea><div class="sc-err"><\/div><\/div>/,
  );
  htmlExcludes(html, 'sc-qn');
});

test('interactive approve renders safe defaults, tweak field and preselect option', () => {
  const env = createInteractiveEnv();
  const html = env.renderHtml({
    interactive: true,
    blocks: [
      {
        type: 'approve',
        title: 'Approve release?',
        q: 'Approval',
        text: 'Ships v1',
        tweakPlaceholder: 'Describe change',
      },
    ],
  });

  htmlMatch(html, /<div class="sc-box sc-form you sc-hot" data-qid="sc[a-z0-9]+q0">/);
  htmlIncludes(
    html,
    '<div class="sc-qt"><i class="ti ti-file-check" aria-hidden="true"></i>Approve release?</div>',
  );
  htmlIncludes(html, '<div class="sc-li" style="margin-bottom:10px">Ships v1</div>');
  htmlMatch(
    html,
    /<span class="sc-seg"><label class="done"><input type="radio" name="sc[a-z0-9]+q0" value="approved">Approve<\/label><label class="you"><input type="radio" name="sc[a-z0-9]+q0" value="approved with a change">With a tweak<\/label><label class="stop"><input type="radio" name="sc[a-z0-9]+q0" value="rejected">No<\/label><\/span>/,
  );
  htmlIncludes(
    html,
    '<div data-when="approved with a change" hidden=""><input class="sc-in" placeholder="Describe change"></div><div class="sc-err"></div>',
  );

  const preselectEnv = createInteractiveEnv();
  const preselected = preselectEnv.renderHtml({
    interactive: true,
    blocks: [{ type: 'approve', title: 'Approve release?', preselect: true }],
  });
  htmlMatch(
    preselected,
    /<label class="done"><input type="radio" name="sc[a-z0-9]+q0" value="approved" data-rec="" checked="">Approve<\/label>/,
  );
  htmlIncludes(preselected, '<div data-when="approved with a change" hidden=""><input class="sc-in" placeholder="Change…"></div>');
});

test('interactive question blocks add the footer, reset, preview and go lines', () => {
  const env = createInteractiveEnv();
  const html = env.renderHtml({
    interactive: true,
    send: {
      label: 'Add to chat',
      go: 'ship **it**',
      alt: 'hold',
      buttons: [{ label: 'Extra', send: 'extra' }, { label: 'Copy notes', copy: 'notes' }],
    },
    blocks: [{ type: 'reply', title: 'Notes', q: 'Notes' }],
  });

  htmlIncludes(
    html,
    '<div class="sc-goline">Then: <span class="sc-seg"><label class="you"><input type="radio" name="sc',
  );
  htmlMatch(
    html,
    /<label class="you"><input type="radio" name="sc[a-z0-9]+go" data-go="" value="ship \*\*it\*\*" checked="">ship \*\*it\*\*<\/label><label class="idle"><input type="radio" name="sc[a-z0-9]+go" data-go="" value="hold">hold<\/label>/,
  );
  htmlIncludes(
    html,
    '<div class="sc-act"><button type="button" class="sc-go you" data-send="" title="Puts your answers in your message box; press Enter to send">Add to chat</button><button type="button" class="sc-link" data-reset="">Reset to defaults</button>',
  );
  assertOrder(html, [
    'data-reset="">Reset to defaults</button>',
    '<button type="button" class="" data-p="extra" title="Puts this in your message box">Extra</button>',
    '<button type="button" data-copy="notes">Copy notes</button>',
    '</div>',
  ]);
  htmlMatch(
    html,
    /<details class="sc-pv"><summary>Message preview<span class="sc-sh"><\/span><\/summary><div class="sc-prev" aria-live="polite">My answers:\n- Notes: skipped\nship \*\*it\*\*<\/div><\/details>/,
  );

  const defaultEnv = createInteractiveEnv();
  const defaultHtml = defaultEnv.renderHtml({
    interactive: true,
    send: { go: 'ship **now**' },
    blocks: [{ type: 'reply', title: 'Notes' }],
  });
  htmlIncludes(
    defaultHtml,
    '<div class="sc-goline">Ends with “ship <b>now</b>”</div>',
  );
  htmlIncludes(
    defaultHtml,
    '<button type="button" class="sc-go you" data-send="" title="Puts your answers in your message box; press Enter to send">Put in my reply</button>',
  );
  htmlExcludes(defaultHtml, 'Then:');

  const plainEnv = createInteractiveEnv();
  const plainHtml = plainEnv.renderHtml({
    interactive: true,
    blocks: [{ type: 'reply', title: 'Notes' }],
  });
  htmlExcludes(plainHtml, 'sc-goline');
});

test('decide is required by default, accepts other text and can be made optional', () => {
  const env = createInteractiveEnv();
  const root = env.render({
    interactive: true,
    blocks: [
      {
        type: 'decide',
        title: 'Pick',
        q: 'Path',
        options: ['A', 'B'],
      },
    ],
  });

  const firstRadio = root.querySelector('input[type=radio]');
  env.click(sendButton(root));
  assert.equal(env.sendPromptCalls.length, 0);
  assert.equal(root.querySelector('.sc-err').textContent, 'Pick one first.');
  assert.equal(env.document.activeElement, firstRadio);

  env.click(firstRadio);
  env.click(sendButton(root));
  assert.deepEqual(env.sendPromptCalls, [['My answers:\n- Path: A\n']]);
  assert.equal(root.querySelector('.sc-err').textContent, '');

  const otherEnv = createInteractiveEnv();
  const otherRoot = otherEnv.render({
    interactive: true,
    blocks: [
      {
        type: 'decide',
        title: 'Pick',
        q: 'Path',
        options: ['A'],
        other: true,
      },
    ],
  });
  const otherInput = otherRoot.querySelector('.sc-in');
  otherEnv.input(otherInput, 'a custom answer');
  otherEnv.click(sendButton(otherRoot));
  assert.deepEqual(otherEnv.sendPromptCalls, [
    ['My answers:\n- Path: a custom answer\n'],
  ]);

  const optionalEnv = createInteractiveEnv();
  const optionalRoot = optionalEnv.render({
    interactive: true,
    blocks: [
      {
        type: 'decide',
        title: 'Pick',
        q: 'Path',
        options: ['A'],
        required: false,
      },
    ],
  });
  optionalEnv.click(sendButton(optionalRoot));
  assert.deepEqual(optionalEnv.sendPromptCalls, [
    ['My answers:\n- Path: skipped\n'],
  ]);
});

test('ask questions are optional by default and required rows block sending', () => {
  const env = createInteractiveEnv();
  const root = env.render({
    interactive: true,
    blocks: [
      {
        type: 'ask',
        questions: [
          { q: 'Deploy?', text: 'Deploy now?' },
          { q: 'Notify?', text: 'Notify team?', required: true },
        ],
      },
    ],
  });

  const rows = root.querySelectorAll('.sc-row');
  const requiredFirstRadio = rows[1].querySelector('input[type=radio]');
  env.click(sendButton(root));
  assert.equal(env.sendPromptCalls.length, 0);
  assert.deepEqual(
    root.querySelectorAll('.sc-err').map((el) => el.textContent),
    ['', 'Pick one first.'],
  );
  assert.equal(env.document.activeElement, requiredFirstRadio);

  env.click(requiredFirstRadio);
  env.click(sendButton(root));
  assert.deepEqual(env.sendPromptCalls, [
    ['My answers:\n- Deploy?: skipped\n- Notify?: yes\n'],
  ]);
  assert.deepEqual(
    root.querySelectorAll('.sc-err').map((el) => el.textContent),
    ['', ''],
  );
});

test('reply enforces required and minimum length rules and clears errors on input', () => {
  const env = createInteractiveEnv();
  const root = env.render({
    interactive: true,
    blocks: [
      { type: 'reply', title: 'Optional note', q: 'Optional' },
      { type: 'reply', title: 'Required note', q: 'Required', required: true },
      { type: 'reply', title: 'Detailed note', q: 'Detailed', min: 5 },
    ],
  });
  const textareas = root.querySelectorAll('textarea.sc-in');

  env.click(sendButton(root));
  assert.equal(env.sendPromptCalls.length, 0);
  assert.deepEqual(
    root.querySelectorAll('.sc-err').map((el) => el.textContent),
    ['', 'Write a few words first.', 'Write a few words first.'],
  );
  assert.equal(textareas[1].getAttribute('aria-invalid'), 'true');
  assert.equal(textareas[2].getAttribute('aria-invalid'), 'true');
  assert.equal(env.document.activeElement, textareas[1]);

  env.input(textareas[1], 'Ready');
  assert.equal(root.querySelectorAll('.sc-err')[1].textContent, '');
  assert.equal(textareas[1].getAttribute('aria-invalid'), null);

  env.input(textareas[2], 'abc');
  env.click(sendButton(root));
  assert.equal(env.sendPromptCalls.length, 0);
  assert.equal(
    root.querySelectorAll('.sc-err')[2].textContent,
    'A few more words, at least 5 characters.',
  );
  assert.equal(textareas[2].getAttribute('aria-invalid'), 'true');

  env.input(textareas[2], 'abcde');
  assert.equal(root.querySelectorAll('.sc-err')[2].textContent, '');
  env.click(sendButton(root));
  assert.deepEqual(env.sendPromptCalls, [
    ['My answers:\n- Optional: skipped\n- Required: Ready\n- Detailed: abcde\n'],
  ]);

  const customEnv = createInteractiveEnv();
  const customRoot = customEnv.render({
    interactive: true,
    blocks: [
      {
        type: 'reply',
        title: 'Detailed note',
        q: 'Detailed',
        min: 4,
        minMessage: 'Need more detail.',
        required: false,
      },
    ],
  });
  const customTextarea = customRoot.querySelector('textarea.sc-in');
  customEnv.input(customTextarea, 'ab');
  customEnv.click(sendButton(customRoot));
  assert.equal(customEnv.sendPromptCalls.length, 0);
  assert.equal(customRoot.querySelector('.sc-err').textContent, 'Need more detail.');
});

test('approve is not preselected, reveals tweak when chosen and requires tweak text', () => {
  const env = createInteractiveEnv();
  const root = env.render({
    interactive: true,
    blocks: [
      {
        type: 'approve',
        title: 'Approve release?',
        q: 'Approval',
        text: 'Ships v1',
        tweakPlaceholder: 'Describe change',
      },
    ],
  });
  const radios = root.querySelectorAll('input[type=radio]');
  const [approve, tweak, reject] = radios;
  const tweakWrap = root.querySelector('[data-when]');
  const tweakInput = tweakWrap.querySelector('.sc-in');

  assert.equal(approve.checked, false);
  assert.equal(tweak.checked, false);
  assert.equal(reject.checked, false);
  assert.equal(tweakWrap.hidden, true);

  env.click(sendButton(root));
  assert.equal(env.sendPromptCalls.length, 0);
  assert.equal(root.querySelector('.sc-err').textContent, 'Pick one first.');

  env.click(tweak);
  assert.equal(tweakWrap.hidden, false);
  env.click(sendButton(root));
  assert.equal(env.sendPromptCalls.length, 0);
  assert.equal(root.querySelector('.sc-err').textContent, 'Say what to change.');

  env.input(tweakInput, 'use v2');
  assert.equal(root.querySelector('.sc-err').textContent, '');
  assert.equal(tweakInput.getAttribute('aria-invalid'), null);
  env.click(sendButton(root));
  assert.deepEqual(env.sendPromptCalls, [
    ['My answers:\n- Approval: approved with a change. use v2\n'],
  ]);

  const preselectEnv = createInteractiveEnv();
  const preselectRoot = preselectEnv.render({
    interactive: true,
    send: { go: 'go' },
    blocks: [
      { type: 'approve', title: 'Approve release?', q: 'Approval', preselect: true },
    ],
  });
  const preselected = preselectRoot.querySelector('input[value="approved"]');
  assert.equal(preselected.checked, true);
  preselectEnv.click(sendButton(preselectRoot));
  assert.deepEqual(preselectEnv.sendPromptCalls, [
    ['My answers:\n- Approval: approved (as you suggested)\ngo\n'],
  ]);
});

test('live preview composes labels, values, rec markers, skipped, tweak and go choice', () => {
  const env = createInteractiveEnv();
  const root = env.render({
    interactive: true,
    send: { intro: 'Here are my answers:', go: 'ship it', alt: 'hold' },
    blocks: [
      {
        type: 'decide',
        title: 'Pick a path',
        q: 'Path',
        options: [{ label: 'Ship', rec: true }, { label: 'Hold', why: 'wait' }],
        other: true,
      },
      {
        type: 'ask',
        questions: [
          { q: 'Deploy?', text: 'Deploy now?', rec: 'YES' },
          { q: 'Notify?', text: 'Notify team?' },
        ],
      },
      { type: 'reply', title: 'Anything else?', q: 'Notes' },
      { type: 'approve', title: 'Approve release?', q: 'Approval', text: 'Ships v1' },
    ],
  });

  const initial = [
    'Here are my answers:',
    '- Path: Ship (as you suggested)',
    '- Deploy?: yes (as you suggested)',
    '- Notify?: skipped',
    '- Notes: skipped',
    '- Approval: skipped',
    'ship it',
  ].join('\n');
  assert.equal(previewOf(root), initial);

  const decideRadios = root.querySelectorAll('.sc-opt input[type=radio]');
  const decideOther = root.querySelector('[data-qid] .sc-in');
  env.click(decideRadios[1]);
  assert.equal(previewOf(root).split('\n')[1], '- Path: Hold');
  env.input(decideOther, 'via hotfix');
  assert.equal(previewOf(root).split('\n')[1], '- Path: Hold. via hotfix');

  const askRows = root.querySelectorAll('.sc-row');
  env.click(askRows[0].querySelector('input[value="no"]'));
  env.click(askRows[1].querySelector('input[value="yes"]'));
  assert.equal(previewOf(root).split('\n')[2], '- Deploy?: no');
  assert.equal(previewOf(root).split('\n')[3], '- Notify?: yes');

  const replyTextarea = root.querySelector('textarea.sc-in');
  env.input(replyTextarea, 'Looks good');
  assert.equal(previewOf(root).split('\n')[4], '- Notes: Looks good');

  const approveRadios = root.querySelectorAll('.sc-box .sc-seg input[type=radio]');
  const approveTweak = approveRadios.find((el) => el.value === 'approved with a change');
  const approveReject = approveRadios.find((el) => el.value === 'rejected');
  const approveApprove = approveRadios.find((el) => el.value === 'approved');
  const tweakWrap = root.querySelector('[data-when]');
  const tweakInput = tweakWrap.querySelector('.sc-in');

  env.click(approveTweak);
  assert.equal(tweakWrap.hidden, false);
  assert.equal(previewOf(root).split('\n')[5], '- Approval: approved with a change');
  env.input(tweakInput, 'use v2');
  assert.equal(previewOf(root).split('\n')[5], '- Approval: approved with a change. use v2');

  env.click(approveReject);
  assert.equal(tweakWrap.hidden, true);
  assert.equal(previewOf(root).split('\n')[5], '- Approval: rejected');

  env.click(approveApprove);
  assert.equal(previewOf(root).split('\n')[5], '- Approval: approved');

  const altRadio = root.querySelector('input[data-go][value="hold"]');
  const goRadio = root.querySelector('input[data-go][value="ship it"]');
  env.click(altRadio);
  assert.equal(previewOf(root).split('\n').at(-1), 'hold');
  env.click(goRadio);
  assert.equal(previewOf(root).split('\n').at(-1), 'ship it');
});

test('preview uses default intro, fallback labels and omits absent go line', () => {
  const env = createInteractiveEnv();
  const root = env.render({
    interactive: true,
    blocks: [
      { type: 'decide', title: 'Choose path', options: ['A', { label: 'B', rec: true }] },
      {
        type: 'ask',
        questions: [{ text: 'Deploy now?', rec: 'No' }],
      },
      { type: 'reply', title: 'Anything else?' },
      { type: 'approve', title: 'Approve release?' },
    ],
  });

  assert.equal(
    previewOf(root),
    [
      'My answers:',
      '- Choose path: B (as you suggested)',
      '- Deploy now?: no (as you suggested)',
      '- Anything else?: skipped',
      '- Approve release?: skipped',
    ].join('\n'),
  );
});

test('sendPrompt receives exact composed message with trailing newline on click and repeats', () => {
  const env = createInteractiveEnv();
  const root = env.render({
    interactive: true,
    send: { intro: 'My answers:', go: 'go', alt: 'stop' },
    blocks: [
      {
        type: 'decide',
        title: 'Pick',
        q: 'Path',
        options: [{ label: 'Ship', rec: true }, { label: 'Hold' }],
        other: true,
      },
      {
        type: 'ask',
        questions: [{ q: 'Deploy?', text: 'Deploy now?', rec: 'Yes' }],
      },
      { type: 'reply', title: 'Anything else?', q: 'Notes' },
      { type: 'approve', title: 'Approve?', q: 'Approval' },
    ],
  });

  env.input(root.querySelector('[data-qid] .sc-in'), 'now');
  env.input(root.querySelector('textarea.sc-in'), 'Ready');
  env.click(root.querySelector('input[value="approved"]'));
  env.click(root.querySelector('input[data-go][value="stop"]'));

  const message = [
    'My answers:',
    '- Path: Ship (as you suggested). now',
    '- Deploy?: yes (as you suggested)',
    '- Notes: Ready',
    '- Approval: approved',
    'stop',
  ].join('\n');

  const button = sendButton(root);
  env.click(button);
  assert.deepEqual(env.sendPromptCalls, [[`${message}\n`]]);
  assert.equal(button.textContent, 'Added');
  assert.equal(button.dataset.label, 'Put in my reply');
  assert.match(button.innerHTML, /<i class="ti ti-check" aria-hidden="true"><\/i>Added/);

  env.click(button);
  assert.deepEqual(env.sendPromptCalls, [
    [`${message}\n`],
    [`${message}\n`],
  ]);
  assert.ok(env.sendPromptCalls.every(([text]) => text.endsWith('\n')));

  env.advanceTimers(1500);
  assert.equal(button.textContent, 'Put in my reply');
  assert.equal(button.dataset.label, undefined);

  env.click(button);
  assert.equal(env.sendPromptCalls.length, 3);
  assert.deepEqual(env.sendPromptCalls.at(-1), [`${message}\n`]);
});

test('Ctrl/Cmd+Enter submits valid answers and prevents invalid sends', () => {
  const env = createInteractiveEnv();
  const root = env.render({
    interactive: true,
    send: { go: 'done' },
    blocks: [{ type: 'reply', title: 'Notes', q: 'Notes', required: true }],
  });
  const textarea = root.querySelector('textarea.sc-in');

  const emptyKey = env.keydown(textarea, 'Enter', { ctrlKey: true });
  assert.equal(emptyKey, false, 'Ctrl+Enter should prevent default');
  assert.equal(env.sendPromptCalls.length, 0);
  assert.equal(root.querySelector('.sc-err').textContent, 'Write a few words first.');
  assert.equal(env.document.activeElement, textarea);

  env.input(textarea, 'Ship it');
  const plainKey = env.keydown(textarea, 'Enter');
  assert.equal(plainKey, true);
  assert.equal(env.sendPromptCalls.length, 0);

  const ctrlKey = env.keydown(textarea, 'Enter', { ctrlKey: true });
  assert.equal(ctrlKey, false);
  assert.deepEqual(env.sendPromptCalls, [['My answers:\n- Notes: Ship it\ndone\n']]);

  const metaKey = env.keydown(root, 'Enter', { metaKey: true });
  assert.equal(metaKey, false);
  assert.deepEqual(env.sendPromptCalls.at(-1), ['My answers:\n- Notes: Ship it\ndone\n']);
  assert.equal(env.sendPromptCalls.length, 2);
});

test('missing host sendPrompt logs the composed message without throwing', () => {
  const env = createInteractiveEnv({ sendPrompt: false });
  const root = env.render({
    interactive: true,
    blocks: [{ type: 'reply', title: 'Notes', q: 'Notes' }],
  });
  env.input(root.querySelector('textarea.sc-in'), 'Answer');
  assert.doesNotThrow(() => env.click(sendButton(root)));
  assert.equal(env.sendPromptCalls.length, 0);
  assert.ok(env.consoleCalls.some((call) => (
    call.method === 'log'
    && call.args[0] === '[session-card] sendPrompt:'
    && call.args[1] === 'My answers:\n- Notes: Answer'
  )));
  assert.equal(sendButton(root).textContent, 'Added');
});

test('reset redraws defaults, clears typed values and rewires the fresh card', () => {
  const env = createInteractiveEnv();
  const blocks = [
    {
      type: 'decide',
      title: 'Pick',
      q: 'Path',
      options: [{ label: 'Ship', rec: true }, { label: 'Hold' }],
      other: true,
    },
    {
      type: 'ask',
      questions: [{ q: 'Deploy?', text: 'Deploy now?', rec: 'Yes' }],
    },
    { type: 'reply', title: 'Anything else?', q: 'Notes' },
    { type: 'approve', title: 'Approve?', q: 'Approval', preselect: false },
  ];
  env.render({ interactive: true, send: { go: 'go', alt: 'stop' }, blocks });
  const oldRoot = env.document.getElementById('sc');

  const initialPreview = [
    'My answers:',
    '- Path: Ship (as you suggested)',
    '- Deploy?: yes (as you suggested)',
    '- Notes: skipped',
    '- Approval: skipped',
    'go',
  ].join('\n');
  assert.equal(previewOf(oldRoot), initialPreview);

  const decideRadios = oldRoot.querySelectorAll('.sc-opt input[type=radio]');
  env.click(decideRadios[1]);
  env.input(oldRoot.querySelector('[data-qid] .sc-in'), 'x');
  const askRow = oldRoot.querySelector('.sc-row');
  env.click(askRow.querySelector('input[value="no"]'));
  env.input(oldRoot.querySelector('textarea.sc-in'), 'Changed');
  env.click(oldRoot.querySelector('input[value="approved with a change"]'));
  env.input(oldRoot.querySelector('[data-when] .sc-in'), 'Modify');
  env.click(oldRoot.querySelector('input[data-go][value="stop"]'));

  assert.notEqual(previewOf(oldRoot), initialPreview);
  env.click(oldRoot.querySelector('[data-reset]'));

  assert.equal(oldRoot.parentNode, null, 'old root is detached');
  const fresh = env.document.getElementById('sc');
  assert.notEqual(fresh, oldRoot);
  assert.ok(sendButton(fresh), 'fresh interactive footer exists');
  assert.equal(previewOf(fresh), initialPreview);

  const freshDecide = fresh.querySelectorAll('.sc-opt input[type=radio]');
  assert.equal(freshDecide[0].checked, true);
  assert.equal(freshDecide[1].checked, false);
  assert.equal(fresh.querySelector('[data-qid] .sc-in').value, '');
  assert.equal(fresh.querySelector('.sc-row input[value="yes"]').checked, true);
  assert.equal(fresh.querySelector('.sc-row input[value="no"]').checked, false);
  assert.equal(fresh.querySelector('textarea.sc-in').value, '');
  assert.equal(fresh.querySelector('input[value="approved"]').checked, false);
  assert.equal(fresh.querySelector('[data-when]').hidden, true);
  assert.equal(fresh.querySelector('[data-when] .sc-in').value, '');
  assert.equal(fresh.querySelector('input[data-go][value="go"]').checked, true);
  assert.equal(fresh.querySelector('input[data-go][value="stop"]').checked, false);

  env.input(fresh.querySelector('textarea.sc-in'), 'Fresh note');
  assert.match(previewOf(fresh), /- Notes: Fresh note/);
  env.click(fresh.querySelector('input[value="approved with a change"]'));
  assert.equal(fresh.querySelector('[data-when]').hidden, false);

  env.click(oldRoot.querySelector('[data-send]'));
  assert.equal(env.sendPromptCalls.length, 0, 'detached old listeners are gone');

  // Selecting the tweak radio leaves the form invalid until tweak text is supplied.
  env.click(sendButton(fresh));
  assert.equal(env.sendPromptCalls.length, 0);
  const approveWrap = fresh.querySelector('[data-when]').closest('[data-qid]');
  assert.equal(approveWrap.querySelector('.sc-err').textContent, 'Say what to change.');
  env.input(fresh.querySelector('[data-when] .sc-in'), 'done');
  env.click(sendButton(fresh));
  assert.deepEqual(env.sendPromptCalls, [
    [
      [
        'My answers:',
        '- Path: Ship (as you suggested)',
        '- Deploy?: yes (as you suggested)',
        '- Notes: Fresh note',
        '- Approval: approved with a change. done',
        'go',
      ].join('\n') + '\n',
    ],
  ]);
});

test('interactive guard does not emit rank, park or report-step controls when off', () => {
  const blocks = [
    { type: 'rank', title: 'Order', items: ['A', 'B'] },
    { type: 'park', items: [{ q: 'A', text: 'Alpha' }] },
    {
      type: 'step',
      title: 'Run tests',
      report: true,
      checks: [{ text: 'Unit' }, { text: 'E2E' }],
    },
    { type: 'step', title: 'Local step', checks: ['One', 'Two'] },
  ];
  const baseline = createInteractiveEnv().renderHtml({ blocks });
  assertNoControls(baseline);
  htmlExcludes(baseline, 'data-qid');
  htmlExcludes(baseline, 'data-send');
  htmlExcludes(baseline, 'sc-pv');
  for (const value of [false, 0, 1, 'true', null, {}, []]) {
    const html = createInteractiveEnv().renderHtml({ blocks, interactive: value });
    assert.equal(html, baseline, `interactive=${JSON.stringify(value)} should remain v3`);
    assertNoControls(html);
  }
});
