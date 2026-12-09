# piBrick CMS

Open `index.html` in Chrome or Edge, choose the workspace root, and grant read/write access.

## Workspace structure

- `.cms/` — CMS application, source data and templates.
- `www/` — pre-created, static public website design/runtime: `web.css`, `web.js`, fonts and theme images. The generator never modifies this folder.
- `assets/img/` — CMS-managed public content images; referenced directly by generated HTML.
- `assets/files/` — hosted download files; referenced directly by generated HTML.
- `3d/` — preserved 3D viewer files.

The CMS validates the required `.cms/data/models/`, `assets/img/`, `www/`, `www/img/` and `3d/` directories. Older `shared-assets/...` and `assets/images/...` paths are normalized to `assets/img/...` when read or written.


Brand icon assets used by the Resource Links icon selector are stored in `www/discord.svg` and `www/github.svg`. Keep these files in place when moving or deploying the CMS workspace.


### Homepage editing (v0.4.6)
Homepage collections open as compact overviews. Use **Edit** on a card or list item to open its focused editor. Slides, videos, gallery photos and resource links use grids; Quick Questions and Testimonials use lists. Use **Save changes** to write edits to the CMS content files.


### Static pages management (v0.5.0)

Static page metadata is stored in `.cms/data/pages.json`; each page body is stored in `.cms/data/pages/{slug}.md`. The editor supports search, publication-status filtering, create/edit/delete, Markdown live preview, SEO title and description, canonical URL, social image path, and last-updated date. Generated public filenames retain the existing root-level `/{slug}.html` convention (for example, `/privacy.html` and `/terms.html`).


### Static page URL protection (v0.5.1)

Static page slugs are checked before saving. The `index`, `404`, and `500` slugs are reserved. The CMS also scans the selected workspace root and rejects a new page slug if a matching root-level `.html` file already exists. Enter slugs without the `.html` extension. Existing pages may continue editing their own matching generated HTML file.

### Media Library (v0.6.5)

The Media Library browses `assets/img/` as a folder explorer. Only `assets/img/media/` supports upload, folder creation, rename and deletion (unused files only). Post, model, community and slideshow folders are read-only in Media Library. Markdown image picker scans only `assets/img/media/` and opens as a folder explorer when the search field is empty; typing a query searches all media folders. Markdown editors provide Edit-only, Preview-only, side-by-side and fullscreen modes. Selected images are inserted as `![alt](assets/img/...)` references. A YouTube toolbar popup accepts standard video, youtu.be, embed, and Shorts URLs and inserts a responsive YouTube iframe.

## Media asset folder policy (v0.6.2)

- `assets/img/post/` contains post cover images managed by Posts CMS. Media Library is read-only for this folder.
- `assets/img/model/pocketcm5/` and `assets/img/model/slide/` contain product-model imagery managed by Models CMS. Media Library is read-only for these folders. Shared model diagrams may live directly under `assets/img/model/`.
- `assets/img/community/` contains homepage community gallery images managed by Homepage CMS. Media Library is read-only for this folder.
- `assets/img/slideshow/` contains homepage hero slideshow images managed by Homepage CMS. Media Library is read-only for this folder.
- `assets/img/media/` is the editable general-purpose Media Library. Uploads and user-created folders are restricted to this tree.
- `assets/img/` is a navigation-only root. It contains the protected content folders (`post/`, `model/`, `community/`, `slideshow/`) and editable `media/`; uploads are not allowed at this level.
- Markdown image picker searches only `assets/img/media/`.
- Community and slideshow images can be added/replaced through Homepage CMS, but cannot be renamed or deleted through Media Library.

### Linux / Apache image permissions (v0.6.5)

The browser File System Access API may create uploaded files with Linux mode `0600`. Browsers do not provide a `chmod` API, so on Linux keep the included permission watcher running while using the CMS:

```bash
sudo apt install inotify-tools
cd /path/to/pibrick-cms
./.cms/scripts/watch-media-permissions.sh
```

