// Simple single-workspace UI. No login, tokens, or user accounts.
const $ = (id) => document.getElementById(id);

// Single-workspace conversation identifier, not an authentication token.
let conversationId = sessionStorage.getItem('atlas_conversation_id') || crypto.randomUUID();
sessionStorage.setItem('atlas_conversation_id', conversationId);

let toastTimer = null;
let isSending = false;

/* ==========================================================================
   Gen-Z Ambient Interactive Background (Aurora Orbs + Cursor Glow + Stardust)
   Injected automatically—no HTML edits required. Respects reduced motion.
   ========================================================================== */
function initGenZBackground() {
  if (document.getElementById('vibeBg')) return;

  const bg = document.createElement('div');
  bg.id = 'vibeBg';
  bg.setAttribute('aria-hidden', 'true');

  const grid = document.createElement('div');
  grid.className = 'vibe-grid';

  const orb1 = document.createElement('div');
  orb1.className = 'vibe-orb orb-violet';

  const orb2 = document.createElement('div');
  orb2.className = 'vibe-orb orb-mint';

  const orb3 = document.createElement('div');
  orb3.className = 'vibe-orb orb-pink';

  const canvas = document.createElement('canvas');
  canvas.id = 'vibeCanvas';

  bg.append(orb1, orb2, orb3, grid, canvas);
  document.body.prepend(bg);

  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (reducedMotion) return;

  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  let width = 0;
  let height = 0;
  let pointerX = window.innerWidth * 0.5;
  let pointerY = window.innerHeight * 0.35;
  let smoothX = pointerX;
  let smoothY = pointerY;

  const palette = ['#00f5d4', '#a855f7', '#f43f8e', '#a3ff12'];
  const particles = Array.from({ length: 34 }, (_, i) => ({
    x: Math.random() * window.innerWidth,
    y: Math.random() * window.innerHeight,
    r: 1 + Math.random() * 1.8,
    vx: (Math.random() - 0.5) * 0.28,
    vy: -0.12 - Math.random() * 0.25,
    alpha: 0.22 + Math.random() * 0.45,
    color: palette[i % palette.length],
  }));

  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    width = window.innerWidth;
    height = window.innerHeight;
    canvas.width = Math.floor(width * dpr);
    canvas.height = Math.floor(height * dpr);
    canvas.style.width = `${width}px`;
    canvas.style.height = `${height}px`;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  resize();
  window.addEventListener('resize', resize, { passive: true });
  window.addEventListener(
    'pointermove',
    (e) => {
      pointerX = e.clientX;
      pointerY = e.clientY;
    },
    { passive: true }
  );

  function tick() {
    if (!document.hidden) {
      smoothX += (pointerX - smoothX) * 0.06;
      smoothY += (pointerY - smoothY) * 0.06;

      ctx.clearRect(0, 0, width, height);

      // Soft cursor-following aurora halo
      const glow = ctx.createRadialGradient(smoothX, smoothY, 0, smoothX, smoothY, 260);
      glow.addColorStop(0, 'rgba(0, 245, 212, 0.10)');
      glow.addColorStop(0.5, 'rgba(168, 85, 247, 0.05)');
      glow.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, width, height);

      // Floating neon stardust particles
      for (const p of particles) {
        p.x += p.vx;
        p.y += p.vy;

        if (p.y < -10) {
          p.y = height + 10;
          p.x = Math.random() * width;
        }
        if (p.x < -10) p.x = width + 10;
        if (p.x > width + 10) p.x = -10;

        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fillStyle = p.color;
        ctx.globalAlpha = p.alpha;
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    }
    requestAnimationFrame(tick);
  }

  requestAnimationFrame(tick);
}

/* ==========================================================================
   Toast & API Helpers
   ========================================================================== */
const toast = (msg, tone = 'info') => {
  const el = $('toast');
  if (!el) return;
  el.textContent = msg;
  el.dataset.tone = tone;
  el.style.display = 'block';
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    el.style.display = 'none';
  }, 4000);
};

