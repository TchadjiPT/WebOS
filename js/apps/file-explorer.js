(function () {
  'use strict';

  const Nimbus = window.Nimbus;

  function fileIcon(entry) {
    if (entry.type === 'folder') return 'folder';
    const extension = entry.name.split('.').pop().toLowerCase();
    if (['png', 'jpg', 'jpeg', 'gif', 'svg', 'webp'].includes(extension)) return 'image';
    return 'file-text';
  }

  Nimbus.registerApp({
    id: 'files',
    title: 'Files',
    icon: 'folder',
    width: 880,
    height: 570,
    minWidth: 480,
    minHeight: 330,
    singleton: true,
    mount(container, win, options) {
      let cwd = Nimbus.HOME;
      let history = [cwd];
      let historyIndex = 0;
      let selectedPath = null;
      let query = '';
      let view = 'grid';
      try { view = localStorage.getItem('nimbus.files.view') === 'list' ? 'list' : 'grid'; } catch (_) { /* Memory fallback. */ }

      container.innerHTML = `
        <div class="explorer">
          <div class="explorer-toolbar">
            <div class="toolbar-group navigation-controls">
              <button class="icon-button small back" aria-label="Go back" title="Back">${Nimbus.icon('arrow-left')}</button>
              <button class="icon-button small forward" aria-label="Go forward" title="Forward">${Nimbus.icon('arrow-right')}</button>
              <button class="icon-button small up" aria-label="Parent folder" title="Up one level">${Nimbus.icon('arrow-up')}</button>
            </div>
            <nav class="breadcrumb" aria-label="Current folder"></nav>
            <div class="toolbar-group explorer-actions">
              <button class="icon-button small new-folder" aria-label="New folder" title="New folder">${Nimbus.icon('folder-plus')}</button>
              <button class="icon-button small new-file" aria-label="New file" title="New file">${Nimbus.icon('file-plus')}</button>
              <button class="icon-button small refresh" aria-label="Refresh folder" title="Refresh">${Nimbus.icon('refresh')}</button>
              <button class="icon-button small view-toggle" aria-label="Switch to list view" title="List view">${Nimbus.icon(view === 'grid' ? 'list' : 'grid')}</button>
            </div>
            <label class="explorer-search">${Nimbus.icon('search')}<input type="search" placeholder="Search this folder" aria-label="Search this folder"></label>
          </div>
          <div class="explorer-layout">
            <aside class="explorer-sidebar">
              <div class="sidebar-label">QUICK ACCESS</div>
              <button class="sidebar-link" data-path="${Nimbus.HOME}">${Nimbus.icon('home')}<span>Home</span></button>
              <button class="sidebar-link" data-path="${Nimbus.HOME}/Desktop">${Nimbus.icon('desktop')}<span>Desktop</span></button>
              <button class="sidebar-link" data-path="${Nimbus.HOME}/Documents">${Nimbus.icon('file-text')}<span>Documents</span></button>
              <button class="sidebar-link" data-path="${Nimbus.HOME}/Downloads">${Nimbus.icon('download')}<span>Downloads</span></button>
              <button class="sidebar-link" data-path="${Nimbus.HOME}/Pictures">${Nimbus.icon('image')}<span>Pictures</span></button>
              <div class="sidebar-label sidebar-second">SYSTEM</div>
              <button class="sidebar-link" data-path="/">${Nimbus.icon('drive')}<span>Nimbus Drive</span></button>
              <div class="sidebar-storage"><div>${Nimbus.icon('drive')}<span>Local storage</span></div><div class="storage-track"><span></span></div><small></small></div>
            </aside>
            <div class="explorer-main">
              <div class="file-grid" role="list" aria-label="Folder contents"></div>
              <div class="explorer-empty" hidden><div>${Nimbus.icon('folder')}</div><h3>This folder is empty</h3><p>Create a folder or file to get started.</p></div>
            </div>
          </div>
          <div class="explorer-status"><span class="item-count"></span><span class="selection-status">Select an item to see details</span><div class="selection-actions"><button class="text-button open-selected" disabled>Open</button><button class="text-button rename-selected" disabled>Rename</button><button class="text-button delete-selected danger-text" disabled>Delete</button></div></div>
        </div>`;

      const $ = (selector) => Nimbus.$(selector, container);
      const grid = $('.file-grid');
      const search = $('.explorer-search input');

      function report(error) {
        Nimbus.ui.toast(error.message || String(error), 'error');
      }

      function renderBreadcrumb() {
        const breadcrumb = $('.breadcrumb');
        breadcrumb.innerHTML = '';
        const rootButton = document.createElement('button');
        rootButton.innerHTML = Nimbus.icon('drive');
        rootButton.title = 'Nimbus Drive';
        rootButton.setAttribute('aria-label', 'Nimbus Drive');
        rootButton.addEventListener('click', () => navigate('/'));
        breadcrumb.appendChild(rootButton);
        if (cwd !== '/') {
          let current = '';
          Nimbus.fs.parts(cwd).forEach((part, index, parts) => {
            current += `/${part}`;
            const target = current;
            const chevron = document.createElement('span');
            chevron.className = 'breadcrumb-chevron';
            chevron.innerHTML = Nimbus.icon('chevron-right');
            breadcrumb.appendChild(chevron);
            const button = document.createElement('button');
            button.textContent = target === Nimbus.HOME ? 'Home' : part;
            if (index === parts.length - 1) button.setAttribute('aria-current', 'location');
            button.addEventListener('click', () => navigate(target));
            breadcrumb.appendChild(button);
          });
        }
      }

      function updateStatus(entries) {
        $('.item-count').textContent = `${entries.length} item${entries.length === 1 ? '' : 's'}${query ? ' found' : ''}`;
        const selected = selectedPath ? Nimbus.fs.get(selectedPath) : null;
        $('.open-selected').disabled = !selected;
        $('.rename-selected').disabled = !selected;
        $('.delete-selected').disabled = !selected;
        if (selected) {
          try {
            const stat = Nimbus.fs.stat(selectedPath);
            $('.selection-status').textContent = stat.type === 'folder' ? `${stat.name} · ${stat.size} item${stat.size === 1 ? '' : 's'}` : `${stat.name} · ${Nimbus.formatBytes(stat.size)}`;
          } catch (_) { $('.selection-status').textContent = ''; }
        } else $('.selection-status').textContent = query ? `Results for “${query}”` : 'Select an item to see details';
        $('.back').disabled = historyIndex <= 0;
        $('.forward').disabled = historyIndex >= history.length - 1;
        $('.up').disabled = cwd === '/';
        Nimbus.$$('.sidebar-link', container).forEach((button) => button.classList.toggle('active', button.dataset.path === cwd));
        const usage = Nimbus.fs.usage();
        $('.sidebar-storage small').textContent = `${Nimbus.formatBytes(usage)} stored locally`;
        $('.storage-track span').style.width = `${Math.min(100, Math.max(3, usage / 5242880 * 100))}%`;
      }

      function select(path) {
        selectedPath = path;
        Nimbus.$$('.file-item', grid).forEach((item) => {
          const active = item.dataset.path === path;
          item.classList.toggle('selected', active);
          item.setAttribute('aria-selected', String(active));
        });
        updateStatus(Nimbus.fs.list(cwd).filter((entry) => entry.name.toLowerCase().includes(query.toLowerCase())));
      }

      function openEntry(path) {
        const node = Nimbus.fs.get(path);
        if (!node) return render();
        if (node.type === 'folder') navigate(path);
        else Nimbus.wm.open('editor', { path });
      }

      function showItemMenu(event, path) {
        event.preventDefault();
        select(path);
        Nimbus.ui.menu(event.clientX, event.clientY, [
          { label: 'Open', icon: 'external', action: () => openEntry(path) },
          { label: 'Rename', icon: 'edit', action: () => renameSelected() },
          { separator: true },
          { label: 'Delete', icon: 'trash', danger: true, action: () => deleteSelected() }
        ]);
      }

      function render() {
        let entries;
        try { entries = Nimbus.fs.list(cwd); }
        catch (_) {
          cwd = Nimbus.fs.get(Nimbus.HOME) ? Nimbus.HOME : '/';
          history = [cwd];
          historyIndex = 0;
          entries = Nimbus.fs.list(cwd);
        }
        if (selectedPath && !Nimbus.fs.get(selectedPath)) selectedPath = null;
        const visible = entries.filter((entry) => entry.name.toLowerCase().includes(query.toLowerCase()));
        grid.className = `file-grid view-${view}`;
        grid.innerHTML = '';
        for (const entry of visible) {
          const item = document.createElement('div');
          item.className = `file-item${selectedPath === entry.path ? ' selected' : ''}`;
          item.tabIndex = 0;
          item.dataset.path = entry.path;
          item.setAttribute('role', 'listitem');
          item.setAttribute('aria-selected', String(selectedPath === entry.path));
          item.setAttribute('aria-label', `${entry.name}, ${entry.type}`);
          item.innerHTML = `<div class="file-item-icon ${entry.type}">${Nimbus.icon(fileIcon(entry))}</div><span class="file-name"></span><span class="file-meta"></span>`;
          Nimbus.$('.file-name', item).textContent = entry.name;
          Nimbus.$('.file-meta', item).textContent = entry.type === 'folder' ? `${entry.size} item${entry.size === 1 ? '' : 's'} · ${Nimbus.formatModified(entry.modified)}` : `${Nimbus.formatBytes(entry.size)} · ${Nimbus.formatModified(entry.modified)}`;
          item.addEventListener('click', () => {
            select(entry.path);
            if (window.matchMedia('(pointer: coarse)').matches) openEntry(entry.path);
          });
          item.addEventListener('dblclick', () => openEntry(entry.path));
          item.addEventListener('keydown', (event) => {
            if (event.key === 'Enter') { event.preventDefault(); openEntry(entry.path); }
            if (event.key === 'Delete') { event.preventDefault(); select(entry.path); deleteSelected(); }
            if (event.key === 'F2') { event.preventDefault(); select(entry.path); renameSelected(); }
          });
          item.addEventListener('contextmenu', (event) => showItemMenu(event, entry.path));
          grid.appendChild(item);
        }
        $('.explorer-empty').hidden = visible.length !== 0;
        if (!visible.length && query) {
          $('.explorer-empty h3').textContent = 'No matching items';
          $('.explorer-empty p').textContent = `Nothing in this folder matches “${query}”.`;
        } else {
          $('.explorer-empty h3').textContent = 'This folder is empty';
          $('.explorer-empty p').textContent = 'Create a folder or file to get started.';
        }
        renderBreadcrumb();
        updateStatus(visible);
        win.setTitle(`${cwd === '/' ? 'Nimbus Drive' : Nimbus.fs.basename(cwd)} — Files`);
      }

      function navigate(path, push = true) {
        let resolved;
        try {
          resolved = Nimbus.fs.resolve(path, cwd);
          const node = Nimbus.fs.get(resolved);
          if (!node) throw new Error(`${resolved}: Folder not found.`);
          if (node.type !== 'folder') throw new Error(`${resolved}: Not a folder.`);
        } catch (error) { report(error); return; }
        if (push) {
          history = history.slice(0, historyIndex + 1);
          if (history[historyIndex] !== resolved) history.push(resolved);
          historyIndex = history.length - 1;
        }
        cwd = resolved;
        selectedPath = null;
        query = '';
        search.value = '';
        render();
      }

      async function createItem(type) {
        const isFolder = type === 'folder';
        const suggested = Nimbus.fs.uniquePath(Nimbus.fs.join(cwd, isFolder ? 'New folder' : 'Untitled.txt'));
        const name = await Nimbus.ui.prompt({
          title: isFolder ? 'Create a new folder' : 'Create a new file',
          label: isFolder ? 'Folder name' : 'File name',
          value: Nimbus.fs.basename(suggested),
          confirmText: 'Create',
          selectStem: !isFolder
        });
        if (!name) return;
        try {
          const path = Nimbus.fs.join(cwd, name);
          if (isFolder) Nimbus.fs.mkdir(path);
          else Nimbus.fs.writeFile(path, '', Nimbus.HOME, { exclusive: true });
          selectedPath = path;
          render();
          Nimbus.ui.toast(`${isFolder ? 'Folder' : 'File'} “${name}” created.`);
        } catch (error) { report(error); }
      }

      async function renameSelected() {
        if (!selectedPath || !Nimbus.fs.get(selectedPath)) return;
        const oldPath = selectedPath;
        const name = await Nimbus.ui.prompt({ title: 'Rename item', label: 'New name', value: Nimbus.fs.basename(oldPath), confirmText: 'Rename', selectStem: true });
        if (!name || name === Nimbus.fs.basename(oldPath)) return;
        try {
          selectedPath = Nimbus.fs.rename(oldPath, name);
          render();
          Nimbus.ui.toast(`Renamed to “${name}”.`);
        } catch (error) { report(error); }
      }

      async function deleteSelected() {
        if (!selectedPath || !Nimbus.fs.get(selectedPath)) return;
        const path = selectedPath;
        const node = Nimbus.fs.get(path);
        const confirmed = await Nimbus.ui.confirm({
          title: `Delete ${node.type}?`,
          message: `“${Nimbus.fs.basename(path)}” will be permanently removed from your Nimbus drive.`,
          confirmText: 'Delete', cancelText: 'Keep item', danger: true
        });
        if (!confirmed) return;
        try {
          Nimbus.fs.remove(path, Nimbus.HOME, { recursive: true });
          selectedPath = null;
          render();
          Nimbus.ui.toast(`“${Nimbus.fs.basename(path)}” deleted.`, 'info');
        } catch (error) { report(error); }
      }

      $('.back').addEventListener('click', () => {
        if (historyIndex <= 0) return;
        historyIndex -= 1;
        navigate(history[historyIndex], false);
      });
      $('.forward').addEventListener('click', () => {
        if (historyIndex >= history.length - 1) return;
        historyIndex += 1;
        navigate(history[historyIndex], false);
      });
      $('.up').addEventListener('click', () => navigate(Nimbus.fs.parent(cwd)));
      $('.new-folder').addEventListener('click', () => createItem('folder'));
      $('.new-file').addEventListener('click', () => createItem('file'));
      $('.refresh').addEventListener('click', render);
      $('.open-selected').addEventListener('click', () => selectedPath && openEntry(selectedPath));
      $('.rename-selected').addEventListener('click', renameSelected);
      $('.delete-selected').addEventListener('click', deleteSelected);
      $('.view-toggle').addEventListener('click', () => {
        view = view === 'grid' ? 'list' : 'grid';
        $('.view-toggle').innerHTML = Nimbus.icon(view === 'grid' ? 'list' : 'grid');
        $('.view-toggle').title = view === 'grid' ? 'List view' : 'Grid view';
        $('.view-toggle').setAttribute('aria-label', `Switch to ${view === 'grid' ? 'list' : 'grid'} view`);
        try { localStorage.setItem('nimbus.files.view', view); } catch (_) { /* Memory fallback. */ }
        render();
      });
      search.addEventListener('input', () => { query = search.value; selectedPath = null; render(); });
      Nimbus.$$('.sidebar-link', container).forEach((button) => button.addEventListener('click', () => navigate(button.dataset.path)));
      grid.addEventListener('contextmenu', (event) => {
        if (event.target.closest('.file-item')) return;
        event.preventDefault();
        Nimbus.ui.menu(event.clientX, event.clientY, [
          { label: 'New folder', icon: 'folder-plus', action: () => createItem('folder') },
          { label: 'New file', icon: 'file-plus', action: () => createItem('file') },
          { separator: true },
          { label: 'Refresh', icon: 'refresh', action: render }
        ]);
      });
      const fsChanged = () => render();
      Nimbus.fs.addEventListener('change', fsChanged);
      if (options.path) navigate(options.path);
      else render();

      return {
        reuse(nextOptions) { if (nextOptions.path) navigate(nextOptions.path); else render(); },
        openPath(path) { navigate(path); },
        destroy() { Nimbus.fs.removeEventListener('change', fsChanged); }
      };
    }
  });
})();
