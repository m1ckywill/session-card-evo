'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createInteractiveEnv } = require('./helpers/interactive-env');
const {
  htmlIncludes,
  htmlExcludes,
  assertNoControls,
} = require('./helpers/assert-html');

function legacySpec() {
  return {
    title: 'Guard test',
    blocks: [
      { type: 'cmd', cmd: 'npm test' },
      {
        type: 'risk',
        title: 'Rollback risk',
        items: ['loses local changes'],
        rollback: 'git reset --hard',
      },
      {
        type: 'rows',
        rows: [
          {
            state: 'you',
            text: 'Choose a path',
            buttons: [
              { label: 'Run tests', send: 'run tests' },
              { label: 'Ship it', send: 'ship it', primary: true },
            ],
          },
        ],
      },
      {
        type: 'actions',
        buttons: [
          { label: 'Approve', send: 'approve', primary: true },
          { label: 'Copy notes', copy: 'notes' },
        ],
      },
      { type: 'meta', text: 'footer note' },
    ],
  };
}

test('keeps the public SessionCard API and version at 3.1.0', () => {
  const env = createInteractiveEnv();
  assert.equal(typeof env.window.SessionCard, 'object');
  assert.equal(typeof env.window.SessionCard.render, 'function');
  assert.equal(typeof env.window.SessionCard.text, 'function');
  assert.equal(env.window.SessionCard.version, '3.1.0');
  assert.deepEqual(Object.keys(env.window.SessionCard).sort(), ['render', 'text', 'version']);
});

test('v3 default output has no interactive controls or copy buttons', () => {
  const env = createInteractiveEnv();
  const html = env.renderHtml(legacySpec());

  htmlIncludes(html, '<div class="sc-cmd"><code>npm test</code></div>');
  htmlIncludes(html, '<div class="sc-cmd" style="margin-top:10px"><code>git reset --hard</code></div>');
  htmlIncludes(html, '<span class="sc-tx">Choose a path</span></div>');
  htmlIncludes(html, '<div class="sc-meta">footer note</div>');
  htmlExcludes(html, 'Approve');
  htmlExcludes(html, 'Copy notes');
  htmlExcludes(html, 'data-copy');
  htmlExcludes(html, 'data-p');
  htmlExcludes(html, 'sc-act');
  assertNoControls(html);
});

test('missing, false, or non-boolean interactive specs produce exact v3 output', () => {
  const baseline = createInteractiveEnv().renderHtml(legacySpec());
  const variants = [
    ['omitted', undefined],
    ['false', false],
    ['0', 0],
    ['1', 1],
    ['string true', 'true'],
    ['string false', 'false'],
    ['null', null],
    ['undefined', undefined],
    ['object', {}],
    ['array', []],
    ['true Boolean object', new Boolean(true)],
  ];

  for (const [label, value] of variants) {
    const env = createInteractiveEnv();
    const spec = legacySpec();
    if (label !== 'omitted') spec.interactive = value;
    const html = env.renderHtml(spec);
    assert.equal(html, baseline, `${label}: output should match v3 baseline exactly`);
    assertNoControls(html, `${label}: rendered HTML`);
    htmlExcludes(html, 'data-copy', `${label}: rendered HTML`);
    htmlExcludes(html, 'data-p', `${label}: rendered HTML`);
  }
});

test('interactive true restores generic shell controls but no question footer', () => {
  const env = createInteractiveEnv();
  const html = env.renderHtml({ ...legacySpec(), interactive: true });

  htmlIncludes(html, '<button type="button" data-copy="npm test">Copy</button>');
  htmlIncludes(html, '<button type="button" data-copy="git reset --hard">Copy</button>');
  htmlIncludes(
    html,
    '<button type="button" class="" data-p="run tests" title="Puts this in your message box">Run tests</button>',
  );
  htmlIncludes(
    html,
    '<button type="button" class="sc-pri you " data-p="ship it" title="Puts this in your message box">Ship it</button>',
  );
  htmlIncludes(
    html,
    '<div class="sc-act"><button type="button" class="sc-pri you " data-p="approve" title="Puts this in your message box">Approve</button><button type="button" data-copy="notes">Copy notes</button></div>',
  );

  // Question footer and preview belong to #12; no questions are registered here.
  htmlExcludes(html, 'sc-pv');
  htmlExcludes(html, 'sc-prev');
  htmlExcludes(html, 'data-send');
  htmlExcludes(html, 'data-reset');
  htmlExcludes(html, 'Put in my reply');
  htmlExcludes(html, 'Message preview');
});

