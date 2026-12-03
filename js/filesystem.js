(function () {
  'use strict';

  const Nimbus = window.Nimbus;
  const STORAGE_KEY = 'nimbus.filesystem.v1';
  const HOME = '/home/user';

  class FileSystemError extends Error {
    constructor(message, code = 'FS_ERROR') {
      super(message);
      this.name = 'FileSystemError';
      this.code = code;
    }
  }

  const now = () => new Date().toISOString();
  const file = (content = '') => ({ type: 'file', content, created: now(), modified: now() });
  const folder = (children = {}) => ({ type: 'folder', children, created: now(), modified: now() });

  function initialFileSystem() {
    return folder({
      home: folder({
        user: folder({
          Desktop: folder({
            'About Nimbus.txt': file('NIMBUS OS\n=========\n\nA tiny desktop that lives entirely in your browser.\n\nTry these things:\n• Drag windows by their title bars.\n• Create a folder on the Desktop.\n• Open Terminal and type "help".\n• Change themes in Settings.\n\nYour files and preferences are saved on this device using LocalStorage.\n')
          }),
          Documents: folder({
            'Welcome.md': file('# Welcome to Nimbus\n\nThis is your personal workspace. Files, Terminal, and Editor all share the same virtual filesystem.\n\n## Quick start\n\n1. Open **Files** and browse to Documents.\n2. Double-click this file to edit it.\n3. Save with **Ctrl + S**.\n4. Open **Terminal** and run `ls Documents`.\n\nNothing leaves your browser.\n'),
            'Project Ideas.txt': file('PROJECT IDEAS\n\n[ ] Build something small and delightful\n[ ] Learn one new keyboard shortcut\n[ ] Organize the Desktop\n\nTip: use mkdir and touch in Terminal to create items here.\n')
          }),
          Downloads: folder({}),
          Pictures: folder({
            'README.txt': file('This folder is ready for your text-based SVG artwork and notes. Create an .svg file in Editor to get started.\n')
          }),
          Music: folder({}),
          '.profile': file('# Nimbus user profile\nexport USER=nimbus\nexport HOME=/home/user\n')
        })
      }),
      etc: folder({
        'motd': file('Welcome to Nimbus OS. Type help in Terminal for a list of commands.\n'),
        'os-release': file('NAME="Nimbus OS"\nVERSION="1.0"\nID=nimbus\n')
      })
    });
  }

  class VirtualFileSystem extends EventTarget {
    constructor() {
      super();
      this.root = this.load();
    }

    load() {
      try {
        const stored = localStorage.getItem(STORAGE_KEY);
        if (stored) {
          const parsed = JSON.parse(stored);
          if (this.validate(parsed)) return parsed;
        }
      } catch (error) {
        console.warn('Nimbus could not load the saved filesystem:', error);
      }
      const initial = initialFileSystem();
      this.root = initial;
      this.save();
      return initial;
    }

    validate(node) {
      if (!node || typeof node !== 'object' || !['file', 'folder'].includes(node.type)) return false;
      if (node.type === 'file') return typeof node.content === 'string';
      if (!node.children || typeof node.children !== 'object' || Array.isArray(node.children)) return false;
      return Object.entries(node.children).every(([name, child]) =>
        name && name !== '.' && name !== '..' && !name.includes('/') && !name.includes('\0') && this.validate(child)
      );
    }

    save() {
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(this.root));
        return true;
      } catch (error) {
        this.dispatchEvent(new CustomEvent('storageerror', { detail: error }));
        return false;
      }
    }

    changed(path, action) {
      this.save();
      this.dispatchEvent(new CustomEvent('change', { detail: { path, action } }));
    }

    resolve(input = '.', cwd = HOME) {
      let value = String(input || '.').trim();
      if (!value) value = '.';
      if (value === '~') value = HOME;
      else if (value.startsWith('~/')) value = HOME + value.slice(1);
      const segments = value.startsWith('/') ? [] : cwd.split('/').filter(Boolean);
      for (const segment of value.split('/')) {
        if (!segment || segment === '.') continue;
        if (segment === '..') segments.pop();
        else segments.push(segment);
      }
      return `/${segments.join('/')}` || '/';
    }

    parts(path) {
      return path.split('/').filter(Boolean);
    }

    parent(path) {
      const parts = this.parts(path);
      parts.pop();
      return `/${parts.join('/')}` || '/';
    }

    basename(path) {
      if (path === '/') return '/';
      return this.parts(path).pop();
    }

    join(base, name) {
      return base === '/' ? `/${name}` : `${base}/${name}`;
    }

    get(path, cwd = HOME) {
      const resolved = this.resolve(path, cwd);
      let node = this.root;
      for (const part of this.parts(resolved)) {
        if (!node || node.type !== 'folder' || !Object.prototype.hasOwnProperty.call(node.children, part)) return null;
        node = node.children[part];
      }
      return node;
    }

    assertName(name) {
      if (typeof name !== 'string' || !name.trim()) throw new FileSystemError('A name is required.', 'INVALID_NAME');
      if (name !== name.trim()) throw new FileSystemError('Names cannot start or end with spaces.', 'INVALID_NAME');
      if (name.includes('/') || name.includes('\0') || name === '.' || name === '..') {
        throw new FileSystemError('Names cannot contain slashes or be "." or "..".', 'INVALID_NAME');
      }
      if (name.length > 120) throw new FileSystemError('Names must be 120 characters or fewer.', 'INVALID_NAME');
    }

    getParent(path, cwd = HOME) {
      const resolved = this.resolve(path, cwd);
      if (resolved === '/') throw new FileSystemError('The root folder cannot be modified.', 'ROOT');
      const parentPath = this.parent(resolved);
      const parent = this.get(parentPath);
      if (!parent) throw new FileSystemError(`${parentPath}: No such folder.`, 'NOT_FOUND');
      if (parent.type !== 'folder') throw new FileSystemError(`${parentPath}: Not a folder.`, 'NOT_FOLDER');
      return { resolved, parentPath, parent, name: this.basename(resolved) };
    }

    list(path = HOME, cwd = HOME) {
      const resolved = this.resolve(path, cwd);
      const node = this.get(resolved);
      if (!node) throw new FileSystemError(`${resolved}: No such file or folder.`, 'NOT_FOUND');
      if (node.type !== 'folder') throw new FileSystemError(`${resolved}: Not a folder.`, 'NOT_FOLDER');
      return Object.entries(node.children).map(([name, child]) => ({
        name,
        path: this.join(resolved, name),
        type: child.type,
        modified: child.modified,
        size: child.type === 'file' ? new Blob([child.content]).size : Object.keys(child.children).length
      })).sort((a, b) => a.type === b.type ? a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' }) : a.type === 'folder' ? -1 : 1);
    }

    stat(path, cwd = HOME) {
      const resolved = this.resolve(path, cwd);
      const node = this.get(resolved);
      if (!node) throw new FileSystemError(`${resolved}: No such file or folder.`, 'NOT_FOUND');
      return {
        path: resolved,
        name: this.basename(resolved),
        type: node.type,
        modified: node.modified,
        created: node.created,
        size: node.type === 'file' ? new Blob([node.content]).size : Object.keys(node.children).length
      };
    }

    readFile(path, cwd = HOME) {
      const resolved = this.resolve(path, cwd);
      const node = this.get(resolved);
      if (!node) throw new FileSystemError(`${resolved}: No such file.`, 'NOT_FOUND');
      if (node.type !== 'file') throw new FileSystemError(`${resolved}: Is a folder.`, 'IS_FOLDER');
      return node.content;
    }

    mkdir(path, cwd = HOME, options = {}) {
      const resolved = this.resolve(path, cwd);
      if (this.get(resolved)) {
        if (options.parents && this.get(resolved).type === 'folder') return resolved;
        throw new FileSystemError(`${resolved}: Already exists.`, 'EXISTS');
      }
      if (options.parents) {
        let current = '/';
        for (const part of this.parts(resolved)) {
          const next = this.join(current, part);
          const existing = this.get(next);
          if (existing && existing.type !== 'folder') throw new FileSystemError(`${next}: Not a folder.`, 'NOT_FOLDER');
          if (!existing) {
            const { parent, name } = this.getParent(next);
            parent.children[name] = folder();
            parent.modified = now();
          }
          current = next;
        }
        this.changed(resolved, 'mkdir');
        return resolved;
      }
      const { parent, name } = this.getParent(resolved);
      this.assertName(name);
      parent.children[name] = folder();
      parent.modified = now();
      this.changed(resolved, 'mkdir');
      return resolved;
    }

    writeFile(path, content = '', cwd = HOME, options = {}) {
      const { resolved, parent, name } = this.getParent(path, cwd);
      this.assertName(name);
      const existing = parent.children[name];
      if (existing && existing.type === 'folder') throw new FileSystemError(`${resolved}: Is a folder.`, 'IS_FOLDER');
      if (existing && options.exclusive) throw new FileSystemError(`${resolved}: Already exists.`, 'EXISTS');
      const timestamp = now();
      if (existing) {
        existing.content = String(content);
        existing.modified = timestamp;
      } else {
        parent.children[name] = file(String(content));
      }
      parent.modified = timestamp;
      this.changed(resolved, existing ? 'write' : 'create');
      return resolved;
    }

    touch(path, cwd = HOME) {
      const resolved = this.resolve(path, cwd);
      const existing = this.get(resolved);
      if (existing) {
        existing.modified = now();
        this.changed(resolved, 'touch');
        return resolved;
      }
      return this.writeFile(resolved, '', HOME, { exclusive: true });
    }

    remove(path, cwd = HOME, options = {}) {
      const { resolved, parent, name } = this.getParent(path, cwd);
      const node = parent.children[name];
      if (!node) {
        if (options.force) return resolved;
        throw new FileSystemError(`${resolved}: No such file or folder.`, 'NOT_FOUND');
      }
      if (node.type === 'folder' && Object.keys(node.children).length && !options.recursive) {
        throw new FileSystemError(`${resolved}: Folder is not empty (use -r to remove it).`, 'NOT_EMPTY');
      }
      if (node.type === 'folder' && !options.recursive) {
        throw new FileSystemError(`${resolved}: Is a folder (use -r to remove it).`, 'IS_FOLDER');
      }
      delete parent.children[name];
      parent.modified = now();
      this.changed(resolved, 'remove');
      return resolved;
    }

    rename(path, newName, cwd = HOME) {
      this.assertName(newName);
      const { resolved, parent, name } = this.getParent(path, cwd);
      if (!parent.children[name]) throw new FileSystemError(`${resolved}: No such file or folder.`, 'NOT_FOUND');
      if (name === newName) return resolved;
      if (Object.prototype.hasOwnProperty.call(parent.children, newName)) {
        throw new FileSystemError(`${newName}: Already exists.`, 'EXISTS');
      }
      const entries = Object.entries(parent.children);
      parent.children = {};
      for (const [entryName, node] of entries) parent.children[entryName === name ? newName : entryName] = node;
      parent.modified = now();
      const newPath = this.join(this.parent(resolved), newName);
      this.changed(newPath, 'rename');
      return newPath;
    }

    uniquePath(path, cwd = HOME) {
      const resolved = this.resolve(path, cwd);
      if (!this.get(resolved)) return resolved;
      const parentPath = this.parent(resolved);
      const original = this.basename(resolved);
      const dot = original.lastIndexOf('.');
      const stem = dot > 0 ? original.slice(0, dot) : original;
      const extension = dot > 0 ? original.slice(dot) : '';
      let index = 2;
      let candidate;
      do {
        candidate = this.join(parentPath, `${stem} ${index}${extension}`);
        index += 1;
      } while (this.get(candidate));
      return candidate;
    }

    usage() {
      return new Blob([JSON.stringify(this.root)]).size;
    }

    export() {
      return JSON.stringify({ format: 'nimbus-filesystem', version: 1, exportedAt: now(), root: this.root }, null, 2);
    }

    import(serialized) {
      const data = JSON.parse(serialized);
      const root = data && data.format === 'nimbus-filesystem' ? data.root : data;
      if (!this.validate(root) || root.type !== 'folder') throw new FileSystemError('This file is not a valid Nimbus filesystem backup.', 'INVALID_BACKUP');
      if (!this.get) return;
      this.root = root;
      if (!this.get(HOME)) this.root = initialFileSystem();
      this.changed('/', 'import');
    }

    reset() {
      this.root = initialFileSystem();
      this.changed('/', 'reset');
    }
  }

  Nimbus.FileSystemError = FileSystemError;
  Nimbus.fs = new VirtualFileSystem();
  Nimbus.HOME = HOME;
})();
