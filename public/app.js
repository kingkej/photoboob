const DEFAULT_FLOW_PHOTO_MODEL = 'nano2-lite';
const FLOW_PHOTO_MODELS = [
  { id: 'nano2-lite', label: 'Nano Banana 2 Lite' },
  { id: 'nano21', label: 'Nano Banana 2.1' },
  { id: 'nano-pro', label: 'Nano Banana Pro' },
];
const FLOW_MODEL_LABELS = new Map(FLOW_PHOTO_MODELS.map((model) => [model.id, model.label]));

const state = {
  user: null,
  providers: { wiro: false, flow: false },
  textAvailable: false,
  meLoaded: false,

  templates: [],
  templatesLoading: true,
  templatesError: null,

  jobs: [],
  jobsLoading: false,
  jobsError: null,

  view: 'gallery',
  filters: {
    kind: 'all',
    category: 'all',
    search: '',
  },
  jobFilter: 'all',

  // Shared reference photo kept across style switches in-session
  refPhoto: {
    file: null,
    url: null,
  },

  // Studio composer state
  studio: {
    template: null,
    kind: 'photo',
    prompt: '',
    previousPrompt: null,
    provider: null,
    flowPhotoModel: DEFAULT_FLOW_PHOTO_MODEL,
    submitting: false,
    enhancing: false,
    activeJobId: null,
  },

  // Create preset modal state
  presetModal: {
    kind: 'photo',
    previousPrompt: null,
    enhancing: false,
    submitting: false,
    openInStudioAfter: false,
  },

  // Auth modal state
  authModal: {
    mode: 'login',
    pendingAction: null,
    submitting: false,
  },

  // Delete confirmation modal
  confirmDelete: {
    template: null,
    submitting: false,
  },

  // Lightbox state
  lightbox: {
    jobIds: [],
    index: -1,
  },

  pollTimer: null,
  pollInFlight: false,
};

const MAX_PHOTO_BYTES = 5 * 1024 * 1024; // 5 MiB
const MAX_PROMPT_CHARS = 2400;
const MIN_PASSWORD_CHARS = 8;
const MAX_PASSWORD_CHARS = 256;
const TERMINAL_STATUSES = new Set(['completed', 'failed']);
const ALLOWED_MIME_TYPES = new Set(['image/jpeg', 'image/png']);
const POLL_INTERVAL_MS = 4000;

/* ----------------------------- DOM Shortcuts ------------------------------ */

const $ = (id) => document.getElementById(id);

const els = {
  brandLink: $('brand-link'),
  navTabs: Array.from(document.querySelectorAll('.nav-tab')),
  navPresetsCount: $('nav-presets-count'),
  navHistoryCount: $('nav-history-count'),
  navActivePulse: $('nav-active-pulse'),
  openStudioBtn: $('open-studio-btn'),
  authSlot: $('auth-slot'),

  globalNoticeWrap: $('global-notice-wrap'),
  globalNotice: $('global-notice'),

  views: {
    gallery: $('view-gallery'),
    presets: $('view-presets'),
    history: $('view-history'),
  },

  // Gallery
  entryTiles: $('entry-tiles'),
  galleryToolbar: $('gallery-toolbar'),
  kindButtons: Array.from(document.querySelectorAll('[data-kind]')),
  countKindAll: $('count-kind-all'),
  countKindPhoto: $('count-kind-photo'),
  countKindVideo: $('count-kind-video'),
  gallerySearch: $('gallery-search'),
  gallerySearchClear: $('gallery-search-clear'),
  toolbarNewPresetBtn: $('toolbar-new-preset-btn'),
  categoryRail: $('category-rail'),
  galleryMetaRow: $('gallery-meta-row'),
  galleryResultsLabel: $('gallery-results-label'),
  resetFiltersInline: $('reset-filters-inline'),
  lookbookGrid: $('lookbook-grid'),

  // Presets view
  presetsNewBtn: $('presets-new-btn'),
  presetsContent: $('presets-content'),

  // History view
  historyRefreshBtn: $('history-refresh-btn'),
  historyCreateBtn: $('history-create-btn'),
  historyToolbar: $('history-toolbar'),
  jobFilterButtons: Array.from(document.querySelectorAll('[data-job-filter]')),
  historyContent: $('history-content'),

  // Studio modal
  studioModal: $('studio-modal'),
  studioModalTitle: $('studio-modal-title'),
  studioKindBadge: $('studio-kind-badge'),
  studioStage: $('studio-stage'),
  studioStyleCategory: $('studio-style-category'),
  studioStyleName: $('studio-style-name'),
  studioNewPresetBtn: $('studio-new-preset-btn'),
  studioStylePicker: $('studio-style-picker'),
  studioTemplateSelect: $('studio-template-select'),
  studioForm: $('studio-form'),
  studioDropzone: $('studio-dropzone'),
  studioPhotoInput: $('studio-photo-input'),
  dropzoneEmpty: $('dropzone-empty'),
  dropzonePreview: $('dropzone-preview'),
  dropzonePreviewImg: $('dropzone-preview-img'),
  dropzoneFilename: $('dropzone-filename'),
  dropzoneFilesize: $('dropzone-filesize'),
  replacePhotoBtn: $('replace-photo-btn'),
  removePhotoBtn: $('remove-photo-btn'),
  studioPhotoError: $('studio-photo-error'),
  studioMotionNotice: $('studio-motion-notice'),
  studioPrompt: $('studio-prompt'),
  studioPromptCount: $('studio-prompt-count'),
  studioResetPromptBtn: $('studio-reset-prompt-btn'),
  studioUndoEnhanceBtn: $('studio-undo-enhance-btn'),
  studioEnhanceBtn: $('studio-enhance-btn'),
  studioEnhanceHint: $('studio-enhance-hint'),
  studioSavePresetBtn: $('studio-save-preset-btn'),
  studioPromptError: $('studio-prompt-error'),
  providerCardWiro: $('provider-card-wiro'),
  providerCardFlow: $('provider-card-flow'),
  providerWiro: $('provider-wiro'),
  providerFlow: $('provider-flow'),
  providerBadgeWiro: $('provider-badge-wiro'),
  providerBadgeFlow: $('provider-badge-flow'),
  providerDescWiro: $('provider-desc-wiro'),
  studioFlowModelWrap: $('studio-flow-model-wrap'),
  studioFlowModel: $('studio-flow-model'),
  studioProviderAlert: $('studio-provider-alert'),
  studioFormError: $('studio-form-error'),
  studioAuthNote: $('studio-auth-note'),
  studioSubmitBtn: $('studio-submit-btn'),

  // Auth modal
  authModal: $('auth-modal'),
  authModalTitle: $('auth-modal-title'),
  authTabs: Array.from(document.querySelectorAll('[data-auth-mode]')),
  authContextNote: $('auth-context-note'),
  authForm: $('auth-form'),
  authEmail: $('auth-email'),
  authPassword: $('auth-password'),
  authPasswordHint: $('auth-password-hint'),
  authPasswordToggle: $('auth-password-toggle'),
  authError: $('auth-error'),
  authSubmitBtn: $('auth-submit-btn'),

  // Preset modal
  presetModal: $('preset-modal'),
  presetForm: $('preset-form'),
  presetTitle: $('preset-title'),
  presetKindButtons: Array.from(document.querySelectorAll('[data-preset-kind]')),
  presetPrompt: $('preset-prompt'),
  presetUndoEnhanceBtn: $('preset-undo-enhance-btn'),
  presetEnhanceBtn: $('preset-enhance-btn'),
  presetEnhanceHint: $('preset-enhance-hint'),
  presetError: $('preset-error'),
  presetSubmitBtn: $('preset-submit-btn'),

  // Confirm modal
  confirmModal: $('confirm-modal'),
  confirmModalDesc: $('confirm-modal-desc'),
  confirmError: $('confirm-error'),
  confirmDeleteBtn: $('confirm-delete-btn'),

  // Lightbox
  lightboxModal: $('lightbox-modal'),
  lightboxKind: $('lightbox-kind'),
  lightboxTitle: $('lightbox-title'),
  lightboxDate: $('lightbox-date'),
  lightboxDownload: $('lightbox-download'),
  lightboxMedia: $('lightbox-media'),
  lightboxPrev: $('lightbox-prev'),
  lightboxNext: $('lightbox-next'),

  toastRegion: $('toast-region'),
};

/* ------------------------------- Utilities -------------------------------- */

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function safeUrl(url) {
  if (typeof url !== 'string') return null;
  const trimmed = url.trim();
  if (!trimmed) return null;
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) return trimmed;
  try {
    const parsed = new URL(trimmed, window.location.origin);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:' || parsed.protocol === 'blob:') {
      return parsed.href;
    }
  } catch {
    return null;
  }
  return null;
}

function isVideoJob(job) {
  if (!job) return false;
  if (job.kind === 'video') return true;
  if (typeof job.resultUrl === 'string' && /\.(mp4|webm|mov)(\?|$)/i.test(job.resultUrl)) {
    return true;
  }
  return false;
}

function normalizeStatus(status) {
  return String(status || 'queued').toLowerCase();
}

function isJobActive(job) {
  return !TERMINAL_STATUSES.has(normalizeStatus(job?.status));
}

function isJobCompleted(job) {
  return normalizeStatus(job?.status) === 'completed';
}

function isJobFailed(job) {
  return normalizeStatus(job?.status) === 'failed';
}

function statusLabel(status) {
  const s = normalizeStatus(status);
  if (s === 'completed') return 'Completed';
  if (s === 'failed') return 'Failed';
  if (s === 'processing') return 'Processing';
  if (s === 'queued') return 'Queued';
  if (s === 'submitting') return 'Submitting';
  return s.charAt(0).toUpperCase() + s.slice(1);
}

function hasMotionReference(template) {
  return Boolean(template && template.kind === 'video' && template.motionUrl);
}

function isWiroMotionTransferActive() {
  return hasMotionReference(state.studio.template) && state.studio.provider === 'wiro';
}

function normalizeFlowPhotoModel(value) {
  return FLOW_MODEL_LABELS.has(value) ? value : DEFAULT_FLOW_PHOTO_MODEL;
}

function isFlowPhotoSelected(template = state.studio.template) {
  const kind = template ? (template.kind === 'video' ? 'video' : 'photo') : state.studio.kind;
  return state.studio.provider === 'flow' && kind === 'photo';
}

function formatFlowModelLabel(model) {
  if (typeof model !== 'string') return '';
  const trimmed = model.trim();
  if (!trimmed) return '';
  return FLOW_MODEL_LABELS.get(trimmed) || trimmed;
}

