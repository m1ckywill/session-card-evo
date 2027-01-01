'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createInteractiveEnv } = require('./helpers/interactive-env');
const {
  htmlIncludes,
  htmlExcludes,
  htmlMatch,
  assertNoControls,
} = require('./helpers/assert-html');
const { previewOf, sendButton } = require('./helpers/card-queries');
const { assertGuardOffVariants } = require('./helpers/guard-cases');

function reportRadio(root, checkValue, value) {
  return root.querySelectorAll('.sc-ckr')
    .find((r) => r.dataset.v === checkValue)
    .querySelector(`input[value="${value}"]`);
}

test('interactive rank renders reorderable rows with accessible buttons and preview', () => {
  const env = createInteractiveEnv();
  const html = env.renderHtml({
    interactive: true,
    blocks: [
      {
        type: 'rank',
        q: 'Priority',
        title: 'Order',
        items: ['A', { label: 'B', value: 'b-val' }, { label: 'C' }],
      },
    ],
  });

  htmlMatch(html, /<div class="sc-box sc-form next" data-qid="sc[a-z0-9]+q0">/);
  htmlIncludes(
    html,
    '<div class="sc-qt"><i class="ti ti-list-numbers" aria-hidden="true"></i>Order</div>',
  );
  htmlMatch(
    html,
    /<div class="sc-rk" data-v="A"><em>1<\/em><span>A<\/span><button type="button" data-mv="-1" aria-label="Move A up"><i class="ti ti-chevron-up" aria-hidden="true"><\/i><\/button><button type="button" data-mv="1" aria-label="Move A down"><i class="ti ti-chevron-down" aria-hidden="true"><\/i><\/button><button type="button" data-mv="x" aria-label="Drop or restore A"><i class="ti ti-x" aria-hidden="true"><\/i><\/button><\/div>/,
  );
  htmlMatch(
    html,
    /<div class="sc-rk" data-v="b-val"><em>2<\/em><span>B<\/span><button type="button" data-mv="-1" aria-label="Move B up">/,
  );
  htmlMatch(
    html,
    /<div class="sc-rk" data-v="C"><em>3<\/em><span>C<\/span><button type="button" data-mv="-1" aria-label="Move C up">/,
  );
  htmlIncludes(
    html,
    '<div class="sc-prev" aria-live="polite">My answers:\n- Priority: 1) A, 2) b-val, 3) C</div>',
  );
  htmlExcludes(html, 'sc-qn');
  htmlExcludes(html, 'Reply with the order you want');
  assert.ok(env.resolve('[data-send]'));
});

test('interactive rank defaults its label and title', () => {
  const env = createInteractiveEnv();
  const root = env.render({
    interactive: true,
    blocks: [{ type: 'rank', items: ['A', 'B'] }],
  });
  assert.equal(
    previewOf(root),
    'My answers:\n- Order for next steps: 1) A, 2) B',
  );
  htmlIncludes(
    root.innerHTML,
    '<div class="sc-qt"><i class="ti ti-list-numbers" aria-hidden="true"></i>What first?</div>',
  );
});

test('rank moves rows up and down, renumbers them and updates the preview', () => {
  const env = createInteractiveEnv();
  const root = env.render({
    interactive: true,
    blocks: [{ type: 'rank', q: 'Priority', title: 'Order', items: ['A', 'B', 'C'] }],
  });
  const rows = () => root.querySelectorAll('.sc-rk');
  const order = () => rows().map((r) => r.dataset.v);
  const numbers = () => rows().map((r) => r.querySelector('em').textContent);
  const move = (v, dir) => {
    const row = rows().find((r) => r.dataset.v === v);
    env.click(row.querySelector(`[data-mv="${dir}"]`));
  };

  assert.deepEqual(order(), ['A', 'B', 'C']);
  assert.deepEqual(numbers(), ['1', '2', '3']);
  assert.equal(previewOf(root), 'My answers:\n- Priority: 1) A, 2) B, 3) C');

  move('A', '-1');
  assert.deepEqual(order(), ['A', 'B', 'C'], 'top row cannot move up');
  move('C', '1');
  assert.deepEqual(order(), ['A', 'B', 'C'], 'bottom row cannot move down');

  move('A', '1');
  assert.deepEqual(order(), ['B', 'A', 'C']);
  assert.deepEqual(numbers(), ['1', '2', '3']);
  assert.equal(previewOf(root), 'My answers:\n- Priority: 1) B, 2) A, 3) C');

  move('A', '-1');
  assert.deepEqual(order(), ['A', 'B', 'C']);
  assert.equal(previewOf(root), 'My answers:\n- Priority: 1) A, 2) B, 3) C');

  move('C', '-1');
  assert.deepEqual(order(), ['A', 'C', 'B']);
  assert.equal(previewOf(root), 'My answers:\n- Priority: 1) A, 2) C, 3) B');
});

