(function () {
  'use strict';

  const Nimbus = window.Nimbus;

  Nimbus.registerApp({
    id: 'editor',
    title: 'Editor',
    icon: 'file-text',
    width: 790,
    height: 560,
    minWidth: 420,
    minHeight: 320,
    singleton: true,
    mount(container, win, options) {
      let currentPath = null;
      let dirty = false;
      container.innerHTML = `
        <div class="editor">
          <div class="editor-toolbar">
            <div class="toolbar-group">
              <button class="button ghost editor-new">${Nimbus.icon('file-plus')}<span>New</span></button>
              <button class="button ghost editor-open">${Nimbus.icon('folder')}<span>Open</span></button>
            </div>
            <span class="editor-file-label">Untitled</span>
            <div class="toolbar-group">
              <button class="button ghost editor-save-as">Save as</button>
              <button class="button primary editor-save">${Nimbus.icon('save')}<span>Save</span><kbd>Ctrl S</kbd></button>
            </div>
          </div>
          <div class="editor-document"><textarea class="editor-textarea" aria-label="Text editor" placeholder="Start writing…" spellcheck="true"></textarea></div>
          <div class="editor-status"><span class="editor-save-state">No file open</span><span class="editor-position">Ln 1, Col 1</span><span class="editor-stats">0 characters</span></div>
        </div>`;
      const $ = (selector) => Nimbus.$(selector, container);
      const textarea = $('.editor-textarea');

      function updateTitle() {
        const name = currentPath ? Nimbus.fs.basename(currentPath) : 'Untitled';
        $('.editor-file-label').textContent = name;
        win.setTitle(`${dirty ? '• ' : ''}${name} — Editor`);
        $('.editor-save-state').textContent = dirty ? 'Unsaved changes' : currentPath ? `Saved · ${Nimbus.displayPath(currentPath)}` : 'No file open';
        $('.editor-save-state').classList.toggle('unsaved', dirty);
      }

      function updateStats() {
        const lines = textarea.value.split('\n').length;
        $('.editor-stats').textContent = `${lines} line${lines === 1 ? '' : 's'} · ${textarea.value.length} character${textarea.value.length === 1 ? '' : 's'}`;
        const before = textarea.value.slice(0, textarea.selectionStart);
        const rows = before.split('\n');
        $('.editor-position').textContent = `Ln ${rows.length}, Col ${rows[rows.length - 1].length + 1}`;
      }

      function setDocument(path, content) {
        currentPath = path;
        textarea.value = content;
        dirty = false;
        updateTitle();
        updateStats();
        textarea.focus();
        textarea.setSelectionRange(0, 0);
      }

      async function confirmDiscard() {
        if (!dirty) return true;
        return Nimbus.ui.confirm({
          title: 'Discard unsaved changes?',
          message: 'Your changes have not been saved. Continuing will discard them.',
          confirmText: 'Discard changes', cancelText: 'Keep editing', danger: true
        });
      }

      async function openFile(path) {
        if (!await confirmDiscard()) return false;
        try {
          const resolved = Nimbus.fs.resolve(path || Nimbus.HOME);
          const content = Nimbus.fs.readFile(resolved);
          setDocument(resolved, content);
          return true;
        } catch (error) {
          Nimbus.ui.toast(error.message, 'error');
          return false;
        }
      }

      async function promptOpen() {
        const path = await Nimbus.ui.prompt({
          title: 'Open a virtual file',
          message: 'Enter a path from your Nimbus drive, such as ~/Documents/Welcome.md.',
          label: 'File path', value: currentPath || '~/Documents/Welcome.md', confirmText: 'Open'
        });
        if (path) await openFile(path);
      }

      function save(path = currentPath) {
        if (!path) return saveAs();
        try {
          currentPath = Nimbus.fs.writeFile(path, textarea.value);
          dirty = false;
          updateTitle();
          Nimbus.ui.toast(`Saved ${Nimbus.fs.basename(currentPath)}.`);
          return true;
        } catch (error) {
          Nimbus.ui.toast(error.message, 'error');
          return false;
        }
      }

      async function saveAs() {
        const suggested = currentPath || Nimbus.fs.uniquePath(`${Nimbus.HOME}/Documents/Untitled.txt`);
        const path = await Nimbus.ui.prompt({
          title: 'Save file as',
          message: 'Use an absolute path or a path relative to your Home folder.',
          label: 'Save path', value: Nimbus.displayPath(suggested), confirmText: 'Save', selectStem: true
        });
        if (!path) return false;
        const resolved = Nimbus.fs.resolve(path, Nimbus.HOME);
        if (resolved !== currentPath && Nimbus.fs.get(resolved)?.type === 'file') {
          const overwrite = await Nimbus.ui.confirm({ title: 'Replace existing file?', message: `A file already exists at ${Nimbus.displayPath(resolved)}. Saving will replace its contents.`, confirmText: 'Replace', cancelText: 'Cancel', danger: true });
          if (!overwrite) return false;
        }
        return save(resolved);
      }

      async function newDocument() {
        if (!await confirmDiscard()) return;
        setDocument(null, '');
      }

      textarea.addEventListener('input', () => { dirty = true; updateTitle(); updateStats(); });
      textarea.addEventListener('click', updateStats);
      textarea.addEventListener('keyup', updateStats);
      textarea.addEventListener('select', updateStats);
      $('.editor-save').addEventListener('click', () => save());
      $('.editor-save-as').addEventListener('click', saveAs);
      $('.editor-open').addEventListener('click', promptOpen);
      $('.editor-new').addEventListener('click', newDocument);
      container.addEventListener('keydown', (event) => {
        if (event.ctrlKey && event.key.toLowerCase() === 's') {
          event.preventDefault();
          if (event.shiftKey) saveAs(); else save();
        }
        if (event.ctrlKey && event.key.toLowerCase() === 'o') { event.preventDefault(); promptOpen(); }
      });
      updateTitle();
      updateStats();
      if (options.path) openFile(options.path);
      else setTimeout(() => textarea.focus(), 80);

      return {
        reuse(nextOptions) { if (nextOptions.path) openFile(nextOptions.path); else textarea.focus(); },
        beforeClose: confirmDiscard,
        getPath() { return currentPath; }
      };
    }
  });
})();
