const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const SESSION_START = path.join(ROOT, 'hooks', 'session_start.py');
const STOP = path.join(ROOT, 'hooks', 'stop.py');

function isolatedEnv(extra = {}) {
  const env = { ...process.env };
  for (const key of Object.keys(env)) {
    if (key.startsWith('SESSION_CARD_') || key === 'CLAUDE_CODE_ENTRYPOINT') {
      delete env[key];
    }
  }
  return { ...env, ...extra, PYTHONDONTWRITEBYTECODE: '1' };
}

function runHook(script, { input = '', env = {} } = {}) {
  const result = spawnSync('python3', [script], {
    cwd: ROOT,
    input,
    env: isolatedEnv(env),
    encoding: 'utf8',
  });
  return {
    status: result.status,
    stdout: result.stdout,
    stderr: result.stderr,
  };
}

function sessionStartContext(result) {
  assert.equal(result.status, 0, `expected exit 0, stderr: ${result.stderr}`);
  const parsed = JSON.parse(result.stdout);
  assert.deepEqual(Object.keys(parsed), ['hookSpecificOutput']);
  assert.equal(parsed.hookSpecificOutput.hookEventName, 'SessionStart');
  assert.equal(typeof parsed.hookSpecificOutput.additionalContext, 'string');
  return parsed.hookSpecificOutput.additionalContext;
}

function assertSilent(result) {
  assert.equal(result.status, 0, `expected exit 0, stderr: ${result.stderr}`);
  assert.equal(result.stdout, '');
}

function stopReason(result) {
  assert.equal(result.status, 0, `expected exit 0, stderr: ${result.stderr}`);
  const parsed = JSON.parse(result.stdout);
  assert.equal(parsed.decision, 'block');
  assert.equal(typeof parsed.reason, 'string');
  return parsed.reason;
}

const tempDirs = [];

function makeTempDir() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'session-card-hooks-'));
  tempDirs.push(dir);
  return dir;
}

function makeTranscript(entries) {
  const dir = makeTempDir();
  const file = path.join(dir, 'transcript.jsonl');
  fs.writeFileSync(file, entries.map((e) => JSON.stringify(e)).join('\n') + '\n');
  return file;
}

after(() => {
  for (const dir of tempDirs) fs.rmSync(dir, { recursive: true, force: true });
});

function userPrompt(text) {
  return { type: 'user', message: { role: 'user', content: text } };
}

function assistantTools(names) {
  return names.map((name, i) => ({
    type: 'assistant',
    message: {
      role: 'assistant',
      content: [{ type: 'tool_use', id: `tool-${i}`, name, input: {} }],
    },
  }));
}

test('SessionStart emits interactive session context when SESSION_CARD_INTERACTIVE=1', () => {
  const result = runHook(SESSION_START, {
    env: { CLAUDE_CODE_ENTRYPOINT: 'claude-vscode', SESSION_CARD_INTERACTIVE: '1' },
  });
  const context = sessionStartContext(result);
  assert.match(context, /interactive/i);
  assert.match(context, /enabled/i);
  assert.match(context, /interactive.*true/i);
});

test('SessionStart emits information-only context when interactive mode is unset, 0, or other values', () => {
  for (const value of [undefined, '0', 'true', 'yes', 'on', ' 1', '1 ']) {
    const env = { CLAUDE_CODE_ENTRYPOINT: 'claude-vscode' };
    if (value !== undefined) env.SESSION_CARD_INTERACTIVE = value;
    const result = runHook(SESSION_START, { env });
    const context = sessionStartContext(result);
    assert.match(context, /interactive/i);
    assert.match(context, /disabled|off/i, `value ${JSON.stringify(value)} should be off`);
    assert.match(context, /information[- ]only/i);
    assert.doesNotMatch(context, /interactive.*true/i);
  }
});

test('SessionStart is silent when SESSION_CARD_HOOK=0', () => {
  const envs = [
    { CLAUDE_CODE_ENTRYPOINT: 'claude-vscode', SESSION_CARD_HOOK: '0' },
    { CLAUDE_CODE_ENTRYPOINT: 'claude-vscode', SESSION_CARD_HOOK: '0', SESSION_CARD_INTERACTIVE: '1' },
  ];
  for (const env of envs) {
    assertSilent(runHook(SESSION_START, { env }));
  }
});

