'use strict';

// Minimal browser/host stub for loading renderer.js in an isolated Node vm context.
// Each createRendererEnv() call gets its own window, document, elements and media-query state.

const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const RENDERER_PATH = path.resolve(__dirname, '..', '..', 'renderer.js');
const RENDERER_SOURCE = fs.readFileSync(RENDERER_PATH, 'utf8');

class StubClassList {
  constructor() {
    this._names = new Set();
  }

  add(...names) {
    for (const name of names) {
      if (name) this._names.add(String(name));
    }
  }

  remove(...names) {
    for (const name of names) this._names.delete(String(name));
  }

  contains(name) {
    return this._names.has(String(name));
  }

  toggle(name, force) {
    const key = String(name);
    if (force === undefined) {
      if (this._names.has(key)) {
        this._names.delete(key);
        return false;
      }
      this._names.add(key);
      return true;
    }
    if (force) this._names.add(key);
    else this._names.delete(key);
    return Boolean(force);
  }

  toString() {
    return [...this._names].join(' ');
  }
}

class StubElement {
  constructor(tagName, ownerDocument) {
    this.tagName = String(tagName).toUpperCase();
    this.ownerDocument = ownerDocument;
    this.id = '';
    this.classList = new StubClassList();
    this.dataset = {};
    this.children = [];
    this.parentNode = null;
    this._innerHTML = '';
    this._textContent = '';
  }

  get className() {
    return this.classList.toString();
  }

  set className(value) {
    this.classList = new StubClassList();
    this.classList.add(...String(value).split(/\s+/).filter(Boolean));
  }

  get innerHTML() {
    return this._innerHTML;
  }

  set innerHTML(value) {
    this._innerHTML = String(value ?? '');
  }

  get textContent() {
    return this._textContent;
  }

  set textContent(value) {
    this._textContent = String(value ?? '');
  }

  appendChild(child) {
    if (!child) throw new TypeError('appendChild requires a child element');
    if (child.parentNode) child.parentNode.removeChild(child);
    child.parentNode = this;
    this.children.push(child);
    return child;
  }

  removeChild(child) {
    const index = this.children.indexOf(child);
    if (index === -1) return child;
    this.children.splice(index, 1);
    child.parentNode = null;
    return child;
  }

  cloneNode(deep = false) {
    if (this.ownerDocument) this.ownerDocument._stats.cloneNode += 1;
    const copy = new StubElement(this.tagName, this.ownerDocument);
    copy.id = this.id;
    copy.classList = new StubClassList();
    copy.classList.add(...this.classList.toString().split(/\s+/).filter(Boolean));
    copy.dataset = { ...this.dataset };
    if (deep) {
      copy._innerHTML = this._innerHTML;
      copy._textContent = this._textContent;
      for (const child of this.children) copy.appendChild(child.cloneNode(true));
    }
    return copy;
  }

  replaceWith(node) {
    if (this.ownerDocument) this.ownerDocument._stats.replaceWith += 1;
    const parent = this.parentNode;
    if (!parent) return;
    const index = parent.children.indexOf(this);
    if (index === -1) return;
    if (node.parentNode) node.parentNode.removeChild(node);
    node.parentNode = parent;
    parent.children[index] = node;
    this.parentNode = null;
  }
}

class StubDocument {
  constructor() {
    this._stats = { cloneNode: 0, replaceWith: 0 };
    this.documentElement = new StubElement('html', this);
    this.head = new StubElement('head', this);
    this.body = new StubElement('body', this);
    this.documentElement.appendChild(this.head);
    this.documentElement.appendChild(this.body);
  }

  createElement(tagName) {
    return new StubElement(tagName, this);
  }

  getElementById(id) {
    const visit = (node) => {
      if (node.id === id) return node;
      for (const child of node.children) {
        const found = visit(child);
        if (found) return found;
      }
      return null;
    };
    return visit(this.documentElement);
  }

  querySelector(selector) {
    const value = String(selector).trim();
    if (value.startsWith('#')) return this.getElementById(value.slice(1));
    if (value.startsWith('.')) {
      const className = value.slice(1);
      const visit = (node) => {
        if (node.classList && node.classList.contains(className)) return node;
        for (const child of node.children) {
          const found = visit(child);
          if (found) return found;
        }
        return null;
      };
      return visit(this.documentElement);
    }
    return null;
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
          const set = this._listeners.get(type);
          if (set) set.delete(listener);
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

function createRendererEnv(options = {}) {
  const document = new StubDocument();
  let computedColor = options.color ?? 'rgb(20, 20, 20)';
  const media = createMatchMedia(options.prefersDark ?? false);
  const window = {};

  const sandbox = {
    window,
    document,
    getComputedStyle: () => ({ color: computedColor }),
    matchMedia: media.matchMedia,
    console,
  };

  vm.createContext(sandbox);
  vm.runInContext(RENDERER_SOURCE, sandbox, { filename: RENDERER_PATH });

  function mount(id = 'sc', tagName = 'div') {
    const element = document.createElement(tagName);
    element.id = id;
    document.body.appendChild(element);
    return element;
  }

  // Renders a spec and returns the live root element. On a redraw the renderer
  // replaces the original target with a fresh clone at the same parent index.
  function renderCard(spec, renderOptions = {}) {
    const target = renderOptions.target || mount(renderOptions.id || 'sc');
    const parent = target.parentNode;
    const index = parent ? parent.children.indexOf(target) : -1;
    window.SessionCard.render(target, spec);
    if (target.parentNode === parent) return target;
    if (parent && index >= 0 && parent.children[index]) return parent.children[index];
    return target;
  }

  function renderHtml(spec, renderOptions = {}) {
    return renderCard(spec, renderOptions).innerHTML;
  }

  function getStyle() {
    return document.getElementById('sc-css');
  }

  function styleElements() {
    return document.head.children.filter((el) => el.tagName === 'STYLE');
  }

  return {
    window,
    document,
    SessionCard: window.SessionCard,
    mount,
    renderCard,
    renderHtml,
    getStyle,
    styleElements,
    setComputedColor(color) {
      computedColor = color;
    },
    setDarkScheme(matches) {
      media.setDarkScheme(matches);
    },
  };
}

module.exports = { createRendererEnv };