function getJobModelLabel(job) {
  if (!job || String(job.provider || '').toLowerCase() !== 'flow') return '';
  return formatFlowModelLabel(job.model);
}

function formatFileSize(bytes) {
  if (!Number.isFinite(bytes) || bytes <= 0) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MiB`;
}

function formatTimestamp(value) {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  const diffSec = Math.round((Date.now() - date.getTime()) / 1000);
  if (diffSec >= 0 && diffSec < 60) return 'Just now';
  if (diffSec >= 60 && diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
  if (diffSec >= 3600 && diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
  return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
}

function showToast(message, variant = 'default') {
  const toast = document.createElement('div');
  toast.className = `toast${variant === 'error' ? ' is-error' : variant === 'success' ? ' is-success' : ''}`;
  toast.textContent = message;
  els.toastRegion.appendChild(toast);

  window.setTimeout(() => {
    toast.style.opacity = '0';
    toast.style.transform = 'translateY(6px)';
    toast.style.transition = 'opacity 180ms ease, transform 180ms ease';
    window.setTimeout(() => toast.remove(), 200);
  }, 3600);
}

/* ------------------------------- API Client ------------------------------- */

async function apiRequest(path, options = {}) {
  const fetchOptions = {
    credentials: 'same-origin',
    ...options,
    headers: {
      ...(options.headers || {}),
    },
  };

  if (options.json !== undefined) {
    fetchOptions.body = JSON.stringify(options.json);
    fetchOptions.headers['Content-Type'] = 'application/json';
    delete fetchOptions.json;
  }

  let response;
  try {
    response = await fetch(path, fetchOptions);
  } catch {
    const err = new Error('Network error. Please check your connection and try again.');
    err.status = 0;
    throw err;
  }

  const contentType = response.headers.get('content-type') || '';
  let data = null;
  if (contentType.includes('application/json')) {
    try {
      data = await response.json();
    } catch {
      data = null;
    }
  } else {
    const text = await response.text().catch(() => '');
    if (text) {
      try {
        data = JSON.parse(text);
      } catch {
        data = { error: text };
      }
    }
  }

  if (!response.ok) {
    const message = (data && typeof data.error === 'string' && data.error.trim())
      ? data.error.trim()
      : `Request failed (${response.status})`;
    const err = new Error(message);
    err.status = response.status;
    err.data = data;
    throw err;
  }

  return data || {};
}

/* ---------------------------- Data Operations ----------------------------- */

async function loadMe() {
  try {
    const data = await apiRequest('/api/me');
    state.user = data.user || null;
    state.providers = {
      wiro: Boolean(data.providers?.wiro),
      flow: Boolean(data.providers?.flow),
    };
    state.textAvailable = Boolean(data.textAvailable);
    state.meLoaded = true;
  } catch (err) {
    state.meLoaded = true;
    showToast(err.message || 'Could not check studio session.', 'error');
  }

  renderHeaderAuth();
  renderEngineStatus();
  syncStudioControls();
  syncPresetModalEnhanceState();
}

async function loadTemplates() {
  state.templatesLoading = true;
  state.templatesError = null;
  renderGallery();
  renderPresetsView();

  try {
    const data = await apiRequest('/api/templates');
    state.templates = Array.isArray(data.templates) ? data.templates : [];
    state.templatesError = null;
  } catch (err) {
    state.templatesError = err.message || 'Could not load style catalog.';
  } finally {
    state.templatesLoading = false;
  }

  renderNavCounts();
  renderGallery();
  renderPresetsView();
  populateStudioTemplateSelect();
}

async function loadJobs({ silent = false } = {}) {
  if (!state.user) {
    state.jobs = [];
    state.jobsLoading = false;
    state.jobsError = null;
    stopPolling();
    renderNavCounts();
    renderHistoryView();
    return;
  }

  if (!silent) {
    state.jobsLoading = true;
    state.jobsError = null;
    renderHistoryView();
  }

  try {
    const data = await apiRequest('/api/jobs');
    state.jobs = Array.isArray(data.jobs) ? data.jobs : [];
    state.jobsError = null;
  } catch (err) {
    if (err.status === 401) {
      state.user = null;
      state.jobs = [];
      renderHeaderAuth();
    } else if (!silent) {
      state.jobsError = err.message || 'Could not load creations.';
    }
  } finally {
    state.jobsLoading = false;
  }

  renderNavCounts();
  renderHistoryView();
  renderStudioStage();
  ensurePolling();
}

function upsertJob(job) {
  if (!job || !job.id) return;
  const idx = state.jobs.findIndex((item) => item.id === job.id);
  if (idx >= 0) {
    state.jobs[idx] = { ...state.jobs[idx], ...job };
  } else {
    state.jobs.unshift(job);
  }
}

function ensurePolling() {
  const hasActive = Boolean(state.user) && state.jobs.some(isJobActive);
  if (!hasActive) {
    stopPolling();
    return;
  }
  if (!state.pollTimer) {
    state.pollTimer = window.setInterval(pollActiveJobs, POLL_INTERVAL_MS);
  }
}

function stopPolling() {
  if (state.pollTimer) {
    window.clearInterval(state.pollTimer);
    state.pollTimer = null;
  }
}

async function pollActiveJobs() {
  if (document.hidden || state.pollInFlight || !state.user) return;
  const activeJobs = state.jobs.filter(isJobActive);
  if (activeJobs.length === 0) {
    stopPolling();
    return;
  }

  state.pollInFlight = true;
  try {
    const results = await Promise.allSettled(
      activeJobs.map((job) => apiRequest(`/api/jobs/${encodeURIComponent(job.id)}`))
    );

    let changed = false;
    for (let i = 0; i < results.length; i += 1) {
      const outcome = results[i];
      const prevJob = activeJobs[i];
      if (outcome.status === 'fulfilled' && outcome.value?.job) {
        const nextJob = outcome.value.job;
        const wasActive = isJobActive(prevJob);
        upsertJob(nextJob);
        changed = true;

        if (wasActive && isJobCompleted(nextJob)) {
          showToast(`"${nextJob.title || 'Creation'}" is ready.`, 'success');
        } else if (wasActive && isJobFailed(nextJob)) {
          showToast(nextJob.error || `"${nextJob.title || 'Creation'}" failed.`, 'error');
        }
      } else if (outcome.status === 'rejected' && outcome.reason?.status === 401) {
        state.user = null;
        state.jobs = [];
        stopPolling();
        renderHeaderAuth();
        changed = true;
        break;
      }
    }

    if (changed) {
      renderNavCounts();
      renderHistoryView();
      renderStudioStage();
      ensurePolling();
    }
  } finally {
    state.pollInFlight = false;
  }
}

/* ---------------------------- Provider Helpers ---------------------------- */

function pickDefaultProvider(template, preferred = null) {
  const { wiro, flow } = state.providers;
  // For motion-transfer dance presets, prefer Wiro when available unless user explicitly chose Flow
  if (preferred === 'wiro' && wiro) return 'wiro';
  if (preferred === 'flow' && flow) return 'flow';
  if (hasMotionReference(template)) {
    if (wiro) return 'wiro';
    if (flow) return 'flow';
    return null;
  }
  if (wiro) return 'wiro';
  if (flow) return 'flow';
  return null;
}

/* ----------------------------- Reference Photo ---------------------------- */

function setReferencePhoto(file) {
  if (!file) return false;
  if (!ALLOWED_MIME_TYPES.has(file.type)) {
    const msg = 'Choose a JPEG or PNG photo.';
    els.studioPhotoError.textContent = msg;
    els.studioPhotoError.hidden = false;
    showToast(msg, 'error');
    return false;
  }
  if (file.size <= 0 || file.size > MAX_PHOTO_BYTES) {
    const msg = 'Choose a JPEG or PNG photo up to 5 MiB.';
    els.studioPhotoError.textContent = msg;
    els.studioPhotoError.hidden = false;
    showToast(msg, 'error');
    return false;
  }

  if (state.refPhoto.url) {
    URL.revokeObjectURL(state.refPhoto.url);
  }

  state.refPhoto.file = file;
  state.refPhoto.url = URL.createObjectURL(file);
  els.studioPhotoError.hidden = true;
  renderReferencePhotoUI();
  return true;
}

function clearReferencePhoto() {
  if (state.refPhoto.url) {
    URL.revokeObjectURL(state.refPhoto.url);
  }
  state.refPhoto.file = null;
  state.refPhoto.url = null;
  els.studioPhotoInput.value = '';
  renderReferencePhotoUI();
}

function renderReferencePhotoUI() {
  const { file, url } = state.refPhoto;

  if (file && url) {
    els.dropzoneEmpty.hidden = true;
    els.dropzonePreview.hidden = false;
    els.dropzonePreviewImg.src = url;
    els.dropzoneFilename.textContent = file.name;
    els.dropzoneFilesize.textContent = `${file.type === 'image/png' ? 'PNG' : 'JPEG'} · ${formatFileSize(file.size)}`;
  } else {
    els.dropzoneEmpty.hidden = false;
    els.dropzonePreview.hidden = true;
    els.dropzonePreviewImg.removeAttribute('src');
  }
}

/* ----------------------------- Rendering: Chrome -------------------------- */

function renderHeaderAuth() {
  if (state.user) {
    const email = state.user.email || 'Account';
    const initial = email.charAt(0).toUpperCase();
    const extraBadge = state.user.role && state.user.role !== 'user'
      ? state.user.role
      : (state.user.plan && state.user.plan !== 'free' ? state.user.plan : '');

    els.authSlot.innerHTML = `
      <div class="user-pill" title="${escapeHtml(email)}">
        <span class="user-avatar" aria-hidden="true">${escapeHtml(initial)}</span>
        <span class="user-email">${escapeHtml(email)}</span>
        ${extraBadge ? `<span class="user-tag">${escapeHtml(extraBadge)}</span>` : ''}
      </div>
      <button type="button" class="btn btn-ghost btn-sm" id="header-logout-btn">Sign out</button>
    `;
    $('header-logout-btn').addEventListener('click', handleLogout);
  } else {
    els.authSlot.innerHTML = `
      <button type="button" class="btn btn-ghost btn-sm" id="header-signin-btn">Sign in</button>
      <button type="button" class="btn btn-secondary btn-sm hide-xs" id="header-register-btn">Create account</button>
    `;
    $('header-signin-btn').addEventListener('click', () => openAuthModal('login'));
    $('header-register-btn').addEventListener('click', () => openAuthModal('register'));
  }
}

function renderEngineStatus() {
  if (!state.meLoaded) return;

  const { wiro, flow } = state.providers;
  if (!wiro && !flow) {
    els.globalNoticeWrap.hidden = false;
    els.globalNotice.textContent = 'Generation engines are currently offline. You can still browse looks, manage presets, and view saved creations.';
  } else {
    els.globalNoticeWrap.hidden = true;
  }
}

function renderNavCounts() {
  const customCount = state.templates.filter((t) => t.custom).length;
  if (customCount > 0) {
    els.navPresetsCount.textContent = String(customCount);
    els.navPresetsCount.hidden = false;
  } else {
    els.navPresetsCount.hidden = true;
  }

  const jobCount = state.jobs.length;
  const hasActive = state.jobs.some(isJobActive);
  els.navActivePulse.hidden = !hasActive;
  if (jobCount > 0) {
    els.navHistoryCount.textContent = String(jobCount);
    els.navHistoryCount.hidden = false;
  } else {
    els.navHistoryCount.hidden = true;
  }
}

function switchView(nextView) {
  if (!els.views[nextView]) return;
  state.view = nextView;

  els.navTabs.forEach((tab) => {
    const active = tab.dataset.view === nextView;
    tab.classList.toggle('is-active', active);
    if (active) tab.setAttribute('aria-current', 'page');
    else tab.removeAttribute('aria-current');
  });

  Object.entries(els.views).forEach(([key, section]) => {
    section.hidden = key !== nextView;
  });

  if (nextView === 'history' && state.user && !state.jobsLoading) {
    loadJobs({ silent: state.jobs.length > 0 });
  }
}

/* --------------------------- Rendering: Lookbook -------------------------- */

function renderEditorialPlate(template) {
  const isVideo = template.kind === 'video';
  return `
    <div class="style-plate${isVideo ? ' is-video' : ''}">
      <div class="style-plate-frame" aria-hidden="true"></div>
      <span class="style-plate-cat">${escapeHtml(template.category || (template.custom ? 'My presets' : 'Studio Look'))}</span>
      <h3 class="style-plate-title">${escapeHtml(template.title)}</h3>
      <p class="style-plate-prompt">${escapeHtml(template.prompt || '')}</p>
    </div>
  `;
}

function createTemplateCard(template) {
  const article = document.createElement('article');
  article.className = 'style-card';

  const imgSrc = safeUrl(template.image);
  const isMotion = hasMotionReference(template);
  const kindLabel = template.kind === 'video' ? 'Video' : 'Photo';
  const kindIcon = template.kind === 'video'
    ? '<svg viewBox="0 0 16 16" width="12" height="12" fill="none" aria-hidden="true"><path d="M5.5 4.2L12 8L5.5 11.8V4.2Z" fill="currentColor"/></svg>'
    : '<svg viewBox="0 0 16 16" width="12" height="12" fill="none" aria-hidden="true"><rect x="2.5" y="4" width="11" height="8.5" rx="1.8" stroke="currentColor" stroke-width="1.3"/><circle cx="8" cy="8.25" r="2.1" stroke="currentColor" stroke-width="1.3"/></svg>';

  const trigger = document.createElement('button');
  trigger.type = 'button';
  trigger.className = 'style-card-trigger';
  trigger.setAttribute('aria-label', `Open ${template.title} (${kindLabel}) in studio`);
  trigger.innerHTML = `
    <div class="style-card-visual">
      ${imgSrc
        ? `<img class="style-card-media" src="${escapeHtml(imgSrc)}" alt="${escapeHtml(template.title)}" loading="lazy" decoding="async">`
        : renderEditorialPlate(template)}
    </div>
    <div class="style-card-top">
      <div class="style-badges">
        <span class="badge badge-glass">${kindIcon}<span>${kindLabel}</span></span>
        ${isMotion ? '<span class="badge badge-motion">Motion Ref</span>' : ''}
        ${template.custom ? '<span class="badge badge-custom">Preset</span>' : ''}
      </div>
    </div>
    <div class="style-card-scrim">
      <div class="style-card-meta">
        <h3 class="style-card-title">${escapeHtml(template.title)}</h3>
        <p class="style-card-cat">${escapeHtml(template.category || (template.custom ? 'My presets' : 'Editorial'))}</p>
      </div>
      <span class="style-card-cta">Use look</span>
    </div>
  `;

  if (imgSrc) {
    const img = trigger.querySelector('.style-card-media');
    img.addEventListener('error', () => {
      const visual = trigger.querySelector('.style-card-visual');
      if (visual) visual.innerHTML = renderEditorialPlate(template);
    }, { once: true });
  }

  trigger.addEventListener('click', () => openStudioWithTemplate(template));
  article.appendChild(trigger);

  if (template.custom) {
    const delBtn = document.createElement('button');
    delBtn.type = 'button';
    delBtn.className = 'card-delete-btn';
    delBtn.setAttribute('aria-label', `Delete preset ${template.title}`);
    delBtn.title = 'Delete preset';
    delBtn.innerHTML = `
      <svg viewBox="0 0 18 18" width="14" height="14" fill="none" aria-hidden="true">
        <path d="M3.75 5.25H14.25M7 5.25V3.75C7 3.34 7.34 3 7.75 3H10.25C10.66 3 11 3.34 11 3.75V5.25M5.25 5.25L5.8 14C5.84 14.56 6.3 15 6.86 15H11.14C11.7 15 12.16 14.56 12.2 14L12.75 5.25" stroke="currentColor" stroke-width="1.45" stroke-linecap="round" stroke-linejoin="round"/>
      </svg>
    `;
    delBtn.addEventListener('click', (event) => {
      event.stopPropagation();
      openConfirmDeleteModal(template);
    });
    article.appendChild(delBtn);
  }

  return article;
}

function getFilteredTemplates() {
  const { kind, category, search } = state.filters;
  const query = search.trim().toLowerCase();

  return state.templates.filter((tpl) => {
    if (kind !== 'all' && tpl.kind !== kind) return false;
    if (category === '__custom__') {
      if (!tpl.custom) return false;
    } else if (category === '__animate__') {
      if (!isAnimateTemplate(tpl)) return false;
    } else if (category === '__dance__') {
      if (!isDanceTemplate(tpl)) return false;
    } else if (category !== 'all') {
      if (tpl.custom || (tpl.category || '') !== category) return false;
    }
    if (query) {
      const haystack = `${tpl.title || ''} ${tpl.category || ''} ${tpl.prompt || ''}`.toLowerCase();
      if (!haystack.includes(query)) return false;
    }
    return true;
  });
}

function isDanceTemplate(tpl) {
  return Boolean(tpl && (tpl.motionUrl || /\bdance/i.test(tpl.category || '') || /\bdance/i.test(tpl.title || '')));
}

function isAnimateTemplate(tpl) {
  return Boolean(tpl && tpl.kind === 'video' && !isDanceTemplate(tpl));
}

function scrollToGalleryToolbar() {
  if (els.galleryToolbar) {
    els.galleryToolbar.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
}

function renderEntryTiles() {
  if (!els.entryTiles) return;

  if (state.templatesLoading) {
    els.entryTiles.innerHTML = `
      <div class="entry-tile-skeleton" aria-hidden="true"></div>
      <div class="entry-tile-skeleton" aria-hidden="true"></div>
      <div class="entry-tile-skeleton" aria-hidden="true"></div>
    `;
    return;
  }

  const catalog = state.templates.filter((t) => !t.custom);
  const animateList = catalog.filter(isAnimateTemplate);
  const danceList = catalog.filter(isDanceTemplate);
  const photoList = catalog.filter((t) => t.kind === 'photo');

  const usedImages = new Set();
  const pickDistinctImage = (lists) => {
    for (const list of lists) {
      const fresh = list.find((t) => {
        const u = safeUrl(t.image);
        return u && !usedImages.has(u);
      });
      if (fresh) {
        const u = safeUrl(fresh.image);
        usedImages.add(u);
        return u;
      }
    }
    for (const list of lists) {
      const any = list.find((t) => safeUrl(t.image));
      if (any) return safeUrl(any.image);
    }
    return null;
  };

  const animateImg = pickDistinctImage([animateList, catalog.filter((t) => t.kind === 'video'), catalog]);
  const danceImg = pickDistinctImage([danceList, catalog.filter((t) => t.kind === 'video'), catalog]);
  const photoImg = pickDistinctImage([photoList, catalog]);

  const danceCategory = danceList.find((t) => t.category)?.category || null;
  const animateCategory = animateList.find((t) => t.category)?.category || null;
  const allAnimateShareCategory = Boolean(animateCategory) && animateList.length > 0 && animateList.every((t) => t.category === animateCategory);
  const allDanceShareCategory = Boolean(danceCategory) && danceList.length > 0 && danceList.every((t) => t.category === danceCategory);

  const isAnimateActive = state.filters.kind === 'video' && (
    state.filters.category === '__animate__' || (allAnimateShareCategory && state.filters.category === animateCategory)
  );
  const isDanceActive = state.filters.kind === 'video' && (
    state.filters.category === '__dance__' || (allDanceShareCategory && state.filters.category === danceCategory)
  );
  const isPhotoActive = state.filters.kind === 'photo' && state.filters.category === 'all';

  const tiles = [
    {
      title: 'Animate a photo',
      count: animateList.length,
      image: animateImg,
      fallbackKind: 'video',
      active: isAnimateActive,
      onClick: () => {
        if (animateList.length === 1) {
          openStudioWithTemplate(animateList[0]);
          return;
        }
        state.filters.search = '';
        els.gallerySearch.value = '';
        state.filters.kind = 'video';
        state.filters.category = allAnimateShareCategory ? animateCategory : '__animate__';
        renderGallery();
        scrollToGalleryToolbar();
      },
    },
    {
      title: 'Dance',
      count: danceList.length,
      image: danceImg,
      fallbackKind: 'video',
      active: isDanceActive,
      onClick: () => {
        if (danceList.length === 1) {
          openStudioWithTemplate(danceList[0]);
          return;
        }
        state.filters.search = '';
        els.gallerySearch.value = '';
        state.filters.kind = 'video';
        state.filters.category = allDanceShareCategory ? danceCategory : '__dance__';
        renderGallery();
        scrollToGalleryToolbar();
      },
    },
    {
      title: 'Photo shoot',
      count: photoList.length,
      image: photoImg,
      fallbackKind: 'photo',
      active: isPhotoActive,
      onClick: () => {
        if (photoList.length === 1) {
          openStudioWithTemplate(photoList[0]);
          return;
        }
        state.filters.search = '';
        els.gallerySearch.value = '';
        state.filters.kind = 'photo';
        state.filters.category = 'all';
        renderGallery();
        scrollToGalleryToolbar();
      },
    },
  ];

  els.entryTiles.innerHTML = '';
  tiles.forEach((tile) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `entry-tile${tile.active ? ' is-active' : ''}`;
    btn.innerHTML = `
      ${tile.image
        ? `<img class="entry-tile-img" src="${escapeHtml(tile.image)}" alt="${escapeHtml(tile.title)}" decoding="async">`
        : renderEditorialPlate({ title: tile.title, category: 'Studio', kind: tile.fallbackKind, prompt: '' })}
      <div class="entry-tile-scrim">
        <div class="entry-tile-row">
          <div>
            <h2 class="entry-tile-title">${escapeHtml(tile.title)}</h2>
            ${tile.count > 0 ? `<p class="entry-tile-count">${tile.count} ${tile.count === 1 ? 'look' : 'looks'}</p>` : ''}
          </div>
          <span class="entry-tile-arrow" aria-hidden="true">
            <svg viewBox="0 0 20 20" width="16" height="16" fill="none">
              <path d="M5 10H15M15 10L10.5 5.5M15 10L10.5 14.5" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/>
            </svg>
          </span>
        </div>
      </div>
    `;
    if (tile.image) {
      const img = btn.querySelector('.entry-tile-img');
      img.addEventListener('error', () => img.remove(), { once: true });
    }
    btn.addEventListener('click', tile.onClick);
    els.entryTiles.appendChild(btn);
  });
}

function renderGallery() {
  renderEntryTiles();

  const totalCount = state.templates.length;
  const photoCount = state.templates.filter((t) => t.kind === 'photo').length;
  const videoCount = state.templates.filter((t) => t.kind === 'video').length;

  els.countKindAll.textContent = totalCount ? String(totalCount) : '';
  els.countKindPhoto.textContent = photoCount ? String(photoCount) : '';
  els.countKindVideo.textContent = videoCount ? String(videoCount) : '';

  els.kindButtons.forEach((btn) => {
    const active = btn.dataset.kind === state.filters.kind;
    btn.classList.toggle('is-active', active);
    btn.setAttribute('aria-selected', String(active));
  });

  // Render category pills dynamically (keep custom presets under a single dedicated pill)
  const categories = [];
  const seen = new Set();
  for (const tpl of state.templates) {
    if (tpl.custom) continue;
    const cat = (tpl.category || '').trim();
    if (cat && !seen.has(cat)) {
      seen.add(cat);
      categories.push(cat);
    }
  }
  const hasCustom = state.templates.some((t) => t.custom);

  const specialCategories = new Set(['all', '__custom__', '__animate__', '__dance__']);
  if (!specialCategories.has(state.filters.category) && !seen.has(state.filters.category)) {
    state.filters.category = 'all';
  }
  if (state.filters.category === '__custom__' && !hasCustom) {
    state.filters.category = 'all';
  }

  const pills = [{ id: 'all', label: 'All Styles' }];
  if (state.filters.category === '__animate__') pills.push({ id: '__animate__', label: 'Animate a photo' });
  if (state.filters.category === '__dance__') pills.push({ id: '__dance__', label: 'Dance' });
  if (hasCustom) pills.push({ id: '__custom__', label: 'My Presets' });
  categories.forEach((cat) => pills.push({ id: cat, label: cat }));

  els.categoryRail.innerHTML = '';
  pills.forEach((pill) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.role = 'tab';
    const isActive = state.filters.category === pill.id;
    btn.className = `cat-pill${isActive ? ' is-active' : ''}`;
    btn.setAttribute('aria-selected', String(isActive));
    btn.textContent = pill.label;
    btn.addEventListener('click', () => {
      state.filters.category = pill.id;
      renderGallery();
    });
    els.categoryRail.appendChild(btn);
  });

  els.gallerySearchClear.hidden = !state.filters.search;

  if (state.templatesLoading) {
    els.galleryMetaRow.hidden = true;
    els.lookbookGrid.innerHTML = Array.from({ length: 8 })
      .map(() => '<div class="skeleton-card" aria-hidden="true"></div>')
      .join('');
    return;
  }

  if (state.templatesError) {
    els.galleryMetaRow.hidden = true;
    els.lookbookGrid.innerHTML = `
      <div class="empty-state">
        <h3>Unable to load style catalog</h3>
        <p>${escapeHtml(state.templatesError)}</p>
        <div class="empty-state-actions">
          <button type="button" class="btn btn-primary btn-sm" id="retry-templates-btn">Try again</button>
        </div>
      </div>
    `;
    $('retry-templates-btn').addEventListener('click', loadTemplates);
    return;
  }

  const filtered = getFilteredTemplates();
  const hasActiveFilter = state.filters.kind !== 'all' || state.filters.category !== 'all' || Boolean(state.filters.search.trim());

  els.galleryMetaRow.hidden = totalCount === 0;
  els.galleryResultsLabel.textContent = hasActiveFilter
    ? `Showing ${filtered.length} of ${totalCount} looks`
    : `${totalCount} curated ${totalCount === 1 ? 'look' : 'looks'}`;
  els.resetFiltersInline.hidden = !hasActiveFilter;

  els.lookbookGrid.innerHTML = '';

  if (filtered.length === 0) {
    els.lookbookGrid.innerHTML = `
      <div class="empty-state">
        <h3>${totalCount === 0 ? 'No styles available yet' : 'No matching styles'}</h3>
        <p>${totalCount === 0
          ? 'Create your first personal preset to start shooting.'
          : 'Try broadening your search or clearing the active category and format filters.'}</p>
        <div class="empty-state-actions">
          ${hasActiveFilter ? '<button type="button" class="btn btn-secondary btn-sm" id="empty-reset-btn">Clear filters</button>' : ''}
          <button type="button" class="btn btn-primary btn-sm" id="empty-create-preset-btn">Create Custom Preset</button>
        </div>
      </div>
    `;
    const resetBtn = $('empty-reset-btn');
    if (resetBtn) resetBtn.addEventListener('click', resetGalleryFilters);
    $('empty-create-preset-btn').addEventListener('click', () => openPresetModal({ openInStudioAfter: true }));
    return;
  }

  const fragment = document.createDocumentFragment();
  filtered.forEach((tpl) => fragment.appendChild(createTemplateCard(tpl)));
  els.lookbookGrid.appendChild(fragment);
}

function resetGalleryFilters() {
  state.filters.kind = 'all';
  state.filters.category = 'all';
  state.filters.search = '';
  els.gallerySearch.value = '';
  renderGallery();
}

/* --------------------------- Rendering: Presets --------------------------- */

function renderPresetsView() {
  if (!state.user) {
    els.presetsContent.innerHTML = `
      <div class="empty-state">
        <div class="empty-state-icon" aria-hidden="true">
          <svg viewBox="0 0 24 24" width="22" height="22" fill="none">
            <path d="M12 15V17M7 10V8C7 5.24 9.24 3 12 3C14.76 3 17 5.24 17 8V10M6 10H18C19.1 10 20 10.9 20 12V19C20 20.1 19.1 21 18 21H6C4.9 21 4 20.1 4 19V12C4 10.9 4.9 10 6 10Z" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/>
          </svg>
        </div>
        <h3>Sign in to save personal presets</h3>
        <p>Create reusable photo and video prompt recipes and launch them straight into your lookbook.</p>
        <div class="empty-state-actions">
          <button type="button" class="btn btn-primary" id="presets-signin-btn">Sign in</button>
          <button type="button" class="btn btn-secondary" id="presets-register-btn">Create account</button>
        </div>
      </div>
    `;
    $('presets-signin-btn').addEventListener('click', () => openAuthModal('login', 'Sign in to view and create personal presets.'));
    $('presets-register-btn').addEventListener('click', () => openAuthModal('register', 'Create an account to save custom presets.'));
    return;
  }

  const customTemplates = state.templates.filter((t) => t.custom);
  if (customTemplates.length === 0) {
    els.presetsContent.innerHTML = `
      <div class="empty-state">
        <div class="empty-state-icon" aria-hidden="true">
          <svg viewBox="0 0 24 24" width="22" height="22" fill="none">
            <path d="M12 5V19M5 12H19" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>
          </svg>
        </div>
        <h3>No custom presets yet</h3>
        <p>Save your favorite lighting setups, styling notes, or motion directions as presets so you can reuse them anytime.</p>
        <div class="empty-state-actions">
          <button type="button" class="btn btn-primary" id="presets-empty-create-btn">Create your first preset</button>
        </div>
      </div>
    `;
    $('presets-empty-create-btn').addEventListener('click', () => openPresetModal({ openInStudioAfter: true }));
    return;
  }

  const grid = document.createElement('div');
  grid.className = 'lookbook-grid';
  customTemplates.forEach((tpl) => grid.appendChild(createTemplateCard(tpl)));
  els.presetsContent.innerHTML = '';
  els.presetsContent.appendChild(grid);
}

/* --------------------------- Rendering: History --------------------------- */

function renderHistoryView() {
  if (!state.user) {
    els.historyToolbar.hidden = true;
    els.historyContent.innerHTML = `
      <div class="empty-state">
        <div class="empty-state-icon" aria-hidden="true">
          <svg viewBox="0 0 24 24" width="22" height="22" fill="none">
            <path d="M12 8V12L14.5 14.5M21 12C21 16.97 16.97 21 12 21C7.03 21 3 16.97 3 12C3 7.03 7.03 3 12 3C16.97 3 21 7.03 21 12Z" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/>
          </svg>
        </div>
        <h3>Sign in to view your creations</h3>
        <p>Your generated portraits, motion clips, and active render queue appear here once signed in.</p>
        <div class="empty-state-actions">
          <button type="button" class="btn btn-primary" id="history-signin-btn">Sign in</button>
          <button type="button" class="btn btn-secondary" id="history-register-btn">Create account</button>
        </div>
      </div>
    `;
    $('history-signin-btn').addEventListener('click', () => openAuthModal('login', 'Sign in to access your creation history.'));
    $('history-register-btn').addEventListener('click', () => openAuthModal('register', 'Create an account to start generating portraits.'));
    return;
  }

  if (state.jobsLoading && state.jobs.length === 0) {
    els.historyToolbar.hidden = true;
    els.historyContent.innerHTML = `
      <div class="jobs-grid">
        <div class="skeleton-card" aria-hidden="true"></div>
        <div class="skeleton-card" aria-hidden="true"></div>
        <div class="skeleton-card" aria-hidden="true"></div>
      </div>
    `;
    return;
  }

  if (state.jobsError && state.jobs.length === 0) {
    els.historyToolbar.hidden = true;
    els.historyContent.innerHTML = `
      <div class="empty-state">
        <h3>Could not load creations</h3>
        <p>${escapeHtml(state.jobsError)}</p>
        <div class="empty-state-actions">
          <button type="button" class="btn btn-primary btn-sm" id="retry-jobs-btn">Retry</button>
        </div>
      </div>
    `;
    $('retry-jobs-btn').addEventListener('click', () => loadJobs());
    return;
  }

  els.historyToolbar.hidden = state.jobs.length === 0;
  els.jobFilterButtons.forEach((btn) => {
    const active = btn.dataset.jobFilter === state.jobFilter;
    btn.classList.toggle('is-active', active);
    btn.setAttribute('aria-selected', String(active));
  });

  if (state.jobs.length === 0) {
    els.historyContent.innerHTML = `
      <div class="empty-state">
        <div class="empty-state-icon" aria-hidden="true">
          <svg viewBox="0 0 24 24" width="22" height="22" fill="none">
            <rect x="3.5" y="4.5" width="17" height="15" rx="2.5" stroke="currentColor" stroke-width="1.6"/>
            <circle cx="12" cy="12" r="3.5" stroke="currentColor" stroke-width="1.6"/>
          </svg>
        </div>
        <h3>No creations yet</h3>
        <p>Pick a look from the gallery, upload your reference portrait, and start your first shoot.</p>
        <div class="empty-state-actions">
          <button type="button" class="btn btn-primary" id="history-browse-btn">Browse Lookbook</button>
        </div>
      </div>
    `;
    $('history-browse-btn').addEventListener('click', () => switchView('gallery'));
    return;
  }

  const filteredJobs = state.jobs.filter((job) => {
    if (state.jobFilter === 'completed') return isJobCompleted(job);
    if (state.jobFilter === 'active') return isJobActive(job);
    if (state.jobFilter === 'failed') return isJobFailed(job);
    return true;
  });

  if (filteredJobs.length === 0) {
    els.historyContent.innerHTML = `
      <div class="empty-state">
        <h3>No creations match this filter</h3>
        <div class="empty-state-actions">
          <button type="button" class="btn btn-secondary btn-sm" id="history-clear-filter-btn">Show all creations</button>
        </div>
      </div>
    `;
    $('history-clear-filter-btn').addEventListener('click', () => {
      state.jobFilter = 'all';
      renderHistoryView();
    });
    return;
  }

  const grid = document.createElement('div');
  grid.className = 'jobs-grid';

  filteredJobs.forEach((job) => {
    const card = document.createElement('article');
    card.className = 'job-card';

    const video = isVideoJob(job);
    const kindText = video ? 'Video' : 'Photo';
    const resultHref = safeUrl(job.resultUrl);
    const completed = isJobCompleted(job);
    const failed = isJobFailed(job);
    const active = isJobActive(job);

    let mediaHtml = '';
    if (completed && resultHref) {
      if (video) {
        mediaHtml = `
          <video class="job-media-video" src="${escapeHtml(resultHref)}" controls playsinline preload="metadata"></video>
        `;
      } else {
        mediaHtml = `
          <button type="button" class="job-media-btn" data-open-lightbox="${escapeHtml(job.id)}" aria-label="View ${escapeHtml(job.title || 'creation')} full size">
            <img class="job-media-img" src="${escapeHtml(resultHref)}" alt="${escapeHtml(job.title || 'Generated portrait')}" loading="lazy">
          </button>
        `;
      }
    } else if (failed) {
      mediaHtml = `
        <div class="job-state-panel is-failed">
          <svg viewBox="0 0 24 24" width="26" height="26" fill="none" aria-hidden="true">
            <circle cx="12" cy="12" r="9" stroke="currentColor" stroke-width="1.6"/>
            <path d="M12 8V12.5M12 16H12.01" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>
          </svg>
          <strong>Generation failed</strong>
          <p class="job-error-msg">${escapeHtml(job.error || 'The engine could not complete this request.')}</p>
        </div>
      `;
    } else {
      mediaHtml = `
        <div class="job-state-panel is-processing">
          <div class="spinner" aria-hidden="true"></div>
          <strong>${escapeHtml(statusLabel(job.status))}…</strong>
          <div class="progress-bar" aria-hidden="true"><div class="progress-bar-fill"></div></div>
          <p class="job-error-msg">Updating automatically as your ${video ? 'motion clip' : 'portrait'} renders.</p>
        </div>
      `;
    }

    const pillClass = completed ? 'is-completed' : failed ? 'is-failed' : 'is-active';
    const timeText = formatTimestamp(job.createdAt);
    const modelLabel = getJobModelLabel(job);
    const metaParts = [kindText];
    if (modelLabel) metaParts.push(modelLabel);
    if (timeText) metaParts.push(timeText);

    card.innerHTML = `
      <div class="job-media-wrap">${mediaHtml}</div>
      <div class="job-card-body">
        <div class="job-card-top">
          <div>
            <h3 class="job-title">${escapeHtml(job.title || (video ? 'Studio Motion' : 'Studio Portrait'))}</h3>
            <p class="job-meta-line">${escapeHtml(metaParts.join(' · '))}</p>
          </div>
          <span class="job-status-pill ${pillClass}">${escapeHtml(statusLabel(job.status))}</span>
        </div>
        <div class="job-card-actions">
          ${completed && resultHref ? `
            <button type="button" class="btn btn-secondary btn-xs" data-open-lightbox="${escapeHtml(job.id)}">View</button>
            <a class="btn btn-primary btn-xs" href="${escapeHtml(resultHref)}" download target="_blank" rel="noopener">Download</a>
          ` : ''}
          ${failed ? `
            <button type="button" class="btn btn-secondary btn-xs" data-retry-job="${escapeHtml(job.id)}">Open in Studio</button>
          ` : ''}
          ${active ? `
            <span class="field-hint">Checking status…</span>
          ` : ''}
        </div>
      </div>
    `;

    card.querySelectorAll('[data-open-lightbox]').forEach((btn) => {
      btn.addEventListener('click', () => openLightbox(job.id));
    });

    const retryBtn = card.querySelector('[data-retry-job]');
    if (retryBtn) {
      retryBtn.addEventListener('click', () => {
        const matched = state.templates.find((t) => t.id === job.templateId || t.title === job.title);
        if (matched) {
          openStudioWithTemplate(matched);
        } else {
          openStudioDefault();
        }
      });
    }

    grid.appendChild(card);
  });

  els.historyContent.innerHTML = '';
  els.historyContent.appendChild(grid);
}

/* ---------------------------- Studio Composer ----------------------------- */

function populateStudioTemplateSelect() {
  const select = els.studioTemplateSelect;
  if (!select) return;

  select.innerHTML = '';
  if (state.templates.length === 0) {
    const opt = document.createElement('option');
    opt.value = '';
    opt.textContent = 'No looks available — create a preset';
    select.appendChild(opt);
    select.disabled = true;
    return;
  }

  select.disabled = false;
  const grouped = new Map();
  for (const tpl of state.templates) {
    const groupName = tpl.custom ? 'My Presets' : (tpl.category || 'Lookbook');
    if (!grouped.has(groupName)) grouped.set(groupName, []);
    grouped.get(groupName).push(tpl);
  }

  for (const [groupName, items] of grouped.entries()) {
    const optgroup = document.createElement('optgroup');
    optgroup.label = groupName;
    items.forEach((tpl) => {
      const opt = document.createElement('option');
      opt.value = tpl.id;
      const suffix = hasMotionReference(tpl) ? 'Video · Motion Ref' : (tpl.kind === 'video' ? 'Video' : 'Photo');
      opt.textContent = `${tpl.title} (${suffix})`;
      optgroup.appendChild(opt);
    });
    select.appendChild(optgroup);
  }

  if (state.studio.template?.id) {
    select.value = state.studio.template.id;
  }
}

function openStudioDefault() {
  if (state.templates.length > 0) {
    openStudioWithTemplate(state.studio.template || state.templates[0]);
  } else {
    openPresetModal({ openInStudioAfter: true });
  }
}

function openStudioWithTemplate(template) {
  if (!template) {
    openStudioDefault();
    return;
  }

  state.studio.template = template;
  state.studio.kind = template.kind === 'video' ? 'video' : 'photo';
  state.studio.prompt = template.prompt || '';
  state.studio.previousPrompt = null;
  state.studio.activeJobId = null;
  state.studio.provider = pickDefaultProvider(template, state.studio.provider);

  els.studioPrompt.value = state.studio.prompt;
  els.studioFormError.hidden = true;
  els.studioPhotoError.hidden = true;
  els.studioPromptError.hidden = true;

  populateStudioTemplateSelect();
  if (els.studioTemplateSelect) {
    els.studioTemplateSelect.value = template.id;
  }

  syncStudioControls();
  renderStudioStage();
  openModal('studio-modal');
}

function renderStudioStage() {
  const activeJob = state.studio.activeJobId
    ? state.jobs.find((j) => j.id === state.studio.activeJobId)
    : null;

  if (activeJob) {
    const video = isVideoJob(activeJob);
    const resultHref = safeUrl(activeJob.resultUrl);

    if (isJobCompleted(activeJob) && resultHref) {
      els.studioStage.innerHTML = `
        ${video
          ? `<video src="${escapeHtml(resultHref)}" controls autoplay playsinline loop></video>`
          : `<img src="${escapeHtml(resultHref)}" alt="${escapeHtml(activeJob.title || 'Generated creation')}">`}
        <div class="studio-result-overlay">
          <span class="studio-result-overlay-label">Ready</span>
          <div class="studio-result-overlay-actions">
            <button type="button" class="btn btn-secondary btn-xs" id="stage-view-lightbox">Expand</button>
            <a class="btn btn-primary btn-xs" href="${escapeHtml(resultHref)}" download target="_blank" rel="noopener">Download</a>
          </div>
        </div>
      `;
      $('stage-view-lightbox').addEventListener('click', () => openLightbox(activeJob.id));
      return;
    }

    if (isJobFailed(activeJob)) {
      els.studioStage.innerHTML = `
        <div class="job-state-panel is-failed">
          <strong>Generation failed</strong>
          <p class="job-error-msg">${escapeHtml(activeJob.error || 'Please adjust your prompt or try again.')}</p>
          <button type="button" class="btn btn-secondary btn-xs" id="stage-dismiss-job">Show style preview</button>
        </div>
      `;
      $('stage-dismiss-job').addEventListener('click', () => {
        state.studio.activeJobId = null;
        renderStudioStage();
      });
      return;
    }

    els.studioStage.innerHTML = `
      <div class="job-state-panel is-processing">
        <div class="spinner" aria-hidden="true"></div>
        <strong>${escapeHtml(statusLabel(activeJob.status))}…</strong>
        <div class="progress-bar" aria-hidden="true"><div class="progress-bar-fill"></div></div>
        <p class="job-error-msg">Your ${video ? 'video' : 'portrait'} is rendering. You can keep browsing or wait right here.</p>
        <button type="button" class="btn btn-secondary btn-xs" id="stage-go-history">View in Creations</button>
      </div>
    `;
    $('stage-go-history').addEventListener('click', () => {
      closeModal('studio-modal');
      switchView('history');
    });
    return;
  }

  const tpl = state.studio.template;
  if (tpl) {
    const imgSrc = safeUrl(tpl.image);
    if (imgSrc) {
      els.studioStage.innerHTML = `<img src="${escapeHtml(imgSrc)}" alt="${escapeHtml(tpl.title)} preview">`;
      const img = els.studioStage.querySelector('img');
      img.addEventListener('error', () => {
        els.studioStage.innerHTML = renderEditorialPlate(tpl);
      }, { once: true });
    } else {
      els.studioStage.innerHTML = renderEditorialPlate(tpl);
    }
    return;
  }

  els.studioStage.innerHTML = renderEditorialPlate({
    title: 'Select a Look',
    category: 'Portrait Studio',
    kind: 'photo',
    prompt: 'Pick a curated style or create a personal preset to begin.',
  });
}

function syncStudioControls() {
  const tpl = state.studio.template;
  const kind = tpl?.kind === 'video' ? 'video' : 'photo';
  state.studio.kind = kind;
  const isVideo = kind === 'video';
  const motionRef = hasMotionReference(tpl);

  // Pick a valid available provider (both Wiro & Flow support photos and videos)
  state.studio.provider = pickDefaultProvider(tpl, state.studio.provider);
  const wiroMotionLocked = motionRef && state.studio.provider === 'wiro';

  els.studioKindBadge.textContent = motionRef ? 'Video · Motion Ref' : (isVideo ? 'Video' : 'Photo');
  els.studioModalTitle.textContent = tpl ? tpl.title : 'Studio Composer';
  els.studioStyleCategory.textContent = tpl ? (tpl.category || (tpl.custom ? 'My presets' : 'Lookbook Style')) : 'Studio';
  els.studioStyleName.textContent = tpl ? tpl.title : 'Choose a look';

  // Motion-transfer lock when using Wiro on templates with motionUrl
  els.studioMotionNotice.hidden = !wiroMotionLocked;
  els.studioPrompt.disabled = wiroMotionLocked;
  if (wiroMotionLocked && tpl && els.studioPrompt.value !== (tpl.prompt || '')) {
    els.studioPrompt.value = tpl.prompt || '';
    state.studio.prompt = els.studioPrompt.value;
    state.studio.previousPrompt = null;
  }

  // Character counter
  els.studioPromptCount.textContent = `${els.studioPrompt.value.length} / ${MAX_PROMPT_CHARS}`;

  // Reset template / undo enhance buttons
  els.studioResetPromptBtn.hidden = wiroMotionLocked || !(tpl && els.studioPrompt.value.trim() !== (tpl.prompt || '').trim());
  els.studioUndoEnhanceBtn.hidden = wiroMotionLocked || state.studio.previousPrompt === null;

  // Enhance button state
  const canEnhance = !wiroMotionLocked && state.textAvailable && !state.studio.enhancing && els.studioPrompt.value.trim().length > 0;
  els.studioEnhanceBtn.disabled = !canEnhance;
  els.studioEnhanceBtn.innerHTML = state.studio.enhancing
    ? '<span class="spinner spinner-sm" aria-hidden="true"></span><span>Enhancing…</span>'
    : `<svg viewBox="0 0 20 20" width="14" height="14" fill="none" aria-hidden="true"><path d="M10 2.5L11.7 7.3L16.5 9L11.7 10.7L10 15.5L8.3 10.7L3.5 9L8.3 7.3L10 2.5Z" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/></svg><span>Enhance</span>`;

  if (wiroMotionLocked) {
    els.studioEnhanceHint.textContent = '';
  } else if (!state.textAvailable && state.meLoaded) {
    els.studioEnhanceHint.textContent = 'Prompt enhancement is currently unavailable.';
  } else {
    els.studioEnhanceHint.textContent = '';
  }

  els.studioSavePresetBtn.hidden = wiroMotionLocked;

  // Wiro card (supports both photos and videos, plus dedicated motion transfer)
  els.providerWiro.disabled = !state.providers.wiro;
  els.providerWiro.checked = state.studio.provider === 'wiro';
  els.providerCardWiro.classList.toggle('is-disabled', !state.providers.wiro);
  els.providerCardWiro.classList.toggle('is-selected', state.studio.provider === 'wiro');
  els.providerDescWiro.textContent = motionRef
    ? 'Motion transfer from reference video'
    : 'Photos & video generation';
  if (state.providers.wiro) {
    els.providerBadgeWiro.textContent = motionRef ? 'Motion Transfer' : 'Available';
    els.providerBadgeWiro.className = 'provider-badge is-ready';
  } else {
    els.providerBadgeWiro.textContent = 'Unavailable';
    els.providerBadgeWiro.className = 'provider-badge is-unavailable';
  }

  // Flow card (supports both photos and videos)
  els.providerFlow.disabled = !state.providers.flow;
  els.providerFlow.checked = state.studio.provider === 'flow';
  els.providerCardFlow.classList.toggle('is-disabled', !state.providers.flow);
  els.providerCardFlow.classList.toggle('is-selected', state.studio.provider === 'flow');
  if (state.providers.flow) {
    els.providerBadgeFlow.textContent = 'Available';
    els.providerBadgeFlow.className = 'provider-badge is-ready';
  } else {
    els.providerBadgeFlow.textContent = 'Unavailable';
    els.providerBadgeFlow.className = 'provider-badge is-unavailable';
  }

  state.studio.flowPhotoModel = normalizeFlowPhotoModel(state.studio.flowPhotoModel);
  const showFlowPhotoModel = isFlowPhotoSelected(tpl);
  if (els.studioFlowModelWrap && els.studioFlowModel) {
    els.studioFlowModelWrap.hidden = !showFlowPhotoModel;
    els.studioFlowModel.disabled = !showFlowPhotoModel || state.studio.submitting;
    els.studioFlowModel.value = state.studio.flowPhotoModel;
  }

  const noCompatibleProvider = !state.studio.provider;
  if (state.meLoaded && noCompatibleProvider) {
    els.studioProviderAlert.hidden = false;
    els.studioProviderAlert.textContent = 'No generation engine (Wiro or Flow) is currently available. Please try again later.';
  } else {
    els.studioProviderAlert.hidden = true;
  }

  // Submit button
  els.studioAuthNote.hidden = Boolean(state.user);
  if (state.studio.submitting) {
    els.studioSubmitBtn.disabled = true;
    els.studioSubmitBtn.innerHTML = '<span class="spinner spinner-sm" aria-hidden="true"></span><span>Uploading &amp; starting job…</span>';
  } else if (!state.user) {
    els.studioSubmitBtn.disabled = false;
    els.studioSubmitBtn.textContent = 'Sign in to Generate';
  } else {
    els.studioSubmitBtn.disabled = noCompatibleProvider || !tpl;
    els.studioSubmitBtn.textContent = wiroMotionLocked
      ? 'Generate Motion Video'
      : (isVideo ? 'Generate Video' : 'Generate Photo');
  }
}

async function handleStudioEnhance() {
  if (isWiroMotionTransferActive()) return;
  const promptText = els.studioPrompt.value.trim();
  if (!promptText || !state.textAvailable || state.studio.enhancing) return;

  state.studio.enhancing = true;
  els.studioPromptError.hidden = true;
  syncStudioControls();

  try {
    const data = await apiRequest('/api/enhance', {
      method: 'POST',
      json: { prompt: promptText },
    });
    if (typeof data.prompt === 'string' && data.prompt.trim()) {
      state.studio.previousPrompt = promptText;
      state.studio.prompt = data.prompt.trim();
      els.studioPrompt.value = state.studio.prompt;
      showToast('Prompt enhanced.', 'success');
    }
  } catch (err) {
    if (err.status === 401) {
      openAuthModal('login', 'Sign in to enhance prompts.');
    } else {
      els.studioPromptError.textContent = err.message || 'Could not enhance prompt.';
      els.studioPromptError.hidden = false;
    }
  } finally {
    state.studio.enhancing = false;
    syncStudioControls();
  }
}

async function handleStudioSubmit(event) {
  event.preventDefault();
  if (state.studio.submitting) return;

  els.studioFormError.hidden = true;
  els.studioPhotoError.hidden = true;
  els.studioPromptError.hidden = true;

  if (!state.user) {
    openAuthModal('login', 'Sign in to start generating — your reference photo and selected look will stay loaded.');
    return;
  }

  const tpl = state.studio.template;
  const wiroMotion = isWiroMotionTransferActive();
  const promptText = wiroMotion
    ? (tpl?.prompt || '').trim()
    : els.studioPrompt.value.trim();

  let valid = true;

  if (!tpl?.id) {
    els.studioFormError.textContent = 'Please select a look or create a preset first.';
    els.studioFormError.hidden = false;
    valid = false;
  }

  if (!state.refPhoto.file) {
    els.studioPhotoError.textContent = 'Please upload a JPEG or PNG reference photo (up to 5 MiB).';
    els.studioPhotoError.hidden = false;
    valid = false;
  } else if (state.refPhoto.file.size > MAX_PHOTO_BYTES) {
    els.studioPhotoError.textContent = 'Choose a JPEG or PNG photo up to 5 MiB.';
    els.studioPhotoError.hidden = false;
    valid = false;
  }

  if (!wiroMotion) {
    if (!promptText) {
      els.studioPromptError.textContent = 'Please enter a prompt describing your desired look.';
      els.studioPromptError.hidden = false;
      valid = false;
    } else if (promptText.length > MAX_PROMPT_CHARS) {
      els.studioPromptError.textContent = `Keep prompts under ${MAX_PROMPT_CHARS} characters.`;
      els.studioPromptError.hidden = false;
      valid = false;
    }
  }

  if (!state.studio.provider) {
    els.studioFormError.textContent = 'No generation engine is currently available.';
    els.studioFormError.hidden = false;
    valid = false;
  }

  if (!valid) return;

  const formData = new FormData();
  formData.append('templateId', tpl.id);
  if (promptText) {
    formData.append('prompt', promptText);
  }
  formData.append('provider', state.studio.provider);
  if (isFlowPhotoSelected(tpl)) {
    formData.append('model', normalizeFlowPhotoModel(state.studio.flowPhotoModel));
  }
  formData.append('photo', state.refPhoto.file);

  state.studio.submitting = true;
  syncStudioControls();

  try {
    const data = await apiRequest('/api/jobs', {
      method: 'POST',
      body: formData,
    });
    const job = data.job;
    if (job && job.id) {
      upsertJob(job);
      state.studio.activeJobId = job.id;
      renderNavCounts();
      renderHistoryView();
      renderStudioStage();
      ensurePolling();
      showToast('Generation started. Tracking progress automatically.', 'success');
    } else {
      await loadJobs({ silent: true });
      showToast('Generation submitted.', 'success');
    }
  } catch (err) {
    if (err.status === 401) {
      state.user = null;
      renderHeaderAuth();
      openAuthModal('login', 'Your session expired. Sign in to submit this generation.');
    } else {
      els.studioFormError.textContent = err.message || 'Could not start generation.';
      els.studioFormError.hidden = false;
    }
  } finally {
    state.studio.submitting = false;
    syncStudioControls();
  }
}

/* ----------------------------- Auth Modal --------------------------------- */

function openAuthModal(mode = 'login', contextNote = '', pendingAction = null) {
  state.authModal.mode = mode === 'register' ? 'register' : 'login';
  state.authModal.pendingAction = pendingAction;
  els.authError.hidden = true;
  els.authPassword.value = '';
  els.authPassword.type = 'password';
  els.authPasswordToggle.textContent = 'Show';

  if (contextNote) {
    els.authContextNote.textContent = contextNote;
    els.authContextNote.hidden = false;
  } else {
    els.authContextNote.hidden = true;
  }

  syncAuthModalMode();
  openModal('auth-modal');
  els.authEmail.focus();
}

function syncAuthModalMode() {
  const isRegister = state.authModal.mode === 'register';
  els.authModalTitle.textContent = isRegister ? 'Create your studio account' : 'Sign in to Portrait Studio';
  els.authPassword.autocomplete = isRegister ? 'new-password' : 'current-password';
  els.authPasswordHint.textContent = isRegister ? 'Use 8–256 characters' : '8–256 characters';
  els.authSubmitBtn.textContent = state.authModal.submitting
    ? (isRegister ? 'Creating account…' : 'Signing in…')
    : (isRegister ? 'Create account' : 'Sign in');
  els.authSubmitBtn.disabled = state.authModal.submitting;

  els.authTabs.forEach((tab) => {
    const active = tab.dataset.authMode === state.authModal.mode;
    tab.classList.toggle('is-active', active);
    tab.setAttribute('aria-selected', String(active));
  });
}

async function handleAuthSubmit(event) {
  event.preventDefault();
  if (state.authModal.submitting) return;

  const email = els.authEmail.value.trim();
  const password = els.authPassword.value;

  if (!email || email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    els.authError.textContent = 'Enter a valid email address.';
    els.authError.hidden = false;
    return;
  }
  if (password.length < MIN_PASSWORD_CHARS || password.length > MAX_PASSWORD_CHARS) {
    els.authError.textContent = 'Use a password between 8 and 256 characters.';
    els.authError.hidden = false;
    return;
  }

  els.authError.hidden = true;
  state.authModal.submitting = true;
  syncAuthModalMode();

  const endpoint = state.authModal.mode === 'register' ? '/api/register' : '/api/login';

  try {
    await apiRequest(endpoint, {
      method: 'POST',
      json: { email, password },
    });

    const pending = state.authModal.pendingAction;
    state.authModal.pendingAction = null;
    closeModal('auth-modal');

    await Promise.all([loadMe(), loadTemplates()]);
    await loadJobs({ silent: false });

    showToast(state.authModal.mode === 'register' ? 'Account created. Welcome to Portrait Studio.' : 'Signed in.', 'success');

    if (typeof pending === 'function') {
      pending();
    }
  } catch (err) {
    els.authError.textContent = err.message || 'Authentication failed.';
    els.authError.hidden = false;
  } finally {
    state.authModal.submitting = false;
    syncAuthModalMode();
  }
}

async function handleLogout() {
  try {
    await apiRequest('/api/logout', { method: 'POST' });
  } catch (err) {
    showToast(err.message || 'Could not sign out cleanly.', 'error');
  }

  state.user = null;
  state.jobs = [];
  stopPolling();
  renderHeaderAuth();
  renderNavCounts();
  renderHistoryView();
  syncStudioControls();

  await Promise.all([loadMe(), loadTemplates()]);
  showToast('Signed out.');
}

/* ----------------------------- Preset Modal ------------------------------- */

function openPresetModal(initial = {}) {
  if (!state.user) {
    openAuthModal('login', 'Sign in to create and save custom presets.', () => openPresetModal(initial));
    return;
  }

  state.presetModal.kind = initial.kind === 'video' ? 'video' : 'photo';
  state.presetModal.previousPrompt = null;
  state.presetModal.enhancing = false;
  state.presetModal.submitting = false;
  state.presetModal.openInStudioAfter = Boolean(initial.openInStudioAfter);

  els.presetTitle.value = initial.title || '';
  els.presetPrompt.value = initial.prompt || '';
  els.presetError.hidden = true;

  syncPresetModalKind();
  syncPresetModalEnhanceState();
  openModal('preset-modal');
  els.presetTitle.focus();
}

function syncPresetModalKind() {
  els.presetKindButtons.forEach((btn) => {
    const active = btn.dataset.presetKind === state.presetModal.kind;
    btn.classList.toggle('is-active', active);
    btn.setAttribute('aria-pressed', String(active));
  });
}

function syncPresetModalEnhanceState() {
  const hasPrompt = els.presetPrompt.value.trim().length > 0;
  els.presetUndoEnhanceBtn.hidden = state.presetModal.previousPrompt === null;
  els.presetEnhanceBtn.disabled = !state.textAvailable || !hasPrompt || state.presetModal.enhancing;
  els.presetEnhanceBtn.innerHTML = state.presetModal.enhancing
    ? '<span class="spinner spinner-sm" aria-hidden="true"></span><span>Enhancing…</span>'
    : `<svg viewBox="0 0 20 20" width="14" height="14" fill="none" aria-hidden="true"><path d="M10 2.5L11.7 7.3L16.5 9L11.7 10.7L10 15.5L8.3 10.7L3.5 9L8.3 7.3L10 2.5Z" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/></svg><span>Enhance</span>`;

  els.presetEnhanceHint.textContent = (!state.textAvailable && state.meLoaded)
    ? 'Prompt enhancement is unavailable right now. Saved presets appear in Lookbook and My Presets.'
    : 'Saved presets appear in both Lookbook and My Presets.';

  els.presetSubmitBtn.disabled = state.presetModal.submitting;
  els.presetSubmitBtn.textContent = state.presetModal.submitting ? 'Saving…' : 'Save Preset';
}

async function handlePresetEnhance() {
  const promptText = els.presetPrompt.value.trim();
  if (!promptText || !state.textAvailable || state.presetModal.enhancing) return;

  state.presetModal.enhancing = true;
  els.presetError.hidden = true;
  syncPresetModalEnhanceState();

  try {
    const data = await apiRequest('/api/enhance', {
      method: 'POST',
      json: { prompt: promptText },
    });
    if (typeof data.prompt === 'string' && data.prompt.trim()) {
      state.presetModal.previousPrompt = promptText;
      els.presetPrompt.value = data.prompt.trim();
      showToast('Preset prompt enhanced.', 'success');
    }
  } catch (err) {
    els.presetError.textContent = err.message || 'Could not enhance prompt.';
    els.presetError.hidden = false;
  } finally {
    state.presetModal.enhancing = false;
    syncPresetModalEnhanceState();
  }
}

async function handlePresetSubmit(event) {
  event.preventDefault();
  if (state.presetModal.submitting) return;

  const title = els.presetTitle.value.trim();
  const prompt = els.presetPrompt.value.trim();
  const kind = state.presetModal.kind;

  if (!title || title.length > 80) {
    els.presetError.textContent = 'Enter a preset title (1–80 characters).';
    els.presetError.hidden = false;
    return;
  }
  if (!prompt || prompt.length > MAX_PROMPT_CHARS) {
    els.presetError.textContent = `Enter a prompt (1–${MAX_PROMPT_CHARS} characters).`;
    els.presetError.hidden = false;
    return;
  }

  els.presetError.hidden = true;
  state.presetModal.submitting = true;
  syncPresetModalEnhanceState();

  try {
    const created = await apiRequest('/api/presets', {
      method: 'POST',
      json: { title, prompt, kind },
    });
    const shouldOpenInStudio = state.presetModal.openInStudioAfter || openModals.includes('studio-modal');
    closeModal('preset-modal');
    await loadTemplates();
    showToast(`Preset "${title}" saved.`, 'success');

    if (shouldOpenInStudio) {
      const nextTpl = (created.preset && state.templates.find((t) => t.id === created.preset.id)) || created.preset;
      if (nextTpl) {
        openStudioWithTemplate(nextTpl);
      }
    }
  } catch (err) {
    if (err.status === 401) {
      closeModal('preset-modal');
      openAuthModal('login', 'Sign in to save personal presets.');
    } else {
      els.presetError.textContent = err.message || 'Could not save preset.';
      els.presetError.hidden = false;
    }
  } finally {
    state.presetModal.submitting = false;
    syncPresetModalEnhanceState();
  }
}

/* ------------------------- Confirm Delete Preset -------------------------- */

function openConfirmDeleteModal(template) {
  state.confirmDelete.template = template;
  state.confirmDelete.submitting = false;
  els.confirmModalDesc.textContent = `Delete "${template.title}" from your presets? Existing creations will not be affected.`;
  els.confirmError.hidden = true;
  els.confirmDeleteBtn.disabled = false;
  els.confirmDeleteBtn.textContent = 'Delete';
  openModal('confirm-modal');
}

async function handleConfirmDelete() {
  const tpl = state.confirmDelete.template;
  if (!tpl || state.confirmDelete.submitting) return;

  state.confirmDelete.submitting = true;
  els.confirmDeleteBtn.disabled = true;
  els.confirmDeleteBtn.textContent = 'Deleting…';
  els.confirmError.hidden = true;

  try {
    await apiRequest(`/api/presets/${encodeURIComponent(tpl.id)}`, { method: 'DELETE' });
    closeModal('confirm-modal');
    const wasSelected = state.studio.template?.id === tpl.id;
    await loadTemplates();
    if (wasSelected) {
      if (state.templates.length > 0) {
        openStudioWithTemplate(state.templates[0]);
      } else {
        state.studio.template = null;
        closeModal('studio-modal');
      }
    }
    showToast(`Deleted preset "${tpl.title}".`);
  } catch (err) {
    els.confirmError.textContent = err.message || 'Could not delete preset.';
    els.confirmError.hidden = false;
  } finally {
    state.confirmDelete.submitting = false;
    els.confirmDeleteBtn.disabled = false;
    els.confirmDeleteBtn.textContent = 'Delete';
  }
}

/* ------------------------------- Lightbox --------------------------------- */

function openLightbox(jobId) {
  const viewable = state.jobs.filter((j) => isJobCompleted(j) && safeUrl(j.resultUrl));
  const index = viewable.findIndex((j) => j.id === jobId);
  if (index < 0) return;

  state.lightbox.jobIds = viewable.map((j) => j.id);
  state.lightbox.index = index;
  renderLightbox();
  openModal('lightbox-modal');
}

function renderLightbox() {
  const jobId = state.lightbox.jobIds[state.lightbox.index];
  const job = state.jobs.find((j) => j.id === jobId);
  if (!job) return;

  const resultHref = safeUrl(job.resultUrl);
  if (!resultHref) return;

  const video = isVideoJob(job);
  const modelLabel = getJobModelLabel(job);
  els.lightboxKind.textContent = video ? 'Video' : 'Photo';
  els.lightboxTitle.textContent = job.title || (video ? 'Studio Motion' : 'Studio Portrait');
  els.lightboxDate.textContent = [modelLabel, formatTimestamp(job.createdAt)].filter(Boolean).join(' · ');
  els.lightboxDownload.href = resultHref;

  if (video) {
    els.lightboxMedia.innerHTML = `<video src="${escapeHtml(resultHref)}" controls autoplay playsinline loop></video>`;
  } else {
    els.lightboxMedia.innerHTML = `<img src="${escapeHtml(resultHref)}" alt="${escapeHtml(job.title || 'Generated portrait')}">`;
  }

  const multiple = state.lightbox.jobIds.length > 1;
  els.lightboxPrev.hidden = !multiple;
  els.lightboxNext.hidden = !multiple;
}

function stepLightbox(delta) {
  const len = state.lightbox.jobIds.length;
  if (len <= 1) return;
  state.lightbox.index = (state.lightbox.index + delta + len) % len;
  renderLightbox();
}

/* ----------------------------- Modal Helpers ------------------------------ */

const openModals = [];

function openModal(id) {
  const el = $(id);
  if (!el) return;
  el.hidden = false;
  if (!openModals.includes(id)) {
    openModals.push(id);
  }
  document.body.classList.add('modal-open');
}

function closeModal(id) {
  const el = $(id);
  if (!el) return;
  el.hidden = true;
  if (id === 'lightbox-modal') {
    els.lightboxMedia.innerHTML = '';
  }
  const idx = openModals.lastIndexOf(id);
  if (idx >= 0) openModals.splice(idx, 1);
  if (openModals.length === 0) {
    document.body.classList.remove('modal-open');
  }
}

/* ---------------------------- Event Bindings ------------------------------ */

function bindEvents() {
  els.brandLink.addEventListener('click', (event) => {
    event.preventDefault();
    switchView('gallery');
  });

  els.navTabs.forEach((tab) => {
    tab.addEventListener('click', () => switchView(tab.dataset.view));
  });

  els.openStudioBtn.addEventListener('click', openStudioDefault);
  els.toolbarNewPresetBtn.addEventListener('click', () => openPresetModal({ openInStudioAfter: false }));
  els.presetsNewBtn.addEventListener('click', () => openPresetModal({ openInStudioAfter: false }));
  els.historyCreateBtn.addEventListener('click', openStudioDefault);
  els.historyRefreshBtn.addEventListener('click', () => loadJobs({ silent: false }));

  // Gallery filters
  els.kindButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
      state.filters.kind = btn.dataset.kind;
      if (state.filters.category === '__animate__' || state.filters.category === '__dance__') {
        state.filters.category = 'all';
      }
      renderGallery();
    });
  });

  els.gallerySearch.addEventListener('input', () => {
    state.filters.search = els.gallerySearch.value;
    renderGallery();
  });

  els.gallerySearchClear.addEventListener('click', () => {
    state.filters.search = '';
    els.gallerySearch.value = '';
    els.gallerySearch.focus();
    renderGallery();
  });

  els.resetFiltersInline.addEventListener('click', resetGalleryFilters);

  // History filters
  els.jobFilterButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
      state.jobFilter = btn.dataset.jobFilter;
      renderHistoryView();
    });
  });

  // Studio Composer events
  els.studioNewPresetBtn.addEventListener('click', () => {
    openPresetModal({
      kind: state.studio.kind,
      openInStudioAfter: true,
    });
  });

  els.studioTemplateSelect.addEventListener('change', () => {
    const chosen = state.templates.find((t) => t.id === els.studioTemplateSelect.value);
    if (chosen) {
      openStudioWithTemplate(chosen);
    }
  });

  els.studioDropzone.addEventListener('click', (event) => {
    if (event.target.closest('button')) return;
    els.studioPhotoInput.click();
  });

  els.studioDropzone.addEventListener('keydown', (event) => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      els.studioPhotoInput.click();
    }
  });

  els.studioDropzone.addEventListener('dragover', (event) => {
    event.preventDefault();
    els.studioDropzone.classList.add('is-dragover');
  });

  els.studioDropzone.addEventListener('dragleave', () => {
    els.studioDropzone.classList.remove('is-dragover');
  });

  els.studioDropzone.addEventListener('drop', (event) => {
    event.preventDefault();
    els.studioDropzone.classList.remove('is-dragover');
    const file = event.dataTransfer?.files?.[0];
    if (file) setReferencePhoto(file);
  });

  els.studioPhotoInput.addEventListener('change', () => {
    const file = els.studioPhotoInput.files?.[0];
    if (file) setReferencePhoto(file);
  });

  els.replacePhotoBtn.addEventListener('click', () => els.studioPhotoInput.click());
  els.removePhotoBtn.addEventListener('click', clearReferencePhoto);

  els.studioPrompt.addEventListener('input', () => {
    state.studio.prompt = els.studioPrompt.value;
    els.studioPromptError.hidden = true;
    syncStudioControls();
  });

  els.studioResetPromptBtn.addEventListener('click', () => {
    if (!state.studio.template) return;
    state.studio.prompt = state.studio.template.prompt || '';
    state.studio.previousPrompt = null;
    els.studioPrompt.value = state.studio.prompt;
    syncStudioControls();
  });

  els.studioUndoEnhanceBtn.addEventListener('click', () => {
    if (state.studio.previousPrompt === null) return;
    state.studio.prompt = state.studio.previousPrompt;
    state.studio.previousPrompt = null;
    els.studioPrompt.value = state.studio.prompt;
    syncStudioControls();
  });

  els.studioEnhanceBtn.addEventListener('click', handleStudioEnhance);

  els.studioSavePresetBtn.addEventListener('click', () => {
    openPresetModal({
      title: state.studio.template ? `${state.studio.template.title} Copy` : '',
      prompt: els.studioPrompt.value.trim(),
      kind: state.studio.kind,
      openInStudioAfter: true,
    });
  });

  [els.providerWiro, els.providerFlow].forEach((radio) => {
    radio.addEventListener('change', () => {
      if (radio.checked && !radio.disabled) {
        state.studio.provider = radio.value;
        syncStudioControls();
      }
    });
  });

  if (els.studioFlowModel) {
    els.studioFlowModel.addEventListener('change', () => {
      state.studio.flowPhotoModel = normalizeFlowPhotoModel(els.studioFlowModel.value);
      syncStudioControls();
    });
  }

  els.studioForm.addEventListener('submit', handleStudioSubmit);

  // Auth modal events
  els.authTabs.forEach((tab) => {
    tab.addEventListener('click', () => {
      state.authModal.mode = tab.dataset.authMode;
      els.authError.hidden = true;
      syncAuthModalMode();
    });
  });

  els.authPasswordToggle.addEventListener('click', () => {
    const showing = els.authPassword.type === 'text';
    els.authPassword.type = showing ? 'password' : 'text';
    els.authPasswordToggle.textContent = showing ? 'Show' : 'Hide';
    els.authPasswordToggle.setAttribute('aria-label', showing ? 'Show password' : 'Hide password');
  });

  els.authForm.addEventListener('submit', handleAuthSubmit);

  // Preset modal events
  els.presetKindButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
      state.presetModal.kind = btn.dataset.presetKind;
      syncPresetModalKind();
    });
  });

  els.presetPrompt.addEventListener('input', syncPresetModalEnhanceState);
  els.presetEnhanceBtn.addEventListener('click', handlePresetEnhance);
  els.presetUndoEnhanceBtn.addEventListener('click', () => {
    if (state.presetModal.previousPrompt === null) return;
    els.presetPrompt.value = state.presetModal.previousPrompt;
    state.presetModal.previousPrompt = null;
    syncPresetModalEnhanceState();
  });
  els.presetForm.addEventListener('submit', handlePresetSubmit);

  // Confirm delete
  els.confirmDeleteBtn.addEventListener('click', handleConfirmDelete);

  // Lightbox navigation
  els.lightboxPrev.addEventListener('click', () => stepLightbox(-1));
  els.lightboxNext.addEventListener('click', () => stepLightbox(1));

  // Modal close buttons & backdrop click
  document.querySelectorAll('[data-close-modal]').forEach((btn) => {
    btn.addEventListener('click', () => closeModal(btn.dataset.closeModal));
  });

  document.querySelectorAll('.modal-backdrop, .lightbox-backdrop').forEach((backdrop) => {
    backdrop.addEventListener('click', (event) => {
      if (event.target === backdrop) {
        closeModal(backdrop.id);
      }
    });
  });

  // Global keyboard shortcuts
  document.addEventListener('keydown', (event) => {
    if (openModals.length === 0) return;
    const topModal = openModals[openModals.length - 1];

    if (event.key === 'Escape') {
      event.preventDefault();
      closeModal(topModal);
    } else if (topModal === 'lightbox-modal') {
      if (event.key === 'ArrowLeft') {
        event.preventDefault();
        stepLightbox(-1);
      } else if (event.key === 'ArrowRight') {
        event.preventDefault();
        stepLightbox(1);
      }
    }
  });

  // Resume polling immediately when tab becomes visible again
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && state.user && state.jobs.some(isJobActive)) {
      pollActiveJobs();
    }
  });
}

/* ------------------------------- Bootstrap -------------------------------- */

async function init() {
  bindEvents();
  renderReferencePhotoUI();
  renderHeaderAuth();

  await Promise.all([loadMe(), loadTemplates()]);
  if (state.user) {
    await loadJobs({ silent: false });
  } else {
    renderHistoryView();
  }
}

init();
