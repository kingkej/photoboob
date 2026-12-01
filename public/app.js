import { getLocale, matchesSearch, onLocaleChange, translateDirection } from './locale.js';

const BRAND_NAME = 'Photoboob';
const VIEW_TITLES = {
  gallery: `${BRAND_NAME} — AI Photo & Motion Lookbook`,
  presets: `My Presets — ${BRAND_NAME}`,
  history: `Creations — ${BRAND_NAME}`,
};
const DEFAULT_FLOW_PHOTO_MODEL = 'nano2-lite';
const FLOW_PHOTO_MODELS = [
  { id: 'nano2-lite', label: 'Nano Banana 2 Lite' },
  { id: 'nano21', label: 'Nano Banana 2.1' },
  { id: 'nano-pro', label: 'Nano Banana Pro' },
];
const FLOW_MODEL_LABELS = new Map(FLOW_PHOTO_MODELS.map((model) => [model.id, model.label]));
const SWAP_MODELS = new Map([
  ['swap-photo', 'wiro/face-swap'],
  ['swap-video', 'pruna/p-video-replace'],
]);
const WIRO_WORKFLOWS = new Set(['photo', 'video', 'motion', ...SWAP_MODELS.keys()]);
const WIRO_WORKFLOW_LABELS = {
  photo: 'Photo',
  video: 'Video',
  motion: 'Motion',
};

