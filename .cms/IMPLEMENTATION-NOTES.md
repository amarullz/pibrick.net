# Implementation notes

## v0.3.0 — Models management

Implemented: model listing and search, status filtering, create/edit/delete, general product information, highlights, label/value specifications, purchase options JSON editor, gallery/videos/FAQ JSON editors, multi-image gallery upload, hero/card/specifications image replacement, JPEG conversion, and synchronized writes to both `data/models.json` and `.cms/data/models.json`. The editor preserves the field names and nested data shape consumed by the existing public website. Deleting a model removes its data record but intentionally leaves image files untouched.

## v0.2.0 — Posts management

Implemented: posts listing, title/excerpt search, category/status filters, create/edit/delete, Markdown editor with offline preview, metadata persistence, automatic slug and URL preview, strict `{slug}.jpg` cover naming, image-to-JPEG conversion, and existing-cover migration when a slug changes.

The Markdown preview intentionally escapes raw HTML. The final website generator and production Markdown renderer are separate upcoming work.

Not yet implemented: static-page editor, media manager, settings editor, template renderer, full website generation, and deployment workflow.


## v0.3.1 — Models editor refinement

- Added local image previews using the connected website folder, with external URL previews where applicable.
- Highlights and specifications now use per-item row controls.
- Gallery, videos and FAQ now use per-item row controls with add/delete actions.
- Buy options remain JSON-editable.
- Gallery/video existing object fields are retained where possible when editing rows.
- JavaScript syntax and archive integrity validated. Full browser end-to-end testing was not completed.


## v0.4.0 — Homepage management

- Added editors for site identity, hero slideshow, homepage videos, community gallery, quick questions, resource links and testimonials.
- Hero slides support ordering, image preview/upload, action-button JSON and one-per-line metadata. The editor enforces the public site's four-slide display limit.
- Community gallery supports individual metadata editing and multiple image uploads with previews.
- Homepage edits synchronize CMS source JSON and public website JSON while preserving public-only fields such as site logo, link icons and video thumbnails where possible.
- Model and article showcases remain sourced from their respective CMS sections.
- JavaScript syntax and JSON/source-file checks passed. Chromium headless smoke testing timed out in this environment; full browser interaction testing remains unverified.

## CMS-only workspace and shared assets (v0.4.1)

The workspace no longer bundles the public website. The CMS reads and writes content only under `.cms/data/`. Binary assets are stored under `shared-assets/`, and all CMS content JSON now stores workspace-relative asset paths (`shared-assets/...`). The filesystem adapter also accepts legacy `assets/...` references for backward compatibility. The original `3d/` viewer folder (index, PocketCM5 and Slide viewers) is preserved, and workspace validation now requires the `3d/` directory. Homepage management uses tabs for Identity, Hero slides, Videos, Gallery, Quick questions, Resource links and Testimonials. YouTube thumbnail previews are derived from video URLs.


## v0.4.2 — Shared asset paths and 3D folder preservation

- Rebuilt all CMS content JSON asset references to use `shared-assets/...` paths matching the standalone workspace layout.
- Verified every JSON `shared-assets/` reference resolves to an existing file.
- Preserved the original `3d/` directory and its index, PocketCM5 viewer and Slide viewer.
- Added `3d/` to required filesystem checks so the CMS reports a missing 3D folder during workspace validation.
- Kept legacy `assets/...` path resolution for older content compatibility.


## v0.4.4 — Canonical asset and web output layout

- Replaced `shared-assets/` with the single canonical source asset directory `assets/img/`.
- Consolidated the former `images/` and `img/` trees under `assets/img/`, retaining useful subdirectories (community, models, posts, slides, etc.).
- Rebuilt all CMS JSON image references to use `assets/img/...`.
- Updated image upload, read, write and delete path handling; legacy paths from v0.4.1/v0.4.2 are normalized to `assets/img/`.
- Added `www/web.js`, `www/web.css` and `www/img/` as the generated website static-asset locations.
- Workspace validation now requires `assets/img/`, `www/`, `www/img/` and the preserved `3d/` folder.