const api = async (path, options = {}) => {
  const res = await fetch(path, {
    ...options,
    headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
  });
  const data = await res.json();
  if (!res.ok) throw Error(data.detail || 'Request failed');
  return data;
};

/* ==========================================================================
   Navigation & Views
   ========================================================================== */
const VIEW_HEADINGS = {
  chat: "Ask your organization's knowledge",
  docs: 'Document management',
  approval: 'Approval requests',
  admin: 'Operational overview',
};

function view(name) {
  ['chat', 'docs', 'approval', 'admin'].forEach((x) => {
    $(`${x}View`)?.classList.toggle('hidden', x !== name);
    $(`${x}Tab`)?.classList.toggle('active', x === name);
  });
  if ($('heading')) $('heading').textContent = VIEW_HEADINGS[name] || '';
  if (name === 'docs') loadDocs();
  if (name === 'admin') loadMetrics();
  if (name === 'approval') loadApprovals();
}

$('chatTab').onclick = () => view('chat');
$('docsTab').onclick = () => view('docs');
$('adminTab').onclick = () => view('admin');
$('approvalTab').onclick = () => view('approval');
$('refreshApprovals').onclick = loadApprovals;

/* ==========================================================================
   Chat Experience
   ========================================================================== */
function setHeroVisible(visible) {
  const hero = document.querySelector('#chatView .hero');
  if (hero) hero.classList.toggle('hidden', !visible);
}

function autoResizeTextarea(el) {
  if (!el) return;
  el.style.height = 'auto';
  el.style.height = `${Math.min(el.scrollHeight, 180)}px`;
}

$('newChat').onclick = () => {
  conversationId = crypto.randomUUID();
  sessionStorage.setItem('atlas_conversation_id', conversationId);
  $('messages').replaceChildren();
  setHeroVisible(true);
  toast('Started a fresh chat', 'success');
};

function addMessage(content, kind, sources = [], { loading = false } = {}) {
  setHeroVisible(false);

  const el = document.createElement('div');
  el.className = `message ${kind}${loading ? ' is-loading' : ''}`;

  const body = document.createElement('div');
  body.className = 'message-body';
  body.textContent = content;
  el.append(body);

  if (loading) {
    const dots = document.createElement('span');
    dots.className = 'typing-dots';
    dots.setAttribute('aria-hidden', 'true');
    for (let i = 0; i < 3; i++) dots.append(document.createElement('i'));
    el.append(dots);
  }

  if (sources.length) {
    const wrap = document.createElement('div');
    wrap.className = 'sources';
    sources.forEach((s) => {
      const d = document.createElement('details');
      const title = document.createElement('summary');
      title.textContent = `[${s.index}] ${s.title} — page ${s.page}`;
      const excerpt = document.createElement('p');
      excerpt.textContent = s.excerpt;
      d.append(title, excerpt);
      wrap.append(d);
    });
    el.append(wrap);
  }

  if (kind === 'assistant' && !loading) {
    const actions = document.createElement('div');
    actions.className = 'msg-actions';

    const copyBtn = document.createElement('button');
    copyBtn.type = 'button';
    copyBtn.className = 'chip-btn';
    copyBtn.textContent = 'Copy';
    copyBtn.onclick = async () => {
      try {
        await navigator.clipboard.writeText(content);
        copyBtn.textContent = '✓ Copied';
        setTimeout(() => (copyBtn.textContent = 'Copy'), 1800);
      } catch {
        toast('Could not copy to clipboard', 'error');
      }
    };
    actions.append(copyBtn);

    if (sources.length) {
      const feedback = document.createElement('button');
      feedback.type = 'button';
      feedback.className = 'chip-btn';
      feedback.textContent = '👍 Helpful';
      feedback.onclick = async () => {
        feedback.disabled = true;
        try {
          await api('/api/feedback', { method: 'POST', body: JSON.stringify({ rating: 1 }) });
          feedback.textContent = '✓ Saved';
          toast('Feedback saved', 'success');
        } catch (e) {
          feedback.disabled = false;
          toast(e.message, 'error');
        }
      };
      actions.append(feedback);
    }

    el.append(actions);
  }

  const messagesEl = $('messages');
  messagesEl.append(el);
  messagesEl.scrollTo({ top: messagesEl.scrollHeight, behavior: 'smooth' });
  return el;
}