const state = {
  user: null,
  providers: { wiro: false, flow: false },
  wiroModels: [],
  textAvailable: false,
  meLoaded: false,

  templates: [],
  favoriteIds: new Set(),
  favoritePendingIds: new Set(),
  templatesLoading: true,
  templatesError: null,

  jobs: [],
  jobsLoading: false,
  jobsError: null,
  recoveringJobIds: new Set(),

  view: 'gallery',
  filters: {
    kind: 'all',
    category: 'all',
    search: '',
  },
  jobFilter: 'all',
  swap: { submitting: false, requestKey: null },

  // Shared reference photo kept across style switches in-session
  refPhoto: {
    file: null,
    url: null,
  },

  // Same-session reference files tied to created job IDs for variations
  jobSessionRefs: new Map(),

  // Studio composer state
  studio: {
    template: null,
    kind: 'photo',
    prompt: '',
    previousPrompt: null,
    provider: null,
    flowPhotoModel: DEFAULT_FLOW_PHOTO_MODEL,
    wiroModels: {
      photo: null,
      video: null,
      motion: null,
    },
    keepReference: false,
    referenceJobId: null,
    referenceJobTitle: '',
    referenceJobPreviewUrl: null,
    variationPhotoHint: '',
    wiroPricingExpanded: false,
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

  // Side-by-side comparison state
  compare: {
    leftJobId: null,
    rightJobId: null,
    zoom: 1,
    panX: 0,
    panY: 0,
  },

  pollTimer: null,
  pollInFlight: false,
};

const MAX_PHOTO_BYTES = 5 * 1024 * 1024; // 5 MiB
const MAX_SWAP_VIDEO_BYTES = 10 * 1024 * 1024;
const MAX_PROMPT_CHARS = 2400;
const MIN_PASSWORD_CHARS = 8;
const MAX_PASSWORD_CHARS = 256;
const TERMINAL_STATUSES = new Set(['completed', 'failed']);
const ALLOWED_MIME_TYPES = new Set(['image/jpeg', 'image/png']);
const POLL_INTERVAL_MS = 4000;
const COIN_ICON_SVG = '<svg class="coin-pill-icon" viewBox="0 0 16 16" width="14" height="14" fill="none" aria-hidden="true"><circle cx="8" cy="8" r="6.25" stroke="currentColor" stroke-width="1.5"/><circle cx="8" cy="8" r="2.75" stroke="currentColor" stroke-width="1.3"/></svg>';

let meInFlight = null;
let pendingJobSubmit = null;
let syncChannel = null;
try {
  if (typeof BroadcastChannel !== 'undefined') {
    syncChannel = new BroadcastChannel('photoboob:sync');
  }
} catch {
  syncChannel = null;
}

function normalizeCoins(value) {
  const n = Number(value);
  return Number.isFinite(n) ? Math.max(0, Math.floor(n)) : null;
}

function getUserCoins() {
  return normalizeCoins(state.user?.coins) ?? 0;
}

function isOutOfCoins() {
  return Boolean(state.user) && getUserCoins() < 1;
}

function formatBoobCoins(count) {
  const n = normalizeCoins(count) ?? 0;
  return `${n} ${n === 1 ? 'Boob Coin' : 'Boob Coins'}`;
}

function broadcastSync(payload) {
  if (!syncChannel) return;
  try {
    syncChannel.postMessage(payload);
  } catch {
    // Ignore cross-tab channel errors
  }
}

function applyUserCoins(coins, { broadcast = true } = {}) {
  const normalized = normalizeCoins(coins);
  if (!state.user || normalized === null) return;
  const changed = state.user.coins !== normalized;
  state.user = { ...state.user, coins: normalized };
  if (changed) {
    renderHeaderAuth();
    syncStudioControls();
    syncPresetModalEnhanceState();
  }
  if (broadcast && state.user.email) {
    broadcastSync({ type: 'coins', email: state.user.email, coins: normalized });
  }
}

function clearPendingJobSubmit() {
  pendingJobSubmit = null;
}

function jobRequestKey(formData, file) {
  const fields = [...formData].filter(([name]) => name !== 'photo');
  const fingerprint = JSON.stringify([state.user.email, fields]);
  if (pendingJobSubmit?.fingerprint !== fingerprint || pendingJobSubmit.file !== file) {
    pendingJobSubmit = { fingerprint, file, key: crypto.randomUUID() };
  }
  return pendingJobSubmit.key;
}

function isAmbiguousSubmitError(err) {
  if (!err) return false;
  if (err.status === 0 || err.status === 408 || err.status === 500 || err.status === 504) return true;
  return err.status >= 500 && !err.isJsonError;
}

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
  historyCompareBtn: $('history-compare-btn'),
  jobFilterButtons: Array.from(document.querySelectorAll('[data-job-filter]')),
  historyContent: $('history-content'),

  swapForm: $('swap-form'),
  swapPhoto: $('swap-photo'),
  swapTarget: $('swap-target'),
  swapSubmit: $('swap-submit'),
  swapError: $('swap-error'),
  swapStatus: $('swap-status'),

  // Studio modal
  studioModal: $('studio-modal'),
  studioModalTitle: $('studio-modal-title'),
  studioKindBadge: $('studio-kind-badge'),
  studioStage: $('studio-stage'),
  studioFavoriteBtn: $('studio-favorite-btn'),
  studioFavoriteLabel: $('studio-favorite-label'),
  studioNewPresetBtn: $('studio-new-preset-btn'),
  studioTemplateSelect: $('studio-template-select'),
  studioForm: $('studio-form'),
  studioDropzone: $('studio-dropzone'),
  studioPhotoInput: $('studio-photo-input'),
  dropzoneEmpty: $('dropzone-empty'),
  dropzonePreview: $('dropzone-preview'),
  dropzonePreviewImg: $('dropzone-preview-img'),
  dropzoneSavedBadge: $('dropzone-saved-badge'),
  dropzoneFilename: $('dropzone-filename'),
  dropzoneFilesize: $('dropzone-filesize'),
  replacePhotoBtn: $('replace-photo-btn'),
  removePhotoBtn: $('remove-photo-btn'),
  studioKeepReference: $('studio-keep-reference'),
  studioVariationPhotoHint: $('studio-variation-photo-hint'),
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
  studioWiroModelWrap: $('studio-wiro-model-wrap'),
  studioWiroModelLabel: $('studio-wiro-model-label'),
  studioWiroModelPrice: $('studio-wiro-model-price'),
  studioWiroModel: $('studio-wiro-model'),
  studioFlowModelWrap: $('studio-flow-model-wrap'),
  studioFlowModel: $('studio-flow-model'),
  studioWiroPricingWrap: $('studio-wiro-pricing-wrap'),
  studioWiroPricingToggle: $('studio-wiro-pricing-toggle'),
  studioWiroPricingTitle: $('studio-wiro-pricing-title'),
  studioWiroPricingMeta: $('studio-wiro-pricing-meta'),
  studioWiroPricingPanel: $('studio-wiro-pricing-panel'),
  studioWiroPricingList: $('studio-wiro-pricing-list'),
  studioProviderAlert: $('studio-provider-alert'),
  studioFormError: $('studio-form-error'),
  studioMotionEstimate: $('studio-motion-estimate'),
  studioCreditRow: $('studio-credit-row'),
  studioCreditCost: $('studio-credit-cost'),
  studioCreditBalance: $('studio-credit-balance'),
  studioZeroCoins: $('studio-zero-coins'),
  studioRefreshBalanceBtn: $('studio-refresh-balance-btn'),
  studioZeroCreationsBtn: $('studio-zero-creations-btn'),
  studioZeroBrowseBtn: $('studio-zero-browse-btn'),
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
  lightboxCompareBtn: $('lightbox-compare-btn'),
  lightboxVariationBtn: $('lightbox-variation-btn'),
  lightboxDownload: $('lightbox-download'),
  lightboxMedia: $('lightbox-media'),
  lightboxPrev: $('lightbox-prev'),
  lightboxNext: $('lightbox-next'),

  // Side-by-side comparison modal
  compareModal: $('compare-modal'),
  compareZoomOut: $('compare-zoom-out'),
  compareZoomIn: $('compare-zoom-in'),
  compareZoomRange: $('compare-zoom-range'),
  compareZoomValue: $('compare-zoom-value'),
  compareZoomReset: $('compare-zoom-reset'),
  compareSwapBtn: $('compare-swap-btn'),
  compareSelectLeft: $('compare-select-left'),
  compareSelectRight: $('compare-select-right'),
  compareViewportLeft: $('compare-viewport-left'),
  compareViewportRight: $('compare-viewport-right'),
  compareImgLeft: $('compare-img-left'),
  compareImgRight: $('compare-img-right'),
  compareModelLeft: $('compare-model-left'),
  compareModelRight: $('compare-model-right'),
  comparePromptLeft: $('compare-prompt-left'),
  comparePromptRight: $('compare-prompt-right'),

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

function notifyJobSubmission(job) {
  if (isJobFailed(job)) showToast(job.error || 'Generation failed.', 'error');
  else if (isJobActive(job)) showToast('Generation started. Tracking progress automatically.', 'success');
  else showToast('Generation complete.', 'success');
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

function normalizeWiroModels(list) {
  if (!Array.isArray(list)) return [];
  const seen = new Set();
  const normalized = [];
  for (const item of list) {
    if (!item || typeof item !== 'object') continue;
    const id = typeof item.id === 'string' ? item.id : '';
    const label = typeof item.label === 'string' ? item.label.trim() : '';
    const workflow = typeof item.workflow === 'string' ? item.workflow.trim().toLowerCase() : '';
    const price = typeof item.price === 'string' ? item.price.trim() : '';
    if (!id.trim() || !label || !WIRO_WORKFLOWS.has(workflow)) continue;
    const key = `${workflow}\0${id}`;
    if (seen.has(key)) continue;
    seen.add(key);
    normalized.push({ id, label, workflow, price, usdPerSecond: item.usdPerSecond });
  }
  return normalized;
}

function getWiroWorkflow(template = state.studio.template) {
  if (hasMotionReference(template)) return 'motion';
  const kind = template ? (template.kind === 'video' ? 'video' : 'photo') : state.studio.kind;
  return kind === 'video' ? 'video' : 'photo';
}

function getTemplateDurationSeconds(template = state.studio.template) {
  const seconds = Number(template?.durationSeconds);
  return Number.isFinite(seconds) && seconds > 0 ? seconds : null;
}

function formatMotionTransferPrice(model, template = state.studio.template) {
  if (!model || !model.price) return '';
  if (model.workflow !== 'motion') return model.price;
  const seconds = getTemplateDurationSeconds(template);
  if (!seconds || !Number.isFinite(model.usdPerSecond)) return model.price;
  const total = seconds * model.usdPerSecond;
  const totalText = `$${(total < 0.1 ? total.toFixed(3) : total.toFixed(2))}`;
  const durationText = Number.isInteger(seconds) ? `${seconds}s` : `${Number(seconds.toFixed(1))}s`;
  return `Est. ${totalText} total (${durationText} at $${model.usdPerSecond}/sec)`;
}

function getWiroModelsForWorkflow(workflow) {
  return state.wiroModels.filter((model) => model.workflow === workflow);
}

function resolveWiroModel(workflow) {
  const compatible = getWiroModelsForWorkflow(workflow);
  if (compatible.length === 0) return null;
  const remembered = state.studio.wiroModels[workflow];
  const matched = remembered ? compatible.find((model) => model.id === remembered) : null;
  const selected = matched || compatible[0];
  state.studio.wiroModels[workflow] = selected.id;
  return selected;
}

function formatWiroModelLabel(model, kind = null) {
  if (typeof model !== 'string') return '';
  const trimmed = model.trim();
  if (!trimmed) return '';
  const matches = state.wiroModels.filter((item) => item.id === model || item.id === trimmed);
  if (matches.length === 0) return trimmed;
  if (matches.length === 1 || !kind) return matches[0].label;
  const preferred = kind === 'photo'
    ? matches.find((item) => item.workflow === 'photo')
    : matches.find((item) => item.workflow === 'video' || item.workflow === 'motion');
  return (preferred || matches[0]).label;
}

function formatFlowModelLabel(model) {
  if (typeof model !== 'string') return '';
  const trimmed = model.trim();
  if (!trimmed) return '';
  return FLOW_MODEL_LABELS.get(trimmed) || trimmed;
}

function getJobModelLabel(job) {
  if (!job) return '';
  const provider = String(job.provider || '').toLowerCase();
  if (provider === 'flow') return formatFlowModelLabel(job.model);
  if (provider === 'wiro') return formatWiroModelLabel(job.model, job.kind);
  return '';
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
  return date.toLocaleDateString(getLocale(), { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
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
    err.isJsonError = contentType.includes('application/json') && Boolean(data && typeof data.error === 'string');
    throw err;
  }

  return data || {};
}

/* ---------------------------- Data Operations ----------------------------- */

async function loadMe({ silent = false } = {}) {
  if (meInFlight) return meInFlight;

  meInFlight = (async () => {
    let refreshed = false;
    const prevEmail = state.user?.email || null;
    try {
      const data = await apiRequest('/api/me');
      const nextUser = data.user
        ? { ...data.user, coins: normalizeCoins(data.user.coins) ?? 0 }
        : null;
      if (prevEmail && prevEmail !== (nextUser?.email || null)) {
        discardSessionReferences();
      } else if (prevEmail !== (nextUser?.email || null)) {
        clearPendingJobSubmit();
      }
      state.user = nextUser;
      refreshed = true;
      state.providers = {
        wiro: Boolean(data.providers?.wiro),
        flow: Boolean(data.providers?.flow),
      };
      state.wiroModels = normalizeWiroModels(data.wiroModels);
      state.textAvailable = Boolean(data.textAvailable);
      state.meLoaded = true;
      if (nextUser?.email) {
        broadcastSync({ type: 'coins', email: nextUser.email, coins: nextUser.coins });
      }
    } catch (err) {
      state.meLoaded = true;
      if (!silent) {
        showToast(err.message || 'Could not check studio session.', 'error');
      }
    } finally {
      meInFlight = null;
    }

    renderHeaderAuth();
    renderEngineStatus();
    syncStudioControls();
    syncPresetModalEnhanceState();
    if (state.jobs.length > 0) {
      renderHistoryView();
      if (isModalOpen('lightbox-modal')) {
        renderLightbox();
      }
      if (isModalOpen('compare-modal')) {
        renderCompareModal();
      }
    }
    return refreshed;
  })();

  return meInFlight;
}

async function refreshBalance({ notify = false } = {}) {
  const refreshed = await loadMe({ silent: !notify });
  if (notify && refreshed && state.user) {
    showToast('Balance updated.', 'success');
  }
}

async function loadTemplates() {
  state.templatesLoading = true;
  state.templatesError = null;
  renderGallery();
  renderPresetsView();

  try {
    const data = await apiRequest('/api/templates');
    state.templates = Array.isArray(data.templates) ? data.templates : [];
    state.favoriteIds = new Set(
      Array.isArray(data.favoriteIds)
        ? data.favoriteIds.filter((id) => typeof id === 'string' && id.trim())
        : []
    );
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
  if (isModalOpen('studio-modal')) {
    syncStudioControls();
  }
}

function isFavoriteTemplate(template) {
  return Boolean(template && !template.custom && state.favoriteIds.has(template.id));
}

async function toggleTemplateFavorite(template, { forceAdd = false } = {}) {
  if (!template || template.custom || !template.id) return;

  if (!state.user) {
    openAuthModal(
      'login',
      'Sign in to save favorite looks.',
      () => toggleTemplateFavorite(template, { forceAdd: true })
    );
    return;
  }

  if (state.favoritePendingIds.has(template.id)) return;

  const currentlyFav = state.favoriteIds.has(template.id);
  if (forceAdd && currentlyFav) {
    renderGallery();
    syncStudioControls();
    return;
  }

  const nextFav = forceAdd ? true : !currentlyFav;
  state.favoritePendingIds.add(template.id);
  if (nextFav) state.favoriteIds.add(template.id);
  else state.favoriteIds.delete(template.id);
  renderGallery();
  syncStudioControls();

  try {
    await apiRequest(`/api/favorites/${encodeURIComponent(template.id)}`, {
      method: nextFav ? 'PUT' : 'DELETE',
    });
  } catch (err) {
    if (currentlyFav) state.favoriteIds.add(template.id);
    else state.favoriteIds.delete(template.id);

    if (err.status === 401) {
      discardSessionReferences();
      state.user = null;
      state.favoriteIds.clear();
      renderHeaderAuth();
      openAuthModal(
        'login',
        'Sign in to save favorite looks.',
        () => toggleTemplateFavorite(template, { forceAdd: true })
      );
    } else {
      showToast(err.message || 'Could not update favorite.', 'error');
    }
  } finally {
    state.favoritePendingIds.delete(template.id);
    renderGallery();
    syncStudioControls();
  }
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

  const prevActiveIds = new Set(state.jobs.filter(isJobActive).map((j) => j.id));
  let anyBecameTerminal = false;

  try {
    const data = await apiRequest('/api/jobs');
    state.jobs = Array.isArray(data.jobs) ? data.jobs : [];
    state.jobsError = null;
    if (typeof data.coins === 'number') {
      applyUserCoins(data.coins);
    } else if (prevActiveIds.size > 0) {
      anyBecameTerminal = state.jobs.some((job) => prevActiveIds.has(job.id) && !isJobActive(job));
    }
  } catch (err) {
    if (err.status === 401) {
      discardSessionReferences();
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
  syncStudioControls();
  ensurePolling();
  if (anyBecameTerminal && state.user) {
    refreshBalance();
  }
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

async function handleRecoverJob(jobId) {
  if (!jobId || state.recoveringJobIds.has(jobId)) return;

  state.recoveringJobIds.add(jobId);
  renderHistoryView();
  renderStudioStage();

  try {
    const data = await apiRequest(`/api/jobs/${encodeURIComponent(jobId)}/recover`, {
      method: 'POST',
    });
    if (data?.job?.id) {
      upsertJob(data.job);
    }
    await loadJobs({ silent: true });
    await refreshBalance();
    const updated = state.jobs.find((j) => j.id === jobId) || data?.job;
    if (updated && isJobCompleted(updated)) {
      showToast(`"${updated.title || 'Creation'}" was recovered.`, 'success');
    } else if (updated && isJobActive(updated)) {
      showToast('Recovery requested. Checking status…');
    } else {
      showToast('Creation status refreshed.');
    }
  } catch (err) {
    if (err.status === 401) {
      discardSessionReferences();
      state.user = null;
      state.jobs = [];
      stopPolling();
      renderHeaderAuth();
      openAuthModal('login', 'Your session expired. Sign in to recover this creation.');
    } else {
      showToast(err.message || 'Could not recover this creation.', 'error');
      await loadJobs({ silent: true });
      await refreshBalance();
    }
  } finally {
    state.recoveringJobIds.delete(jobId);
    renderHistoryView();
    renderStudioStage();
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
    let anyBecameTerminal = false;
    for (let i = 0; i < results.length; i += 1) {
      const outcome = results[i];
      const prevJob = activeJobs[i];
      if (outcome.status === 'fulfilled' && outcome.value?.job) {
        const nextJob = outcome.value.job;
        const wasActive = isJobActive(prevJob);
        upsertJob(nextJob);
        changed = true;
        if (typeof outcome.value.coins === 'number') {
          applyUserCoins(outcome.value.coins);
        }

        if (wasActive && isJobCompleted(nextJob)) {
          anyBecameTerminal = true;
          showToast(`"${nextJob.title || 'Creation'}" is ready.`, 'success');
        } else if (wasActive && isJobFailed(nextJob)) {
          anyBecameTerminal = true;
          showToast(nextJob.error || `"${nextJob.title || 'Creation'}" failed.`, 'error');
        }
      } else if (outcome.status === 'rejected' && outcome.reason?.status === 401) {
        discardSessionReferences();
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
      if (isModalOpen('studio-modal') && els.studioStage.getBoundingClientRect().bottom <= 0) {
        els.studioStage.scrollIntoView({block:'start', behavior:'instant'});
      }
      ensurePolling();
    }
    if (anyBecameTerminal && state.user) {
      refreshBalance();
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

function discardSessionReferences() {
  resetSwapForm();
  state.jobSessionRefs.clear();
  state.studio.keepReference = false;
  state.studio.activeJobId = null;
  clearPendingJobSubmit();
  clearReferencePhoto();
}

function clearStudioReferenceJob() {
  if (state.studio.referenceJobPreviewUrl) {
    URL.revokeObjectURL(state.studio.referenceJobPreviewUrl);
  }
  state.studio.referenceJobId = null;
  state.studio.referenceJobTitle = '';
  state.studio.referenceJobPreviewUrl = null;
  state.studio.variationPhotoHint = '';
}

function clearLocalReferencePhotoOnly() {
  if (state.refPhoto.url) {
    URL.revokeObjectURL(state.refPhoto.url);
  }
  state.refPhoto.file = null;
  state.refPhoto.url = null;
  if (els.studioPhotoInput) {
    els.studioPhotoInput.value = '';
  }
}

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

  clearStudioReferenceJob();
  if (state.refPhoto.url) {
    URL.revokeObjectURL(state.refPhoto.url);
  }

  state.studio.keepReference = false;
  els.studioKeepReference.checked = false;
  state.refPhoto.file = file;
  state.refPhoto.url = URL.createObjectURL(file);
  clearPendingJobSubmit();
  els.studioPhotoError.hidden = true;
  renderReferencePhotoUI();
  return true;
}

function clearReferencePhoto() {
  clearStudioReferenceJob();
  clearLocalReferencePhotoOnly();
  clearPendingJobSubmit();
  renderReferencePhotoUI();
}

function renderReferencePhotoUI() {
  const { file, url } = state.refPhoto;
  const { referenceJobId, referenceJobTitle, referenceJobPreviewUrl, variationPhotoHint } = state.studio;

  if (file && url) {
    els.dropzoneEmpty.hidden = true;
    els.dropzonePreview.hidden = false;
    els.dropzonePreviewImg.hidden = false;
    els.dropzonePreviewImg.src = url;
    if (els.dropzoneSavedBadge) els.dropzoneSavedBadge.hidden = true;
    els.dropzoneFilename.textContent = file.name;
    els.dropzoneFilesize.textContent = `${file.type === 'image/png' ? 'PNG' : 'JPEG'} · ${formatFileSize(file.size)}`;
  } else if (referenceJobId) {
    els.dropzoneEmpty.hidden = true;
    els.dropzonePreview.hidden = false;
    if (referenceJobPreviewUrl) {
      els.dropzonePreviewImg.hidden = false;
      els.dropzonePreviewImg.src = referenceJobPreviewUrl;
      if (els.dropzoneSavedBadge) els.dropzoneSavedBadge.hidden = true;
    } else {
      els.dropzonePreviewImg.hidden = true;
      els.dropzonePreviewImg.removeAttribute('src');
      if (els.dropzoneSavedBadge) els.dropzoneSavedBadge.hidden = false;
    }
    els.dropzoneFilename.textContent = 'Saved reference photo';
    els.dropzoneFilesize.textContent = referenceJobTitle
      ? `Reusing original from "${referenceJobTitle}"`
      : 'Reusing original photo from previous creation';
  } else {
    els.dropzoneEmpty.hidden = false;
    els.dropzonePreview.hidden = true;
    els.dropzonePreviewImg.hidden = false;
    els.dropzonePreviewImg.removeAttribute('src');
    if (els.dropzoneSavedBadge) els.dropzoneSavedBadge.hidden = true;
  }

  if (els.studioVariationPhotoHint) {
    const showHint = Boolean(variationPhotoHint) && !file && !referenceJobId;
    els.studioVariationPhotoHint.textContent = showHint ? variationPhotoHint : '';
    els.studioVariationPhotoHint.hidden = !showHint;
  }
}

/* ----------------------------- Rendering: Chrome -------------------------- */

function renderHeaderAuth() {
  syncSwapControls();
  if (state.user) {
    const email = state.user.email || 'Account';
    const initial = email.charAt(0).toUpperCase();
    const extraBadge = state.user.role === 'admin' ? 'admin' : '';
    const coins = getUserCoins();
    const coinsText = formatBoobCoins(coins);

    els.authSlot.innerHTML = `
      <div class="coin-pill${coins < 1 ? ' is-empty' : ''}" id="header-coin-pill" title="Balance: ${escapeHtml(coinsText)}" aria-label="Balance: ${escapeHtml(coinsText)}">
        ${COIN_ICON_SVG}
        <span class="coin-pill-full">${escapeHtml(coinsText)}</span>
        <span class="coin-pill-compact" aria-hidden="true">${coins}</span>
      </div>
      <div class="user-pill" title="${escapeHtml(email)}" aria-label="Signed in as ${escapeHtml(email)}${extraBadge ? ` (${escapeHtml(extraBadge)})` : ''}">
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
  document.title = VIEW_TITLES[nextView] || VIEW_TITLES.gallery;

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
      <p class="style-plate-prompt">${escapeHtml(defaultDirection(template))}</p>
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
  } else {
    const fav = isFavoriteTemplate(template);
    const pending = state.favoritePendingIds.has(template.id);
    const favBtn = document.createElement('button');
    favBtn.type = 'button';
    favBtn.className = `card-favorite-btn${fav ? ' is-favorited' : ''}`;
    favBtn.setAttribute('aria-pressed', String(fav));
    favBtn.setAttribute('aria-label', fav ? `Remove ${template.title} from favorites` : `Add ${template.title} to favorites`);
    favBtn.title = fav ? 'Remove from favorites' : 'Add to favorites';
    favBtn.disabled = pending;
    favBtn.innerHTML = `
      <svg viewBox="0 0 20 20" width="15" height="15" fill="none" aria-hidden="true">
        <path d="M10 16.4L8.85 15.35C4.75 11.65 2.05 9.2 2.05 6.2C2.05 3.75 3.97 1.85 6.4 1.85C7.78 1.85 9.1 2.49 10 3.5C10.9 2.49 12.22 1.85 13.6 1.85C16.03 1.85 17.95 3.75 17.95 6.2C17.95 9.2 15.25 11.65 11.15 15.36L10 16.4Z" stroke="currentColor" stroke-width="1.65" stroke-linejoin="round"/>
      </svg>
    `;
    favBtn.addEventListener('click', (event) => {
      event.stopPropagation();
      toggleTemplateFavorite(template);
    });
    article.appendChild(favBtn);
  }

  return article;
}

function getFilteredTemplates() {
  const { kind, category, search } = state.filters;
  const query = search.trim().toLowerCase();

  return state.templates.filter((tpl) => {
    if (kind !== 'all' && tpl.kind !== kind) return false;
    if (category === '__favorites__') {
      if (tpl.custom || !state.favoriteIds.has(tpl.id)) return false;
    } else if (category === '__custom__') {
      if (!tpl.custom) return false;
    } else if (category === '__animate__') {
      if (!isAnimateTemplate(tpl)) return false;
    } else if (category === '__dance__') {
      if (!isDanceTemplate(tpl)) return false;
    } else if (category !== 'all') {
      if (tpl.custom || (tpl.category || '') !== category) return false;
    }
    if (query && !matchesSearch(tpl, query)) return false;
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
    {
      title: 'Face swap',
      image: pickDistinctImage([photoList, catalog]),
      fallbackKind: 'photo',
      onClick: openSwapComposer,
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
  const favoriteCount = state.user
    ? state.templates.filter((t) => !t.custom && state.favoriteIds.has(t.id)).length
    : 0;

  const specialCategories = new Set(['all', '__favorites__', '__custom__', '__animate__', '__dance__']);
  if (!specialCategories.has(state.filters.category) && !seen.has(state.filters.category)) {
    state.filters.category = 'all';
  }
  if (state.filters.category === '__custom__' && !hasCustom) {
    state.filters.category = 'all';
  }

  const pills = [{ id: 'all', label: 'All Styles' }];
  pills.push({
    id: '__favorites__',
    label: state.user && favoriteCount > 0 ? `Favorites (${favoriteCount})` : 'Favorites',
  });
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

  if (state.filters.category === '__favorites__' && !state.user) {
    els.lookbookGrid.innerHTML = `
      <div class="empty-state">
        <h3>Sign in to view your favorite looks</h3>
        <p>Save built-in looks you love and filter them here anytime.</p>
        <div class="empty-state-actions">
          <button type="button" class="btn btn-primary btn-sm" id="favorites-signin-btn">Sign in</button>
          <button type="button" class="btn btn-secondary btn-sm" id="favorites-register-btn">Create account</button>
        </div>
      </div>
    `;
    $('favorites-signin-btn').addEventListener('click', () => openAuthModal('login', 'Sign in to view and manage your favorite looks.'));
    $('favorites-register-btn').addEventListener('click', () => openAuthModal('register', 'Create an account to save favorite looks.'));
    return;
  }

  if (filtered.length === 0) {
    const emptyFavorites = state.filters.category === '__favorites__' && favoriteCount === 0;
    els.lookbookGrid.innerHTML = `
      <div class="empty-state">
        <h3>${emptyFavorites ? 'No favorite looks yet' : (totalCount === 0 ? 'No styles available yet' : 'No matching styles')}</h3>
        <p>${emptyFavorites
          ? 'Tap the heart on any built-in look to save it to your favorites.'
          : (totalCount === 0
            ? 'Create your first personal preset to start shooting.'
            : 'Try broadening your search or clearing the active category and format filters.')}</p>
        <div class="empty-state-actions">
          ${hasActiveFilter ? '<button type="button" class="btn btn-secondary btn-sm" id="empty-reset-btn">Clear filters</button>' : ''}
          ${emptyFavorites ? '' : '<button type="button" class="btn btn-primary btn-sm" id="empty-create-preset-btn">Create Custom Preset</button>'}
        </div>
      </div>
    `;
    const resetBtn = $('empty-reset-btn');
    if (resetBtn) resetBtn.addEventListener('click', resetGalleryFilters);
    const createBtn = $('empty-create-preset-btn');
    if (createBtn) createBtn.addEventListener('click', () => openPresetModal({ openInStudioAfter: true }));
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
  if (els.historyCompareBtn) {
    els.historyCompareBtn.hidden = getComparablePhotoJobs().length < 2;
  }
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
    const recoverable = Boolean(job.recoverable);
    const recovering = state.recoveringJobIds.has(job.id);
    const errorText = typeof job.error === 'string' ? job.error.trim() : '';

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
          <p class="job-error-msg">${escapeHtml(errorText || 'The engine could not complete this request.')}</p>
          ${recoverable ? '<span class="badge badge-recoverable">Recoverable</span>' : ''}
        </div>
      `;
    } else {
      mediaHtml = `
        <div class="job-state-panel is-processing">
          <div class="spinner" aria-hidden="true"></div>
          <strong>${escapeHtml(statusLabel(job.status))}…</strong>
          <div class="progress-bar" aria-hidden="true"><div class="progress-bar-fill"></div></div>
          <p class="job-error-msg">Updating automatically as your ${video ? 'motion clip' : 'portrait'} renders.</p>
          ${errorText ? `<p class="job-error-note">${escapeHtml(errorText)}</p>` : ''}
          ${recoverable ? '<span class="badge badge-recoverable">Recoverable</span>' : ''}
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
            <h3 class="job-title"${isCustomJob(job) ? ' data-no-translate' : ''}>${escapeHtml(job.title || (video ? 'Studio Motion' : 'Studio Portrait'))}</h3>
            <p class="job-meta-line">${escapeHtml(metaParts.join(' · '))}</p>
          </div>
          <div class="job-status-group">
            ${recoverable ? '<span class="job-status-pill is-recoverable">Recoverable</span>' : ''}
            <span class="job-status-pill ${pillClass}">${escapeHtml(statusLabel(job.status))}</span>
          </div>
        </div>
        <div class="job-card-actions">
          ${completed && resultHref ? `
            <button type="button" class="btn btn-secondary btn-xs" data-open-lightbox="${escapeHtml(job.id)}">View</button>
            <button type="button" class="btn btn-secondary btn-xs" data-variation-job="${escapeHtml(job.id)}">Make variation</button>
            <a class="btn btn-primary btn-xs" href="${escapeHtml(resultHref)}" download target="_blank" rel="noopener">Download</a>
          ` : ''}
          ${recoverable ? `
            <button type="button" class="btn btn-primary btn-xs" data-recover-job="${escapeHtml(job.id)}"${recovering ? ' disabled' : ''}>${recovering ? 'Recovering…' : 'Recover result'}</button>
          ` : ''}
          ${failed ? `
            <button type="button" class="btn btn-secondary btn-xs" data-retry-job="${escapeHtml(job.id)}">${SWAP_MODELS.has(job.templateId) ? 'Retry swap' : 'Open in Studio'}</button>
          ` : ''}
          ${active && !recoverable ? `
            <span class="field-hint">Checking status…</span>
          ` : ''}
        </div>
      </div>
    `;

    card.querySelectorAll('[data-open-lightbox]').forEach((btn) => {
      btn.addEventListener('click', () => openLightbox(job.id));
    });

    const variationBtn = card.querySelector('[data-variation-job]');
    if (variationBtn) {
      variationBtn.addEventListener('click', () => openStudioForVariation(job));
    }

    const recoverBtn = card.querySelector('[data-recover-job]');
    if (recoverBtn) {
      recoverBtn.addEventListener('click', () => handleRecoverJob(job.id));
    }

    const retryBtn = card.querySelector('[data-retry-job]');
    if (retryBtn) {
      retryBtn.addEventListener('click', () => openStudioForVariation(job));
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

  const source = state.studio.template;
  if (source?.id.startsWith('creation-') && !Array.from(select.options).some(opt => opt.value === source.id)) {
    select.add(new Option(source.title,source.id));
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

function defaultDirection(template, locale = getLocale()) {
  if (!template) return '';
  return template.custom ? template.prompt : translateDirection(template.prompt, template.id, locale);
}

function openStudioWithTemplate(template, options = {}) {
  if (!template) {
    openStudioDefault();
    return;
  }

  if (!options.preserveReferenceJob) {
    clearStudioReferenceJob();
    renderReferencePhotoUI();
  }

  state.studio.template = template;
  state.studio.kind = template.kind === 'video' ? 'video' : 'photo';
  state.studio.prompt = typeof options.prompt === 'string' && options.prompt !== template.prompt ? options.prompt : defaultDirection(template);
  state.studio.previousPrompt = null;
  state.studio.activeJobId = null;
  const preferredProvider = options.provider !== undefined ? options.provider : state.studio.provider;
  state.studio.provider = options.provider || pickDefaultProvider(template, preferredProvider);

  if (options.provider === 'flow' && options.model) {
    state.studio.flowPhotoModel = normalizeFlowPhotoModel(options.model);
  } else if (options.provider === 'wiro' && options.model) {
    const workflow = getWiroWorkflow(template);
    const compatible = getWiroModelsForWorkflow(workflow);
    if (compatible.some((m) => m.id === options.model)) {
      state.studio.wiroModels[workflow] = options.model;
    }
  }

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

function openStudioForVariation(job) {
  if (!job) {
    openStudioDefault();
    return;
  }

  if (isModalOpen('lightbox-modal')) {
    closeModal('lightbox-modal');
  }

  if (SWAP_MODELS.has(job.templateId)) {
    resetSwapForm();
    openSwapComposer();
    return;
  }

  const matchedById = job.templateId ? state.templates.find((t) => t.id === job.templateId) : null;
  const matchedByTitle = !job.templateId && job.title ? state.templates.find(t => t.kind === job.kind && t.title === job.title) : null;
  const template = matchedById || matchedByTitle || {
    id: 'creation-' + job.id, title: job.title, kind: job.kind, prompt: job.direction,
    category: 'Creations', custom: true, image: null
  };

  const direction = typeof job.direction === 'string' && job.direction.trim()
    ? job.direction.trim()
    : (template.prompt || '');
  const sessionFile = state.jobSessionRefs.get(job.id) || null;

  clearStudioReferenceJob();
  state.studio.keepReference = false;
  if (job.hasReference) {
    clearLocalReferencePhotoOnly();
    state.studio.referenceJobId = job.id;
    state.studio.referenceJobTitle = job.title || '';
    state.studio.referenceJobPreviewUrl = sessionFile ? URL.createObjectURL(sessionFile) : null;
    state.studio.variationPhotoHint = '';
    renderReferencePhotoUI();
  } else if (sessionFile) {
    setReferencePhoto(sessionFile);
  } else {
    clearLocalReferencePhotoOnly();
    state.studio.variationPhotoHint = 'Upload a reference photo to create a variation. Your look, model, and prompt are kept below.';
    renderReferencePhotoUI();
  }

  openStudioWithTemplate(template, {
    preserveReferenceJob: true,
    prompt: direction,
    provider: job.provider || state.studio.provider,
    model: job.model || null,
  });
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
            <button type="button" class="btn btn-secondary btn-xs" id="stage-variation-btn">Make variation</button>
            <button type="button" class="btn btn-secondary btn-xs" id="stage-view-lightbox">Expand</button>
            <a class="btn btn-primary btn-xs" href="${escapeHtml(resultHref)}" download target="_blank" rel="noopener">Download</a>
          </div>
        </div>
      `;
      $('stage-variation-btn').addEventListener('click', () => openStudioForVariation(activeJob));
      $('stage-view-lightbox').addEventListener('click', () => openLightbox(activeJob.id));
      return;
    }

    const recoverable = Boolean(activeJob.recoverable);
    const recovering = state.recoveringJobIds.has(activeJob.id);
    const errorText = typeof activeJob.error === 'string' ? activeJob.error.trim() : '';

    if (isJobFailed(activeJob)) {
      els.studioStage.innerHTML = `
        <div class="job-state-panel is-failed">
          <strong>Generation failed</strong>
          <p class="job-error-msg">${escapeHtml(errorText || 'Please adjust your prompt or try again.')}</p>
          ${recoverable ? '<span class="badge badge-recoverable">Recoverable</span>' : ''}
          <div class="empty-state-actions">
            ${recoverable ? `<button type="button" class="btn btn-primary btn-xs" id="stage-recover-job"${recovering ? ' disabled' : ''}>${recovering ? 'Recovering…' : 'Recover result'}</button>` : ''}
            <button type="button" class="btn btn-secondary btn-xs" id="stage-dismiss-job">Show style preview</button>
          </div>
        </div>
      `;
      const stageRecoverBtn = $('stage-recover-job');
      if (stageRecoverBtn) {
        stageRecoverBtn.addEventListener('click', () => handleRecoverJob(activeJob.id));
      }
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
        ${errorText ? `<p class="job-error-note">${escapeHtml(errorText)}</p>` : ''}
        ${recoverable ? '<span class="badge badge-recoverable">Recoverable</span>' : ''}
        <div class="empty-state-actions">
          ${recoverable ? `<button type="button" class="btn btn-primary btn-xs" id="stage-recover-job"${recovering ? ' disabled' : ''}>${recovering ? 'Recovering…' : 'Recover result'}</button>` : ''}
          <button type="button" class="btn btn-secondary btn-xs" id="stage-go-history">View in Creations</button>
        </div>
      </div>
    `;
    const stageRecoverBtn = $('stage-recover-job');
    if (stageRecoverBtn) {
      stageRecoverBtn.addEventListener('click', () => handleRecoverJob(activeJob.id));
    }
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
    category: BRAND_NAME,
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
  state.studio.provider ||= pickDefaultProvider(tpl);
  const wiroMotionLocked = motionRef && state.studio.provider === 'wiro';

  els.studioKindBadge.textContent = motionRef ? 'Video · Motion Ref' : (isVideo ? 'Video' : 'Photo');
  els.studioModalTitle.textContent = tpl ? tpl.title : 'Studio Composer';
  els.studioModalTitle.toggleAttribute('data-no-translate', Boolean(tpl?.custom));

  if (els.studioFavoriteBtn) {
    const showFav = Boolean(tpl && !tpl.custom);
    els.studioFavoriteBtn.hidden = !showFav;
    if (showFav) {
      const fav = isFavoriteTemplate(tpl);
      const pending = state.favoritePendingIds.has(tpl.id);
      els.studioFavoriteBtn.classList.toggle('is-favorited', fav);
      els.studioFavoriteBtn.setAttribute('aria-pressed', String(fav));
      els.studioFavoriteBtn.setAttribute('aria-label', fav ? `Remove ${tpl.title} from favorites` : `Add ${tpl.title} to favorites`);
      els.studioFavoriteBtn.disabled = pending;
      if (els.studioFavoriteLabel) {
        els.studioFavoriteLabel.textContent = fav ? 'Favorited' : 'Favorite';
      }
    }
  }

  // Motion-transfer lock when using Wiro on templates with motionUrl
  els.studioMotionNotice.hidden = !wiroMotionLocked;
  els.studioPrompt.disabled = wiroMotionLocked;
  if (wiroMotionLocked && tpl && els.studioPrompt.value !== defaultDirection(tpl)) {
    els.studioPrompt.value = defaultDirection(tpl);
    state.studio.prompt = els.studioPrompt.value;
    state.studio.previousPrompt = null;
  }

  // Character counter
  els.studioPromptCount.textContent = `${els.studioPrompt.value.length} / ${MAX_PROMPT_CHARS}`;

  // Reset template / undo enhance buttons
  els.studioResetPromptBtn.hidden = wiroMotionLocked || !(tpl && els.studioPrompt.value.trim() !== defaultDirection(tpl).trim());
  els.studioUndoEnhanceBtn.hidden = wiroMotionLocked || state.studio.previousPrompt === null;

  // Enhance button state
  const outOfCoins = isOutOfCoins();
  const canEnhance = !wiroMotionLocked && state.textAvailable && !outOfCoins && !state.studio.enhancing && els.studioPrompt.value.trim().length > 0;
  els.studioEnhanceBtn.disabled = !canEnhance;
  els.studioEnhanceBtn.innerHTML = state.studio.enhancing
    ? '<span class="spinner spinner-sm" aria-hidden="true"></span><span>Enhancing…</span>'
    : `<svg viewBox="0 0 20 20" width="14" height="14" fill="none" aria-hidden="true"><path d="M10 2.5L11.7 7.3L16.5 9L11.7 10.7L10 15.5L8.3 10.7L3.5 9L8.3 7.3L10 2.5Z" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/></svg><span>Enhance</span>`;

  if (wiroMotionLocked) {
    els.studioEnhanceHint.textContent = '';
  } else if (!state.textAvailable && state.meLoaded) {
    els.studioEnhanceHint.textContent = 'Prompt enhancement is currently unavailable.';
  } else if (outOfCoins) {
    els.studioEnhanceHint.textContent = 'Prompt enhancement requires at least 1 Boob Coin (not charged separately).';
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

  const wiroWorkflow = getWiroWorkflow(tpl);
  const compatibleWiroModels = getWiroModelsForWorkflow(wiroWorkflow);
  const selectedWiroModel = resolveWiroModel(wiroWorkflow);
  const wiroWorkflowLabel = WIRO_WORKFLOW_LABELS[wiroWorkflow] || 'Photo';
  const showWiroModelPicker = state.studio.provider === 'wiro' && state.providers.wiro && compatibleWiroModels.length > 0;
  const selectedWiroModelPriceText = selectedWiroModel ? formatMotionTransferPrice(selectedWiroModel, tpl) : '';
  if (els.studioWiroModelWrap && els.studioWiroModel) {
    els.studioWiroModelWrap.hidden = !showWiroModelPicker;
    els.studioWiroModel.disabled = !showWiroModelPicker || state.studio.submitting;
    if (showWiroModelPicker && selectedWiroModel) {
      if (els.studioWiroModelLabel) {
        els.studioWiroModelLabel.textContent = `Wiro ${wiroWorkflowLabel} Model`;
      }
      if (els.studioWiroModelPrice) {
        els.studioWiroModelPrice.textContent = selectedWiroModelPriceText;
        els.studioWiroModelPrice.hidden = !selectedWiroModelPriceText;
      }
      const optionsKey = compatibleWiroModels
        .map((model) => `${model.id}\0${model.label}\0${formatMotionTransferPrice(model, tpl)}`)
        .join('\n');
      if (els.studioWiroModel.dataset.optionsKey !== optionsKey) {
        els.studioWiroModel.innerHTML = '';
        compatibleWiroModels.forEach((model) => {
          const opt = document.createElement('option');
          opt.value = model.id;
          const displayPrice = formatMotionTransferPrice(model, tpl);
          opt.textContent = displayPrice ? `${model.label} · ${displayPrice}` : model.label;
          els.studioWiroModel.appendChild(opt);
        });
        els.studioWiroModel.dataset.optionsKey = optionsKey;
      }
      els.studioWiroModel.value = selectedWiroModel.id;
    }
  }

  state.studio.flowPhotoModel = normalizeFlowPhotoModel(state.studio.flowPhotoModel);
  const showFlowPhotoModel = isFlowPhotoSelected(tpl);
  if (els.studioFlowModelWrap && els.studioFlowModel) {
    els.studioFlowModelWrap.hidden = !showFlowPhotoModel;
    els.studioFlowModel.disabled = !showFlowPhotoModel || state.studio.submitting;
    els.studioFlowModel.value = state.studio.flowPhotoModel;
  }

  const showWiroOfflinePricing = !state.providers.wiro && compatibleWiroModels.length > 0;
  if (els.studioWiroPricingWrap && els.studioWiroPricingToggle && els.studioWiroPricingPanel && els.studioWiroPricingList) {
    els.studioWiroPricingWrap.hidden = !showWiroOfflinePricing;
    if (showWiroOfflinePricing) {
      const modelCountLabel = `${compatibleWiroModels.length} ${compatibleWiroModels.length === 1 ? 'model' : 'models'}`;
      if (els.studioWiroPricingTitle) {
        els.studioWiroPricingTitle.textContent = `Wiro ${wiroWorkflowLabel} pricing`;
      }
      if (els.studioWiroPricingMeta) {
        els.studioWiroPricingMeta.textContent = `Offline · ${modelCountLabel}`;
      }
      const expanded = Boolean(state.studio.wiroPricingExpanded);
      els.studioWiroPricingToggle.setAttribute('aria-expanded', String(expanded));
      els.studioWiroPricingPanel.hidden = !expanded;
      const pricingKey = compatibleWiroModels
        .map((model) => `${model.id}\0${model.label}\0${formatMotionTransferPrice(model, tpl)}`)
        .join('\n');
      if (els.studioWiroPricingList.dataset.optionsKey !== pricingKey) {
        els.studioWiroPricingList.innerHTML = compatibleWiroModels
          .map((model) => {
            const displayPrice = formatMotionTransferPrice(model, tpl);
            return `
            <li class="wiro-pricing-item">
              <span class="wiro-pricing-model">${escapeHtml(model.label)}</span>
              <span class="wiro-pricing-price">${escapeHtml(displayPrice || 'Estimate unavailable')}</span>
            </li>
          `;
          })
          .join('');
        els.studioWiroPricingList.dataset.optionsKey = pricingKey;
      }
    }
  }

  if (els.studioMotionEstimate) {
    const motionSeconds = getTemplateDurationSeconds(tpl);
    const showMotionEstimate = wiroMotionLocked && state.providers.wiro && Boolean(motionSeconds) && Boolean(selectedWiroModel?.price);
    els.studioMotionEstimate.hidden = !showMotionEstimate;
    els.studioMotionEstimate.textContent = showMotionEstimate
      ? `Motion transfer estimate: ${selectedWiroModelPriceText}`
      : '';
  }

  const noCompatibleProvider = !state.providers[state.studio.provider];
  if (state.meLoaded && noCompatibleProvider) {
    els.studioProviderAlert.hidden = false;
    els.studioProviderAlert.textContent = Object.values(state.providers).some(Boolean)
      ? 'The original engine is offline. Select an available engine to continue.'
      : 'No generation engine (Wiro or Flow) is currently available. Please try again later.';
  } else {
    els.studioProviderAlert.hidden = true;
  }

  // Submit button & Boob Coin price / zero-balance state
  if (els.studioKeepReference) {
    els.studioKeepReference.checked = Boolean(state.studio.keepReference);
    els.studioKeepReference.disabled = state.studio.submitting;
  }
  if (els.studioCreditRow) {
    els.studioCreditRow.hidden = !tpl;
    els.studioCreditRow.classList.toggle('is-empty', outOfCoins);
    if (els.studioCreditCost) {
      els.studioCreditCost.textContent = 'Cost: 1 Boob Coin';
    }
    if (els.studioCreditBalance) {
      els.studioCreditBalance.hidden = !state.user;
      if (state.user) {
        els.studioCreditBalance.textContent = `Balance: ${formatBoobCoins(getUserCoins())}`;
      }
    }
  }
  if (els.studioZeroCoins) {
    els.studioZeroCoins.hidden = !outOfCoins;
    if (els.studioZeroCreationsBtn) {
      els.studioZeroCreationsBtn.hidden = state.jobs.length === 0;
    }
  }
  els.studioAuthNote.hidden = Boolean(state.user);
  if (state.studio.submitting) {
    els.studioSubmitBtn.disabled = true;
    els.studioSubmitBtn.innerHTML = '<span class="spinner spinner-sm" aria-hidden="true"></span><span>Uploading &amp; starting job…</span>';
  } else if (!state.user) {
    els.studioSubmitBtn.disabled = false;
    els.studioSubmitBtn.textContent = 'Sign in to Generate';
  } else if (outOfCoins) {
    els.studioSubmitBtn.disabled = true;
    els.studioSubmitBtn.textContent = 'Out of Boob Coins';
  } else {
    els.studioSubmitBtn.disabled = noCompatibleProvider || !tpl;
    els.studioSubmitBtn.textContent = wiroMotionLocked
      ? 'Generate Motion Video · 1 Boob Coin'
      : (isVideo ? 'Generate Video · 1 Boob Coin' : 'Generate Photo · 1 Boob Coin');
  }
}

async function handleStudioEnhance() {
  if (isWiroMotionTransferActive()) return;
  if (isOutOfCoins()) return;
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
    } else if (err.status === 402) {
      if (err.data && typeof err.data.coins === 'number') {
        applyUserCoins(err.data.coins);
      }
      refreshBalance();
      els.studioPromptError.textContent = err.message || 'You need a Boob Coin balance to enhance prompts.';
      els.studioPromptError.hidden = false;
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

  if (isOutOfCoins()) {
    els.studioFormError.textContent = 'You need 1 Boob Coin to generate.';
    els.studioFormError.hidden = false;
    syncStudioControls();
    return;
  }

  const tpl = state.studio.template;
  const wiroMotion = isWiroMotionTransferActive();
  // Keep the catalog's full generation direction when its localized description is untouched.
  const displayed = els.studioPrompt.value.trim();
  const promptText = wiroMotion || (!tpl?.custom && displayed === defaultDirection(tpl).trim())
    ? (tpl?.prompt || '').trim() : displayed;

  let valid = true;

  if (!tpl?.id) {
    els.studioFormError.textContent = 'Please select a look or create a preset first.';
    els.studioFormError.hidden = false;
    valid = false;
  }

  const hasLocalPhoto = Boolean(state.refPhoto.file);
  const submittedReferenceJobId = !hasLocalPhoto ? state.studio.referenceJobId : null;

  if (!hasLocalPhoto && !submittedReferenceJobId) {
    els.studioPhotoError.textContent = 'Please upload a JPEG or PNG reference photo (up to 5 MiB).';
    els.studioPhotoError.hidden = false;
    valid = false;
  } else if (hasLocalPhoto && state.refPhoto.file.size > MAX_PHOTO_BYTES) {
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

  if (!state.studio.provider || !state.providers[state.studio.provider]) {
    els.studioFormError.textContent = 'No generation engine is currently available.';
    els.studioFormError.hidden = false;
    valid = false;
  }

  if (!valid) return;

  let submittedModel = null;
  if (isFlowPhotoSelected(tpl)) {
    submittedModel = normalizeFlowPhotoModel(state.studio.flowPhotoModel);
  } else if (state.studio.provider === 'wiro') {
    const selectedWiroModel = resolveWiroModel(getWiroWorkflow(tpl));
    if (selectedWiroModel) {
      submittedModel = selectedWiroModel.id;
    }
  }

  const formData = new FormData();
  formData.append('templateId', tpl.id);
  if (promptText) {
    formData.append('prompt', promptText);
  }
  formData.append('provider', state.studio.provider);
  if (submittedModel) {
    formData.append('model', submittedModel);
  }
  if (hasLocalPhoto) {
    formData.append('photo', state.refPhoto.file);
  } else if (submittedReferenceJobId) {
    formData.append('referenceJobId', submittedReferenceJobId);
  }
  if (state.studio.keepReference) {
    formData.append('keepReference', 'true');
  }

  const idempotencyKey = jobRequestKey(formData, hasLocalPhoto ? state.refPhoto.file : null);

  state.studio.submitting = true;
  syncStudioControls();

  try {
    const data = await apiRequest('/api/jobs', {
      method: 'POST',
      body: formData,
      headers: {
        'Idempotency-Key': idempotencyKey,
      },
    });
    clearPendingJobSubmit();
    if (typeof data.coins === 'number') {
      applyUserCoins(data.coins);
    }
    const job = data.job;
    if (job && job.id) {
      const sourceFile = hasLocalPhoto
        ? state.refPhoto.file
        : (submittedReferenceJobId ? state.jobSessionRefs.get(submittedReferenceJobId) : null);
      if (sourceFile) {
        state.jobSessionRefs.set(job.id, sourceFile);
      }
      upsertJob(job);
      state.studio.activeJobId = job.id;
      renderNavCounts();
      renderHistoryView();
      renderStudioStage();
      if (isModalOpen('studio-modal') && els.studioStage.getBoundingClientRect().bottom <= 0) {
        els.studioStage.scrollIntoView({block:'start', behavior:'instant'});
      }
      ensurePolling();
      notifyJobSubmission(job);
    } else {
      await loadJobs({ silent: true });
      showToast('Generation submitted.', 'success');
    }
  } catch (err) {
    if (!isAmbiguousSubmitError(err)) {
      clearPendingJobSubmit();
    }
    if (err.status === 401) {
      discardSessionReferences();
      state.user = null;
      renderHeaderAuth();
      openAuthModal('login', 'Your session expired. Sign in to submit this generation.');
    } else if (err.status === 402) {
      if (err.data && typeof err.data.coins === 'number') {
        applyUserCoins(err.data.coins);
      }
      refreshBalance();
      els.studioFormError.textContent = err.message || 'You need 1 Boob Coin to generate.';
      els.studioFormError.hidden = false;
    } else {
      els.studioFormError.textContent = err.message || 'Could not start generation.';
      els.studioFormError.hidden = false;
    }
  } finally {
    state.studio.submitting = false;
    syncStudioControls();
  }
}

/* ----------------------------- Swap Composer ------------------------------ */

function resetSwapForm() {
  state.swap = { submitting: false, requestKey: null };
  els.swapForm.reset();
  els.swapError.hidden = true;
  els.swapError.textContent = '';
  for (const input of [els.swapPhoto, els.swapTarget]) {
    input.disabled = false;
    $(input.id + '-name').textContent = '';
    input.removeAttribute('aria-invalid');
    const error = $(input.id + '-error');
    error.hidden = true;
    error.textContent = '';
  }
}

function openSwapComposer() {
  openModal('swap-modal', { initialFocus: els.swapPhoto });
  syncSwapControls();
}

function swapWorkflow(file) {
  if (!file) return null;
  if (file.type === 'video/mp4') return 'swap-video';
  if (ALLOWED_MIME_TYPES.has(file.type)) return 'swap-photo';
  if (!file.type) {
    if (/\.mp4$/i.test(file.name)) return 'swap-video';
    if (/\.(?:jpe?g|png)$/i.test(file.name)) return 'swap-photo';
  }
  return null;
}

function validateSwapFile(input) {
  const file = input.files[0];
  const isSource = input === els.swapPhoto;
  const workflow = swapWorkflow(file);
  let message = '';
  if (!file) {
    message = isSource ? 'Upload a source portrait.' : 'Choose a target photo or video.';
  } else if (!workflow || (isSource && workflow === 'swap-video')) {
    message = isSource ? 'Choose a JPEG or PNG photo.' : 'Choose a JPEG, PNG, or MP4 target.';
  } else if (!file.size || file.size > (workflow === 'swap-video' ? MAX_SWAP_VIDEO_BYTES : MAX_PHOTO_BYTES)) {
    message = workflow === 'swap-video' ? 'Choose a target MP4 up to 10 MiB.' : 'Choose a JPEG or PNG photo up to 5 MiB.';
  }
  const error = $(input.id + '-error');
  error.hidden = !message;
  error.textContent = message;
  input.setAttribute('aria-invalid', String(Boolean(message)));
  return !message;
}

function syncSwapControls() {
  if (!isModalOpen('swap-modal')) return;
  const targetWorkflow = swapWorkflow(els.swapTarget.files[0]);
  for (const [workflow, id] of SWAP_MODELS) {
    $(workflow + '-details').hidden = Boolean(targetWorkflow && targetWorkflow !== workflow);
    const [model] = getWiroModelsForWorkflow(workflow);
    $(workflow + '-model').textContent = model ? [model.label, model.price].filter(Boolean).join(' · ') : id;
  }
  $('swap-balance').textContent = state.user ? `Balance: ${formatBoobCoins(getUserCoins())}` : '';

  const busy = state.swap.submitting;
  // The server looks up an existing request before checking Wiro or charging a coin.
  const replay = Boolean(state.swap.requestKey) && !busy;
  let status = '';
  if (busy) status = 'Uploading & starting job…';
  else if (!state.meLoaded) status = 'Checking…';
  else if (!state.providers.wiro && !replay) status = 'Wiro is offline. Try again later.';
  else if (isOutOfCoins() && !replay) status = 'You need 1 Boob Coin to generate.';
  els.swapStatus.hidden = !status;
  els.swapStatus.textContent = status;
  els.swapPhoto.disabled = busy;
  els.swapTarget.disabled = busy;
  els.swapSubmit.disabled = busy || (!replay && (!state.providers.wiro || isOutOfCoins()));
  els.swapSubmit.textContent = !state.user ? 'Sign in to Generate' : replay ? 'Retry swap' : 'Start swap';
}

async function handleSwapSubmit(event) {
  event.preventDefault();
  const draft = state.swap;
  if (draft.submitting || (!draft.requestKey && (!state.providers.wiro || isOutOfCoins()))) return;
  if (!state.user) {
    openAuthModal('login', 'Sign in to start your swap. Your files will stay selected.');
    return;
  }
  els.swapError.hidden = true;
  const invalid = [els.swapPhoto, els.swapTarget].filter(input => !validateSwapFile(input));
  if (invalid.length) {
    invalid[0].focus();
    return;
  }
  const form = new FormData(els.swapForm);
  form.set('templateId', swapWorkflow(els.swapTarget.files[0]));
  form.set('provider', 'wiro');
  draft.requestKey ??= crypto.randomUUID();
  draft.submitting = true;
  const email = state.user.email;
  syncSwapControls();
  try {
    const data = await apiRequest('/api/swaps', {
      method: 'POST', body: form, headers: { 'Idempotency-Key': draft.requestKey },
    });
    if (state.user?.email !== email) return;
    if (typeof data.coins === 'number') applyUserCoins(data.coins);
    const job = data.job;
    if (!job?.id) {
      // A truncated success response can still represent a paid job.
      throw Object.assign(new Error('Retry with the same files to confirm your submission.'), { status: 0 });
    }
    upsertJob(job);
    renderNavCounts();
    draft.requestKey = null;
    if (state.swap === draft && isModalOpen('swap-modal')) {
      closeModal('swap-modal');
      state.jobFilter = 'all';
      switchView('history');
      focusSafely(els.navTabs.find(tab => tab.dataset.view === 'history'));
    } else if (state.swap === draft) {
      resetSwapForm();
    }
    renderHistoryView();
    ensurePolling();
    if (typeof data.coins !== 'number') refreshBalance();
    notifyJobSubmission(job);
  } catch (err) {
    if (state.user?.email !== email) return;
    const active = state.swap === draft && isModalOpen('swap-modal');
    if (!isAmbiguousSubmitError(err)) draft.requestKey = null;
    if (err.status === 401) {
      discardSessionReferences();
      state.user = null;
      renderHeaderAuth();
      await loadJobs();
      if (active) {
        openAuthModal('login', 'Your session expired. Sign in to submit this generation.');
      }
    } else {
      if (err.status === 402 || err.status === 503) {
        if (typeof err.data?.coins === 'number') applyUserCoins(err.data.coins);
        refreshBalance();
      }
      const message = err.message || 'Could not start generation.';
      if (active) {
        els.swapError.hidden = false;
        els.swapError.textContent = message;
      } else {
        showToast(message, 'error');
        if (state.swap === draft && !draft.requestKey) resetSwapForm();
      }
    }
  } finally {
    draft.submitting = false;
    syncSwapControls();
  }
}

/* ----------------------------- Auth Modal --------------------------------- */

function openAuthModal(mode = 'login', contextNote = '', pendingAction = null) {
  state.authModal.mode = mode === 'register' ? 'register' : 'login';
  state.authModal.pendingAction = pendingAction;
  els.authError.hidden = true;
  els.authEmail.removeAttribute('aria-invalid');
  els.authPassword.removeAttribute('aria-invalid');
  els.authPassword.value = '';
  els.authPassword.type = 'password';
  els.authPasswordToggle.textContent = 'Show';
  els.authPasswordToggle.setAttribute('aria-label', 'Show password');
  els.authPasswordToggle.setAttribute('aria-pressed', 'false');

  if (contextNote) {
    els.authContextNote.textContent = contextNote;
    els.authContextNote.hidden = false;
  } else {
    els.authContextNote.hidden = true;
  }

  syncAuthModalMode();
  openModal('auth-modal', { initialFocus: els.authEmail });
}

function syncAuthModalMode() {
  const isRegister = state.authModal.mode === 'register';
  els.authModalTitle.textContent = isRegister ? `Create your ${BRAND_NAME} account` : `Sign in to ${BRAND_NAME}`;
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

  els.authEmail.removeAttribute('aria-invalid');
  els.authPassword.removeAttribute('aria-invalid');

  if (!email || email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    els.authError.textContent = 'Enter a valid email address.';
    els.authError.hidden = false;
    els.authEmail.setAttribute('aria-invalid', 'true');
    els.authEmail.focus({ preventScroll: true });
    return;
  }
  if (password.length < MIN_PASSWORD_CHARS || password.length > MAX_PASSWORD_CHARS) {
    els.authError.textContent = 'Use a password between 8 and 256 characters.';
    els.authError.hidden = false;
    els.authPassword.setAttribute('aria-invalid', 'true');
    els.authPassword.focus({ preventScroll: true });
    return;
  }

  els.authError.hidden = true;
  state.authModal.submitting = true;
  syncAuthModalMode();

  const endpoint = state.authModal.mode === 'register' ? '/api/register' : '/api/login';

  try {
    const authData = await apiRequest(endpoint, {
      method: 'POST',
      json: { email, password },
    });

    clearPendingJobSubmit();
    if (authData?.user) {
      if (state.user?.email && state.user.email !== authData.user.email) {
        discardSessionReferences();
      }
      state.user = { ...authData.user, coins: normalizeCoins(authData.user.coins) ?? 0 };
      renderHeaderAuth();
    }
    broadcastSync({ type: 'auth-changed' });

    const pending = state.authModal.pendingAction;
    state.authModal.pendingAction = null;
    closeModal('auth-modal');

    await Promise.all([loadMe(), loadTemplates()]);
    await loadJobs({ silent: false });

    showToast(state.authModal.mode === 'register' ? `Account created. Welcome to ${BRAND_NAME}.` : 'Signed in.', 'success');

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
  state.favoriteIds.clear();
  state.favoritePendingIds.clear();
  if (state.filters.category === '__favorites__') {
    state.filters.category = 'all';
  }
  discardSessionReferences();
  stopPolling();
  broadcastSync({ type: 'auth-changed' });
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
  openModal('preset-modal', { initialFocus: els.presetTitle });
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
  const outOfCoins = isOutOfCoins();
  els.presetUndoEnhanceBtn.hidden = state.presetModal.previousPrompt === null;
  els.presetEnhanceBtn.disabled = !state.textAvailable || outOfCoins || !hasPrompt || state.presetModal.enhancing;
  els.presetEnhanceBtn.innerHTML = state.presetModal.enhancing
    ? '<span class="spinner spinner-sm" aria-hidden="true"></span><span>Enhancing…</span>'
    : `<svg viewBox="0 0 20 20" width="14" height="14" fill="none" aria-hidden="true"><path d="M10 2.5L11.7 7.3L16.5 9L11.7 10.7L10 15.5L8.3 10.7L3.5 9L8.3 7.3L10 2.5Z" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/></svg><span>Enhance</span>`;

  els.presetEnhanceHint.textContent = (!state.textAvailable && state.meLoaded)
    ? 'Prompt enhancement is unavailable right now. Saved presets appear in Lookbook and My Presets.'
    : outOfCoins
      ? 'Prompt enhancement requires at least 1 Boob Coin (not charged separately). Saved presets appear in Lookbook and My Presets.'
      : 'Saved presets appear in both Lookbook and My Presets.';

  els.presetSubmitBtn.disabled = state.presetModal.submitting;
  els.presetSubmitBtn.textContent = state.presetModal.submitting ? 'Saving…' : 'Save Preset';
}

async function handlePresetEnhance() {
  if (isOutOfCoins()) return;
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
    if (err.status === 402) {
      if (err.data && typeof err.data.coins === 'number') {
        applyUserCoins(err.data.coins);
      }
      refreshBalance();
      els.presetError.textContent = err.message || 'You need a Boob Coin balance to enhance prompts.';
    } else {
      els.presetError.textContent = err.message || 'Could not enhance prompt.';
    }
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
    const shouldOpenInStudio = state.presetModal.openInStudioAfter || isModalOpen('studio-modal');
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
  els.lightboxTitle.toggleAttribute('data-no-translate', isCustomJob(job));
  els.lightboxTitle.textContent = job.title || (video ? 'Studio Motion' : 'Studio Portrait');
  els.lightboxDate.textContent = [modelLabel, formatTimestamp(job.createdAt)].filter(Boolean).join(' · ');
  if (els.lightboxCompareBtn) {
    els.lightboxCompareBtn.hidden = video || getComparablePhotoJobs().length < 2;
  }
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

/* ------------------------ Side-by-Side Comparison ------------------------- */

function getComparablePhotoJobs() {
  return state.jobs.filter((job) => isJobCompleted(job) && !isVideoJob(job) && Boolean(safeUrl(job.resultUrl)));
}

function getJobModelDisplay(job) {
  if (!job) return '';
  const providerRaw = String(job.provider || '').toLowerCase();
  const providerLabel = providerRaw === 'wiro' ? 'Wiro' : (providerRaw === 'flow' ? 'Flow' : '');
  const modelLabel = getJobModelLabel(job);
  if (providerLabel && modelLabel) return `${providerLabel} · ${modelLabel}`;
  if (modelLabel) return modelLabel;
  if (providerLabel) return providerLabel;
  return 'Default model';
}

function isCustomJob(job) {
  return Boolean(job.templateId && !SWAP_MODELS.has(job.templateId) && !state.templates.some(t => !t.custom && t.id === job.templateId));
}

function getJobPromptDisplay(job) {
  if (!job) return '';
  const text = typeof job.direction === 'string' && job.direction.trim()
    ? job.direction.trim()
    : (typeof job.prompt === 'string' ? job.prompt.trim() : '');
  const template = state.templates.find(t => !t.custom && t.id === job.templateId);
  if (template && text === template.prompt) return defaultDirection(template);
  return text || 'No prompt recorded.';
}

function clampComparePan() {
  const zoom = state.compare.zoom;
  if (zoom <= 1) {
    state.compare.panX = 0;
    state.compare.panY = 0;
    return;
  }
  const maxPan = (zoom - 1) * 50;
  state.compare.panX = Math.max(-maxPan, Math.min(maxPan, state.compare.panX));
  state.compare.panY = Math.max(-maxPan, Math.min(maxPan, state.compare.panY));
}

function applyCompareTransform() {
  const { zoom, panX, panY } = state.compare;
  const transform = `translate(${panX.toFixed(2)}%, ${panY.toFixed(2)}%) scale(${zoom.toFixed(2)})`;
  [els.compareImgLeft, els.compareImgRight].forEach((img) => {
    if (img) img.style.transform = transform;
  });
  const zoomed = zoom > 1.001;
  [els.compareViewportLeft, els.compareViewportRight].forEach((vp) => {
    if (vp) vp.classList.toggle('is-zoomed', zoomed);
  });
  if (els.compareZoomRange) els.compareZoomRange.value = String(zoom);
  if (els.compareZoomValue) els.compareZoomValue.textContent = `${Math.round(zoom * 100)}%`;
  if (els.compareZoomOut) els.compareZoomOut.disabled = zoom <= 1;
  if (els.compareZoomIn) els.compareZoomIn.disabled = zoom >= 4;
  if (els.compareZoomReset) els.compareZoomReset.hidden = !zoomed && panX === 0 && panY === 0;
}

function setCompareZoom(nextZoom) {
  const clamped = Math.max(1, Math.min(4, Math.round(nextZoom * 4) / 4));
  state.compare.zoom = clamped;
  clampComparePan();
  applyCompareTransform();
}

function resetCompareZoom() {
  state.compare.zoom = 1;
  state.compare.panX = 0;
  state.compare.panY = 0;
  applyCompareTransform();
}

function openCompareModal(preferredLeftId = null) {
  const photos = getComparablePhotoJobs();
  if (photos.length < 2) {
    showToast('Generate at least two completed photos to compare side by side.');
    return;
  }

  if (isModalOpen('lightbox-modal')) {
    closeModal('lightbox-modal');
  }

  const leftMatch = preferredLeftId && photos.find((p) => p.id === preferredLeftId);
  const leftJob = leftMatch || photos[0];
  const rightJob = photos.find((p) => p.id !== leftJob.id) || photos[1];

  state.compare.leftJobId = leftJob.id;
  state.compare.rightJobId = rightJob.id;
  state.compare.zoom = 1;
  state.compare.panX = 0;
  state.compare.panY = 0;

  renderCompareModal();
  openModal('compare-modal');
}

function populateCompareSelect(selectEl, photos, selectedId) {
  if (!selectEl) return;
  selectEl.innerHTML = '';
  photos.forEach((job, idx) => {
    const opt = document.createElement('option');
    opt.value = job.id;
    const parts = [job.title || `Photo ${idx + 1}`];
    const modelLabel = getJobModelLabel(job);
    if (modelLabel) parts.push(modelLabel);
    const ts = formatTimestamp(job.createdAt);
    if (ts) parts.push(ts);
    opt.textContent = parts.join(' · ');
    selectEl.appendChild(opt);
  });
  if (selectedId) {
    selectEl.value = selectedId;
  }
}

function renderComparePane(job, imgEl, modelEl, promptEl) {
  if (!job) return;
  const href = safeUrl(job.resultUrl);
  if (imgEl && href) {
    imgEl.src = href;
    imgEl.alt = job.title || 'Completed photo';
  }
  if (modelEl) {
    modelEl.textContent = getJobModelDisplay(job);
  }
  if (promptEl) {
    promptEl.textContent = getJobPromptDisplay(job);
  }
}

function renderCompareModal() {
  const photos = getComparablePhotoJobs();
  if (photos.length < 2) {
    if (isModalOpen('compare-modal')) {
      closeModal('compare-modal');
    }
    return;
  }

  let leftJob = photos.find((p) => p.id === state.compare.leftJobId);
  if (!leftJob) {
    leftJob = photos[0];
    state.compare.leftJobId = leftJob.id;
  }
  let rightJob = photos.find((p) => p.id === state.compare.rightJobId);
  if (!rightJob) {
    rightJob = photos.find((p) => p.id !== leftJob.id) || photos[1];
    state.compare.rightJobId = rightJob.id;
  }

  populateCompareSelect(els.compareSelectLeft, photos, leftJob.id);
  populateCompareSelect(els.compareSelectRight, photos, rightJob.id);
  renderComparePane(leftJob, els.compareImgLeft, els.compareModelLeft, els.comparePromptLeft);
  renderComparePane(rightJob, els.compareImgRight, els.compareModelRight, els.comparePromptRight);
  applyCompareTransform();
}

function bindCompareViewport(viewportEl) {
  if (!viewportEl) return;
  let dragging = false;
  let pointerId = null;
  let startX = 0;
  let startY = 0;
  let startPanX = 0;
  let startPanY = 0;

  viewportEl.addEventListener('pointerdown', (event) => {
    if (state.compare.zoom <= 1) return;
    dragging = true;
    pointerId = event.pointerId;
    startX = event.clientX;
    startY = event.clientY;
    startPanX = state.compare.panX;
    startPanY = state.compare.panY;
    viewportEl.classList.add('is-dragging');
    try {
      viewportEl.setPointerCapture(pointerId);
    } catch {
      // Ignore capture errors on synthetic events
    }
  });

  viewportEl.addEventListener('pointermove', (event) => {
    if (!dragging || event.pointerId !== pointerId) return;
    const rect = viewportEl.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const dxPct = ((event.clientX - startX) / rect.width) * 100;
    const dyPct = ((event.clientY - startY) / rect.height) * 100;
    state.compare.panX = startPanX + dxPct;
    state.compare.panY = startPanY + dyPct;
    clampComparePan();
    applyCompareTransform();
  });

  const endDrag = (event) => {
    if (!dragging || (pointerId !== null && event.pointerId !== pointerId)) return;
    dragging = false;
    pointerId = null;
    viewportEl.classList.remove('is-dragging');
  };

  viewportEl.addEventListener('pointerup', endDrag);
  viewportEl.addEventListener('pointercancel', endDrag);

  viewportEl.addEventListener('dblclick', () => {
    if (state.compare.zoom > 1) {
      resetCompareZoom();
    } else {
      setCompareZoom(2);
    }
  });

  viewportEl.addEventListener('wheel', (event) => {
    if (!event.ctrlKey && !event.metaKey && state.compare.zoom <= 1) return;
    event.preventDefault();
    const delta = event.deltaY < 0 ? 0.25 : -0.25;
    setCompareZoom(state.compare.zoom + delta);
  }, { passive: false });
}

/* ----------------------------- Modal Helpers ------------------------------ */

const openModals = [];
const FOCUSABLE_SELECTOR = [
  'a[href]',
  'button:not([disabled])',
  'input:not([disabled]):not([type="hidden"])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(', ');

function isModalOpen(id) {
  return openModals.some((entry) => entry.id === id);
}

function getModalDialog(backdrop) {
  return backdrop?.querySelector('[role="dialog"], [role="alertdialog"]') || backdrop;
}

function getModalFocusable(container) {
  if (!container) return [];
  return Array.from(container.querySelectorAll(FOCUSABLE_SELECTOR)).filter((node) => {
    if (!(node instanceof HTMLElement)) return false;
    if (node.hidden || node.closest('[hidden]')) return false;
    const style = window.getComputedStyle(node);
    return style.display !== 'none' && style.visibility !== 'hidden';
  });
}

function focusSafely(el) {
  if (!(el instanceof HTMLElement) || !el.isConnected) return;
  try {
    el.focus({ preventScroll: true });
  } catch {
    el.focus();
  }
}

function openModal(id, { initialFocus = null } = {}) {
  const el = $(id);
  if (!el) return;

  const existingIdx = openModals.findIndex((entry) => entry.id === id);
  const wasOpen = existingIdx >= 0;
  let opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  if (wasOpen) {
    opener = openModals[existingIdx].opener;
    openModals.splice(existingIdx, 1);
  }

  el.hidden = false;
  openModals.push({ id, opener });
  document.body.classList.add('modal-open');

  if (!wasOpen) {
    const scrollArea = el.querySelector('.modal-body, .studio-layout');
    if (scrollArea) {
      scrollArea.scrollTop = 0;
    }
  }

  const dialog = getModalDialog(el);
  if (initialFocus instanceof HTMLElement && !initialFocus.hidden && !initialFocus.disabled) {
    focusSafely(initialFocus);
  } else if (!wasOpen || !dialog.contains(document.activeElement)) {
    const focusables = getModalFocusable(dialog);
    focusSafely(focusables[0] || dialog);
  }
}

function closeModal(id) {
  const el = $(id);
  if (!el) return;
  el.hidden = true;
  if (id === 'lightbox-modal') {
    els.lightboxMedia.innerHTML = '';
  } else if (id === 'swap-modal' && !state.swap.requestKey) {
    resetSwapForm();
  } else if (id === 'studio-modal') {
    state.studio.wiroPricingExpanded = false;
  } else if (id === 'compare-modal') {
    resetCompareZoom();
  }

  let closedEntry = null;
  for (let i = openModals.length - 1; i >= 0; i -= 1) {
    if (openModals[i].id === id) {
      [closedEntry] = openModals.splice(i, 1);
      break;
    }
  }

  if (openModals.length === 0) {
    document.body.classList.remove('modal-open');
  }

  const opener = closedEntry?.opener;
  if (opener && opener.isConnected && !opener.hidden && !opener.closest('[hidden]') && !opener.disabled) {
    focusSafely(opener);
  } else if (openModals.length > 0) {
    const topBackdrop = $(openModals[openModals.length - 1].id);
    const topDialog = getModalDialog(topBackdrop);
    const focusables = getModalFocusable(topDialog);
    focusSafely(focusables[0] || topDialog);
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
  els.swapForm.addEventListener('submit', handleSwapSubmit);
  for (const input of [els.swapPhoto, els.swapTarget]) {
    input.addEventListener('change', () => {
      state.swap.requestKey = null;
      els.swapError.hidden = true;
      $(input.id + '-name').textContent = input.files[0]?.name || '';
      validateSwapFile(input);
      syncSwapControls();
    });
  }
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

  if (els.historyCompareBtn) {
    els.historyCompareBtn.addEventListener('click', () => openCompareModal());
  }

  // Studio Composer events
  if (els.studioFavoriteBtn) {
    els.studioFavoriteBtn.addEventListener('click', () => {
      if (state.studio.template && !state.studio.template.custom) {
        toggleTemplateFavorite(state.studio.template);
      }
    });
  }

  els.studioNewPresetBtn.addEventListener('click', () => {
    openPresetModal({
      kind: state.studio.kind,
      openInStudioAfter: true,
    });
  });

  els.studioTemplateSelect.addEventListener('change', () => {
    const chosen = state.templates.find((t) => t.id === els.studioTemplateSelect.value);
    if (chosen) {
      openStudioWithTemplate(chosen, { preserveReferenceJob: true });
    }
  });

  els.studioDropzone.addEventListener('click', (event) => {
    if (event.target.closest('button')) return;
    els.studioPhotoInput.click();
  });

  els.studioDropzone.addEventListener('keydown', (event) => {
    if (event.target !== event.currentTarget) return;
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
  if (els.studioKeepReference) {
    els.studioKeepReference.addEventListener('change', () => {
      state.studio.keepReference = Boolean(els.studioKeepReference.checked);
    });
  }

  els.studioPrompt.addEventListener('input', () => {
    state.studio.prompt = els.studioPrompt.value;
    els.studioPromptError.hidden = true;
    syncStudioControls();
  });

  els.studioResetPromptBtn.addEventListener('click', () => {
    if (!state.studio.template) return;
    state.studio.prompt = defaultDirection(state.studio.template);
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

  if (els.studioWiroModel) {
    els.studioWiroModel.addEventListener('change', () => {
      const workflow = getWiroWorkflow();
      const compatible = getWiroModelsForWorkflow(workflow);
      const chosen = compatible.find((model) => model.id === els.studioWiroModel.value);
      if (chosen) {
        state.studio.wiroModels[workflow] = chosen.id;
      }
      syncStudioControls();
    });
  }

  if (els.studioFlowModel) {
    els.studioFlowModel.addEventListener('change', () => {
      state.studio.flowPhotoModel = normalizeFlowPhotoModel(els.studioFlowModel.value);
      syncStudioControls();
    });
  }

  if (els.studioWiroPricingToggle) {
    els.studioWiroPricingToggle.addEventListener('click', () => {
      state.studio.wiroPricingExpanded = !state.studio.wiroPricingExpanded;
      syncStudioControls();
    });
  }

  els.studioForm.addEventListener('submit', handleStudioSubmit);

  if (els.studioRefreshBalanceBtn) {
    els.studioRefreshBalanceBtn.addEventListener('click', async () => {
      if (els.studioRefreshBalanceBtn.disabled) return;
      els.studioRefreshBalanceBtn.disabled = true;
      els.studioRefreshBalanceBtn.textContent = 'Refreshing…';
      try {
        await refreshBalance({ notify: true });
      } finally {
        els.studioRefreshBalanceBtn.disabled = false;
        els.studioRefreshBalanceBtn.textContent = 'Refresh balance';
      }
    });
  }

  if (els.studioZeroCreationsBtn) {
    els.studioZeroCreationsBtn.addEventListener('click', () => {
      closeModal('studio-modal');
      switchView('history');
    });
  }

  if (els.studioZeroBrowseBtn) {
    els.studioZeroBrowseBtn.addEventListener('click', () => {
      closeModal('studio-modal');
      switchView('gallery');
    });
  }

  // Auth modal events
  els.authTabs.forEach((tab) => {
    tab.addEventListener('click', () => {
      state.authModal.mode = tab.dataset.authMode;
      els.authError.hidden = true;
      els.authEmail.removeAttribute('aria-invalid');
      els.authPassword.removeAttribute('aria-invalid');
      syncAuthModalMode();
    });
  });

  els.authEmail.addEventListener('input', () => {
    els.authEmail.removeAttribute('aria-invalid');
    els.authError.hidden = true;
  });

  els.authPassword.addEventListener('input', () => {
    els.authPassword.removeAttribute('aria-invalid');
    els.authError.hidden = true;
  });

  els.authPasswordToggle.addEventListener('click', () => {
    const showing = els.authPassword.type === 'text';
    els.authPassword.type = showing ? 'password' : 'text';
    els.authPasswordToggle.textContent = showing ? 'Show' : 'Hide';
    els.authPasswordToggle.setAttribute('aria-label', showing ? 'Show password' : 'Hide password');
    els.authPasswordToggle.setAttribute('aria-pressed', String(!showing));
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
  if (els.lightboxCompareBtn) {
    els.lightboxCompareBtn.addEventListener('click', () => {
      const jobId = state.lightbox.jobIds[state.lightbox.index];
      openCompareModal(jobId || null);
    });
  }
  if (els.lightboxVariationBtn) {
    els.lightboxVariationBtn.addEventListener('click', () => {
      const jobId = state.lightbox.jobIds[state.lightbox.index];
      const job = state.jobs.find((j) => j.id === jobId);
      if (job) openStudioForVariation(job);
    });
  }

  // Side-by-side comparison events
  if (els.compareSelectLeft) {
    els.compareSelectLeft.addEventListener('change', () => {
      state.compare.leftJobId = els.compareSelectLeft.value;
      renderCompareModal();
    });
  }
  if (els.compareSelectRight) {
    els.compareSelectRight.addEventListener('change', () => {
      state.compare.rightJobId = els.compareSelectRight.value;
      renderCompareModal();
    });
  }
  if (els.compareZoomOut) {
    els.compareZoomOut.addEventListener('click', () => setCompareZoom(state.compare.zoom - 0.25));
  }
  if (els.compareZoomIn) {
    els.compareZoomIn.addEventListener('click', () => setCompareZoom(state.compare.zoom + 0.25));
  }
  if (els.compareZoomRange) {
    els.compareZoomRange.addEventListener('input', () => {
      setCompareZoom(Number(els.compareZoomRange.value));
    });
  }
  if (els.compareZoomReset) {
    els.compareZoomReset.addEventListener('click', resetCompareZoom);
  }
  if (els.compareSwapBtn) {
    els.compareSwapBtn.addEventListener('click', () => {
      const prevLeft = state.compare.leftJobId;
      state.compare.leftJobId = state.compare.rightJobId;
      state.compare.rightJobId = prevLeft;
      renderCompareModal();
    });
  }
  bindCompareViewport(els.compareViewportLeft);
  bindCompareViewport(els.compareViewportRight);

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

  // Global keyboard shortcuts & modal focus trap
  document.addEventListener('keydown', (event) => {
    if (openModals.length === 0) return;
    const topModal = openModals[openModals.length - 1].id;

    if (event.key === 'Escape') {
      event.preventDefault();
      closeModal(topModal);
    } else if (event.key === 'Tab') {
      const topBackdrop = $(topModal);
      const dialog = getModalDialog(topBackdrop);
      const focusables = getModalFocusable(dialog);
      if (focusables.length === 0) {
        event.preventDefault();
        focusSafely(dialog);
        return;
      }
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      const active = document.activeElement;
      if (event.shiftKey) {
        if (active === first || !dialog.contains(active)) {
          event.preventDefault();
          focusSafely(last);
        }
      } else if (active === last || !dialog.contains(active)) {
        event.preventDefault();
        focusSafely(first);
      }
    } else if (topModal === 'lightbox-modal') {
      if (event.key === 'ArrowLeft') {
        event.preventDefault();
        stepLightbox(-1);
      } else if (event.key === 'ArrowRight') {
        event.preventDefault();
        stepLightbox(1);
      }
    } else if (topModal === 'compare-modal') {
      const targetTag = event.target instanceof HTMLElement ? event.target.tagName : '';
      if (targetTag === 'SELECT' || targetTag === 'INPUT' || targetTag === 'TEXTAREA') return;
      if (event.key === '+' || event.key === '=') {
        event.preventDefault();
        setCompareZoom(state.compare.zoom + 0.25);
      } else if (event.key === '-') {
        event.preventDefault();
        setCompareZoom(state.compare.zoom - 0.25);
      } else if (event.key === '0') {
        event.preventDefault();
        resetCompareZoom();
      } else if (state.compare.zoom > 1 && ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(event.key)) {
        event.preventDefault();
        const step = 10;
        if (event.key === 'ArrowLeft') state.compare.panX += step;
        if (event.key === 'ArrowRight') state.compare.panX -= step;
        if (event.key === 'ArrowUp') state.compare.panY += step;
        if (event.key === 'ArrowDown') state.compare.panY -= step;
        clampComparePan();
        applyCompareTransform();
      }
    }
  });

  // Refresh balance & resume polling when tab becomes visible again
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && state.user) {
      refreshBalance();
      if (state.jobs.some(isJobActive)) {
        pollActiveJobs();
      }
    }
  });

  if (syncChannel) {
    syncChannel.onmessage = (event) => {
      const msg = event?.data;
      if (!msg || typeof msg !== 'object') return;
      if (msg.type === 'coins' && state.user && state.user.email === msg.email) {
        applyUserCoins(msg.coins, { broadcast: false });
      } else if (msg.type === 'auth-changed') {
        const prevEmail = state.user?.email || null;
        loadMe({ silent: true }).then(() => {
          if ((state.user?.email || null) !== prevEmail) {
            loadTemplates();
            loadJobs({ silent: true });
          }
        });
      }
    };
  }
}

/* ------------------------------- Bootstrap -------------------------------- */

async function init() {
  let previousLocale = getLocale();
  onLocaleChange(locale => {
    const tpl = state.studio.template;
    if (tpl && !tpl.custom && els.studioPrompt.value === defaultDirection(tpl,previousLocale)) {
      state.studio.prompt = defaultDirection(tpl,locale);
      els.studioPrompt.value = state.studio.prompt;
    }
    previousLocale = locale;
    renderGallery();
    renderHistoryView();
    syncStudioControls();
    if (isModalOpen('compare-modal')) renderCompareModal();
    if (isModalOpen('lightbox-modal')) renderLightbox();
  });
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