## v0.4.4 — Resource link icons

Resource links now include an icon field with a searchable popup selector. Material Symbols Rounded icons and custom Discord/GitHub brand SVG icons are supported. Existing icon assignments are restored in the CMS site data.


## v0.4.5 — Reusable brand icon assets

- Added `www/discord.svg` and `www/github.svg` using the supplied brand paths.
- Resource-link icon picker now renders Discord and GitHub from those external SVG files instead of embedding inline SVG markup in the CMS JavaScript.
- Material Symbols continue to render through the Material Symbols font for all other icon choices.
- The CMS preview references the files relative to `.cms/index.html` (`../www/discord.svg` and `../www/github.svg`).


## v0.4.6 — Homepage overview and focused editors

- Reworked Homepage collection sections to show compact overview cards instead of exposing every editor form at once.
- Hero slides, videos, gallery photos and resource links use responsive grid layouts.
- Quick Questions and Testimonials use compact list layouts.
- Added a shared item-edit dialog; selecting Edit opens the corresponding existing editor form.
- Add actions create an item and open its editor immediately.
- Slide ordering remains available from the overview cards; item counts update as items are added or removed.
- Existing content JSON formats, image paths, upload handling, icon picker and save destinations are unchanged.


## v0.5.0 — Static pages management

- Added static-page metadata in `.cms/data/pages.json` and Markdown bodies in `.cms/data/pages/{slug}.md`.
- Migrated the existing Privacy Policy and Terms of Service source content from the original website into editable Markdown, preserving their wording and section order.
- Added compact page list, title/description/slug search, publication-status filter, and focused page editor.
- Added Markdown toolbar and live preview, SEO title/description, optional canonical URL and social image path, last-updated date, and draft/published status.
- Preserved existing public URL convention as root-level `/{slug}.html` (privacy.html and terms.html), not `/page/` URLs.
- Added pages.json validation and a Static Pages sidebar count.
- JavaScript syntax, JSON and source Markdown checks passed; full browser interaction testing remains unverified.


## v0.5.1 — Static page slug protection

- Reserve `index`, `404`, and `500` static page slugs.
- Reject slug values entered with a `.html` extension.
- Scan root-level workspace entries for existing `.html` files and prevent new static pages from overwriting those URLs.
- Ignore HTML files in nested directories such as `.cms/` and `3d/`.
- Existing page records can continue editing their own generated root-level HTML file.


## v0.6.1 — Media Library and Markdown workspace

- Implemented recursive image browsing under `assets/img/`, including folder filtering, search, multi-file upload, folder creation, rename, reference counts and unused-only filtering.
- Prevented deletion of images that are still referenced in CMS JSON or Markdown content.
- Added Media Library image selection to Posts and Static Pages Markdown toolbars; selected images are inserted as canonical `assets/img/...` Markdown references.
- Added Markdown editor modes: Edit only, Preview only, side-by-side, and browser fullscreen.
- Local asset images render in the CMS Markdown preview using workspace-relative preview URLs while the saved Markdown retains canonical asset paths.
- Validation: JavaScript syntax, JSON parsing and archive integrity checked. Full browser interaction test remains unverified.

## Media asset folder policy (v0.6.2)