test('rank drops, restores and composes dropped items into the reply', () => {
  const env = createInteractiveEnv();
  const root = env.render({
    interactive: true,
    blocks: [{ type: 'rank', q: 'Priority', title: 'Order', items: ['A', 'B', 'C'] }],
  });
  const rows = () => root.querySelectorAll('.sc-rk');
  const row = (v) => rows().find((r) => r.dataset.v === v);
  const numbers = () => rows().map((r) => r.querySelector('em').textContent);

  env.click(row('B').querySelector('[data-mv="x"]'));
  assert.equal(row('B').classList.contains('off'), true);
  assert.deepEqual(numbers(), ['1', '–', '2']);
  assert.equal(
    previewOf(root),
    'My answers:\n- Priority: 1) A, 2) C; drop: B',
  );

  env.click(row('C').querySelector('[data-mv="-1"]'));
  assert.deepEqual(rows().map((r) => r.dataset.v), ['A', 'C', 'B']);
  assert.deepEqual(numbers(), ['1', '2', '–']);
  assert.equal(
    previewOf(root),
    'My answers:\n- Priority: 1) A, 2) C; drop: B',
  );

  env.click(sendButton(root));
  assert.deepEqual(env.sendPromptCalls, [
    ['My answers:\n- Priority: 1) A, 2) C; drop: B\n'],
  ]);

  env.click(row('B').querySelector('[data-mv="x"]'));
  assert.equal(row('B').classList.contains('off'), false);
  assert.deepEqual(numbers(), ['1', '2', '3']);
  assert.equal(
    previewOf(root),
    'My answers:\n- Priority: 1) A, 2) C, 3) B',
  );

  env.click(sendButton(root));
  assert.deepEqual(env.sendPromptCalls.at(-1), [
    'My answers:\n- Priority: 1) A, 2) C, 3) B\n',
  ]);
});

test('rank composes all-dropped items cleanly and restores partial drop order', () => {
  const env = createInteractiveEnv();
  const root = env.render({
    interactive: true,
    blocks: [{ type: 'rank', q: 'Priority', title: 'Order', items: ['A', 'B'] }],
  });
  const rows = () => root.querySelectorAll('.sc-rk');
  const row = (v) => rows().find((r) => r.dataset.v === v);
  const numbers = () => rows().map((r) => r.querySelector('em').textContent);

  env.click(row('A').querySelector('[data-mv="x"]'));
  env.click(row('B').querySelector('[data-mv="x"]'));
  assert.deepEqual(numbers(), ['–', '–']);
  assert.equal(previewOf(root), 'My answers:\n- Priority: skipped');

  env.click(sendButton(root));
  assert.deepEqual(env.sendPromptCalls, [
    ['My answers:\n- Priority: skipped\n'],
  ]);

  env.click(row('B').querySelector('[data-mv="x"]'));
  assert.deepEqual(numbers(), ['–', '1']);
  assert.equal(previewOf(root), 'My answers:\n- Priority: 1) B; drop: A');

  env.click(sendButton(root));
  assert.deepEqual(env.sendPromptCalls.at(-1), [
    'My answers:\n- Priority: 1) B; drop: A\n',
  ]);
});