test('row and action buttons deliver text through sendPrompt with trailing newlines', () => {
  const env = createInteractiveEnv();
  const root = env.render({ ...legacySpec(), interactive: true });
  const rowButton = root.querySelector('button[data-p="run tests"]');
  assert.ok(rowButton, 'expected row action button');

  env.click(rowButton);
  assert.deepEqual(env.sendPromptCalls, [['run tests\n']]);
  assert.equal(rowButton.textContent, 'Added');
  assert.equal(rowButton.dataset.label, 'Run tests');
  assert.match(rowButton.innerHTML, /<i class="ti ti-check" aria-hidden="true"><\/i>Added/);

  // Repeated presses stay live and each adds its own trailing line break.
  env.click(rowButton);
  assert.deepEqual(env.sendPromptCalls, [['run tests\n'], ['run tests\n']]);

  env.advanceTimers(1500);
  assert.equal(rowButton.textContent, 'Run tests');
  assert.equal(rowButton.dataset.label, undefined);

  env.click(rowButton);
  assert.deepEqual(env.sendPromptCalls.at(-1), ['run tests\n']);
  assert.equal(rowButton.textContent, 'Added');

  const approveButton = root.querySelector('button[data-p="approve"]');
  env.click(approveButton);
  assert.deepEqual(env.sendPromptCalls.at(-1), ['approve\n']);
  assert.equal(approveButton.textContent, 'Added');
  assert.equal(env.sendPromptCalls.length, 4);
});

test('missing host sendPrompt falls back to console logging without throwing', () => {
  const env = createInteractiveEnv({ sendPrompt: false });
  const root = env.render({
    interactive: true,
    blocks: [{ type: 'rows', rows: [{ state: 'you', text: 'Pick', buttons: ['Continue'] }] }],
  });
  const button = root.querySelector('button[data-p="Continue"]');
  assert.ok(button);

  assert.doesNotThrow(() => env.click(button));
  assert.equal(env.sendPromptCalls.length, 0);
  assert.ok(env.consoleCalls.some((call) => (
    call.method === 'log'
    && call.args[0] === '[session-card] sendPrompt:'
    && call.args[1] === 'Continue'
  )));
  assert.equal(button.textContent, 'Added');
});

test('copy buttons use execCommand first, show Copied feedback and restore the label', () => {
  const env = createInteractiveEnv();
  const root = env.render({
    interactive: true,
    blocks: [{ type: 'cmd', cmd: 'npm test' }],
  });
  const button = root.querySelector('button[data-copy="npm test"]');
  assert.ok(button);

  env.click(button);
  assert.deepEqual(env.document.execCommandCalls.map((call) => call.command), ['copy']);
  assert.equal(env.document.selectedElements.length, 1);
  assert.equal(env.document.selectedElements[0].value, 'npm test');
  assert.equal(env.document.selectedElements[0].getAttribute('readonly'), '');
  assert.equal(button.textContent, 'Copied');
  assert.equal(button.dataset.label, 'Copy');
  assert.equal(env.sendPromptCalls.length, 0);
  assert.equal(env.document.body.children.some((el) => el.tagName === 'TEXTAREA'), false);

  env.advanceTimers(1800);
  assert.equal(button.textContent, 'Copy');
  assert.equal(button.dataset.label, undefined);
});

test('rollback copy falls back to clipboard API when execCommand fails', async () => {
  const env = createInteractiveEnv({ execCommandResult: false, clipboard: 'resolve' });
  const root = env.render({
    interactive: true,
    blocks: [{ type: 'risk', title: 'Risk', items: ['x'], rollback: 'git reset --hard' }],
  });
  const button = root.querySelector('button[data-copy="git reset --hard"]');
  assert.ok(button);

  env.click(button);
  await env.flushPromises();
  assert.deepEqual(env.document.execCommandCalls.map((call) => call.command), ['copy']);
  assert.deepEqual(env.clipboardCalls, [{ text: 'git reset --hard' }]);
  assert.equal(button.textContent, 'Copied');

  env.advanceTimers(1800);
  assert.equal(button.textContent, 'Copy');
});

test('copy falls back to selecting code with Press ⌘C when clipboard rejects', async () => {
  const env = createInteractiveEnv({ execCommandResult: false, clipboard: 'reject' });
  const root = env.render({
    interactive: true,
    blocks: [{ type: 'cmd', cmd: 'echo hi' }],
  });
  const button = root.querySelector('button[data-copy]');
  const code = root.querySelector('code');
  assert.ok(button && code);

  env.click(button);
  await env.flushPromises();
  assert.equal(button.textContent, 'Press ⌘C');
  assert.equal(env.selectionState.ranges.length, 1);
  assert.equal(env.selectionState.ranges[0]._node, code);
  assert.equal(button.dataset.label, 'Copy');

  env.advanceTimers(1800);
  assert.equal(button.textContent, 'Copy');
});