The watcher first normalizes existing `assets/img/` files to `0664` and directories to `0775`, then applies those modes to newly uploaded or modified files after the browser closes each write. This makes images readable by Apache when the website directory is otherwise traversable. Run the watcher as the same Linux account that owns the website files; do not run it as root unless the project files are root-owned.


### Markdown Media Picker asset browsing (v0.6.7)

The Markdown Media Picker now browses the complete `assets/img/` tree, including protected `post/`, `model/`, `community/`, and `slideshow/` folders as well as editable `media/`. Images in all these locations can be inserted into Markdown; the picker remains read-only and does not change folder permissions or ownership. Breadcrumbs start at `img/`, and search covers every image below `assets/img/`.

### Media Picker breadcrumb fix (v0.6.6)

Fixed breadcrumb construction so the Media Library root is shown once (`media`), and nested paths are built relative to `assets/img/media/`. This prevents navigation into invalid paths such as `assets/img/media/media/...`.


### Model long-form Markdown content (v0.6.8)

Each product model has an optional long-form content body stored separately from `models.json` at `.cms/data/models/{id}.md`, following the same source-file pattern as Posts and Static Pages. Open **Models → Edit model → Model content** to write Markdown with live preview, formatting tools, image insertion from `assets/img/`, and YouTube video/Short embeds. Saving a model writes both its structured metadata to `.cms/data/models.json` and its Markdown body to the matching `{id}.md` file. Deleting a model also deletes its Markdown body; its image files are retained. The model page template exposes the rendered body through `{{model.content}}`, so the website generation step should convert this Markdown file to HTML and supply it as `model.content`.


### Tabbed model editor (v0.6.11)

The model editor uses Homepage-style tabs: **General**, **Content**, **Detail**, **FAQ**, **Buy Option**, **Gallery**, and **Video**. Highlights and specifications share the Detail tab. FAQ has its own tab. The model image controls remain fixed in the right-hand sidebar across all tabs, and the existing model data schema and save workflow are unchanged.


### Model editor General tab refinement (v0.6.12)

The **General** tab now contains three separate cards in this order: **General** (identity and summary), **Highlights**, and **Specifications**. Each card has clear vertical spacing. Highlights and Specifications are no longer a separate tab; **FAQ** remains on its own tab. The right-side Images sidebar remains persistent. No model JSON fields or save behavior changed.

## Downloads module

The Downloads module manages support resources such as firmware, documentation, software, operating-system images, drivers, tools, source code and other files.

- Metadata is stored in `.cms/data/downloads.json`.
- Each record can link to multiple model IDs in its `models` array. An empty array means the download is general-purpose.
- `sourceType: "upload"` stores the uploaded binary at `assets/files/{slug}/file.{ext}` and records the original filename and byte size.
- `sourceType: "url"` stores an external HTTP(S) URL plus a manually supplied filename and byte size.
- `status` is either `published` or `draft`.
- Deleting a hosted download removes its `assets/files/{slug}/` directory. Deleting an external-link record does not affect the remote file.

The website generator can use `downloads.json` to publish the download directory and to show model-linked downloads on individual model pages. The CMS module manages source metadata and files; public-page rendering is a separate generator capability.

## Website Generator v0.8.3

The generator renders all visible website content directly into static HTML during generation. Homepage sections, model specifications and highlights, article Markdown, static pages, downloads, navigation and footer markup are written as HTML. Generated pages do not contain `pibrick-data` JSON script blocks and do not depend on JavaScript to create content in the DOM.

`www/web.css`, `www/web.js`, fonts and theme images are pre-created website design/runtime files. The generator never creates, copies, overwrites, or deletes anything in `www/`. The small `www/web.js` runtime is limited to interaction behavior such as navigation dropdowns, mobile menu, theme switching, FAQ accordions, image/video lightboxes, hero slide switching, and filtering already-rendered download cards.

The generator writes only HTML pages plus `.cms/generator-manifest.json`. It does not create `data/`, `content/`, `app.js`, `web.js`, or `web.css`. A guarded migration removes the known old `assets/js/app.js` runtime and legacy `data/` or `content/` directories only when their contents match the previous generator's known file layout. Existing assets, 3D viewer files, and unrelated files are preserved.