test('rank reset restores original order, dropped state and preview', () => {
  const env = createInteractiveEnv();
  env.render({
    interactive: true,
    blocks: [{ type: 'rank', q: 'Priority', title: 'Order', items: ['A', 'B', 'C'] }],
  });
  const oldRoot = env.document.getElementById('sc');
  const oldRows = oldRoot.querySelectorAll('.sc-rk');
  env.click(oldRows[0].querySelector('[data-mv="1"]'));
  env.click(oldRows[2].querySelector('[data-mv="x"]'));
  assert.notEqual(
    previewOf(oldRoot),
    'My answers:\n- Priority: 1) A, 2) B, 3) C',
  );

  env.click(oldRoot.querySelector('[data-reset]'));
  const fresh = env.document.getElementById('sc');
  assert.notEqual(fresh, oldRoot);
  assert.deepEqual(
    fresh.querySelectorAll('.sc-rk').map((r) => r.dataset.v),
    ['A', 'B', 'C'],
  );
  assert.deepEqual(
    fresh.querySelectorAll('.sc-rk em').map((e) => e.textContent),
    ['1', '2', '3'],
  );
  assert.ok(fresh.querySelectorAll('.sc-rk').every((r) => !r.classList.contains('off')));
  assert.equal(
    previewOf(fresh),
    'My answers:\n- Priority: 1) A, 2) B, 3) C',
  );

  env.click(fresh.querySelector('[data-mv="1"]'));
  assert.equal(
    previewOf(fresh),
    'My answers:\n- Priority: 1) B, 2) A, 3) C',
  );
});

test('rank preview and composed reply agree through reorder, partial drop and all-dropped skip', () => {
  const env = createInteractiveEnv();
  const root = env.render({
    interactive: true,
    blocks: [{ type: 'rank', q: 'Priority', title: 'Order', items: ['A', 'B', 'C'] }],
  });
  const rows = () => root.querySelectorAll('.sc-rk');
  const row = (v) => rows().find((r) => r.dataset.v === v);
  const composed = () => {
    env.click(sendButton(root));
    return env.sendPromptCalls.at(-1)[0];
  };

  // Reorder: C moves up, preview and reply agree.
  env.click(row('C').querySelector('[data-mv="-1"]'));
  assert.equal(previewOf(root), 'My answers:\n- Priority: 1) A, 2) C, 3) B');
  assert.equal(composed(), 'My answers:\n- Priority: 1) A, 2) C, 3) B\n');

  // Partial drop: dropped item leaves the numbered list but stays in the drop suffix.
  env.click(row('B').querySelector('[data-mv="x"]'));
  assert.equal(previewOf(root), 'My answers:\n- Priority: 1) A, 2) C; drop: B');
  assert.equal(composed(), 'My answers:\n- Priority: 1) A, 2) C; drop: B\n');

  // All-dropped composes as 'skipped' in both preview and reply.
  env.click(row('A').querySelector('[data-mv="x"]'));
  env.click(row('C').querySelector('[data-mv="x"]'));
  assert.equal(previewOf(root), 'My answers:\n- Priority: skipped');
  assert.equal(composed(), 'My answers:\n- Priority: skipped\n');

  // Restoring one item returns to the partial drop suffix, preview and reply still agree.
  env.click(row('C').querySelector('[data-mv="x"]'));
  assert.equal(previewOf(root), 'My answers:\n- Priority: 1) C; drop: A, B');
  assert.equal(composed(), 'My answers:\n- Priority: 1) C; drop: A, B\n');
});

