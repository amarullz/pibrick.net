(() => {
  'use strict';

  const DB_NAME = 'pibrick-cms';
  const DB_VERSION = 1;
  const STORE = 'handles';
  const HANDLE_KEY = 'website-root';
  const EXPECTED_APP = 'pibrick-static-dynamic';
  const EXPECTED_SCHEMA = 1;
  const REQUIRED_FILES = [
    '.cms/project.json',
    '.cms/data/site.json',
    '.cms/data/posts.json',
    '.cms/data/models.json',
    '.cms/data/gallery.json',
    '.cms/data/slideshow.json',
    'www/web.js',
    'www/web.css',
  ];
  const REQUIRED_DIRS = [
    '.cms/data/posts',
    '.cms/data/pages',
    '.cms/data/models',
    '.cms/templates',
    '.cms/assets',
    'assets/img',
    'assets/img/post',
    'assets/img/community',
    'assets/img/slideshow',
    'assets/img/model',
    'assets/img/model/pocketcm5',
    'assets/img/model/slide',
    'assets/img/media',
    'www',
    'www/img',
    '3d'
  ];

  const state = {
    root: null,
    project: null,
    data: null,
    validation: null,
    route: 'dashboard',
    busy: false
  };

  const $ = (selector, scope = document) => scope.querySelector(selector);
  const page = $('#page-content');

  function openDatabase() {
    return new Promise((resolve, reject) => {
      if (!('indexedDB' in window)) return reject(new Error('IndexedDB is unavailable in this browser.'));
      const request = indexedDB.open(DB_NAME, DB_VERSION);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE);
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error || new Error('Could not open browser storage.'));
    });
  }

  async function storeHandle(handle) {
    const db = await openDatabase();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, 'readwrite');
      tx.objectStore(STORE).put(handle, HANDLE_KEY);
      tx.oncomplete = () => { db.close(); resolve(); };
      tx.onerror = () => { db.close(); reject(tx.error); };
    });
  }

  async function readHandle() {
    const db = await openDatabase();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, 'readonly');
      const request = tx.objectStore(STORE).get(HANDLE_KEY);
      request.onsuccess = () => { const value = request.result || null; db.close(); resolve(value); };
      request.onerror = () => { db.close(); reject(request.error); };
    });
  }

  async function removeHandle() {
    const db = await openDatabase();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, 'readwrite');
      tx.objectStore(STORE).delete(HANDLE_KEY);
      tx.oncomplete = () => { db.close(); resolve(); };
      tx.onerror = () => { db.close(); reject(tx.error); };
    });
  }

  async function permission(handle, request = false) {
    const options = { mode: 'readwrite' };
    let result = await handle.queryPermission(options);
    if (result !== 'granted' && request) result = await handle.requestPermission(options);
    return result;
  }

  async function getFile(root, path) {
    const parts = path.split('/').filter(Boolean);
    let dir = root;
    for (const part of parts.slice(0, -1)) dir = await dir.getDirectoryHandle(part);
    return dir.getFileHandle(parts.at(-1));
  }

  async function readText(root, path) {
    const handle = await getFile(root, path);
    const file = await handle.getFile();
    return file.text();
  }

  async function existsFile(root, path) {
    try { await getFile(root, path); return true; } catch { return false; }
  }

  async function existsDir(root, path) {
    try {
      let dir = root;
      for (const part of path.split('/').filter(Boolean)) dir = await dir.getDirectoryHandle(part);
      return true;
    } catch { return false; }
  }

  // Root-level HTML files are reserved for the website shell or existing pages.
  // Files inside .cms/ and 3d/ are intentionally not considered.
  const RESERVED_STATIC_PAGE_SLUGS = new Set(['index', '404', '500']);

  async function rootHTMLSlugs(root) {
    const slugs = new Set();
    try {
      for await (const [name, handle] of root.entries()) {
        if (handle.kind !== 'file' || !/\.html?$/i.test(name)) continue;
        slugs.add(name.replace(/\.html?$/i, '').toLowerCase());
      }
    } catch (error) {
      console.warn('Could not inspect root-level HTML files:', error);
    }
    return slugs;
  }

  async function validateProject(root) {
    const checks = [];
    const add = (label, ok, detail = '') => checks.push({ label, ok, detail });
    let marker = null;
    try {
      marker = JSON.parse(await readText(root, '.cms/project.json'));
      const identityOK = marker.application === EXPECTED_APP;
      const versionOK = Number(marker.schemaVersion) === EXPECTED_SCHEMA;
      add('piBrick project identity', identityOK, identityOK ? 'Recognized piBrick Static-Dynamic project.' : 'This folder is not a piBrick Static-Dynamic project.');
      add('Project schema compatibility', versionOK, versionOK ? `Schema version ${EXPECTED_SCHEMA}.` : `This CMS supports schema ${EXPECTED_SCHEMA}; found ${marker.schemaVersion ?? 'unknown'}.`);
    } catch (error) {
      add('piBrick project identity', false, 'Missing or invalid .cms/project.json.');
      add('Project schema compatibility', false, 'Cannot verify project schema.');
    }

    for (const path of REQUIRED_FILES.slice(1)) {
      const ok = await existsFile(root, path);
      add(path, ok, ok ? 'File found.' : 'Required file is missing.');
    }
    add('Shared image library', await existsDir(root, 'assets/img'), 'Image root contains protected post/model assets and the editable media library.');
    add('Protected post images', await existsDir(root, 'assets/img/post'), 'Post covers are managed by Posts CMS.');
    add('Protected model images', await existsDir(root, 'assets/img/model'), 'Model images are managed by Models CMS.');
    add('Protected community images', await existsDir(root, 'assets/img/community'), 'Community gallery images are managed by Homepage CMS.');
    add('Protected slideshow images', await existsDir(root, 'assets/img/slideshow'), 'Slideshow images are managed by Homepage CMS.');
    add('Editable media library', await existsDir(root, 'assets/img/media'), 'Unlinked and general-purpose uploads are stored here.');
    add('Web static assets', await existsDir(root, 'www'), 'Generated website JavaScript and CSS live in www/.');
    add('Web image output', await existsDir(root, 'www/img'), 'Generated website image assets live in www/img/.');
    for (const path of REQUIRED_DIRS) {
      const ok = await existsDir(root, path);
      add(path + '/', ok, ok ? 'Directory found.' : 'Required directory is missing.');
    }

    const structureOK = checks.every(item => item.ok);
    let data = null;
    const parsed = {};
    if (structureOK) {
      for (const [key, path] of Object.entries({
        site: '.cms/data/site.json', posts: '.cms/data/posts.json', pages: '.cms/data/pages.json', models: '.cms/data/models.json',
        gallery: '.cms/data/gallery.json', slideshow: '.cms/data/slideshow.json', downloads: '.cms/data/downloads.json'
      })) {
        try {
          if ((key === 'pages' || key === 'downloads') && !(await existsFile(root, path))) {
            parsed[key] = [];
            add(`${path} syntax`, true, `New ${key} metadata file will be initialized for this workspace.`);
            continue;
          }
          parsed[key] = JSON.parse(await readText(root, path));
          const shapeOK = key === 'site' ? !!parsed[key] && typeof parsed[key] === 'object' && !Array.isArray(parsed[key]) : Array.isArray(parsed[key]);
          add(`${path} syntax`, shapeOK, shapeOK ? 'Valid JSON and expected top-level structure.' : 'JSON must have the expected object/array structure.');
        } catch (error) {
          add(`${path} syntax`, false, `Invalid JSON: ${error.message}`);
        }
      }
      const jsonChecks = checks.filter(item => item.label.endsWith('syntax'));
      if (jsonChecks.every(item => item.ok)) data = parsed;
      if (Array.isArray(parsed.pages)) {
        for (const item of parsed.pages) {
          const slugOK = !!item && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(String(item.slug || ''));
          const sourcePath = slugOK ? `.cms/data/pages/${item.slug}.md` : '.cms/data/pages/{invalid-slug}.md';
          const sourceOK = slugOK && await existsFile(root, sourcePath);
          add(sourcePath, sourceOK, sourceOK ? 'Static page Markdown source found.' : 'Page slug is invalid or its Markdown source is missing.');
          const slugConflict = slugOK && RESERVED_STATIC_PAGE_SLUGS.has(String(item.slug).toLowerCase());
          add(`Static page URL /${item.slug || '{invalid-slug}'}.html`, !slugConflict, slugConflict ? 'This slug is reserved for the website entry point or system error page.' : 'Static page URL is available.');
        }
      }
    }
    return { valid: checks.every(item => item.ok), checks, marker, data };
  }

  function escapeHTML(value = '') {
    return String(value).replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));
  }

  function toast(message, type = '') {
    const node = document.createElement('div');
    node.className = `toast ${type}`;
    node.textContent = message;
    $('#toast-region').append(node);
    setTimeout(() => node.remove(), 3600);
  }

  function setConnection(connected, label) {
    const pill = $('#connection-pill');
    pill.classList.toggle('connected', connected);
    $('#connection-label').textContent = label;
    $('#workspace-name').textContent = connected ? state.root.name : 'No workspace connected';
    $('#workspace-path').textContent = connected ? 'Local website project' : 'Select a CMS workspace folder';
  }

  function iconFor(route) {
    return ({ posts: '▤', models: '▣', homepage: '⌂', pages: '▧', media: '▧', settings: '⚙', generator: '⟳' })[route] || '▦';
  }

  function showConnectScreen(reason = '') {
    state.root = null;
    state.project = null;
    state.data = null;
    state.validation = null;
    setConnection(false, 'Not connected');
    page.innerHTML = `
      <div class="connect-screen">
        <div class="connect-logo">⬡</div>
        <div class="eyebrow">Your local CMS workspace</div>
        <h1>Open your piBrick CMS workspace</h1>
        <p class="lead">Choose the piBrick CMS workspace folder. The CMS will verify its content files and shared asset library before opening the editor.</p>
        ${reason ? `<div class="notice notice-warning">${escapeHTML(reason)}</div>` : ''}
        <div class="connect-card">
          <div class="connect-card-head"><div class="folder-art">▰</div><div><h2>CMS workspace folder</h2><p>Read and write access is required to edit content and manage shared assets.</p></div></div>
          <div class="folder-empty"><div class="folder-symbol">▱</div><b>No website folder connected</b><span>Your selected folder stays on this device.</span></div>
          <div class="connect-actions"><button class="button button-primary" id="choose-folder"><span>＋</span> Open workspace folder</button></div>
          <p class="fine-print">The browser will ask for permission. piBrick CMS only accesses the directory you explicitly select.</p>
        </div>
        <div class="requirements">
          <div class="requirement"><span class="check">✓</span> Chrome / Edge recommended</div>
          <div class="requirement"><span class="check">✓</span> HTTPS filesystem access</div>
          <div class="requirement"><span class="check">✓</span> No account or login required</div>
          <div class="requirement"><span class="check">✓</span> Local files remain yours</div>
        </div>
      </div>`;
    $('#choose-folder').addEventListener('click', chooseFolder);
  }

  async function chooseFolder() {
    if (!('showDirectoryPicker' in window)) {
      toast('This browser does not support the File System Access API. Use a recent Chrome or Edge.', 'error');
      return;
    }
    try {
      const handle = await window.showDirectoryPicker({ id: 'pibrick-website', mode: 'readwrite' });
      const grant = await permission(handle, true);
      if (grant !== 'granted') {
        showConnectScreen('Filesystem permission was not granted. Allow read and write access to continue.');
        return;
      }
      const result = await validateProject(handle);
      if (!result.valid) {
        state.validation = result;
        renderInvalidProject(handle, result);
        return;
      }
      await storeHandle(handle);
      acceptProject(handle, result);
    } catch (error) {
      if (error.name !== 'AbortError') toast(`Could not open folder: ${error.message}`, 'error');
    }
  }

  function renderInvalidProject(handle, result) {
    state.root = null;
    setConnection(false, 'Invalid project');
    const failed = result.checks.filter(item => !item.ok);
    page.innerHTML = `
      <div class="connect-screen">
        <div class="connect-logo" style="color:#bd4848;background:#fff0f0">!</div>
        <div class="eyebrow">Project validation</div>
        <h1>This isn't a valid piBrick project</h1>
        <p class="lead">The selected folder <b>${escapeHTML(handle.name)}</b> does not match the expected Static-Dynamic website structure. The CMS has not opened or modified any files.</p>
        <div class="connect-card">
          <div class="validation-summary"><div><b>${failed.length} validation issue${failed.length === 1 ? '' : 's'} found</b><small>Required project files and folders</small></div><span class="status-tag tag-error">Not valid</span></div>
          <div class="validation-list">${result.checks.map(item => `<div class="validation-item"><span class="validation-mark ${item.ok ? '' : 'fail'}">${item.ok ? '✓' : '!'}</span><div><b>${escapeHTML(item.label)}</b><small>${escapeHTML(item.detail)}</small></div></div>`).join('')}</div>
          <div class="connect-actions" style="margin-top:18px"><button class="button button-primary" id="choose-again">Choose another folder</button></div>
        </div>
      </div>`;
    $('#choose-again').addEventListener('click', chooseFolder);
  }

  async function acceptProject(handle, result) {
    if (result.data && !await existsFile(handle, '.cms/data/pages.json')) {
      await writeText(handle, '.cms/data/pages.json', '[]\n');
      result.data.pages = [];
    }
    if (result.data && !await existsFile(handle, '.cms/data/downloads.json')) {
      await writeText(handle, '.cms/data/downloads.json', '[]\n');
      result.data.downloads = [];
    }
    state.root = handle;
    state.project = result.marker;
    state.data = result.data;
    state.validation = result;
    setConnection(true, 'Connected');
    updateCounts();
    renderRoute(state.route || 'dashboard');
    toast(`Connected to ${handle.name}`, 'success');
  }

  function updateCounts() {
    const data = state.data || {};
    $('#post-count').textContent = Array.isArray(data.posts) ? data.posts.length : '0';
    $('#model-count').textContent = Array.isArray(data.models) ? data.models.length : '0';
    const pageCount = $('#page-count'); if (pageCount) pageCount.textContent = Array.isArray(data.pages) ? data.pages.length : '0';
    const downloadCount = $('#download-count'); if (downloadCount) downloadCount.textContent = Array.isArray(data.downloads) ? data.downloads.length : '0';
  }

  async function restoreConnection() {
    if (!('showDirectoryPicker' in window)) {
      showConnectScreen('Your browser does not support local folder access. Please use Chrome or Edge.');
      return;
    }
    try {
      const handle = await readHandle();
      if (!handle) return showConnectScreen();
      const grant = await permission(handle, false);
      if (grant !== 'granted') return showConnectScreen('Your saved folder is available, but browser permission needs to be granted again. Select the folder to reconnect.');
      const result = await validateProject(handle);
      if (!result.valid) return renderInvalidProject(handle, result);
      await acceptProject(handle, result);
    } catch (error) {
      showConnectScreen(`Could not restore the saved folder: ${error.message}. Please reconnect it.`);
    }
  }

  function renderDashboard() {
    const data = state.data;
    const counts = {
      posts: data.posts.length,
      published: data.posts.filter(item => item.published !== false).length,
      models: data.models.length,
      downloads: (data.downloads || []).length,
      gallery: data.gallery.length,
      pages: state.validation.checks.filter(item => item.label.startsWith('.cms/data/pages')).length ? '—' : '—'
    };
    const site = data.site.site || data.site;
    const checks = state.validation.checks;
    const failed = checks.filter(item => !item.ok).length;
    const recentPosts = [...data.posts].sort((a,b) => String(b.modified || b.date || '').localeCompare(String(a.modified || a.date || ''))).slice(0,4);
    page.innerHTML = `
      <div class="page-heading"><div><div class="eyebrow">OVERVIEW</div><h1>Dashboard</h1><p>Welcome to your piBrick website workspace. Here's the current project status.</p></div><button class="button button-primary" id="dashboard-generate">⟳ &nbsp; Generate website</button></div>
      <div class="stats-grid">
        <div class="stat-card"><div class="stat-top"><span>ALL POSTS</span><span class="stat-icon">▤</span></div><div class="stat-value">${counts.posts.toString().padStart(2,'0')}</div><div class="stat-foot">${counts.published} published</div></div>
        <div class="stat-card"><div class="stat-top"><span>MODELS</span><span class="stat-icon">▣</span></div><div class="stat-value">${counts.models.toString().padStart(2,'0')}</div><div class="stat-foot">Product models</div></div>
        <div class="stat-card"><div class="stat-top"><span>GALLERY PHOTOS</span><span class="stat-icon">▧</span></div><div class="stat-value">${counts.gallery.toString().padStart(2,'0')}</div><div class="stat-foot">Community gallery entries</div></div>
        <div class="stat-card"><div class="stat-top"><span>PROJECT CHECKS</span><span class="stat-icon">✓</span></div><div class="stat-value">${checks.length - failed}/${checks.length}</div><div class="stat-foot">${failed ? `${failed} issue(s) need attention` : 'All required checks passed'}</div></div>
      </div>
      <div class="dashboard-grid">
        <div>
          <section class="panel">
            <div class="panel-header"><div><h2 class="panel-title">Project health</h2><div class="panel-subtitle">Filesystem and source data validation</div></div><span class="status-tag ${failed ? 'tag-warning' : 'tag-success'}">${failed ? 'Needs attention' : 'All checks passed'}</span></div>
            ${checks.map(item => `<div class="project-row"><span class="project-icon">${item.ok ? '✓' : '!'}</span><div class="project-row-main"><b>${escapeHTML(item.label)}</b><small>${escapeHTML(item.detail)}</small></div><span class="status-tag ${item.ok ? 'tag-success' : 'tag-error'}">${item.ok ? 'Valid' : 'Issue'}</span></div>`).join('')}
          </section>
          <div class="quick-action"><div><h3>Ready to publish your changes?</h3><p>Validate your content and regenerate all static website pages.</p></div><button class="button button-primary" id="quick-generate">Open generator →</button></div>
        </div>
        <div>
          <section class="panel">
            <div class="panel-header"><div><h2 class="panel-title">Website information</h2><div class="panel-subtitle">Connected project details</div></div><span class="status-tag tag-success">Connected</span></div>
            <div class="project-row"><span class="project-icon">⬡</span><div class="project-row-main"><b>${escapeHTML(site.name || 'piBrick')}</b><small>${escapeHTML(site.tagline || 'Website project')}</small></div></div>
            <div class="project-row"><span class="project-icon">▱</span><div class="project-row-main"><b>Local folder</b><small>${escapeHTML(state.root.name)}</small></div></div>
            <div class="project-row"><span class="project-icon">⌘</span><div class="project-row-main"><b>Project schema</b><small>Version ${state.project.schemaVersion}</small></div></div>
            <div class="project-row"><span class="project-icon">◎</span><div class="project-row-main"><b>Website domain</b><small>${escapeHTML(site.domain || site.githubPagesDomain || 'Not configured')}</small></div></div>
          </section>
          <section class="panel" style="margin-top:16px">
            <div class="panel-header"><div><h2 class="panel-title">Recently updated posts</h2><div class="panel-subtitle">Latest content in your workspace</div></div><a class="text-link" href="#posts" data-route="posts">View all</a></div>
            ${recentPosts.length ? recentPosts.map(post => `<div class="activity-item"><span class="activity-dot"></span><div><b>${escapeHTML(post.title)}</b><small>${escapeHTML(post.category || 'Post')} · ${escapeHTML(post.modified || post.date || 'No date')}</small></div></div>`).join('') : '<div class="empty-state"><b>No posts yet</b><p>Create your first post to get started.</p></div>'}
          </section>
        </div>
      </div>`;
    $('#dashboard-generate').addEventListener('click', () => navigate('generator'));
    $('#quick-generate').addEventListener('click', () => navigate('generator'));
  }


  // ---------------------------------------------------------------------------
  // Posts management: metadata in posts.json, body in posts/{slug}.md.
  // Cover images always use assets/img/post/{slug}.jpg.
  // ---------------------------------------------------------------------------
  const DEFAULT_POST_CATEGORIES = ['news', 'announcement', 'article', 'update', 'release'];
  const POST_COVER_DIR = 'assets/img/post';

  function slugify(value) {
    return String(value || '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '')
      .toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
  }

  function todayISO() {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth()+1).padStart(2,'0')}-${String(now.getDate()).padStart(2,'0')}`;
  }

  async function getDirectory(root, path, create = false) {
    let dir = root;
    for (const part of path.split('/').filter(Boolean)) dir = await dir.getDirectoryHandle(part, { create });
    return dir;
  }


  // Canonical source image path is assets/img/. Normalize paths from earlier CMS builds.
  function assetStoragePath(path) {
    const value = String(path || '').replace(/^\.\//, '');
    if (value.startsWith('shared-assets/images/')) return `assets/img/${value.slice('shared-assets/images/'.length)}`;
    if (value.startsWith('shared-assets/img/')) return `assets/img/${value.slice('shared-assets/img/'.length)}`;
    if (value.startsWith('assets/images/')) return `assets/img/${value.slice('assets/images/'.length)}`;
    return value;
  }

  async function writeText(root, path, value) {
    const parts = path.split('/').filter(Boolean);
    const name = parts.pop();
    const dir = await getDirectory(root, parts.join('/'), true);
    const handle = await dir.getFileHandle(name, { create: true });
    const writable = await handle.createWritable();
    await writable.write(String(value));
    await writable.close();
  }

  async function writeBlob(root, path, blob) {
    path = assetStoragePath(path);
    const parts = path.split('/').filter(Boolean);
    const name = parts.pop();
    const dir = await getDirectory(root, parts.join('/'), true);
    const handle = await dir.getFileHandle(name, { create: true });
    const writable = await handle.createWritable();
    await writable.write(blob);
    await writable.close();
  }

  async function deletePath(root, path) {
    path = assetStoragePath(path);
    const parts = path.split('/').filter(Boolean);
    const name = parts.pop();
    try {
      const dir = await getDirectory(root, parts.join('/'));
      await dir.removeEntry(name);
      return true;
    } catch (error) {
      if (error.name === 'NotFoundError') return false;
      throw error;
    }
  }

  async function readBlob(root, path) {
    path = assetStoragePath(path);
    const handle = await getFile(root, path);
    return handle.getFile();
  }

  async function pathExists(root, path) {
    path = assetStoragePath(path);
    try { await getFile(root, path); return true; } catch { return false; }
  }

  function safeLink(url) {
    const value = String(url || '').trim();
    if (/^(https?:|mailto:|\/|#|assets\/img\/)/i.test(value)) return value;
    return '';
  }

  function markdownInline(source) {
    let text = escapeHTML(source);
    // Code spans are protected before other inline substitutions.
    const code = [];
    text = text.replace(/`([^`]+)`/g, (_, value) => {
      const token = `\u0000CODE${code.length}\u0000`;
      code.push(`<code>${value}</code>`);
      return token;
    });
    // Protect generated links/images before emphasis parsing. URLs commonly contain
    // underscores (e.g. GitHub/OSHWLab paths), and target="_blank" must not be
    // interpreted as Markdown emphasis.
    const inlineTokens = [];
    const protectInline = html => {
      const token = `\u0000INLINE${inlineTokens.length}\u0000`;
      inlineTokens.push(html);
      return token;
    };
    text = text.replace(/!\[([^\]]*)\]\(([^)]+)\)/g, (_, alt, url) => {
      const href = safeLink(url);
      const previewHref = href.startsWith('assets/img/') ? `../${href}` : href;
      return href ? protectInline(`<img src="${escapeHTML(previewHref)}" alt="${alt}" loading="lazy">`) : alt;
    });
    text = text.replace(/\[([^\]]+)\]\(([^)]+)\)/g, (_, label, url) => {
      const href = safeLink(url);
      return href ? protectInline(`<a href="${escapeHTML(href)}" target="_blank" rel="noopener noreferrer">${label}</a>`) : label;
    });
    text = text.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
      .replace(/__(.+?)__/g, '<strong>$1</strong>')
      .replace(/\*(.+?)\*/g, '<em>$1</em>')
      .replace(/_(.+?)_/g, '<em>$1</em>')
      .replace(/~~(.+?)~~/g, '<del>$1</del>');
    text = text.replace(/\u0000CODE(\d+)\u0000/g, (_, index) => code[Number(index)] || '');
    return text.replace(/\u0000INLINE(\d+)\u0000/g, (_, index) => inlineTokens[Number(index)] || '');
  }

  // Small offline Markdown renderer for editor preview. Raw HTML is escaped by design.
  function renderMarkdownPreview(markdown) {
    const lines = String(markdown || '').replace(/\r\n?/g, '\n').split('\n');
    const output = [];
    let paragraph = [], listType = '', inCode = false, codeLang = '', codeLines = [], quote = [];
    const flushParagraph = () => { if (paragraph.length) { output.push(`<p>${paragraph.map(markdownInline).join('<br>')}</p>`); paragraph = []; } };
    const flushList = () => { if (listType) { output.push(`<${listType}>${listItems.map(item => `<li>${markdownInline(item)}</li>`).join('')}</${listType}>`); listType = ''; listItems = []; } };
    const flushQuote = () => { if (quote.length) { output.push(`<blockquote>${quote.map(line => `<p>${markdownInline(line)}</p>`).join('')}</blockquote>`); quote = []; } };
    let listItems = [];
    for (const line of lines) {
      const fence = line.match(/^\s*```\s*([\w-]*)\s*$/);
      if (fence) {
        flushParagraph(); flushList(); flushQuote();
        if (!inCode) { inCode = true; codeLang = fence[1]; codeLines = []; }
        else { output.push(`<pre><code${codeLang ? ` class="language-${escapeHTML(codeLang)}"` : ''}>${escapeHTML(codeLines.join('\n'))}</code></pre>`); inCode = false; codeLang = ''; }
        continue;
      }
      if (inCode) { codeLines.push(line); continue; }
      const youtubeEmbed = line.trim().match(/^<iframe class="youtube-embed" src="https:\/\/www\.youtube-nocookie\.com\/embed\/([a-zA-Z0-9_-]{11})" title="YouTube video" loading="lazy" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" referrerpolicy="strict-origin-when-cross-origin" allowfullscreen><\/iframe>$/);
      if (youtubeEmbed) { flushParagraph(); flushList(); flushQuote(); output.push(`<div class="youtube-embed-wrap"><iframe class="youtube-embed" src="https://www.youtube-nocookie.com/embed/${youtubeEmbed[1]}" title="YouTube video" loading="lazy" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" referrerpolicy="strict-origin-when-cross-origin" allowfullscreen></iframe></div>`); continue; }
      if (!line.trim()) { flushParagraph(); flushList(); flushQuote(); continue; }
      const heading = line.match(/^(#{1,6})\s+(.+)$/);
      if (heading) { flushParagraph(); flushList(); flushQuote(); const level = heading[1].length; output.push(`<h${level}>${markdownInline(heading[2])}</h${level}>`); continue; }
      if (/^\s*(---|\*\*\*|___)\s*$/.test(line)) { flushParagraph(); flushList(); flushQuote(); output.push('<hr>'); continue; }
      const quoteLine = line.match(/^\s*&gt;\s?(.*)$/) || line.match(/^\s*>\s?(.*)$/);
      if (quoteLine) { flushParagraph(); flushList(); quote.push(quoteLine[1]); continue; }
      const unordered = line.match(/^\s*[-*+]\s+(.+)$/);
      const ordered = line.match(/^\s*\d+\.\s+(.+)$/);
      if (unordered || ordered) {
        flushParagraph(); flushQuote();
        const nextType = unordered ? 'ul' : 'ol';
        if (listType && listType !== nextType) flushList();
        if (!listType) { listType = nextType; listItems = []; }
        listItems.push((unordered || ordered)[1]);
        continue;
      }
      flushList(); flushQuote(); paragraph.push(line);
    }
    if (inCode) output.push(`<pre><code>${escapeHTML(codeLines.join('\n'))}</code></pre>`);
    flushParagraph(); flushList(); flushQuote();
    return output.join('\n') || '<p class="preview-empty">Nothing to preview yet.</p>';
  }

  function postCategories() {
    return [...new Set([...DEFAULT_POST_CATEGORIES, ...(state.data.posts || []).map(post => String(post.category || '').toLowerCase()).filter(Boolean)])];
  }

  function renderPosts() {
    const posts = [...(state.data.posts || [])].sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')));
    const categories = postCategories();
    page.innerHTML = `
      <div class="page-heading posts-heading"><div><div class="eyebrow">CONTENT</div><h1>Posts</h1><p>Manage news, announcements, articles and project updates.</p></div><button class="button button-primary" id="new-post">＋ &nbsp; New post</button></div>
      <div class="posts-toolbar">
        <label class="posts-search"><span>⌕</span><input id="post-search" type="search" placeholder="Search posts by title or excerpt…" autocomplete="off"></label>
        <select id="post-category-filter" aria-label="Filter by category"><option value="">All categories</option>${categories.map(item => `<option value="${escapeHTML(item)}">${escapeHTML(item[0].toUpperCase()+item.slice(1))}</option>`).join('')}</select>
        <select id="post-status-filter" aria-label="Filter by status"><option value="">All statuses</option><option value="published">Published</option><option value="draft">Draft</option></select>
      </div>
      <div class="posts-summary"><span id="post-results-count">${posts.length} posts</span><span>Markdown source · Automatic cover naming</span></div>
      <div class="posts-list" id="posts-list">${posts.length ? posts.map(post => postRow(post)).join('') : emptyPosts()}</div>`;
    $('#new-post').addEventListener('click', () => renderPostEditor(null));
    const emptyNew = $('#empty-new-post');
    if (emptyNew) emptyNew.addEventListener('click', () => renderPostEditor(null));
    const refresh = () => {
      const query = $('#post-search').value.trim().toLowerCase();
      const category = $('#post-category-filter').value;
      const status = $('#post-status-filter').value;
      const filtered = posts.filter(post => {
        const matchesText = !query || `${post.title} ${post.excerpt} ${post.slug}`.toLowerCase().includes(query);
        const matchesCategory = !category || post.category === category;
        const matchesStatus = !status || (status === 'published' ? post.published !== false : post.published === false);
        return matchesText && matchesCategory && matchesStatus;
      });
      $('#posts-list').innerHTML = filtered.length ? filtered.map(postRow).join('') : '<div class="empty-state"><b>No matching posts</b><p>Try another search or filter.</p></div>';
      $('#post-results-count').textContent = `${filtered.length} of ${posts.length} posts`;
    };
    $('#post-search').addEventListener('input', refresh);
    $('#post-category-filter').addEventListener('change', refresh);
    $('#post-status-filter').addEventListener('change', refresh);
    hydratePostCovers();
    $('#posts-list').addEventListener('click', event => {
      const button = event.target.closest('[data-post-action]');
      if (!button) return;
      const post = state.data.posts.find(item => item.slug === button.dataset.slug);
      if (!post) return;
      if (button.dataset.postAction === 'edit') renderPostEditor(post);
      if (button.dataset.postAction === 'delete') deletePost(post);
    });
  }

  function postRow(post) {
    const published = post.published !== false;
    const cover = `${POST_COVER_DIR}/${post.slug}.jpg`;
    return `<article class="post-row">
      <div class="post-thumb" data-cover="${escapeHTML(cover)}"><span>▤</span></div>
      <div class="post-row-content"><div class="post-row-title">${escapeHTML(post.title || 'Untitled post')}</div><div class="post-row-excerpt">${escapeHTML(post.excerpt || '')}</div><div class="post-row-meta"><span class="category-pill">${escapeHTML(post.category || 'article')}</span><span>${escapeHTML(post.date || 'No date')}</span><span class="post-slug">/${escapeHTML(post.slug)}.html</span></div></div>
      <div class="post-row-status"><span class="status-tag ${published ? 'tag-success' : 'tag-neutral'}">${published ? 'Published' : 'Draft'}</span><div class="post-row-actions"><button class="button button-secondary button-small" data-post-action="edit" data-slug="${escapeHTML(post.slug)}">Edit</button><button class="icon-button post-delete" data-post-action="delete" data-slug="${escapeHTML(post.slug)}" title="Delete post" aria-label="Delete post">×</button></div></div>
    </article>`;
  }

  function emptyPosts() {
    return '<div class="empty-state posts-empty"><div class="empty-symbol">▤</div><b>No posts yet</b><p>Create your first post in Markdown.</p><button class="button button-primary" id="empty-new-post">＋ New post</button></div>';
  }

  async function hydratePostCovers(scope = page) {
    for (const node of scope.querySelectorAll('.post-thumb[data-cover]')) {
      try {
        const file = await readBlob(state.root, node.dataset.cover);
        const url = URL.createObjectURL(file);
        node.style.backgroundImage = `url("${url}")`;
        node.classList.add('has-image');
      } catch { /* Keep the intentional placeholder when no cover exists. */ }
    }
  }

  function renderPostEditor(post) {
    const isNew = !post;
    const initial = post ? { ...post } : { slug: '', title: '', date: todayISO(), category: 'article', tags: [], related: [], excerpt: '', seoTitle: '', seoDescription: '', socialImage: '', published: false, allowComments: true };
    let pendingCover = null;
    let coverObjectURL = null;
    let titleGeneratedSlug = isNew;
    const categories = postCategories();
    page.innerHTML = `
      <div class="editor-topline"><button class="back-button" id="back-posts">← &nbsp; All posts</button><span class="editor-save-state" id="editor-save-state">${isNew ? 'New post' : 'Editing post'}</span></div>
      <div class="page-heading editor-heading"><div><div class="eyebrow">${isNew ? 'CREATE CONTENT' : 'EDIT CONTENT'}</div><h1>${isNew ? 'New post' : 'Edit post'}</h1><p>Write in Markdown. The CMS manages filenames, cover paths and SEO automatically.</p></div><div class="editor-heading-actions"><button class="button button-secondary" id="preview-post">Preview</button><button class="button button-secondary" id="cancel-post">Cancel</button><button class="button button-primary" id="save-post">Save post</button></div></div>
      <div class="post-editor-layout">
        <div class="post-editor-main">
          <section class="panel editor-fields">
            <div class="field-group"><label for="post-title">Post title</label><input id="post-title" class="text-field title-field" value="${escapeHTML(initial.title)}" placeholder="Give your post a title"></div>
            <div class="field-grid two-col"><div class="field-group"><label for="post-slug">Slug <span class="field-note">Public URL identifier</span></label><input id="post-slug" class="text-field mono-field" value="${escapeHTML(initial.slug)}" placeholder="post-url-slug"></div><div class="field-group"><label for="post-category">Category</label><input id="post-category" class="text-field" list="post-category-options" value="${escapeHTML(initial.category || 'article')}" placeholder="e.g. news, announcement"><datalist id="post-category-options">${categories.map(item => `<option value="${escapeHTML(item)}">`).join('')}</datalist><div class="field-hint"><span>One category per post. New categories are created automatically.</span></div></div></div>
            <div class="field-grid two-col post-taxonomy-fields"><div class="field-group"><label for="post-tags">Tags <span class="field-note">Comma-separated</span></label><input id="post-tags" class="text-field" value="${escapeHTML((initial.tags || []).join(', '))}" placeholder="CM5, Linux, hardware"><div class="field-hint"><span>Use tags to connect posts across categories.</span></div></div><div class="field-group"><label for="post-related">Related posts</label><select id="post-related" class="text-field" multiple size="4">${(state.data.posts || []).filter(item => item.slug !== initial.slug).map(item => `<option value="${escapeHTML(item.slug)}" ${(initial.related || []).includes(item.slug) ? 'selected' : ''}>${escapeHTML(item.title)}</option>`).join('')}</select><div class="field-hint"><span>Ctrl/Cmd-click to select multiple posts.</span></div></div></div>
            <div class="field-grid two-col"><div class="field-group"><label for="post-date">Publication date</label><input id="post-date" class="text-field" type="date" value="${escapeHTML(initial.date)}"></div><div class="field-group"><label>Publication status</label><label class="toggle-field"><input id="post-published" type="checkbox" ${initial.published !== false ? 'checked' : ''}><span class="toggle-ui"></span><span><b id="post-status-label">${initial.published !== false ? 'Published' : 'Draft'}</b><small>Draft posts are excluded from the generated website.</small></span></label></div></div>
            <div class="field-group"><label>Post comments</label><label class="toggle-field"><input id="post-allow-comments" type="checkbox" ${initial.allowComments !== false ? 'checked' : ''}><span class="toggle-ui"></span><span><b>Allow comments</b><small>Show the Disqus discussion section on this post. Disable it to hide comments for this post only.</small></span></label></div>
            <div class="field-group"><label for="post-excerpt">Excerpt <span class="field-note">Used for previews and meta description</span></label><textarea id="post-excerpt" class="text-field excerpt-field" rows="3" maxlength="320" placeholder="A short summary of this post…">${escapeHTML(initial.excerpt)}</textarea><div class="field-hint"><span>Keep it clear and descriptive.</span><span id="excerpt-count">${String(initial.excerpt || '').length}/320</span></div></div>
            <details class="panel-subsection post-seo-details"><summary>Search & social preview <span class="field-note">Optional overrides</span></summary><div class="field-group"><label for="post-seo-title">SEO title</label><input id="post-seo-title" class="text-field" maxlength="100" value="${escapeHTML(initial.seoTitle || '')}" placeholder="Defaults to post title"></div><div class="field-group"><label for="post-seo-description">SEO description</label><textarea id="post-seo-description" class="text-field excerpt-field" rows="3" maxlength="320" placeholder="Defaults to excerpt">${escapeHTML(initial.seoDescription || '')}</textarea></div><div class="field-group"><label for="post-social-image">Social image URL or path</label><input id="post-social-image" class="text-field" value="${escapeHTML(initial.socialImage || '')}" placeholder="Defaults to post cover image"><div class="field-hint"><span>Use an absolute HTTPS URL or a site-root path. Recommended social image: 1200 × 630.</span></div></div></details>
          </section>
          <section class="panel markdown-panel">
            <div class="panel-header markdown-header"><div><h2 class="panel-title">Post content</h2><div class="panel-subtitle">Markdown source is saved to .cms/data/posts/{slug}.md</div></div><span class="status-tag tag-neutral">Markdown</span></div>
            <div class="markdown-toolbar"><button type="button" data-md="bold" title="Bold"><b>B</b></button><button type="button" data-md="italic" title="Italic"><i>I</i></button><button type="button" data-md="h2" title="Heading">H₂</button><button type="button" data-md="link" title="Link">↗</button><button type="button" data-md="code" title="Code">&lt;/&gt;</button><button type="button" data-md="list" title="List">☷</button><button type="button" data-open-media title="Insert image from Media Library">▧ Media</button><button type="button" data-open-youtube title="Embed YouTube video or Short">▶ YouTube</button><span class="toolbar-spacer"></span><div class="markdown-view-tools"><button type="button" data-editor-mode="edit" title="Edit only">Edit</button><button type="button" data-editor-mode="preview" title="Preview only">Preview</button><button type="button" data-editor-mode="split" class="active" title="Side by side">Split</button><button type="button" data-editor-fullscreen title="Fullscreen">⛶</button></div></div>
            <div class="markdown-workspace"><div class="markdown-edit-pane"><div class="pane-label">EDITOR</div><textarea id="post-markdown" spellcheck="false" placeholder="# Your post title\n\nStart writing in Markdown…"></textarea></div><div class="markdown-preview-pane"><div class="pane-label">LIVE PREVIEW</div><article class="markdown-preview" id="markdown-preview"></article></div></div>
          </section>
        </div>
        <aside class="post-editor-aside">
          <section class="panel cover-panel"><div class="panel-header"><div><h2 class="panel-title">Cover image</h2><div class="panel-subtitle">Social sharing and post listings</div></div></div><div class="cover-preview" id="cover-preview"><div class="cover-placeholder">▧<span>No cover image</span></div></div><div class="cover-file-name" id="cover-file-name">${escapeHTML(initial.slug ? `${initial.slug}.jpg` : 'slug.jpg')}</div><input type="file" id="cover-file" accept="image/*" hidden><div class="cover-actions"><button class="button button-secondary" id="choose-cover" type="button">Choose image</button><button class="button button-quiet" id="remove-cover" type="button">Remove</button></div><p class="field-help">Automatically converted to JPEG and saved in <code>assets/img/post/{slug}.jpg</code>.</p></section>
          <section class="panel url-panel"><h2 class="panel-title">Published URL</h2><div class="url-preview" id="post-url-preview">${escapeHTML((state.data.site.site || state.data.site).domain || 'https://pibrick.net')}/post/${escapeHTML(initial.slug || 'your-slug')}.html</div><p class="field-help">Changing an existing slug changes its public URL and generated filename.</p></section>
          ${!isNew ? `<section class="panel danger-panel"><h2 class="panel-title">Danger zone</h2><p>Delete this post, its Markdown source and its assigned cover image.</p><button class="button button-danger" id="delete-post-editor">Delete post</button></section>` : ''}
          </section>
        </div>
      </div>`;

    const titleInput = $('#post-title'), slugInput = $('#post-slug'), markdownInput = $('#post-markdown');
    const updateSlugFromTitle = () => { if (titleGeneratedSlug) slugInput.value = slugify(titleInput.value); updatePostURL(); };
    const updatePostURL = () => {
      const site = state.data.site.site || state.data.site;
      $('#post-url-preview').textContent = `${site.domain || 'https://pibrick.net'}/post/${slugInput.value || 'your-slug'}.html`;
      $('#cover-file-name').textContent = `${slugInput.value || 'slug'}.jpg`;
    };
    const updatePreview = () => { $('#markdown-preview').innerHTML = renderMarkdownPreview(markdownInput.value); };
    const updateCoverPreview = async () => {
      const box = $('#cover-preview');
      if (coverObjectURL) URL.revokeObjectURL(coverObjectURL);
      if (pendingCover === false) {
        box.innerHTML = '<div class="cover-placeholder">▧<span>No cover image</span></div>';
        return;
      }
      if (pendingCover) {
        coverObjectURL = URL.createObjectURL(pendingCover);
        box.innerHTML = `<img src="${coverObjectURL}" alt="Post cover preview">`;
        return;
      }
      if (initial.slug && slugInput.value === initial.slug) {
        try {
          const file = await readBlob(state.root, `${POST_COVER_DIR}/${initial.slug}.jpg`);
          coverObjectURL = URL.createObjectURL(file);
          box.innerHTML = `<img src="${coverObjectURL}" alt="Post cover preview">`;
          return;
        } catch { /* No assigned cover. */ }
      }
      box.innerHTML = '<div class="cover-placeholder">▧<span>No cover image</span></div>';
    };

    titleInput.addEventListener('input', updateSlugFromTitle);
    slugInput.addEventListener('input', () => { titleGeneratedSlug = false; updatePostURL(); });
    markdownInput.addEventListener('input', updatePreview);
    $('#post-excerpt').addEventListener('input', event => { $('#excerpt-count').textContent = `${event.target.value.length}/320`; });
    $('#post-published').addEventListener('change', event => { $('#post-status-label').textContent = event.target.checked ? 'Published' : 'Draft'; });
    $('#back-posts').addEventListener('click', () => navigate('posts'));
    $('#cancel-post').addEventListener('click', () => navigate('posts'));
    $('#choose-cover').addEventListener('click', () => $('#cover-file').click());
    $('#cover-file').addEventListener('change', async event => {
      const file = event.target.files && event.target.files[0];
      if (!file) return;
      try { pendingCover = await convertImageToJpeg(file); await updateCoverPreview(); toast('Cover image ready. Save the post to apply it.', 'success'); }
      catch (error) { toast(`Could not process image: ${error.message}`, 'error'); }
      event.target.value = '';
    });
    $('#remove-cover').addEventListener('click', async () => {
      pendingCover = false;
      await updateCoverPreview();
      toast('Cover image will be removed when you save.', '');
    });
    setupMarkdownTools($('.markdown-toolbar'), markdownInput, updatePreview);
    $('#preview-post').addEventListener('click', () => previewPostFromEditor(post, pendingCover));
    $('#save-post').addEventListener('click', () => savePost(post, { pendingCover, getMarkdown: () => markdownInput.value }));
    if (!isNew) $('#delete-post-editor').addEventListener('click', () => deletePost(post));
    updatePreview(); updatePostURL(); updateCoverPreview();
    if (post) readText(state.root, `.cms/data/posts/${post.slug}.md`).then(markdown => {
      if (markdownInput.isConnected) { markdownInput.value = markdown; updatePreview(); }
    }).catch(error => toast(`Could not load Markdown source: ${error.message}`, 'error'));
  }

  function setupMarkdownTools(toolbar, textarea, updatePreview) {
    const panel = toolbar.closest('.markdown-panel');
    toolbar.addEventListener('click', async event => {
      const target = event.target instanceof Element ? event.target : event.target?.parentElement;
      if (!target) return;
      const format = target.closest('[data-md]');
      if (format) {
        insertMarkdown(textarea, format.dataset.md);
        updatePreview();
        return;
      }
      const mode = target.closest('[data-editor-mode]');
      if (mode) {
        panel.classList.remove('markdown-mode-edit', 'markdown-mode-preview');
        if (mode.dataset.editorMode === 'edit') panel.classList.add('markdown-mode-edit');
        if (mode.dataset.editorMode === 'preview') panel.classList.add('markdown-mode-preview');
        toolbar.querySelectorAll('[data-editor-mode]').forEach(button => button.classList.toggle('active', button === mode));
        return;
      }
      if (target.closest('[data-editor-fullscreen]')) {
        try {
          if (document.fullscreenElement === panel) await document.exitFullscreen();
          else if (panel.requestFullscreen) await panel.requestFullscreen();
          else panel.classList.toggle('markdown-force-fullscreen');
        } catch (error) { toast(`Fullscreen unavailable: ${error.message}`, 'error'); }
        return;
      }
      if (target.closest('[data-open-media]')) {
        openMediaPicker(path => {
          const alt = window.prompt('Image description (alt text):', '');
          if (alt === null) return;
          insertRawAtCursor(textarea, `![${alt || 'Image'}](${path})`);
          updatePreview();
        });
        return;
      }
      if (target.closest('[data-open-youtube]')) {
        openYouTubeEmbedDialog(textarea, updatePreview);
        return;
      }
    });
    document.addEventListener('fullscreenchange', () => {
      if (!panel.isConnected) return;
      panel.classList.toggle('markdown-is-fullscreen', document.fullscreenElement === panel);
    });
  }

  function youtubeVideoId(input) {
    const value = String(input || '').trim();
    if (/^[a-zA-Z0-9_-]{11}$/.test(value)) return value;
    try {
      const url = new URL(value);
      const host = url.hostname.replace(/^www\./, '').toLowerCase();
      if (host === 'youtu.be') return (url.pathname.split('/').filter(Boolean)[0] || '').match(/^[a-zA-Z0-9_-]{11}$/)?.[0] || '';
      if (host === 'youtube.com' || host === 'm.youtube.com' || host === 'youtube-nocookie.com') {
        const parts = url.pathname.split('/').filter(Boolean);
        const id = url.searchParams.get('v') || (['shorts','embed','live'].includes(parts[0]) ? parts[1] : '');
        return /^[a-zA-Z0-9_-]{11}$/.test(id || '') ? id : '';
      }
    } catch {}
    return '';
  }

  function openYouTubeEmbedDialog(textarea, updatePreview) {
    let dialog = $('#markdown-youtube-dialog');
    if (dialog) dialog.remove();
    dialog = document.createElement('dialog');
    dialog.id = 'markdown-youtube-dialog';
    dialog.className = 'home-item-dialog markdown-youtube-dialog';
    dialog.innerHTML = `<div class="home-item-dialog-head"><div><div class="eyebrow">VIDEO EMBED</div><h2>Embed YouTube video</h2></div><button type="button" class="icon-button" data-youtube-close aria-label="Close">×</button></div><form id="youtube-embed-form"><label class="field-group"><span>YouTube video or Shorts URL</span><input class="text-field" id="youtube-embed-url" type="url" placeholder="https://www.youtube.com/shorts/XXXXXXXXXXX" required></label><p class="field-hint">Supports youtube.com/watch, youtu.be, youtube.com/shorts and embed links.</p><div class="home-item-dialog-foot"><span>The video will be inserted as a responsive YouTube embed.</span><div><button type="button" class="button button-secondary" data-youtube-close>Cancel</button> <button type="submit" class="button button-primary">Insert video</button></div></div></form>`;
    document.body.append(dialog);
    const input = $('#youtube-embed-url', dialog);
    dialog.addEventListener('click', event => { if (event.target.closest('[data-youtube-close]')) dialog.close(); });
    dialog.addEventListener('close', () => dialog.remove());
    $('#youtube-embed-form', dialog).addEventListener('submit', event => {
      event.preventDefault();
      const id = youtubeVideoId(input.value);
      if (!id) { toast('Enter a valid YouTube video or Shorts URL.', 'error'); input.focus(); return; }
      const embed = `<iframe class="youtube-embed" src="https://www.youtube-nocookie.com/embed/${id}" title="YouTube video" loading="lazy" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" referrerpolicy="strict-origin-when-cross-origin" allowfullscreen></iframe>`;
      insertRawAtCursor(textarea, embed);
      updatePreview();
      dialog.close();
    });
    dialog.showModal();
    input.focus();
  }

  function insertRawAtCursor(textarea, value) {
    const start = textarea.selectionStart, end = textarea.selectionEnd;
    const prefix = start > 0 && textarea.value[start - 1] !== '\n' ? '\n' : '';
    const suffix = end < textarea.value.length && textarea.value[end] !== '\n' ? '\n' : '';
    const insertion = `${prefix}${value}${suffix}`;
    textarea.setRangeText(insertion, start, end, 'end');
    textarea.focus();
    textarea.dispatchEvent(new Event('input', { bubbles: true }));
  }

  function insertMarkdown(textarea, type) {
    const start = textarea.selectionStart, end = textarea.selectionEnd;
    const selected = textarea.value.slice(start, end) || 'text';
    const wrappers = { bold: [`**${selected}**`, 2, 2], italic: [`*${selected}*`, 1, 1], h2: [`## ${selected}`, 3, 0], link: [`[${selected}](https://)`, 1, 1], code: [`\`${selected}\``, 1, 1], list: [`- ${selected}`, 2, 0] };
    const [replacement, offset, tail] = wrappers[type] || [selected, 0, 0];
    textarea.setRangeText(replacement, start, end, 'select');
    const cursor = start + replacement.length - tail;
    textarea.setSelectionRange(cursor - (tail ? selected.length : 0), cursor);
    textarea.focus();
    textarea.dispatchEvent(new Event('input', { bubbles: true }));
  }

  async function convertImageToJpeg(file) {
    if (!file.type.startsWith('image/')) throw new Error('Please choose an image file.');
    if (!('createImageBitmap' in window)) throw new Error('This browser cannot convert images. Use a recent Chrome or Edge.');
    const bitmap = await createImageBitmap(file);
    const maxSide = 2400;
    const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const context = canvas.getContext('2d');
    context.fillStyle = '#ffffff'; context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close();
    return new Promise((resolve, reject) => canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error('JPEG conversion failed.')), 'image/jpeg', .88));
  }

  async function savePost(existingPost, editor) {
    if (state.busy) return;
    const title = $('#post-title').value.trim();
    const slug = slugify($('#post-slug').value);
    const date = $('#post-date').value;
    const category = $('#post-category').value.trim().toLowerCase();
    const tags = [...new Set($('#post-tags').value.split(',').map(tag => tag.trim().toLowerCase().replace(/^#/, '')).filter(Boolean))];
    const related = [...$('#post-related').selectedOptions].map(option => option.value).filter(slug => slug !== (existingPost?.slug || '')); 
    const excerpt = $('#post-excerpt').value.trim();
    const seoTitle = $('#post-seo-title').value.trim();
    const seoDescription = $('#post-seo-description').value.trim();
    const socialImage = $('#post-social-image').value.trim();
    const markdown = editor.getMarkdown().trim();
    const published = $('#post-published').checked;
    const allowComments = $('#post-allow-comments').checked;
    if (!title) return toast('Post title is required.', 'error');
    if (!slug || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) return toast('Enter a valid lowercase slug using letters, numbers and hyphens.', 'error');
    if (!date) return toast('Publication date is required.', 'error');
    if (!category) return toast('Post category is required.', 'error');
    if (!excerpt) return toast('Post excerpt is required.', 'error');
    if (socialImage && !(/^\/(?!\/)/.test(socialImage) || /^https:\/\//i.test(socialImage))) return toast('Social image must be a site-root path or HTTPS URL.', 'error');
    if (!markdown) return toast('Post Markdown content is required.', 'error');
    const duplicate = state.data.posts.find(item => item.slug === slug && (!existingPost || item.slug !== existingPost.slug));
    if (duplicate) return toast(`The slug “${slug}” is already in use.`, 'error');
    if (existingPost && existingPost.slug !== slug && !window.confirm(`Changing the slug changes this post URL.\n\nOld: /post/${existingPost.slug}.html\nNew: /post/${slug}.html\n\nContinue?`)) return;

    state.busy = true;
    const saveButton = $('#save-post'); saveButton.disabled = true; saveButton.textContent = 'Saving…';
    try {
      const oldSlug = existingPost && existingPost.slug;
      const oldMarkdownPath = oldSlug ? `.cms/data/posts/${oldSlug}.md` : null;
      const newMarkdownPath = `.cms/data/posts/${slug}.md`;
      const oldCoverPath = oldSlug ? `${POST_COVER_DIR}/${oldSlug}.jpg` : null;
      const newCoverPath = `${POST_COVER_DIR}/${slug}.jpg`;
      let coverToWrite = editor.pendingCover;
      if (existingPost && oldSlug !== slug && !coverToWrite && editor.pendingCover !== false && await pathExists(state.root, oldCoverPath)) coverToWrite = await readBlob(state.root, oldCoverPath);
      await writeText(state.root, newMarkdownPath, markdown + '\n');
      if (coverToWrite && coverToWrite !== false) await writeBlob(state.root, newCoverPath, coverToWrite);
      const record = { slug, title, date, category, tags, related, excerpt, seoTitle, seoDescription, socialImage, published, allowComments };
      if (existingPost) {
        const modified = todayISO();
        if (modified !== date) record.modified = modified;
      }
      const next = [...state.data.posts];
      const index = existingPost ? next.findIndex(item => item.slug === existingPost.slug) : -1;
      if (index >= 0) next[index] = record; else next.unshift(record);
      await writeText(state.root, '.cms/data/posts.json', JSON.stringify(next, null, 2) + '\n');
      if (oldSlug && oldSlug !== slug) {
        await deletePath(state.root, oldMarkdownPath);
        await deletePath(state.root, oldCoverPath);
      }
      if (editor.pendingCover === false) await deletePath(state.root, newCoverPath);
      state.data.posts = next;
      updateCounts();
      toast(existingPost ? 'Post updated successfully.' : 'Post created successfully.', 'success');
      renderPosts();
    } catch (error) {
      console.error(error);
      toast(`Could not save post: ${error.message}`, 'error');
    } finally {
      state.busy = false;
      if (saveButton.isConnected) { saveButton.disabled = false; saveButton.textContent = 'Save post'; }
    }
  }

  async function deletePost(post) {
    if (!window.confirm(`Delete “${post.title}”?\n\nThis removes its metadata, Markdown source and assigned cover image. This cannot be undone from the CMS.`)) return;
    try {
      const next = state.data.posts.filter(item => item.slug !== post.slug);
      await writeText(state.root, '.cms/data/posts.json', JSON.stringify(next, null, 2) + '\n');
      await deletePath(state.root, `.cms/data/posts/${post.slug}.md`);
      await deletePath(state.root, `${POST_COVER_DIR}/${post.slug}.jpg`);
      state.data.posts = next;
      updateCounts();
      toast('Post deleted.', 'success');
      renderPosts();
    } catch (error) {
      toast(`Could not delete post: ${error.message}`, 'error');
    }
  }


  // ---------------------------------------------------------------------------
  // Static pages: metadata in pages.json, Markdown body in pages/{slug}.md.
  // Public output keeps the existing root-level /{slug}.html URL convention.
  // ---------------------------------------------------------------------------
  function renderPages() {
    const pages = [...(state.data.pages || [])].sort((a,b) => String(a.title || '').localeCompare(String(b.title || '')));
    page.innerHTML = `
      <div class="page-heading posts-heading"><div><div class="eyebrow">CONTENT</div><h1>Static pages</h1><p>Manage standalone pages such as Privacy Policy, Terms of Service and other website information.</p></div><button class="button button-primary" id="new-page">＋ &nbsp; New page</button></div>
      <div class="posts-toolbar"><label class="posts-search"><span>⌕</span><input id="page-search" type="search" placeholder="Search pages by title, description or slug…" autocomplete="off"></label><select id="page-status-filter" aria-label="Filter by publication status"><option value="">All statuses</option><option value="published">Published</option><option value="draft">Draft</option></select></div>
      <div class="posts-summary"><span id="page-results-count">${pages.length} pages</span><span>Markdown source · Root-level .html URLs</span></div>
      <div class="posts-list pages-list" id="pages-list">${pages.length ? pages.map(pageRow).join('') : emptyPages()}</div>`;
    $('#new-page').addEventListener('click', () => renderPageEditor(null));
    $('#empty-new-page')?.addEventListener('click', () => renderPageEditor(null));
    const refresh = () => {
      const query = $('#page-search').value.trim().toLowerCase();
      const status = $('#page-status-filter').value;
      const filtered = pages.filter(item => {
        const matchesText = !query || `${item.title || ''} ${item.description || ''} ${item.slug || ''}`.toLowerCase().includes(query);
        const matchesStatus = !status || (status === 'published' ? item.published !== false : item.published === false);
        return matchesText && matchesStatus;
      });
      $('#pages-list').innerHTML = filtered.length ? filtered.map(pageRow).join('') : '<div class="empty-state"><b>No matching pages</b><p>Try another search or status filter.</p></div>';
      $('#page-results-count').textContent = `${filtered.length} of ${pages.length} pages`;
    };
    $('#page-search').addEventListener('input', refresh);
    $('#page-status-filter').addEventListener('change', refresh);
    $('#pages-list').addEventListener('click', event => {
      const button = event.target.closest('[data-page-action]');
      if (!button) return;
      const item = state.data.pages.find(entry => entry.slug === button.dataset.slug);
      if (!item) return;
      if (button.dataset.pageAction === 'edit') renderPageEditor(item);
      if (button.dataset.pageAction === 'delete') deletePage(item);
    });
  }

  function pageRow(item) {
    const published = item.published !== false;
    return `<article class="post-row page-row">
      <div class="page-row-icon">▧</div>
      <div class="post-row-content"><div class="post-row-title">${escapeHTML(item.title || 'Untitled page')}</div><div class="post-row-excerpt">${escapeHTML(item.description || '')}</div><div class="post-row-meta"><span class="post-slug">/${escapeHTML(item.slug)}.html</span><span>Updated ${escapeHTML(item.lastUpdated || '—')}</span></div></div>
      <div class="post-row-status"><span class="status-tag ${published ? 'tag-success' : 'tag-neutral'}">${published ? 'Published' : 'Draft'}</span><div class="post-row-actions"><button class="button button-secondary button-small" data-page-action="edit" data-slug="${escapeHTML(item.slug)}">Edit</button><button class="icon-button post-delete" data-page-action="delete" data-slug="${escapeHTML(item.slug)}" title="Delete page" aria-label="Delete page">×</button></div></div>
    </article>`;
  }

  function emptyPages() {
    return '<div class="empty-state posts-empty"><div class="empty-symbol">▧</div><b>No static pages yet</b><p>Create a standalone page using the Markdown editor.</p><button class="button button-primary" id="empty-new-page">＋ New page</button></div>';
  }

  function renderPageEditor(item) {
    const isNew = !item;
    const initial = item ? {...item} : {slug:'',title:'',description:'',seoTitle:'',seoDescription:'',canonicalUrl:'',socialImage:'',lastUpdated:todayISO(),published:false};
    let titleControlsSlug = isNew;
    page.innerHTML = `
      <div class="editor-topline"><button class="back-button" id="back-pages">← &nbsp; All pages</button><span class="editor-save-state">${isNew ? 'New static page' : 'Editing static page'}</span></div>
      <div class="page-heading editor-heading"><div><div class="eyebrow">${isNew ? 'CREATE PAGE' : 'EDIT PAGE'}</div><h1>${isNew ? 'New static page' : 'Edit static page'}</h1><p>Write standalone website content in Markdown and configure its search metadata.</p></div><div class="editor-heading-actions"><button class="button button-secondary" id="preview-page">Preview</button><button class="button button-secondary" id="cancel-page">Cancel</button><button class="button button-primary" id="save-page">Save page</button></div></div>
      <div class="post-editor-layout page-editor-layout">
        <div class="post-editor-main">
          <section class="panel editor-fields">
            <div class="field-group"><label for="page-title">Page title</label><input id="page-title" class="text-field title-field" value="${escapeHTML(initial.title)}" placeholder="e.g. Privacy Policy"></div>
            <div class="field-group"><label for="page-slug">Slug <span class="field-note">Public filename without .html · cannot use index or existing root HTML filenames</span></label><input id="page-slug" class="text-field mono-field" value="${escapeHTML(initial.slug)}" placeholder="page-url-slug"></div>
            <div class="field-group"><label for="page-description">Page description</label><textarea id="page-description" class="text-field excerpt-field" rows="3" maxlength="320" placeholder="Short page summary…">${escapeHTML(initial.description || '')}</textarea><div class="field-hint"><span>Used in page listings and as a fallback meta description.</span><span id="page-description-count">${String(initial.description || '').length}/320</span></div></div>
            <div class="field-grid two-col"><div class="field-group"><label for="page-last-updated">Last updated</label><input id="page-last-updated" class="text-field" type="date" value="${escapeHTML(initial.lastUpdated || todayISO())}"></div><div class="field-group"><label>Publication status</label><label class="toggle-field"><input id="page-published" type="checkbox" ${initial.published !== false ? 'checked' : ''}><span class="toggle-ui"></span><span><b id="page-status-label">${initial.published !== false ? 'Published' : 'Draft'}</b><small>Draft pages are excluded from website generation.</small></span></label></div></div>
          </section>
          <section class="panel markdown-panel">
            <div class="panel-header markdown-header"><div><h2 class="panel-title">Page content</h2><div class="panel-subtitle">Markdown source is saved to .cms/data/pages/{slug}.md</div></div><span class="status-tag tag-neutral">Markdown</span></div>
            <div class="markdown-toolbar" id="page-markdown-toolbar"><button type="button" data-md="bold" title="Bold"><b>B</b></button><button type="button" data-md="italic" title="Italic"><i>I</i></button><button type="button" data-md="h2" title="Heading">H₂</button><button type="button" data-md="link" title="Link">↗</button><button type="button" data-md="code" title="Code">&lt;/&gt;</button><button type="button" data-md="list" title="List">☷</button><button type="button" data-open-media title="Insert image from Media Library">▧ Media</button><button type="button" data-open-youtube title="Embed YouTube video or Short">▶ YouTube</button><span class="toolbar-spacer"></span><div class="markdown-view-tools"><button type="button" data-editor-mode="edit" title="Edit only">Edit</button><button type="button" data-editor-mode="preview" title="Preview only">Preview</button><button type="button" data-editor-mode="split" class="active" title="Side by side">Split</button><button type="button" data-editor-fullscreen title="Fullscreen">⛶</button></div></div>
            <div class="markdown-workspace"><div class="markdown-edit-pane"><div class="pane-label">EDITOR</div><textarea id="page-markdown" spellcheck="false" placeholder="# Page heading\n\nStart writing in Markdown…"></textarea></div><div class="markdown-preview-pane"><div class="pane-label">LIVE PREVIEW</div><article class="markdown-preview" id="page-markdown-preview"></article></div></div>
          </section>
        </div>
        <aside class="post-editor-aside">
          <section class="panel editor-fields page-seo-panel"><div class="panel-header"><div><h2 class="panel-title">Search appearance</h2><div class="panel-subtitle">SEO metadata for search engines and sharing.</div></div></div>
            <div class="field-group"><label for="page-seo-title">SEO title</label><input id="page-seo-title" class="text-field" value="${escapeHTML(initial.seoTitle || initial.title || '')}" maxlength="100" placeholder="Search result title"></div>
            <div class="field-group"><label for="page-seo-description">SEO description</label><textarea id="page-seo-description" class="text-field excerpt-field" rows="4" maxlength="320" placeholder="Search result description…">${escapeHTML(initial.seoDescription || initial.description || '')}</textarea></div>
            <div class="field-group"><label for="page-canonical">Canonical URL <span class="field-note">Optional</span></label><input id="page-canonical" class="text-field" value="${escapeHTML(initial.canonicalUrl || '')}" placeholder="https://pibrick.net/privacy.html"></div>
            <div class="field-group"><label for="page-social-image">Social image <span class="field-note">Optional</span></label><input id="page-social-image" class="text-field mono-field" value="${escapeHTML(initial.socialImage || '')}" placeholder="assets/img/media/pibrick-og.jpg"><div class="page-social-preview" id="page-social-preview"><span>No social image selected</span></div><div class="field-help">Use an existing image inside <code>assets/img/</code>. The image is not copied or uploaded by this field.</div></div>
          </section>
          <section class="panel url-panel"><h2 class="panel-title">Public URL</h2><div class="url-preview" id="page-url-preview">${escapeHTML((state.data.site.site || state.data.site).domain || 'https://pibrick.net')}/${escapeHTML(initial.slug || 'your-slug')}.html</div><p class="field-help">Static pages keep root-level .html URLs. The website entry point (index.html), system error pages and existing root-level HTML files are reserved.</p></section>
          ${!isNew ? `<section class="panel danger-panel"><h2 class="panel-title">Danger zone</h2><p>Delete this page and its Markdown source. This cannot be undone from the CMS.</p><button class="button button-danger" id="delete-page-editor">Delete page</button></section>` : ''}
          </div>
      </div>
      </div>`;

    const titleInput=$('#page-title'), slugInput=$('#page-slug'), markdownInput=$('#page-markdown');
    const updateSlug=()=>{ if(titleControlsSlug) slugInput.value=slugify(titleInput.value); updateURL(); };
    const updateURL=()=>{ const site=state.data.site.site || state.data.site; $('#page-url-preview').textContent=`${site.domain || 'https://pibrick.net'}/${slugInput.value || 'your-slug'}.html`; };
    const updatePreview=()=>{ $('#page-markdown-preview').innerHTML=renderMarkdownPreview(markdownInput.value); };
    let socialPreviewURL = null;
    const updateSocialPreview = async () => {
      const box=$('#page-social-preview');
      if(socialPreviewURL){URL.revokeObjectURL(socialPreviewURL);socialPreviewURL=null;}
      const path=$('#page-social-image').value.trim();
      if(!path){box.innerHTML='<span>No social image selected</span>';return;}
      if(!path.startsWith('assets/img/')){box.innerHTML='<span>Image path must start with assets/img/</span>';return;}
      try { const file=await readBlob(state.root,path); socialPreviewURL=URL.createObjectURL(file); box.innerHTML=`<img src="${socialPreviewURL}" alt="Social image preview">`; }
      catch { box.innerHTML='<span>Image not found in assets/img/</span>'; }
    };
    titleInput.addEventListener('input',updateSlug);
    slugInput.addEventListener('input',()=>{titleControlsSlug=false;updateURL();});
    markdownInput.addEventListener('input',updatePreview);
    $('#page-description').addEventListener('input',event=>{$('#page-description-count').textContent=`${event.target.value.length}/320`; if(!$('#page-seo-description').dataset.edited) $('#page-seo-description').value=event.target.value;});
    $('#page-seo-description').addEventListener('input',event=>{event.target.dataset.edited='1';});
    $('#page-seo-title').addEventListener('input',event=>{event.target.dataset.edited='1';});
    $('#page-social-image').addEventListener('change',updateSocialPreview);
    $('#page-social-image').addEventListener('blur',updateSocialPreview);
    $('#page-published').addEventListener('change',event=>{$('#page-status-label').textContent=event.target.checked?'Published':'Draft';});
    $('#back-pages').addEventListener('click',()=>navigate('pages'));
    $('#cancel-page').addEventListener('click',()=>navigate('pages'));
    setupMarkdownTools($('#page-markdown-toolbar'), markdownInput, updatePreview);
    $('#preview-page').addEventListener('click',()=>previewPageFromEditor(item));
    $('#save-page').addEventListener('click',()=>savePage(item));
    if(!isNew) $('#delete-page-editor').addEventListener('click',()=>deletePage(item));
    updateURL(); updatePreview(); updateSocialPreview();
    if(item) readText(state.root,`.cms/data/pages/${item.slug}.md`).then(markdown=>{if(markdownInput.isConnected){markdownInput.value=markdown;updatePreview();}}).catch(error=>toast(`Could not load page Markdown: ${error.message}`,'error'));
  }

  async function savePage(existingPage) {
    if(state.busy) return;
    const title=$('#page-title').value.trim();
    const slug=slugify($('#page-slug').value);
    const description=$('#page-description').value.trim();
    const markdown=$('#page-markdown').value.trim();
    const lastUpdated=$('#page-last-updated').value;
    const published=$('#page-published').checked;
    const seoTitle=$('#page-seo-title').value.trim() || title;
    const seoDescription=$('#page-seo-description').value.trim() || description;
    const canonicalUrl=$('#page-canonical').value.trim();
    const socialImage=$('#page-social-image').value.trim();
    if(!title) return toast('Page title is required.','error');
    if(/\.html?$/i.test($('#page-slug').value.trim())) return toast('Enter the slug without a .html extension.','error');
    if(!slug || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) return toast('Enter a valid lowercase slug using letters, numbers and hyphens.','error');
    if(RESERVED_STATIC_PAGE_SLUGS.has(slug)) return toast(`The slug “${slug}” is reserved for a website system page and cannot be used.`, 'error');
    if(!description) return toast('Page description is required.','error');
    if(!lastUpdated) return toast('Last updated date is required.','error');
    if(!markdown) return toast('Page Markdown content is required.','error');
    if(canonicalUrl && !/^https:\/\//i.test(canonicalUrl)) return toast('Canonical URL must start with https://.','error');
    if(socialImage && !socialImage.startsWith('assets/img/')) return toast('Social image must use a path inside assets/img/.','error');
    if(socialImage && !(await pathExists(state.root,socialImage))) return toast('The selected social image was not found in assets/img/.','error');
    const duplicate=state.data.pages.find(entry=>entry.slug===slug && (!existingPage || entry.slug!==existingPage.slug));
    if(duplicate) return toast(`The slug “${slug}” is already in use.`,'error');
    const rootFiles = await rootHTMLSlugs(state.root);
    if(rootFiles.has(slug) && (!existingPage || existingPage.slug !== slug)) return toast(`The slug “${slug}” conflicts with an existing root-level ${slug}.html file. Choose another slug.`, 'error');
    if(existingPage && existingPage.slug!==slug && !window.confirm(`Changing this slug changes the public URL.\n\nOld: /${existingPage.slug}.html\nNew: /${slug}.html\n\nContinue?`)) return;
    state.busy=true;
    const button=$('#save-page'); button.disabled=true; button.textContent='Saving…';
    try {
      await writeText(state.root,`.cms/data/pages/${slug}.md`,markdown+'\n');
      const record={slug,title,description,seoTitle,seoDescription,canonicalUrl,socialImage,lastUpdated,published};
      const next=[...state.data.pages];
      const index=existingPage?next.findIndex(entry=>entry.slug===existingPage.slug):-1;
      if(index>=0) next[index]=record; else next.unshift(record);
      await writeText(state.root,'.cms/data/pages.json',JSON.stringify(next,null,2)+'\n');
      if(existingPage && existingPage.slug!==slug) await deletePath(state.root,`.cms/data/pages/${existingPage.slug}.md`);
      state.data.pages=next; updateCounts(); toast(existingPage?'Static page updated.':'Static page created.','success'); renderPages();
    } catch(error) { console.error(error); toast(`Could not save page: ${error.message}`,'error'); }
    finally { state.busy=false; if(button.isConnected){button.disabled=false;button.textContent='Save page';} }
  }

  async function deletePage(item) {
    if(!window.confirm(`Delete “${item.title}”?\n\nThis removes its metadata and Markdown source. This cannot be undone from the CMS.`)) return;
    try {
      const next=state.data.pages.filter(entry=>entry.slug!==item.slug);
      await writeText(state.root,'.cms/data/pages.json',JSON.stringify(next,null,2)+'\n');
      await deletePath(state.root,`.cms/data/pages/${item.slug}.md`);
      state.data.pages=next; updateCounts(); toast('Static page deleted.','success'); renderPages();
    } catch(error) { toast(`Could not delete page: ${error.message}`,'error'); }
  }



  // ---------------------------------------------------------------------------
  // Models management: preserve the public site's existing models.json schema.
  // ---------------------------------------------------------------------------
  function prettyJSON(value) { return JSON.stringify(value ?? (Array.isArray(value) ? [] : {}), null, 2); }

  function renderModels() {
    const models = state.data.models || [];
    page.innerHTML = `
      <div class="page-heading posts-heading"><div><div class="eyebrow">PRODUCT CATALOG</div><h1>Models</h1><p>Manage product information used by the public piBrick website.</p></div><button class="button button-primary" id="new-model">＋ &nbsp; New model</button></div>
      <div class="posts-toolbar"><label class="posts-search"><span>⌕</span><input id="model-search" type="search" placeholder="Search model name, summary or ID…"></label><select id="model-status-filter"><option value="all">All statuses</option><option value="available">Available</option><option value="early access">Early Access</option><option value="development">In Development</option></select></div>
      <div class="posts-summary"><span id="model-result-count">${models.length} model${models.length === 1 ? '' : 's'}</span><span>Source: .cms/data/models.json</span></div>
      <div class="models-list" id="models-list"></div>`;
    const list = $('#models-list');
    const draw = () => {
      const query = $('#model-search').value.trim().toLowerCase();
      const status = $('#model-status-filter').value;
      const filtered = models.filter(model => {
        const text = [model.name, model.id, model.summary, model.status].join(' ').toLowerCase();
        return (!query || text.includes(query)) && (status === 'all' || String(model.status || '').toLowerCase() === (status === 'development' ? 'in development' : status));
      });
      $('#model-result-count').textContent = `${filtered.length} of ${models.length} model${models.length === 1 ? '' : 's'}`;
      list.innerHTML = filtered.length ? filtered.map(model => `
        <article class="post-row model-row">
          <div class="post-thumb model-thumb"><img class="model-list-preview" alt=""></div>
          <div class="post-row-content"><div class="post-row-title">${escapeHTML(model.name || model.id)}</div><div class="post-row-excerpt">${escapeHTML(model.summary || 'No summary yet.')}</div><div class="post-row-meta"><span class="post-slug">${escapeHTML(model.id)}</span><span class="category-pill">${escapeHTML(model.status || 'Unspecified')}</span><span>${(model.specs || []).length} specs</span><span>${(model.gallery || []).length} gallery items</span></div></div>
          <div class="post-row-status"><div class="post-row-actions"><button class="button button-secondary button-small" data-edit-model="${escapeHTML(model.id)}">Edit model</button><button class="button button-quiet post-delete" data-delete-model="${escapeHTML(model.id)}" title="Delete model">×</button></div></div>
        </article>`).join('') : '<div class="posts-empty empty-state"><div class="empty-symbol">▣</div><b>No models found</b><p>Try another search or create a new model.</p><button class="button button-primary" id="empty-new-model">Create model</button></div>';
      list.querySelectorAll('.model-row').forEach((row, index) => { const img = row.querySelector('.model-list-preview'); const model = filtered[index]; if (img && model?.hero) setModelImagePreview(img, model.hero); else if (img && model?.cardImage) setModelImagePreview(img, model.cardImage); });
      list.querySelectorAll('[data-edit-model]').forEach(button => button.addEventListener('click', () => renderModelEditor(models.find(item => item.id === button.dataset.editModel))));
      list.querySelectorAll('[data-delete-model]').forEach(button => button.addEventListener('click', () => deleteModel(models.find(item => item.id === button.dataset.deleteModel))));
      $('#empty-new-model')?.addEventListener('click', () => renderModelEditor(null));
    };
    $('#new-model').addEventListener('click', () => renderModelEditor(null));
    $('#model-search').addEventListener('input', draw);
    $('#model-status-filter').addEventListener('change', draw);
    draw();
  }

  function modelImageURL(path) {
    const value = String(path || '').trim();
    return /^(https?:|data:|blob:)/i.test(value) ? value : '';
  }

  async function setModelImagePreview(img, path) {
    if (!img || !path) return;
    try {
      const external = modelImageURL(path);
      if (external) { img.src = external; img.classList.add('has-preview'); return; }
      const file = await readBlob(state.root, path);
      img.src = URL.createObjectURL(file);
      img.dataset.objectUrl = img.src; img.classList.add('has-preview');
    } catch {
      img.classList.add('image-preview-missing');
      img.alt = 'Image file not found';
    }
  }

  function renderModelEditor(model) {
    const isNew = !model;
    const initial = model || { id: '', name: '', shortName: '', status: 'In Development', eyebrow: '', hero: '', cardImage: '', summary: '', highlights: [], specsImage: '', specs: [], buy: {}, gallery: [], videos: [], faq: [] };
    const pendingImages = { hero: null, cardImage: null, specsImage: null, gallery: [] };
    const imageLabels = { hero: 'Hero image', cardImage: 'Model card image', specsImage: 'Specifications diagram' };
    const jsonField = (id, label, value, help) => `<div class="field-group"><label for="${id}">${label}</label><textarea id="${id}" class="text-field json-field" rows="12" spellcheck="false">${escapeHTML(prettyJSON(value))}</textarea><div class="field-hint"><span>${help}</span><span>JSON</span></div></div>`;
    const highlights = Array.isArray(initial.highlights) ? initial.highlights : [];
    const specs = Array.isArray(initial.specs) ? initial.specs : [];
    const gallery = Array.isArray(initial.gallery) ? initial.gallery : [];
    const videos = Array.isArray(initial.videos) ? initial.videos : [];
    const faq = Array.isArray(initial.faq) ? initial.faq : [];
    page.innerHTML = `
      <div class="editor-topline"><button class="back-button" id="back-models">← &nbsp; All models</button><span class="editor-save-state">${isNew ? 'New product model' : `Editing ${escapeHTML(initial.id)}`}</span></div>
      <div class="page-heading editor-heading"><div><div class="eyebrow">${isNew ? 'CREATE PRODUCT' : 'EDIT PRODUCT'}</div><h1>${isNew ? 'New model' : `Edit ${escapeHTML(initial.name)}`}</h1><p>Changes are saved to .cms/data/models.json using the piBrick public content schema.</p></div><div class="editor-heading-actions"><button class="button button-secondary" id="preview-model">Preview</button><button class="button button-secondary" id="cancel-model">Cancel</button><button class="button button-primary" id="save-model">Save model</button></div></div>
      <div class="model-editor-layout">
        <div class="model-editor-main">
          <nav class="homepage-tabs model-editor-tabs" aria-label="Model editor sections">
            <button type="button" class="home-tab active" data-model-tab="general">General</button>
            <button type="button" class="home-tab" data-model-tab="content">Content</button>
            <button type="button" class="home-tab" data-model-tab="faq">FAQ</button>
            <button type="button" class="home-tab" data-model-tab="buy">Buy Option</button>
            <button type="button" class="home-tab" data-model-tab="gallery">Gallery</button>
            <button type="button" class="home-tab" data-model-tab="videos">Video</button>
          </nav>
          <section class="panel editor-fields homepage-tab-panel model-tab-panel" data-model-panel="general"><div class="panel-header"><div><h2 class="panel-title">General information</h2><div class="panel-subtitle">Product identity and primary descriptions</div></div></div>
            <div class="field-grid two-col"><div class="field-group"><label for="model-name">Model name</label><input id="model-name" class="text-field title-field" value="${escapeHTML(initial.name)}" placeholder="piBrick PocketCM5"></div><div class="field-group"><label for="model-id">Model ID <span class="field-note">Stable public identifier</span></label><input id="model-id" class="text-field mono-field" value="${escapeHTML(initial.id)}" placeholder="pocketcm5" ${isNew ? '' : 'readonly'}></div></div>
            <div class="field-grid two-col"><div class="field-group"><label for="model-short-name">Short name</label><input id="model-short-name" class="text-field" value="${escapeHTML(initial.shortName || '')}" placeholder="PocketCM5"></div><div class="field-group"><label for="model-status">Status</label><select id="model-status" class="text-field">${['Available','Early Access','In Development','Discontinued'].map(v => `<option ${String(initial.status || '') === v ? 'selected' : ''}>${v}</option>`).join('')}</select></div></div>
            <div class="field-group"><label for="model-eyebrow">Eyebrow / product descriptor</label><input id="model-eyebrow" class="text-field" value="${escapeHTML(initial.eyebrow || '')}" placeholder="Handheld Linux computer"></div>
            <div class="field-group"><label for="model-summary">Summary</label><textarea id="model-summary" class="text-field excerpt-field" rows="4" placeholder="Describe this product…">${escapeHTML(initial.summary || '')}</textarea></div>
          </section>
          <section class="panel editor-fields homepage-tab-panel model-tab-panel" data-model-panel="general">
            <div class="panel-header"><div><h2 class="panel-title">Highlights</h2><div class="panel-subtitle">Key product features and selling points.</div></div></div>
            <div class="field-group"><div id="model-highlights-list" class="model-repeat-list">${highlights.map((value,i)=>`<div class="model-repeat-row highlight-row"><input class="text-field highlight-value" value="${escapeHTML(value)}" placeholder="Highlight ${i+1}"><button type="button" class="button button-quiet row-delete" data-remove-row title="Delete">×</button></div>`).join('')}</div><button type="button" class="button button-secondary button-small row-add" id="add-highlight">＋ Add highlight</button></div>
          </section>
          <section class="panel editor-fields homepage-tab-panel model-tab-panel" data-model-panel="general">
            <div class="panel-header"><div><h2 class="panel-title">Specifications</h2><div class="panel-subtitle">Technical specifications for this model.</div></div></div>
            <div class="field-group"><div id="model-specs-list" class="model-repeat-list">${specs.map((row,i)=>`<div class="model-repeat-row spec-row"><input class="text-field spec-label" value="${escapeHTML(row?.[0] || '')}" placeholder="Label"><input class="text-field spec-value" value="${escapeHTML(row?.[1] || '')}" placeholder="Value"><button type="button" class="button button-quiet row-delete" data-remove-row title="Delete">×</button></div>`).join('')}</div><button type="button" class="button button-secondary button-small row-add" id="add-spec">＋ Add specification</button></div>
          </section>
          <section class="panel markdown-panel model-content-panel homepage-tab-panel model-tab-panel" data-model-panel="content" hidden>
            <div class="panel-header markdown-header"><div><h2 class="panel-title">Model content</h2><div class="panel-subtitle">Long-form product description in Markdown, saved to .cms/data/models/{id}.md</div></div><span class="status-tag tag-neutral">Markdown</span></div>
            <div class="markdown-toolbar" id="model-markdown-toolbar"><button type="button" data-md="bold" title="Bold"><b>B</b></button><button type="button" data-md="italic" title="Italic"><i>I</i></button><button type="button" data-md="h2" title="Heading">H₂</button><button type="button" data-md="link" title="Link">↗</button><button type="button" data-md="code" title="Code">&lt;/&gt;</button><button type="button" data-md="list" title="List">☷</button><button type="button" data-open-media title="Insert image from Media Library">▧ Media</button><button type="button" data-open-youtube title="Embed YouTube video or Short">▶ YouTube</button><span class="toolbar-spacer"></span><div class="markdown-view-tools"><button type="button" data-editor-mode="edit" title="Edit only">Edit</button><button type="button" data-editor-mode="preview" title="Preview only">Preview</button><button type="button" data-editor-mode="split" class="active" title="Side by side">Split</button><button type="button" data-editor-fullscreen title="Fullscreen">⛶</button></div></div>
            <div class="markdown-workspace"><div class="markdown-edit-pane"><div class="pane-label">EDITOR</div><textarea id="model-markdown" spellcheck="false" placeholder="# Product overview\n\nWrite the detailed product description in Markdown…"></textarea></div><div class="markdown-preview-pane"><div class="pane-label">LIVE PREVIEW</div><article class="markdown-preview" id="model-markdown-preview"></article></div></div>
          </section>
          <section class="panel editor-fields homepage-tab-panel model-tab-panel" data-model-panel="faq" hidden><div class="panel-header"><div><h2 class="panel-title">Frequently asked questions</h2><div class="panel-subtitle">Manage questions and answers for this model.</div></div></div><div id="model-faq-list" class="model-repeat-list">${faq.map((item,i)=>`<div class="model-repeat-row faq-row"><div class="model-faq-fields"><input class="text-field faq-question" value="${escapeHTML(item.question || '')}" placeholder="Question"><textarea class="text-field faq-answer" rows="2" placeholder="Answer">${escapeHTML(item.answer || '')}</textarea></div><div class="row-order-actions"><button type="button" class="button button-quiet button-small" data-row-up title="Move up">↑</button><button type="button" class="button button-quiet button-small" data-row-down title="Move down">↓</button><button type="button" class="button button-quiet row-delete" data-remove-row title="Delete">×</button></div></div>`).join('')}</div><button type="button" class="button button-secondary button-small row-add" id="add-faq">＋ Add FAQ</button></section>
          <section class="panel editor-fields homepage-tab-panel model-tab-panel" data-model-panel="buy" hidden><div class="panel-header"><div><h2 class="panel-title">Buy options</h2><div class="panel-subtitle">Configure purchase links and options for this model.</div></div></div>${jsonField('model-buy','Buy options',initial.buy || {},'JSON object keyed by option ID, e.g. preorder, direct, build.')}</section>
          <div class="homepage-tab-panel model-tab-panel" data-model-panel="gallery" hidden><section class="panel editor-fields"><div class="panel-header"><div><h2 class="panel-title">Gallery</h2><div class="panel-subtitle">Image preview and editable label for each item.</div></div></div><div id="model-gallery-list" class="model-repeat-list model-media-list">${gallery.map((item,i)=>`<div class="model-repeat-row gallery-row" data-src="${escapeHTML(item.src || '')}" data-alt="${escapeHTML(item.alt || '')}"><div class="model-media-thumb"><img class="gallery-preview" alt="Gallery image ${i+1}"></div><div class="model-media-fields"><div class="model-media-path">${escapeHTML(item.src || 'No image path')}</div><input class="text-field gallery-label" value="${escapeHTML(item.label || '')}" placeholder="Label"><input class="text-field gallery-alt" value="${escapeHTML(item.alt || '')}" placeholder="Alt text"></div><div class="row-order-actions"><button type="button" class="button button-quiet button-small" data-row-up title="Move up">↑</button><button type="button" class="button button-quiet button-small" data-row-down title="Move down">↓</button><button type="button" class="button button-quiet row-delete" data-remove-row title="Delete">×</button></div></div>`).join('')}</div><label class="button button-secondary button-small upload-button" for="model-gallery-upload">＋ Upload new image</label><input type="file" id="model-gallery-upload" accept="image/*" multiple hidden></section></div>
          <div class="homepage-tab-panel model-tab-panel" data-model-panel="videos" hidden><section class="panel editor-fields"><div class="panel-header"><div><h2 class="panel-title">Videos</h2><div class="panel-subtitle">YouTube thumbnail, title and description.</div></div></div><div id="model-videos-list" class="model-repeat-list model-media-list">${videos.map((item,i)=>`<div class="model-repeat-row video-row" data-url="${escapeHTML(item.url || '')}" data-thumbnail="${escapeHTML(item.thumbnail || '')}"><div class="model-media-thumb video-thumb"><img class="video-preview" alt="Video thumbnail"></div><div class="model-media-fields"><div class="model-media-path video-url">${escapeHTML(item.url || 'No YouTube URL')}</div><input class="text-field video-title" value="${escapeHTML(item.title || '')}" placeholder="Video label / title"><input class="text-field video-description" value="${escapeHTML(item.description || '')}" placeholder="Description"></div><div class="row-order-actions"><button type="button" class="button button-quiet button-small" data-row-up title="Move up">↑</button><button type="button" class="button button-quiet button-small" data-row-down title="Move down">↓</button><button type="button" class="button button-quiet row-delete" data-remove-row title="Delete">×</button></div></div>`).join('')}</div><button type="button" class="button button-secondary button-small row-add" id="add-video">＋ Add YouTube URL</button></section></div>
        </div>
        <aside class="model-editor-aside">
          <section class="panel cover-panel"><div class="panel-header"><div><h2 class="panel-title">Model images</h2><div class="panel-subtitle">Always available while editing model details</div></div></div>
            ${['hero','cardImage','specsImage'].map(key => `<div class="model-image-field"><label>${imageLabels[key]}</label><div class="model-image-preview"><img id="${key}-preview" alt="${imageLabels[key]} preview"><span class="image-preview-empty">No preview</span></div><div class="model-image-path" id="${key}-path">${escapeHTML(initial[key] || 'Not assigned')}</div><input type="file" id="${key}-file" accept="image/*" hidden><button type="button" class="button button-secondary button-small" data-image-pick="${key}">Choose image</button><span class="model-image-state" id="${key}-state">${initial[key] ? 'Current image retained unless replaced.' : 'No image assigned.'}</span></div>`).join('')}
            <p class="field-help">Uploaded images are converted to JPEG and stored under <code>assets/img/model/{id}/</code>. Existing paths are preserved unless replaced.</p>
          </section>
          <section class="panel url-panel"><h2 class="panel-title">Public data compatibility</h2><p class="field-help">The editor preserves the public website fields: id, name, shortName, status, eyebrow, hero, cardImage, summary, highlights, specsImage, specs, buy, gallery, videos and faq.</p><div class="url-preview">.cms/data/models.json</div></section>
          ${!isNew ? `<section class="panel danger-panel"><h2 class="panel-title">Danger zone</h2><p>Delete this model entry from models.json. Its image files are intentionally kept in place.</p><button class="button button-danger" id="delete-model-editor">Delete model</button></section>` : ''}
        </aside>
      </div>`;

    const modelTabs = [...page.querySelectorAll('[data-model-tab]')];
    const modelPanels = [...page.querySelectorAll('[data-model-panel]')];
    function activateModelTab(id) {
      modelTabs.forEach(button => button.classList.toggle('active', button.dataset.modelTab === id));
      modelPanels.forEach(panel => panel.hidden = panel.dataset.modelPanel !== id);
    }
    modelTabs.forEach(button => button.addEventListener('click', () => activateModelTab(button.dataset.modelTab)));
    activateModelTab('general');

    const nameInput = $('#model-name'), idInput = $('#model-id');
    const modelMarkdownInput = $('#model-markdown');
    const updateModelMarkdownPreview = () => { $('#model-markdown-preview').innerHTML = renderMarkdownPreview(modelMarkdownInput.value); };
    modelMarkdownInput.addEventListener('input', updateModelMarkdownPreview);
    setupMarkdownTools($('#model-markdown-toolbar'), modelMarkdownInput, updateModelMarkdownPreview);
    updateModelMarkdownPreview();
    if (!isNew) readText(state.root, `.cms/data/models/${initial.id}.md`).then(markdown => {
      if (modelMarkdownInput.isConnected) { modelMarkdownInput.value = markdown; updateModelMarkdownPreview(); }
    }).catch(() => { /* Older model records may not have long-form Markdown yet. */ });
    if (isNew) nameInput.addEventListener('input', () => { if (!idInput.dataset.touched) idInput.value = slugify(nameInput.value); });
    idInput.addEventListener('input', () => { idInput.dataset.touched = '1'; });
    $('#back-models').addEventListener('click', () => navigate('models'));
    $('#cancel-model').addEventListener('click', () => navigate('models'));

    const addRow = (container, html) => { container.insertAdjacentHTML('beforeend', html); };
    $('#add-highlight').addEventListener('click', () => addRow($('#model-highlights-list'), `<div class="model-repeat-row highlight-row"><input class="text-field highlight-value" placeholder="Highlight"><button type="button" class="button button-quiet row-delete" data-remove-row title="Delete">×</button></div>`));
    $('#add-spec').addEventListener('click', () => addRow($('#model-specs-list'), `<div class="model-repeat-row spec-row"><input class="text-field spec-label" placeholder="Label"><input class="text-field spec-value" placeholder="Value"><button type="button" class="button button-quiet row-delete" data-remove-row title="Delete">×</button></div>`));
    $('#add-faq').addEventListener('click', () => addRow($('#model-faq-list'), `<div class="model-repeat-row faq-row"><div class="model-faq-fields"><input class="text-field faq-question" placeholder="Question"><textarea class="text-field faq-answer" rows="2" placeholder="Answer"></textarea></div><div class="row-order-actions"><button type="button" class="button button-quiet button-small" data-row-up title="Move up">↑</button><button type="button" class="button button-quiet button-small" data-row-down title="Move down">↓</button><button type="button" class="button button-quiet row-delete" data-remove-row title="Delete">×</button></div></div>`));
    // Delegated delete handler also covers rows added after initial render.
    page.onclick = event => { const move=event.target.closest('[data-row-up],[data-row-down]'); if(move){const row=move.closest('.model-repeat-row'),dir=move.hasAttribute('data-row-up')?-1:1,target=row?.parentElement?.children[[...row.parentElement.children].indexOf(row)+dir];if(row&&target){if(dir<0)row.parentElement.insertBefore(row,target);else row.parentElement.insertBefore(target,row);}return;}const remove = event.target.closest('[data-remove-row]'); if (remove) remove.closest('.model-repeat-row')?.remove(); };
    $('#add-video').addEventListener('click', () => {
      const url = window.prompt('Paste a YouTube video URL:'); if (!url) return;
      const videoId = extractYouTubeId(url.trim());
      if (!videoId) return toast('Please enter a valid YouTube URL.', 'error');
      const title = window.prompt('Video label / title:', 'YouTube video') || '';
      const description = window.prompt('Video description:', '') || '';
      const thumbnail = `https://img.youtube.com/vi/${videoId}/hqdefault.jpg`;
      addRow($('#model-videos-list'), `<div class="model-repeat-row video-row" data-url="${escapeHTML(url.trim())}" data-thumbnail="${thumbnail}"><div class="model-media-thumb video-thumb"><img class="video-preview" src="${thumbnail}" alt="Video thumbnail"></div><div class="model-media-fields"><div class="model-media-path video-url">${escapeHTML(url.trim())}</div><input class="text-field video-title" value="${escapeHTML(title)}" placeholder="Video label / title"><input class="text-field video-description" value="${escapeHTML(description)}" placeholder="Description"></div><div class="row-order-actions"><button type="button" class="button button-quiet button-small" data-row-up title="Move up">↑</button><button type="button" class="button button-quiet button-small" data-row-down title="Move down">↓</button><button type="button" class="button button-quiet row-delete" data-remove-row title="Delete">×</button></div></div>`);
    });
    function extractYouTubeId(url) {
      try { const u = new URL(url); if (u.hostname.endsWith('youtu.be')) return u.pathname.slice(1).split('/')[0]; if (u.hostname.includes('youtube.com')) return u.searchParams.get('v') || u.pathname.match(/\/embed\/([^/?]+)/)?.[1] || ''; } catch {} return '';
    }

    for (const key of Object.keys(imageLabels)) {
      const img = $(`#${key}-preview`);
      if (initial[key]) setModelImagePreview(img, initial[key]);
      $(`[data-image-pick="${key}"]`).addEventListener('click', () => $(`#${key}-file`).click());
      $(`#${key}-file`).addEventListener('change', async event => {
        const file = event.target.files?.[0]; if (!file) return;
        try {
          pendingImages[key] = await convertImageToJpeg(file);
          const url = URL.createObjectURL(pendingImages[key]); img.src = url; img.classList.add('has-preview');
          $(`#${key}-path`).textContent = `${file.name} (new image)`;
          $(`#${key}-state`).textContent = `${file.name} · ready to save`;
          toast(`${imageLabels[key]} ready. Save the model to apply it.`, 'success');
        } catch (error) { toast(`Could not process image: ${error.message}`, 'error'); }
        event.target.value = '';
      });
    }
    page.querySelectorAll('.gallery-row').forEach(row => setModelImagePreview(row.querySelector('img'), row.dataset.src));
    page.querySelectorAll('.video-row').forEach(row => { const thumb = row.dataset.thumbnail; if (thumb) row.querySelector('img').src = thumb; });
    $('#model-gallery-upload').addEventListener('change', async event => {
      const files = [...(event.target.files || [])]; if (!files.length) return;
      try {
        const base = slugify(idInput.value || nameInput.value) || 'model';
        const current = $('#model-gallery-list').querySelectorAll('.gallery-row').length;
        for (const file of files) {
          const blob = await convertImageToJpeg(file);
          const index = current + pendingImages.gallery.length + 1;
          const path = `assets/img/model/${base}/gallery-${String(index).padStart(2,'0')}.jpg`;
          const label = nameInput.value || base;
          pendingImages.gallery.push({ path, blob });
          addRow($('#model-gallery-list'), `<div class="model-repeat-row gallery-row" data-src="${path}" data-alt="${escapeHTML(label)}"><div class="model-media-thumb"><img class="gallery-preview" alt="New gallery image"></div><div class="model-media-fields"><div class="model-media-path">${path}</div><input class="text-field gallery-label" value="${escapeHTML(label)}" placeholder="Label"><input class="text-field gallery-alt" value="${escapeHTML(label)}" placeholder="Alt text"></div><div class="row-order-actions"><button type="button" class="button button-quiet button-small" data-row-up title="Move up">↑</button><button type="button" class="button button-quiet button-small" data-row-down title="Move down">↓</button><button type="button" class="button button-quiet row-delete" data-remove-row title="Delete">×</button></div></div>`);
          const row = $('#model-gallery-list').lastElementChild;
          row.querySelector('img').src = URL.createObjectURL(blob);
        }
        toast(`${files.length} gallery image${files.length === 1 ? '' : 's'} added. Save the model to write them.`, 'success');
      } catch (error) { toast(`Could not add gallery images: ${error.message}`, 'error'); }
      event.target.value = '';
    });
    $('#preview-model').addEventListener('click', () => previewModelFromEditor(model, pendingImages));
    $('#save-model').addEventListener('click', () => saveModel(model, pendingImages));
    if (!isNew) $('#delete-model-editor').addEventListener('click', () => deleteModel(model));
  }

  function parseModelJSON(id, expectedArray) {
    let value;
    try { value = JSON.parse($(`#${id}`).value || (expectedArray ? '[]' : '{}')); }
    catch (error) { throw new Error(`${id.replace('model-','')} contains invalid JSON: ${error.message}`); }
    if (expectedArray ? !Array.isArray(value) : (!value || typeof value !== 'object' || Array.isArray(value))) throw new Error(`${id.replace('model-','')} must be a JSON ${expectedArray ? 'array' : 'object'}.`);
    return value;
  }

  async function saveModel(existingModel, pendingImages) {
    if (state.busy) return;
    const id = slugify($('#model-id').value);
    const name = $('#model-name').value.trim();
    const summary = $('#model-summary').value.trim();
    const modelMarkdown = $('#model-markdown').value;
    if (!name) return toast('Model name is required.', 'error');
    if (!id || id !== $('#model-id').value.trim()) return toast('Model ID must use lowercase letters, numbers and hyphens.', 'error');
    if (state.data.models.some(item => item.id === id && (!existingModel || item.id !== existingModel.id))) return toast(`Model ID “${id}” is already in use.`, 'error');
    if (!summary) return toast('Model summary is required.', 'error');
    let buy;
    try { buy = parseModelJSON('model-buy', false); }
    catch (error) { return toast(error.message, 'error'); }
    const highlights = [...document.querySelectorAll('.highlight-value')].map(el => el.value.trim()).filter(Boolean);
    const specs = [...document.querySelectorAll('.spec-row')].map(row => [row.querySelector('.spec-label').value.trim(), row.querySelector('.spec-value').value.trim()]).filter(row => row[0] || row[1]);
    const invalidSpec = specs.findIndex(row => !row[0] || !row[1]);
    if (invalidSpec >= 0) return toast(`Specification ${invalidSpec + 1} needs both a label and a value.`, 'error');
    const gallery = [...document.querySelectorAll('.gallery-row')].map(row => ({
      ...(existingModel?.gallery?.find(item => item.src === row.dataset.src) || {}),
      src: row.dataset.src || '', alt: row.querySelector('.gallery-alt').value.trim(), label: row.querySelector('.gallery-label').value.trim()
    }));
    const videos = [...document.querySelectorAll('.video-row')].map(row => ({
      ...(existingModel?.videos?.find(item => item.url === row.dataset.url) || {}),
      title: row.querySelector('.video-title').value.trim(), description: row.querySelector('.video-description').value.trim(),
      url: row.dataset.url || '', thumbnail: row.dataset.thumbnail || ''
    }));
    const faq = [...document.querySelectorAll('.faq-row')].map(row => { const question = row.querySelector('.faq-question').value.trim(); const answer = row.querySelector('.faq-answer').value.trim(); const prior = existingModel?.faq?.find(item => item.question === question) || {}; return { ...prior, question, answer }; }).filter(item => item.question || item.answer);
    if (gallery.some(item => !item.src)) return toast('Every gallery item needs an image.', 'error');
    if (videos.some(item => !item.url)) return toast('Every video needs a YouTube URL.', 'error');
    if (faq.some(item => !item.question || !item.answer)) return toast('Every FAQ needs both a question and an answer.', 'error');
    const record = {
      ...(existingModel || {}),
      id, name, shortName: $('#model-short-name').value.trim(), status: $('#model-status').value,
      eyebrow: $('#model-eyebrow').value.trim(), hero: existingModel?.hero || '',
      cardImage: existingModel?.cardImage || '', summary, highlights,
      specsImage: existingModel?.specsImage || '', specs, buy, gallery, videos, faq
    };
    if (!record.shortName) record.shortName = name;
    state.busy = true;
    const button = $('#save-model'); button.disabled = true; button.textContent = 'Saving…';
    try {
      await writeText(state.root, `.cms/data/models/${id}.md`, modelMarkdown.trim() ? modelMarkdown.replace(/\s+$/, '') + '\n' : '');
      for (const key of ['hero','cardImage','specsImage']) {
        if (pendingImages[key]) {
          const fileName = key === 'hero' ? 'hero.jpg' : key === 'cardImage' ? 'card.jpg' : 'specs.jpg';
          const path = `assets/img/model/${id}/${fileName}`;
          await writeBlob(state.root, path, pendingImages[key]); record[key] = path;
        }
      }
      const retainedGalleryPaths = new Set(gallery.map(item => item.src));
      for (const item of pendingImages.gallery || []) if (retainedGalleryPaths.has(item.path)) await writeBlob(state.root, item.path, item.blob);
      const next = [...state.data.models];
      const index = existingModel ? next.findIndex(item => item.id === existingModel.id) : -1;
      if (index >= 0) next[index] = record; else next.push(record);
      await writeText(state.root, '.cms/data/models.json', JSON.stringify(next, null, 2) + '\n');
      state.data.models = next; updateCounts();
      toast(existingModel ? 'Model updated successfully.' : 'Model created successfully.', 'success'); renderModels();
    } catch (error) { console.error(error); toast(`Could not save model: ${error.message}`, 'error'); }
    finally { state.busy = false; if (button.isConnected) { button.disabled = false; button.textContent = 'Save model'; } }
  }

  async function deleteModel(model) {
    if (!model) return;
    if (!window.confirm(`Delete “${model.name}” from the product catalog?\n\nThe model record and its Markdown content file will be removed. Image files will be kept.`)) return;
    try {
      const next = state.data.models.filter(item => item.id !== model.id);
      await writeText(state.root, '.cms/data/models.json', JSON.stringify(next, null, 2) + '\n');
      await deletePath(state.root, `.cms/data/models/${model.id}.md`);
      state.data.models = next; updateCounts(); toast('Model deleted.', 'success'); renderModels();
    } catch (error) { toast(`Could not delete model: ${error.message}`, 'error'); }
  }


  // ---------------------------------------------------------------------------
  // Downloads management: support files and external download links.
  // Metadata lives in .cms/data/downloads.json; uploaded binaries live in
  // assets/files/{slug}/file.{ext}.
  // ---------------------------------------------------------------------------
  const DOWNLOAD_CATEGORIES = [
    ['firmware', 'Firmware'], ['documentation', 'Documentation'], ['software', 'Software'],
    ['operating-system', 'Operating system'], ['driver', 'Drivers'], ['tools', 'Tools & utilities'],
    ['source-code', 'Source code'], ['image', 'System images'], ['other', 'Other']
  ];

  function formatFileSize(bytes) {
    const size = Number(bytes) || 0;
    if (size < 1024) return `${size} B`;
    const units = ['KB','MB','GB','TB']; let value = size / 1024; let unit = 0;
    while (value >= 1024 && unit < units.length - 1) { value /= 1024; unit++; }
    return `${value.toFixed(value >= 10 ? 1 : 2)} ${units[unit]}`;
  }

  function downloadCategoryLabel(value) {
    return DOWNLOAD_CATEGORIES.find(item => item[0] === value)?.[1] || 'Other';
  }

  function renderDownloads() {
    const downloads = state.data.downloads || [];
    page.innerHTML = `
      <div class="page-heading posts-heading"><div><div class="eyebrow">SUPPORT RESOURCES</div><h1>Downloads</h1><p>Manage firmware, documentation, software and other support downloads.</p></div><button class="button button-primary" id="new-download">＋ &nbsp; New download</button></div>
      <div class="posts-toolbar"><label class="posts-search"><span>⌕</span><input id="download-search" type="search" placeholder="Search title, description, filename or model…"></label><select id="download-category-filter"><option value="all">All categories</option>${DOWNLOAD_CATEGORIES.map(([value,label])=>`<option value="${value}">${label}</option>`).join('')}</select><select id="download-status-filter"><option value="all">All statuses</option><option value="published">Published</option><option value="draft">Draft</option></select></div>
      <div class="posts-summary"><span id="download-result-count">${downloads.length} downloads</span><span>Source: .cms/data/downloads.json</span></div>
      <div class="posts-list" id="downloads-list"></div>`;
    const list = $('#downloads-list');
    const draw = () => {
      const query = $('#download-search').value.trim().toLowerCase();
      const category = $('#download-category-filter').value;
      const status = $('#download-status-filter').value;
      const filtered = downloads.filter(item => {
        const modelNames = (item.models || []).map(id => state.data.models.find(model => model.id === id)?.name || id).join(' ');
        const text = [item.title,item.description,item.filename,item.slug,modelNames].join(' ').toLowerCase();
        return (!query || text.includes(query)) && (category === 'all' || item.category === category) && (status === 'all' || (item.status || 'draft') === status);
      });
      $('#download-result-count').textContent = `${filtered.length} of ${downloads.length} download${downloads.length===1?'':'s'}`;
      list.innerHTML = filtered.length ? filtered.map(item => `
        <article class="post-row download-row">
          <div class="download-kind-icon">${item.sourceType === 'url' ? '↗' : '⇩'}</div>
          <div class="post-row-content"><div class="post-row-title">${escapeHTML(item.title || item.slug)}</div><div class="post-row-excerpt">${escapeHTML(item.description || 'No description yet.')}</div><div class="post-row-meta"><span class="category-pill">${escapeHTML(downloadCategoryLabel(item.category))}</span><span>${escapeHTML(item.filename || 'External link')}</span><span>${escapeHTML(formatFileSize(item.size))}</span><span>${(item.models||[]).length ? `${(item.models||[]).length} model${item.models.length===1?'':'s'}` : 'General'}</span></div></div>
          <div class="post-row-status"><span class="status-tag ${item.status==='published'?'tag-success':'tag-neutral'}">${item.status==='published'?'Published':'Draft'}</span><div class="post-row-actions"><button class="button button-secondary button-small" data-edit-download="${escapeHTML(item.slug)}">Edit</button><button class="button button-quiet post-delete" data-delete-download="${escapeHTML(item.slug)}" title="Delete download">×</button></div></div>
        </article>`).join('') : `<div class="posts-empty empty-state"><div class="empty-symbol">⇩</div><b>No downloads found</b><p>Try another filter or add a support download.</p><button class="button button-primary" id="empty-new-download">Create download</button></div>`;
      list.querySelectorAll('[data-edit-download]').forEach(button=>button.addEventListener('click',()=>renderDownloadEditor(downloads.find(item=>item.slug===button.dataset.editDownload))));
      list.querySelectorAll('[data-delete-download]').forEach(button=>button.addEventListener('click',()=>deleteDownload(downloads.find(item=>item.slug===button.dataset.deleteDownload))));
      $('#empty-new-download')?.addEventListener('click',()=>renderDownloadEditor(null));
    };
    $('#new-download').addEventListener('click',()=>renderDownloadEditor(null));
    $('#download-search').addEventListener('input',draw);
    $('#download-category-filter').addEventListener('change',draw);
    $('#download-status-filter').addEventListener('change',draw);
    draw();
  }

  function renderDownloadEditor(download) {
    const isNew = !download;
    const initial = download || { slug:'', title:'', description:'', category:'firmware', models:[], sourceType:'upload', filePath:'', filename:'', size:0, url:'', status:'draft' };
    let selectedFile = null;
    page.innerHTML = `
      <div class="editor-topline"><button class="back-button" id="back-downloads">← &nbsp; All downloads</button><span class="editor-save-state">${isNew?'New support download':`Editing ${escapeHTML(initial.slug)}`}</span></div>
      <div class="page-heading editor-heading"><div><div class="eyebrow">SUPPORT RESOURCES</div><h1>${isNew?'New download':`Edit ${escapeHTML(initial.title)}`}</h1><p>Manage a hosted file or an external download URL.</p></div><div class="editor-heading-actions"><button class="button button-secondary" id="cancel-download">Cancel</button><button class="button button-primary" id="save-download">Save download</button></div></div>
      <div class="download-editor-layout"><div class="download-editor-main">
        <section class="panel editor-fields"><div class="panel-header"><div><h2 class="panel-title">Download information</h2><div class="panel-subtitle">Title, description and support category</div></div></div>
          <div class="field-group"><label for="download-title">Title</label><input id="download-title" class="text-field title-field" value="${escapeHTML(initial.title)}" placeholder="PocketCM5 Firmware v1.2"></div>
          <div class="field-group"><label for="download-slug">Download slug</label><input id="download-slug" class="text-field mono-field" value="${escapeHTML(initial.slug)}" placeholder="pocketcm5-firmware-v1-2" ${isNew?'':'readonly'}><div class="field-hint"><span>Used for the folder under assets/files/</span><span>URL-safe ID</span></div></div>
          <div class="field-group"><label for="download-description">Description</label><textarea id="download-description" class="text-field excerpt-field" rows="4" placeholder="Describe what this download contains and who should use it…">${escapeHTML(initial.description)}</textarea></div>
          <div class="field-grid two-col"><div class="field-group"><label for="download-category">Category</label><select id="download-category" class="text-field">${DOWNLOAD_CATEGORIES.map(([value,label])=>`<option value="${value}" ${initial.category===value?'selected':''}>${label}</option>`).join('')}</select></div><div class="field-group"><label for="download-status">Publication status</label><select id="download-status" class="text-field"><option value="draft" ${initial.status!=='published'?'selected':''}>Draft</option><option value="published" ${initial.status==='published'?'selected':''}>Published</option></select></div></div>
        </section>
        <section class="panel editor-fields"><div class="panel-header"><div><h2 class="panel-title">Model references</h2><div class="panel-subtitle">Link this download to one or more product models, or leave it general.</div></div></div>
          <div class="download-model-options">${(state.data.models||[]).map(model=>`<label class="download-model-option"><input type="checkbox" name="download-model" value="${escapeHTML(model.id)}" ${(initial.models||[]).includes(model.id)?'checked':''}><span><b>${escapeHTML(model.name||model.id)}</b><small>${escapeHTML(model.id)}</small></span></label>`).join('') || '<p class="field-help">No models are available yet. You can still create a general download.</p>'}</div>
          <div class="field-help">A download linked to multiple models can appear on each model page when website generation supports the Downloads module.</div>
        </section>
        <section class="panel editor-fields"><div class="panel-header"><div><h2 class="panel-title">Download source</h2><div class="panel-subtitle">Upload a file to your website or point to an external URL.</div></div></div>
          <div class="field-group"><label for="download-source-type">Source type</label><select id="download-source-type" class="text-field"><option value="upload" ${initial.sourceType!=='url'?'selected':''}>Upload file</option><option value="url" ${initial.sourceType==='url'?'selected':''}>External download URL</option></select></div>
          <div id="download-upload-fields" ${initial.sourceType==='url'?'hidden':''}>
            <div class="field-group"><label for="download-file">File upload</label><input id="download-file" class="text-field" type="file"><div class="field-hint"><span>File is stored under assets/files/${escapeHTML(initial.slug||'download-slug')}/</span><span>Any file type</span></div></div>
            <div class="download-file-current" id="download-file-current">${initial.filePath?`<b>Current file</b><span>${escapeHTML(initial.filename)}</span><small>${escapeHTML(initial.filePath)} · ${escapeHTML(formatFileSize(initial.size))}</small>`:'No file uploaded yet.'}</div>
          </div>
          <div id="download-url-fields" ${initial.sourceType!=='url'?'hidden':''}>
            <div class="field-group"><label for="download-url">Download URL</label><input id="download-url" class="text-field" type="url" value="${escapeHTML(initial.url||'')}" placeholder="https://example.com/downloads/file.zip"></div>
            <div class="field-grid two-col"><div class="field-group"><label for="download-filename">Filename</label><input id="download-filename" class="text-field" value="${escapeHTML(initial.filename||'')}" placeholder="firmware-v1.2.zip"></div><div class="field-group"><label for="download-size">File size (bytes)</label><input id="download-size" class="text-field" type="number" min="1" step="1" value="${Number(initial.size)||''}" placeholder="12582912"></div></div>
          </div>
        </section>
      </div></div>`;
    $('#back-downloads').addEventListener('click',()=>navigate('downloads'));
    $('#cancel-download').addEventListener('click',()=>navigate('downloads'));
    $('#download-source-type').addEventListener('change',()=>{
      const urlMode=$('#download-source-type').value==='url';
      $('#download-upload-fields').hidden=urlMode; $('#download-url-fields').hidden=!urlMode;
    });
    $('#download-file').addEventListener('change',event=>{
      selectedFile=event.target.files?.[0]||null;
      if(selectedFile) $('#download-file-current').innerHTML=`<b>Selected file</b><span>${escapeHTML(selectedFile.name)}</span><small>${escapeHTML(formatFileSize(selectedFile.size))}</small>`;
    });
    $('#download-title').addEventListener('input',()=>{if(isNew && !$('#download-slug').dataset.edited) $('#download-slug').value=slugify($('#download-title').value);});
    $('#download-slug').addEventListener('input',()=>{$('#download-slug').dataset.edited='1';});
    $('#save-download').addEventListener('click',()=>saveDownload(download,selectedFile));
  }

  async function saveDownload(existing, selectedFile) {
    const title=$('#download-title').value.trim();
    const slug=slugify($('#download-slug').value || title);
    const description=$('#download-description').value.trim();
    const category=$('#download-category').value;
    const status=$('#download-status').value;
    const sourceType=$('#download-source-type').value;
    const models=[...document.querySelectorAll('input[name="download-model"]:checked')].map(input=>input.value);
    if(!title) return toast('Download title is required.','error');
    if(!slug || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) return toast('Enter a valid URL-safe download slug.','error');
    const duplicate=(state.data.downloads||[]).some(item=>item.slug===slug && item.slug!==existing?.slug);
    if(duplicate) return toast('That download slug is already in use. Choose another slug.','error');
    if(!description) return toast('Download description is required.','error');
    if(!DOWNLOAD_CATEGORIES.some(item=>item[0]===category)) return toast('Choose a valid download category.','error');
    const current=existing||{};
    let filePath=current.filePath||'', filename=current.filename||'', size=Number(current.size)||0, url='';
    if(sourceType==='upload') {
      if(!selectedFile && !filePath) return toast('Choose a file to upload.','error');
      if(selectedFile) {
        const ext=(selectedFile.name.match(/\.([a-z0-9]{1,12})$/i)||[])[1];
        const storedName=ext?`file.${ext.toLowerCase()}`:'file.bin';
        filePath=`assets/files/${slug}/${storedName}`;
        filename=selectedFile.name; size=selectedFile.size;
      }
    } else {
      url=$('#download-url').value.trim();
      filename=$('#download-filename').value.trim();
      size=Number($('#download-size').value);
      let parsedURL; try { parsedURL=new URL(url); } catch { return toast('Enter a valid HTTP or HTTPS download URL.','error'); }
      if(!['http:','https:'].includes(parsedURL.protocol)) return toast('Enter a valid HTTP or HTTPS download URL.','error');
      if(!filename) return toast('Filename is required for an external URL.','error');
      if(!Number.isFinite(size)||size<=0) return toast('Enter the file size in bytes.','error');
      filePath='';
    }
    const now=todayISO();
    const record={...(existing||{}),slug,title,description,category,models,sourceType,filePath,filename,size,url,status,modified:now,created:existing?.created||now};
    const saveButton=$('#save-download'); saveButton.disabled=true; saveButton.textContent='Saving…';
    try {
      if(sourceType==='upload' && selectedFile) await writeBlob(state.root,filePath,selectedFile);
      const next=[...(state.data.downloads||[])];
      const index=existing?next.findIndex(item=>item.slug===existing.slug):-1;
      if(index>=0) next[index]=record; else next.push(record);
      await writeText(state.root,'.cms/data/downloads.json',JSON.stringify(next,null,2)+'\n');
      state.data.downloads=next; updateCounts(); toast(existing?'Download updated successfully.':'Download created successfully.','success'); renderDownloads();
    } catch(error) { console.error(error); toast(`Could not save download: ${error.message}`,'error'); saveButton.disabled=false; saveButton.textContent='Save download'; }
  }

  async function deleteDownload(download) {
    if(!download) return;
    if(!window.confirm(`Delete “${download.title}” from Downloads?${download.filePath?'\n\nThe uploaded file will also be removed.':''}`)) return;
    try {
      const next=(state.data.downloads||[]).filter(item=>item.slug!==download.slug);
      await writeText(state.root,'.cms/data/downloads.json',JSON.stringify(next,null,2)+'\n');
      if(download.filePath) {
        try { const dir=await getDirectory(state.root,'assets/files'); await dir.removeEntry(download.slug,{recursive:true}); } catch(error) { if(error.name!=='NotFoundError') console.warn('Could not remove download file:',error); }
      }
      state.data.downloads=next; updateCounts(); toast('Download deleted.','success'); renderDownloads();
    } catch(error) { toast(`Could not delete download: ${error.message}`,'error'); }
  }

  // ---------------------------------------------------------------------------
  // Homepage management: site identity, hero slides, videos, gallery, FAQ,
  // resource links and testimonials. Public JSON is kept in sync with CMS data.
  // ---------------------------------------------------------------------------
  const homepagePendingImages = new Map();
  let homepageImageCounter = 0;

  function homeField(label, cls, value, placeholder = '', type = 'text') {
    return `<div class="field-group"><label>${label}</label><input class="text-field ${cls}" type="${type}" value="${escapeHTML(value ?? '')}" placeholder="${escapeHTML(placeholder)}"></div>`;
  }

  function homeYouTubeId(url) {
    try { const u = new URL(url); if (u.hostname.endsWith('youtu.be')) return u.pathname.slice(1).split('/')[0]; if (u.hostname.includes('youtube.com')) return u.searchParams.get('v') || u.pathname.match(/\/(?:embed|shorts)\/([^/?]+)/)?.[1] || ''; } catch {} return '';
  }

  function renderHomepage() {
    const siteData = state.data.site || {};
    const site = siteData.site || siteData;
    const slides = state.data.slideshow || [];
    const videos = siteData.homeVideos || [];
    const gallery = state.data.gallery || [];
    const questions = siteData.quickQuestions || [];
    const links = siteData.links || [];
    const testimonials = siteData.testimonials || [];
    homepagePendingImages.clear();
    const tab = (id, label, count='') => `<button type="button" class="home-tab" data-home-tab="${id}">${label}${count !== '' ? `<span>${count}</span>` : ''}</button>`;
    page.innerHTML = `
      <div class="page-heading"><div><div class="eyebrow">CONTENT WORKSPACE</div><h1>Homepage</h1><p>Manage homepage content. Open an item to edit its details. Model and article cards are populated automatically.</p></div><button class="button button-primary" id="save-homepage">Save changes</button></div>
      <nav class="homepage-tabs" aria-label="Homepage sections">
        ${tab('identity','Identity')}${tab('slides','Hero slides',slides.length)}${tab('videos','Videos',videos.length)}${tab('gallery','Gallery',gallery.length)}${tab('faq','Quick questions',questions.length)}${tab('links','Resource links',links.length)}${tab('testimonials','Testimonials',testimonials.length)}
      </nav>
      <div class="homepage-layout">
        <section class="panel editor-fields homepage-tab-panel" data-home-panel="identity"><div class="panel-header"><div><h2 class="panel-title">Website identity</h2><div class="panel-subtitle">Homepage metadata and browser/search description.</div></div></div>
          <div class="field-grid two-col">${homeField('Website name','home-name',site.name,'piBrick')}${homeField('Tagline','home-tagline',site.tagline,'Open hardware. Pocket-sized Linux.')}</div>
          <div class="field-group"><label>Description</label><textarea class="text-field" id="home-description" rows="3">${escapeHTML(site.description || '')}</textarea></div>
          <div class="field-grid two-col">${homeField('Accent color','home-accent',site.accent || '#ff6a00','#ff6a00','color')}${homeField('Website domain','home-domain',site.domain || site.githubPagesDomain || 'https://pibrick.net','https://pibrick.net')}</div>
          ${homeField('Author','home-author',site.author,'Ahmad Amarullah')}
        </section>
        ${homeCollectionPanel('slides','Hero slideshow','Slides at the top of the homepage. Reorder them from the overview.','Add slide',slides.map((item,i)=>homeSlideRow(item,i)).join(''),'grid')}
        ${homeCollectionPanel('videos','Homepage videos','YouTube videos shown alongside the community gallery.','Add video',videos.map(item=>homeVideoRow(item)).join(''),'grid')}
        ${homeCollectionPanel('gallery','Community gallery','Photos shown in the homepage community gallery.','Upload photos',gallery.map(item=>homeGalleryRow(item)).join(''),'grid',true)}
        ${homeCollectionPanel('faq','Quick questions','FAQ items displayed on the homepage.','Add question',questions.map(item=>homeFaqRow(item)).join(''),'list')}
        ${homeCollectionPanel('links','Resource links','Community, documentation, tools and repository links.','Add link',links.map(item=>homeLinkRow(item)).join(''),'grid')}
        ${homeCollectionPanel('testimonials','Testimonials','Community and customer feedback.','Add testimonial',testimonials.map(item=>homeTestimonialRow(item)).join(''),'list')}
      </div>
      <div class="homepage-savebar"><span>Changes are saved to CMS content files. Shared images are stored separately.</span><button class="button button-primary" id="save-homepage-bottom">Save changes</button></div>
      <dialog class="home-item-dialog" id="home-item-dialog"><div class="home-item-dialog-head"><div><div class="eyebrow">HOMEPAGE ITEM</div><h2 id="home-item-dialog-title">Edit item</h2></div><button type="button" class="button button-quiet" id="home-item-close" aria-label="Close">×</button></div><div id="home-item-editor"></div><div class="home-item-dialog-foot"><span>Changes remain local until you save the homepage.</span><button type="button" class="button button-primary" id="home-item-done">Done</button></div></dialog>
      <dialog class="home-icon-dialog" id="home-icon-dialog"><div class="home-icon-dialog-head"><div><h2>Select resource icon</h2><p>Choose a Material Symbols icon or a brand icon.</p></div><button type="button" class="button button-quiet" id="home-icon-close" aria-label="Close">×</button></div><input class="text-field home-icon-search" id="home-icon-search" type="search" placeholder="Search icons…"><div class="home-icon-options" id="home-icon-options"></div></dialog>`;

    const tabs = [...page.querySelectorAll('[data-home-tab]')];
    const panels = [...page.querySelectorAll('[data-home-panel]')];
    function activateHomeTab(id) {
      tabs.forEach(button => button.classList.toggle('active', button.dataset.homeTab === id));
      panels.forEach(panel => panel.hidden = panel.dataset.homePanel !== id);
    }
    tabs.forEach(button => button.addEventListener('click', () => activateHomeTab(button.dataset.homeTab)));
    activateHomeTab('identity');

    ['slides','videos','gallery','faq','links','testimonials'].forEach(renderHomeOverview);
    page.querySelectorAll('.home-image-preview').forEach(img => setHomeImagePreview(img, img.dataset.path));
    page.querySelectorAll('.home-video-row').forEach(refreshHomeVideoThumb);

    $('#add-home-slide').addEventListener('click', () => {
      const store=$('#home-slides-store'); if(store.children.length>=4) return toast('The public homepage displays up to four hero slides.','error');
      const row=addHomeEditorRow('slides',homeSlideRow({eyebrow:'',title:'',highlight:'',description:'',image:'',alt:'',actions:[],meta:[]},store.children.length));
      row.querySelector('[data-home-slide-upload]').addEventListener('change',handleHomeSlideUpload); openHomeEditor('slides',row);
    });
    $('#add-home-video').addEventListener('click',()=>openHomeEditor('videos',addHomeEditorRow('videos',homeVideoRow({title:'',description:'',url:''}))));
    $('#add-home-faq').addEventListener('click',()=>openHomeEditor('faq',addHomeEditorRow('faq',homeFaqRow({q:'',a:''}))));
    $('#add-home-link').addEventListener('click',()=>openHomeEditor('links',addHomeEditorRow('links',homeLinkRow({group:'',title:'',description:'',url:'',icon:'link'}))));
    $('#add-home-testimonial').addEventListener('click',()=>openHomeEditor('testimonials',addHomeEditorRow('testimonials',homeTestimonialRow({quote:'',name:'',meta:''}))));
    $('#home-gallery-upload').addEventListener('change',addHomeGalleryImages);
    $('#home-icon-search').addEventListener('input',renderHomeIconOptions);
    $('#home-icon-options').addEventListener('click',chooseHomeIcon);
    $('#home-icon-close').addEventListener('click',()=>$('#home-icon-dialog').close());
    $('#home-item-close').addEventListener('click',closeHomeEditor);
    $('#home-item-done').addEventListener('click',closeHomeEditor);
    $('#home-item-dialog').addEventListener('cancel',event=>{ event.preventDefault(); closeHomeEditor(); });
    $('#home-item-dialog').addEventListener('close',()=>{ if(activeHomeEditorRow) closeHomeEditor(); });
    page.addEventListener('click',handleHomePageClick);
    page.addEventListener('input',event=>{ if(event.target.matches('.video-url')) refreshHomeVideoThumb(event.target.closest('.home-video-row')); });
    document.querySelectorAll('[data-home-slide-upload]').forEach(input=>input.addEventListener('change',handleHomeSlideUpload));
    $('#save-homepage').addEventListener('click',saveHomepage);
    $('#save-homepage-bottom').addEventListener('click',saveHomepage);
  }

  function homeCollectionPanel(id,title,subtitle,addLabel,rows,layout,upload=false) {
    const add = upload
      ? `<label class="button button-secondary button-small upload-button" for="home-gallery-upload">＋ ${addLabel}</label><input type="file" id="home-gallery-upload" accept="image/*" multiple hidden>`
      : `<button type="button" class="button button-secondary button-small" id="add-home-${id==='faq'?'faq':id==='links'?'link':id==='testimonials'?'testimonial':id==='slides'?'slide':'video'}">＋ ${addLabel}</button>`;
    return `<section class="panel editor-fields homepage-tab-panel" data-home-panel="${id}"><div class="panel-header"><div><h2 class="panel-title">${title}</h2><div class="panel-subtitle">${subtitle}</div></div>${add}</div><div id="home-${id}-overview" class="home-overview ${layout==='list'?'home-overview-list':'home-overview-grid'}"></div><div id="home-${id}-store" class="home-editor-store" hidden>${rows}</div></section>`;
  }

  let activeHomeEditorRow = null;
  let activeHomeEditorMarker = null;
  let activeHomeEditorType = null;
  function addHomeEditorRow(type,html) {
    const store=$(`#home-${type}-store`); store.insertAdjacentHTML('beforeend',html);
    const row=store.lastElementChild;
    if(type==='slides') row.querySelector('[data-home-slide-upload]')?.addEventListener('change',handleHomeSlideUpload);
    if(type==='videos') refreshHomeVideoThumb(row);
    row.querySelectorAll('.home-image-preview').forEach(img=>setHomeImagePreview(img,img.dataset.path));
    renderHomeOverview(type); return row;
  }
  function openHomeEditor(type,row) {
    if(!row || activeHomeEditorRow) return;
    const store=$(`#home-${type}-store`); const marker=document.createComment(`home-${type}-item`);
    store.insertBefore(marker,row); row.remove(); activeHomeEditorRow=row; activeHomeEditorMarker=marker; activeHomeEditorType=type;
    $('#home-item-dialog-title').textContent=({slides:'Edit hero slide',videos:'Edit video',gallery:'Edit gallery photo',faq:'Edit question',links:'Edit resource link',testimonials:'Edit testimonial'})[type]||'Edit item';
    $('#home-item-editor').appendChild(row); $('#home-item-dialog').showModal();
  }
  function closeHomeEditor() {
    if(!activeHomeEditorRow) { if($('#home-item-dialog')?.open) $('#home-item-dialog').close(); return; }
    const row=activeHomeEditorRow, marker=activeHomeEditorMarker, type=activeHomeEditorType;
    if(marker?.parentNode) marker.parentNode.replaceChild(row,marker); else $(`#home-${type}-store`)?.appendChild(row);
    activeHomeEditorRow=null; activeHomeEditorMarker=null; activeHomeEditorType=null;
    if($('#home-item-dialog')?.open) $('#home-item-dialog').close();
    renderHomeOverview(type);
  }
  function homeOverviewCard(type,row,index) {
    const get=selector=>row.querySelector(selector)?.value?.trim()||'';
    const action=`<button type="button" class="button button-quiet button-small" data-home-move="up" data-home-type="${type}" data-home-index="${index}" ${index===0?'disabled':''} title="Move up">↑</button><button type="button" class="button button-quiet button-small" data-home-move="down" data-home-type="${type}" data-home-index="${index}" ${index===document.querySelectorAll(`#home-${type}-store .home-repeat-card`).length-1?'disabled':''} title="Move down">↓</button><button type="button" class="button button-secondary button-small" data-home-edit="${type}" data-home-index="${index}">Edit</button>`;
    if(type==='slides') return `<article class="home-overview-card"><div class="home-overview-media"><img class="home-overview-image" data-path="${escapeHTML(row.querySelector('.home-image-path')?.textContent==='No image assigned'?'':row.querySelector('.home-image-path')?.textContent||'')}" alt=""><span>Slide ${index+1}</span></div><div class="home-overview-copy"><b>${escapeHTML(get('.slide-title')||`Slide ${index+1}`)}</b><small>${escapeHTML(get('.slide-highlight')||get('.slide-eyebrow')||'No highlight')}</small></div><div class="home-overview-actions">${action}</div></article>`;
    if(type==='videos') { const url=get('.video-url'), id=homeYouTubeId(url); return `<article class="home-overview-card"><div class="home-overview-media">${id?`<img src="https://img.youtube.com/vi/${id}/hqdefault.jpg" alt="">`:'<span class="home-overview-placeholder">▶</span>'}</div><div class="home-overview-copy"><b>${escapeHTML(get('.video-title')||'Untitled video')}</b><small>${escapeHTML(get('.video-description')||url||'No description')}</small></div><div class="home-overview-actions">${action}</div></article>`; }
    if(type==='gallery') { const path=get('.gallery-src'); return `<article class="home-overview-card"><div class="home-overview-media"><img class="home-overview-image" data-path="${escapeHTML(path)}" alt=""></div><div class="home-overview-copy"><b>${escapeHTML(get('.gallery-label')||'Gallery photo')}</b><small>${escapeHTML(get('.gallery-description')||path)}</small></div><div class="home-overview-actions">${action}</div></article>`; }
    if(type==='faq') return `<article class="home-overview-card home-overview-row"><div class="home-overview-copy"><b>${escapeHTML(get('.faq-q')||'Untitled question')}</b><small>${escapeHTML(get('.faq-a')||'No answer')}</small></div><div class="home-overview-actions">${action}</div></article>`;
    if(type==='links') { const icon=row.querySelector('.link-icon')?.value||'link'; return `<article class="home-overview-card"><div class="home-overview-link-icon">${homeIconMarkup(icon)}</div><div class="home-overview-copy"><b>${escapeHTML(get('.link-title')||'Untitled link')}</b><small>${escapeHTML(get('.link-group')||'')} · ${escapeHTML(get('.link-description')||get('.link-url'))}</small></div><div class="home-overview-actions">${action}</div></article>`; }
    return `<article class="home-overview-card home-overview-row"><div class="home-overview-copy"><b>${escapeHTML(get('.testimonial-name')||'Anonymous')}</b><small>“${escapeHTML(get('.testimonial-quote')||'No quote')}”</small></div><div class="home-overview-actions">${action}</div></article>`;
  }
  function renderHomeOverview(type) {
    const store=$(`#home-${type}-store`), overview=$(`#home-${type}-overview`); if(!store||!overview) return;
    overview.innerHTML=[...store.children].map((row,index)=>homeOverviewCard(type,row,index)).join('') || `<div class="home-overview-empty">No ${type==='faq'?'questions':type==='links'?'resource links':type==='testimonials'?'testimonials':type==='slides'?'slides':type==='videos'?'videos':'photos'} yet.</div>`;
    const countButton=page.querySelector(`[data-home-tab="${type}"] span`); if(countButton) countButton.textContent=store.children.length;
    overview.querySelectorAll('.home-overview-image').forEach(img=>setHomeImagePreview(img,img.dataset.path));
  }
  function handleHomePageClick(event) {
    const edit=event.target.closest('[data-home-edit]');
    if(edit) { const type=edit.dataset.homeEdit,index=Number(edit.dataset.homeIndex),row=$(`#home-${type}-store`)?.children[index]; if(row) openHomeEditor(type,row); return; }
    const move=event.target.closest('[data-home-move]');
    if(move) { const type=move.dataset.homeType,index=Number(move.dataset.homeIndex),store=$(`#home-${type}-store`),rows=[...store.children],row=rows[index],target=rows[index+(move.dataset.homeMove==='up'?-1:1)]; if(row&&target) { if(move.dataset.homeMove==='up') store.insertBefore(row,target); else store.insertBefore(target,row); renderHomeOverview(type); } return; }
    if(event.target.closest('[data-home-delete]')) {
      const row=event.target.closest('.home-repeat-card'); if(!row) return;
      const type=activeHomeEditorType; row.remove();
      if(activeHomeEditorMarker?.parentNode) activeHomeEditorMarker.remove();
      activeHomeEditorRow=null; activeHomeEditorMarker=null; activeHomeEditorType=null;
      if($('#home-item-dialog').open) $('#home-item-dialog').close();
      if(type) renderHomeOverview(type); return;
    }
    if(event.target.closest('[data-home-icon-select]')) { activeHomeIconRow=event.target.closest('.home-link-row'); $('#home-icon-search').value=''; renderHomeIconOptions(); $('#home-icon-dialog').showModal(); $('#home-icon-search').focus(); }
  }

  function homeSlideRow(item, index) {
    return `<article class="home-repeat-card home-slide-row">
      <div class="home-row-heading"><b>Slide ${index+1}</b><div class="home-row-actions"><button type="button" class="button button-quiet row-delete" data-home-delete title="Delete">×</button></div></div>
      <div class="home-slide-grid"><div class="home-slide-image"><div class="home-image-frame"><img class="home-image-preview" data-path="${escapeHTML(item.image || '')}" alt="Slide image preview"><span class="home-image-empty">No image</span></div><div class="home-image-path">${escapeHTML(item.image || 'No image assigned')}</div><label class="button button-secondary button-small upload-button">Choose image<input type="file" accept="image/*" data-home-slide-upload hidden></label></div>
      <div class="home-slide-fields"><div class="field-grid two-col">${homeField('Eyebrow','slide-eyebrow',item.eyebrow)}${homeField('Image alt text','slide-alt',item.alt)}</div><div class="field-grid two-col">${homeField('Title','slide-title',item.title)}${homeField('Highlight','slide-highlight',item.highlight)}</div><div class="field-group"><label>Description</label><textarea class="text-field slide-description" rows="2">${escapeHTML(item.description || '')}</textarea></div>
      <div class="field-group"><label>Action buttons (JSON array)</label><textarea class="text-field slide-actions json-field" rows="4" spellcheck="false">${escapeHTML(prettyJSON(item.actions || []))}</textarea></div>
      <div class="field-group"><label>Meta items (one per line)</label><textarea class="text-field slide-meta" rows="2">${escapeHTML((item.meta || []).join('\n'))}</textarea></div></div></div>
    </article>`;
  }
  function refreshHomeVideoThumb(row) {
    if (!row) return; const img=row.querySelector('.home-video-thumb'); const url=row.querySelector('.video-url')?.value || img?.dataset.url || ''; const id=homeYouTubeId(url);
    if (!img) return; if (!id) { img.removeAttribute('src'); img.classList.remove('has-preview'); return; }
    img.onerror=()=>img.classList.remove('has-preview'); img.onload=()=>img.classList.add('has-preview'); img.src=`https://img.youtube.com/vi/${id}/hqdefault.jpg`;
  }
    function homeVideoRow(item) { return `<article class="home-repeat-card home-video-row"><div class="home-row-heading"><b>Video</b><button type="button" class="button button-quiet row-delete" data-home-delete title="Delete">×</button></div><div class="home-video-edit"><div class="home-video-preview"><img class="home-video-thumb" data-url="${escapeHTML(item.url || '')}" alt="YouTube thumbnail"><span>Thumbnail</span></div><div class="home-video-fields"><div class="field-grid two-col">${homeField('Title','video-title',item.title)}${homeField('YouTube URL','video-url',item.url,'https://www.youtube.com/watch?v=...')}</div><div class="field-group"><label>Description</label><textarea class="text-field video-description" rows="2">${escapeHTML(item.description || '')}</textarea></div></div></div></article>`; }
  function homeGalleryRow(item) { return `<article class="home-repeat-card home-gallery-row" data-src="${escapeHTML(item.src || '')}"><div class="home-row-heading"><b>Gallery photo</b><button type="button" class="button button-quiet row-delete" data-home-delete title="Delete">×</button></div><div class="home-gallery-edit"><div class="home-image-frame"><img class="home-image-preview" data-path="${escapeHTML(item.src || '')}" alt="Gallery image preview"><span class="home-image-empty">No image</span></div><div class="home-gallery-fields">${homeField('Image path','gallery-src',item.src)}${homeField('Label','gallery-label',item.label)}<div class="field-group"><label>Description</label><textarea class="text-field gallery-description" rows="2">${escapeHTML(item.description || '')}</textarea></div>${homeField('Alt text','gallery-alt',item.alt || item.label)}</div></div></article>`; }
  function homeFaqRow(item) { return `<article class="home-repeat-card home-faq-row"><div class="home-row-heading"><b>FAQ item</b><button type="button" class="button button-quiet row-delete" data-home-delete title="Delete">×</button></div>${homeField('Question','faq-q',item.q)}<div class="field-group"><label>Answer</label><textarea class="text-field faq-a" rows="3">${escapeHTML(item.a || '')}</textarea></div></article>`; }
  const homeMaterialIcons = ['link','menu_book','terminal','keyboard','code','public','shopping_bag','memory','developer_board','description','download','support_agent','forum','campaign','mail','language','video_library','inventory_2','build','article','book','school','help','settings','dashboard','bolt','devices','extension','cable','battery_full','usb','computer','smartphone','hardware','construction','engineering','rocket_launch','open_in_new','groups','cloud','storefront','bookmark','science','bug_report','integration_instructions','wifi','storage','data_object','web','rss_feed'];
  let activeHomeIconRow = null;
  function homeIconMarkup(name) {
    if (name === 'discord' || name === 'github') {
      const src = `../www/${name}.svg`;
      return `<img src="${src}" alt="${name}" width="22" height="22" style="width:1.25em;height:1.25em;display:block;object-fit:contain" onerror="this.style.visibility='hidden'">`;
    }
    return `<span class="material-symbols-rounded">${escapeHTML(name || 'link')}</span>`;
  }
  function homeIconButton(name) { return `<button type="button" class="home-icon-select" data-home-icon-select><span class="home-icon-preview">${homeIconMarkup(name || 'link')}</span><span class="home-icon-value">${escapeHTML(name || 'link')}</span><span class="home-icon-chevron">▾</span></button>`; }
  function homeLinkRow(item) { const icon = item.icon || 'link'; return `<article class="home-repeat-card home-link-row"><div class="home-row-heading"><b>Resource link</b><button type="button" class="button button-quiet row-delete" data-home-delete title="Delete">×</button></div><div class="field-grid two-col">${homeField('Group','link-group',item.group)}${homeField('Title','link-title',item.title)}</div><div class="field-grid two-col">${homeField('URL','link-url',item.url)}${homeField('Description','link-description',item.description)}</div><div class="field-group"><label>Icon</label><input type="hidden" class="link-icon" value="${escapeHTML(icon)}">${homeIconButton(icon)}</div></article>`; }
  function renderHomeIconOptions() {
    const query = ($('#home-icon-search')?.value || '').trim().toLowerCase();
    const names = ['discord','github',...homeMaterialIcons].filter(name => name.includes(query));
    $('#home-icon-options').innerHTML = names.map(name => `<button type="button" class="home-icon-option" data-home-icon="${name}" title="${name}"><span>${homeIconMarkup(name)}</span><small>${name}</small></button>`).join('') || '<p class="muted">No matching icons.</p>';
  }
  function handleHomeLinkActions(event) {
    if (event.target.closest('[data-home-delete]')) { event.target.closest('.home-link-row')?.remove(); return; }
    const button = event.target.closest('[data-home-icon-select]'); if (!button) return;
    activeHomeIconRow = button.closest('.home-link-row, .settings-nav-row');
    $('#home-icon-search').value = ''; renderHomeIconOptions(); $('#home-icon-dialog').showModal(); $('#home-icon-search').focus();
  }
  function chooseHomeIcon(event) {
    const option = event.target.closest('[data-home-icon]'); if (!option || !activeHomeIconRow) return;
    const name = option.dataset.homeIcon;
    const valueInput = activeHomeIconRow.querySelector('.link-icon, .settings-nav-icon'); if(valueInput)valueInput.value = name;
    const button = activeHomeIconRow.querySelector('[data-home-icon-select]');
    button.querySelector('.home-icon-preview').innerHTML = homeIconMarkup(name);
    button.querySelector('.home-icon-value').textContent = name;
    $('#home-icon-dialog').close(); activeHomeIconRow = null;
  }
  function homeTestimonialRow(item) { return `<article class="home-repeat-card home-testimonial-row"><div class="home-row-heading"><b>Testimonial</b><button type="button" class="button button-quiet row-delete" data-home-delete title="Delete">×</button></div><div class="field-group"><label>Quote</label><textarea class="text-field testimonial-quote" rows="3">${escapeHTML(item.quote || '')}</textarea></div><div class="field-grid two-col">${homeField('Name','testimonial-name',item.name)}${homeField('Meta','testimonial-meta',item.meta)}</div></article>`; }
  function addHomeRow(container, html) { container.insertAdjacentHTML('beforeend', html); }
  function handleHomeDelete(event) { const button = event.target.closest('[data-home-delete]'); if (button) button.closest('.home-repeat-card')?.remove(); }
  function handleHomeSlideActions(event) {
    const row = event.target.closest('.home-slide-row'); if (!row) return;
    if (event.target.closest('[data-home-delete]')) { row.remove(); return; }
    if (event.target.closest('.home-move-up') && row.previousElementSibling) row.parentNode.insertBefore(row, row.previousElementSibling);
    if (event.target.closest('.home-move-down') && row.nextElementSibling) row.parentNode.insertBefore(row.nextElementSibling, row);
  }
  function handleHomeGalleryActions(event) { const button = event.target.closest('[data-home-delete]'); if (button) button.closest('.home-gallery-row')?.remove(); }

  async function handleHomeSlideUpload(event) {
    const input = event.currentTarget, row = input.closest('.home-slide-row'), file = input.files?.[0];
    if (!file || !row) return;
    const ext = (file.name.split('.').pop() || 'jpg').toLowerCase().replace(/[^a-z0-9]/g,'') || 'jpg';
    const title = row.querySelector('.slide-title').value || 'slide';
    const path = `assets/img/slideshow/cms-${slugify(title)}-${Date.now()}.${ext}`;
    homepagePendingImages.set(path, file);
    row.querySelector('.home-image-path').textContent = path;
    const img = row.querySelector('.home-image-preview'); img.src = URL.createObjectURL(file); img.classList.add('has-preview');
    input.value = '';
  }

  async function setHomeImagePreview(img, path) {
    if (!img || !path) return;
    try {
      if (homepagePendingImages.has(path)) img.src = URL.createObjectURL(homepagePendingImages.get(path));
      else if (/^(https?:|data:|blob:)/i.test(path)) img.src = path;
      else { const file = await readBlob(state.root, path); img.src = URL.createObjectURL(file); }
      img.classList.add('has-preview');
    } catch { img.classList.add('missing-preview'); }
  }

  async function addHomeGalleryImages(event) {
    const files = [...(event.target.files || [])]; if (!files.length) return;
    try {
      for (const file of files) {
        if (!file.type.startsWith('image/')) continue;
        const ext = (file.name.split('.').pop() || 'jpg').toLowerCase().replace(/[^a-z0-9]/g,'') || 'jpg';
        const name = `cms-gallery-${Date.now()}-${++homepageImageCounter}.${ext}`;
        const path = `assets/img/community/${name}`;
        homepagePendingImages.set(path, file);
        const store = $('#home-gallery-store');
        store.insertAdjacentHTML('beforeend', homeGalleryRow({src:path,label:file.name.replace(/\.[^.]+$/,''),description:'',alt:''}));
        const row = store.lastElementChild;
        const img = row.querySelector('img'); img.src = URL.createObjectURL(file); img.classList.add('has-preview');
      }
      renderHomeOverview('gallery');
      toast(`${files.length} image${files.length === 1 ? '' : 's'} added. Save the homepage to write them.`, 'success');
    } catch (error) { toast(`Could not add gallery images: ${error.message}`, 'error'); }
    event.target.value = '';
  }

  async function saveHomepage() {
    if (activeHomeEditorRow) closeHomeEditor();
    if (state.busy) return;
    const buttons = [...document.querySelectorAll('#save-homepage,#save-homepage-bottom')];
    state.busy = true; buttons.forEach(button => { button.disabled = true; button.textContent = 'Saving…'; });
    try {
      const current = state.data.site || {}; const site = { ...(current.site || current) };
      site.name = $('.home-name').value.trim(); site.tagline = $('.home-tagline').value.trim();
      site.description = $('#home-description').value.trim(); site.accent = $('.home-accent').value;
      const domain = $('.home-domain').value.trim(); site.domain = domain; site.author = $('.home-author').value.trim();
      const siteNext = { ...current, site };
      const slides = [...document.querySelectorAll('.home-slide-row')].map(row => {
        let actions; try { actions = JSON.parse(row.querySelector('.slide-actions').value || '[]'); } catch { throw new Error('A hero slide has invalid action-button JSON.'); }
        if (!Array.isArray(actions)) throw new Error('Hero slide actions must be a JSON array.');
        return { ...(state.data.slideshow || []).find(item => item.image === row.querySelector('.home-image-path').textContent) ,
          eyebrow:row.querySelector('.slide-eyebrow').value.trim(), title:row.querySelector('.slide-title').value.trim(), highlight:row.querySelector('.slide-highlight').value.trim(),
          description:row.querySelector('.slide-description').value.trim(), image:row.querySelector('.home-image-path').textContent === 'No image assigned' ? '' : row.querySelector('.home-image-path').textContent,
          alt:row.querySelector('.slide-alt').value.trim(), actions, meta:row.querySelector('.slide-meta').value.split('\n').map(v=>v.trim()).filter(Boolean) };
      });
      const videos = [...document.querySelectorAll('.home-video-row')].map(row=>({title:row.querySelector('.video-title').value.trim(),url:row.querySelector('.video-url').value.trim(),description:row.querySelector('.video-description').value.trim()}));
      const gallery = [...document.querySelectorAll('.home-gallery-row')].map(row=>({src:row.querySelector('.gallery-src').value.trim(),label:row.querySelector('.gallery-label').value.trim(),description:row.querySelector('.gallery-description').value.trim(),alt:row.querySelector('.gallery-alt').value.trim()}));
      const questions = [...document.querySelectorAll('.home-faq-row')].map(row=>({q:row.querySelector('.faq-q').value.trim(),a:row.querySelector('.faq-a').value.trim()}));
      const links = [...document.querySelectorAll('.home-link-row')].map(row=>({group:row.querySelector('.link-group').value.trim(),title:row.querySelector('.link-title').value.trim(),description:row.querySelector('.link-description').value.trim(),url:row.querySelector('.link-url').value.trim(),icon:row.querySelector('.link-icon').value || 'link'}));
      const testimonials = [...document.querySelectorAll('.home-testimonial-row')].map(row=>({quote:row.querySelector('.testimonial-quote').value.trim(),name:row.querySelector('.testimonial-name').value.trim(),meta:row.querySelector('.testimonial-meta').value.trim()}));
      if (!site.name || !site.domain) throw new Error('Website name and domain are required.');
      if (slides.length > 4) throw new Error('The public homepage displays up to four hero slides.');
      if (slides.some(item => !item.title || !item.image)) throw new Error('Every hero slide needs a title and an image.');
      if (videos.some(item => item.url && !/(youtube\.com|youtu\.be)/i.test(item.url))) throw new Error('Homepage video URLs must be YouTube links.');
      if (gallery.some(item => !item.src)) throw new Error('Every community gallery item needs an image path.');
      siteNext.homeVideos = videos; siteNext.quickQuestions = questions; siteNext.links = links; siteNext.testimonials = testimonials;
      const publicVideos = videos.map(item=>({ ...item, ...(homeYouTubeId(item.url) ? { thumbnail:`https://img.youtube.com/vi/${homeYouTubeId(item.url)}/maxresdefault.jpg` } : {}) }));
      const cmsSlidesRaw = JSON.parse(await readText(state.root,'.cms/data/slideshow.json'));
      const cmsSlides = slides.map((item,i)=>({ ...(cmsSlidesRaw[i] || {}), ...item, slug:cmsSlidesRaw[i]?.slug || slugify(item.title) }));
      siteNext.homeVideos = publicVideos;
      for (const [path, blob] of homepagePendingImages.entries()) {
        const isGallery = path.includes('/community/');
        if (isGallery && gallery.some(item=>item.src===path)) await writeBlob(state.root,path,blob);
        if (!isGallery && slides.some(item=>item.image===path)) await writeBlob(state.root,path,blob);
      }
      await writeText(state.root,'.cms/data/site.json',JSON.stringify(siteNext,null,2)+'\n');
      await writeText(state.root,'.cms/data/slideshow.json',JSON.stringify(cmsSlides,null,2)+'\n');
      await writeText(state.root,'.cms/data/gallery.json',JSON.stringify(gallery,null,2)+'\n');
      state.data.site = siteNext; state.data.slideshow = slides; state.data.gallery = gallery;
      homepagePendingImages.clear(); toast('Homepage content saved successfully.','success'); renderHomepage();
    } catch(error) { toast(`Could not save homepage: ${error.message}`,'error'); }
    finally { state.busy = false; buttons.forEach(button=>{ if(button.isConnected){button.disabled=false;button.textContent='Save homepage';} }); }
  }

  // ---------------------------------------------------------------------------
  // Media Library: file-explorer navigation with protected content folders.
  // ---------------------------------------------------------------------------
  const ASSET_ROOT = 'assets/img';
  const MEDIA_ROOT = `${ASSET_ROOT}/media`;
  const PROTECTED_ROOTS = [`${ASSET_ROOT}/post`, `${ASSET_ROOT}/model`, `${ASSET_ROOT}/community`, `${ASSET_ROOT}/slideshow`];

  async function scanMediaFiles(root, folder = MEDIA_ROOT) {
    const found = [];
    const walk = async (dir, prefix) => {
      for await (const [name, handle] of dir.entries()) {
        const path = `${prefix}/${name}`;
        if (handle.kind === 'directory') { await walk(handle, path); continue; }
        const ext = name.split('.').pop().toLowerCase();
        if (!['jpg','jpeg','png','gif','webp','avif','svg','bmp','ico'].includes(ext)) continue;
        const file = await handle.getFile();
        found.push({ path, name, folder: prefix, size: file.size, type: file.type || `image/${ext}`, modified: file.lastModified });
      }
    };
    try { await walk(await getDirectory(root, folder), folder); } catch (error) { if (error.name !== 'NotFoundError') throw error; }
    return found.sort((a,b) => a.path.localeCompare(b.path));
  }

  async function listMediaEntries(root, folder) {
    const entries = [];
    const dir = await getDirectory(root, folder);
    for await (const [name, handle] of dir.entries()) {
      const path = `${folder}/${name}`;
      if (handle.kind === 'directory') entries.push({ kind: 'folder', name, path });
      else {
        const ext = name.split('.').pop().toLowerCase();
        if (!['jpg','jpeg','png','gif','webp','avif','svg','bmp','ico'].includes(ext)) continue;
        const file = await handle.getFile();
        entries.push({ kind: 'file', name, path, size: file.size, type: file.type || `image/${ext}` });
      }
    }
    return entries.sort((a,b) => a.kind === b.kind ? a.name.localeCompare(b.name) : (a.kind === 'folder' ? -1 : 1));
  }

  function isInsideMedia(path) { return path === MEDIA_ROOT || path.startsWith(`${MEDIA_ROOT}/`); }
  function isProtectedContentPath(path) { return PROTECTED_ROOTS.some(root => path === root || path.startsWith(`${root}/`)); }

  async function mediaUsageCorpus() {
    const chunks = [];
    const jsonPaths = ['.cms/data/site.json','.cms/data/posts.json','.cms/data/models.json','.cms/data/gallery.json','.cms/data/slideshow.json','.cms/data/pages.json'];
    for (const path of jsonPaths) { try { chunks.push(await readText(state.root, path)); } catch {} }
    for (const post of state.data.posts || []) {
      chunks.push(`${POST_COVER_DIR}/${post.slug}.jpg`);
      try { chunks.push(await readText(state.root, `.cms/data/posts/${post.slug}.md`)); } catch {}
    }
    for (const item of state.data.pages || []) { try { chunks.push(await readText(state.root, `.cms/data/pages/${item.slug}.md`)); } catch {} }
    return chunks.join('\n');
  }

  async function replaceMediaReferences(oldPath, newPath) {
    const jsonPaths = ['.cms/data/site.json','.cms/data/posts.json','.cms/data/models.json','.cms/data/gallery.json','.cms/data/slideshow.json','.cms/data/pages.json'];
    const markdownPaths = [
      ...(state.data.posts || []).map(item => `.cms/data/posts/${item.slug}.md`),
      ...(state.data.pages || []).map(item => `.cms/data/pages/${item.slug}.md`)
    ];
    for (const path of [...jsonPaths, ...markdownPaths]) {
      try {
        const source = await readText(state.root, path);
        if (source.includes(oldPath)) await writeText(state.root, path, source.split(oldPath).join(newPath));
      } catch (error) { if (error.name !== 'NotFoundError') throw error; }
    }
  }

  function mediaPreviewURL(path) { return `../${path.split('/').map(encodeURIComponent).join('/')}`; }

  async function renderMedia(initialFolder = ASSET_ROOT) {
    let currentFolder = initialFolder;
    const rootFolders = ['post','model','community','slideshow','media'];
    const refreshProject = async () => {
      const refreshed = await validateProject(state.root);
      if (refreshed.valid) { state.data = refreshed.data; state.validation = refreshed; updateCounts(); }
    };
    const render = async () => {
      page.innerHTML = `
        <div class="page-heading posts-heading"><div><div class="eyebrow">ASSETS</div><h1>Media library</h1><p>Browse assets like a file explorer. Post, model, community and slideshow folders are protected; general uploads live in media/.</p></div></div>
        <div class="media-explorer-toolbar"><div id="media-breadcrumbs" class="media-breadcrumbs"></div><div class="editor-heading-actions" id="media-folder-actions"></div></div>
        <div class="media-toolbar"><label class="posts-search"><span>⌕</span><input id="media-search" type="search" placeholder="Search this folder…" autocomplete="off"></label><label class="media-unused-toggle"><input type="checkbox" id="media-unused-only"> Unused only</label><input type="file" id="media-file-input" accept="image/*,.svg" multiple hidden></div>
        <div class="media-summary" id="media-summary">Opening folder…</div>
        <div class="media-grid" id="media-grid"><div class="empty-state">Loading folder…</div></div>`;
      const editable = isInsideMedia(currentFolder);
      const actions = $('#media-folder-actions');
      if (editable) actions.innerHTML = `<button class="button button-secondary" id="new-media-folder">＋ Folder</button><button class="button button-primary" id="upload-media">＋ Upload images</button>`;
      const crumbItems = [{ label: 'img', path: ASSET_ROOT }, ...currentFolder.split('/').slice(2).map((part,index,parts)=>({ label: part, path: `${ASSET_ROOT}/${parts.slice(0,index+1).join('/')}` }))];
      $('#media-breadcrumbs').innerHTML = crumbItems.map((crumb,index) => `${index?'<span class="media-crumb-separator">/</span>':''}<button type="button" class="media-crumb ${index===crumbItems.length-1?'active':''}" data-media-nav="${escapeHTML(crumb.path)}">${escapeHTML(crumb.label)}</button>`).join('');
      $('#media-breadcrumbs').addEventListener('click', event => { const nav = event.target.closest('[data-media-nav]'); if (nav) { currentFolder = nav.dataset.mediaNav; render(); } });
      const [entries, corpus] = await Promise.all([listMediaEntries(state.root,currentFolder), mediaUsageCorpus()]);
      if (!$('#media-grid')) return;
      const folders = currentFolder === ASSET_ROOT ? rootFolders.map(name=>({kind:'folder',name,path:`${ASSET_ROOT}/${name}`,fixed:true})) : entries.filter(entry=>entry.kind==='folder');
      const files = entries.filter(entry=>entry.kind==='file').map(file=>({...file,usage:corpus.split(file.path).length-1}));
      const locked = isProtectedContentPath(currentFolder);
      const refresh = () => {
        const query = $('#media-search').value.trim().toLowerCase();
        const unused = $('#media-unused-only').checked;
        const visibleFolders = folders.filter(folder=>!query || folder.name.toLowerCase().includes(query) || folder.path.toLowerCase().includes(query));
        const visibleFiles = files.filter(file=>(!query || file.path.toLowerCase().includes(query)) && (!unused || file.usage===0));
        $('#media-summary').textContent = `${visibleFolders.length} folder${visibleFolders.length===1?'':'s'} · ${visibleFiles.length} image${visibleFiles.length===1?'':'s'} · ${files.filter(file=>file.usage>0).length} referenced · ${files.filter(file=>file.usage===0).length} unused${locked?' · Read only':''}`;
        const folderHTML = visibleFolders.map(folder=>`<button type="button" class="media-folder-card ${['post','model','community','slideshow'].includes(folder.name)?'is-protected':''}" data-media-nav="${escapeHTML(folder.path)}"><span class="media-folder-icon">▰</span><span class="media-folder-copy"><b>${escapeHTML(folder.name)}/</b><small>${folder.name==='post'?'Post covers · managed by Posts CMS':folder.name==='model'?'Product images · managed by Models CMS':folder.name==='community'?'Community gallery · managed by Homepage CMS':folder.name==='slideshow'?'Hero images · managed by Homepage CMS':folder.path===MEDIA_ROOT?'Editable uploads and general media':'Open folder'}</small></span><span class="media-folder-arrow">›</span></button>`).join('');
        const fileHTML = visibleFiles.map(file=>{
          const canEdit = isInsideMedia(file.path) && !locked;
          return `<article class="media-card"><div class="media-card-image"><img loading="lazy" src="${escapeHTML(mediaPreviewURL(file.path))}" alt="${escapeHTML(file.name)}"><span class="media-usage ${file.usage?'is-used':'is-unused'}">${file.usage?`${file.usage} ref${file.usage===1?'':'s'}`:'Unused'}</span></div><div class="media-card-info"><b title="${escapeHTML(file.name)}">${escapeHTML(file.name)}</b><small>${escapeHTML(file.path)}</small><small>${formatBytes(file.size)} · ${escapeHTML(file.type)}</small></div><div class="media-card-actions"><button class="button button-secondary button-small" data-media-insert="${escapeHTML(file.path)}">Copy path</button>${canEdit?`<button class="button button-quiet button-small" data-media-rename="${escapeHTML(file.path)}">Rename</button><button class="button button-quiet button-small media-delete" data-media-delete="${escapeHTML(file.path)}" ${file.usage?'disabled title="Update references before deleting"':''}>Delete</button>`:'<span class="media-readonly-note">Managed by CMS</span>'}</div></article>`;
        }).join('');
        $('#media-grid').innerHTML = folderHTML + fileHTML || `<div class="empty-state media-empty"><div class="empty-symbol">▧</div><b>This folder is empty</b><p>${editable?'Upload images or create a subfolder.':'There are no images in this folder.'}</p></div>`;
      };
      $('#media-search').addEventListener('input',refresh);
      $('#media-unused-only').addEventListener('change',refresh);
      $('#media-grid').addEventListener('click',async event=>{
        const nav=event.target.closest('[data-media-nav]');
        const copy=event.target.closest('[data-media-insert]');
        const rename=event.target.closest('[data-media-rename]');
        const del=event.target.closest('[data-media-delete]');
        if(nav){ currentFolder=nav.dataset.mediaNav; render(); return; }
        if(copy){ try{await navigator.clipboard.writeText(copy.dataset.mediaInsert);toast('Asset path copied.','success');}catch{toast(copy.dataset.mediaInsert);} }
        if(rename){
          const oldPath=rename.dataset.mediaRename;
          if(!isInsideMedia(oldPath)) return toast('Only files inside assets/img/media/ can be renamed.','error');
          const oldName=oldPath.split('/').pop(); const nextName=window.prompt('New filename (include extension):',oldName);
          if(!nextName||nextName===oldName)return;
          if(/[\\/]/.test(nextName)||!/^[\w .()-]+\.[a-z0-9]{2,5}$/i.test(nextName))return toast('Enter a filename with a valid extension, without folders.','error');
          try{const source=await readBlob(state.root,oldPath);const dir=await getDirectory(state.root,oldPath.split('/').slice(0,-1).join('/'));try{await dir.getFileHandle(nextName);return toast('A file with that name already exists.','error');}catch{}const newPath=`${oldPath.split('/').slice(0,-1).join('/')}/${nextName}`;await writeBlob(state.root,newPath,source);await replaceMediaReferences(oldPath,newPath);await deletePath(state.root,oldPath);await refreshProject();toast('Image renamed and content references updated.','success');render();}catch(error){toast(`Could not rename image: ${error.message}`,'error');}
        }
        if(del){
          const file=files.find(item=>item.path===del.dataset.mediaDelete);
          if(!file||file.usage||!isInsideMedia(file.path))return toast('Only unused images inside assets/img/media/ can be deleted.','error');
          if(!window.confirm(`Delete ${file.path}? This cannot be undone.`))return;
          try{await deletePath(state.root,file.path);toast('Image deleted.','success');render();}catch(error){toast(`Could not delete image: ${error.message}`,'error');}
        }
      });
      if(editable){
        $('#upload-media').addEventListener('click',()=>$('#media-file-input').click());
        $('#media-file-input').addEventListener('change',async event=>{
          const selected=[...(event.target.files||[])];if(!selected.length)return;let done=0;
          try{const dir=await getDirectory(state.root,currentFolder);for(const file of selected){if(!file.type.startsWith('image/')&&!/\.svg$/i.test(file.name))continue;const safeName=file.name.normalize('NFKD').replace(/[^a-zA-Z0-9._()-]+/g,'-').replace(/^-+|-+$/g,'');const ext=safeName.split('.').pop().toLowerCase();let finalName=safeName,counter=1;while(true){try{await dir.getFileHandle(finalName);finalName=`${safeName.replace(/\.[^.]+$/,'')}-${counter++}.${ext}`;}catch{break;}}const handle=await dir.getFileHandle(finalName,{create:true});const writable=await handle.createWritable();await writable.write(file);await writable.close();done++;}toast(`${done} image${done===1?'':'s'} uploaded to ${currentFolder}.`,'success');render();}
          catch(error){toast(`Upload failed: ${error.message}`,'error');}finally{event.target.value='';}
        });
        $('#new-media-folder').addEventListener('click',async()=>{const name=window.prompt('New folder name (letters, numbers, hyphens):');if(!name)return;if(!/^[a-z0-9][a-z0-9-]*$/i.test(name))return toast('Use letters, numbers and hyphens only.','error');try{await getDirectory(state.root,`${currentFolder}/${name}`,true);toast('Folder created.','success');render();}catch(error){toast(`Could not create folder: ${error.message}`,'error');}});
      }
      refresh();
    };
    await render();
  }

  function formatBytes(bytes) {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024*1024) return `${(bytes/1024).toFixed(1)} KB`;
    return `${(bytes/1024/1024).toFixed(1)} MB`;
  }

  async function openMediaPicker(onSelect) {
    let dialog = $('#markdown-media-picker');
    if (dialog) dialog.remove();
    dialog = document.createElement('dialog'); dialog.id = 'markdown-media-picker'; dialog.className = 'media-picker-dialog';
    dialog.innerHTML = `<div class="media-picker-head"><div><h2>Insert from Media Library</h2><p>Browse all images under assets/img/ or search across every image folder.</p></div><button class="icon-button" type="button" data-picker-close aria-label="Close">×</button></div><input class="text-field" type="search" id="media-picker-search" placeholder="Search all images…"><div class="media-picker-breadcrumbs" id="media-picker-breadcrumbs"></div><div class="media-picker-grid" id="media-picker-grid"><div class="empty-state">Loading Media Library…</div></div>`;
    document.body.append(dialog);
    try {
      const allFiles = await scanMediaFiles(state.root, ASSET_ROOT);
      let currentFolder = ASSET_ROOT;
      const grid = $('#media-picker-grid', dialog);
      const breadcrumbs = $('#media-picker-breadcrumbs', dialog);
      const search = $('#media-picker-search', dialog);
      const render = async () => {
        const query = search.value.toLowerCase().trim();
        if (query) {
          breadcrumbs.innerHTML = `<span class="media-picker-search-label">Search results across assets/img/</span>`;
          const matches = allFiles.filter(file => file.path.toLowerCase().includes(query));
          grid.innerHTML = matches.length ? matches.map(file => `<button class="media-picker-item" type="button" data-picker-select="${escapeHTML(file.path)}"><img loading="lazy" src="${escapeHTML(mediaPreviewURL(file.path))}" alt=""><span>${escapeHTML(file.name)}</span><small>${escapeHTML(file.path)}</small></button>`).join('') : '<div class="empty-state">No matching images.</div>';
          return;
        }
        // Build breadcrumbs relative to the image asset root. This exposes
        // protected CMS-managed folders as well as editable media/.
        const rootParts = ASSET_ROOT.split('/');
        const folderParts = currentFolder.split('/');
        const parts = folderParts.slice(rootParts.length);
        const crumbs = [{label:'img',path:ASSET_ROOT}, ...parts.map((part,index)=>({
          label:part,
          path:[...rootParts,...parts.slice(0,index+1)].join('/')
        }))];
        breadcrumbs.innerHTML = crumbs.map((crumb,index)=>`${index?'<span>/</span>':''}<button type="button" class="media-crumb ${index===crumbs.length-1?'active':''}" data-picker-nav="${escapeHTML(crumb.path)}">${escapeHTML(crumb.label)}</button>`).join('');
        const entries = await listMediaEntries(state.root,currentFolder);
        const folders = entries.filter(entry=>entry.kind==='folder');
        const files = entries.filter(entry=>entry.kind==='file');
        const folderHTML = folders.map(folder=>`<button class="media-picker-folder" type="button" data-picker-nav="${escapeHTML(folder.path)}"><span>▰</span><b>${escapeHTML(folder.name)}/</b><small>Open folder</small></button>`).join('');
        const fileHTML = files.map(file=>`<button class="media-picker-item" type="button" data-picker-select="${escapeHTML(file.path)}"><img loading="lazy" src="${escapeHTML(mediaPreviewURL(file.path))}" alt=""><span>${escapeHTML(file.name)}</span><small>${escapeHTML(file.path)}</small></button>`).join('');
        grid.innerHTML = folderHTML + fileHTML || '<div class="empty-state">This folder contains no images.</div>';
      };
      search.addEventListener('input',()=>{render().catch(error=>toast(`Could not browse Media Library: ${error.message}`,'error'));});
      breadcrumbs.addEventListener('click',event=>{const nav=event.target.closest('[data-picker-nav]');if(nav){currentFolder=nav.dataset.pickerNav;search.value='';render().catch(error=>toast(`Could not browse Media Library: ${error.message}`,'error'));}});
      grid.addEventListener('click',event=>{
        const nav=event.target.closest('[data-picker-nav]');
        const select=event.target.closest('[data-picker-select]');
        if(nav){currentFolder=nav.dataset.pickerNav;render().catch(error=>toast(`Could not browse Media Library: ${error.message}`,'error'));return;}
        if(select){onSelect(select.dataset.pickerSelect);dialog.close();}
      });
      dialog.addEventListener('click',event=>{if(event.target.closest('[data-picker-close]'))dialog.close();});
      dialog.addEventListener('close',()=>dialog.remove());
      await render(); dialog.showModal();
    } catch (error) { dialog.remove(); toast(`Could not open Media Library: ${error.message}`, 'error'); }
  }

  // ---------------------------------------------------------------------------
  // Website Settings: site-wide configuration stored in the existing site.json.
  // ---------------------------------------------------------------------------
  function settingsTextField(label, key, value, placeholder = '', type = 'text', note = '') {
    return `<div class="field-group"><label for="setting-${key}">${label}</label><input id="setting-${key}" class="text-field" data-setting="${key}" type="${type}" value="${escapeHTML(value || '')}" placeholder="${escapeHTML(placeholder)}">${note ? `<small class="field-help">${note}</small>` : ''}</div>`;
  }

  function settingsTextArea(label, key, value, placeholder = '', rows = 3, note = '') {
    return `<div class="field-group"><label for="setting-${key}">${label}</label><textarea id="setting-${key}" class="text-field" data-setting="${key}" rows="${rows}" placeholder="${escapeHTML(placeholder)}">${escapeHTML(value || '')}</textarea>${note ? `<small class="field-help">${note}</small>` : ''}</div>`;
  }

  function settingsImageField(label, key, value, note = '') {
    return `<div class="settings-image-field"><div class="field-group"><label for="setting-${key}">${label}</label><input id="setting-${key}" class="text-field mono-field" data-setting="${key}" value="${escapeHTML(value || '')}" placeholder="assets/img/media/..." readonly></div><button type="button" class="button button-secondary button-small" data-settings-pick="${key}">Choose image</button>${note ? `<small class="field-help">${note}</small>` : ''}</div>`;
  }

  function settingsNavRow(item = {}) {
    const icon = item.icon || 'article';
    return `<article class="home-overview-card home-overview-row settings-repeat-row settings-nav-row settings-nav-card"><div class="home-overview-copy settings-nav-fields"><div class="field-grid two-col"><div class="field-group"><label>Navigation label</label><input class="text-field settings-nav-label" value="${escapeHTML(item.label || '')}" placeholder="e.g. Downloads"></div><div class="field-group"><label>Destination URL</label><input class="text-field settings-nav-url mono-field" value="${escapeHTML(item.url || '')}" placeholder="/post/"></div></div><div class="field-grid two-col"><div class="field-group"><label>Short description</label><input class="text-field settings-nav-description" value="${escapeHTML(item.description || '')}" placeholder="News, releases and project updates"></div><div class="field-group"><label>Menu icon</label><input type="hidden" class="settings-nav-icon" value="${escapeHTML(icon)}">${homeIconButton(icon)}</div></div><label class="settings-inline-check"><input type="checkbox" class="settings-nav-external" ${item.external ? 'checked' : ''}> Open in new tab</label></div><div class="home-overview-actions settings-nav-actions"><button type="button" class="button button-quiet button-small" data-settings-up title="Move up">↑</button><button type="button" class="button button-quiet button-small" data-settings-down title="Move down">↓</button><button type="button" class="button button-quiet button-small" data-settings-remove title="Remove">×</button></div></article>`;
  }

  function settingsFooterLinkRow(item = {}) {
    return `<div class="settings-repeat-row settings-footer-link-row"><div class="field-grid two-col"><div class="field-group"><label>Label</label><input class="text-field settings-footer-label" value="${escapeHTML(item.label || '')}" placeholder="e.g. Privacy Policy"></div><div class="field-group"><label>URL</label><input class="text-field settings-footer-url" value="${escapeHTML(item.url || '')}" placeholder="/privacy.html"></div></div><div class="settings-row-actions"><button type="button" class="button button-quiet button-small" data-settings-up title="Move up">↑</button><button type="button" class="button button-quiet button-small" data-settings-down title="Move down">↓</button><button type="button" class="button button-quiet button-small" data-settings-remove title="Remove">×</button></div></div>`;
  }

  function renderSettings() {
    const current = state.data.site || {};
    const site = current.site || current;
    const branding = site.branding || {};
    const seo = site.seo || {};
    const navigation = Array.isArray(site.navigation) ? site.navigation : [];
    const footer = site.footer || {};
    const contact = site.contact || {};
    const advanced = site.advanced || {};
    page.innerHTML = `
      <div class="page-heading"><div><div class="eyebrow">SITE CONFIGURATION</div><h1>Settings</h1><p>Manage website-wide identity, branding, SEO, navigation, footer and integrations. Settings are saved in the existing site.json file.</p></div><button class="button button-primary" id="save-settings">Save settings</button></div>
      <nav class="homepage-tabs settings-tabs" aria-label="Website settings sections">
        <button type="button" class="home-tab active" data-settings-tab="general">General</button>
        <button type="button" class="home-tab" data-settings-tab="branding">Branding</button>
        <button type="button" class="home-tab" data-settings-tab="seo">SEO</button>
        <button type="button" class="home-tab" data-settings-tab="navigation">Explore Menu</button>
        <button type="button" class="home-tab" data-settings-tab="footer">Footer</button>
        <button type="button" class="home-tab" data-settings-tab="contact">Contact & Social</button>
        <button type="button" class="home-tab" data-settings-tab="advanced">Advanced</button>
      </nav>
      <div class="settings-layout">
        <section class="panel editor-fields settings-tab-panel" data-settings-panel="general">
          <div class="panel-header"><div><h2 class="panel-title">Website identity</h2><div class="panel-subtitle">The primary identity used across the public website.</div></div></div>
          <div class="field-grid two-col">${settingsTextField('Website name','name',site.name,'piBrick')}${settingsTextField('Tagline','tagline',site.tagline,'Open hardware. Pocket-sized Linux.')}</div>
          ${settingsTextArea('Website description','description',site.description,'Short description of your website',3,'Used as the default site description when a page does not provide its own SEO description.')}
          <div class="field-grid two-col">${settingsTextField('Website URL','domain',site.domain,'https://example.com','url')}${settingsTextField('Content author','author',site.author,'Author or organization')}</div>
          <div class="field-grid two-col"><div class="field-group"><label for="setting-accent">Brand accent color</label><div class="settings-color-field"><input id="setting-accent" data-setting="accent" type="color" value="${escapeHTML(site.accent || '#f36b21')}"><span>Used as the website's primary accent color.</span></div></div><div class="field-group"><label for="setting-language">Default language</label><input id="setting-language" class="text-field" data-setting="language" value="${escapeHTML(site.language || 'en')}" placeholder="en"></div></div>
        </section>
        <section class="panel editor-fields settings-tab-panel" data-settings-panel="branding" hidden>
          <div class="panel-header"><div><h2 class="panel-title">Brand assets</h2><div class="panel-subtitle">Choose shared images from assets/img/. These paths are stored in site.json.</div></div></div>
          ${settingsImageField('Website logo','branding.logo',branding.logo,'Recommended: SVG or transparent PNG.')}
          ${settingsImageField('Favicon','branding.favicon',branding.favicon,'Use a square icon image. The generator can produce browser-specific favicon formats later.')}
          ${settingsImageField('Default social sharing image','branding.ogImage',branding.ogImage,'Fallback Open Graph image when a page does not define its own image.')}
        </section>
        <section class="panel editor-fields settings-tab-panel" data-settings-panel="seo" hidden>
          <div class="panel-header"><div><h2 class="panel-title">Search and social defaults</h2><div class="panel-subtitle">Fallback metadata for pages without their own SEO fields.</div></div></div>
          ${settingsTextField('Default title','seo.title',seo.title || site.name,'Website title')}
          ${settingsTextArea('Default meta description','seo.description',seo.description || site.description,'Default search engine description',3)}
          ${settingsTextField('Social sharing title','seo.ogTitle',seo.ogTitle,'Optional Open Graph title')}
          ${settingsTextArea('Social sharing description','seo.ogDescription',seo.ogDescription,'Optional Open Graph description',2)}
          ${settingsTextField('Social username','seo.twitterHandle',seo.twitterHandle,'@pibrick')}
          ${settingsTextField('Google site verification','seo.googleSiteVerification',seo.googleSiteVerification,'Verification token')}
          <p class="field-help">Page-specific SEO settings in Posts and Static Pages take precedence over these defaults.</p>
        </section>
        <section class="panel editor-fields settings-tab-panel" data-settings-panel="navigation" hidden>
          <div class="panel-header"><div><h2 class="panel-title">Explore menu items</h2><div class="panel-subtitle">Manage links shown in the public Explore dropdown. Each item supports a short description and Material Symbols icon.</div></div><button type="button" class="button button-secondary button-small" id="add-settings-nav">＋ Add link</button></div>
          <div id="settings-navigation-list" class="settings-repeat-list settings-navigation-cards">${navigation.map(settingsNavRow).join('') || '<div class="home-overview-empty">No navigation links configured yet. Add a link to get started.</div>'}</div>
          <p class="field-help">These links populate the Explore dropdown. Add a concise description and choose an icon; use the arrows to change their order.</p>
        </section>
        <section class="panel editor-fields settings-tab-panel" data-settings-panel="footer" hidden>
          <div class="panel-header"><div><h2 class="panel-title">Footer content</h2><div class="panel-subtitle">Set the copyright line and optional footer message.</div></div></div>
          ${settingsTextField('Copyright text','footer.copyright',footer.copyright || `© ${new Date().getFullYear()} ${site.name || 'piBrick'}`,'© 2026 piBrick')}
          ${settingsTextArea('Footer description','footer.description',footer.description,'Short message displayed in the website footer.',3)}
          <div class="panel-header settings-subheader"><div><h3 class="panel-title">Footer links</h3><div class="panel-subtitle">Optional links displayed in the footer.</div></div><button type="button" class="button button-secondary button-small" id="add-settings-footer-link">＋ Add link</button></div>
          <div id="settings-footer-links" class="settings-repeat-list">${(Array.isArray(footer.links) ? footer.links : []).map(settingsFooterLinkRow).join('') || '<div class="empty-state">No footer links configured.</div>'}</div>
        </section>
        <section class="panel editor-fields settings-tab-panel" data-settings-panel="contact" hidden>
          <div class="panel-header"><div><h2 class="panel-title">Contact information</h2><div class="panel-subtitle">Public contact and community destinations.</div></div></div>
          ${settingsTextField('Contact email','contact.email',contact.email,'support@example.com','email')}
          <div class="field-grid two-col">${settingsTextField('Discord invite URL','contact.discord',contact.discord,'https://discord.gg/...','url')}${settingsTextField('GitHub URL','contact.github',contact.github,'https://github.com/...','url')}</div>
          <div class="field-grid two-col">${settingsTextField('Wiki / documentation URL','contact.documentation',contact.documentation,'https://wiki.example.com','url')}${settingsTextField('Store URL','contact.store',contact.store,'https://...','url')}</div>
          ${settingsTextField('Other contact URL','contact.website',contact.website,'https://...','url')}
          <div class="field-grid two-col">${settingsTextField('Instagram username','contact.instagram',contact.instagram,'@amarullz')}${settingsTextField('YouTube channel','contact.youtube',contact.youtube,'@amarullz')}</div>
        </section>
        <section class="panel editor-fields settings-tab-panel" data-settings-panel="advanced" hidden>
          <div class="panel-header"><div><h2 class="panel-title">Integrations and defaults</h2><div class="panel-subtitle">Optional identifiers used by the future website generator.</div></div></div>
          ${settingsTextField('Google Analytics measurement ID','advanced.googleAnalyticsId',advanced.googleAnalyticsId,'G-XXXXXXXXXX')}
          ${settingsTextField('Plausible domain','advanced.plausibleDomain',advanced.plausibleDomain,'example.com')}
          ${settingsTextField('Default timezone','advanced.timezone',advanced.timezone || 'Asia/Jakarta','Asia/Jakarta')}
          ${settingsTextField('Disqus shortname','advanced.disqusShortname',advanced.disqusShortname,'your-disqus-shortname','text','Optional. Enter the shortname from Disqus Admin → Settings → General. Leave blank to disable comments.')}
          <div class="field-group"><label>Search engine indexing</label><label class="toggle-field"><input type="checkbox" id="setting-advanced-allowIndexing" data-setting="advanced.allowIndexing" ${advanced.allowIndexing === false ? '' : 'checked'}><span class="toggle-ui"></span><span><b>Allow search engine indexing</b><small>When disabled, the generator should emit noindex metadata for public pages.</small></span></label></div>
          <div class="notice notice-info"><b>Safe by default</b><br>Custom JavaScript and raw HTML injection are intentionally not exposed here. Add integrations through supported generator features.</div>
        </section>
      </div>
      <div class="homepage-savebar"><span>Settings are saved to <code>.cms/data/site.json</code>. Existing homepage content is preserved.</span><button class="button button-primary" id="save-settings-bottom">Save settings</button></div>
      <dialog class="home-icon-dialog" id="home-icon-dialog"><div class="home-icon-dialog-head"><div><h2>Select navigation icon</h2><p>Choose a Material Symbols icon or a brand icon.</p></div><button type="button" class="button button-quiet" id="home-icon-close" aria-label="Close">×</button></div><input class="text-field home-icon-search" id="home-icon-search" type="search" placeholder="Search icons…"><div class="home-icon-options" id="home-icon-options"></div></dialog>`;

    const tabs = [...page.querySelectorAll('[data-settings-tab]')];
    const panels = [...page.querySelectorAll('[data-settings-panel]')];
    const activate = id => { tabs.forEach(tab => tab.classList.toggle('active', tab.dataset.settingsTab === id)); panels.forEach(panel => panel.hidden = panel.dataset.settingsPanel !== id); };
    tabs.forEach(tab => tab.addEventListener('click', () => activate(tab.dataset.settingsTab)));
    activate('general');

    page.querySelectorAll('[data-settings-pick]').forEach(button => button.addEventListener('click', () => {
      const key = button.dataset.settingsPick;
      openMediaPicker(path => { const input = $(`[data-setting="${key}"]`, page); if (input) input.value = path; });
    }));
    $('#add-settings-nav').addEventListener('click', () => {
      const list = $('#settings-navigation-list'); list.querySelector('.home-overview-empty')?.remove(); list.insertAdjacentHTML('beforeend', settingsNavRow({label:'',url:'',description:'',icon:'article'}));
    });
    $('#add-settings-footer-link').addEventListener('click', () => {
      const list = $('#settings-footer-links'); list.querySelector('.empty-state')?.remove(); list.insertAdjacentHTML('beforeend', settingsFooterLinkRow({label:'',url:''}));
    });
    $('#home-icon-search').addEventListener('input', renderHomeIconOptions);
    $('#home-icon-options').addEventListener('click', chooseHomeIcon);
    $('#home-icon-close').addEventListener('click', () => $('#home-icon-dialog').close());
    page.removeEventListener('click', handleSettingsRepeatActions);
    page.addEventListener('click', handleSettingsRepeatActions);
    $('#save-settings').addEventListener('click', saveSettings);
    $('#save-settings-bottom').addEventListener('click', saveSettings);
  }

  function handleSettingsRepeatActions(event) {
    const iconButton = event.target.closest('[data-home-icon-select]');
    if (iconButton && iconButton.closest('.settings-nav-row')) {
      activeHomeIconRow = iconButton.closest('.settings-nav-row');
      const search = $('#home-icon-search');
      const dialog = $('#home-icon-dialog');
      if (!search || !dialog) return;
      search.value = '';
      renderHomeIconOptions();
      if (!dialog.open) dialog.showModal();
      search.focus();
      return;
    }
    const button = event.target.closest('[data-settings-up],[data-settings-down],[data-settings-remove]');
    if (!button) return;
    const row = button.closest('.settings-repeat-row');
    if (!row) return;
    if (button.hasAttribute('data-settings-remove')) { row.remove(); return; }
    if (button.hasAttribute('data-settings-up') && row.previousElementSibling) row.parentNode.insertBefore(row, row.previousElementSibling);
    if (button.hasAttribute('data-settings-down') && row.nextElementSibling) row.parentNode.insertBefore(row.nextElementSibling, row);
  }

  function readSetting(key) {
    const input = $(`[data-setting="${key}"]`, page);
    if (!input) return '';
    if (input.type === 'checkbox') return input.checked;
    return input.value.trim();
  }

  function validOptionalURL(value, label) {
    if (!value) return;
    if (value.startsWith('/')) return;
    let parsed;
    try { parsed = new URL(value); } catch { throw new Error(`${label} must be a valid relative path or absolute URL.`); }
    if (!['http:', 'https:'].includes(parsed.protocol)) throw new Error(`${label} must use HTTP or HTTPS.`);
  }

  async function saveSettings() {
    if (state.busy) return;
    const buttons = [...page.querySelectorAll('#save-settings,#save-settings-bottom')];
    state.busy = true; buttons.forEach(button => { button.disabled = true; button.textContent = 'Saving…'; });
    try {
      const current = state.data.site || {};
      const site = { ...(current.site || current) };
      const get = key => readSetting(key);
      site.name = get('name'); site.tagline = get('tagline'); site.description = get('description');
      site.domain = get('domain'); site.author = get('author'); site.accent = get('accent'); site.language = get('language') || 'en';
      if (!site.name) throw new Error('Website name is required.');
      if (!site.domain) throw new Error('Website URL is required.');
      validOptionalURL(site.domain, 'Website URL');
      site.branding = { ...(site.branding || {}), logo:get('branding.logo'), favicon:get('branding.favicon'), ogImage:get('branding.ogImage') };
      site.seo = { ...(site.seo || {}), title:get('seo.title'), description:get('seo.description'), ogTitle:get('seo.ogTitle'), ogDescription:get('seo.ogDescription'), twitterHandle:get('seo.twitterHandle'), googleSiteVerification:get('seo.googleSiteVerification') };
      site.navigation = [...page.querySelectorAll('.settings-nav-row')].map(row => ({ label:row.querySelector('.settings-nav-label').value.trim(), url:row.querySelector('.settings-nav-url').value.trim(), description:row.querySelector('.settings-nav-description').value.trim(), icon:row.querySelector('.settings-nav-icon').value, external:row.querySelector('.settings-nav-external').checked })).filter(item => item.label || item.url);
      for (const item of site.navigation) { if (!item.label || !item.url) throw new Error('Every navigation link needs both a label and URL.'); validOptionalURL(item.url, `Navigation link "${item.label}"`); }
      const footerLinks = [...page.querySelectorAll('.settings-footer-link-row')].map(row => ({ label:row.querySelector('.settings-footer-label').value.trim(), url:row.querySelector('.settings-footer-url').value.trim() })).filter(item => item.label || item.url);
      for (const item of footerLinks) { if (!item.label || !item.url) throw new Error('Every footer link needs both a label and URL.'); validOptionalURL(item.url, `Footer link "${item.label}"`); }
      site.footer = { ...(site.footer || {}), copyright:get('footer.copyright'), description:get('footer.description'), links:footerLinks };
      const email = get('contact.email'); if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error('Contact email is not valid.');
      const contact = { email, discord:get('contact.discord'), github:get('contact.github'), documentation:get('contact.documentation'), store:get('contact.store'), website:get('contact.website'), instagram:get('contact.instagram'), youtube:get('contact.youtube') };
      for (const [key,value] of Object.entries(contact)) if (['discord','github','documentation','store','website'].includes(key)) validOptionalURL(value, `Contact ${key}`);
      site.contact = { ...(site.contact || {}), ...contact };
      const disqusShortname = String(get('advanced.disqusShortname') || '').trim();
      if (disqusShortname && !/^[a-z0-9-]+$/i.test(disqusShortname)) throw new Error('Disqus shortname can contain only letters, numbers and hyphens.');
      site.advanced = { ...(site.advanced || {}), googleAnalyticsId:get('advanced.googleAnalyticsId'), plausibleDomain:get('advanced.plausibleDomain'), timezone:get('advanced.timezone') || 'Asia/Jakarta', allowIndexing:get('advanced.allowIndexing'), disqusShortname };
      const next = { ...current, site };
      await writeText(state.root,'.cms/data/site.json',JSON.stringify(next,null,2)+'\n');
      state.data.site = next;
      toast('Website settings saved successfully.','success');
      renderSettings();
    } catch (error) { toast(`Could not save settings: ${error.message}`,'error'); }
    finally { state.busy = false; buttons.forEach(button => { if (button.isConnected) { button.disabled = false; button.textContent = 'Save settings'; } }); }
  }


  // ---------------------------------------------------------------------------
  // Static website generator. The design/runtime is pre-created in /www and
  // never written by this generator. Only content HTML pages are generated.
  // ---------------------------------------------------------------------------
  function generatorPanel(title, subtitle, body) {
    return `<section class="panel generator-panel"><div class="panel-header"><div><h2 class="panel-title">${title}</h2><div class="panel-subtitle">${subtitle}</div></div></div>${body}</section>`;
  }
  // Full-page previews are rendered from the same templates as the generator,
  // but use current unsaved editor values. Workspace images and CSS are embedded
  // into the preview document so it works from a local CMS file:// session.
  function previewWindow(){const w=window.open('about:blank','_blank');if(!w)toast('Allow pop-ups to open the page preview.','error');return w;}
  function blobDataURL(blob){return new Promise((resolve,reject)=>{const r=new FileReader();r.onload=()=>resolve(r.result);r.onerror=()=>reject(r.error);r.readAsDataURL(blob);});}
  function previewFooterHTML(data){
    const f=data?.footer||{},site=data?.site||{};const groups=(f.groups||[]).map(g=>{const links=String(g.title||'').toLowerCase()==='explore'?(data.exploreMenu||[]):(g.links||[]);return `<div><span class="footer-title">${genEsc(g.title)}</span>${links.map(x=>`<a href="${genEsc(x.url)}">${genEsc(x.label)}</a>`).join('')}</div>`}).join('');const legal=(f.legal||[]).map(x=>`<a href="${genEsc(x.url)}">${genEsc(x.label)}</a>`).join(' · ');return `<div class="container footer-grid"><div class="footer-brand-block"><a href="/"><img class="footer-logo" src="/www/img/pibrick-logo.svg" alt="${genEsc(site.name||'piBrick')}"></a><p>${genEsc(f.description||site.tagline||'')}</p></div>${groups}</div><div class="container footer-bottom"><span>${genEsc(f.copyright||`© ${new Date().getFullYear()} ${site.name||'piBrick'}`)}${legal?' · '+legal:''}</span></div>`;
  }
  async function presentPreview(win,html,data){
    if(!win)return;
    try{
      const css=await readText(state.root,'www/web.css');
      html=html.replace(/<link[^>]+href=["']\/www\/web\.css["'][^>]*>/i,`<style>${css.replace(/<\/style/gi,'<\\/style')}</style>`);
      html=html.replace(/<script\b[\s\S]*?<\/script>/gi,'');
      const exploreHTML=(data?.exploreMenu||[]).map(i=>`<a href="${genEsc(i.url)}"><span class="material-symbols-rounded">${genEsc(i.icon||'article')}</span><span><b>${genEsc(i.label)}</b>${i.description?`<small>${genEsc(i.description)}</small>`:''}</span></a>`).join('');html=html.replace('<div class="nav-dropdown-menu" id="exploreMenuItems"></div>',`<div class="nav-dropdown-menu" id="exploreMenuItems">${exploreHTML}</div>`);
      html=html.replace('<div id="footerDataMount"></div>',previewFooterHTML(data));
      html=html.replace(/<iframe\b([^>]*src=["']\/3d\/[^"']*["'][^>]*)>[\s\S]*?<\/iframe>/gi,'<div style="height:420px;border-radius:24px;background:#111;color:#fff;display:grid;place-items:center;margin:24px 0">3D viewer is available on the published website.</div>');
      const paths=[...new Set([...html.matchAll(/(?:src|data-src)=["']\/?((?:assets\/(?:img|files)|www\/img)\/[A-Za-z0-9_./%-]+)["']/g)].map(m=>m[1]))];
      for(const path of paths){try{const data=await blobDataURL(await readBlob(state.root,path));for(const value of [`/${path}`,path])html=html.split(`="${value}"`).join(`="${data}"`).split(`='${value}'`).join(`='${data}'`)}catch{}}
      html=html.replace(/<base[^>]*>/i,'');
      win.document.open();win.document.write(html);win.document.close();
    }catch(e){win.close();toast(`Could not build preview: ${e.message}`,'error');}
  }
  async function previewData(){const templateSite=await generatorReadJSON('.cms/templates/theme/data/site.json');const built=generatorBuildPublicData(state.data,templateSite);const models=state.data.models||[];const products={label:'Products',items:[...models.map(m=>({label:m.name,description:m.summary||'',url:`/model/${m.id}/`,icon:'devices'})),{label:'All models',description:'Explore the piBrick family',url:'/model/',icon:'view_module'}]};const explore={label:'Explore',items:(built.exploreMenu||[]).map(x=>({...x}))};const support=templateSite.navigation?.groups?.find(g=>g.label==='Support')||{label:'Support',items:[]};built.navigation={...(templateSite.navigation||{}),groups:[products,explore,support]};built.models=models;built.posts=state.data.posts||[];built.downloads=(state.data.downloads||[]).filter(d=>d.status==='published');return built;}
  async function previewPostFromEditor(existing,pendingCover){
    const win=previewWindow();if(!win)return;
    try{
      const slug=slugify($('#post-slug').value)||'preview-post';const record={slug,title:$('#post-title').value||'Untitled post',date:$('#post-date').value,category:$('#post-category').value,excerpt:$('#post-excerpt').value,seoTitle:$('#post-seo-title').value,seoDescription:$('#post-seo-description').value,socialImage:$('#post-social-image').value,published:$('#post-published').checked,allowComments:$('#post-allow-comments').checked};
      const data=await previewData(),site=data.site||{};let html=await readText(state.root,'.cms/templates/theme/article.html');html=generatorChrome(html,data,'article');
      html=generatorReplaceId(html,'articleHeader',`<div class="article-head"><div class="date">${genEsc(record.category||'post')} · ${genDate(record.date)}</div><h1>${genEsc(record.title)}</h1><p>${genEsc(record.excerpt)}</p><img class="article-cover" src="/assets/img/post/${genEsc(slug)}.jpg" alt="${genEsc(record.title)}"></div>`);
      html=generatorReplaceId(html,'articleContent',renderMarkdownPreview($('#post-markdown').value));html=generatorReplaceId(html,'postComments','');html=generatorSEO(html,data,{title:record.seoTitle||`${record.title} — ${site.name||'piBrick'}`,description:record.seoDescription||record.excerpt||site.description,path:`/post/${slug}.html`,image:record.socialImage||`/assets/img/post/${slug}.jpg`,imageAlt:record.title,type:'article'});
      if(pendingCover instanceof Blob){const cover=await blobDataURL(pendingCover);html=html.replace(`/assets/img/post/${slug}.jpg`,cover)}
      await presentPreview(win,html,data);
    }catch(e){win.close();toast(`Post preview failed: ${e.message}`,'error')}
  }
  async function previewPageFromEditor(existing){
    const win=previewWindow();if(!win)return;
    try{const data=await previewData();const slug=slugify($('#page-slug').value)||'preview-page';const item={slug,title:$('#page-title').value||'Untitled page',description:$('#page-description').value,seoTitle:$('#page-seo-title').value,seoDescription:$('#page-seo-description').value,canonicalUrl:'',socialImage:$('#page-social-image').value};const html=generatorStaticShell(item.title,renderMarkdownPreview($('#page-markdown').value),data,item);await presentPreview(win,html,data)}catch(e){win.close();toast(`Page preview failed: ${e.message}`,'error')}
  }
  async function previewModelFromEditor(existing,pendingImages){
    const win=previewWindow();if(!win)return;
    try{
      const id=slugify($('#model-id').value)||'preview-model',name=$('#model-name').value||'piBrick Model';let buy={};try{buy=JSON.parse($('#model-buy').value||'{}')}catch{throw new Error('Buy options JSON must be valid before previewing.')}
      const model={...(existing||{}),id,name,shortName:$('#model-short-name').value||name,status:$('#model-status').value,eyebrow:$('#model-eyebrow').value,summary:$('#model-summary').value,highlights:[...page.querySelectorAll('.highlight-value')].map(x=>x.value.trim()).filter(Boolean),specs:[...page.querySelectorAll('.spec-row')].map(r=>[r.querySelector('.spec-label').value.trim(),r.querySelector('.spec-value').value.trim()]).filter(r=>r[0]&&r[1]),buy,gallery:[...page.querySelectorAll('.gallery-row')].map(r=>({src:r.dataset.src,alt:r.querySelector('.gallery-alt').value,label:r.querySelector('.gallery-label').value})),videos:[...page.querySelectorAll('.video-row')].map(r=>({url:r.dataset.url,title:r.querySelector('.video-title').value,description:r.querySelector('.video-description').value,thumbnail:r.dataset.thumbnail})),faq:[...page.querySelectorAll('.faq-row')].map(r=>({question:r.querySelector('.faq-question').value,answer:r.querySelector('.faq-answer').value})).filter(x=>x.question&&x.answer)};
      for(const key of ['hero','cardImage','specsImage']){if(pendingImages[key]){model[key]=`assets/img/model/${id}/${key==='hero'?'hero':key==='cardImage'?'card':'specs'}.jpg`}}
      const data=await previewData(),downloads=(state.data.downloads||[]).filter(d=>d.status==='published');const body=renderMarkdownPreview($('#model-markdown').value);let html=await readText(state.root,'.cms/templates/theme/model.html');html=generatorChrome(html,data,'model',id);html=html.replace('<main id="modelPage"></main>',`<main id="modelPage">${generatorModelHTML(model,body,downloads)}</main>`);html=generatorSEO(html,data,{title:`${name} — ${data.site?.name||'piBrick'}`,description:model.summary||data.site?.description,path:`/model/${id}/`,image:model.hero,imageAlt:name});html=html.replace(/href="#([^\"]+)"/g,(_,a)=>`href="/model/${encodeURIComponent(id)}/#${a}"`);
      for(const key of ['hero','cardImage','specsImage'])if(pendingImages[key]){const dataURL=await blobDataURL(pendingImages[key]);html=html.replace(new RegExp('/'+model[key].replace(/[.*+?^${}()|[\]\\]/g,'\\$&'),'g'),dataURL)}
      for(const pending of (pendingImages.gallery||[])){const dataURL=await blobDataURL(pending.blob);html=html.split(pending.path).join(dataURL)}
      await presentPreview(win,html,data);
    }catch(e){win.close();toast(`Model preview failed: ${e.message}`,'error')}
  }

  // Backup scope is intentionally limited to editable CMS source and managed
  // assets. Templates, app code, www runtime, generated HTML and 3D viewer files
  // are never overwritten by a restore operation.
  const BACKUP_ROOTS=['.cms/data','assets/img','assets/files'];
  async function collectBackupFiles(dir,prefix,out){for await(const [name,handle] of dir.entries()){const path=`${prefix}/${name}`;if(handle.kind==='directory')await collectBackupFiles(handle,path,out);else{const file=await handle.getFile();out.push({path,size:file.size,type:file.type||'application/octet-stream',data:await blobDataURL(file)});}}}
  async function createCMSBackup(){
    const button=$('#cms-backup-create');button.disabled=true;button.textContent='Preparing…';
    try{const files=[];for(const path of BACKUP_ROOTS){try{const dir=await getDirectory(state.root,path);await collectBackupFiles(dir,path,files)}catch(e){if(e.name!=='NotFoundError')throw e}}
      const backup={format:'pibrick-cms-backup',version:1,createdAt:new Date().toISOString(),sourceVersion:'0.10.0',scope:BACKUP_ROOTS,files};const blob=new Blob([JSON.stringify(backup)],{type:'application/json'});const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download=`pibrick-cms-backup-${todayISO()}.json`;a.click();setTimeout(()=>URL.revokeObjectURL(url),30000);$('#cms-backup-status').textContent=`Backup created: ${files.length} files · ${formatBytes(blob.size)}. Keep this file somewhere safe.`;toast('CMS backup created.','success');
    }catch(e){toast(`Backup failed: ${e.message}`,'error')}finally{button.disabled=false;button.textContent='Create backup'}
  }
  async function restoreCMSBackup(file){
    const button=$('#cms-backup-restore');button.disabled=true;button.textContent='Validating…';
    try{
      if(file.size>300*1024*1024)throw new Error('Backup exceeds the 300 MB safety limit.');const backup=JSON.parse(await file.text());if(backup.format!=='pibrick-cms-backup'||backup.version!==1||!Array.isArray(backup.files))throw new Error('This is not a supported piBrick CMS backup.');
      const allowed=p=>BACKUP_ROOTS.some(root=>p===root||p.startsWith(root+'/'));const seen=new Set();for(const item of backup.files){if(!item||typeof item.path!=='string'||!allowed(item.path)||item.path.split('/').some(part=>!part||part==='.'||part==='..')||seen.has(item.path)||typeof item.data!=='string'||!/^data:[^;]+;base64,/.test(item.data))throw new Error(`Invalid or unsafe backup entry: ${item?.path||'(unknown)'}`);seen.add(item.path)}
      for(const required of ['.cms/data/site.json','.cms/data/posts.json','.cms/data/models.json','.cms/data/pages.json','.cms/data/downloads.json']){const item=backup.files.find(x=>x.path===required);if(!item)throw new Error(`Backup is missing ${required}.`);const decoded=atob(item.data.split(',')[1]);const parsed=JSON.parse(new TextDecoder().decode(Uint8Array.from(decoded,c=>c.charCodeAt(0))));const valid=required.endsWith('site.json')?parsed&&typeof parsed==='object'&&!Array.isArray(parsed):Array.isArray(parsed);if(!valid)throw new Error(`Backup contains an invalid data structure in ${required}.`)}
      if(!window.confirm(`Restore ${backup.files.length} files from the backup dated ${new Date(backup.createdAt).toLocaleString()}?\n\nThis replaces matching CMS data and managed assets. Files not present in the backup are left untouched. Templates, www/, generated pages and 3D viewers are never changed.`))return;
      let done=0;for(const item of backup.files){const raw=atob(item.data.split(',')[1]);const bytes=Uint8Array.from(raw,c=>c.charCodeAt(0));await writeBlob(state.root,item.path,new Blob([bytes],{type:item.type||'application/octet-stream'}));done++}
      const refreshed=await validateProject(state.root);if(!refreshed.valid)throw new Error('Restore completed, but project validation failed. Reconnect or restore a known-good backup before publishing.');state.data=refreshed.data;state.validation=refreshed;updateCounts();$('#cms-backup-status').textContent=`Restored ${done} files from ${file.name}.`;toast(`Backup restored: ${done} files.`, 'success');renderRoute(state.route);
    }catch(e){toast(`Restore failed: ${e.message}`,'error')}finally{button.disabled=false;button.textContent='Restore backup'}
  }

  function renderGenerator() {
    page.innerHTML = `
      <div class="page-heading"><div><div class="eyebrow">PUBLISHING</div><h1>Website Generator</h1><p>Generate complete HTML pages from CMS content. The static website design in www/ is maintained separately.</p></div><span class="status-tag tag-neutral">HTML generation</span></div>
      <div class="generator-intro notice notice-info"><b>Output: project root</b><br>HTML pages and the separate /data.json content feed are generated independently. The pre-created www/ design files, assets/img/, assets/files/, 3d/, CMS source files and unrelated files are not modified.</div>
      <div class="generator-actions-grid">
        <div class="generator-action-card"><div class="section-card-icon">✓</div><h3>Validate source</h3><p>Check JSON, Markdown, slugs, content fields, local links and referenced images before publishing.</p><button class="button button-secondary" id="generator-validate">Validate project</button></div>
        <div class="generator-action-card"><div class="section-card-icon">⌕</div><h3>Media audit</h3><p>Find unused images and broken image references across posts, models, homepage and static pages. Nothing is deleted automatically.</p><button class="button button-secondary" id="generator-media-audit">Scan media usage</button></div>
        <div class="generator-action-card"><div class="section-card-icon">⟳</div><h3>Generate website</h3><p>Generate changed HTML pages and update the separate site data file when its content changes.</p><label class="generator-force-label"><input type="checkbox" id="generator-force-full"> Force full rebuild</label><div class="generator-button-row"><button class="button button-primary" id="generator-run">Generate modified pages</button><button class="button button-secondary" id="generator-update-data">Update data.json only</button></div></div>
        <div class="generator-action-card"><div class="section-card-icon">▣</div><h3>Backup & restore</h3><p>Export CMS source data, Markdown, managed images and downloads. Restore validates the backup before writing anything.</p><div class="generator-button-row"><button class="button button-secondary" id="cms-backup-create">Create backup</button><button class="button button-secondary" id="cms-backup-restore">Restore backup</button><input type="file" id="cms-backup-file" accept="application/json,.json" hidden></div><small class="muted-note" id="cms-backup-status">Backups are portable JSON archives. Website templates and runtime files are not included.</small></div>
      </div>
      <div id="generator-tracking"></div>
      <div id="generator-report">${generatorPanel('Generation status','Run validation or generate the website.', '<div class="generator-empty">No generation has been run in this session.</div>')}</div>
      <div class="generator-output-note"><b>Generated HTML structure</b><pre>./\n├── index.html\n├── model/\n│   ├── index.html\n│   ├── pocketcm5/index.html\n│   └── slide/index.html\n├── post/\n│   ├── index.html\n│   └── {slug}.html\n├── download/index.html\n├── terms.html / privacy.html / other-page.html\n└── article.html / articles.html / model.html (legacy redirects)\n\nStatic design/runtime: www/web.css and www/web.js (never generated)</pre></div>`;
    $('#generator-validate').addEventListener('click', validateGeneratorUI);
    $('#generator-run').addEventListener('click', runWebsiteGenerator);
    $('#generator-update-data').addEventListener('click', updatePublicDataOnly);
    $('#generator-media-audit').addEventListener('click', runGeneratorMediaAudit);
    // Backup controls are bound when the Generator route is rendered. The
    // restore button opens the hidden file picker; selecting a file starts the
    // validation/restore flow. Reset the input so the same backup can be chosen
    // again after a failed validation or a subsequent restore.
    $('#cms-backup-create').addEventListener('click', createCMSBackup);
    $('#cms-backup-restore').addEventListener('click', () => $('#cms-backup-file').click());
    $('#cms-backup-file').addEventListener('change', async event => {
      const file = event.target.files && event.target.files[0];
      if (!file) return;
      try { await restoreCMSBackup(file); }
      finally { event.target.value = ''; }
    });
    refreshGeneratorTracking().catch(e=>console.warn('Could not read generation tracking:',e));
  }
  async function generatorReadJSON(path) { return JSON.parse(await readText(state.root, path)); }
  async function generatorExists(path) { return await existsFile(state.root, path); }
  async function generatorReadOptional(path){try{return await readText(state.root,path)}catch(e){if(e.name==='NotFoundError')return '';throw e}}
  async function generatorSourceCorpus(source){
    const chunks=[];for(const [key,value] of Object.entries(source||{}))chunks.push(JSON.stringify(value));
    const mdPaths=[];
    for(const item of source.posts||[]){mdPaths.push(`.cms/data/posts/${item.slug}.md`);chunks.push(`assets/img/post/${item.slug}.jpg`);}
    for(const item of source.models||[])mdPaths.push(`.cms/data/models/${item.id}.md`);
    for(const item of source.pages||[])mdPaths.push(`.cms/data/pages/${item.slug}.md`);
    for(const path of mdPaths){const content=await generatorReadOptional(path);if(content)chunks.push(content)}
    return chunks.join('\n');
  }
  async function generatorSourceValidation() {
    const checks=[]; const add=(label,ok,detail='')=>checks.push({label,ok,detail}); let source={};
    for(const [key,path] of Object.entries({site:'.cms/data/site.json',posts:'.cms/data/posts.json',models:'.cms/data/models.json',pages:'.cms/data/pages.json',downloads:'.cms/data/downloads.json',slideshow:'.cms/data/slideshow.json',gallery:'.cms/data/gallery.json'})){
      try{source[key]=await generatorReadJSON(path);const shape=key==='site'?source[key]&&typeof source[key]==='object'&&!Array.isArray(source[key]):Array.isArray(source[key]);add(path,shape,shape?'Valid JSON and expected data structure.':'Unexpected top-level JSON structure.')}catch(e){add(path,false,e.message)}
    }
    for(const f of ['www/web.css','www/web.js','www/img/pibrick-logo.svg','www/img/pibrick-logo-light.svg']) add(`Static theme: ${f}`,await generatorExists(f),'Pre-created design asset; generator will not modify it.');
    const postSeen=new Set();for(const p of source.posts||[]){const slug=String(p.slug||'');const ok=/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)&&!postSeen.has(slug);add(`Post slug: ${slug||'(empty)'}`,ok,ok?'Unique valid URL slug.':'Invalid or duplicate post slug.');postSeen.add(slug);if(ok){const exists=await generatorExists(`.cms/data/posts/${slug}.md`);add(`Post Markdown: ${slug}`,exists,exists?'Markdown source exists.':'Missing Markdown source file.')}if(!String(p.title||'').trim())add(`Post title: ${slug||'(empty)'}`,false,'A post title is required.');if(p.published!==false&&!String(p.excerpt||'').trim())add(`Post excerpt: ${slug}`,false,'Published posts should have an excerpt for listings and SEO.');}
    const modelSeen=new Set();for(const m of source.models||[]){const slug=String(m.id||'');const ok=/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)&&!modelSeen.has(slug);add(`Model slug: ${slug||'(empty)'}`,ok,ok?'Unique valid model URL slug.':'Invalid or duplicate model slug.');modelSeen.add(slug);if(!String(m.name||'').trim())add(`Model name: ${slug||'(empty)'}`,false,'A model name is required.');}
    const pageSeen=new Set();for(const p of source.pages||[]){const slug=String(p.slug||'');const ok=/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)&&!pageSeen.has(slug)&&!['index','404','article','articles','model'].includes(slug);add(`Static page: ${slug||'(empty)'}`,ok,ok?'Valid root-level .html route.':'Invalid, duplicate or reserved static page slug.');pageSeen.add(slug);if(ok){const exists=await generatorExists(`.cms/data/pages/${slug}.md`);add(`Static Markdown: ${slug}`,exists,exists?'Markdown source exists.':'Missing Markdown source file.')}}
    const downloadSeen=new Set();for(const d of source.downloads||[]){const slug=String(d.slug||'');const ok=/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)&&!downloadSeen.has(slug);add(`Download slug: ${slug||'(empty)'}`,ok,ok?'Unique valid download slug.':'Invalid or duplicate download slug.');downloadSeen.add(slug);if(d.status==='published'&&d.sourceType==='upload'){const exists=await generatorExists(d.filePath||`assets/files/${slug}/file.bin`);add(`Download file: ${slug}`,exists,exists?'Hosted download file exists.':'Missing hosted download file.')}if(d.status==='published'&&d.sourceType==='url'&&!/^https?:\/\//i.test(String(d.url||'')))add(`Download URL: ${slug}`,false,'Published external downloads need a valid HTTP(S) URL.');}
    for(const item of source.posts||[]){const path=`.cms/data/posts/${item.slug}.md`;const md=await generatorReadOptional(path);if(md){const fences=(md.match(/^\s*```/gm)||[]).length;add(`Markdown fences: ${item.slug}`,fences%2===0,fences%2===0?'Code fences are balanced.':'Unclosed fenced code block detected.')}}
    for(const item of source.models||[]){const path=`.cms/data/models/${item.id}.md`;const md=await generatorReadOptional(path);if(md){const fences=(md.match(/^\s*```/gm)||[]).length;add(`Markdown fences: model ${item.id}`,fences%2===0,fences%2===0?'Code fences are balanced.':'Unclosed fenced code block detected.')}}
    for(const item of source.pages||[]){const path=`.cms/data/pages/${item.slug}.md`;const md=await generatorReadOptional(path);if(md){const fences=(md.match(/^\s*```/gm)||[]).length;add(`Markdown fences: page ${item.slug}`,fences%2===0,fences%2===0?'Code fences are balanced.':'Unclosed fenced code block detected.')}}
    const corpus=await generatorSourceCorpus(source);const refs=generatorExtractImageRefs(corpus);
    for(const ref of refs){const path=ref.startsWith('/')?ref.slice(1):ref;const exists=await generatorExists(path);if(!exists)add(`Image reference: ${path}`,false,'Referenced image file does not exist.');}
    return {valid:checks.every(c=>c.ok),checks,source};
  }
  function generatorExtractImageRefs(text){
    const matches=[...String(text||'').matchAll(/(?:^|[\s\"'(])\/?(assets\/img\/[A-Za-z0-9_./%-]+)/gm)];
    return [...new Set(matches.map(x=>x[1]))];
  }
  async function generatorSourceFingerprint(){
    // data.json-only collections are deliberately excluded: changing gallery,
    // slideshow, videos, testimonials, Explore menu or footer must not mark
    // static editorial HTML as stale.
    const paths=['.cms/data/posts.json','.cms/data/models.json','.cms/data/pages.json','.cms/data/downloads.json'];
    for(const [folder,items,key] of [['posts',state.data.posts||[],'slug'],['models',state.data.models||[],'id'],['pages',state.data.pages||[],'slug']])for(const item of items)paths.push(`.cms/data/${folder}/${item[key]}.md`);
    const parts=[];for(const path of paths){const content=await generatorReadOptional(path);parts.push(`${path}\0${content}`)}
    let site={};try{site=JSON.parse(await generatorReadOptional('.cms/data/site.json'))}catch{}
    for(const key of ['navigation','footer','links','testimonials','homeVideos','quickQuestions','gallery','heroSlides'])delete site[key];
    parts.push(`.cms/data/site.json\0${JSON.stringify(site)}`);
    return generatorDataHash(parts.join('\n\u0001\n'));
  }
  async function refreshGeneratorTracking(){
    const host=$('#generator-tracking');if(!host)return;let manifest={};try{manifest=await generatorReadJSON('.cms/generator-manifest.json')}catch{}
    const outputs=(manifest.files||[]).filter(x=>x!=='data.json').length;let current='unknown';try{current=await generatorSourceFingerprint()}catch{}
    const modified=manifest.sourceHash?current!==manifest.sourceHash:null;const generatedAt=manifest.generatedAt?new Date(manifest.generatedAt).toLocaleString():'Never generated';
    host.innerHTML=generatorPanel('Generation tracking',`${outputs} generated outputs · Last generation: ${escapeHTML(generatedAt)}`,`<div class="generator-tracking-grid"><div><b>${outputs}</b><small>Tracked output files</small></div><div><b>${manifest.generatorVersion||'—'}</b><small>Generator version</small></div><div><b>${modified===null?'Not tracked yet':modified?'Modified':'In sync'}</b><small>Source changes since generation</small></div></div>${modified===true?'<p class="generator-tracking-warning">Source content has changed since the last complete generation. Run Generate modified pages to publish those changes.</p>':''}`);
  }
  async function runGeneratorMediaAudit(){
    const button=$('#generator-media-audit');button.disabled=true;button.textContent='Scanning…';
    try{
      const validation=await generatorSourceValidation();const corpus=await generatorSourceCorpus(validation.source);const files=await scanMediaFiles(state.root,ASSET_ROOT);const refs=generatorExtractImageRefs(corpus);const used=new Set(refs);
      const unused=files.filter(f=>!used.has(f.path));const missing=refs.filter(x=>!files.some(f=>f.path===x));
      const rows=unused.map(f=>`<div class="generator-audit-row"><div><b>${escapeHTML(f.path)}</b><small>${formatBytes(f.size)} · ${new Date(f.modified).toLocaleDateString()}</small></div><span class="status-tag tag-warning">Unused</span></div>`).join('');
      const broken=missing.map(x=>`<div class="generator-audit-row"><div><b>${escapeHTML(x)}</b><small>Referenced by CMS content, but file was not found.</small></div><span class="status-tag tag-error">Missing</span></div>`).join('');
      $('#generator-report').innerHTML=generatorPanel('Media audit',`${files.length} images scanned · ${files.length-unused.length} referenced · ${unused.length} unused · ${missing.length} missing references`,`<div class="generator-audit-actions"><button class="button button-secondary" id="generator-audit-open-media">Open Media Library</button><span class="muted-note">No files were changed or deleted.</span></div>${missing.length?'<h3 class="generator-audit-heading">Broken references</h3>'+broken:''}${unused.length?'<h3 class="generator-audit-heading">Unused images</h3>'+rows:'<div class="generator-success">No unused images detected.</div>'}`);
      $('#generator-audit-open-media')?.addEventListener('click',()=>navigate('media'));toast('Media audit completed. No files were changed.','success');
    }catch(e){toast(`Media audit failed: ${e.message}`,'error')}
    finally{button.disabled=false;button.textContent='Scan media usage'}
  }
  function renderGeneratorChecks(result,title='Validation report'){
    const rows=result.checks.map(c=>`<div class="generator-check ${c.ok?'ok':'bad'}"><span>${c.ok?'✓':'!'}</span><div><b>${escapeHTML(c.label)}</b><small>${escapeHTML(c.detail)}</small></div></div>`).join('');
    return generatorPanel(title,`${result.checks.filter(c=>c.ok).length} passed · ${result.checks.filter(c=>!c.ok).length} issue(s)`,`<div class="generator-check-list">${rows}</div>`);
  }
  async function validateGeneratorUI(){const b=$('#generator-validate');b.disabled=true;b.textContent='Checking…';try{const r=await generatorSourceValidation();$('#generator-report').innerHTML=renderGeneratorChecks(r);toast(r.valid?'Project validation passed.':'Validation found issues.',r.valid?'success':'error')}catch(e){toast(`Validation failed: ${e.message}`,'error')}finally{b.disabled=false;b.textContent='Validate project'}}
  // Build all visible page content into HTML at generation time. The public
  // runtime is intentionally limited to interaction (theme, menus, lightbox,
  // accordions and filtering); it never fetches or renders CMS content.
  const genEsc = value => escapeHTML(String(value ?? ''));
  const genIcon = name => `<span class="material-symbols-rounded">${genEsc(name || 'arrow_forward')}</span>`;
  const genDate = value => { if(!value)return ''; const d=new Date(`${value}T00:00:00`); return Number.isNaN(d.getTime())?genEsc(value):new Intl.DateTimeFormat('en-US',{year:'numeric',month:'short',day:'numeric'}).format(d); };
  const genHref = value => { const u=String(value||'#'); return /^(javascript:|data:|vbscript:)/i.test(u)?'#':u; };
  function generatorHeader(data,pageType,modelId=""){
    const nav=data.navigation||{}, groups=nav.groups||[], buy={label:'Buy',icon:'shopping_bag',...(nav.buy||{})};
    buy.url=pageType==='model'?`/model/${encodeURIComponent(modelId)}/#modelBuy`:'/#buy';
    const groupHtml=groups.map(g=>{
      if(String(g.label||'').toLowerCase()==='explore') return `<div class="nav-dropdown" data-explore-dropdown><button class="nav-drop-trigger" type="button" aria-expanded="false">Explore ${genIcon('expand_more')}</button><div class="nav-dropdown-menu" id="exploreMenuItems"></div></div>`;
      return `<div class="nav-dropdown"><button class="nav-drop-trigger" type="button" aria-expanded="false">${genEsc(g.label)} ${genIcon('expand_more')}</button><div class="nav-dropdown-menu">${(g.items||[]).map(i=>`<a href="${genEsc(genHref(i.url))}"${i.external||/^https?:\/\//i.test(i.url||'')?' target="_blank" rel="noopener noreferrer"':''}>${genIcon(i.icon)}<span><b>${genEsc(i.label)}</b>${i.description?`<small>${genEsc(i.description)}</small>`:''}</span></a>`).join('')}</div></div>`;
    }).join('');
    const icons=nav.icons||[], wiki=icons.find(i=>/wiki/i.test(i.label||i.ariaLabel||''))||{url:'https://wiki.pibrick.net',icon:'menu_book',ariaLabel:'piBrick Wiki'}, discord=icons.find(i=>/discord/i.test(i.label||i.ariaLabel||''))||{url:'https://discord.gg/e9qUdJ4aVr',icon:'discord',ariaLabel:'Discord community'};
    const logo='/www/img/pibrick-logo.svg', light='/www/img/pibrick-logo-light.svg';
    return `<header class="site-header" id="top"><div class="container nav-wrap"><a class="brand" href="/" aria-label="piBrick home"><img data-logo-dark="${genEsc(logo)}" data-logo-light="${genEsc(light)}" src="${genEsc(logo)}" alt="piBrick"></a><nav class="desktop-nav" id="primaryNav" aria-label="Main navigation">${groupHtml}<a class="nav-link nav-buy" href="${genEsc(genHref(buy.url))}">${genIcon(buy.icon)} ${genEsc(buy.label)}</a></nav><div class="nav-actions"><a class="nav-icon nav-cta-wiki" href="${genEsc(genHref(wiki.url))}" target="_blank" rel="noopener noreferrer" aria-label="${genEsc(wiki.ariaLabel||'Wiki')}">${genIcon(wiki.icon||'menu_book')}</a><a class="nav-icon nav-cta-discord" href="${genEsc(genHref(discord.url))}" target="_blank" rel="noopener noreferrer" aria-label="${genEsc(discord.ariaLabel||'Discord')}">${generatorBrandIcon(discord.icon||'discord','nav')}</a><button class="nav-icon theme-toggle" type="button" id="themeToggle" aria-label="Switch theme">${genIcon('light_mode')}</button><button class="nav-icon mobile-menu-toggle" type="button" id="mobileMenuToggle" aria-controls="primaryNav" aria-expanded="false" aria-label="Open navigation">${genIcon('menu')}</button></div></div></header>`;
  }
  function generatorFooter(){
    return `<footer class="site-footer"><div id="footerDataMount"></div></footer>`;
  }
  function generatorAbsoluteURL(site,value){
    const raw=String(value||'').trim();if(!raw)return '';
    if(/^https?:\/\//i.test(raw))return raw;
    const origin=String(site?.domain||'https://pibrick.net').replace(/\/$/,'');
    return origin+'/'+raw.replace(/^\//,'');
  }
  function generatorSEO(html,data,meta={}){
    const site=data.site||{},seo=site.seo||{};
    const title=meta.title||seo.ogTitle||seo.title||site.name||'piBrick';
    const description=meta.description||seo.ogDescription||seo.description||site.description||site.tagline||'';
    const canonical=generatorAbsoluteURL(site,meta.canonical||meta.path||'/');
    const image=generatorAbsoluteURL(site,meta.image||site.branding?.ogImage||'/www/img/pibrick-og.jpg');
    const imageAlt=meta.imageAlt||title;
    const tags=[
      `<meta name="description" content="${genEsc(description)}">`,
      `<link rel="canonical" href="${genEsc(canonical)}">`,
      `<meta property="og:type" content="${genEsc(meta.type||'website')}">`,
      `<meta property="og:site_name" content="${genEsc(site.name||'piBrick')}">`,
      `<meta property="og:title" content="${genEsc(title)}">`,
      `<meta property="og:description" content="${genEsc(description)}">`,
      `<meta property="og:url" content="${genEsc(canonical)}">`,
      `<meta property="og:image" content="${genEsc(image)}">`,
      `<meta property="og:image:width" content="1200">`,
      `<meta property="og:image:height" content="630">`,
      `<meta property="og:image:alt" content="${genEsc(imageAlt)}">`,
      `<meta name="twitter:card" content="summary_large_image">`,
      `<meta name="twitter:title" content="${genEsc(title)}">`,
      `<meta name="twitter:description" content="${genEsc(description)}">`,
      `<meta name="twitter:image" content="${genEsc(image)}">`
    ];
    if(seo.twitterHandle)tags.push(`<meta name="twitter:site" content="${genEsc(seo.twitterHandle)}">`);
    if(seo.googleSiteVerification)tags.push(`<meta name="google-site-verification" content="${genEsc(seo.googleSiteVerification)}">`);
    if(site.advanced?.allowIndexing===false)tags.push('<meta name="robots" content="noindex, nofollow">');
    tags.push('<link rel="alternate" type="application/rss+xml" title="piBrick Posts" href="/feed.xml">');
    if(meta.schema){const schema=JSON.stringify(meta.schema).replace(/</g,'\\u003c');tags.push(`<script type="application/ld+json">${schema}</script>`)}
    html=html.replace(/<title>[^<]*<\/title>/i,`<title>${genEsc(title)}</title>`);
    html=html.replace(/\s*<meta\s+(?:name=["']description["']|name=["']google-site-verification["']|name=["']robots["']|property=["']og:[^"']+["']|name=["']twitter:[^"']+["'])[^>]*>/gi,'');
    html=html.replace(/\s*<link\s+rel=["']canonical["'][^>]*>/gi,'');
    html=html.replace(/\s*<link\s+rel=["']alternate["'][^>]*type=["']application\/rss\+xml["'][^>]*>/gi,'');
    html=html.replace(/<script\s+type=["']application\/ld\+json["'][^>]*>[\s\S]*?<\/script>/gi,'');
    return html.replace(/<title>[^<]*<\/title>/i,m=>m+'\n    '+tags.join('\n    '));
  }
  function generatorChrome(html,data,pageType,modelId=""){
    html=html.replace(/<head([^>]*)>/i,'<head$1><base href="/">');
    html=html.replace(/<header class="site-header"[^>]*>[\s\S]*?<\/header>/i,generatorHeader(data,pageType,modelId));
    html=html.replace(/<footer class="site-footer"><\/footer>/i,generatorFooter(data));
    html=html.replace(/<script[^>]+src=["'][^"']*marked[^"']*["'][^>]*><\/script>/gi,'');
    html=html.replace(/<script[^>]+src=["']\/www\/web\.js["'][^>]*><\/script>/i,'<script src="/www/web.js" defer></script>');
    return html;
  }
  function generatorReplaceId(html,id,content){
    const openRe=new RegExp(`<([a-z][\\w:-]*)\\b(?=[^>]*\\bid=["\']${id}["\'])[^>]*>`,'i');
    const match=openRe.exec(html); if(!match)return html;
    const tag=match[1].toLowerCase(),start=match.index,endOpen=start+match[0].length;
    const voidTags=new Set(['area','base','br','col','embed','hr','img','input','link','meta','param','source','track','wbr']);
    const tokenRe=new RegExp(`<\\/?${tag}\\b[^>]*>`,'gi'); tokenRe.lastIndex=endOpen;
    let depth=1,token;
    while((token=tokenRe.exec(html))){
      const raw=token[0],closing=raw.startsWith('</'),selfClosing=/\/\s*>$/.test(raw);
      if(closing)depth--;
      else if(!selfClosing&&!voidTags.has(tag))depth++;
      if(depth===0)return html.slice(0,endOpen)+content+raw+html.slice(tokenRe.lastIndex);
    }
    return html;
  }
  function generatorShuffle(items){const hash=v=>{let h=2166136261;for(const c of String(v)){h^=c.charCodeAt(0);h=Math.imul(h,16777619)}return h>>>0};return [...(items||[])].sort((a,b)=>hash(JSON.stringify(a))-hash(JSON.stringify(b)));}
  function generatorBrandIcon(name, context='resource'){
    const value=String(name||'').toLowerCase();
    if(value.includes('discord'))return `<span class="brand-svg-icon brand-svg-discord" aria-hidden="true"></span>`;
    if(value.includes('github')||value==='git')return `<span class="brand-svg-icon brand-svg-github" aria-hidden="true"></span>`;
    return genIcon(name);
  }
  function generatorArticleCard(a){const tags=(a.tags||[]).slice(0,3).map(tag=>`<a class="post-taxonomy-link" href="/post/tag/${encodeURIComponent(slugify(tag))}/">#${genEsc(tag)}</a>`).join('');return `<article class="article-card"><a href="/post/${encodeURIComponent(a.slug)}.html"><img src="/assets/img/post/${genEsc(a.slug)}.jpg" alt="${genEsc(a.title)}"></a><div class="article-card-body"><div class="date"><a href="/post/category/${encodeURIComponent(slugify(a.category||'post'))}/">${genEsc(a.category||'post')}</a> · ${genDate(a.date)}</div><h3><a href="/post/${encodeURIComponent(a.slug)}.html">${genEsc(a.title)}</a></h3><p>${genEsc(a.excerpt||'')}</p><a class="card-link" href="/post/${encodeURIComponent(a.slug)}.html">Read it ${genIcon('arrow_forward')}</a></div>${tags?`<div class="article-card-tags">${tags}</div>`:''}</article>`}
  function generatorBuyCards(buy){return Object.values(buy||{}).map(i=>`<a class="buy-card" href="${genEsc(genHref(i.url))}" target="_blank" rel="noopener"><div class="icon">${genIcon(i.icon)}</div><h3>${genEsc(i.title)}</h3><div class="price">${genEsc(i.price)}</div><p>${genEsc(i.note)}</p><span class="buy-card-link">${genEsc(i.opentitle)} ${genIcon('arrow_outward')}</span></a>`).join('')}
  function generatorDownloadCard(d,models){const href=d.sourceType==='upload'?'/'+String(d.filePath||`assets/files/${d.slug}/file.bin`).replace(/^\//,''):d.url;const names=(d.models||[]).map(id=>{const m=models.find(x=>x.id===id);return genEsc(m?m.shortName:id)}).join(' · ')||'General resource';const size=Number(d.size||0);let n=size,u='B';if(n>=1024){n/=1024;u='KB'}if(n>=1024){n/=1024;u='MB'}if(n>=1024){n/=1024;u='GB'}return `<article class="download-card" data-download-card data-category="${genEsc(d.category||'other')}" data-models="${genEsc((d.models||[]).join(','))}" data-search="${genEsc([d.title,d.description,d.filename,d.category,(d.models||[]).join(' ')].join(' ').toLowerCase())}"><div class="download-card-icon">${genIcon(d.category==='firmware'?'memory':d.category==='documentation'?'menu_book':'download')}</div><div class="download-card-meta">${genEsc(d.category||'other')} · ${size?`${n.toFixed(u==='B'?0:1)} ${u}`:''}</div><h3>${genEsc(d.title)}</h3><p>${genEsc(d.description||'')}</p><div class="download-models">${names}</div><a class="download-action" href="${genEsc(href)}" ${d.sourceType==='url'?'target="_blank" rel="noopener"':'download'}><span class="download-filename">Download ${genEsc(d.filename||'file')}</span>${genIcon('download')}</a></article>`}
  function generatorModelHTML(model,markdown,downloads){
    const split=model.name.split(' ',2),videos=(model.videos||[]).map(v=>{const m=String(v.url||'').match(/(?:youtube\.com\/(?:watch\?.*v=|embed\/|shorts\/)|youtu\.be\/)([a-zA-Z0-9_-]{11})/);if(!m)return '';const thumb=v.thumbnail||`https://img.youtube.com/vi/${m[1]}/hqdefault.jpg`;return `<button class="video-card" data-video-id="${m[1]}" aria-label="Play ${genEsc(v.title)}"><div class="video-thumbnail"><img src="${genEsc(thumb)}" alt="${genEsc(v.title)}" loading="lazy"><span class="video-play">${genIcon('play_arrow')}</span></div><div class="video-info"><h3>${genEsc(v.title)}</h3><p>${genEsc(v.description||'')}</p></div></button>`}).join('');
    const gallery=(model.gallery||[]).map(g=>`<button class="gallery-item" data-src="${genEsc(g.src)}" data-alt="${genEsc(g.alt)}" data-label="${genEsc(g.label)}" data-description="${genEsc(g.description||'')}" aria-label="View ${genEsc(g.label)}"><img src="${genEsc(g.src)}" alt="${genEsc(g.alt)}"><span>${genEsc(g.label)}</span></button>`).join('');
    const faqs=(model.faq||[]).map((q,i)=>`<div class="faq"><button type="button" aria-expanded="false"><span>${genEsc(q.question)}</span><span class="icon">${genIcon('add')}</span></button><div class="faq-answer">${genEsc(q.answer)}</div></div>`).join('');
    const related=downloads.filter(d=>(d.models||[]).includes(model.id));
    return `<section class="model-hero"><div class="container model-hero-grid"><div><div class="eyebrow"><span class="status-dot"></span>${genEsc(model.status)} · ${genEsc(model.eyebrow)}</div><h1>${genEsc(split[0])}<br><em>${genEsc(split[1]||'')}</em></h1><p>${genEsc(model.summary)}</p><div class="pill-row">${(model.highlights||[]).map(x=>`<span class="pill">${genEsc(x)}</span>`).join('')}</div><div class="hero-actions"><a class="btn btn-primary" href="#modelBuy">${genIcon('shopping_bag')} Buy / Preorder</a><a class="btn btn-ghost" href="#gallery">${genIcon('photo_library')} Photos</a></div></div><div class="model-hero-image"><img src="/${genEsc(model.hero)}" alt="${genEsc(model.name)}"></div></div></section><nav class="model-section-nav" aria-label="Model page sections"><div class="container model-section-nav-inner"><a class="model-section-home active" href="#modelPage" aria-current="location">${genEsc(model.shortName||model.name)}</a><a href="#specifications">Specs</a><a href="#view3d">3D Viewer</a>${markdown?`<a href="#modelContent">Overview</a>`:''}<a href="#gallery">Gallery</a>${videos?`<a href="#videos">Videos</a>`:''}${faqs?`<a href="#modelFaq">FAQ</a>`:''}<a href="#modelBuy">Buy</a>${related.length?`<a href="#modelDownloads">Downloads</a>`:''}</div></nav><section class="section-pad" id="specifications"><div class="container"><div class="section-head"><div><div class="kicker">Technical details</div><h2>Specifications.</h2></div></div><div class="spec-layout"><div class="spec-table">${(model.specs||[]).map(r=>`<div class="spec-row"><strong>${genEsc(r[0])}</strong><span>${genEsc(r[1])}</span></div>`).join('')}</div><div class="board-map"><div class="board-map-image" data-src="/${genEsc(model.specsImage)}" data-alt="Specifications diagram for ${genEsc(model.name)}" data-label="Specifications"><img src="/${genEsc(model.specsImage)}" alt="Specifications diagram for ${genEsc(model.name)}"></div></div></div></div></section><section class="section-pad" id="view3d"><div class="container"><div class="section-head"><div><div class="kicker">Check it out</div><h2>3D Viewer</h2></div></div><iframe src="/3d/${genEsc(model.id)}.html" title="3D view of ${genEsc(model.name)}" allowfullscreen style="width:100%;height:76vh;background:#000;border-radius:28px;border:none;outline:1px solid rgb(68,40,11)" frameborder="0"></iframe></div></section>${markdown?`<section class="model-long-content" id="modelContent"><div class="container"><article class="markdown">${markdown}</article></div></section>`:''}<section class="section-pad" id="gallery"><div class="container"><div class="section-head"><div><div class="kicker">See it in the real world</div><h2>Photos.</h2></div></div><div class="gallery">${gallery}</div></div></section>${videos?`<section class="section-pad" id="videos"><div class="container"><div class="section-head"><div><div class="kicker">Watch piBrick in action</div><h2>Videos.</h2></div></div><div class="video-grid">${videos}</div></div></section>`:''}${faqs?`<section class="section-pad" id="modelFaq"><div class="container"><div class="section-head"><div><div class="kicker">Need to know</div><h2>Questions & <span>answers.</span></h2></div></div><div class="questions-list">${faqs}</div></div></section>`:''}<section class="section-pad" id="modelBuy"><div class="container"><div class="section-head"><div><div class="kicker">Get ${genEsc(model.shortName||model.name)}</div><h2>Your <span>build path.</span></h2></div></div><div class="model-buy">${generatorBuyCards(model.buy)}</div><p><a class="buy-guide-link" href="https://wiki.pibrick.net/Where-to-Buy-piBrick" target="_blank" rel="noopener"><span class="material-symbols-rounded">help</span>Not sure which buy option to choose? <span class="material-symbols-rounded">arrow_outward</span></a></p></div></section>${related.length?`<section class="section-pad" id="modelDownloads"><div class="container"><div class="section-head"><div><div class="kicker">SUPPORT RESOURCES</div><h2>Downloads.</h2></div><a class="card-link" href="/download/">All downloads ${genIcon('arrow_forward')}</a></div><div class="download-grid">${related.map(d=>generatorDownloadCard(d,[model])).join('')}</div></div></section>`:''}`;
  }
  function generatorStaticShell(title,body,data,item={}){let html=`<!doctype html><html lang="${genEsc(data.site?.language||'en')}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${genEsc(title)} — ${genEsc(data.site?.name||'piBrick')}</title><link rel="icon" href="/www/img/pibrick-logo.svg"><link rel="stylesheet" href="/www/web.css"><link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin><link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&family=Space+Grotesk:wght@500;600;700&display=swap" rel="stylesheet"><link href="https://fonts.googleapis.com/css2?family=Material+Symbols+Rounded:opsz,wght,FILL,GRAD@20..48,500,0,0" rel="stylesheet"></head><body>${generatorHeader(data,'static')}<main><section class="section-pad"><div class="container"><div class="kicker">piBrick</div><h1>${genEsc(title)}</h1><article class="markdown">${body}</article></div></section></main>${generatorFooter(data)}<script src="/www/web.js" defer></script></body></html>`;return generatorSEO(html,data,{title:item.seoTitle||`${title} — ${data.site?.name||'piBrick'}`,description:item.seoDescription||item.description||data.site?.description,path:item.canonicalUrl||`/${item.slug||''}.html`,image:item.socialImage||undefined});}
  function generatorRedirect(target,queryMode='none'){const script=queryMode==='article'?`const id=new URLSearchParams(location.search).get('id');location.replace(id?'/post/'+encodeURIComponent(id)+'.html':'/post/');`:queryMode==='model'?`const id=new URLSearchParams(location.search).get('id');location.replace(id?'/model/'+encodeURIComponent(id)+'/':'/model/');`:`location.replace('${target}');`;return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="robots" content="noindex"><script>${script}</script><meta http-equiv="refresh" content="0;url=${target}"><title>Redirecting…</title></head><body><a href="${target}">Continue</a></body></html>`}
  function generatorBuildPublicData(src,templateSite){
    const cmsSite=src.site.site||src.site;
    const baseSite=templateSite.site||{};
    const site={...baseSite,...cmsSite,logo:cmsSite.branding?.logo||'/www/img/pibrick-logo.svg',logoLight:cmsSite.branding?.logoLight||'/www/img/pibrick-logo-light.svg'};
    const navItems=Array.isArray(cmsSite.navigation)?cmsSite.navigation:[];
    const defaults={home:{description:'Return to the piBrick homepage',icon:'home'},models:{description:'Explore the piBrick handheld family',icon:'devices'},articles:{description:'News, releases and project updates',icon:'article'},posts:{description:'News, releases and project updates',icon:'article'},downloads:{description:'Firmware, documentation and software',icon:'download'},buy:{description:'Purchase, preorder or build piBrick',icon:'shopping_bag'}};
    const exploreMenu=navItems.map(x=>{const fallback=defaults[String(x.label||'').toLowerCase()]||{description:'Explore piBrick',icon:'article'};return {label:x.label,description:x.description||fallback.description,url:String(x.url||''),external:!!x.external,icon:x.icon||fallback.icon}});
    const norm=u=>String(u||'').replace('./model.html?id=pocketcm5','/model/pocketcm5/').replace('./model.html?id=slide','/model/slide/').replace('/models.html','/model/').replace('/posts.html','/post/').replace('/articles.html','/post/').replace('/downloads.html','/download/');
    for(const item of exploreMenu)item.url=norm(item.url);
    const footer={...(templateSite.footer||{}),...(cmsSite.footer||{}),description:cmsSite.footer?.description||cmsSite.tagline||templateSite.footer?.description};
    const pages=src.pages||[];
    const legal=pages.filter(x=>x.published!==false&&['terms','privacy'].includes(x.slug)).map(x=>({label:x.title,url:`/${x.slug}.html`}));
    if(legal.length)footer.legal=legal;
    const flat=(cmsSite.footer?.links||[]).filter(x=>x.url).map(x=>({label:x.label,url:norm(x.url)}));
    const existingFooterURLs=new Set((footer.groups||[]).flatMap(group=>(group.links||[]).map(link=>String(link.url||''))));
    const extraFooterLinks=flat.filter(x=>!['Terms of Service','Privacy Policy'].includes(x.label)&&!existingFooterURLs.has(x.url));
    if(extraFooterLinks.length)footer.groups=[...(footer.groups||[]),{title:'More',links:extraFooterLinks}];
    footer.contact={...(cmsSite.contact||{})};
    footer.copyright=cmsSite.footer?.copyright||`© ${new Date().getFullYear()} ${site.name||'piBrick'}`;
    return {gallery:src.gallery||[],site,homeVideos:src.site.homeVideos||[],testimonials:src.site.testimonials||[],exploreMenu,footer};
  }
  function generatorDataHash(value){let h=2166136261;for(let i=0;i<value.length;i++){h^=value.charCodeAt(i);h=Math.imul(h,16777619)}return (h>>>0).toString(16).padStart(8,'0')}
  async function updatePublicDataOnly(){
    const button=$('#generator-update-data');if(state.busy)return;state.busy=true;button.disabled=true;button.textContent='Updating…';
    try{
      const validation=await generatorSourceValidation();if(!validation.valid)throw new Error('Source validation failed. Fix the reported issues first.');
      const templateSite=await generatorReadJSON('.cms/templates/theme/data/site.json');
      const publicData=generatorBuildPublicData(validation.source,templateSite);
      const content=JSON.stringify(publicData,null,2)+'\n';
      const old=await generatorExists('data.json')?await readText(state.root,'data.json'):'';
      if(old===content){$('#generator-report').innerHTML=generatorPanel('data.json is up to date','No changes detected.','<div class="generator-success">The public data file already matches the CMS source. No website HTML was regenerated.</div>');toast('data.json is already up to date.','success');return;}
      await writeText(state.root,'data.json',content);
      let manifest={files:[],hashes:{}};try{manifest=JSON.parse(await readText(state.root,'.cms/generator-manifest.json'))}catch{}
      manifest.files=[...new Set([...(manifest.files||[]),'data.json'])].sort();manifest.hashes={...(manifest.hashes||{}),['data.json']:generatorDataHash(content)};manifest.generatedAt=new Date().toISOString();manifest.generatorVersion='0.10.0';
      await writeText(state.root,'.cms/generator-manifest.json',JSON.stringify(manifest,null,2)+'\n');
      $('#generator-report').innerHTML=generatorPanel('data.json updated','Only one public file was written.','<div class="generator-success"><b>✓ data.json updated.</b><p>Gallery, home videos, testimonials, Explore menu and footer information are now current. No HTML pages, CSS or JavaScript files were regenerated.</p></div>');toast('Updated data.json only.','success');
    }catch(e){toast(`Could not update data.json: ${e.message}`,'error')}
    finally{state.busy=false;if(button.isConnected){button.disabled=false;button.textContent='Update data.json only'}}
  }
  function generatorRenderProgress(steps,current,done=false){const rows=steps.map((s,i)=>`<div class="generator-progress-step ${i<current?'done':i===current&&!done?'active':''}"><span>${i<current||done?'✓':i+1}</span><div><b>${escapeHTML(s)}</b><small>${i<current||done?'Completed':i===current&&!done?'In progress':'Waiting'}</small></div></div>`).join('');const pct=done?100:Math.max(4,Math.round(current/steps.length*100));return generatorPanel(done?'Generation complete':'Generating website',done?'Changed pages generated; unchanged pages skipped.':`Step ${Math.min(current+1,steps.length)} of ${steps.length} · ${pct}%`,`<div class="generator-progress"><div class="generator-progress-bar"><span style="width:${pct}%"></span></div><div class="generator-progress-current">${done?'Finished':`Current task: ${escapeHTML(steps[current]||'Preparing…')}`}</div><div class="generator-progress-list">${rows}</div></div>`)}
  async function runWebsiteGenerator(){
    if(state.busy)return;const button=$('#generator-run');const forceFull=!!$('#generator-force-full')?.checked;state.busy=true;button.disabled=true;button.textContent=forceFull?'Rebuilding…':'Checking changes…';
    const steps=['Validate source and load previous manifest','Update data.json (site collections)' ,'Generate homepage HTML','Generate model listing and detail pages','Generate post listing and article pages','Generate downloads page','Generate static pages and legacy redirects','Generate robots.txt and sitemap.xml','Update generation manifest'];let current=0;
    const show=(done=false)=>{$('#generator-report').innerHTML=generatorRenderProgress(steps,current,done)};const advance=async()=>{current++;show();await new Promise(r=>setTimeout(r,25))};
    try{
      show();await new Promise(r=>setTimeout(r,25));const validation=await generatorSourceValidation();$('#generator-report').innerHTML=renderGeneratorChecks(validation,'Pre-generation validation');if(!validation.valid)throw new Error('Source validation failed. Fix the reported issues before generating.');
      const src=validation.source,theme='.cms/templates/theme';const manifestPath='.cms/generator-manifest.json';let oldManifest={files:[],hashes:{}};try{oldManifest=JSON.parse(await readText(state.root,manifestPath))}catch{};const hashContent=generatorDataHash;const templateSite=await generatorReadJSON(`${theme}/data/site.json`);const publicData=generatorBuildPublicData(src,templateSite);const site=publicData.site;site.seo=site.seo||{};
      const models=src.models||[],posts=(src.posts||[]).filter(x=>x.published!==false).sort((a,b)=>String(b.date||'').localeCompare(String(a.date||''))),pages=(src.pages||[]).filter(x=>x.published!==false),downloads=(src.downloads||[]).filter(x=>x.status==='published');
      const norm=u=>String(u||'').replace('./model.html?id=pocketcm5','/model/pocketcm5/').replace('./model.html?id=slide','/model/slide/').replace('/models.html','/model/').replace('/posts.html','/post/').replace('/articles.html','/post/').replace('/downloads.html','/download/');
      const products={label:'Products',items:[...models.map(m=>({label:m.name,description:m.summary||'',url:`/model/${m.id}/`,icon:'devices'})),{label:'All models',description:'Explore the piBrick family',url:'/model/',icon:'view_module'}]};const navItems=Array.isArray(site.navigation)?site.navigation:[];const navigation={...(templateSite.navigation||{}),groups:[products,{label:'Explore',items:[]},{label:'Support',items:[{label:'Downloads',description:'Firmware, documentation and software',url:'/download/',icon:'download'},...(templateSite.navigation?.groups?.find(g=>g.label==='Support')?.items||[])]}]};const buy=navItems.find(x=>String(x.label||'').toLowerCase()==='buy');if(buy)navigation.buy={...(navigation.buy||{}),url:norm(buy.url)};
      const footer=publicData.footer;
      const data={site,navigation,footer,models,posts,downloads,heroSlides:src.slideshow||[],homeVideos:publicData.homeVideos,quickQuestions:src.site.quickQuestions||[],links:src.site.links||[],testimonials:publicData.testimonials,homeGallery:publicData.gallery};
      const generated=new Set(),changedFiles=[],skippedFiles=[],nextHashes={},emit=async(path,content)=>{generated.add(path);const hash=hashContent(content);nextHashes[path]=hash;let same=false;if(!forceFull&&oldManifest.hashes?.[path]===hash){try{same=hashContent(await readText(state.root,path))===hash}catch{same=false}}if(same){skippedFiles.push(path);return}await writeText(state.root,path,content);changedFiles.push(path)};
      await emit('data.json',JSON.stringify(publicData,null,2)+'\n');await advance();
      // Homepage: all editorial/product content is emitted directly into HTML.
      let home=await readText(state.root,`${theme}/index.html`);home=generatorChrome(home,data,'home');
      const slides=data.heroSlides.slice(0,4);const first=slides[0]||{};const heroCopy=slides.map((slide,i)=>`<div data-hero-copy id="heroSlideCopy${i}" ${i?'hidden':''}><div class="eyebrow"><span class="status-dot"></span>${genEsc(slide.eyebrow||'OPEN HARDWARE · RASPBERRY PI CM5')}</div><h1>${genEsc(slide.title||'Open hardware.')}<br><em>${genEsc(slide.highlight||'Pocket-sized Linux.')}</em></h1><p class="hero-lead">${genEsc(slide.description||site.description||'')}</p><div class="hero-actions">${(slide.actions||[]).map(a=>`<a class="btn btn-${genEsc(a.style||'ghost')}" href="${genEsc(genHref(a.url))}">${genIcon(a.icon)}${genEsc(a.label)}</a>`).join('')}</div><div class="hero-meta">${(slide.meta||[]).map((x,j)=>`<span><b>${String(j+1).padStart(2,'0')}</b>${genEsc(x)}</span>`).join('')}</div></div>`).join('');
      home=generatorReplaceId(home,'heroCopy',heroCopy);home=home.replace(/<img id="heroImage"[^>]*>/i,`<img id="heroImage" src="/${genEsc(first.image||'')}" alt="${genEsc(first.alt||first.title||'piBrick')}">`);home=generatorReplaceId(home,'heroDots',slides.map((s,i)=>`<button type="button" class="${i===0?'active':''}" data-hero-slide="${i}" aria-label="Go to slide ${i+1}" data-src="/${genEsc(s.image||'')}" data-alt="${genEsc(s.alt||s.title||'piBrick')}"></button>`).join(''));
      home=generatorReplaceId(home,'modelCards',models.map(m=>`<a class="model-card" href="/model/${encodeURIComponent(m.id)}/"><div class="model-card-image"><img src="/${genEsc(m.cardImage)}" alt="${genEsc(m.name)}"></div><div class="model-card-content"><span class="tag">${genEsc(m.status)}</span><h3>${genEsc(m.name)}</h3><p>${genEsc(m.summary)}</p><span class="card-link">View model ${genIcon('arrow_forward')}</span></div></a>`).join(''));
      home=generatorReplaceId(home,'articlesGrid',posts.slice(0,6).map(generatorArticleCard).join(''));
      home=generatorReplaceId(home,'linksGrid',data.links.map(l=>`<a class="resource" href="${genEsc(genHref(l.url))}" target="_blank" rel="noopener"><div class="icon">${generatorBrandIcon(l.icon||l.title)}</div><h3>${genEsc(l.title)}</h3><p>${genEsc(l.description)}</p></a>`).join(''));
      home=generatorReplaceId(home,'questionsList',data.quickQuestions.map(q=>`<div class="faq"><button type="button" aria-expanded="false"><span>${genEsc(q.q)}</span><span class="icon">${genIcon('add')}</span></button><div class="faq-answer">${genEsc(q.a)}</div></div>`).join(''));
      home=generatorReplaceId(home,'buyGrid',generatorBuyCards(models[0]?.buy));home=home.replace('href="model.html?id=pocketcm5"','href="/model/pocketcm5/"').replace('href="/post/"','href="/post/"');home=generatorSEO(home,data,{title:site.seo?.title||`${site.name||'piBrick'} — ${site.tagline||''}`,description:site.seo?.description||site.description,path:'/'});await emit('index.html',home);await advance();
      // Model listing and detail pages.
      let modelIndex=`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Models — ${genEsc(site.name||'piBrick')}</title><link rel="stylesheet" href="/www/web.css"><link rel="icon" href="/www/img/pibrick-logo.svg"><link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&family=Space+Grotesk:wght@500;600;700&display=swap" rel="stylesheet"><link href="https://fonts.googleapis.com/css2?family=Material+Symbols+Rounded:opsz,wght,FILL,GRAD@20..48,500,0,0" rel="stylesheet"></head><body>${generatorHeader(data,'models')}<main><section class="page-hero section-pad"><div class="container"><div class="kicker">PIBRICK HARDWARE</div><h1>Models.</h1><p>Explore the piBrick handheld computer family.</p></div></section><section class="section-pad"><div class="container"><div class="model-grid">${models.map(m=>`<a class="model-card" href="/model/${encodeURIComponent(m.id)}/"><div class="model-card-image"><img src="/${genEsc(m.cardImage)}" alt="${genEsc(m.name)}"></div><div class="model-card-content"><span class="tag">${genEsc(m.status)}</span><h3>${genEsc(m.name)}</h3><p>${genEsc(m.summary)}</p><span class="card-link">View model ${genIcon('arrow_forward')}</span></div></a>`).join('')}</div></div></section></main>${generatorFooter(data)}<script src="/www/web.js" defer></script></body></html>`;modelIndex=generatorSEO(modelIndex,data,{title:`Models — ${site.name||'piBrick'}`,description:'Explore the piBrick handheld computer family.',path:'/model/'});await emit('model/index.html',modelIndex);
      for(const m of models){const md=`.cms/data/models/${m.id}.md`;const body=await generatorExists(md)?renderMarkdownPreview(await readText(state.root,md)):'';let html=await readText(state.root,`${theme}/model.html`);html=generatorChrome(html,data,'model',m.id);html=html.replace('<main id="modelPage"></main>',`<main id="modelPage">${generatorModelHTML(m,body,downloads)}</main>`);html=generatorSEO(html,data,{title:`${m.name} — ${site.name||'piBrick'}`,description:m.summary||site.description,path:`/model/${m.id}/`,image:m.hero,imageAlt:m.name});html=html.replace(/href="#([^"]+)"/g,(_,anchor)=>`href="/model/${encodeURIComponent(m.id)}/#${anchor}"`);await emit(`model/${m.id}/index.html`,html)}await advance();
      // Article listing and fully rendered Markdown article pages.
      let postIndex=await readText(state.root,`${theme}/articles.html`);postIndex=generatorChrome(postIndex,data,'articles');postIndex=generatorReplaceId(postIndex,'allArticles',posts.map(generatorArticleCard).join(''));postIndex=postIndex.replace('Markdown-powered notes loaded from the static content folder.','News, announcements and project updates from piBrick.');postIndex=generatorSEO(postIndex,data,{title:`Posts — ${site.name||'piBrick'}`,description:'News, announcements and project updates from piBrick.',path:'/post/'});await emit('post/index.html',postIndex);
      const postCategories=[...new Set(posts.map(p=>String(p.category||'post').trim()).filter(Boolean))].sort((a,b)=>a.localeCompare(b));const postTags=[...new Set(posts.flatMap(p=>(p.tags||[]).map(t=>String(t).trim())).filter(Boolean))].sort((a,b)=>a.localeCompare(b));const taxonomyPage=(label,value,items,path)=>{let html=generatorChrome(`<!doctype html><html lang="${genEsc(site.language||'en')}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="theme-color" content="#080808"><title>${genEsc(label)} — ${genEsc(site.name||'piBrick')}</title><link rel="icon" href="/www/img/pibrick-logo.svg"><link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin><link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&family=Space+Grotesk:wght@500;600;700&display=swap" rel="stylesheet"><link href="https://fonts.googleapis.com/css2?family=Material+Symbols+Rounded:opsz,wght,FILL,GRAD@20..48,500,0,0" rel="stylesheet"><link rel="stylesheet" href="/www/web.css"></head><body data-page="articles"><header class="site-header" id="top"><div id="siteHeaderMount"></div></header><main><section class="page-hero section-pad"><div class="container"><div class="kicker">POST ARCHIVE</div><h1>${genEsc(label)}.</h1><p>Posts filed under ${genEsc(value)}.</p></div></section><section class="section-pad"><div class="container"><div class="article-grid">${items.map(generatorArticleCard).join('')}</div></div></section></main><footer class="site-footer"></footer><script src="/www/web.js" defer></script></body></html>`,data,'articles');return generatorSEO(html,data,{title:`${label} — ${site.name||'piBrick'}`,description:`Posts filed under ${value}.`,path})};for(const category of postCategories){const key=slugify(category);const items=posts.filter(p=>String(p.category||'post').toLowerCase()===category.toLowerCase());await emit(`post/category/${key}/index.html`,taxonomyPage(`Category: ${category}`,category,items,`/post/category/${key}/`))}for(const tag of postTags){const key=slugify(tag);const items=posts.filter(p=>(p.tags||[]).some(t=>String(t).toLowerCase()===tag.toLowerCase()));await emit(`post/tag/${key}/index.html`,taxonomyPage(`Tag: ${tag}`,tag,items,`/post/tag/${key}/`))}
      for(const post of posts){const body=renderMarkdownPreview(await readText(state.root,`.cms/data/posts/${post.slug}.md`));let html=await readText(state.root,`${theme}/article.html`);html=generatorChrome(html,data,'article');html=generatorReplaceId(html,'articleHeader',`<div class="article-head"><div class="date">${genEsc(post.category||'post')} · ${genDate(post.date)}</div><h1>${genEsc(post.title)}</h1><p>${genEsc(post.excerpt||'')}</p><img class="article-cover" src="/assets/img/post/${genEsc(post.slug)}.jpg" alt="${genEsc(post.title)}"></div>`);html=generatorReplaceId(html,'articleContent',body);const postTaxonomy=`<div class="post-taxonomy">${post.category?`<a class="post-category-link" href="/post/category/${encodeURIComponent(slugify(post.category))}/">${genEsc(post.category)}</a>`:''}${(post.tags||[]).map(tag=>`<a class="post-taxonomy-link" href="/post/tag/${encodeURIComponent(slugify(tag))}/">#${genEsc(tag)}</a>`).join('')}</div>`;const relatedPosts=(post.related||[]).map(slug=>posts.find(item=>item.slug===slug&&item.published!==false)).filter(Boolean);const relatedHTML=relatedPosts.length?`<section class="related-posts section-pad"><div class="kicker">KEEP EXPLORING</div><h2>Related posts.</h2><div class="article-grid">${relatedPosts.map(generatorArticleCard).join('')}</div></section>`:'';html=html.replace('<div id="postComments"></div>',`${postTaxonomy}${relatedHTML}<div id="postComments"></div>`);
        const disqusShortname=String(site.advanced?.disqusShortname||'').trim();
        let commentsHTML='';
        if(disqusShortname && post.allowComments !== false){
          if(!/^[a-z0-9-]+$/i.test(disqusShortname))throw new Error('Invalid Disqus shortname in Settings → Advanced.');
          const postURL=generatorAbsoluteURL(site,`/post/${post.slug}.html`);
          const postIdentifier=`pibrick-post-${post.slug}`;
          commentsHTML=`<section class="post-comments section-pad" aria-label="Post comments"><div class="container narrow"><div class="kicker">COMMUNITY DISCUSSION</div><h2>Comments.</h2><div id="disqus_thread"></div><noscript>Please enable JavaScript to view the <a href="https://disqus.com/?ref_noscript">comments powered by Disqus.</a></noscript></div></section><script>/* Disqus Universal Embed Code — values are supplied by the CMS. */var disqus_config=function(){this.page.url=${JSON.stringify(postURL)};this.page.identifier=${JSON.stringify(postIdentifier)};};(function(){var host=window.location.hostname;if(host==='localhost'||host==='127.0.0.1'||host==='::1'){window.disqus_developer=1;}var d=document,s=d.createElement('script');s.src='https://${disqusShortname}.disqus.com/embed.js';s.setAttribute('data-timestamp',+new Date());(d.head||d.body).appendChild(s);})();</script>`;
        }
        html=generatorReplaceId(html,'postComments',commentsHTML);
        const articleURL=generatorAbsoluteURL(site,`/post/${post.slug}.html`);const articleImage=post.socialImage||`/assets/img/post/${post.slug}.jpg`;
        const articleSchema={'@context':'https://schema.org','@type':'BlogPosting',headline:post.title,description:post.seoDescription||post.excerpt||'',datePublished:post.date,dateModified:post.modified||post.date,mainEntityOfPage:articleURL,url:articleURL,image:generatorAbsoluteURL(site,articleImage),author:{'@type':'Person',name:site.author||site.name||'piBrick'},publisher:{'@type':'Organization',name:site.name||'piBrick',url:generatorAbsoluteURL(site,'/')},articleSection:post.category||'post',keywords:(post.tags||[]).join(', ')};
        html=generatorSEO(html,data,{title:post.seoTitle||`${post.title} — ${site.name||'piBrick'}`,description:post.seoDescription||post.excerpt||site.description,path:`/post/${post.slug}.html`,image:articleImage,imageAlt:post.title,type:'article',schema:articleSchema});await emit(`post/${post.slug}.html`,html)}await advance();
      // Downloads are static cards; JS only filters already-rendered cards.
      const categories=[...new Set(downloads.map(d=>d.category).filter(Boolean))].sort();const modelOptions=models.map(m=>`<option value="${genEsc(m.id)}">${genEsc(m.name)}</option>`).join('');const downloadHtml=`<!doctype html><html lang="${genEsc(site.language||'en')}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Downloads — ${genEsc(site.name||'piBrick')}</title><link rel="stylesheet" href="/www/web.css"><link rel="icon" href="/www/img/pibrick-logo.svg"><link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&family=Space+Grotesk:wght@500;600;700&display=swap" rel="stylesheet"><link href="https://fonts.googleapis.com/css2?family=Material+Symbols+Rounded:opsz,wght,FILL,GRAD@20..48,500,0,0" rel="stylesheet"></head><body>${generatorHeader(data,'downloads')}<main><section class="section-pad"><div class="container"><div class="section-head"><div><div class="kicker">SUPPORT RESOURCES</div><h1>Downloads.</h1><p>Firmware, documentation, software and other piBrick resources.</p></div></div><div class="download-toolbar"><input id="downloadSearch" type="search" placeholder="Search downloads…" aria-label="Search downloads"><select id="downloadCategory"><option value="">All categories</option>${categories.map(c=>`<option value="${genEsc(c)}">${genEsc(c.replace(/-/g,' '))}</option>`).join('')}</select><select id="downloadModel"><option value="">All models</option>${modelOptions}</select></div><div id="downloadCount" class="download-count">${downloads.length} downloads</div><div id="downloadGrid" class="download-grid">${downloads.map(d=>generatorDownloadCard(d,models)).join('')}</div></div></section></main>${generatorFooter(data)}<script src="/www/web.js" defer></script></body></html>`;const finalDownloadHtml=generatorSEO(downloadHtml,data,{title:`Downloads — ${site.name||'piBrick'}`,description:'Firmware, documentation, software and other piBrick resources.',path:'/download/'});await emit('download/index.html',finalDownloadHtml);await advance();
      for(const item of pages){const body=renderMarkdownPreview(await readText(state.root,`.cms/data/pages/${item.slug}.md`));await emit(`${item.slug}.html`,generatorStaticShell(item.title,body,data,item))}
      await emit('article.html',generatorRedirect('/post/','article'));await emit('articles.html',generatorRedirect('/post/'));await emit('model.html',generatorRedirect('/model/','model'));await advance();
      // Search-engine files are generated from the same published page inventory.
      const siteOrigin=(()=>{let raw=String(site.domain||cmsSite.domain||'https://pibrick.net').trim();if(!/^https?:\/\//i.test(raw))raw='https://'+raw;try{return new URL(raw).origin}catch{return 'https://pibrick.net'}})();
      const sitemapEntries=[{path:'/',date:''},{path:'/model/',date:''},{path:'/post/',date:posts[0]?.modified||posts[0]?.date||''},{path:'/download/',date:''},...models.map(m=>({path:`/model/${m.id}/`,date:m.modified||''})),...posts.map(p=>({path:`/post/${p.slug}.html`,date:p.modified||p.date||''})),...postCategories.map(c=>({path:`/post/category/${slugify(c)}/`,date:''})),...postTags.map(t=>({path:`/post/tag/${slugify(t)}/`,date:''})),...pages.map(p=>({path:`/${p.slug}.html`,date:p.lastUpdated||''}))];
      const uniqueSitemapEntries=[...new Map(sitemapEntries.map(item=>[item.path,item])).values()];
      const sitemap=`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${uniqueSitemapEntries.map(item=>`  <url><loc>${genEsc(siteOrigin+item.path)}</loc>${/^\d{4}-\d{2}-\d{2}$/.test(item.date)?`<lastmod>${item.date}</lastmod>`:''}</url>`).join('\n')}\n</urlset>\n`;
      const robots=site.advanced?.allowIndexing===false?`User-agent: *\nDisallow: /\n`:`User-agent: *\nAllow: /\n\nSitemap: ${siteOrigin}/sitemap.xml\n`;
      const rssItems=posts.slice(0,50).map(post=>{const link=generatorAbsoluteURL(site,`/post/${post.slug}.html`);const pubDate=post.date?new Date(`${post.date}T00:00:00Z`).toUTCString():'';return `    <item><title>${genEsc(post.title)}</title><link>${genEsc(link)}</link><guid isPermaLink="true">${genEsc(link)}</guid><description>${genEsc(post.seoDescription||post.excerpt||'')}</description>${pubDate?`<pubDate>${pubDate}</pubDate>`:''}<category>${genEsc(post.category||'post')}</category>${(post.tags||[]).map(tag=>`<category>${genEsc(tag)}</category>`).join('')}</item>`}).join('\n');
      const feed=`<?xml version="1.0" encoding="UTF-8"?>\n<rss version="2.0"><channel><title>${genEsc(site.name||'piBrick')} Posts</title><link>${genEsc(siteOrigin)}/post/</link><description>${genEsc(site.seo?.description||site.description||'Latest posts')}</description><language>${genEsc(site.language||'en')}</language><lastBuildDate>${new Date().toUTCString()}</lastBuildDate>\n${rssItems}\n</channel></rss>\n`;
      await emit('sitemap.xml',sitemap);await emit('robots.txt',robots);await emit('feed.xml',feed);await advance();
      // Guardrail: generated pages must contain their actual HTML content, never an embedded CMS JSON payload.
      for(const file of generated){const output=await readText(state.root,file);if(/id=[\"']pibrick-data[\"']|<script[^>]+type=[\"']application\/json/i.test(output))throw new Error(`Generated page ${file} still contains an embedded JSON content block.`);}
      // Remove only known legacy generator artifacts from the previous data-driven build.
      try{const oldApp=await readText(state.root,'assets/js/app.js');if(oldApp.includes('pibrick-data')||oldApp.includes('DATA_URL'))await deletePath(state.root,'assets/js/app.js')}catch{}
      const removeLegacyDirectory=async(path,allowed)=>{try{const parts=path.split('/'),name=parts.pop(),parent=await getDirectory(state.root,parts.join('/')),dir=await parent.getDirectoryHandle(name);const inspect=async(handle,prefix='')=>{for await(const [entryName,entry] of handle.entries()){const rel=prefix?`${prefix}/${entryName}`:entryName;if(entry.kind==='directory'){if(!allowed(rel,true))return false;if(!await inspect(entry,rel))return false}else if(!allowed(rel,false))return false;}return true};if(await inspect(dir))await parent.removeEntry(name,{recursive:true})}catch(e){if(e.name!=='NotFoundError')console.warn('Legacy directory cleanup skipped:',path,e)}};
      await removeLegacyDirectory('data',(rel,isDir)=>isDir?['posts','models','pages'].includes(rel):['site.json','models.json','posts.json','downloads.json','pages.json','slideshow.json','gallery.json'].includes(rel));
      await removeLegacyDirectory('content',(rel,isDir)=>isDir?['posts','models','pages'].includes(rel):/^(posts|models|pages)\/.+\.md$/.test(rel));
      const protectedPath=p=>p==='www'||p.startsWith('www/')||p==='assets/img'||p.startsWith('assets/img/')||p==='assets/files'||p.startsWith('assets/files/')||p==='3d'||p.startsWith('3d/')||p==='.cms'||p.startsWith('.cms/');const stale=(Array.isArray(oldManifest.files)?oldManifest.files:[]).filter(f=>!generated.has(f)&&!protectedPath(f));for(const f of stale){try{await deletePath(state.root,f)}catch(e){console.warn('Could not remove obsolete generated file',f,e)}}await writeText(state.root,manifestPath,JSON.stringify({generatorVersion:'0.10.0',generatedAt:new Date().toISOString(),sourceHash:await generatorSourceFingerprint(),files:[...generated].sort(),hashes:nextHashes},null,2)+'\n');await advance();show(true);
      $('#generator-report').innerHTML+=generatorPanel('Generation summary',`${changedFiles.length} updated · ${skippedFiles.length} unchanged · ${stale.length} obsolete removed`,`<div class="generator-success"><b>✓ Static HTML generation complete.</b><p>${changedFiles.length} pages written; ${skippedFiles.length} unchanged pages skipped. ${forceFull?'Full rebuild was forced.':'Incremental mode was used.'} Editorial pages remain static HTML. The dedicated /data.json file powers only gallery, videos, testimonials, Explore menu and footer through www/web.js; it is independently hash-tracked and can be updated without regenerating HTML.</p><ul><li>Homepage: index.html</li><li>Models: model/ (${models.length} detail pages)</li><li>Posts: post/ (${posts.length} detail pages, ${postCategories.length} categories, ${postTags.length} tags)</li><li>Downloads: download/index.html</li><li>Static pages: ${pages.length}</li><li>Legacy redirects: article.html, articles.html, model.html</li></ul><p>Obsolete generated HTML pages removed: ${stale.length}. www/ and source assets were untouched.</p></div>`);toast(`Updated ${changedFiles.length} pages; skipped ${skippedFiles.length} unchanged.`,'success');refreshGeneratorTracking().catch(()=>{});
    }catch(error){$('#generator-report').insertAdjacentHTML('beforeend',`<div class="notice notice-warning" style="margin-top:14px"><b>Generation stopped</b><br>${escapeHTML(error.message)}</div>`);toast(`Website generation failed: ${error.message}`,'error')}finally{state.busy=false;button.disabled=false;button.textContent='Generate modified pages'}
  }

  const sections = {
    posts: { title: 'Posts', description: 'Manage news, announcements, articles and project updates.', icon: '▤', items: ['Post list and category filters', 'Markdown editor with live preview', 'Automatic slug and cover-image naming', 'Publication status and dates'] },
    models: { title: 'Models', description: 'Manage piBrick PocketCM5, Slide and future hardware models.', icon: '▣', items: ['General product information and long-form Markdown content', 'Highlights and specifications', 'Purchase options and links', 'Gallery, videos and FAQ'] },
    homepage: { title: 'Homepage', description: 'Manage the content sections displayed on the piBrick homepage.', icon: '⌂', items: ['Hero slideshow and slide ordering', 'Model and post showcase', 'Community gallery and testimonials', 'Videos, quick questions and resource links'] },
    pages: { title: 'Static pages', description: 'Manage standalone pages such as Privacy Policy and Terms of Service.', icon: '▧', items: ['Compact page list with search and status filters', 'Markdown editor with live preview', 'SEO title, description and canonical URL', 'Root-level .html URLs preserved'] },
    media: { title: 'Media library', description: 'Browse assets/img/ as a file explorer. Only assets/img/media/ is editable; post, model, community and slideshow images are protected.', icon: '▧', items: ['Browse post, model, community, slideshow and media folders', 'Upload and organize general media', 'Protect content-managed post, model, community and slideshow images', 'Insert media images directly into Markdown'] },
    settings: { title: 'Settings', description: 'Configure website identity, navigation, categories and generation defaults.', icon: '⚙', items: ['Website name, tagline, domain and author', 'Navigation and footer links', 'Post categories', 'Fallback images and site defaults'] },
    generator: { title: 'Website generator', description: 'Validate source content and regenerate the complete static website.', icon: '⟳', items: ['Validate project data and content', 'Render reusable templates and partials', 'Generate homepage, posts, models and static pages', 'Update robots.txt and sitemap.xml'] }
  };

  function renderSection(route) {
    const section = sections[route];
    page.innerHTML = `
      <div class="page-heading"><div><div class="eyebrow">WORKSPACE</div><h1>${section.title}</h1><p>${section.description}</p></div>${route === 'generator' ? '<span class="status-tag tag-neutral">Full generation</span>' : ''}</div>
      <div class="notice notice-info"><b>Foundation build</b> — Filesystem connection, project identification and source validation are implemented. This section is part of the approved CMS design and will be enabled in the next implementation milestone.</div>
      <div class="section-grid">${section.items.map((item, index) => `<div class="section-card"><div class="section-card-icon">${section.icon}</div><h3>${escapeHTML(item)}</h3><p>${route === 'generator' ? 'Planned generator capability.' : 'Planned CMS editing capability.'}</p></div>`).join('')}</div>
      <section class="panel" style="margin-top:17px"><div class="panel-header"><div><h2 class="panel-title">Connected source</h2><div class="panel-subtitle">This section will read and write directly to your selected local project.</div></div><span class="status-tag tag-success">Filesystem ready</span></div><div class="project-row"><span class="project-icon">▱</span><div class="project-row-main"><b>${escapeHTML(state.root.name)}</b><small>Selected CMS workspace</small></div><span class="code-chip">read / write</span></div></section>`;
  }

  function renderRoute(route) {
    if (!state.root || !state.data) return showConnectScreen();
    state.route = route;
    document.querySelectorAll('.nav-item').forEach(item => item.classList.toggle('active', item.dataset.route === route));
    const label = route === 'dashboard' ? 'Dashboard' : (route === 'downloads' ? 'Downloads' : (sections[route]?.title || 'Dashboard'));
    $('#breadcrumb-current').textContent = label;
    if (route === 'dashboard') renderDashboard(); else if (route === 'posts') renderPosts(); else if (route === 'models') renderModels(); else if (route === 'homepage') renderHomepage(); else if (route === 'pages') renderPages(); else if (route === 'downloads') renderDownloads(); else if (route === 'media') renderMedia(); else if (route === 'settings') renderSettings(); else if (route === 'generator') renderGenerator(); else renderSection(route);
    page.scrollTop = 0;
  }

  function navigate(route) {
    if (!state.root) return showConnectScreen();
    if (route !== 'dashboard' && route !== 'downloads' && !sections[route]) return;
    location.hash = route;
    renderRoute(route);
    $('#sidebar').classList.remove('open');
  }

  function bindNavigation() {
    document.addEventListener('click', event => {
      const link = event.target.closest('[data-route]');
      if (!link) return;
      event.preventDefault();
      navigate(link.dataset.route);
    });
    window.addEventListener('hashchange', () => {
      const route = location.hash.slice(1) || 'dashboard';
      if (state.root && (route === 'dashboard' || route === 'downloads' || sections[route])) renderRoute(route);
    });
    $('#reconnect-button').addEventListener('click', chooseFolder);
    $('#mobile-menu').addEventListener('click', () => $('#sidebar').classList.toggle('open'));
    $('#preview-website')?.addEventListener('click', () => { window.open('../', '_blank', 'noopener,noreferrer'); });
  }

  async function boot() {
    bindNavigation();
    await restoreConnection();
    if (state.root) {
      const route = location.hash.slice(1);
      if (route && (route === 'dashboard' || route === 'downloads' || sections[route])) renderRoute(route);
    }
  }

  boot().catch(error => {
    console.error(error);
    showConnectScreen(`CMS startup failed: ${error.message}`);
  });
})();