- `assets/img/post/` contains post cover images managed by Posts CMS. Media Library is read-only for this folder.
- `assets/img/model/pocketcm5/` and `assets/img/model/slide/` contain product-model imagery managed by Models CMS. Media Library is read-only for these folders. Shared model diagrams may live directly under `assets/img/model/`.
- `assets/img/community/` contains homepage community gallery images managed by Homepage CMS. Media Library is read-only for this folder.
- `assets/img/slideshow/` contains homepage hero slideshow images managed by Homepage CMS. Media Library is read-only for this folder.
- `assets/img/media/` is the editable general-purpose Media Library. Uploads and user-created folders are restricted to this tree.
- `assets/img/` is a navigation-only root. It contains the protected content folders (`post/`, `model/`, `community/`, `slideshow/`) and editable `media/`; uploads are not allowed at this level.
- Markdown image picker searches only `assets/img/media/`.
- Community and slideshow images can be added/replaced through Homepage CMS, but cannot be renamed or deleted through Media Library.


## v0.6.2 — Protected homepage asset folders

- Moved homepage community gallery images to `assets/img/community/` and hero slideshow images to `assets/img/slideshow/`.
- Homepage CMS now uploads new community and slideshow images to those root-level folders.
- Media Library exposes both folders as read-only; rename and delete remain available only under `assets/img/media/`.
- Updated gallery and slideshow JSON paths and added required-directory validation.


## v0.6.4 — Media navigation and YouTube embeds

- Fixed Media Library breadcrumb navigation so each breadcrumb segment opens its corresponding folder, including nested paths such as `assets/img/model/slide/`.
- Updated the Markdown Media Picker to behave like a file explorer when the search field is empty: browse folders, navigate with breadcrumbs, and select images from the current folder. A non-empty search searches all images under `assets/img/media/`.
- Added a YouTube toolbar popup to Posts and Static Pages Markdown editors. It accepts standard YouTube video URLs, youtu.be links, embed URLs and Shorts URLs, validates the video ID, and inserts a privacy-enhanced `youtube-nocookie.com` iframe.
- Added safe live-preview rendering for the iframe format generated by the popup; arbitrary raw HTML remains escaped.
- Validation: JavaScript syntax, JSON parsing, referenced asset paths and ZIP integrity checked. Full browser interaction testing remains unverified.

## v0.6.4 — Linux image permissions

- Added `.cms/scripts/watch-media-permissions.sh` for Linux deployments; the helper now lives inside the CMS folder while resolving the website image directory relative to the project root.
- Normalizes existing `assets/img/` files to `0664` and directories to `0775`.
- Watches for browser upload completion (`close_write`) and moved-in files, then applies `0664` to files and `0775` to newly created directories.
- Documented the `inotify-tools` dependency and Apache usage in the CMS README.
- The browser itself cannot call `chmod`; permission correction is performed by this Linux-side watcher.


## v0.6.5 — Linux permission helper and Markdown toolbar

- Moved the Linux image permission watcher into `.cms/scripts/watch-media-permissions.sh` as requested.
- Updated the watcher to resolve `assets/img/` correctly from its new location.
- Fixed the YouTube toolbar action being constrained to the generic 29px icon-button width; it now has an explicit content-sized width and remains visible on narrow toolbars.
- Hardened delegated toolbar click handling and explicitly returns after opening the Media Picker or YouTube dialog.


## v0.6.6 — Media Picker breadcrumb navigation

- Fixed duplicate `media` breadcrumb caused by slicing the current path at a hard-coded segment index.
- Breadcrumb segments are now derived relative to `MEDIA_ROOT`, and generated paths are assembled from the canonical root segments.
- Prevents invalid paths such as `assets/img/media/media/media` when navigating back into the Media Library root.


## v0.6.7 — Markdown Media Picker searches all image assets

- Expanded the Markdown Media Picker scan root from `assets/img/media/` to `assets/img/`.
- The initial file-explorer view now starts at `assets/img/` and exposes all managed and editable subfolders.
- Breadcrumbs are rooted at `img/` and remain relative to the canonical asset root.
- Recursive search now finds images in `post/`, `model/`, `community/`, `slideshow/`, and `media/`.
- Selection inserts the original project-relative image path; no files are moved or modified.


## v0.6.8 — Long-form Markdown content for product models

