'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createRendererEnv } = require('./helpers/renderer-env');
const {
  htmlIncludes,
  htmlExcludes,
  htmlNotMatch,
} = require('./helpers/assert-html');
const { emptySpec } = require('./fixtures');

test('exposes the public SessionCard API and version', () => {
  const env = createRendererEnv();

  assert.equal(typeof env.window.SessionCard, 'object');
  assert.equal(typeof env.window.SessionCard.render, 'function');
  assert.equal(typeof env.window.SessionCard.text, 'function');
  assert.equal(env.window.SessionCard.version, '3.0.0');
  assert.deepEqual(Object.keys(env.window.SessionCard).sort(), ['render', 'text', 'version']);
});

test('renders through a selector target and marks the card root', () => {
  const env = createRendererEnv();
  const target = env.mount('sc');

  env.window.SessionCard.render('#sc', { title: 'Session' });

  assert.ok(target.classList.contains('sc'));
  assert.equal(target.dataset.scWired, '1');
});

test('renders through an element target and returns undefined', () => {
  const env = createRendererEnv();
  const target = env.mount('card');

  const result = env.window.SessionCard.render(target, { title: 'Session' });

  assert.equal(result, undefined);
  assert.ok(target.classList.contains('sc'));
  assert.equal(target.dataset.scWired, '1');
  htmlIncludes(target.innerHTML, '<span class="sc-tt">Session</span>');
});

test('resolves a class selector target', () => {
  const env = createRendererEnv();
  const target = env.document.createElement('div');
  target.classList.add('card-root');
  env.document.body.appendChild(target);

  env.window.SessionCard.render('.card-root', { title: 'Class target' });

  htmlIncludes(target.innerHTML, '<span class="sc-tt">Class target</span>');
  assert.equal(target.dataset.scWired, '1');
});

test('ignores a missing target without injecting styles or mutating the document', () => {
  const env = createRendererEnv();
  const other = env.mount('other');

  assert.equal(env.window.SessionCard.render('#missing', { title: 'x' }), undefined);
  assert.equal(env.window.SessionCard.render(null, { title: 'x' }), undefined);
  assert.equal(env.window.SessionCard.render(undefined, { title: 'x' }), undefined);

  assert.equal(env.getStyle(), null);
  assert.equal(env.styleElements().length, 0);
  assert.equal(other.innerHTML, '');
  assert.equal(other.dataset.scWired, undefined);
  assert.equal(other.classList.contains('sc'), false);
});

test('injects a single style block with the renderer CSS once per document', () => {
  const env = createRendererEnv();
  const first = env.mount('first');
  const second = env.mount('second');

  assert.equal(env.getStyle(), null);
  env.window.SessionCard.render(first, { title: 'One' });

  const style = env.getStyle();
  assert.ok(style, 'expected a #sc-css style element');
  assert.equal(style.tagName, 'STYLE');
  assert.equal(style.id, 'sc-css');
  assert.equal(env.styleElements().length, 1);
  assert.ok(style.textContent.includes('.sc{display:flex'));
  assert.ok(style.textContent.includes('.sc-dark'));

  env.window.SessionCard.render(second, { title: 'Two' });

  assert.equal(env.styleElements().length, 1);
  assert.equal(env.getStyle(), style);
});

test('isolates style and document state between environments', () => {
  const first = createRendererEnv();
  const second = createRendererEnv();

  const firstRoot = first.renderCard({ title: 'First' });
  assert.ok(first.getStyle());
  assert.equal(second.getStyle(), null);

  const secondRoot = second.renderCard({ title: 'Second' });

  assert.ok(second.getStyle());
  assert.notEqual(first.getStyle(), second.getStyle());
  assert.notEqual(first.document, second.document);
  assert.equal(firstRoot.parentNode, first.document.body);
  assert.equal(secondRoot.parentNode, second.document.body);
  htmlExcludes(firstRoot.innerHTML, 'Second', 'first env should not see second env');
  htmlExcludes(secondRoot.innerHTML, 'First', 'second env should not see first env');
});

test('redraws by swapping in a fresh root and keeps styles, id and classes', () => {
  const env = createRendererEnv();
  const target = env.mount('sc');
  target.classList.add('host-class');

  env.window.SessionCard.render(target, { title: 'First', blocks: [{ type: 'meta', text: 'one' }] });
  assert.equal(target.dataset.scWired, '1');
  assert.equal(env.document._stats.cloneNode, 0);
  assert.equal(env.document._stats.replaceWith, 0);

  env.window.SessionCard.render(target, { title: 'Second', blocks: [{ type: 'meta', text: 'two' }] });

  assert.equal(target.parentNode, null, 'old target should be detached');
  assert.equal(env.document._stats.cloneNode, 1);
  assert.equal(env.document._stats.replaceWith, 1);
  const fresh = env.document.getElementById('sc');
  assert.notEqual(fresh, target);
  assert.equal(fresh.parentNode, env.document.body);
  assert.equal(env.document.body.children.length, 1);
  assert.equal(fresh.dataset.scWired, '1');
  assert.equal(fresh.classList.contains('host-class'), true);
  assert.equal(fresh.classList.contains('sc'), true);
  htmlIncludes(fresh.innerHTML, '<div class="sc-meta">two</div>');
  htmlExcludes(fresh.innerHTML, 'First');
  assert.equal(env.styleElements().length, 1);
});