test('SessionStart respects the plain-terminal gate and SESSION_CARD_TERMINAL=1 override', () => {
  assertSilent(runHook(SESSION_START, {
    env: { SESSION_CARD_INTERACTIVE: '1' },
  }));
  assertSilent(runHook(SESSION_START, {
    env: { CLAUDE_CODE_ENTRYPOINT: 'cli', SESSION_CARD_INTERACTIVE: '1' },
  }));

  const overrideEnvs = [
    { CLAUDE_CODE_ENTRYPOINT: 'cli', SESSION_CARD_TERMINAL: '1' },
    { CLAUDE_CODE_ENTRYPOINT: 'cli', SESSION_CARD_TERMINAL: '1', SESSION_CARD_INTERACTIVE: '1' },
  ];
  for (const env of overrideEnvs) {
    const context = sessionStartContext(runHook(SESSION_START, { env }));
    assert.match(context, /interactive/i);
  }
});

test('Stop hook nudge wording follows strict interactive mode', () => {
  const transcript = makeTranscript([userPrompt('do the thing'), ...assistantTools(['Bash'])]);
  const cases = [
    ['1', '1', true],
    ['unset', undefined, false],
    ['0', '0', false],
    ['true', 'true', false],
    ['yes', 'yes', false],
    ['padded 1', ' 1', false],
  ];

  for (const [label, value, interactive] of cases) {
    const env = { CLAUDE_CODE_ENTRYPOINT: 'claude-vscode' };
    if (value !== undefined) env.SESSION_CARD_INTERACTIVE = value;
    const reason = stopReason(runHook(STOP, {
      input: JSON.stringify({ transcript_path: transcript }),
      env,
    }));
    if (interactive) {
      assert.match(reason, /interactive mode is on/i, label);
      assert.match(reason, /"interactive": true/, label);
      assert.doesNotMatch(reason, /information only, no buttons/, label);
    } else {
      assert.match(reason, /information only, no buttons/, `${label}: should be default`);
      assert.doesNotMatch(reason, /interactive mode is on/i, label);
    }
    assert.match(reason, /Next: "<the reply they'll most likely send>"/, label);
    assert.match(reason, /background work.*just stop/, label);
  }
});

test('Stop hook default reason wording is unchanged from v3', () => {
  const transcript = makeTranscript([userPrompt('do the thing'), ...assistantTools(['Bash'])]);
  const reason = stopReason(runHook(STOP, {
    input: JSON.stringify({ transcript_path: transcript }),
    env: { CLAUDE_CODE_ENTRYPOINT: 'claude-vscode' },
  }));
  assert.equal(
    reason,
    "Turn check (session-card): you've finished and the user is up next, but there's no session card. "
      + "Load the session-card skill and show one now as the very last thing (information only, no "
      + "buttons), with no text before it and then one line: Next: \"<the reply they'll most likely send>\". "
      + "If you are actually still waiting on background work, don't show a card; just stop."
  );
});

test('Stop hook is silent when disabled, gated by plain terminal, or stop_hook_active', () => {
  const transcript = makeTranscript([userPrompt('do the thing'), ...assistantTools(['Bash'])]);
  const input = JSON.stringify({ transcript_path: transcript });

  const disabledEnvs = [
    { CLAUDE_CODE_ENTRYPOINT: 'claude-vscode', SESSION_CARD_HOOK: '0' },
    { CLAUDE_CODE_ENTRYPOINT: 'claude-vscode', SESSION_CARD_HOOK: '0', SESSION_CARD_INTERACTIVE: '1' },
  ];
  for (const env of disabledEnvs) {
    assertSilent(runHook(STOP, { input, env }));
  }

  for (const entry of [undefined, 'cli']) {
    const env = {};
    if (entry !== undefined) env.CLAUDE_CODE_ENTRYPOINT = entry;
    assertSilent(runHook(STOP, { input, env }));
    const overrideEnv = { ...env, SESSION_CARD_TERMINAL: '1' };
    stopReason(runHook(STOP, { input, env: overrideEnv }));
    stopReason(runHook(STOP, {
      input,
      env: { ...overrideEnv, SESSION_CARD_INTERACTIVE: '1' },
    }));
  }

  assertSilent(runHook(STOP, {
    input: JSON.stringify({ transcript_path: transcript, stop_hook_active: true }),
    env: { CLAUDE_CODE_ENTRYPOINT: 'claude-vscode' },
  }));
});