test('interactive park renders Now/Park/Drop choices with Park suggested and park-all', () => {
  const env = createInteractiveEnv();
  const html = env.renderHtml({
    interactive: true,
    blocks: [
      {
        type: 'park',
        items: [
          { q: 'CI', text: 'Fix CI', state: 'you' },
          { q: 'Docs', text: 'Update docs' },
        ],
        parkAll: 'park everything',
      },
    ],
  });

  htmlIncludes(html, '<div class="sc-rows sc-form">');
  htmlMatch(
    html,
    /<div class="sc-row you" data-qid="sc[a-z0-9]+q0"><span class="sc-tx">Fix CI<\/span><span class="sc-seg"><label class="next"><input type="radio" name="sc[a-z0-9]+q0" value="now">Now<\/label><label class="idle"><input type="radio" name="sc[a-z0-9]+q0" value="park" data-rec="" checked="">Park<\/label><label class="stop"><input type="radio" name="sc[a-z0-9]+q0" value="drop">Drop<\/label><\/span><div class="sc-err" style="flex-basis:100%"><\/div><\/div>/,
  );
  htmlMatch(
    html,
    /<div class="sc-row idle" data-qid="sc[a-z0-9]+q1"><span class="sc-tx">Update docs<\/span><span class="sc-seg"><label class="next"><input type="radio" name="sc[a-z0-9]+q1" value="now">Now<\/label><label class="idle"><input type="radio" name="sc[a-z0-9]+q1" value="park" data-rec="" checked="">Park<\/label><label class="stop"><input type="radio" name="sc[a-z0-9]+q1" value="drop">Drop<\/label><\/span><div class="sc-err" style="flex-basis:100%"><\/div><\/div>/,
  );
  htmlIncludes(
    html,
    '<button type="button" class="" data-p="park everything" title="Puts this in your message box">Park all and stop</button>',
  );
  htmlIncludes(
    html,
    '<div class="sc-prev" aria-live="polite">My answers:\n- CI: park (as you suggested)\n- Docs: park (as you suggested)</div>',
  );

  const noAllEnv = createInteractiveEnv();
  const withoutAll = noAllEnv.renderHtml({
    interactive: true,
    blocks: [{ type: 'park', items: [{ q: 'CI', text: 'Fix CI' }] }],
  });
  htmlExcludes(withoutAll, 'Park all and stop');
  htmlExcludes(withoutAll, 'data-p');
});

test('park choices compose the expected preview and reply', () => {
  const env = createInteractiveEnv();
  const root = env.render({
    interactive: true,
    blocks: [
      {
        type: 'park',
        items: [
          { q: 'CI', text: 'Fix CI' },
          { q: 'Docs', text: 'Update docs' },
          { q: 'Deploy', text: 'Deploy wait' },
        ],
      },
    ],
  });
  const row = (label) => root.querySelectorAll('.sc-row').find((r) => (
    r.querySelector('.sc-tx').textContent.startsWith(label)
  ));

  env.click(row('Fix CI').querySelector('input[value="now"]'));
  env.click(row('Update docs').querySelector('input[value="drop"]'));
  assert.equal(
    previewOf(root),
    [
      'My answers:',
      '- CI: now',
      '- Docs: drop',
      '- Deploy: park (as you suggested)',
    ].join('\n'),
  );

  env.click(row('Deploy wait').querySelector('input[value="park"]'));
  env.click(row('Fix CI').querySelector('input[value="drop"]'));
  assert.equal(
    previewOf(root),
    [
      'My answers:',
      '- CI: drop',
      '- Docs: drop',
      '- Deploy: park (as you suggested)',
    ].join('\n'),
  );

  env.click(sendButton(root));
  assert.deepEqual(env.sendPromptCalls, [
    [
      [
        'My answers:',
        '- CI: drop',
        '- Docs: drop',
        '- Deploy: park (as you suggested)',
      ].join('\n') + '\n',
    ],
  ]);
});

test('park-all sends its text directly and reset restores park defaults', () => {
  const env = createInteractiveEnv();
  env.render({
    interactive: true,
    blocks: [
      {
        type: 'park',
        items: [{ q: 'CI', text: 'Fix CI' }],
        parkAll: 'park all the threads',
      },
    ],
  });
  const oldRoot = env.document.getElementById('sc');
  env.click(oldRoot.querySelector('input[value="now"]'));
  const parkAll = oldRoot.querySelector('button[data-p="park all the threads"]');
  assert.ok(parkAll);
  assert.equal(
    previewOf(oldRoot),
    'My answers:\n- CI: now',
  );

  env.click(parkAll);
  assert.deepEqual(env.sendPromptCalls, [['park all the threads\n']]);
  assert.equal(parkAll.textContent, 'Added');

  env.click(oldRoot.querySelector('[data-reset]'));
  const fresh = env.document.getElementById('sc');
  assert.notEqual(fresh, oldRoot);
  assert.equal(
    previewOf(fresh),
    'My answers:\n- CI: park (as you suggested)',
  );
  assert.equal(fresh.querySelector('input[value="park"]').checked, true);
  assert.equal(fresh.querySelector('input[value="park"]').hasAttribute('data-rec'), true);
  assert.equal(fresh.querySelector('input[value="now"]').checked, false);
});

