/* ==========================================================================
   NAYEM Portfolio — script.js
   --------------------------------------------------------------------------
   1. Settings & Helpers
   2. Header & Navigation
   3. Projects (cards, filters, modal, slider)
   4. Skills
   5. Contact Form
   6. Footer
   ========================================================================== */

(() => {
  'use strict';

  /* ==========================================================================
     1. Settings & Helpers
     ========================================================================== */
  const PROJECTS_URL = './projects/data.json';
  const SKILLS_URL = './data/skills.json';
  const IMAGE_FOLDER = 'projects/images/';
  const SLIDE_SECONDS = 5;

  const $ = (selector, parent = document) => parent.querySelector(selector);
  const $$ = (selector, parent = document) => [...parent.querySelectorAll(selector)];

  const normalize = (text) => String(text ?? '').trim().toLowerCase();

  // "Web Development" -> "web-development"
  const slugify = (text) => normalize(text).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

  // Prevents JSON text from being interpreted as HTML
  const escapeHTML = (value = '') =>
    String(value).replace(/[&<>"']/g, (char) =>
      ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);

  const createElement = (tag, className, text) => {
    const element = document.createElement(tag);
    if (className) element.className = className;
    if (text !== undefined) element.textContent = text;
    return element;
  };

  async function fetchJSON(url) {
    const response = await fetch(url);
    if (!response.ok) throw new Error(`${url}: HTTP ${response.status}`);
    return response.json();
  }

  // data.json is used by Projects and Skills, so it is requested only once
  let projectsRequest;
  const getProjects = () => {
    projectsRequest ??= fetchJSON(PROJECTS_URL).then((data) => data.projects || []);
    return projectsRequest;
  };

  /* ==========================================================================
     2. Header & Navigation
     ========================================================================== */
  function initNavigation() {
    const header = $('.header');
    const nav = $('.main-nav');
    const toggle = $('.menu-toggle');
    const links = $$('.nav-link');

    if (!header || !nav || !toggle) return;

    const updateHeader = () => {
      const isSolid = window.scrollY > 24 || nav.classList.contains('is-open');
      header.classList.toggle('is-scrolled', isSolid);
    };

    const setMenu = (isOpen) => {
      toggle.classList.toggle('is-active', isOpen);
      nav.classList.toggle('is-open', isOpen);
      toggle.setAttribute('aria-expanded', String(isOpen));
      updateHeader();
    };

    const setActiveLink = (id) => {
      links.forEach((link) => {
        const isCurrent = link.getAttribute('href') === `#${id}`;
        link.classList.toggle('is-active', isCurrent);

        if (isCurrent) link.setAttribute('aria-current', 'page');
        else link.removeAttribute('aria-current');
      });
    };

    toggle.addEventListener('click', () => setMenu(!nav.classList.contains('is-open')));

    links.forEach((link) => {
      link.addEventListener('click', () => {
        setActiveLink(link.hash.slice(1));
        setMenu(false);
      });
    });

    // Highlights the link of the section in the middle of the screen
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) setActiveLink(entry.target.id);
        });
      },
      { rootMargin: '-45% 0px -50% 0px' }
    );

    $$('main section[id]').forEach((section) => observer.observe(section));

    window.addEventListener('scroll', updateHeader, { passive: true });
    updateHeader();
  }

  /* ==========================================================================
     3. Projects
     ========================================================================== */
  function initProjects() {
    const grid = $('.projects-grid');
    const filterBar = $('.project-filters');
    const backdrop = $('#modalBackdrop');
    const modal = $('#modalCard');
    const modalTitle = $('#modalTitle');
    const modalContent = $('#modalContent');

    if (!grid || !backdrop || !modal || !modalTitle || !modalContent) return;

    const message = createElement('p', 'projects-empty');
    message.setAttribute('role', 'status');
    message.hidden = true;
    grid.after(message);

    let activeFilter = 'all';
    let lastFocused = null;
    let slides = [];
    let slideIndex = 0;

    const showMessage = (text) => {
      message.textContent = text;
      message.hidden = !text;
    };

    /* ---------- Markup ---------- */
    // A file name is read from the image folder; a path or URL is used as it is
    const imagePath = (name) => (name.includes('/') ? name : `${IMAGE_FOLDER}${name}`);

    const icon = (id) => `<svg class="icon" aria-hidden="true"><use href="#${id}"/></svg>`;

    const listItems = (items = []) => items.map((item) => `<li>${escapeHTML(item)}</li>`).join('');

    const projectLinks = (project) => {
      const link = (url, label, className = '') =>
        url
          ? `<a href="${escapeHTML(url)}" class="${className}" target="_blank" rel="noopener">${label}</a>`
          : '';

      return [
        link(project.liveDemo, `Live Demo ${icon('i-arrow')}`, 'project-demo'),
        link(project.demoVideo, '<span aria-hidden="true">▶</span> Demo Video'),
        link(project.github, `${icon('i-branch')} GitHub`),
      ].join('');
    };

    /* ---------- Cards ---------- */
    function createCard(project) {
      const card = createElement('li', 'project-card');
      const cover = project.images?.[0];

      card.tabIndex = 0;
      card.dataset.category = slugify(project.category);
      card.setAttribute('aria-haspopup', 'dialog');

      card.innerHTML = `
        <div class="project-preview">
          <span class="project-category">${escapeHTML(project.category)}</span>
          ${cover ? `<img src="${escapeHTML(imagePath(cover))}" alt="" loading="lazy">` : ''}
        </div>
        <div class="project-body">
          <h3>${escapeHTML(project.title)}</h3>
          <p>${escapeHTML(project.subtitle)}</p>
          <ul class="project-tags">${listItems(project.technologies)}</ul>
          <div class="project-links">${projectLinks(project)}</div>
        </div>
      `;

      // A missing image leaves the plain preview background instead of a broken icon
      $('img', card)?.addEventListener('error', (event) => event.target.remove());

      card.addEventListener('click', (event) => {
        if (!event.target.closest('a')) openModal(project);
      });

      card.addEventListener('keydown', (event) => {
        if (event.target !== card || (event.key !== 'Enter' && event.key !== ' ')) return;
        event.preventDefault();
        openModal(project);
      });

      return card;
    }

    /* ---------- Filters ---------- */
    // "web" matches "web" and "web-development"
    const matchesFilter = (category, filter) =>
      filter === 'all' || category === filter || category.startsWith(`${filter}-`);

    function applyFilter() {
      const cards = $$('.project-card', grid);
      if (cards.length === 0) return;

      let visible = 0;
      cards.forEach((card) => {
        card.hidden = !matchesFilter(card.dataset.category, activeFilter);
        if (!card.hidden) visible += 1;
      });

      showMessage(visible ? '' : 'No projects in this category yet.');
    }

    filterBar?.addEventListener('click', (event) => {
      const button = event.target.closest('[data-filter]');
      if (!button) return;

      activeFilter = button.dataset.filter;

      $$('[data-filter]', filterBar).forEach((item) => {
        item.classList.toggle('is-active', item === button);
        item.setAttribute('aria-pressed', String(item === button));
      });

      applyFilter();
    });

    /* ---------- Image Slider ---------- */
    const sliderMarkup = (title) => `
      <div class="pm-slider">
        <img class="pm-image" alt="${escapeHTML(title)} screenshot">
        <button type="button" class="pm-zone pm-prev" data-step="-1" aria-label="Previous image"><span aria-hidden="true">‹</span></button>
        <button type="button" class="pm-zone pm-next" data-step="1" aria-label="Next image"><span aria-hidden="true">›</span></button>
        <span class="pm-count"></span>
        <div class="pm-dots" aria-hidden="true"></div>
        <div class="pm-progress" style="--slide-time: ${SLIDE_SECONDS}s"></div>
      </div>
    `;

    function showSlide(index) {
      const slider = $('.pm-slider', modalContent);
      const progress = slider && $('.pm-progress', slider);
      if (!progress) return; // no slider, or the modal is already closed
      if (slides.length === 0) {
        slider.remove();
        return;
      }

      // Loops from the last image to the first and back
      slideIndex = (index + slides.length) % slides.length;

      slider.classList.toggle('is-single', slides.length === 1);
      $('.pm-image', slider).src = slides[slideIndex];
      $('.pm-count', slider).textContent = `${slideIndex + 1} / ${slides.length}`;
      $('.pm-dots', slider).innerHTML = slides
        .map((_, i) => `<i class="${i === slideIndex ? 'is-active' : ''}"></i>`)
        .join('');

      // Restarts the progress bar
      progress.classList.remove('is-running');
      void progress.offsetWidth;
      progress.classList.add('is-running');
    }

    function setupSlider() {
      const slider = $('.pm-slider', modalContent);
      if (!slider) return;

      slider.addEventListener('click', (event) => {
        const zone = event.target.closest('[data-step]');
        if (zone) showSlide(slideIndex + Number(zone.dataset.step));
      });

      // The next image appears when the bar is full; CSS pauses the bar on hover
      $('.pm-progress', slider).addEventListener('animationend', () => showSlide(slideIndex + 1));

      // Images that fail to load are skipped
      $('.pm-image', slider).addEventListener('error', () => {
        slides.splice(slideIndex, 1);
        showSlide(slideIndex);
      });

      showSlide(0);
    }

    /* ---------- Modal ---------- */
    const isModalOpen = () => modal.classList.contains('show');

    const infoSection = (label, content) =>
      content ? `<section class="pm-section"><h4>${label}</h4>${content}</section>` : '';

    const paragraph = (text) => (text ? `<p>${escapeHTML(text)}</p>` : '');

    const list = (items, className) =>
      items?.length ? `<ul class="${className}">${listItems(items)}</ul>` : '';

    function setMaximized(isMaximized) {
      modal.classList.toggle('is-max', isMaximized);
      $('.pm-max', modal).setAttribute('aria-label', isMaximized ? 'Restore' : 'Maximize');
    }

    function openModal(project) {
      const links = projectLinks(project);

      lastFocused = document.activeElement;
      slides = (project.images || []).filter(Boolean).map(imagePath);
      modalTitle.textContent = (project.category || 'Project').split(' - ')[0];

      modalContent.innerHTML = `
        ${slides.length ? sliderMarkup(project.title) : ''}
        <div class="pm-info">
          <h3>${escapeHTML(project.title)}</h3>
          ${paragraph(project.subtitle)}
          ${infoSection('Tech Stack', list(project.technologies, 'pm-tags'))}
          ${infoSection('Problem', paragraph(project.problem))}
          ${infoSection('Solution', paragraph(project.solution))}
          ${infoSection('Key Features', list(project.features, 'pm-features'))}
          ${links ? `<div class="pm-links">${links}</div>` : ''}
        </div>
      `;

      setupSlider();
      setMaximized(false);
      modal.classList.add('show');
      backdrop.classList.add('show');
      document.body.style.overflow = 'hidden';
      modalContent.scrollTop = 0;
      $('.pm-close', modal).focus();
    }

    function closeModal() {
      modal.classList.remove('show');
      backdrop.classList.remove('show');
      document.body.style.overflow = '';
      $('.pm-progress', modalContent)?.remove(); // stops the slideshow
      lastFocused?.focus({ preventScroll: true });
    }

    // Keeps keyboard focus inside the open modal
    function trapFocus(event) {
      const items = $$('button, a[href]', modal).filter((item) => item.offsetParent !== null);
      const first = items[0];
      const last = items[items.length - 1];
      const isOutside = !modal.contains(document.activeElement);

      if (event.shiftKey && (isOutside || document.activeElement === first)) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && (isOutside || document.activeElement === last)) {
        event.preventDefault();
        first.focus();
      }
    }

    $('.pm-bar', modal).addEventListener('click', (event) => {
      const action = event.target.closest('[data-action]')?.dataset.action;

      if (action === 'close') closeModal();
      if (action === 'maximize') setMaximized(!modal.classList.contains('is-max'));
    });

    backdrop.addEventListener('click', closeModal);

    document.addEventListener('keydown', (event) => {
      if (!isModalOpen()) return;

      if (event.key === 'Escape') closeModal();
      else if (event.key === 'Tab') trapFocus(event);
      else if (slides.length > 1 && event.key === 'ArrowLeft') showSlide(slideIndex - 1);
      else if (slides.length > 1 && event.key === 'ArrowRight') showSlide(slideIndex + 1);
    });

    /* ---------- Load ---------- */
    getProjects()
      .then((projects) => {
        if (projects.length === 0) {
          showMessage('Projects are coming soon.');
          return;
        }

        grid.replaceChildren(...projects.map(createCard));
        applyFilter();
      })
      .catch((error) => {
        console.error('Projects could not be loaded:', error.message);
        showMessage('Projects could not be loaded.');
      });
  }

  /* ==========================================================================
     4. Skills
     ========================================================================== */
  function initSkills() {
    const list = $('.sk-list');
    const note = $('.sk-note');

    if (!list) return;

    // Technology name -> titles of the projects that use it
    function mapProjects(projects) {
      const map = new Map();

      projects.forEach((project) => {
        new Set((project.technologies || []).map(normalize)).forEach((name) => {
          if (!map.has(name)) map.set(name, []);
          map.get(name).push(project.title);
        });
      });

      return map;
    }

    function closePanels() {
      $$('.sk-skill[aria-expanded="true"]', list)
        .forEach((button) => button.setAttribute('aria-expanded', 'false'));

      $$('.sk-panel', list).forEach((panel) => {
        panel.hidden = true;
        panel.replaceChildren();
      });
    }

    function togglePanel(button, panel, skill, titles) {
      const wasOpen = button.getAttribute('aria-expanded') === 'true';
      closePanels();
      if (wasOpen) return; // a second click closes the panel

      const projectList = createElement('ul');
      titles.forEach((title) => {
        const link = createElement('a', '', title);
        link.href = '#projects';

        const item = createElement('li');
        item.append(link);
        projectList.append(item);
      });

      button.setAttribute('aria-expanded', 'true');
      panel.append(createElement('p', '', `Projects using ${skill}`), projectList);
      panel.hidden = false;
    }

    // A skill used in a project is a button with a count; others are plain text
    function createSkill(skill, titles, panel) {
      if (titles.length === 0) return createElement('span', 'sk-skill', skill);

      const button = createElement('button', 'sk-skill', skill);
      button.type = 'button';
      button.setAttribute('aria-expanded', 'false');
      button.setAttribute('aria-controls', panel.id);
      button.setAttribute('aria-label', `${skill}, used in ${titles.length} project(s)`);
      button.append(createElement('sup', '', titles.length));
      button.addEventListener('click', () => togglePanel(button, panel, skill, titles));

      if (note) note.hidden = false;
      return button;
    }

    function createRow(group, index, projectMap) {
      const row = createElement('div', 'sk-row');
      const items = createElement('ul', 'sk-items');
      const panel = createElement('div', 'sk-panel');

      panel.id = `sk-panel-${index}`;
      panel.hidden = true;
      panel.setAttribute('aria-live', 'polite');

      (group.items || []).forEach((skill) => {
        const item = createElement('li');
        item.append(createSkill(skill, projectMap.get(normalize(skill)) || [], panel));
        items.append(item);
      });

      row.append(createElement('h3', '', group.category), items, panel);
      return row;
    }

    // The skill list still appears if data.json is unavailable, only without counts
    const projects = getProjects().catch((error) => {
      console.warn('Project count unavailable:', error.message);
      return [];
    });

    Promise.all([fetchJSON(SKILLS_URL), projects])
      .then(([data, projectList]) => {
        const projectMap = mapProjects(projectList);
        const rows = (data.skills || []).map((group, i) => createRow(group, i, projectMap));
        list.replaceChildren(...rows);
      })
      .catch((error) => {
        console.error('Skills could not be loaded:', error.message);
        list.replaceChildren(createElement('p', 'sk-error', 'Skills could not be loaded.'));
      });
  }

  /* ==========================================================================
     5. Contact Form
     ========================================================================== */
  // Sends the message to your inbox through Web3Forms without leaving the page
  function initContactForm() {
    const form = $('.contact-form');
    if (!form) return;

    const button = $('button[type="submit"]', form);
    const status = $('.form-status', form);

    form.addEventListener('submit', async (event) => {
      event.preventDefault();

      const formData = new FormData(form);
      formData.append("access_key", "81d4e995-32af-4140-8e9f-582a8057916f");

      button.disabled = true;
      status.textContent = 'Sending…';

      try {
        const response = await fetch(form.action, { method: 'POST', body: formData });
        const result = await response.json();
        if (!result.success) throw new Error(result.message);

        form.reset();
        status.textContent = 'Thank you! Your message has been sent.';
      } catch (error) {
        console.error('Message not sent:', error.message);
        status.textContent = 'Sorry, the message could not be sent. Please email me directly.';
      } finally {
        button.disabled = false;
      }
    });
  }

  /* ==========================================================================
     6. Footer
     ========================================================================== */
  function initFooter() {
    const year = $('.footer-year');
    if (year) year.textContent = new Date().getFullYear();
  }

  initNavigation();
  initProjects();
  initSkills();
  initContactForm();
  initFooter();
})();