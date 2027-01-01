'use strict';

// Dependency-free minimal browser/host stub for loading renderer.js in an isolated
// Node vm context. It parses rendered HTML into a small DOM tree so interactive
// tests can query attributes, dispatch bubbling events, type values, copy and send.
//
// Options: color, prefersDark, sendPrompt (function; pass false/null to omit the
// host global), execCommandResult (default true), clipboard ('resolve' | 'reject' |
// 'none' | function), navigator (false to omit the global), fakeTimers (default true;
// advance with env.advanceTimers(ms) / env.runTimers()).
//
// Recorded state lives on env.sendPromptCalls, env.consoleCalls, env.clipboardCalls,
// env.selectionState, env.document.execCommandCalls, env.document.selectedElements,
// env.document.ranges, env.document.focusCalls. Event helpers resolve selectors against
// the most recently rendered card or the document.

const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const RENDERER_PATH = path.resolve(__dirname, '..', '..', 'renderer.js');
const RENDERER_SOURCE = fs.readFileSync(RENDERER_PATH, 'utf8');

const VOID_TAGS = new Set([
  'area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input',
  'link', 'meta', 'param', 'source', 'track', 'wbr',
]);

const toDash = (name) => String(name).replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);
const toCamel = (name) => String(name).replace(/-([a-z])/g, (_, c) => c.toUpperCase());

function decodeEntities(text) {
  return String(text).replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (match, entity) => {
    const lower = entity.toLowerCase();
    if (lower.startsWith('#x')) {
      const code = parseInt(lower.slice(2), 16);
      return Number.isFinite(code) ? String.fromCodePoint(code) : match;
    }
    if (lower.startsWith('#')) {
      const code = parseInt(lower.slice(1), 10);
      return Number.isFinite(code) ? String.fromCodePoint(code) : match;
    }
    const named = {
      amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: '\u00a0',
    };
    return Object.prototype.hasOwnProperty.call(named, lower) ? named[lower] : match;
  });
}