- Added a dedicated Model content Markdown editor to the Models editor, matching the Posts and Static Pages editor experience.
- Includes formatting toolbar, image picker browsing all `assets/img/`, YouTube video/Short embed popup, live preview, Edit/Preview/Split modes and fullscreen.
- Stores each model's body in `.cms/data/models/{id}.md`; structured model fields remain in `.cms/data/models.json`.
- Loads existing Markdown when editing and saves the body alongside model metadata. Older models without a Markdown file open with an empty content editor.
- Deleting a model also removes its corresponding Markdown file while retaining model image assets.
- The model page template's `{{model.content}}` slot is intended to receive the HTML-rendered Markdown body during website generation.


## v0.6.10 — Tabbed model editor

- Reorganized the model edit screen into Homepage-style tabs: General, Content, Details, Gallery & videos, and Images.
- Kept the Markdown editor and its toolbar, preview modes, and save behavior intact.
- Grouped the existing model metadata fields without changing the public `models.json` schema or model Markdown file paths.


## v0.6.11 — Dedicated model FAQ tab

- Moved model FAQ editing out of the Detail tab into its own FAQ tab.
- Detail now contains only the combined Highlights & Specifications card.
- Preserved the existing `faq` array in the public model data schema and the existing save/validation behavior.
- Kept model image controls in the persistent right-hand sidebar.


## v0.6.12 — General tab cards

- Removed the separate Detail tab.
- Moved Highlights and Specifications into separate cards under General, following the General information card.
- Used the existing model editor main-column card gap to maintain clear margins between all three cards.
- Kept FAQ as a dedicated tab and preserved the persistent right-side Images sidebar.
- No data schema, model JSON, or save behavior changes.


## v0.6.13 — Downloads module

- Added a Downloads workspace module for support resources.
- Added categories for firmware, documentation, software, operating systems, drivers, tools/utilities, source code, system images and other resources.
- Added multi-model references; an empty model list marks a general download.
- Added hosted file uploads and external HTTP(S) URL records. External links require a filename and size in bytes.
- Hosted files are stored under `assets/files/{slug}/file.{ext}` while preserving the original filename in metadata.
- Added published/draft states, filtering, search, edit and delete operations.
- Added `.cms/data/downloads.json`, initialized automatically for existing workspaces.
- Public website and model-page rendering is intentionally left to the website generator milestone.


## v0.6.14 — Downloads navigation fix

- Registered the dedicated `downloads` route in the navigation guard, hash-change handler and initial route restoration.
- The Downloads sidebar item now opens the Downloads module, and direct `#downloads` navigation is supported.


## Website Settings CMS v0.7.0

Settings is now a functional tabbed editor that reads and writes the existing `.cms/data/site.json`. General fields retain the established `site` object keys (`name`, `tagline`, `description`, `domain`, `author`, `accent`) and add `language`. Additional grouped settings are stored under `site.branding`, `site.seo`, `site.navigation`, `site.footer`, `site.contact`, and `site.advanced`. Homepage-managed root properties such as `homeVideos`, `quickQuestions`, `links`, and `testimonials` are preserved during saves. Image paths are selected from the existing `assets/img/` Media Picker. Header/footer navigation configuration is source metadata for the future website generator; the current templates are not regenerated by this CMS-only milestone.

## Website Generator v0.8.0

The public website generator is now implemented in the CMS. It uses the bundled `.cms/templates/theme/` piBrick website template (v0.8.1) and writes the deployable static website directly to the selected workspace root. Output includes `/model/` and `/model/{id}/`, `/post/` and `/post/{slug}.html`, `/download/`, root static pages, homepage, legacy redirects (`article.html`, `articles.html`, `model.html`), assets, 3D viewers, robots and sitemap. Downloads are searchable and filterable by category and model; model pages include linked published downloads. Draft content is excluded. Cleanup is restricted to obsolete paths recorded in the previous `www/.generator-manifest.json`, preserving CMS source folders and unrelated files, including the legacy `www/` directory.


