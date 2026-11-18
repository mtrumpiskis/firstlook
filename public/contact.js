// firstlook contact form: one modal for every "Contact us" link on the site.
// Any link to #contact (or /#contact) opens it; data-topic preselects a topic.
// Built with DOM calls only, so nothing typed here is ever parsed as HTML.

const TOPICS = [
  ['company', 'Missing a company'],
  ['job', 'A job looks wrong'],
  ['mcp', 'MCP key for my agency'],
  ['other', 'Something else'],
];

function el(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (key === 'class') node.className = value;
    else if (key in node && typeof value !== 'string') node[key] = value;
    else node.setAttribute(key, value);
  }
  node.append(...children);
  return node;
}

let overlay;
let lastFocus = null;

function build() {
  const topic = el('select', { id: 'ct-topic', name: 'topic' }, ...TOPICS.map(([value, label]) => el('option', { value }, label)));
  const form = el('form', { class: 'dialog dialog-narrow', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'contact-title', id: 'contact-form', novalidate: '' },
    el('div', { class: 'dialog-head' },
      el('h2', { id: 'contact-title' }, 'Contact us'),
      el('button', { type: 'button', class: 'close', 'data-close': '', 'aria-label': 'Close' }, '×'),
    ),
    el('p', { class: 'muted' }, "Missing a company, a job that looks wrong, or want an MCP key? Write to us and we'll reply by email."),
    el('label', { for: 'ct-topic' }, 'About'),
    topic,
    el('label', { for: 'ct-name' }, 'Name (optional)'),
    el('input', { id: 'ct-name', name: 'name', type: 'text', maxlength: '120', autocomplete: 'name' }),
    el('label', { for: 'ct-email' }, 'Email'),
    el('input', { id: 'ct-email', name: 'email', type: 'email', required: '', maxlength: '200', autocomplete: 'email', placeholder: 'you@example.com' }),
    el('label', { for: 'ct-message' }, 'Message'),
    el('textarea', { id: 'ct-message', name: 'message', required: '', minlength: '10', maxlength: '4000', rows: '5' }),
    // Honeypot: off-screen and skipped by keyboard and screen readers; bots fill it.
    el('div', { class: 'hp', 'aria-hidden': 'true' },
      el('label', { for: 'ct-website' }, 'Website'),
      el('input', { id: 'ct-website', name: 'website', type: 'text', tabindex: '-1', autocomplete: 'off' }),
    ),
    el('p', { class: 'form-error', id: 'contact-error', hidden: true }),
    el('button', { type: 'submit', class: 'btn btn-orange btn-big', id: 'contact-send' }, 'Send message'),
  );
  const done = el('div', { class: 'dialog dialog-narrow', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'contact-done-title', id: 'contact-done', hidden: true },
    el('div', { class: 'dialog-head' },
      el('h2', { id: 'contact-done-title' }, 'Thanks, message sent'),
      el('button', { type: 'button', class: 'close', 'data-close': '', 'aria-label': 'Close' }, '×'),
    ),
    el('p', { class: 'muted', id: 'contact-done-text' }),
    el('button', { type: 'button', class: 'btn btn-orange btn-big', 'data-close': '' }, 'Done'),
  );
  overlay = el('div', { class: 'overlay', id: 'contact-dialog', hidden: true }, form, done);
  document.body.append(overlay);

  overlay.addEventListener('click', (e) => { if (e.target === overlay || e.target.closest('[data-close]')) close(); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !overlay.hidden) close(); });
  form.addEventListener('submit', (e) => { e.preventDefault(); void send(form); });
}

function open(topic) {
  if (!overlay) build();
  lastFocus = document.activeElement;
  document.getElementById('contact-form').hidden = false;
  document.getElementById('contact-done').hidden = true;
  document.getElementById('contact-error').hidden = true;
  if (topic && TOPICS.some(([value]) => value === topic)) document.getElementById('ct-topic').value = topic;
  overlay.hidden = false;
  document.body.classList.add('dialog-open');
  document.getElementById('ct-email').focus();
}

function close() {
  overlay.hidden = true;
  document.body.classList.remove('dialog-open');
  lastFocus?.focus?.();
}

async function send(form) {
  const err = document.getElementById('contact-error');
  const button = document.getElementById('contact-send');
  err.hidden = true;
  const email = form.elements.email.value.trim();
  const message = form.elements.message.value.trim();
  const problem = !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? 'Please enter a valid email address.'
    : message.length < 10 ? 'Please write a little more (at least 10 characters).' : '';
  if (problem) { err.textContent = problem; err.hidden = false; return; }

  button.disabled = true;
  button.textContent = 'Sending…';
  try {
    const res = await fetch('/api/contact', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        topic: form.elements.topic.value,
        name: form.elements.name.value.trim(),
        email,
        message,
        page: location.pathname,
        website: form.elements.website.value,
      }),
    });
    if (res.status === 429) throw new Error('Too many messages. Please try again in a few minutes.');
    if (!res.ok) throw new Error(res.status === 400 ? 'Please check your email and message.' : 'Something went wrong. Please try again.');
    form.reset();
    form.hidden = true;
    document.getElementById('contact-done-text').textContent = `We'll reply to ${email}.`;
    const done = document.getElementById('contact-done');
    done.hidden = false;
    done.querySelector('.btn').focus();
  } catch (error) {
    err.textContent = error.message;
    err.hidden = false;
  } finally {
    button.disabled = false;
    button.textContent = 'Send message';
  }
}

// Every link to the contact section opens the modal instead.
document.addEventListener('click', (e) => {
  const link = e.target.closest('a[href="#contact"], a[href="/#contact"], [data-contact]');
  if (!link) return;
  e.preventDefault();
  open(link.dataset.topic);
});
// Links from other pages arrive as /#contact: open the form, then drop the hash.
if (location.hash === '#contact') {
  open();
  try { history.replaceState(null, '', location.pathname + location.search); } catch { /* ignore */ }
}
