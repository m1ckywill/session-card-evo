'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { createInteractiveEnv } = require('./helpers/interactive-env');

const ROOT = path.resolve(__dirname, '..');

test('release metadata and docs stay consistent with the renderer version and hash', () => {
  const env = createInteractiveEnv();
  assert.equal(env.window.SessionCard.version, '3.2.0');

  const rendererSource = fs.readFileSync(path.join(ROOT, 'renderer.js'), 'utf8');
  const expectedIntegrity = `sha384-${crypto.createHash('sha384').update(rendererSource).digest('base64')}`;

  const plugin = JSON.parse(fs.readFileSync(path.join(ROOT, '.claude-plugin', 'plugin.json'), 'utf8'));
  assert.equal(plugin.version, '3.2.0');
  assert.match(plugin.description, /information-only/i);
  assert.match(plugin.description, /interactive/i);

  const marketplace = JSON.parse(fs.readFileSync(path.join(ROOT, '.claude-plugin', 'marketplace.json'), 'utf8'));
  const marketplacePlugin = marketplace.plugins.find((p) => p.name === 'session-card');
  assert.ok(marketplacePlugin);
  assert.equal(marketplacePlugin.description, plugin.description);

  const skill = fs.readFileSync(path.join(ROOT, 'skills', 'session-card', 'SKILL.md'), 'utf8');
  assert.ok(skill.includes('session-card@v3.2.0/renderer.js'));
  assert.ok(skill.includes(`integrity="${expectedIntegrity}"`), 'skill integrity should match renderer.js');
  assert.ok(skill.includes('SESSION_CARD_INTERACTIVE=1'));
  assert.ok(skill.includes('"interactive": true'));
  assert.ok(skill.includes('parkAll'));
  assert.ok(skill.includes('; drop:'));
  assert.ok(skill.includes('starts unset'));
  assert.ok(skill.includes('SESSION_CARD_PROFILE'), 'skill should document SESSION_CARD_PROFILE');
  assert.ok(skill.includes('"profile"'), 'skill should document the profile spec field');

  const readme = fs.readFileSync(path.join(ROOT, 'README.md'), 'utf8');
  assert.ok(readme.startsWith('## TO DO:'), 'keep the local TO DO header');
  assert.ok(readme.includes('session-card@v3.2.0/renderer.js'));
  assert.ok(readme.includes('SESSION_CARD_INTERACTIVE=1'));
  assert.ok(readme.includes('SESSION_CARD_TERMINAL=1'));
  assert.ok(readme.includes('SESSION_CARD_PROFILE'), 'readme should document SESSION_CARD_PROFILE');
  assert.ok(readme.includes('"profile"'), 'readme should document the profile spec field');
  assert.ok(readme.includes('/clear'));
  assert.ok(readme.includes('/reload-plugins'));
  assert.ok(readme.includes('restart Claude Code'));

  for (const file of [
    'renderer.js',
    '.claude-plugin/plugin.json',
    '.claude-plugin/marketplace.json',
    'skills/session-card/SKILL.md',
    'README.md',
  ]) {
    const text = fs.readFileSync(path.join(ROOT, file), 'utf8');
    assert.ok(!text.includes('3.0.0'), `${file} should not still reference 3.0.0`);
  }
});