test('interactive report step renders unset Works/Broken/Didn\'t try radios and feedback', () => {
  const env = createInteractiveEnv();
  const html = env.renderHtml({
    interactive: true,
    blocks: [
      {
        type: 'step',
        title: 'Run phone check',
        report: true,
        q: 'Phone check',
        checks: [{ text: 'Unit' }, { text: 'E2E', value: 'e2e-val' }],
        placeholder: 'What broke?',
      },
    ],
  });

  htmlMatch(html, /<div class="sc-step sc-form you" data-qid="sc[a-z0-9]+q0">/);
  htmlIncludes(html, '<span class="sc-pill">Your one next step</span>');
  htmlIncludes(html, '<div class="sc-big">Run phone check</div>');
  htmlMatch(
    html,
    /<div class="sc-ckr" data-v="Unit"><span>Unit<\/span><span class="sc-seg" role="radiogroup" aria-label="Unit"><label class="done"><input type="radio" name="sc[a-z0-9]+q0c0" value="works">Works<\/label><label class="stop"><input type="radio" name="sc[a-z0-9]+q0c0" value="broken">Broken<\/label><label class="idle"><input type="radio" name="sc[a-z0-9]+q0c0" value="not tried">Didn't try<\/label><\/span><\/div>/,
  );
  htmlMatch(
    html,
    /<div class="sc-ckr" data-v="e2e-val"><span>E2E<\/span><span class="sc-seg" role="radiogroup" aria-label="E2E"><label class="done"><input type="radio" name="sc[a-z0-9]+q0c1" value="works">Works<\/label><label class="stop"><input type="radio" name="sc[a-z0-9]+q0c1" value="broken">Broken<\/label><label class="idle"><input type="radio" name="sc[a-z0-9]+q0c1" value="not tried">Didn't try<\/label><\/span><\/div>/,
  );
  htmlIncludes(
    html,
    '<textarea class="sc-in" rows="2" placeholder="What broke?"></textarea><div class="sc-err"></div>',
  );
  htmlExcludes(html, 'sc-box2');
  htmlExcludes(html, 'Reply with what worked');
  htmlIncludes(
    html,
    '<div class="sc-prev" aria-live="polite">My answers:\n- Phone check: skipped</div>',
  );

  const root = env.resolve('.sc-step');
  const radios = root.querySelectorAll('input[type=radio]');
  assert.equal(radios.length, 6);
  assert.ok(radios.every((r) => !r.checked), 'all report checks start unset');
  assert.ok(radios.every((r) => !r.hasAttribute('data-rec')));

  const defaultEnv = createInteractiveEnv();
  const defaultHtml = defaultEnv.renderHtml({
    interactive: true,
    blocks: [
      {
        type: 'step',
        title: 'Run phone check',
        report: true,
        checks: ['Unit'],
      },
    ],
  });
  htmlIncludes(
    defaultHtml,
    '<textarea class="sc-in" rows="2" placeholder="What went wrong (if anything)"></textarea><div class="sc-err"></div>',
  );
  htmlIncludes(
    defaultHtml,
    '<div class="sc-prev" aria-live="polite">My answers:\n- Run phone check: skipped</div>',
  );
});

