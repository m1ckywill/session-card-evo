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
} = require('./helpers/assert-html');

test('escapes HTML and applies inline markdown in header and banner text', () => {
  const env = createRendererEnv();
  const html = env.renderHtml({
    title: '**Title** & <script>alert(1)</script>',
    project: 'proj\'s "name"',
    about: 'About `code` & <img src=x onerror=alert(1)>',
    blocks: [{ type: 'banner', state: 'you', title: '**review** & `x`', sub: '**sub** <b>raw</b>' }],
  });

  htmlIncludes(html, '<span class="sc-tt"><b>Title</b> &amp; &lt;script&gt;alert(1)&lt;/script&gt;</span>');
  htmlIncludes(html, '<span class="sc-proj">proj&#39;s &quot;name&quot;</span>');
  htmlIncludes(html, '<div class="sc-ab">About <code>code</code> &amp; &lt;img src=x onerror=alert(1)&gt;</div>');
  htmlIncludes(html, '<span class="sc-st2">· <b>review</b> &amp; <code>x</code></span>');
  htmlIncludes(html, '<span class="sc-hm"><b>sub</b> &lt;b&gt;raw&lt;/b&gt;</span>');
  htmlNotMatch(html, /<script\b|<img\b/i);
});

test('escapes code and data fields without interpreting markdown', () => {
  const env = createRendererEnv();
  const html = env.renderHtml({
    blocks: [
      { type: 'cmd', cmd: 'echo "**not bold**" <tag> & \'q\'' },
      { type: 'meta', text: '**bold** and **again** `code` <b>raw</b> & "quote" \'apos\'' },
    ],
  });

  htmlIncludes(html, '<div class="sc-cmd"><code>echo &quot;**not bold**&quot; &lt;tag&gt; &amp; &#39;q&#39;</code></div>');
  htmlIncludes(html, '<div class="sc-meta"><b>bold</b> and <b>again</b> <code>code</code> &lt;b&gt;raw&lt;/b&gt; &amp; &quot;quote&quot; &#39;apos&#39;</div>');
});

test('missing and null text fields render as empty strings', () => {
  const env = createRendererEnv();
  const html = env.renderHtml({
    blocks: [
      { type: 'meta' },
      { type: 'note', state: 'idle', text: null },
      { type: 'cmd', cmd: undefined },
    ],
  });

  htmlIncludes(html, '<div class="sc-meta"></div>');
  htmlIncludes(html, '<div class="sc-note idle"><i class="ti ti-alert-triangle" aria-hidden="true"></i><span></span></div>');
  htmlIncludes(html, '<div class="sc-cmd"><code></code></div>');
});

test('renders item lead, text, cost, effort, meta and numbering with markdown', () => {
  const env = createRendererEnv();
  const html = env.renderHtml({
    blocks: [{
      type: 'fold',
      summary: '**Details** <b>',
      items: [
        { lead: 'Lead', text: 'Do **thing** & <x>', cost: '2 min', effort: 2, meta: '**meta** _x_', n: 0 },
        'plain string item',
        { text: 'effort only', effort: 3 },
      ],
    }],
  });

  htmlIncludes(html, '<details class="sc-fold"><summary><b>Details</b> &lt;b&gt;<span class="sc-sh"></span></summary>');
  htmlIncludes(html, '<div class="sc-li"><em>0</em><span><b>Lead</b> Do <b>thing</b> &amp; &lt;x&gt;<span class="sc-cost"><i class="ti ti-clock" aria-hidden="true"></i>2 min<i class="sc-e" title="effort 2 of 3" aria-label="effort 2 of 3"><s class="on"></s><s class="on"></s><s></s></i></span><div class="sc-meta"><b>meta</b> _x_</div></span></div>');
  htmlIncludes(html, '<div class="sc-li"><span>plain string item</span></div>');
  htmlIncludes(html, '<div class="sc-li"><span>effort only<span class="sc-cost"><i class="sc-e" title="effort 3 of 3" aria-label="effort 3 of 3"><s class="on"></s><s class="on"></s><s class="on"></s></i></span></span></div>');
});

test('later shows five items without folding', () => {
  const env = createRendererEnv();
  const html = env.renderHtml({
    blocks: [{ type: 'later', items: ['one', 'two', 'three', 'four', 'five'] }],
  });

  htmlIncludes(html, '<div>Ideas for later, no rush</div>');
  htmlExcludes(html, 'sc-fold');
  valueEquals(countMatches(html, /<div class="sc-li">/g), 5, html, 'rendered item count');
});

test('later folds items after five and displays the rest in a details block', () => {
  const env = createRendererEnv();
  const items = ['one', 'two', 'three', 'four', 'five', 'six', 'seven'];
  const html = env.renderHtml({ blocks: [{ type: 'later', items }] });

  htmlIncludes(html, '<details class="sc-fold"><summary>2 more<span class="sc-sh"></span></summary>');
  valueEquals(countMatches(html, /<div class="sc-li">/g), 7, html, 'rendered item count');
  const foldIndex = html.indexOf('<details class="sc-fold">');
  const fiveIndex = html.indexOf('<div class="sc-li"><span>five</span></div>');
  const sixIndex = html.indexOf('<div class="sc-li"><span>six</span></div>');
  assert.ok(
    fiveIndex !== -1 && sixIndex !== -1 && fiveIndex < foldIndex && foldIndex < sixIndex,
    `fold should sit between five and six\n${html}`,
  );
});

test('fold block renders all items and supports a markdown summary', () => {
  const env = createRendererEnv();
  const items = Array.from({ length: 8 }, (_, i) => `item ${i + 1}`);
  const html = env.renderHtml({ blocks: [{ type: 'fold', summary: '**More**', items }] });

  htmlIncludes(html, '<details class="sc-fold"><summary><b>More</b><span class="sc-sh"></span></summary>');
  valueEquals(countMatches(html, /<details class="sc-fold">/g), 1, html, 'single fold element');
  valueEquals(countMatches(html, /<div class="sc-li">/g), 8, html, 'fold item count');
});