test('copy remains sandbox-safe when navigator and clipboard are absent', () => {
  const env = createInteractiveEnv({ execCommandResult: false, clipboard: 'none', navigator: false });
  const root = env.render({
    interactive: true,
    blocks: [{ type: 'cmd', cmd: 'echo hi' }],
  });
  const button = root.querySelector('button[data-copy]');
  const code = root.querySelector('code');

  assert.doesNotThrow(() => env.click(button));
  assert.equal(button.textContent, 'Press ⌘C');
  assert.equal(env.selectionState.ranges.length, 1);
  assert.equal(env.selectionState.ranges[0]._node, code);
});

test('re-rendering clears listeners and switches between interactive and non-interactive output', () => {
  const env = createInteractiveEnv();
  const target = env.mount('sc');
  const interactiveSpec = { ...legacySpec(), interactive: true };

  env.window.SessionCard.render(target, interactiveSpec);
  const firstRoot = target;
  const firstButton = firstRoot.querySelector('button[data-p="run tests"]');
  env.click(firstButton);
  assert.equal(env.sendPromptCalls.length, 1);
  env.advanceTimers(1500);
  assert.equal(firstButton.textContent, 'Run tests');

  // Switch to non-interactive output on the same target.
  env.window.SessionCard.render(target, { ...legacySpec(), interactive: false });
  assert.equal(target.parentNode, null, 'old root should be detached');
  const secondRoot = env.document.getElementById('sc');
  assert.notEqual(secondRoot, firstRoot);
  assert.equal(secondRoot.parentNode, env.document.body);
  assertNoControls(secondRoot.innerHTML);

  // Old listeners were removed with the old root.
  env.click(firstButton);
  assert.equal(env.sendPromptCalls.length, 1, 'detached old button should not send');
  assert.equal(firstButton.textContent, 'Run tests');

  // The non-interactive root is not wired, even if a stray button is inserted.
  const injected = env.document.createElement('button');
  injected.dataset.p = 'injected';
  secondRoot.appendChild(injected);
  env.click(injected);
  assert.equal(env.sendPromptCalls.length, 1);
  assert.equal(env.consoleCalls.length, 0);

  // Switch back to interactive output on the fresh root.
  env.window.SessionCard.render(secondRoot, interactiveSpec);
  assert.equal(secondRoot.parentNode, null);
  const thirdRoot = env.document.getElementById('sc');
  assert.notEqual(thirdRoot, secondRoot);
  const thirdButton = thirdRoot.querySelector('button[data-p="run tests"]');
  env.click(thirdButton);
  assert.equal(env.sendPromptCalls.length, 2);
  assert.deepEqual(env.sendPromptCalls.at(-1), ['run tests\n']);

  // Interactive redraw replaces the card and only fires the new listener once.
  env.window.SessionCard.render(thirdRoot, interactiveSpec);
  const fourthRoot = env.document.getElementById('sc');
  const fourthButton = fourthRoot.querySelector('button[data-p="run tests"]');
  env.click(fourthButton);
  assert.equal(env.sendPromptCalls.length, 3);
  assert.deepEqual(env.sendPromptCalls.at(-1), ['run tests\n']);
});

test('non-interactive redraws preserve exact v3 output and stay unwired', () => {
  const baseline = createInteractiveEnv().renderHtml(legacySpec());
  const env = createInteractiveEnv();
  const target = env.mount('sc');

  env.window.SessionCard.render(target, legacySpec());
  env.window.SessionCard.render(target, legacySpec());

  const fresh = env.document.getElementById('sc');
  assert.equal(fresh.parentNode, env.document.body);
  assert.equal(fresh.innerHTML, baseline);
  assertNoControls(fresh.innerHTML);

  const injected = env.document.createElement('button');
  injected.dataset.p = 'stray';
  fresh.appendChild(injected);
  env.click(injected);
  assert.equal(env.sendPromptCalls.length, 0);
  assert.equal(env.consoleCalls.length, 0);
});

test('text fallback output is unchanged by the interactive guard', () => {
  const env = createInteractiveEnv();
  const spec = legacySpec();
  assert.equal(
    env.SessionCard.text({ ...spec, interactive: true }),
    env.SessionCard.text(spec),
  );
});