const questionInput = $('question');
if (questionInput) {
  questionInput.addEventListener('input', () => autoResizeTextarea(questionInput));
  questionInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      $('chatForm').requestSubmit();
    }
  });
}

$('chatForm').onsubmit = async (e) => {
  e.preventDefault();
  if (isSending) return;

  const q = $('question').value.trim();
  if (!q) return;

  isSending = true;
  const submitBtn = $('chatForm').querySelector('button[type="submit"]');
  if (submitBtn) submitBtn.disabled = true;

  addMessage(q, 'user');
  $('question').value = '';
  autoResizeTextarea($('question'));

  const loading = addMessage('Searching approved documents', 'assistant', [], { loading: true });

  try {
    const r = await api('/api/chat', {
      method: 'POST',
      body: JSON.stringify({ question: q, conversation_id: conversationId }),
    });
    loading.remove();
    const msgEl = addMessage(r.answer, 'assistant', r.sources || []);
    if (r.status === 'pending_approval') {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'approval-cta';
      btn.textContent = 'Review approval request →';
      btn.onclick = () => view('approval');
      msgEl.append(btn);
    }
  } catch (err) {
    loading.classList.remove('is-loading');
    loading.querySelector('.typing-dots')?.remove();
    const body = loading.querySelector('.message-body');
    if (body) body.textContent = err.message;
    toast(err.message, 'error');
  } finally {
    isSending = false;
    if (submitBtn) submitBtn.disabled = false;
    $('question')?.focus();
  }
};

document.querySelectorAll('[data-q]').forEach((b) => {
  b.onclick = () => {
    $('question').value = b.dataset.q;
    autoResizeTextarea($('question'));
    $('question').focus();
  };
});

/* ==========================================================================
   Documents & Uploads
   ========================================================================== */
async function loadDocs() {
  const docsEl = $('docs');
  docsEl.textContent = 'Loading documents...';
  try {
    const r = await api('/api/documents');
    const docs = r.documents || [];
    if (!docs.length) {
      docsEl.textContent = 'No documents uploaded yet.';
      return;
    }
    docsEl.replaceChildren(
      ...docs.map((d) => {
        const row = document.createElement('div');
        row.className = 'doc-row';

        const title = document.createElement('strong');
        title.textContent = d.title;

        const meta = document.createElement('span');
        meta.className = 'doc-meta';
        meta.textContent = `${d.status} · v${d.current_version}`;

        row.append(title, meta);
        return row;
      })
    );
  } catch (e) {
    docsEl.textContent = e.message;
  }
}

async function loadMetrics() {
  try {
    const [metrics, guardrails] = await Promise.all([
      api('/api/admin/metrics'),
      api('/api/admin/guardrails'),
    ]);
    $('metrics').textContent = JSON.stringify(metrics, null, 2);
    $('guardrailMetrics').textContent = JSON.stringify(guardrails, null, 2);
  } catch (e) {
    $('metrics').textContent = e.message;
  }
}