test('sets sc-dark from the computed text colour', () => {
  const light = createRendererEnv({ color: 'rgb(20, 20, 20)' });
  assert.equal(light.renderCard({ title: 'Light' }).classList.contains('sc-dark'), false);

  const dark = createRendererEnv({ color: 'rgb(255, 255, 255)' });
  assert.equal(dark.renderCard({ title: 'Dark' }).classList.contains('sc-dark'), true);

  const thresholdLight = createRendererEnv({ color: 'rgb(127, 127, 127)' });
  assert.equal(thresholdLight.renderCard({ title: 'Threshold' }).classList.contains('sc-dark'), false);

  const thresholdDark = createRendererEnv({ color: 'rgb(128, 128, 128)' });
  assert.equal(thresholdDark.renderCard({ title: 'Threshold' }).classList.contains('sc-dark'), true);
});

test('falls back to prefers-color-scheme when the text colour has no digits and reacts to changes', () => {
  const env = createRendererEnv({ color: 'white', prefersDark: false });
  const root = env.renderCard({ title: 'Media' });

  assert.equal(root.classList.contains('sc-dark'), false);
  env.setDarkScheme(true);
  assert.equal(root.classList.contains('sc-dark'), true);
  env.setDarkScheme(false);
  assert.equal(root.classList.contains('sc-dark'), false);
});

test('uses the initial prefers-color-scheme value when the colour has no digits', () => {
  const env = createRendererEnv({ color: 'white', prefersDark: true });
  const root = env.renderCard({ title: 'Dark media' });

  assert.equal(root.classList.contains('sc-dark'), true);
});

test('computed text colour takes precedence over the media query', () => {
  const env = createRendererEnv({ color: 'rgb(20, 20, 20)', prefersDark: true });
  const root = env.renderCard({ title: 'Colour wins' });

  assert.equal(root.classList.contains('sc-dark'), false);
  env.setDarkScheme(false);
  assert.equal(root.classList.contains('sc-dark'), false);
});

test('renders empty and missing specs as an empty card', () => {
  const env = createRendererEnv();
  const specs = [
    ['empty object', {}],
    ['null', null],
    ['undefined', undefined],
    ['empty blocks', emptySpec],
    ['null blocks', { blocks: null }],
    ['undefined blocks', { blocks: undefined }],
    ['string blocks', { blocks: 'nope' }],
    ['object blocks', { blocks: { type: 'unknown' } }],
    ['unknown block entries', { blocks: [null, undefined, { type: 'unknown' }, { type: 'bogus' }, { type: 'actions' }] }],
  ];

  specs.forEach(([label, spec], index) => {
    const root = env.renderCard(spec, { id: `case-${index}` });
    assert.equal(root.innerHTML, '', `${label}: should render no content`);
    assert.equal(root.classList.contains('sc'), true, `${label}: root should have sc class`);
    assert.equal(root.dataset.scWired, '1', `${label}: root should be wired`);
  });
});

test('a title renders a header even when blocks are missing', () => {
  const env = createRendererEnv();
  const html = env.renderHtml({ title: 'Only title', blocks: null });

  htmlIncludes(html, '<div class="sc-hd idle"><span class="sc-dot"></span><span class="sc-tt">Only title</span></div>');
  htmlExcludes(html, 'sc-body');
});

test('text fallback handles empty and missing specs safely', () => {
  const env = createRendererEnv();
  const cases = [
    ['no argument', () => env.SessionCard.text()],
    ['null', () => env.SessionCard.text(null)],
    ['empty object', () => env.SessionCard.text({})],
    ['empty blocks', () => env.SessionCard.text(emptySpec)],
    ['null blocks', () => env.SessionCard.text({ blocks: null })],
    ['unknown and action blocks', () => env.SessionCard.text({ blocks: [{ type: 'unknown' }, { type: 'actions' }] })],
  ];

  for (const [label, run] of cases) {
    assert.equal(run(), '', label);
  }
});

test('ignores unknown and unsupported blocks without emitting controls', () => {
  const env = createRendererEnv();
  const html = env.renderHtml({
    title: 'Unknown blocks',
    blocks: [
      null,
      undefined,
      { type: 'nope' },
      { type: 'actions', buttons: [{ label: 'Ship it', primary: true }, { label: 'Again' }] },
      { type: 'meta', text: 'kept' },
      { type: 'bogus', text: 'ignored' },
    ],
  });

  htmlIncludes(html, '<span class="sc-tt">Unknown blocks</span>');
  htmlIncludes(html, '<div class="sc-body"><div class="sc-meta">kept</div></div>');
  htmlExcludes(html, 'Ship it');
  htmlExcludes(html, 'Again');
  htmlExcludes(html, 'ignored');
  htmlNotMatch(html, /<button\b|<input\b/i);
});

test('unknown-only blocks produce no body under a header', () => {
  const env = createRendererEnv();
  const html = env.renderHtml({
    title: 'Nothing to show',
    blocks: [{ type: 'nope' }, { type: 'actions', buttons: [{ label: 'Go', primary: true }] }, null],
  });

  htmlIncludes(html, '<span class="sc-tt">Nothing to show</span>');
  htmlExcludes(html, 'sc-body');
  htmlExcludes(html, '<button');
  htmlExcludes(html, '<input');
});
