'use strict';

function previewOf(root) {
  return root.querySelector('.sc-prev').textContent;
}

function sendButton(root) {
  return root.querySelector('[data-send]');
}

module.exports = { previewOf, sendButton };