test('Stop hook is silent on missing, unreadable, or malformed stdin and missing transcripts', () => {
  const desktop = { CLAUDE_CODE_ENTRYPOINT: 'claude-vscode' };

  assertSilent(runHook(STOP, { input: '', env: desktop }));
  assertSilent(runHook(STOP, { input: 'not json', env: desktop }));
  assertSilent(runHook(STOP, {
    input: JSON.stringify({}),
    env: desktop,
  }));
  assertSilent(runHook(STOP, {
    input: JSON.stringify({ transcript_path: path.join(os.tmpdir(), 'session-card-missing-transcript.jsonl') }),
    env: desktop,
  }));

  const malformed = makeTempDir();
  const file = path.join(malformed, 'transcript.jsonl');
  fs.writeFileSync(file, [
    'not json at all',
    JSON.stringify(userPrompt('do the thing')),
    '{broken',
    JSON.stringify(assistantTools(['Bash'])[0]),
    '',
  ].join('\n'));
  stopReason(runHook(STOP, {
    input: JSON.stringify({ transcript_path: file }),
    env: desktop,
  }));
});

test('Stop hook respects the minimum tool threshold, edit bypass, and invalid fallback in both modes', () => {
  const desktop = { CLAUDE_CODE_ENTRYPOINT: 'claude-vscode' };
  const stopWith = (tools, modeEnv, extraEnv = {}) => runHook(STOP, {
    input: JSON.stringify({
      transcript_path: makeTranscript([userPrompt('do the thing'), ...assistantTools(tools)]),
    }),
    env: { ...desktop, ...modeEnv, ...extraEnv },
  });
  const cases = [
    { name: 'min 1 empty turn', tools: [], env: { SESSION_CARD_MIN_TOOLS: '1' }, blocks: false },
    { name: 'min 1 one tool', tools: ['Bash'], env: { SESSION_CARD_MIN_TOOLS: '1' }, blocks: true },
    { name: 'min 2 one tool', tools: ['Bash'], env: { SESSION_CARD_MIN_TOOLS: '2' }, blocks: false },
    { name: 'min 2 two tools', tools: ['Bash', 'Read'], env: { SESSION_CARD_MIN_TOOLS: '2' }, blocks: true },
    ...['Edit', 'Write', 'NotebookEdit', 'MultiEdit'].map((editTool) => ({
      name: `edit bypass ${editTool}`,
      tools: [editTool],
      env: { SESSION_CARD_MIN_TOOLS: '5' },
      blocks: true,
    })),
    {
      name: 'invalid threshold two tools',
      tools: ['Bash', 'Read'],
      env: { SESSION_CARD_MIN_TOOLS: 'not-a-number' },
      blocks: false,
    },
    {
      name: 'invalid threshold three tools',
      tools: ['Bash', 'Read', 'Glob'],
      env: { SESSION_CARD_MIN_TOOLS: 'not-a-number' },
      blocks: true,
    },
    { name: 'default threshold empty turn', tools: [], env: {}, blocks: true },
  ];
  const modes = [
    ['default', {}],
    ['interactive', { SESSION_CARD_INTERACTIVE: '1' }],
  ];

  for (const [modeLabel, modeEnv] of modes) {
    for (const c of cases) {
      const result = stopWith(c.tools, modeEnv, c.env);
      const label = `${modeLabel}: ${c.name}`;
      if (!c.blocks) {
        assertSilent(result);
      } else {
        const reason = stopReason(result);
        if (modeLabel === 'interactive') {
          assert.match(reason, /interactive mode is on/i, label);
          assert.match(reason, /"interactive": true/, label);
        } else {
          assert.match(reason, /information only, no buttons/, label);
          assert.doesNotMatch(reason, /interactive mode is on/i, label);
        }
      }
    }
  }
});

test('Stop hook ignores tool calls before the last real user prompt', () => {
  const transcript = makeTranscript([
    userPrompt('first prompt'),
    ...assistantTools(['Bash', 'Read', 'Edit']),
    userPrompt('second prompt'),
    ...assistantTools(['Glob']),
  ]);
  const input = JSON.stringify({ transcript_path: transcript });
  assertSilent(runHook(STOP, {
    input,
    env: { CLAUDE_CODE_ENTRYPOINT: 'claude-vscode', SESSION_CARD_MIN_TOOLS: '2' },
  }));
  stopReason(runHook(STOP, {
    input,
    env: { CLAUDE_CODE_ENTRYPOINT: 'claude-vscode', SESSION_CARD_MIN_TOOLS: '1' },
  }));
});

