const tx = (tr, en) => (document.documentElement.lang === 'en' ? en : tr);
(() => {
  'use strict';

  const header = document.querySelector('[data-header]');
  if (header) {
    const toggle = header.querySelector('.menu-toggle');
    const nav = header.querySelector('#site-nav');
    const narrow = window.matchMedia('(max-width: 66rem)');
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
      if (focusCurrent) nav.querySelector('a[aria-current], a')?.focus();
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

  const printButton = document.querySelector('[data-print]');
  if (printButton) {
    printButton.hidden = false;
    printButton.addEventListener('click', () => window.print());
  }

  const filters = document.querySelector('[data-filters]');
  if (filters) {
    const cards = Array.from(document.querySelectorAll('[data-cats]'));
    const count = document.querySelector('[data-count]');
    filters.addEventListener('click', (event) => {
      const button = event.target.closest('button[data-filter]');
      if (!button) return;
      const key = button.dataset.filter;
      for (const b of filters.querySelectorAll('button')) b.setAttribute('aria-pressed', String(b === button));
      let shown = 0;
      for (const card of cards) {
        card.hidden = key !== 'all' && !card.dataset.cats.split(' ').includes(key);
        if (!card.hidden) shown += 1;
      }
      for (const group of document.querySelectorAll('[data-group]')) group.hidden = !group.querySelector('[data-cats]:not([hidden])');
      count.textContent = tx(`${shown} proje gösteriliyor`, `${shown} projects shown`);
    });
    filters.hidden = false;
    // Detaydan geri dönüldüğünde seçili kategori korunur.
    try {
      const saved = sessionStorage.getItem('projectFilter');
      filters.addEventListener('click', (event) => {
        const chosen = event.target.closest('button[data-filter]');
        if (chosen) sessionStorage.setItem('projectFilter', chosen.dataset.filter);
      });
      if (saved) filters.querySelector(`button[data-filter="${saved}"]`)?.click();
    } catch { /* depolama kapalı */ }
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

      // Parmakla kaydırma ve büyütme
      const dialog = document.querySelector('.lightbox');
      let startX = null;
      let swiped = false;
      const area = gallery.querySelector('.gallery-frames');
      area.addEventListener('pointerdown', (event) => { startX = event.clientX; swiped = false; });
      area.addEventListener('pointerup', (event) => {
        if (startX === null) return;
        const move = event.clientX - startX;
        startX = null;
        if (Math.abs(move) < 45) return;
        swiped = true;
        showFrame(current + (move < 0 ? 1 : -1));
      });
      area.addEventListener('click', (event) => {
        const image = event.target.closest('img');
        if (!image || swiped || !dialog) return;
        const big = dialog.querySelector('img');
        big.src = image.currentSrc || image.src;
        big.alt = image.alt;
        dialog.showModal();
      });
      dialog?.addEventListener('click', () => dialog.close());

      gallery.classList.add('is-active');
      bar.hidden = false;
      showFrame(0);
    }
  }

  const copy = document.querySelector('[data-copy]');
  if (copy && navigator.clipboard) {
    const note = document.querySelector('[data-copy-status]');
    copy.hidden = false;
    copy.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(copy.dataset.copy);
        note.textContent = tx('✓ Kopyalandı', '✓ Copied');
      } catch {
        note.textContent = tx('Kopyalanamadı; adresi elle seçin.', 'Could not copy; select the address.');
      }
      setTimeout(() => { note.textContent = ''; }, 3000);
    });
  }

  const form = document.querySelector('#contact-form');
  if (form) {
    const fields = ['full-name', 'reply-email', 'message'].map((n) => form.elements.namedItem(n));
    const [name, email, message] = fields;
    const subject = form.elements.namedItem('subject');
    const trap = form.elements.namedItem('botcheck');
    const submit = form.querySelector('[type="submit"]');
    const submitLabel = submit.querySelector('.submit-label');
    const counter = form.querySelector('.counter');
    const result = document.querySelector('.form-result');
    const draft = document.querySelector('#message-preview');
    const link = draft.querySelector('#open-email');
    // Web3Forms anahtarı: iletisim.html içindeki data-key. Boşsa e-posta taslağı hazırlanır.
    const key = form.dataset.key.trim();
    const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
    let startedAt = Date.now();
    let lastSent = 0;
    let sending = false;

    if (key) {
      submitLabel.textContent = tx('Mesaj gönder', 'Send message');
      document.querySelector('#contact-note').textContent = tx('Mesajınız Web3Forms hizmeti üzerinden e-posta adresime iletilir.', 'Your message is delivered to my email via Web3Forms.');
      document.querySelector('#mesaj').textContent = tx('Mesaj gönderin', 'Send a message');
    }

    const check = (field) => {
      const value = field.value.trim();
      if (field === name) return value.length < 2 ? tx('Lütfen adınızı girin (en az 2 karakter).', 'Please enter your name (at least 2 characters).') : '';
      if (field === email) return emailPattern.test(value) ? '' : tx('Geçerli bir e-posta adresi girin.', 'Enter a valid email address.');
      return value ? '' : tx('Lütfen mesajınızı yazın.', 'Please write your message.');
    };
    const showError = (field, text) => {
      form.querySelector(`#${field.id}-error`).textContent = text;
      field.setAttribute('aria-invalid', String(Boolean(text)));
    };
    const updateCounter = () => {
      counter.textContent = `${message.value.length} / ${message.maxLength}`;
      counter.classList.toggle('is-near', message.value.length > message.maxLength * 0.9);
    };
    const showResult = (type, text) => {
      result.className = `form-result${type ? ` is-${type}` : ''}`;
      result.textContent = text;
    };
    const clearDraft = () => {
      draft.hidden = true;
      link.removeAttribute('href');
      draft.querySelector('.draft-meta').textContent = '';
      draft.querySelector('.draft-body').textContent = '';
    };
    const values = () => ({
      from: name.value.trim(),
      reply: email.value.trim(),
      topic: subject.value.trim() || `Kişisel web sitesi mesajı: ${name.value.trim()}`,
      text: message.value.trim(),
    });
    const showDraft = () => {
      const { from, reply, topic, text } = values();
      const content = `Ad: ${from}\nE-posta: ${reply}\n\n${text}`.replace(/\r?\n/g, '\r\n');
      const encode = (value) => encodeURIComponent(value.toWellFormed());
      link.href = `mailto:${link.dataset.email}?subject=${encode(topic)}&body=${encode(content)}`;
      draft.querySelector('.draft-meta').textContent = `${from} · ${reply} · ${topic}`;
      draft.querySelector('.draft-body').textContent = text;
      draft.hidden = false;
    };
    const setSending = (state) => {
      sending = state;
      submit.disabled = state;
      submit.classList.toggle('is-sending', state);
      submitLabel.textContent = state ? tx('Gönderiliyor…', 'Sending…') : tx('Mesaj gönder', 'Send message');
    };
    const send = async () => {
      const { from, reply, topic, text } = values();
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 15000);
      setSending(true);
      showResult('', '');
      try {
        const response = await fetch('https://api.web3forms.com/submit', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
          body: JSON.stringify({ access_key: key, name: from, email: reply, subject: topic, message: text, botcheck: trap.checked }),
          signal: controller.signal,
        });
        const data = await response.json();
        if (!response.ok || !data.success) throw new Error(data.message || response.status);
        lastSent = Date.now();
        form.reset();
        showResult('success', tx('✓ Mesajınız başarıyla iletildi.', '✓ Your message was sent.'));
      } catch (error) {
        console.warn('Mesaj gönderilemedi:', error);
        showResult('error', tx('Mesaj gönderilemedi. Aşağıdaki taslakla e-posta uygulamanızdan gönderebilirsiniz.', 'Could not send. Use the draft below from your email app.'));
        showDraft();
      } finally {
        clearTimeout(timeout);
        setSending(false);
      }
    };

    form.noValidate = true;
    form.addEventListener('input', (event) => {
      if (fields.includes(event.target) && event.target.getAttribute('aria-invalid') === 'true') showError(event.target, check(event.target));
      updateCounter();
      showResult('', '');
      clearDraft();
    });
    form.addEventListener('focusout', (event) => {
      if (fields.includes(event.target) && event.target.value) showError(event.target, check(event.target));
    });
    form.addEventListener('reset', () => {
      for (const field of fields) showError(field, '');
      clearDraft();
      showResult('', '');
      setTimeout(updateCounter);
      startedAt = Date.now();
    });
    form.addEventListener('submit', (event) => {
      event.preventDefault();
      if (sending) return;
      let firstInvalid = null;
      for (const field of fields) {
        const text = check(field);
        showError(field, text);
        if (text) firstInvalid ??= field;
      }
      if (firstInvalid) { firstInvalid.focus(); return; }
      if (!key) {
        showDraft();
        draft.querySelector('h3').focus();
        return;
      }
      // Spam koruması: görünmez kutu, çok hızlı doldurma ve art arda gönderim.
      if (trap.checked) return;
      if (Date.now() - startedAt < 3000) { showResult('error', tx('Çok hızlı gönderildi. Birkaç saniye sonra tekrar deneyin.', 'Sent too quickly. Try again in a few seconds.')); return; }
      if (Date.now() - lastSent < 30000) { showResult('error', tx('Yeni bir mesaj için 30 saniye bekleyin.', 'Wait 30 seconds before sending another message.')); return; }
      send();
    });
    updateCounter();
    form.hidden = false;
  }
})();

// İlçe seçici
(() => {
  const pins = document.querySelectorAll('[data-district]');
  const show = (key) => {
    for (const pin of pins) pin.setAttribute('aria-pressed', String(pin.dataset.district === key));
    for (const panel of document.querySelectorAll('[data-district-panel]')) panel.hidden = panel.dataset.districtPanel !== key;
  };
  for (const pin of pins) pin.addEventListener('click', () => show(pin.dataset.district));
  if (pins.length) show('arac');
})();

// Proje görsellerini büyütme
(() => {
  const dialog = document.querySelector('dialog.lightbox');
  if (!dialog?.showModal) return;
  const big = dialog.querySelector('img');
  for (const image of document.querySelectorAll('img[data-zoom]')) {
    image.tabIndex = 0;
    image.setAttribute('role', 'button');
    const open = () => { big.src = image.src; big.alt = image.alt; dialog.showModal(); };
    image.addEventListener('click', open);
    image.addEventListener('keydown', (event) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); open(); } });
  }
  if (!document.querySelector('.gallery')) dialog.addEventListener('click', (event) => { if (event.target === dialog) dialog.close(); });
})();