test('report step requires at least one mark, ignores feedback alone and composes groups', () => {
  const env = createInteractiveEnv();
  const root = env.render({
    interactive: true,
    send: { go: 'ship it' },
    blocks: [
      {
        type: 'step',
        title: 'Run phone check',
        report: true,
        q: 'Phone check',
        checks: ['Unit', 'E2E'],
      },
    ],
  });
  const textarea = root.querySelector('textarea.sc-in');
  env.click(sendButton(root));
  assert.equal(env.sendPromptCalls.length, 0);
  assert.equal(root.querySelector('.sc-err').textContent, 'Mark at least one check.');
  assert.equal(textarea.getAttribute('aria-invalid'), 'true');
  assert.equal(env.document.activeElement, reportRadio(root, 'Unit', 'works'));

  env.input(textarea, 'Broke on rotate');
  assert.equal(root.querySelector('.sc-err').textContent, '');
  assert.equal(textarea.getAttribute('aria-invalid'), null);
  assert.equal(previewOf(root), 'My answers:\n- Phone check: skipped\nship it');

  env.click(sendButton(root));
  assert.equal(env.sendPromptCalls.length, 0, 'feedback alone does not satisfy the report');
  assert.equal(root.querySelector('.sc-err').textContent, 'Mark at least one check.');
  assert.equal(textarea.getAttribute('aria-invalid'), 'true');

  env.click(reportRadio(root, 'Unit', 'works'));
  assert.equal(
    previewOf(root),
    'My answers:\n- Phone check: works: Unit; not marked: E2E. Broke on rotate\nship it',
  );
  env.click(reportRadio(root, 'E2E', 'broken'));
  assert.equal(
    previewOf(root),
    'My answers:\n- Phone check: works: Unit; broken: E2E. Broke on rotate\nship it',
  );
  env.input(textarea, 'Broke on rotate');
  assert.equal(
    previewOf(root),
    'My answers:\n- Phone check: works: Unit; broken: E2E. Broke on rotate\nship it',
  );

  env.click(sendButton(root));
  assert.deepEqual(env.sendPromptCalls, [
    [
      'My answers:\n- Phone check: works: Unit; broken: E2E. Broke on rotate\nship it\n',
    ],
  ]);
  assert.equal(root.querySelector('.sc-err').textContent, '');
  assert.equal(textarea.getAttribute('aria-invalid'), 'false');
});

test('report step formats didn\'t try and feedback without trailing separator', () => {
  const env = createInteractiveEnv();
  const root = env.render({
    interactive: true,
    blocks: [
      {
        type: 'step',
        title: 'Run phone check',
        report: true,
        q: 'Phone check',
        checks: ['Unit', 'E2E', 'Voice'],
      },
    ],
  });
  env.click(reportRadio(root, 'Unit', 'works'));
  env.click(reportRadio(root, 'E2E', 'not tried'));
  env.click(reportRadio(root, 'Voice', 'broken'));
  assert.equal(
    previewOf(root),
    'My answers:\n- Phone check: works: Unit; broken: Voice; didn\'t try: E2E',
  );

  env.input(root.querySelector('textarea.sc-in'), 'Only voice broke');
  assert.equal(
    previewOf(root),
    'My answers:\n- Phone check: works: Unit; broken: Voice; didn\'t try: E2E. Only voice broke',
  );

  env.click(sendButton(root));
  assert.deepEqual(env.sendPromptCalls, [
    [
      'My answers:\n- Phone check: works: Unit; broken: Voice; didn\'t try: E2E. Only voice broke\n',
    ],
  ]);
});

test('interactive non-report step renders local-only checkboxes', () => {
  const env = createInteractiveEnv();
  const root = env.render({
    interactive: true,
    blocks: [
      {
        type: 'step',
        title: 'Try it on the phone',
        checks: ['One', { text: 'Two', value: 'two' }],
      },
    ],
  });
  const html = root.innerHTML;

  htmlIncludes(html, '<div class="sc-step you">');
  htmlIncludes(
    html,
    '<label class="sc-ck"><input type="checkbox" value="One" data-i="0">One</label><label class="sc-ck"><input type="checkbox" value="two" data-i="1">Two</label>',
  );
  htmlExcludes(html, 'sc-box2');
  htmlExcludes(html, 'data-qid');
  htmlExcludes(html, 'sc-form');
  htmlExcludes(html, 'data-send');
  htmlExcludes(html, 'sc-pv');
  htmlExcludes(html, 'data-reset');

  const boxes = root.querySelectorAll('input[type=checkbox]');
  assert.equal(boxes.length, 2);
  assert.equal(boxes[0].checked, false);
  env.click(boxes[0]);
  assert.equal(boxes[0].checked, true);
  assert.equal(boxes[1].checked, false);
  assert.equal(env.sendPromptCalls.length, 0);
  env.click(boxes[0]);
  assert.equal(boxes[0].checked, false);
});

