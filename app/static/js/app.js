
// ============================================================
// ATLAS ENTERPRISE AI
// Frontend Application
// ============================================================

// DOM helper
const $ = id => document.getElementById(id);

// ============================================================
// CONVERSATION MANAGEMENT
// ============================================================

let conversationId =
    sessionStorage.getItem('atlas_conversation_id') ||
    crypto.randomUUID();

sessionStorage.setItem('atlas_conversation_id', conversationId);

$('newChat').onclick = () => {
    conversationId = crypto.randomUUID();

    sessionStorage.setItem(
        'atlas_conversation_id',
        conversationId
    );

    $('messages').replaceChildren();

    toast('Started a new conversation');
};

// ============================================================
// NOTIFICATIONS
// ============================================================

let toastTimer;

const toast = message => {
    const el = $('toast');

    if (!el) return;

    el.textContent = message;
    el.style.display = 'block';

    clearTimeout(toastTimer);

    toastTimer = setTimeout(() => {
        el.style.display = 'none';
    }, 4000);
};

// ============================================================
// API CLIENT
// ============================================================

const api = async (path, options = {}) => {

    const headers = {
        ...(options.body instanceof FormData
            ? {}
            : { 'Content-Type': 'application/json' }),
        ...(options.headers || {})
    };

    const res = await fetch(path, {
        ...options,
        headers
    });

    const contentType = res.headers.get('content-type') || '';

    let data;

    if (contentType.includes('application/json')) {
        data = await res.json();
    } else {
        data = await res.text();
    }

    if (!res.ok) {

        const message =
            typeof data === 'object'
                ? data.detail || data.message || 'Request failed'
                : data || 'Request failed';

        throw Error(message);
    }

    return data;
};

// ============================================================
// NAVIGATION
// ============================================================

function view(name) {

    ['chat', 'docs', 'approval', 'admin'].forEach(x => {

        $(x + 'View').classList.toggle(
            'hidden',
            x !== name
        );

        $(x + 'Tab').classList.toggle(
            'active',
            x === name
        );

    });

    $('heading').textContent = {
        chat: "Ask your organization's knowledge",
        docs: 'Document management',
        approval: 'Approval requests',
        admin: 'Operational overview'
    }[name];

    if (name === 'docs') loadDocs();
    if (name === 'admin') loadMetrics();
    if (name === 'approval') loadApprovals();
}

$('chatTab').onclick = () => view('chat');
$('docsTab').onclick = () => view('docs');
$('adminTab').onclick = () => view('admin');
$('approvalTab').onclick = () => view('approval');

$('refreshApprovals').onclick = loadApprovals;

// ============================================================
// CHAT MESSAGE DISPLAY
// ============================================================

function addMessage(content, kind, sources = []) {

    const el = document.createElement('div');

    el.className = 'message ' + kind;
    el.textContent = content;

    if (sources.length) {

        const wrap = document.createElement('div');

        wrap.className = 'sources';

        sources.forEach(s => {

            const details = document.createElement('details');

            const title = document.createElement('summary');

            title.textContent =
                `[${s.index}] ${s.title} — page ${s.page}`;

            const excerpt = document.createElement('p');

            excerpt.textContent = s.excerpt;

            details.append(title, excerpt);

            wrap.append(details);

        });

        el.append(wrap);

        const feedback = document.createElement('button');

        feedback.textContent = '👍 Helpful';

        feedback.onclick = async () => {

            try {

                await api('/api/feedback', {
                    method: 'POST',
                    body: JSON.stringify({
                        rating: 1
                    })
                });

                toast('Feedback saved');

            } catch (e) {

                toast(e.message);

            }

        };

        el.append(feedback);
    }

    $('messages').append(el);

    $('messages').scrollTo({
        top: $('messages').scrollHeight,
        behavior: 'smooth'
    });
}

// ============================================================
// CHAT SUBMISSION
// ============================================================

