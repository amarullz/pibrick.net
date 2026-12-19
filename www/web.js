/* piBrick public-site interactions only. All page content is generated as HTML. */
(() => {
  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
  const icon = name => `<span class="material-symbols-rounded">${name}</span>`;

  function applyTheme(theme) {
    document.documentElement.dataset.theme = theme;
    $$('[data-logo-dark][data-logo-light]').forEach(img => {
      img.src = theme === 'light' ? img.dataset.logoLight : img.dataset.logoDark;
    });
    const toggle = $('#themeToggle');
    if (toggle) {
      toggle.innerHTML = icon(theme === 'light' ? 'dark_mode' : 'light_mode');
      toggle.setAttribute('aria-label', theme === 'light' ? 'Switch to dark theme' : 'Switch to light theme');
      toggle.title = theme === 'light' ? 'Switch to dark theme' : 'Switch to light theme';
    }
    const meta = $('meta[name="theme-color"]');
    if (meta) meta.content = theme === 'light' ? '#f5f6f8' : '#080808';
    try { localStorage.setItem('pibrick-theme', theme); } catch (_) {}
  }

  function initNavigation() {
    let stored = null;
    try { stored = localStorage.getItem('pibrick-theme'); } catch (_) {}
    applyTheme(stored === 'light' ? 'light' : 'dark');
    $('#themeToggle')?.addEventListener('click', () => applyTheme(document.documentElement.dataset.theme === 'light' ? 'dark' : 'light'));

    const nav = $('#primaryNav');
    const mobileToggle = $('#mobileMenuToggle');
    mobileToggle?.addEventListener('click', event => {
      event.preventDefault();
      event.stopPropagation();
      if (!nav) return;
      const open = !nav.classList.contains('mobile-open');
      nav.classList.toggle('mobile-open', open);
      mobileToggle.setAttribute('aria-expanded', String(open));
      mobileToggle.setAttribute('aria-label', open ? 'Close navigation' : 'Open navigation');
      mobileToggle.innerHTML = icon(open ? 'close' : 'menu');
    });
    $$('.nav-drop-trigger', nav || document).forEach(button => button.addEventListener('click', () => {
      const parent = button.closest('.nav-dropdown');
      const opening = !parent.classList.contains('open');
      $$('.nav-dropdown', nav).forEach(item => {
        item.classList.remove('open');
        $('.nav-drop-trigger', item)?.setAttribute('aria-expanded', 'false');
      });
      if (opening) {
        parent.classList.add('open');
        button.setAttribute('aria-expanded', 'true');
      }
    }));
    document.addEventListener('click', event => {
      if (nav && !event.target.closest('#primaryNav') && !event.target.closest('#mobileMenuToggle')) {
        $$('.nav-dropdown', nav).forEach(item => {
          item.classList.remove('open');
          $('.nav-drop-trigger', item)?.setAttribute('aria-expanded', 'false');
        });
        nav.classList.remove('mobile-open');
        mobileToggle?.setAttribute('aria-expanded', 'false');
        if (mobileToggle) mobileToggle.innerHTML = icon('menu');
      }
    });
    document.addEventListener('keydown', event => {
      if (event.key === 'Escape') {
        $$('.nav-dropdown.open').forEach(item => {
          item.classList.remove('open');
          $('.nav-drop-trigger', item)?.setAttribute('aria-expanded', 'false');
        });
        nav?.classList.remove('mobile-open');
        mobileToggle?.setAttribute('aria-expanded', 'false');
      }
    });
  }

  function openImageLightbox(trigger) {
    const items = $$('.gallery-item, .board-map-image');
    const index = items.indexOf(trigger);
    const box = $('#lightbox');
    if (!box) return;
    const image = $('img', box);
    let caption = $('.lightbox-caption', box);
    if (!caption) {
      caption = document.createElement('div');
      caption.className = 'lightbox-caption';
      caption.innerHTML = '<h3></h3><p></p>';
      box.append(caption);
    }
    const show = i => {
      const item = items[(i + items.length) % items.length];
      if (!item) return;
      box.dataset.index = String((i + items.length) % items.length);
      image.src = item.dataset.src || $('img', item)?.src || '';
      image.alt = item.dataset.alt || $('img', item)?.alt || '';
      const title = item.dataset.label || item.dataset.title || item.dataset.alt || $('img', item)?.alt || '';
      const description = item.dataset.description || '';
      $('h3', caption).textContent = title;
      $('p', caption).textContent = description;
      caption.hidden = !title && !description;
      $('p', caption).hidden = !description;
      box.hidden = false;
    };
    if (!box.dataset.ready) {
      const prev = document.createElement('button'); prev.className = 'lightbox-nav lightbox-prev'; prev.type = 'button'; prev.setAttribute('aria-label', 'Previous image'); prev.innerHTML = icon('arrow_back');
      const next = document.createElement('button'); next.className = 'lightbox-nav lightbox-next'; next.type = 'button'; next.setAttribute('aria-label', 'Next image'); next.innerHTML = icon('arrow_forward');
      box.append(prev, next);
      prev.addEventListener('click', () => show(Number(box.dataset.index || 0) - 1));
      next.addEventListener('click', () => show(Number(box.dataset.index || 0) + 1));
      box.dataset.ready = '1';
    }
    show(index < 0 ? 0 : index);
  }

  const escapeHTML = value => String(value ?? '').replace(/[&<>"']/g, ch => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
  const safeURL = value => { const url=String(value||'#').trim(); return /^(javascript:|data:|vbscript:)/i.test(url) ? '#' : url; };
  const shuffled = items => { const result=[...(items||[])]; for(let i=result.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[result[i],result[j]]=[result[j],result[i]];} return result; };
  let homepageGalleryItems = [];
  let lastHomepageGallerySelection = '';
  function renderHomeGallery() {
    const gallery=$('#homeGalleryGrid');
    if(!gallery)return;
    let selection = shuffled(homepageGalleryItems).slice(0,6);
    let signature = selection.map(item=>item.src).join('|');
    if (homepageGalleryItems.length > 6 && signature === lastHomepageGallerySelection) {
      for (let attempt=0; attempt<8 && signature===lastHomepageGallerySelection; attempt++) { selection=shuffled(homepageGalleryItems).slice(0,6); signature=selection.map(item=>item.src).join('|'); }
    }
    lastHomepageGallerySelection = signature;
    gallery.innerHTML=selection.map(item=>`<button class="gallery-item" data-src="${escapeHTML(safeURL(item.src))}" data-alt="${escapeHTML(item.alt||item.label)}" data-label="${escapeHTML(item.label)}" data-description="${escapeHTML(item.description||'')}" aria-label="View ${escapeHTML(item.label)}"><img src="${escapeHTML(safeURL(item.src))}" alt="${escapeHTML(item.alt||item.label)}" loading="lazy"></button>`).join('');
  }
  function renderExploreMenu(data){
    const mount=$('#exploreMenuItems'); if(!mount)return;
    mount.innerHTML=(data.exploreMenu||[]).map(item=>`<a href="${escapeHTML(safeURL(item.url))}"${item.external||/^https?:\/\//i.test(item.url||'')?' target="_blank" rel="noopener noreferrer"':''}><span class="material-symbols-rounded">${escapeHTML(item.icon||'article')}</span><span><b>${escapeHTML(item.label)}</b>${item.description?`<small>${escapeHTML(item.description)}</small>`:''}</span></a>`).join('');
  }
  function renderFooter(data){
    const mount=$('#footerDataMount'); if(!mount)return;
    const f=data.footer||{},site=data.site||{},groups=f.groups||[],legal=f.legal||[];
    const groupHTML=groups.map(group=>{const links=String(group.title||'').toLowerCase()==='explore'?(data.exploreMenu||[]).map(item=>({label:item.label,url:item.url,external:item.external})):((group.links||[]));return `<div><span class="footer-title">${escapeHTML(group.title)}</span>${links.map(link=>`<a href="${escapeHTML(safeURL(link.url))}"${link.external||/^https?:\/\//i.test(link.url||'')?' target="_blank" rel="noopener noreferrer"':''}>${escapeHTML(link.label)}</a>`).join('')}</div>`}).join('');
    const legalHTML=legal.map(link=>`<a href="${escapeHTML(safeURL(link.url))}">${escapeHTML(link.label)}</a>`).join(' <span aria-hidden="true">·</span> ');
    const creditURL=safeURL(f.creditUrl||'https://amarullz.com');
    mount.innerHTML=`<div class="container footer-grid"><div class="footer-brand-block"><a href="/"><img class="footer-logo" data-logo-dark="/www/img/pibrick-logo.svg" data-logo-light="/www/img/pibrick-logo-light.svg" src="/www/img/pibrick-logo.svg" alt="${escapeHTML(site.name||'piBrick')}"></a><p>${escapeHTML(f.description||site.tagline||'')}</p></div>${groupHTML}</div><div class="container footer-bottom"><span>${escapeHTML(f.copyright||`© ${new Date().getFullYear()} ${site.name||'piBrick'}`)}${legalHTML?' · '+legalHTML:''}</span><span>${escapeHTML(f.credit||'Open hardware by')} <a href="${escapeHTML(creditURL)}" target="_blank" rel="noopener noreferrer">${escapeHTML(String(f.creditUrl||'https://amarullz.com').replace(/^https?:\/\//,''))}</a></span></div>`;
    const theme=document.documentElement.dataset.theme||'dark';
    $$('[data-logo-dark][data-logo-light]',mount).forEach(img=>{img.src=theme==='light'?img.dataset.logoLight:img.dataset.logoDark;});
  }
  function renderHomepageData(data){
    homepageGalleryItems = Array.isArray(data.gallery) ? data.gallery : [];
    renderHomeGallery();
    const videos=$('#homeVideosGrid');
    if(videos)videos.innerHTML=(data.homeVideos||[]).map(item=>{const match=String(item.url||'').match(/(?:youtube\.com\/(?:watch\?.*v=|embed\/|shorts\/)|youtu\.be\/)([a-zA-Z0-9_-]{11})/);if(!match)return '';const id=match[1];return `<button class="video-card" data-video-id="${id}" aria-label="Play ${escapeHTML(item.title)}"><div class="video-thumbnail"><img src="${escapeHTML(item.thumbnail||`https://img.youtube.com/vi/${id}/hqdefault.jpg`)}" alt="${escapeHTML(item.title)}" loading="lazy"><span class="video-play"><span class="material-symbols-rounded">play_arrow</span></span></div><div class="video-info"><h3>${escapeHTML(item.title)}</h3><p>${escapeHTML(item.description||'')}</p></div></button>`;}).join('');
    const testimonials=$('#testimonialsGrid');
    if(testimonials)testimonials.innerHTML=shuffled(data.testimonials||[]).slice(0,4).map(item=>`<div class="testimonial"><blockquote>“${escapeHTML(item.quote)}”</blockquote><div class="name">${escapeHTML(item.name)}</div><div class="meta">${escapeHTML(item.meta)}</div></div>`).join('');
  }
  // Initialize Google Analytics 4 from the public site configuration.
  // The Measurement ID is read from /data.json, so HTML pages do not need rebuilding.
  function initGoogleAnalytics(data) {
    const measurementId = String(data?.site?.advanced?.googleAnalyticsId || '').trim();
    if (!/^G-[A-Z0-9]+$/i.test(measurementId)) return;
    if (window.__pibrickGoogleAnalyticsId) return;
    window.__pibrickGoogleAnalyticsId = measurementId;

    window.dataLayer = window.dataLayer || [];
    window.gtag = window.gtag || function(){ window.dataLayer.push(arguments); };
    window.gtag('js', new Date());
    window.gtag('config', measurementId);

    const script = document.createElement('script');
    script.async = true;
    script.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(measurementId)}`;
    script.onerror = () => console.warn('Could not load Google Analytics. Check network access or content blockers.');
    document.head.appendChild(script);
  }

  async function loadPublicData(){
    try{const response=await fetch('/data.json',{cache:'no-cache'});if(!response.ok)throw new Error(`HTTP ${response.status}`);const data=await response.json();initGoogleAnalytics(data);renderExploreMenu(data);renderFooter(data);renderHomepageData(data);}
    catch(error){console.warn('Could not load piBrick site data:',error);}
  }

  function initContentInteractions() {
    document.addEventListener('click', event => {
      if (event.target.closest('#homeGalleryMore')) { renderHomeGallery(); return; }
      const faqButton = event.target.closest('.faq > button');
      if (faqButton) {
        const faq = faqButton.closest('.faq');
        const open = faq.classList.toggle('open');
        faqButton.setAttribute('aria-expanded', String(open));
        return;
      }
      const galleryItem = event.target.closest('.gallery-item, .board-map-image');
      if (galleryItem) { openImageLightbox(galleryItem); return; }
      const video = event.target.closest('.video-card[data-video-id]');
      if (video) {
        const title = video.dataset.title || $('.video-info h3', video)?.textContent?.trim() || '';
        const description = video.dataset.description || $('.video-info p', video)?.textContent?.trim() || '';
        const box = document.createElement('div'); box.className = 'lightbox video-lightbox';
        box.innerHTML = `<button class="lightbox-close" aria-label="Close">${icon('close')}</button><div class="video-preview-content"><div class="video-player"><iframe src="https://www.youtube-nocookie.com/embed/${encodeURIComponent(video.dataset.videoId)}?autoplay=1" title="${escapeHTML(title || 'piBrick video')}" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" allowfullscreen></iframe></div><div class="lightbox-caption"><h3>${escapeHTML(title)}</h3>${description ? `<p>${escapeHTML(description)}</p>` : ''}</div></div>`;
        document.body.append(box);
        const close = () => box.remove();
        $('.lightbox-close', box).addEventListener('click', close);
        box.addEventListener('click', e => { if (e.target === box) close(); });
      }
      if (event.target.closest('#lightbox .lightbox-close')) $('#lightbox').hidden = true;
      if (event.target.id === 'lightbox') event.target.hidden = true;
    });

    // Hero carousel changes only the already-rendered slide image and copy.
    const dots = $$('#heroDots [data-hero-slide]');
    const heroImage = $('#heroImage');
    dots.forEach((dot, index) => dot.addEventListener('click', () => {
      dots.forEach(d => d.classList.remove('active'));
      dot.classList.add('active');
      if (heroImage && dot.dataset.src) { heroImage.src = dot.dataset.src; heroImage.alt = dot.dataset.alt || 'piBrick'; }
      const slide = $('#heroSlideCopy' + index);
      if (slide) $$('#heroCopy [data-hero-copy]').forEach(node => { node.hidden = node !== slide; });
    }));
    const moveSlide = delta => {
      if (!dots.length) return;
      const active = Math.max(0, dots.findIndex(d => d.classList.contains('active')));
      dots[(active + delta + dots.length) % dots.length].click();
    };
    $('#heroPrev')?.addEventListener('click', () => moveSlide(-1));
    $('#heroNext')?.addEventListener('click', () => moveSlide(1));

    // Search/filter only toggles visibility of complete, pre-rendered download cards.
    const search = $('#downloadSearch'), category = $('#downloadCategory'), model = $('#downloadModel');
    if (search && category && model) {
      const cards = $$('[data-download-card]');
      const normalize = value => String(value || '').normalize('NFKD').toLocaleLowerCase().trim();
      const draw = () => {
        const q = normalize(search.value); let count = 0;
        cards.forEach(card => {
          const haystack = normalize(card.dataset.search || card.textContent);
          const models = (card.dataset.models || '').split(',').map(x => x.trim());
          const show = (!q || haystack.includes(q)) && (!category.value || card.dataset.category === category.value) && (!model.value || models.includes(model.value));
          card.hidden = !show;
          if (show) count++;
        });
        const label = $('#downloadCount'); if (label) label.textContent = `${count} download${count === 1 ? '' : 's'}`;
      };
      search.addEventListener('input', draw);
      category.addEventListener('change', draw);
      model.addEventListener('change', draw);
      draw();
    }
  }

  function initModelSectionNav() {
    const nav = $('.model-section-nav');
    if (!nav) return;
    const links = $$('.model-section-nav a[href*="#"]');
    const entries = links.map(link => {
      const hash = link.getAttribute('href').split('#').pop();
      const target = hash ? document.getElementById(decodeURIComponent(hash)) : null;
      return target ? { link, target } : null;
    }).filter(Boolean);
    if (!entries.length) return;
    const setActive = entry => {
      links.forEach(link => {
        const active = link === entry.link;
        link.classList.toggle('active', active);
        if (active) link.setAttribute('aria-current', 'location');
        else link.removeAttribute('aria-current');
      });
    };
    const update = () => {
      const header = $('.site-header, .top-nav, header');
      const headerHeight = header ? Math.min(header.getBoundingClientRect().height, 100) : 76;
      const navHeight = nav.getBoundingClientRect().height || 54;
      const marker = window.scrollY + headerHeight + navHeight + 24;
      let current = entries[0];
      for (const entry of entries) {
        if (entry.target.getBoundingClientRect().top + window.scrollY <= marker) current = entry;
        else break;
      }
      setActive(current);
    };
    let scheduled = false;
    const onScroll = () => {
      if (scheduled) return;
      scheduled = true;
      requestAnimationFrame(() => { scheduled = false; update(); });
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    links.forEach(link => link.addEventListener('click', () => {
      const hash = link.getAttribute('href').split('#').pop();
      const entry = entries.find(item => item.target.id === decodeURIComponent(hash || ''));
      if (entry) setActive(entry);
    }));
    update();
  }

  function initTawkChat() {
    if (window.__pibrickTawkLoaded) return;
    window.__pibrickTawkLoaded = true;

    window.Tawk_API = window.Tawk_API || {};
    window.Tawk_LoadStart = new Date();

    const script = document.createElement('script');
    script.async = true;
    script.src = 'https://embed.tawk.to/6b25c7f8e6fb5b43c4b2c472/1ka5pa8pd';
    script.charset = 'UTF-8';
    script.setAttribute('crossorigin', '*');

    document.head.appendChild(script);
  }

  function init() { initNavigation(); initContentInteractions(); initModelSectionNav(); loadPublicData(); initTawkChat(); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init, { once: true });
  else init();
})();