test('local step checkboxes stay out of composed messages and reset clears them', () => {
  const env = createInteractiveEnv();
  env.render({
    interactive: true,
    blocks: [
      { type: 'step', title: 'Local checks', checks: ['One', 'Two'] },
      { type: 'reply', title: 'Notes', q: 'Notes' },
    ],
  });
  const oldRoot = env.document.getElementById('sc');
  const box = oldRoot.querySelector('input[type=checkbox]');
  env.click(box);
  assert.equal(box.checked, true);
  assert.equal(previewOf(oldRoot), 'My answers:\n- Notes: skipped');

  env.input(oldRoot.querySelector('textarea.sc-in'), 'Ready');
  assert.equal(previewOf(oldRoot), 'My answers:\n- Notes: Ready');
  env.click(sendButton(oldRoot));
  assert.deepEqual(env.sendPromptCalls, [['My answers:\n- Notes: Ready\n']]);

  env.click(oldRoot.querySelector('[data-reset]'));
  const fresh = env.document.getElementById('sc');
  assert.notEqual(fresh, oldRoot);
  assert.equal(fresh.querySelector('input[type=checkbox]').checked, false);
  assert.equal(previewOf(fresh), 'My answers:\n- Notes: skipped');
});

test('guard off keeps exact v3 read-only markup for rank, park and steps', () => {
  const rankEnv = createInteractiveEnv();
  assert.equal(
    rankEnv.renderHtml({
      blocks: [{ type: 'rank', title: 'Order', items: ['A', 'B'] }],
    }),
    '<div class="sc-q you"><div class="sc-qt"><span class="sc-qn">1</span>Order</div><div class="sc-ql"><span class="sc-ol">1</span><span>A</span></div><div class="sc-ql"><span class="sc-ol">2</span><span>B</span></div><div class="sc-hint">Reply with the order you want, e.g. “2 1 3”, leaving out any to drop.</div></div>',
  );

  const parkEnv = createInteractiveEnv();
  assert.equal(
    parkEnv.renderHtml({
      blocks: [
        { type: 'park', items: [{ q: 'A', text: 'Alpha' }], parkAll: 'park all' },
      ],
    }),
    '<div class="sc-q idle"><div class="sc-qt">Still open</div><div class="sc-ql"><span class="sc-ar">·</span><span>Alpha</span></div><div class="sc-hint">Say now, park or drop for each, or “park all”.</div></div>',
  );

  const reportEnv = createInteractiveEnv();
  assert.equal(
    reportEnv.renderHtml({
      blocks: [
        {
          type: 'step',
          title: 'Run tests',
          report: true,
          checks: [{ text: 'Unit' }, { text: 'E2E' }],
        },
      ],
    }),
    '<div class="sc-step you"><span class="sc-pill">Your one next step</span><div class="sc-big">Run tests</div><div class="sc-ck"><span class="sc-box2" aria-hidden="true"></span>Unit</div><div class="sc-ck"><span class="sc-box2" aria-hidden="true"></span>E2E</div><div class="sc-hint">Reply with what worked, what broke and what you didn\'t try.</div></div>',
  );

  const localEnv = createInteractiveEnv();
  assert.equal(
    localEnv.renderHtml({
      blocks: [{ type: 'step', title: 'Local step', checks: ['One', 'Two'] }],
    }),
    '<div class="sc-step you"><span class="sc-pill">Your one next step</span><div class="sc-big">Local step</div><div class="sc-ck"><span class="sc-box2" aria-hidden="true"></span>One</div><div class="sc-ck"><span class="sc-box2" aria-hidden="true"></span>Two</div></div>',
  );

  const blocks = [
    { type: 'rank', title: 'Order', items: ['A', 'B'] },
    { type: 'park', items: [{ q: 'A', text: 'Alpha' }], parkAll: 'park all' },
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
  htmlExcludes(baseline, 'data-mv');
  htmlExcludes(baseline, 'sc-ckr');
  htmlExcludes(baseline, 'sc-form');

  assertGuardOffVariants({
    spec: { blocks },
    baseline,
    excludes: ['data-qid', 'data-send', 'sc-pv', 'data-mv', 'sc-ckr', 'sc-form'],
  });
});