$('chatForm').onsubmit = async e => {

    e.preventDefault();

    const q = $('question').value.trim();

    if (!q) return;

    addMessage(q, 'user');

    $('question').value = '';

    addMessage(
        'Searching approved documents...',
        'assistant'
    );

    const loading = $('messages').lastElementChild;

    try {

        const r = await api('/api/chat', {

            method: 'POST',

            body: JSON.stringify({
                question: q,
                conversation_id: conversationId
            })

        });

        loading.remove();

        addMessage(
            r.answer,
            'assistant',
            r.sources || []
        );

        if (r.status === 'pending_approval') {

            const btn = document.createElement('button');

            btn.textContent = 'Review approval request →';

            btn.onclick = () => view('approval');

            $('messages').lastElementChild.append(btn);

        }

    } catch (err) {

        loading.textContent = err.message;

    }
};

// ============================================================
// SUGGESTED QUESTIONS
// ============================================================

document.querySelectorAll('[data-q]').forEach(button => {

    button.onclick = () => {

        $('question').value = button.dataset.q;

        $('question').focus();

    };

});

// ============================================================
// DOCUMENT MANAGEMENT
// ============================================================

async function loadDocs() {

    const container = $('docs');

    try {

        container.textContent = 'Loading documents...';

        const r = await api('/api/documents');

        container.replaceChildren();

        if (!r.documents || !r.documents.length) {

            container.textContent = 'No documents uploaded yet.';

            return;
        }

        r.documents.forEach(d => {

            const row = document.createElement('div');

            row.className = 'document-row';

            const status = String(d.status || 'UNKNOWN')
                .toUpperCase();

            row.textContent =
                `${d.title} — ${status} (v${d.current_version})`;

            container.append(row);

        });

    } catch (e) {

        container.textContent = e.message;

    }
}

// ============================================================
// DOCUMENT UPLOAD
// ============================================================

let uploading = false;

$('uploadForm').onsubmit = async e => {

    e.preventDefault();

    if (uploading) return;

    const fileInput = $('file');

    const f = fileInput.files[0];

    if (!f) {

        toast('Please select a document');

        return;
    }

    // PDF validation

    if (
        f.type !== 'application/pdf' &&
        !f.name.toLowerCase().endsWith('.pdf')
    ) {

        toast('Only PDF files are supported');

        return;
    }

    // File size validation

    if (f.size > 10 * 1024 * 1024) {

        toast('Maximum file size is 10 MB');

        return;
    }

    const submitButton =
        $('uploadForm').querySelector('[type="submit"]');

    uploading = true;

    if (submitButton) submitButton.disabled = true;

    try {

        // ----------------------------------------------------
        // STEP 1: CREATE DOCUMENT UPLOAD REQUEST
        // ----------------------------------------------------

        toast('Creating upload request...');

        const r = await api('/api/documents/uploads', {

            method: 'POST',

            body: JSON.stringify({

                filename: f.name

            })

        });

        if (!r.upload_url || !r.document_id) {

            throw Error(
                'Backend did not return a valid S3 upload URL'
            );

        }

        console.log(
            'Upload initialized:',
            r.document_id
        );

        // ----------------------------------------------------
        // STEP 2: UPLOAD FILE TO AMAZON S3
        // ----------------------------------------------------

        toast('Uploading document to Amazon S3...');

        const uploadHeaders = r.headers || {};

        const up = await fetch(r.upload_url, {

            method: 'PUT',

            headers: uploadHeaders,

            body: f

        });

        if (!up.ok) {

            const errorText = await up.text();

            throw Error(
                `S3 upload failed: HTTP ${up.status} ${errorText}`
            );

        }

        console.log('S3 upload successful');

        // ----------------------------------------------------
        // STEP 3: CONFIRM UPLOAD WITH BACKEND
        // ----------------------------------------------------

        toast('S3 upload successful. Confirming document...');

        const completed = await api(
            '/api/documents/complete',
            {

                method: 'POST',

                body: JSON.stringify({

                    document_id: r.document_id

                })

            }
        );

        console.log(
            'Completion response:',
            completed
        );

        // ----------------------------------------------------
        // STEP 4: DISPLAY PROCESSING STATUS
        // ----------------------------------------------------

        toast(
            completed.status === 'ready'
                ? 'Document indexed successfully!'
                : 'Upload complete. Document processing started.'
        );

        // ----------------------------------------------------
        // STEP 5: REFRESH DOCUMENT LIST
        // ----------------------------------------------------

        await loadDocs();

        fileInput.value = '';

    } catch (err) {

        console.error(
            'Document upload error:',
            err
        );

        toast(err.message || 'Document upload failed');

    } finally {

        uploading = false;

        if (submitButton) submitButton.disabled = false;

    }

};