### Website Generator output location correction (v0.8.1)

The Website Generator now writes public pages and generated theme assets directly into the selected workspace root, not `www/`. Existing root source directories `assets/img/`, `assets/files/`, and `3d/` are used in place and are never copied onto themselves or included in generated-file cleanup. The root `.generator-manifest.json` tracks only generator-owned output. The legacy `www/` directory is left untouched.


### Website Generator v0.8.2 correction

The public runtime is pre-created in `www/web.css` and `www/web.js`, with static fonts and theme images under `www/`. The generator embeds all JSON and rendered Markdown content into each generated HTML page and writes only HTML pages to the project root. It does not generate `data/`, `content/`, `app.js`, `web.js`, or `web.css`, and it never modifies `www/`.


### Website Generator v0.8.3 — build-time HTML rendering

Replaced the embedded-JSON/runtime-DOM rendering approach. The generator now writes homepage sections, model pages, article listings and bodies, downloads, static pages, navigation and footer directly as HTML. Generated pages contain no `pibrick-data` JSON script blocks. `www/web.js` is now an interaction-only runtime (menus, theme, FAQ, lightbox/video, hero controls and download filters). The generator does not create or modify `www/`, and does not generate `data/`, `content/`, `app.js`, `web.js`, or `web.css`. Guarded cleanup removes only recognized legacy generator artifacts.


### Homepage output correction v0.8.5

Fixed the HTML fragment replacement parser to treat HTML void elements as non-nesting elements. This prevents malformed generated markup when inserted fragments contain `<br>` or `<img>`. Homepage community gallery is shuffled and limited to six images; testimonials are shuffled and limited to four, both at generation time. Discord and GitHub resource/navigation icons use the supplied SVG masks with `currentColor` inheritance. Hero desktop/mobile grid rules are explicitly defined to preserve the intended image-right desktop layout and stacked mobile layout.

### Homepage rendering and DOM structure fix v0.8.5

Fixed a critical fragment-insertion bug: `generatorReplaceId()` was consuming the target element's closing tag after inserting content. This caused subsequent homepage sections to become nested inside earlier sections and broke the hero grid, gallery width, and page layout. The replacement now preserves the target closing tag. Homepage gallery photos are shuffled and limited to six; testimonials are shuffled and limited to four at generation time. Discord and GitHub marks use the provided SVG files as CSS masks so their color follows `currentColor`. Hero desktop/mobile grid behavior is explicitly defined.


## v0.8.6 — incremental generation and light-theme refinements

- Model FAQ background is transparent in light mode, matching the document surface.
- Homepage slideshow arrow outlines and icons use dark colors in light mode and white on orange hover.
- Generator uses a content-hash manifest. Only changed or missing generated HTML files are written; unchanged pages are skipped. A Force full rebuild checkbox is available.
- Gallery/testimonial pseudo-random ordering is deterministic for identical input, preventing needless homepage rewrites.


## v0.8.11 — Public data feed

- Added root-level `data.json` for gallery, site settings, homepage videos, testimonials, Explore menu and footer information.
- Public `www/web.js` fetches `/data.json` and renders only these intentionally data-driven collections. Gallery and testimonials are sampled randomly on each page load.
- Homepage video, gallery and testimonial content is no longer baked into generated HTML.
- Header Explore menu and footer are mounted dynamically from the public data feed.
- Settings → Explore Menu items now include description and Material Symbols icon selection.
- Added **Update data.json only** action; it updates the public JSON file and private manifest entry without rebuilding HTML. Normal generation also independently hashes and updates `data.json`.
- Editorial pages, model content, posts, static pages and download cards remain generated directly as HTML.

## v0.8.15
- Fixed generated model-page anchor offsets by applying `scroll-margin-top` to the actual `#modelPage` mount and its nested content targets. This accounts for the sticky global header and model section navigation.
- Replaced the sidebar documentation prompt with a Preview Website button connected to the configured site domain.
- Moved the `Update data.json only` action into the Generate website card beside `Generate modified pages`; removed the separate data-update card.


