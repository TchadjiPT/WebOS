(function () {
  'use strict';

  const Nimbus = window.Nimbus;

  class WindowManager {
    constructor(layer, taskbar) {
      this.layer = layer;
      this.taskbar = taskbar;
      this.windows = new Map();
      this.activeId = null;
      this.zIndex = 20;
      this.cascade = 0;

      document.addEventListener('keydown', (event) => {
        if (event.altKey && event.key === 'Tab' && this.visibleWindows().length > 1 && !document.querySelector('dialog[open]')) {
          event.preventDefault();
          const visible = this.visibleWindows();
          const current = visible.findIndex((entry) => entry.id === this.activeId);
          const next = visible[(current + 1) % visible.length];
          this.focus(next.id);
        }
      });
      window.addEventListener('resize', () => this.keepWindowsInView());
    }

    open(appId, options = {}) {
      const definition = Nimbus.getApp(appId);
      if (!definition) {
        Nimbus.ui.toast(`Application “${appId}” is not available.`, 'error');
        return null;
      }
      if (definition.singleton) {
        const existing = Array.from(this.windows.values()).find((entry) => entry.appId === appId);
        if (existing) {
          if (existing.minimized) this.restore(existing.id);
          this.focus(existing.id);
          existing.instance?.reuse?.(options);
          return existing;
        }
      }

      const id = Nimbus.uid();
      const element = document.createElement('section');
      element.className = 'app-window opening';
      element.dataset.windowId = id;
      element.dataset.app = appId;
      element.setAttribute('role', 'dialog');
      element.setAttribute('aria-label', definition.title);
      element.innerHTML = `
        <header class="window-titlebar">
          <div class="window-identity">${Nimbus.icon(definition.icon)}<span class="window-title"></span></div>
          <div class="window-controls">
            <button class="window-control minimize" aria-label="Minimize window" title="Minimize">${Nimbus.icon('minimize')}</button>
            <button class="window-control maximize" aria-label="Maximize window" title="Maximize" aria-pressed="false">${Nimbus.icon('maximize')}</button>
            <button class="window-control close" aria-label="Close window" title="Close">${Nimbus.icon('close')}</button>
          </div>
        </header>
        <div class="window-content"></div>`;
      Nimbus.$('.window-title', element).textContent = definition.title;

      const bounds = this.initialBounds(definition);
      Object.assign(element.style, {
        left: `${bounds.left}px`, top: `${bounds.top}px`, width: `${bounds.width}px`, height: `${bounds.height}px`
      });
      this.layer.appendChild(element);

      const taskButton = document.createElement('button');
      taskButton.className = 'taskbar-app';
      taskButton.dataset.windowId = id;
      taskButton.setAttribute('aria-label', definition.title);
      taskButton.title = definition.title;
      taskButton.innerHTML = `${Nimbus.icon(definition.icon)}<span class="taskbar-app-label"></span><span class="running-dot"></span>`;
      Nimbus.$('.taskbar-app-label', taskButton).textContent = definition.title;
      this.taskbar.appendChild(taskButton);

      const record = {
        id, appId, definition, element, taskButton,
        container: Nimbus.$('.window-content', element),
        title: definition.title,
        minimized: false,
        maximized: false,
        previousBounds: null,
        instance: null
      };
      record.setTitle = (title) => {
        record.title = title;
        Nimbus.$('.window-title', element).textContent = title;
        Nimbus.$('.taskbar-app-label', taskButton).textContent = title;
        taskButton.title = title;
        taskButton.setAttribute('aria-label', title);
      };
      record.close = () => this.close(id);
      record.minimize = () => this.minimize(id);
      record.focus = () => this.focus(id);
      record.toggleMaximize = () => this.toggleMaximize(id);
      this.windows.set(id, record);

      Nimbus.$('.minimize', element).addEventListener('click', () => this.minimize(id));
      Nimbus.$('.maximize', element).addEventListener('click', () => this.toggleMaximize(id));
      Nimbus.$('.close', element).addEventListener('click', () => this.close(id));
      element.addEventListener('pointerdown', () => this.focus(id), true);
      this.makeDraggable(record);
      taskButton.addEventListener('click', () => {
        if (record.minimized) this.restore(id);
        else if (this.activeId === id) this.minimize(id);
        else this.focus(id);
      });
      taskButton.addEventListener('contextmenu', (event) => {
        event.preventDefault();
        Nimbus.ui.menu(event.clientX, event.clientY - 100, [
          { label: record.minimized ? 'Restore' : 'Minimize', icon: record.minimized ? 'external' : 'minimize', action: () => record.minimized ? this.restore(id) : this.minimize(id) },
          { label: record.maximized ? 'Restore size' : 'Maximize', icon: 'maximize', action: () => this.toggleMaximize(id) },
          { separator: true },
          { label: 'Close', icon: 'close', danger: true, action: () => this.close(id) }
        ]);
      });

      try {
        record.instance = definition.mount(record.container, record, options) || {};
      } catch (error) {
        console.error(`Could not start ${appId}:`, error);
        Nimbus.ui.toast(`${definition.title} could not be opened.`, 'error');
        element.remove();
        taskButton.remove();
        this.windows.delete(id);
        return null;
      }
      this.focus(id);
      requestAnimationFrame(() => element.classList.remove('opening'));
      return record;
    }

    initialBounds(definition) {
      const layerWidth = this.layer.clientWidth || window.innerWidth;
      const layerHeight = this.layer.clientHeight || window.innerHeight - 80;
      const margin = layerWidth < 700 ? 8 : 26;
      const width = Math.min(definition.width || 800, layerWidth - margin * 2);
      const height = Math.min(definition.height || 540, layerHeight - margin * 2);
      const offset = (this.cascade % 5) * 24;
      this.cascade += 1;
      return {
        width: Math.max(width, Math.min(definition.minWidth || 360, layerWidth - 16)),
        height: Math.max(height, Math.min(definition.minHeight || 280, layerHeight - 16)),
        left: Nimbus.clamp((layerWidth - width) / 2 + offset - 40, 8, Math.max(8, layerWidth - width - 8)),
        top: Nimbus.clamp((layerHeight - height) / 2 + offset - 25, 8, Math.max(8, layerHeight - height - 8))
      };
    }

    makeDraggable(record) {
      const titlebar = Nimbus.$('.window-titlebar', record.element);
      titlebar.addEventListener('dblclick', (event) => {
        if (!event.target.closest('.window-controls') && window.innerWidth > 700) this.toggleMaximize(record.id);
      });
      titlebar.addEventListener('pointerdown', (event) => {
        if (event.button !== 0 || event.target.closest('.window-controls') || record.maximized || window.innerWidth <= 700) return;
        event.preventDefault();
        const layerRect = this.layer.getBoundingClientRect();
        const startX = event.clientX;
        const startY = event.clientY;
        const startLeft = record.element.offsetLeft;
        const startTop = record.element.offsetTop;
        titlebar.setPointerCapture(event.pointerId);
        record.element.classList.add('dragging');
        const move = (moveEvent) => {
          const maxLeft = Math.max(0, this.layer.clientWidth - record.element.offsetWidth);
          const maxTop = Math.max(0, this.layer.clientHeight - 46);
          record.element.style.left = `${Nimbus.clamp(startLeft + moveEvent.clientX - startX, 0, maxLeft)}px`;
          record.element.style.top = `${Nimbus.clamp(startTop + moveEvent.clientY - startY, 0, maxTop)}px`;
        };
        const up = () => {
          record.element.classList.remove('dragging');
          titlebar.removeEventListener('pointermove', move);
          titlebar.removeEventListener('pointerup', up);
          titlebar.removeEventListener('pointercancel', up);
        };
        titlebar.addEventListener('pointermove', move);
        titlebar.addEventListener('pointerup', up);
        titlebar.addEventListener('pointercancel', up);
        void layerRect;
      });
    }

    focus(id) {
      const record = this.windows.get(id);
      if (!record || record.minimized) return;
      this.activeId = id;
      record.element.style.zIndex = String(++this.zIndex);
      for (const entry of this.windows.values()) {
        const active = entry.id === id && !entry.minimized;
        entry.element.classList.toggle('focused', active);
        entry.taskButton.classList.toggle('active', active);
        entry.taskButton.setAttribute('aria-pressed', String(active));
      }
    }

    focusTop(excludeId) {
      const next = this.visibleWindows().filter((entry) => entry.id !== excludeId).pop();
      if (next) this.focus(next.id);
      else {
        this.activeId = null;
        for (const entry of this.windows.values()) entry.taskButton.classList.remove('active');
      }
    }

    minimize(id) {
      const record = this.windows.get(id);
      if (!record || record.minimized) return;
      record.minimized = true;
      record.element.hidden = true;
      record.element.classList.remove('focused');
      record.taskButton.classList.remove('active');
      record.taskButton.classList.add('minimized');
      if (this.activeId === id) this.focusTop(id);
    }

    restore(id) {
      const record = this.windows.get(id);
      if (!record) return;
      record.minimized = false;
      record.element.hidden = false;
      record.taskButton.classList.remove('minimized');
      record.element.classList.add('restoring');
      this.focus(id);
      setTimeout(() => record.element.classList.remove('restoring'), 180);
    }

    toggleMaximize(id) {
      const record = this.windows.get(id);
      if (!record || window.innerWidth <= 700) return;
      const button = Nimbus.$('.maximize', record.element);
      if (record.maximized) {
        record.maximized = false;
        record.element.classList.remove('maximized');
        if (record.previousBounds) Object.assign(record.element.style, record.previousBounds);
        button.innerHTML = Nimbus.icon('maximize');
        button.setAttribute('aria-label', 'Maximize window');
        button.title = 'Maximize';
      } else {
        record.previousBounds = {
          left: record.element.style.left, top: record.element.style.top,
          width: record.element.style.width, height: record.element.style.height
        };
        record.maximized = true;
        record.element.classList.add('maximized');
        button.innerHTML = Nimbus.icon('restore');
        button.setAttribute('aria-label', 'Restore window size');
        button.title = 'Restore';
      }
      button.setAttribute('aria-pressed', String(record.maximized));
      this.focus(id);
    }

    async close(id, force = false) {
      const record = this.windows.get(id);
      if (!record || record.closing) return false;
      if (!force && record.instance?.beforeClose) {
        record.closing = true;
        const allowed = await record.instance.beforeClose();
        record.closing = false;
        if (allowed === false) {
          this.restore(id);
          this.focus(id);
          return false;
        }
      }
      record.instance?.destroy?.();
      record.element.classList.add('closing');
      record.taskButton.remove();
      this.windows.delete(id);
      setTimeout(() => record.element.remove(), 150);
      if (this.activeId === id) this.focusTop(id);
      return true;
    }

    visibleWindows() {
      return Array.from(this.windows.values()).filter((entry) => !entry.minimized).sort((a, b) => Number(a.element.style.zIndex || 0) - Number(b.element.style.zIndex || 0));
    }

    keepWindowsInView() {
      for (const record of this.windows.values()) {
        if (record.maximized) continue;
        const maxLeft = Math.max(8, this.layer.clientWidth - record.element.offsetWidth - 8);
        const maxTop = Math.max(8, this.layer.clientHeight - 52);
        record.element.style.left = `${Nimbus.clamp(record.element.offsetLeft, 8, maxLeft)}px`;
        record.element.style.top = `${Nimbus.clamp(record.element.offsetTop, 8, maxTop)}px`;
      }
    }

    async closeAll() {
      for (const record of Array.from(this.windows.values())) await this.close(record.id);
    }
  }

  Nimbus.WindowManager = WindowManager;
})();