// ============================================================
// ADMIN METRICS
// ============================================================

async function loadMetrics() {

    try {

        const metrics = await api(
            '/api/admin/metrics'
        );

        const guardrails = await api(
            '/api/admin/guardrails'
        );

        $('metrics').textContent =
            JSON.stringify(metrics, null, 2);

        $('guardrailMetrics').textContent =
            JSON.stringify(guardrails, null, 2);

    } catch (e) {

        $('metrics').textContent = e.message;

    }
}

// ============================================================
// APPROVAL MANAGEMENT
// ============================================================

async function loadApprovals() {

    const root = $('approvalList');

    root.textContent = 'Loading approvals...';

    try {

        const response = await api(
            '/api/approvals'
        );

        if (!Array.isArray(response.approvals)) {

            throw Error(
                'Approval list missing from API response'
            );

        }

        const approvals = response.approvals;

        const pending = approvals.filter(a =>

            String(a.status)
                .trim()
                .toLowerCase() === 'pending'

        ).length;

        $('approvalSummary').textContent =
            `${pending} pending · ${approvals.length} total`;

        root.replaceChildren();

        if (!approvals.length) {

            root.textContent = 'No approval requests yet.';

            return;
        }

        for (const a of approvals) {

            const card = document.createElement('article');

            card.className = 'approval-card';

            const header = document.createElement('div');

            header.className = 'approval-header';

            const title = document.createElement('strong');

            title.textContent = a.question;

            const badge = document.createElement('span');

            badge.className =
                'approval-status ' + a.status;

            badge.textContent = a.status;

            header.append(title, badge);

            card.append(header);

            const meta = document.createElement('p');

            meta.textContent =
                `Requested by ${a.requester} · ${
                    new Date(a.created_at).toLocaleString()
                }`;

            card.append(meta);

            if (
                String(a.status)
                    .trim()
                    .toLowerCase() === 'pending'
            ) {

                const actions =
                    document.createElement('div');

                actions.className = 'approval-actions';

                for (const [label, approve] of [
                    ['Approve', true],
                    ['Reject', false]
                ]) {

                    const button =
                        document.createElement('button');

                    button.textContent = label;

                    button.className = approve
                        ? 'approve-button'
                        : 'reject-button';

                    button.onclick = async () => {

                        const decision = approve
                            ? 'approve'
                            : 'reject';

                        if (!confirm(
                            `Are you sure you want to ${decision} this request?`
                        )) return;

                        button.disabled = true;

                        try {

                            const result = await api(
                                `/api/approvals/${encodeURIComponent(a.id)}/decision`,
                                {

                                    method: 'POST',

                                    body: JSON.stringify({
                                        approve
                                    })

                                }
                            );

                            toast(
                                `Request ${result.status}. No action executed.`
                            );

                            await loadApprovals();

                        } catch (e) {

                            toast(e.message);

                            button.disabled = false;

                        }

                    };

                    actions.append(button);

                }

                card.append(actions);

            } else {

                const info = document.createElement('p');

                info.textContent =
                    `Reviewed by ${a.reviewer || 'unknown'} · ${
                        a.reviewed_at
                            ? new Date(a.reviewed_at).toLocaleString()
                            : ''
                    } · No action executed`;

                card.append(info);

            }

            root.append(card);

        }

    } catch (e) {

        root.textContent =
            `Unable to load approvals: ${e.message}`;

        console.error(
            'Approval loading failed:',
            e
        );

    }

}

// ============================================================
// INITIALIZATION
// ============================================================

document.addEventListener('DOMContentLoaded', () => {

    loadDocs();

    console.log(
        'ATLAS Enterprise AI frontend initialized'
    );

});