## Homepage rendering fixes v0.8.5

Homepage gallery photos are shuffled at generation time and limited to six; testimonials are shuffled at generation time and limited to four. Resource cards and the Discord navigation action use the supplied `www/discord.svg` and `www/github.svg` as CSS masks, so their fill follows the surrounding `currentColor`. The hero grid is explicitly constrained to a two-column desktop composition and a deliberate single-column mobile composition. The HTML fragment replacement routine now correctly ignores void elements (notably `<br>` and `<img>`), preventing it from consuming ancestor closing tags and corrupting the generated document structure.


### v0.8.6 incremental generation

The Website Generator now compares generated HTML content with hashes in `.cms/generator-manifest.json`. Unchanged files are not rewritten; changed or missing files are written, and obsolete generator-owned pages are removed. Use **Force full rebuild** to rewrite all generated pages. Gallery and testimonial ordering is stable for unchanged source data so incremental checks do not create needless diffs. Model FAQ and homepage slideshow controls also have light-theme contrast fixes.

## CMS stability milestone v0.9.0

### Generator validation

The Website Generator validation now checks duplicate/invalid post, model, page and download slugs; required post/model fields; missing Markdown source files; malformed published external download URLs; unbalanced Markdown code fences; and missing local `assets/img/` references. Validation is a pre-publish check and does not modify source files.

### Media audit

Use **Generator → Media audit → Scan media usage** to scan image files under `assets/img/` against CMS JSON and Markdown sources. The report separates referenced, unused and missing image paths. Post cover paths are included because the public post template uses the conventional `assets/img/post/{slug}.jpg` location. The audit is read-only: it never deletes or moves files. Review unused images before removing them in Media Library.

### Generation tracking

The generator manifest now records generator version `0.9.0`, the last full generation timestamp, generated output paths and hashes, plus a source fingerprint. The Generator screen displays tracked output count and whether CMS source has changed since the last full HTML generation. Run **Generate modified pages** to publish source changes; **Update data.json only** remains independent and does not regenerate HTML.


## CMS milestone v0.9.1 — Preview & backup

### Full-page content previews

Post, Model and Static Page editors provide a **Preview** action beside Save. The preview uses the same public theme templates and content renderers as website generation, and includes current unsaved field and Markdown values. The public stylesheet and local image assets are embedded into the preview document so it can be opened from the CMS local-file workflow. Model previews use a placeholder for the 3D viewer; the actual 3D scene remains available on the generated site. Previews do not save CMS content or generate website files.

### CMS backup and restore

Open **Website Generator → Backup & restore**. Create Backup exports `.cms/data/`, `assets/img/` and `assets/files/`, including JSON, Markdown and binary assets. Restore checks the backup format, allowed path roots, path traversal, required JSON files and JSON top-level structures before writing. Matching files are replaced; files absent from the backup are left untouched. Application code, templates, `www/`, generated HTML and `3d/` are excluded from both backup writes and restore writes.

The portable backup is a JSON file containing base64-encoded file contents. Large asset libraries can produce large files and use substantial browser memory. Keep backups outside the website workspace. Restore is not an atomic filesystem transaction: avoid closing the browser or interrupting the process while files are being written.


## Website discovery & SEO (v0.10.0)

- Post editor now supports optional SEO title, SEO description and social-sharing image overrides. Empty fields fall back to the post title, excerpt and cover image.
- Generated post pages include canonical URLs, Open Graph/Twitter metadata and Schema.org `BlogPosting` JSON-LD with publication dates, author, publisher, category and tags.
- Google site-verification metadata from Website Settings is emitted into generated pages.
- `allowIndexing` controls both page-level robots metadata and generated `robots.txt`; disabling indexing emits `noindex, nofollow` and blocks crawling in `robots.txt`.
- Generates `/feed.xml` (RSS 2.0) with the latest 50 published posts and adds RSS autodiscovery links to generated HTML pages.
- Sitemap entries include `lastmod` when a valid source date is available. Draft posts are excluded.
- Run **Website Generator → Generate website** after changing SEO settings or post metadata.