$('uploadForm').onsubmit = async (e) => {
  e.preventDefault();
  const f = $('file').files[0];
  if (!f) return;
  if (f.size > 10485760) {
    toast('Maximum file size is 10 MB', 'error');
    return;
  }

  const submitBtn = $('uploadForm').querySelector('button[type="submit"]');
  if (submitBtn) submitBtn.disabled = true;

  try {
    const r = await api('/api/documents/uploads', {
      method: 'POST',
      body: JSON.stringify({ filename: f.name }),
    });
    const up = await fetch(r.upload_url, { method: 'PUT', headers: r.headers, body: f });
    if (!up.ok) throw Error('S3 upload failed');
    toast('Uploaded to S3. Processing document now...', 'info');

    await api('/api/documents/complete', {
      method: 'POST',
      body: JSON.stringify({ document_id: r.document_id }),
    });
    toast('Document indexed in Pinecone!', 'success');
    $('uploadForm').reset();
    loadDocs();
  } catch (err) {
    toast(err.message, 'error');
  } finally {
    if (submitBtn) submitBtn.disabled = false;
  }
};

/* ==========================================================================
   Admin Approval Workflow (Strict textContent — never untrusted innerHTML)
   ========================================================================== */
async function loadApprovals() {
  const root = $('approvalList');
  root.textContent = 'Loading approvals...';
  try {
    const response = await api('/api/approvals');
    if (!Array.isArray(response.approvals)) {
      throw Error('Unexpected API response: approvals list missing');
    }
    const approvals = response.approvals;
    const pending = approvals.filter(
      (a) => String(a.status).trim().toLowerCase() === 'pending'
    ).length;

    $('approvalSummary').textContent =
      `${pending} pending · ${approvals.length} total (most recent 100)`;
    root.replaceChildren();

    if (!approvals.length) {
      root.textContent =
        'No approval requests yet. Try asking the chatbot to delete a document.';
      return;
    }

    for (const a of approvals) {
      const card = document.createElement('article');
      card.className = 'approval-card';

      const header = document.createElement('div');
      header.className = 'approval-header';

      const title = document.createElement('strong');
      title.textContent = a.question;

      const normalizedStatus = String(a.status || '').trim().toLowerCase();
      const badge = document.createElement('span');
      badge.className = `approval-status ${normalizedStatus}`;
      badge.textContent = a.status;

      header.append(title, badge);
      card.append(header);

      const meta = document.createElement('p');
      meta.textContent = `Requested by ${a.requester} · ${new Date(a.created_at).toLocaleString()}`;
      card.append(meta);

      if (normalizedStatus === 'pending') {
        const actions = document.createElement('div');
        actions.className = 'approval-actions';

        const buttons = [];
        for (const [label, approve] of [
          ['Approve', true],
          ['Reject', false],
        ]) {
          const button = document.createElement('button');
          button.type = 'button';
          button.textContent = label;
          button.className = approve ? 'approve-button' : 'reject-button';
          button.onclick = async () => {
            const decision = approve ? 'approve' : 'reject';
            if (
              !confirm(
                `Are you sure you want to ${decision} this request? This records a decision only and does not execute the requested action.`
              )
            ) {
              return;
            }
            buttons.forEach((b) => (b.disabled = true));
            try {
              const r = await api(
                `/api/approvals/${encodeURIComponent(a.id)}/decision`,
                { method: 'POST', body: JSON.stringify({ approve }) }
              );
              toast(`Request ${r.status}. No action executed.`, 'success');
              await loadApprovals();
            } catch (e) {
              toast(e.message, 'error');
              buttons.forEach((b) => (b.disabled = false));
            }
          };
          buttons.push(button);
          actions.append(button);
        }
        card.append(actions);
      } else {
        const info = document.createElement('p');
        info.textContent = `Reviewed by ${a.reviewer || 'unknown'} · ${
          a.reviewed_at ? new Date(a.reviewed_at).toLocaleString() : ''
        } · No action executed`;
        card.append(info);
      }

      root.append(card);
    }
  } catch (e) {
    root.textContent = `Unable to load approvals: ${e.message}. Check /api/approvals and your Uvicorn terminal.`;
    console.error('Approvals loading failed:', e);
  }
}

// Boot ambient background
initGenZBackground();