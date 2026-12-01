(() => {
  'use strict';

  const header = document.querySelector('[data-header]');
  if (header) {
    const toggle = header.querySelector('.menu-toggle');
    const nav = header.querySelector('#site-nav');
    const narrow = window.matchMedia('(max-width: 56rem)');
    const isOpen = () => toggle.getAttribute('aria-expanded') === 'true';
    const setOpen = (open) => {
      toggle.setAttribute('aria-expanded', String(open));
      nav.hidden = narrow.matches && !open;
    };
    const syncLayout = () => {
      const restoreFocus = narrow.matches && nav.contains(document.activeElement);
      const focusCurrent = !narrow.matches && document.activeElement === toggle;
      toggle.hidden = !narrow.matches;
      setOpen(false);
      if (restoreFocus) toggle.focus();
      if (focusCurrent) nav.querySelector('[aria-current="page"]').focus();
    };
    toggle.addEventListener('click', () => setOpen(!isOpen()));
    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' && isOpen()) {
        event.preventDefault();
        setOpen(false);
        toggle.focus();
      }
    });
    document.addEventListener('click', (event) => {
      if (isOpen() && !header.contains(event.target)) setOpen(false);
    });
    document.addEventListener('focusin', (event) => {
      if (isOpen() && !header.contains(event.target)) setOpen(false);
    });
    narrow.addEventListener('change', syncLayout);
    window.addEventListener('pageshow', (event) => { if (event.persisted) syncLayout(); });
    syncLayout();
    header.dataset.ready = '';
  }

  const gallery = document.querySelector('[data-gallery]');
  if (gallery) {
    const frames = Array.from(gallery.querySelectorAll('figure'));
    const bar = gallery.querySelector('.gallery-bar');
    const status = bar.querySelector('[role="status"]');
    const prev = bar.querySelector('[data-prev]');
    const next = bar.querySelector('[data-next]');
    let current = 0;
    const showFrame = (index) => {
      current = (index + frames.length) % frames.length;
      frames.forEach((frame, position) => { frame.hidden = position !== current; });
      const title = frames[current].querySelector('figcaption a').firstChild.textContent.trim();
      status.textContent = `${current + 1} / ${frames.length} · ${title}`;
    };
    if (frames.length > 1) {
      prev.addEventListener('click', () => showFrame(current - 1));
      next.addEventListener('click', () => showFrame(current + 1));
      gallery.addEventListener('keydown', (event) => {
        if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
        const offset = event.key === 'ArrowLeft' ? -1 : event.key === 'ArrowRight' ? 1 : 0;
        if (!offset) return;
        event.preventDefault();
        if (frames[current].contains(document.activeElement)) (offset < 0 ? prev : next).focus();
        showFrame(current + offset);
      });
      gallery.classList.add('is-active');
      bar.hidden = false;
      showFrame(0);
    }
  }

  const form = document.querySelector('#contact-form');
  if (form) {
    const name = form.elements.namedItem('full-name');
    const email = form.elements.namedItem('reply-email');
    const message = form.elements.namedItem('message');
    const draft = document.querySelector('#message-preview');
    const link = draft.querySelector('#open-email');
    const meta = draft.querySelector('.draft-meta');
    const body = draft.querySelector('.draft-body');
    const clearDraft = () => {
      draft.hidden = true;
      link.removeAttribute('href');
      meta.textContent = '';
      body.textContent = '';
    };
    form.addEventListener('input', (event) => {
      event.target.setCustomValidity('');
      clearDraft();
    });
    form.addEventListener('reset', () => {
      for (const field of [name, email, message]) field.setCustomValidity('');
      clearDraft();
      name.focus();
    });
    form.addEventListener('submit', (event) => {
      event.preventDefault();
      const from = name.value.trim();
      const reply = email.value.trim();
      const text = message.value.trim();
      name.setCustomValidity(from ? '' : 'Lütfen adınızı yazın.');
      message.setCustomValidity(text ? '' : 'Lütfen bir mesaj yazın.');
      if (!form.reportValidity()) return;
      const subject = `Kişisel web sitesi mesajı: ${from}`;
      const content = `Ad: ${from}\nE-posta: ${reply}\n\n${text}`.replace(/\r?\n/g, '\r\n');
      const encode = (value) => encodeURIComponent(value.toWellFormed());
      link.href = `mailto:${link.dataset.email}?subject=${encode(subject)}&body=${encode(content)}`;
      meta.textContent = `${from} · ${reply}`;
      body.textContent = text;
      draft.hidden = false;
      draft.querySelector('h3').focus();
    });
    form.hidden = false;
  }
})();
