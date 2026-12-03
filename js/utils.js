(function () {
  'use strict';

  const Nimbus = window.Nimbus = window.Nimbus || {};
  const apps = new Map();

  Nimbus.$ = (selector, root = document) => root.querySelector(selector);
  Nimbus.$$ = (selector, root = document) => Array.from(root.querySelectorAll(selector));
  Nimbus.icon = (name, className = '') => `<svg class="icon ${className}" aria-hidden="true"><use href="#icon-${name}"></use></svg>`;
  Nimbus.escapeHTML = (value) => String(value).replace(/[&<>'"]/g, (character) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;'
  })[character]);
  Nimbus.uid = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
  Nimbus.clamp = (value, min, max) => Math.min(Math.max(value, min), Math.max(min, max));
  Nimbus.debounce = (callback, delay = 150) => {
    let timer;
    return function (...args) {
      clearTimeout(timer);
      timer = setTimeout(() => callback.apply(this, args), delay);
    };
  };
  Nimbus.formatBytes = (bytes) => {
    if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
    const units = ['B', 'KB', 'MB', 'GB'];
    const index = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
    const value = bytes / (1024 ** index);
    return `${value >= 10 || index === 0 ? value.toFixed(0) : value.toFixed(1)} ${units[index]}`;
  };
  Nimbus.formatModified = (value) => {
    const date = new Date(value);
    const now = new Date();
    const sameDay = date.toDateString() === now.toDateString();
    return new Intl.DateTimeFormat(undefined, sameDay
      ? { hour: '2-digit', minute: '2-digit' }
      : { month: 'short', day: 'numeric', year: date.getFullYear() !== now.getFullYear() ? 'numeric' : undefined }
    ).format(date);
  };
  Nimbus.displayPath = (path) => path === '/home/user' ? '~' : path.startsWith('/home/user/') ? `~/${path.slice(11)}` : path;
  Nimbus.download = (name, content, type = 'text/plain') => {
    const blob = new Blob([content], { type });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = name;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  Nimbus.registerApp = (definition) => apps.set(definition.id, definition);
  Nimbus.getApp = (id) => apps.get(id);
  Nimbus.listApps = () => Array.from(apps.values());
})();