test('Stop hook is silent when a card or widget already ran, or background work is pending', () => {
  const desktop = { CLAUDE_CODE_ENTRYPOINT: 'claude-vscode' };
  const widgetTranscript = makeTranscript([
    userPrompt('do the thing'),
    ...assistantTools(['mcp__visualize__show_widget']),
  ]);
  assertSilent(runHook(STOP, {
    input: JSON.stringify({ transcript_path: widgetTranscript }),
    env: desktop,
  }));
  assertSilent(runHook(STOP, {
    input: JSON.stringify({ transcript_path: widgetTranscript }),
    env: { ...desktop, SESSION_CARD_INTERACTIVE: '1' },
  }));

  const launchEntries = [
    userPrompt('run a long task'),
    {
      type: 'assistant',
      message: {
        role: 'assistant',
        content: [{ type: 'tool_use', id: 'bg-1', name: 'Bash', input: { command: 'sleep 100' } }],
      },
    },
    {
      type: 'user',
      message: {
        role: 'user',
        content: [{
          type: 'tool_result',
          tool_use_id: 'bg-1',
          content: 'Command running in background with ID: task-abc',
        }],
      },
    },
  ];
  const pendingTranscript = makeTranscript(launchEntries);
  const pendingInput = JSON.stringify({ transcript_path: pendingTranscript });
  assertSilent(runHook(STOP, { input: pendingInput, env: desktop }));
  assertSilent(runHook(STOP, {
    input: pendingInput,
    env: { ...desktop, SESSION_CARD_INTERACTIVE: '1' },
  }));

  const finishedTranscript = makeTranscript([
    ...launchEntries,
    {
      type: 'user',
      isMeta: true,
      message: {
        role: 'user',
        content: 'done <task-notification><task-id>task-abc</task-id></task-notification>',
      },
    },
  ]);
  stopReason(runHook(STOP, {
    input: JSON.stringify({ transcript_path: finishedTranscript }),
    env: desktop,
  }));
  stopReason(runHook(STOP, {
    input: JSON.stringify({ transcript_path: finishedTranscript }),
    env: { ...desktop, SESSION_CARD_INTERACTIVE: '1' },
  }));

  const serverEntries = [
    userPrompt('start the server'),
    {
      type: 'assistant',
      message: {
        role: 'assistant',
        content: [{ type: 'tool_use', id: 'srv-1', name: 'Bash', input: { command: 'python3 -m http.server' } }],
      },
    },
    {
      type: 'user',
      message: {
        role: 'user',
        content: [{
          type: 'tool_result',
          tool_use_id: 'srv-1',
          content: 'Command running in background with ID: srv-abc',
        }],
      },
    },
  ];
  stopReason(runHook(STOP, {
    input: JSON.stringify({ transcript_path: makeTranscript(serverEntries) }),
    env: desktop,
  }));
});

test('hooks.json registers SessionStart and Stop with the existing command shape', () => {
  const config = JSON.parse(fs.readFileSync(path.join(ROOT, 'hooks', 'hooks.json'), 'utf8'));
  for (const [event, script] of [['SessionStart', 'session_start.py'], ['Stop', 'stop.py']]) {
    assert.ok(Array.isArray(config.hooks[event]), `${event} should be registered`);
    const command = config.hooks[event][0].hooks[0];
    assert.equal(command.type, 'command');
    assert.equal(command.command, `python3 "\${CLAUDE_PLUGIN_ROOT}/hooks/${script}"`);
    assert.equal(command.timeout, 10);
  }
});

test('SessionStart tolerates stdin being empty or malformed and ignores stdin content', () => {
  for (const input of ['', 'not json', '{', JSON.stringify({ source: 'startup', cwd: '/' })]) {
    const result = runHook(SESSION_START, {
      input,
      env: { CLAUDE_CODE_ENTRYPOINT: 'claude-vscode', SESSION_CARD_INTERACTIVE: '1' },
    });
    const context = sessionStartContext(result);
    assert.match(context, /enabled/i);
  }
});