function escapeText(text) {
  return String(text).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function escapeAttr(text) {
  return String(text)
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

class StubClassList {
  constructor(element) {
    this._el = element;
  }

  _names() {
    const value = this._el.getAttribute('class') || '';
    return value.split(/\s+/).filter(Boolean);
  }

  _set(names) {
    this._el.setAttribute('class', names.join(' '));
  }

  add(...names) {
    const set = new Set(this._names());
    for (const name of names) {
      if (name) set.add(String(name));
    }
    this._set([...set]);
  }

  remove(...names) {
    const drop = new Set(names.map(String));
    this._set(this._names().filter((name) => !drop.has(name)));
  }

  contains(name) {
    return this._names().includes(String(name));
  }

  toggle(name, force) {
    const key = String(name);
    const has = this.contains(key);
    const next = force === undefined ? !has : Boolean(force);
    if (next) {
      if (!has) this.add(key);
    } else if (has) {
      this.remove(key);
    }
    return next;
  }

  get length() {
    return this._names().length;
  }

  toString() {
    return this._names().join(' ');
  }
}

class StubText {
  constructor(text, ownerDocument) {
    this.nodeType = 3;
    this.ownerDocument = ownerDocument;
    this.textContent = String(text ?? '');
    this.parentNode = null;
  }

  get childNodes() {
    return [];
  }

  get children() {
    return [];
  }

  cloneNode() {
    return new StubText(this.textContent, this.ownerDocument);
  }

  remove() {
    if (this.parentNode) this.parentNode.removeChild(this);
  }
}

function createStyle(element) {
  return {
    get cssText() {
      return element.getAttribute('style') || '';
    },
    set cssText(value) {
      element.setAttribute('style', String(value ?? ''));
    },
  };
}

function createDataset(element) {
  return new Proxy({}, {
    get(_target, prop) {
      if (typeof prop !== 'string') return undefined;
      const value = element.getAttribute(`data-${toDash(prop)}`);
      return value === null ? undefined : value;
    },
    set(_target, prop, value) {
      element.setAttribute(`data-${toDash(String(prop))}`, String(value));
      return true;
    },
    deleteProperty(_target, prop) {
      element.removeAttribute(`data-${toDash(String(prop))}`);
      return true;
    },
    has(_target, prop) {
      return typeof prop === 'string' && element.hasAttribute(`data-${toDash(prop)}`);
    },
    ownKeys() {
      return [...element._attrs.keys()]
        .filter((name) => name.startsWith('data-'))
        .map((name) => toCamel(name.slice(5)));
    },
    getOwnPropertyDescriptor(_target, prop) {
      if (typeof prop !== 'string') return undefined;
      const value = element.getAttribute(`data-${toDash(prop)}`);
      if (value === null) return undefined;
      return { enumerable: true, configurable: true, writable: true, value };
    },
  });
}

class StubElement {
  constructor(tagName, ownerDocument) {
    this.nodeType = 1;
    this.tagName = String(tagName).toUpperCase();
    this.ownerDocument = ownerDocument;
    this._attrs = new Map();
    this._children = [];
    this.parentNode = null;
    this._listeners = new Map();
    this._rawHtml = null;
    this._value = undefined;
    this._checked = false;
    this.classList = new StubClassList(this);
    this.dataset = createDataset(this);
    this.style = createStyle(this);
  }

  get attributes() {
    return [...this._attrs.entries()].map(([name, value]) => ({ name, value }));
  }

  get id() {
    return this.getAttribute('id') || '';
  }

  set id(value) {
    this.setAttribute('id', String(value ?? ''));
  }

  get className() {
    return this.getAttribute('class') || '';
  }

  set className(value) {
    this.setAttribute('class', String(value ?? ''));
  }

  get type() {
    return this.getAttribute('type') || '';
  }

  get name() {
    return this.getAttribute('name') || '';
  }

  get value() {
    if (this._value !== undefined) return this._value;
    return this.getAttribute('value') || '';
  }

  set value(next) {
    this._value = String(next ?? '');
  }

  get checked() {
    return Boolean(this._checked);
  }

  set checked(next) {
    const value = Boolean(next);
    if (value && this.tagName === 'INPUT' && this.type === 'radio' && this.name) {
      const document = this.ownerDocument;
      if (document && document.documentElement) {
        for (const input of document.documentElement.querySelectorAll('input[type=radio]')) {
          if (input !== this && input.name === this.name) input._checked = false;
        }
      }
    }
    this._checked = value;
  }

  get hidden() {
    return this.hasAttribute('hidden');
  }

  set hidden(next) {
    if (next) this.setAttribute('hidden', '');
    else this.removeAttribute('hidden');
  }

  get childNodes() {
    return this._children;
  }

  get children() {
    return this._children.filter((child) => child.nodeType === 1);
  }

  get parentElement() {
    return this.parentNode && this.parentNode.nodeType === 1 ? this.parentNode : null;
  }

  get firstElementChild() {
    return this.children[0] || null;
  }

  get lastElementChild() {
    const children = this.children;
    return children[children.length - 1] || null;
  }

  get previousElementSibling() {
    if (!this.parentNode) return null;
    const siblings = this.parentNode.children;
    const index = siblings.indexOf(this);
    return index > 0 ? siblings[index - 1] : null;
  }

  get nextElementSibling() {
    if (!this.parentNode) return null;
    const siblings = this.parentNode.children;
    const index = siblings.indexOf(this);
    return index >= 0 && index < siblings.length - 1 ? siblings[index + 1] : null;
  }

  getAttribute(name) {
    const key = String(name).toLowerCase();
    return this._attrs.has(key) ? this._attrs.get(key) : null;
  }

  hasAttribute(name) {
    return this._attrs.has(String(name).toLowerCase());
  }

  setAttribute(name, value) {
    const key = String(name).toLowerCase();
    this._attrs.set(key, String(value ?? ''));
    if (key === 'checked') this._checked = true;
    this._invalidateContent();
  }

  removeAttribute(name) {
    const key = String(name).toLowerCase();
    this._attrs.delete(key);
    this._invalidateContent();
  }

  _setAttributeDirect(name, value) {
    const key = String(name).toLowerCase();
    this._attrs.set(key, String(value ?? ''));
    if (key === 'checked') this._checked = true;
  }

  _invalidateContent() {
    let node = this;
    while (node && node.nodeType === 1) {
      node._rawHtml = null;
      node = node.parentNode;
    }
  }

  get innerHTML() {
    if (this._rawHtml !== null) return this._rawHtml;
    return this._children.map(serializeNode).join('');
  }

  set innerHTML(html) {
    const value = String(html ?? '');
    this._children = [];
    parseHtmlInto(value, this, this.ownerDocument);
    this._rawHtml = value;
    let parent = this.parentNode;
    while (parent && parent.nodeType === 1) {
      parent._rawHtml = null;
      parent = parent.parentNode;
    }
  }

  get textContent() {
    return this._children.map((child) => child.textContent).join('');
  }

  set textContent(value) {
    const text = String(value ?? '');
    this._children = [];
    if (text) {
      const node = new StubText(text, this.ownerDocument);
      node.parentNode = this;
      this._children.push(node);
    }
    this._rawHtml = null;
    let parent = this.parentNode;
    while (parent && parent.nodeType === 1) {
      parent._rawHtml = null;
      parent = parent.parentNode;
    }
  }

  _appendParsed(node) {
    if (node.parentNode) node.parentNode.removeChild(node);
    node.parentNode = this;
    this._children.push(node);
    return node;
  }

  appendChild(child) {
    if (!child) throw new TypeError('appendChild requires a child node');
    if (child.parentNode) child.parentNode.removeChild(child);
    child.parentNode = this;
    this._children.push(child);
    this._invalidateContent();
    return child;
  }

  removeChild(child) {
    const index = this._children.indexOf(child);
    if (index === -1) return child;
    this._children.splice(index, 1);
    child.parentNode = null;
    this._invalidateContent();
    return child;
  }

  insertBefore(child, reference) {
    if (!reference) return this.appendChild(child);
    if (child.parentNode) child.parentNode.removeChild(child);
    const index = this._children.indexOf(reference);
    if (index === -1) return this.appendChild(child);
    child.parentNode = this;
    this._children.splice(index, 0, child);
    this._invalidateContent();
    return child;
  }

  remove() {
    if (this.parentNode) this.parentNode.removeChild(this);
  }

  before(node) {
    if (!this.parentNode) return;
    this.parentNode.insertBefore(node, this);
  }

  after(node) {
    if (!this.parentNode) return;
    const index = this.parentNode._children.indexOf(this);
    if (index === -1) return;
    if (node.parentNode) node.parentNode.removeChild(node);
    node.parentNode = this.parentNode;
    this.parentNode._children.splice(index + 1, 0, node);
    this.parentNode._invalidateContent();
  }

  replaceWith(node) {
    const parent = this.parentNode;
    if (!parent) return;
    const index = parent._children.indexOf(this);
    if (index === -1) return;
    if (node.parentNode) node.parentNode.removeChild(node);
    node.parentNode = parent;
    parent._children[index] = node;
    this.parentNode = null;
    parent._invalidateContent();
  }

  cloneNode(deep = false) {
    const copy = new StubElement(this.tagName, this.ownerDocument);
    copy._attrs = new Map(this._attrs);
    copy._value = this._value;
    copy._checked = this._checked;
    if (deep) {
      copy._rawHtml = this._rawHtml;
      for (const child of this._children) copy.appendChild(child.cloneNode(true));
    }
    return copy;
  }

  contains(node) {
    let current = node;
    while (current) {
      if (current === this) return true;
      current = current.parentNode;
    }
    return false;
  }

  focus() {
    if (this.ownerDocument) {
      this.ownerDocument.activeElement = this;
      this.ownerDocument.focusCalls.push(this);
    }
  }

  select() {
    if (this.ownerDocument) this.ownerDocument.selectedElements.push(this);
  }

  addEventListener(type, listener) {
    if (typeof listener !== 'function') return;
    if (!this._listeners.has(type)) this._listeners.set(type, []);
    this._listeners.get(type).push(listener);
  }

  removeEventListener(type, listener) {
    const listeners = this._listeners.get(type);
    if (!listeners) return;
    const index = listeners.indexOf(listener);
    if (index !== -1) listeners.splice(index, 1);
  }

  dispatchEvent(event) {
    if (!event || !event.type) throw new TypeError('dispatchEvent requires an event with a type');
    if (!event.target) event.target = this;
    event.currentTarget = this;
    const listeners = [...(this._listeners.get(event.type) || [])];
    for (const listener of listeners) {
      listener.call(this, event);
    }
    if (event.bubbles !== false && !event._stopped && this.parentNode && typeof this.parentNode.dispatchEvent === 'function') {
      this.parentNode.dispatchEvent(event);
    }
    return !event.defaultPrevented;
  }

  matches(selector) {
    return matchesSelector(this, selector);
  }

  closest(selector) {
    let node = this;
    while (node && node.nodeType === 1) {
      if (matchesSelector(node, selector)) return node;
      node = node.parentNode;
    }
    return null;
  }

  querySelector(selector) {
    return querySelectorIn(this, selector, false);
  }

  querySelectorAll(selector) {
    return querySelectorAllIn(this, selector, false);
  }
}

function serializeNode(node) {
  if (node.nodeType === 3) return escapeText(node.textContent);
  const tag = node.tagName.toLowerCase();
  let attrs = '';
  for (const [name, value] of node._attrs.entries()) {
    attrs += ` ${name}="${escapeAttr(value)}"`;
  }
  if (VOID_TAGS.has(tag)) return `<${tag}${attrs}>`;
  const inner = node._children.map(serializeNode).join('');
  return `<${tag}${attrs}>${inner}</${tag}>`;
}

function parseHtmlInto(html, root, ownerDocument) {
  const stack = [root];
  const len = html.length;
  let i = 0;
  const append = (node) => {
    const parent = stack[stack.length - 1];
    node.parentNode = parent;
    parent._children.push(node);
  };
  while (i < len) {
    if (html[i] !== '<') {
      let end = html.indexOf('<', i);
      if (end === -1) end = len;
      const text = decodeEntities(html.slice(i, end));
      if (text) append(new StubText(text, ownerDocument));
      i = end;
      continue;
    }
    if (html.startsWith('<!--', i)) {
      const end = html.indexOf('-->', i + 4);
      i = end === -1 ? len : end + 3;
      continue;
    }
    if (html[i + 1] === '!') {
      const end = html.indexOf('>', i + 2);
      i = end === -1 ? len : end + 1;
      continue;
    }
    if (html[i + 1] === '/') {
      let end = html.indexOf('>', i + 2);
      if (end === -1) end = len;
      const name = html.slice(i + 2, end).trim().toLowerCase();
      for (let s = stack.length - 1; s >= 1; s -= 1) {
        if (stack[s].tagName.toLowerCase() === name) {
          stack.length = s;
          break;
        }
      }
      i = end + 1;
      continue;
    }
    // Opening tag.
    let j = i + 1;
    let name = '';
    while (j < len && /[a-zA-Z0-9:-]/.test(html[j])) name += html[j++];
    if (!name) {
      // Stray '<'.
      append(new StubText('<', ownerDocument));
      i += 1;
      continue;
    }
    const lowerName = name.toLowerCase();
    const element = new StubElement(lowerName, ownerDocument);
    let selfClosing = false;
    while (j < len) {
      while (j < len && /\s/.test(html[j])) j += 1;
      if (j >= len) break;
      if (html[j] === '>') { j += 1; break; }
      if (html[j] === '/' && html[j + 1] === '>') { selfClosing = true; j += 2; break; }
      if (html[j] === '/') { j += 1; continue; }
      let attrName = '';
      while (j < len && !/[\s=/>]/.test(html[j])) attrName += html[j++];
      if (!attrName) { j += 1; continue; }
      while (j < len && /\s/.test(html[j])) j += 1;
      let attrValue = '';
      if (html[j] === '=') {
        j += 1;
        while (j < len && /\s/.test(html[j])) j += 1;
        const quote = html[j];
        if (quote === '"' || quote === "'") {
          j += 1;
          let start = j;
          while (j < len && html[j] !== quote) j += 1;
          attrValue = html.slice(start, j);
          if (j < len) j += 1;
        } else {
          const start = j;
          while (j < len && !/[\s>]/.test(html[j])) j += 1;
          attrValue = html.slice(start, j);
        }
      }
      element._setAttributeDirect(attrName, decodeEntities(attrValue));
    }
    append(element);
    i = j;
    if (VOID_TAGS.has(lowerName) || selfClosing) continue;
    if (lowerName === 'style' || lowerName === 'script' || lowerName === 'title' || lowerName === 'textarea') {
      const close = new RegExp(`</${lowerName}\\s*>`, 'i');
      const rest = html.slice(i);
      const match = close.exec(rest);
      if (match) {
        const raw = rest.slice(0, match.index);
        const text = lowerName === 'style' || lowerName === 'script' ? raw : decodeEntities(raw);
        if (text) {
          const node = new StubText(text, ownerDocument);
          node.parentNode = element;
          element._children.push(node);
        }
        i += match.index + match[0].length;
      } else {
        const text = rest;
        if (text) {
          const node = new StubText(text, ownerDocument);
          node.parentNode = element;
          element._children.push(node);
        }
        i = len;
      }
      continue;
    }
    stack.push(element);
  }
}

// --- Tiny selector engine -------------------------------------------------

function splitSelectorGroups(selector) {
  const groups = [];
  let depthBracket = 0;
  let depthParen = 0;
  let quote = null;
  let start = 0;
  for (let i = 0; i < selector.length; i += 1) {
    const ch = selector[i];
    if (quote) {
      if (ch === quote) quote = null;
      continue;
    }
    if (ch === '"' || ch === "'") { quote = ch; continue; }
    if (ch === '[') depthBracket += 1;
    else if (ch === ']') depthBracket -= 1;
    else if (ch === '(') depthParen += 1;
    else if (ch === ')') depthParen -= 1;
    else if (ch === ',' && depthBracket === 0 && depthParen === 0) {
      groups.push(selector.slice(start, i).trim());
      start = i + 1;
    }
  }
  groups.push(selector.slice(start).trim());
  return groups.filter(Boolean);
}

function parseCompound(compound) {
  const spec = { tag: null, id: null, classes: [], attrs: [], pseudos: [] };
  let i = 0;
  const readIdent = () => {
    let out = '';
    while (i < compound.length && /[a-zA-Z0-9_-]/.test(compound[i])) out += compound[i++];
    return out;
  };
  while (i < compound.length) {
    const ch = compound[i];
    if (ch === '*') { spec.tag = '*'; i += 1; }
    else if (ch === '#') { i += 1; spec.id = readIdent(); }
    else if (ch === '.') { i += 1; spec.classes.push(readIdent()); }
    else if (ch === '[') {
      i += 1;
      let inner = '';
      let quote = null;
      while (i < compound.length) {
        const c = compound[i];
        if (quote) {
          if (c === quote) quote = null;
          inner += c;
          i += 1;
          continue;
        }
        if (c === '"' || c === "'") { quote = c; inner += c; i += 1; continue; }
        if (c === ']') { i += 1; break; }
        inner += c;
        i += 1;
      }
      const match = inner.trim().match(/^([^\s~|^$*!=]+)\s*(?:([~|^$*]?=)\s*(.*))?$/);
      if (match) {
        let value = match[3] === undefined ? null : match[3].trim();
        if (value && ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'")))) {
          value = value.slice(1, -1);
        }
        spec.attrs.push({ name: match[1].toLowerCase(), op: match[2] || null, value });
      }
    } else if (ch === ':') {
      i += 1;
      const name = readIdent().toLowerCase();
      let arg = null;
      if (compound[i] === '(') {
        i += 1;
        let depth = 1;
        let raw = '';
        while (i < compound.length && depth > 0) {
          const c = compound[i];
          if (c === '(') depth += 1;
          else if (c === ')') { depth -= 1; if (depth === 0) { i += 1; break; } }
          raw += c;
          i += 1;
        }
        arg = raw.trim();
      }
      spec.pseudos.push({ name, arg });
    } else if (/[a-zA-Z]/.test(ch)) {
      spec.tag = readIdent().toLowerCase();
    } else {
      i += 1;
    }
  }
  return spec;
}

function parseComplex(selector) {
  const tokens = [];
  let i = 0;
  let combinator = null;
  const len = selector.length;
  while (i < len) {
    let sawSpace = false;
    while (i < len && /\s/.test(selector[i])) { sawSpace = true; i += 1; }
    if (i >= len) break;
    if (selector[i] === '>') {
      combinator = '>';
      i += 1;
      continue;
    }
    if (tokens.length && combinator === null && sawSpace) combinator = ' ';
    let start = i;
    let bracket = 0;
    let paren = 0;
    let quote = null;
    while (i < len) {
      const ch = selector[i];
      if (quote) {
        if (ch === quote) quote = null;
        i += 1;
        continue;
      }
      if (ch === '"' || ch === "'") { quote = ch; i += 1; continue; }
      if (ch === '[') bracket += 1;
      else if (ch === ']') bracket -= 1;
      else if (ch === '(') paren += 1;
      else if (ch === ')') paren -= 1;
      else if (bracket === 0 && paren === 0 && (/\s/.test(ch) || ch === '>')) break;
      i += 1;
    }
    const compound = selector.slice(start, i);
    if (compound) {
      tokens.push({ compound: parseCompound(compound), combinator: tokens.length ? (combinator || ' ') : null });
    }
    combinator = null;
  }
  return tokens;
}

function matchesCompound(element, spec) {
  if (!element || element.nodeType !== 1) return false;
  if (spec.tag && spec.tag !== '*' && element.tagName.toLowerCase() !== spec.tag) return false;
  if (spec.id && element.id !== spec.id) return false;
  for (const cls of spec.classes) {
    if (!element.classList.contains(cls)) return false;
  }
  for (const attr of spec.attrs) {
    if (!element.hasAttribute(attr.name)) return false;
    if (attr.op) {
      const actual = element.getAttribute(attr.name) ?? '';
      const expected = attr.value ?? '';
      if (attr.op === '=' && actual !== expected) return false;
      if (attr.op === '~=' && !actual.split(/\s+/).includes(expected)) return false;
      if (attr.op === '^=' && !actual.startsWith(expected)) return false;
      if (attr.op === '$=' && !actual.endsWith(expected)) return false;
      if (attr.op === '*=' && !actual.includes(expected)) return false;
      if (attr.op === '|=' && actual !== expected && !actual.startsWith(`${expected}-`)) return false;
    }
  }
  for (const pseudo of spec.pseudos) {
    if (pseudo.name === 'checked') {
      if (!(element.tagName === 'INPUT' && element.checked)) return false;
    } else if (pseudo.name === 'disabled') {
      if (!element.hasAttribute('disabled')) return false;
    } else if (pseudo.name === 'hidden') {
      if (!element.hidden) return false;
    } else if (pseudo.name === 'first-child') {
      if (!element.parentNode || element.parentNode.children[0] !== element) return false;
    } else if (pseudo.name === 'last-child') {
      const siblings = element.parentNode ? element.parentNode.children : [];
      if (siblings[siblings.length - 1] !== element) return false;
    } else if (pseudo.name === 'empty') {
      if (element._children.length) return false;
    } else if (pseudo.name === 'not') {
      if (pseudo.arg && matchesSelector(element, pseudo.arg)) return false;
    } else if (pseudo.name === 'focus') {
      if (element.ownerDocument && element.ownerDocument.activeElement !== element) return false;
    } else {
      return false;
    }
  }
  return true;
}

function matchesComplex(element, tokens, index) {
  if (!element || element.nodeType !== 1) return false;
  if (!matchesCompound(element, tokens[index].compound)) return false;
  if (index === 0) return true;
  const combinator = tokens[index].combinator;
  if (combinator === '>') {
    return matchesComplex(element.parentElement, tokens, index - 1);
  }
  let parent = element.parentElement;
  while (parent) {
    if (matchesComplex(parent, tokens, index - 1)) return true;
    parent = parent.parentElement;
  }
  return false;
}

function matchesSelector(element, selector) {
  if (!element || element.nodeType !== 1) return false;
  const groups = splitSelectorGroups(String(selector));
  return groups.some((group) => {
    const tokens = parseComplex(group);
    return tokens.length > 0 && matchesComplex(element, tokens, tokens.length - 1);
  });
}

function collectElements(root, includeSelf) {
  const result = [];
  const visit = (node) => {
    if (node.nodeType !== 1) return;
    result.push(node);
    for (const child of node._children) visit(child);
  };
  if (includeSelf) visit(root);
  else for (const child of root._children) visit(child);
  return result;
}

function querySelectorAllIn(root, selector, includeSelf) {
  const all = collectElements(root, includeSelf);
  return all.filter((element) => matchesSelector(element, selector));
}

function querySelectorIn(root, selector, includeSelf) {
  const all = collectElements(root, includeSelf);
  for (const element of all) {
    if (matchesSelector(element, selector)) return element;
  }
  return null;
}

class StubDocument {
  constructor() {
    this.documentElement = new StubElement('html', this);
    this.head = new StubElement('head', this);
    this.body = new StubElement('body', this);
    this.documentElement._appendParsed(this.head);
    this.documentElement._appendParsed(this.body);
    this.activeElement = null;
    this.focusCalls = [];
    this.selectedElements = [];
    this.execCommandCalls = [];
    this.copyResult = true;
    this.createRange = () => {
      const range = {
        _node: null,
        startContainer: null,
        endContainer: null,
        selectNodeContents(node) { range._node = node; range.startContainer = node; range.endContainer = node; },
      };
      this.ranges.push(range);
      return range;
    };
    this.ranges = [];
    this.execCommand = (command) => {
      this.execCommandCalls.push({ command });
      if (typeof this.copyResult === 'function') return this.copyResult(command);
      return Boolean(this.copyResult);
    };
  }

  createElement(tagName) {
    return new StubElement(tagName, this);
  }

  getElementById(id) {
    const target = String(id);
    for (const element of collectElements(this.documentElement, true)) {
      if (element.id === target) return element;
    }
    return null;
  }

  querySelector(selector) {
    return querySelectorIn(this.documentElement, selector, true);
  }

  querySelectorAll(selector) {
    return querySelectorAllIn(this.documentElement, selector, true);
  }
}

function createMatchMedia(prefersDark) {
  let darkScheme = Boolean(prefersDark);
  const lists = new Map();

  function update(queryList, matches) {
    queryList.matches = matches;
    for (const listener of queryList._listeners.get('change') || []) {
      listener({ matches, media: queryList.media });
    }
  }

  function matchMedia(query) {
    if (!lists.has(query)) {
      const queryList = {
        media: query,
        matches: query.includes('prefers-color-scheme: dark') ? darkScheme : false,
        _listeners: new Map(),
        addEventListener(type, listener) {
          if (!this._listeners.has(type)) this._listeners.set(type, new Set());
          this._listeners.get(type).add(listener);
        },
        removeEventListener(type, listener) {
          this._listeners.get(type)?.delete(listener);
        },
      };
      lists.set(query, queryList);
    }
    return lists.get(query);
  }

  function setDarkScheme(matches) {
    darkScheme = Boolean(matches);
    for (const queryList of lists.values()) {
      if (queryList.media.includes('prefers-color-scheme: dark')) {
        update(queryList, darkScheme);
      }
    }
  }

  return { matchMedia, setDarkScheme };
}

function createFakeTimers() {
  let now = 0;
  let nextId = 1;
  const tasks = new Map();
  return {
    setTimeout(fn, delay = 0, ...args) {
      const id = nextId++;
      tasks.set(id, { id, time: now + Math.max(0, Number(delay) || 0), fn, args });
      return id;
    },
    clearTimeout(id) {
      tasks.delete(id);
    },
    advance(ms) {
      const target = now + Math.max(0, Number(ms) || 0);
      for (let guard = 0; guard < 10000; guard += 1) {
        let next = null;
        for (const task of tasks.values()) {
          if (task.time <= target && (!next || task.time < next.time || (task.time === next.time && task.id < next.id))) {
            next = task;
          }
        }
        if (!next) break;
        tasks.delete(next.id);
        now = next.time;
        next.fn(...next.args);
      }
      now = target;
    },
    runAll() {
      for (let guard = 0; guard < 10000; guard += 1) {
        let next = null;
        for (const task of tasks.values()) {
          if (!next || task.time < next.time || (task.time === next.time && task.id < next.id)) next = task;
        }
        if (!next) break;
        tasks.delete(next.id);
        now = next.time;
        next.fn(...next.args);
      }
    },
    pending() {
      return [...tasks.values()].map(({ id, time, fn }) => ({ id, time, fn }));
    },
    now() {
      return now;
    },
  };
}

function createEvent(type, init = {}) {
  const event = {
    bubbles: true,
    cancelable: true,
    defaultPrevented: false,
    _stopped: false,
    ...init,
    type,
  };
  event.preventDefault = () => { event.defaultPrevented = true; };
  event.stopPropagation = () => { event._stopped = true; };
  return event;
}

function createInteractiveEnv(options = {}) {
  const document = new StubDocument();
  if (options.execCommandResult !== undefined) document.copyResult = options.execCommandResult;
  let computedColor = options.color ?? 'rgb(20, 20, 20)';
  const media = createMatchMedia(options.prefersDark ?? false);
  const window = {};

  const consoleCalls = [];
  const sandboxConsole = {};
  for (const method of ['log', 'info', 'warn', 'error', 'debug']) {
    sandboxConsole[method] = (...args) => {
      consoleCalls.push({ method, args });
    };
  }

  const fakeTimers = options.fakeTimers !== false;
  const fake = createFakeTimers();
  const timerApi = fakeTimers
    ? { setTimeout: fake.setTimeout, clearTimeout: fake.clearTimeout }
    : { setTimeout, clearTimeout };

  const selectionState = {
    ranges: [],
    removed: 0,
    addRangeCalls: [],
  };
  const selection = {
    removeAllRanges() {
      selectionState.ranges = [];
      selectionState.removed += 1;
    },
    addRange(range) {
      selectionState.ranges.push(range);
      selectionState.addRangeCalls.push(range);
    },
    toString() {
      return selectionState.ranges.map((range) => range._node?.textContent ?? '').join('');
    },
  };
  const getSelection = () => selection;

  const clipboardConfig = { mode: options.clipboard ?? 'resolve' };
  const clipboardCalls = [];
  const navigatorStub = {};
  function syncClipboard() {
    if (clipboardConfig.mode === 'none') {
      delete navigatorStub.clipboard;
      return;
    }
    navigatorStub.clipboard = {
      writeText(text) {
        clipboardCalls.push({ text });
        if (clipboardConfig.mode === 'reject') return Promise.reject(new Error('clipboard denied'));
        if (typeof clipboardConfig.mode === 'function') {
          return Promise.resolve(clipboardConfig.mode(text));
        }
        return Promise.resolve();
      },
    };
  }
  syncClipboard();

  const sendPromptCalls = [];
  let sendPromptHandler = null;
  function setSendPrompt(handler) {
    if (typeof handler === 'function') {
      sendPromptHandler = handler;
      sandbox.sendPrompt = (...args) => {
        sendPromptCalls.push(args);
        return sendPromptHandler(...args);
      };
    } else {
      sendPromptHandler = null;
      delete sandbox.sendPrompt;
    }
  }

  const sandbox = {
    window,
    document,
    getComputedStyle: () => ({ color: computedColor }),
    matchMedia: media.matchMedia,
    console: sandboxConsole,
    setTimeout: timerApi.setTimeout,
    clearTimeout: timerApi.clearTimeout,
    getSelection,
  };
  if (options.navigator !== false) sandbox.navigator = navigatorStub;
  vm.createContext(sandbox);
  setSendPrompt(options.sendPrompt === undefined ? () => {} : options.sendPrompt);
  vm.runInContext(RENDERER_SOURCE, sandbox, { filename: RENDERER_PATH });

  let currentRoot = null;

  function mount(id = 'sc', tagName = 'div') {
    const element = document.createElement(tagName);
    element.id = id;
    document.body.appendChild(element);
    return element;
  }

  function renderCard(spec, renderOptions = {}) {
    const target = renderOptions.target || mount(renderOptions.id || 'sc');
    const parent = target.parentNode;
    const index = parent ? parent.children.indexOf(target) : -1;
    window.SessionCard.render(target, spec);
    let live = target;
    if (target.parentNode === parent) {
      live = target;
    } else if (parent && index >= 0 && parent.children[index]) {
      live = parent.children[index];
    }
    currentRoot = live;
    return live;
  }

  function renderHtml(spec, renderOptions = {}) {
    return renderCard(spec, renderOptions).innerHTML;
  }

  function resolve(target) {
    if (typeof target === 'string') {
      let found = currentRoot && currentRoot.querySelector ? currentRoot.querySelector(target) : null;
      if (!found) found = document.querySelector(target);
      if (!found) throw new Error(`No element matches selector: ${target}`);
      return found;
    }
    if (!target) throw new Error('Expected an element or selector');
    return target;
  }

  function click(target, init = {}) {
    const el = resolve(target);
    if (el.tagName === 'INPUT' && (el.type === 'checkbox' || el.type === 'radio')) {
      if (el.type === 'checkbox') el.checked = !el.checked;
      else el.checked = true;
      const ok = el.dispatchEvent(createEvent('click', init));
      el.dispatchEvent(createEvent('change', {}));
      return ok;
    }
    return el.dispatchEvent(createEvent('click', init));
  }

  function change(target, init = {}) {
    const el = resolve(target);
    if (typeof init === 'string') el.value = init;
    return el.dispatchEvent(createEvent('change', typeof init === 'string' ? {} : init));
  }

  function input(target, init = {}) {
    const el = resolve(target);
    if (typeof init === 'string') {
      el.value = init;
    } else if (init && Object.prototype.hasOwnProperty.call(init, 'value')) {
      el.value = init.value;
    }
    return el.dispatchEvent(createEvent('input', typeof init === 'string' ? {} : init));
  }

  function keydown(target, key, init = {}) {
    const el = resolve(target);
    return el.dispatchEvent(createEvent('keydown', { key, ...init }));
  }

  function setValue(target, value) {
    const el = resolve(target);
    el.value = value;
    return el;
  }

  function setChecked(target, checked = true) {
    const el = resolve(target);
    el.checked = checked;
    return el;
  }

  async function flushPromises() {
    await Promise.resolve();
    await Promise.resolve();
  }

  function getStyle() {
    return document.getElementById('sc-css');
  }

  function styleElements() {
    return document.head.children.filter((el) => el.tagName === 'STYLE');
  }

  function advanceTimers(ms) {
    if (fakeTimers) fake.advance(ms);
  }

  function runTimers() {
    if (fakeTimers) fake.runAll();
  }

  function pendingTimers() {
    return fakeTimers ? fake.pending() : [];
  }

  return {
    window,
    document,
    SessionCard: window.SessionCard,
    sandbox,
    mount,
    renderCard,
    render: renderCard,
    renderHtml,
    html: renderHtml,
    click,
    change,
    input,
    keydown,
    setValue,
    setChecked,
    resolve,
    getStyle,
    styleElements,
    consoleCalls,
    sendPromptCalls,
    clipboardCalls,
    selectionState,
    navigatorStub,
    setSendPrompt,
    setComputedColor(color) {
      computedColor = color;
    },
    setDarkScheme(matches) {
      media.setDarkScheme(matches);
    },
    setExecCommandResult(value) {
      document.copyResult = value;
    },
    setClipboardMode(mode) {
      clipboardConfig.mode = mode;
      syncClipboard();
    },
    flushPromises,
    advanceTimers,
    runTimers,
    pendingTimers,
    now: () => fake.now(),
  };
}

module.exports = { createInteractiveEnv };