## v0.8.16
- Reduced model page anchor scroll offset from 150px to 75px.
- Added the model name as the first item in the sticky section navigation; it links to the top of the model page.
- Added scroll-position-based active section highlighting for model navigation.
- Changed CMS Preview Website action to open the project-relative `../` path instead of the configured public domain.


## v0.8.17
- Fixed the homepage **All Posts** link to point directly to `/post/`.
- Added a compact **More** refresh control below the homepage gallery. It re-samples six photos from the full `/data.json` gallery in the browser without rebuilding the website; it avoids repeating the exact same photo sequence when alternatives exist.


## v0.8.18
- Image lightbox now displays the gallery/model photo title and description from each item's `data-label` and `data-description` attributes.
- Specifications diagram previews show their available title/alt text.
- Video preview modal now displays the video's title and description from the generated video card.
- Adjusted preview media sizing and caption layout so captions remain readable on desktop and mobile.


## v0.9.1 — Preview & backup

- Added full-page Preview actions to Post, Model and Static Page editors. Previews use the same public theme templates and generator renderers, include unsaved form and Markdown changes, inline the public website stylesheet, embed workspace-local images, and replace the unavailable 3D viewer with a preview placeholder. Preview does not save or generate files.
- Added portable JSON backup export covering `.cms/data/`, `assets/img/` and `assets/files/`, including Markdown and binary assets. The backup intentionally excludes CMS application code, templates, `www/`, generated HTML and `3d/`.
- Added restore with preflight format, path-safety, required-file and JSON-structure validation. Restore merges/replaces matching files only; files absent from the backup are left untouched. It never writes outside the editable CMS data and managed-asset roots. Project data is reloaded and validated after restore.
- Backup files use base64 data URLs inside JSON; large asset libraries produce correspondingly large backup files and require sufficient browser memory.
- Validation: JavaScript syntax, source JSON parsing, preview template references and ZIP integrity checked. Full interactive browser testing remains unverified.


## Post Organization (v0.9.3)

Added category entry with existing-category suggestions, comma-separated normalized tags, manual related-post selection, static category/tag archive pages, taxonomy links on post cards and article pages, and related-post cards on article pages. Older post JSON records remain valid without `tags` or `related`; those fields are initialized as empty arrays in the editor and persisted on save.


## Taxonomy archive template fix (v0.9.4)

Category and tag archive pages now load the same favicon, Inter and Space Grotesk fonts, and Material Symbols Rounded stylesheet as the post listing and article templates. This keeps shared navigation and icon rendering consistent across generated taxonomy pages.


## Website discovery & SEO (v0.10.0)

- Added per-post SEO title, SEO description and social-image overrides, with fallbacks to the post title, excerpt and cover image. Existing post JSON remains compatible; the new fields are optional.
- Generated article pages include canonical/Open Graph/Twitter metadata and Schema.org `BlogPosting` JSON-LD (headline, description, publication and modification dates, canonical URL, image, author, publisher, category and keywords).
- Google site-verification token is emitted as a verification meta tag.
- `site.advanced.allowIndexing=false` emits page-level `noindex, nofollow` and a `robots.txt` disallow rule; enabled indexing retains the sitemap declaration.
- Added an RSS 2.0 feed at `/feed.xml` with up to 50 latest published posts, categories and tags; generated HTML pages advertise the feed via `<link rel="alternate">`.
- Sitemap URLs include `<lastmod>` where source dates are available. Draft posts remain excluded.
- Post editor preview reflects SEO title, description and social-image overrides.
- Validation: CMS JavaScript syntax check, source JSON parsing, feed/sitemap structure checks and ZIP integrity check passed. Full browser interaction and live search-engine validation remain unverified.
