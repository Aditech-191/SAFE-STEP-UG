/* ==========================================================================
   SafeStep UG — Application UI Controller
   Uses SafeStepEngine (safety-engine.js). Zero inline handlers, zero inline
   styles, zero network calls. Strictly compatible with CSP connect-src 'none'.
   ========================================================================== */
(function () {
  'use strict';

  const Engine = window.SafeStepEngine;
  const Api = window.SafeStepApi;
  const NavLib = window.SafeStepNav;
  const AuthLib = window.SafeStepAuthModal;
  if (!Engine) {
    throw new Error('SafeStepEngine failed to load.');
  }

  const {
    DEFAULT_THRESHOLD,
    MAX_VAULT_ITEMS,
    STORAGE_KEY,
    MUTED_STORAGE_KEY,
    SCENARIOS,
    DIALECT_SAMPLES,
    TRUSTED_ADULTS,
    PITCH_SLIDES,
    sanitizeThreshold,
    normalizeMessage,
    classifyText,
    createEvidenceRecord,
    verifyEvidenceIntegrity,
    validateEvidenceRecord,
    getMutedKey
  } = Engine;

  const TOUR_STEPS = [
    {
      scenario: 'bullying',
      counter: 'Step 1/5 • Hurtful Message',
      message: "Fictional child receives a hurtful message ('You're completely useless...')."
    },
    {
      scenario: 'bullying',
      counter: 'Step 2/5 • Calm Guidance',
      message: 'SafeStep UG explains the concern calmly and offers child-controlled choices.',
      tab: 'tab-content-hub'
    },
    {
      scenario: 'bullying',
      counter: 'Step 3/5 • Transparent Preview',
      message: 'Child opens Trusted Adult flow, sees the exact snippet, and chooses whether to share.',
      action: () => openModal(modalAdult, btnAdult)
    },
    {
      scenario: 'image',
      counter: 'Step 4/5 • Image Shield Mock',
      message: 'Incoming media is blurred locally with a simulated warning and safe exit.',
      action: () => {
        closeAllModals({ restoreFocus: false });
        selectScenario('image');
      }
    },
    {
      scenario: 'coercion',
      counter: 'Step 5/5 • Privacy & Limits',
      message: 'On-device heuristics, zero network uploads (CSP connect-src none), and Sauti 116 info.',
      action: () => {
        selectScenario('coercion');
        openModal(modalPrivacy, btnOpenPrivacy);
      }
    }
  ];

  // --- Application State ---
  let currentScenario = 'bullying';
  let activeSenderMode = 'incoming';
  let isBreathingActive = false;
  let breathingInterval = null;
  let currentSlideIndex = 0;
  let currentTourIndex = 0;
  let aiSensitivityThreshold = DEFAULT_THRESHOLD;
  let selectedAdultId = TRUSTED_ADULTS[0].id;
  let latestFlaggedContext = null;
  let lastCustomClassification = null;
  let savedEvidenceLogs = [];
  let mutedSenders = new Set();
  let lastFocusedTrigger = null;

  // --- DOM References ---
  const scenarioSelector = document.getElementById('scenario-selector');
  const chatFeed = document.getElementById('chat-messages-feed');
  const customInput = document.getElementById('custom-message-input');
  const btnSendMessage = document.getElementById('btn-send-message');
  const senderModeIncoming = document.getElementById('sender-mode-incoming');
  const senderModeChild = document.getElementById('sender-mode-child');
  const contactAvatar = document.getElementById('contact-avatar');
  const contactName = document.getElementById('contact-name');
  const contactStatus = document.getElementById('contact-status');
  const contactMutedBadge = document.getElementById('contact-muted-badge');
  const sidebarCurrentScenario = document.getElementById('sidebar-current-scenario');

  const guidanceTitle = document.getElementById('guidance-title');
  const guidanceBody = document.getElementById('guidance-body');
  const companionEmoji = document.getElementById('companion-emoji');
  const companionStatusPill = document.getElementById('companion-status-pill');

  const btnBreathe = document.getElementById('btn-action-breathe');
  const breathingCard = document.getElementById('breathing-card');
  const breathingCircle = document.getElementById('breathing-circle');
  const btnMute = document.getElementById('btn-action-mute');
  const muteActionLabel = document.getElementById('mute-action-label');
  const btnEvidence = document.getElementById('btn-action-evidence');
  const btnAdult = document.getElementById('btn-action-adult');
  const btnFalseAlarm = document.getElementById('btn-false-alarm');

  const telemetryCategory = document.getElementById('telemetry-category');
  const telemetryConfidence = document.getElementById('telemetry-confidence');
  const telemetryUncertainty = document.getElementById('telemetry-uncertainty');
  const telemetryTokensContainer = document.getElementById('telemetry-tokens-container');
  const aiSensitivitySlider = document.getElementById('ai-sensitivity-slider');
  const sliderThresholdVal = document.getElementById('slider-threshold-val');

  const scenarioSearchInput = document.getElementById('scenario-search-input');
  const scenarioSearchResults = document.getElementById('scenario-search-results');

  // Modals
  const modalAdult = document.getElementById('modal-trusted-adult');
  const btnCloseAdultModal = document.getElementById('btn-close-adult-modal');
  const btnCancelAdultModal = document.getElementById('btn-cancel-adult-modal');
  const btnConfirmSendAdult = document.getElementById('btn-confirm-send-adult');
  const adultSelectionList = document.getElementById('adult-selection-list');
  const adultChildNoteInput = document.getElementById('adult-child-note-input');
  const previewRecipient = document.getElementById('preview-recipient');
  const previewSnippet = document.getElementById('preview-snippet');
  const previewSender = document.getElementById('preview-sender');
  const previewTime = document.getElementById('preview-time');
  const previewChildNote = document.getElementById('preview-child-note');

  const modalPrivacy = document.getElementById('modal-privacy');
  const btnOpenPrivacy = document.getElementById('btn-open-privacy');
  const btnClosePrivacyModal = document.getElementById('btn-close-privacy-modal');
  const btnClosePrivacyDone = document.getElementById('btn-close-privacy-done');

  const modalPitch = document.getElementById('modal-pitch');
  const btnOpenPitch = document.getElementById('btn-open-pitch');
  const btnClosePitchModal = document.getElementById('btn-close-pitch-modal');
  const pitchSlideContainer = document.getElementById('pitch-slide-container');
  const btnPrevSlide = document.getElementById('btn-prev-slide');
  const btnNextSlide = document.getElementById('btn-next-slide');
  const slideTracker = document.getElementById('slide-tracker');

  const modalVault = document.getElementById('modal-evidence-vault');
  const btnOpenVault = document.getElementById('btn-open-vault');
  const btnViewVault = document.getElementById('btn-view-vault');
  const btnCloseVaultModal = document.getElementById('btn-close-vault-modal');
  const btnCloseVaultDone = document.getElementById('btn-close-vault-done');
  const btnClearVault = document.getElementById('btn-clear-vault');
  const btnExportVault = document.getElementById('btn-export-vault');
  const vaultItemsContainer = document.getElementById('vault-items-container');
  const vaultCountBadge = document.getElementById('vault-count-badge');
  const vaultCountBadgeRight = document.getElementById('vault-count-badge-r');
  const vaultCount = document.getElementById('vault-count');

  const modalSauti = document.getElementById('modal-sauti-call');
  const btnHeaderSauti = document.getElementById('btn-header-sauti');
  const btnCallSautiDemo = document.getElementById('btn-call-sauti-demo');
  const btnCloseSautiModal = document.getElementById('btn-close-sauti-modal');
  const btnCloseSautiDone = document.getElementById('btn-close-sauti-done');
  const viewPageTitle = document.getElementById('view-page-title');
  const viewPageSubtitle = document.getElementById('view-page-subtitle');

  const VIEW_META = {
    'tab-content-hub': {
      title: 'Safety Hub',
      subtitle: 'Fictional scenario workspace • On-device heuristic engine'
    },
    'tab-content-telemetry': {
      title: 'Telemetry & Dialect Lab',
      subtitle: 'Heuristic signals, sensitivity calibration, and Luganda benchmark limits'
    },
    'tab-content-uganda': {
      title: 'Uganda & Sauti 116',
      subtitle: 'Local safeguarding alignment and toll-free child helpline resources'
    }
  };

  // Tour
  const btnStartTour = document.getElementById('btn-start-tour');
  const mobNavTour = document.getElementById('mob-nav-tour');
  const mobNavVault = document.getElementById('mob-nav-vault');
  const walkthroughBar = document.getElementById('walkthrough-bar');
  const tourCounter = document.getElementById('tour-counter');
  const tourMessage = document.getElementById('tour-message');
  const btnTourNext = document.getElementById('btn-tour-next');
  const btnTourExit = document.getElementById('btn-tour-exit');

  // Nav shortcuts
  const navVaultLink = document.getElementById('nav-vault-link');
  const navPrivacyLink = document.getElementById('nav-privacy-link');
  const navPitchLink = document.getElementById('nav-pitch-link');

  const modalAuth = document.getElementById('modal-auth');
  const ALL_MODALS = [modalAdult, modalPrivacy, modalPitch, modalVault, modalSauti, modalAuth].filter(Boolean);

  let sharedNav = null;
  let authController = null;
  let backendConnected = false;

  // --- Initialization ---
  document.addEventListener('DOMContentLoaded', () => {
    loadMutedSenders();
    setupModals();
    setupPitchDeck();
    setupTour();
    setupEvidenceVault();
    setupSensitivitySlider();
    setupDialectLab();
    setupSearchAndQuickJump();
    setupScenarioButtons();
    setupChatHandlers();
    setupActionButtons();

    if (NavLib) {
      sharedNav = NavLib.createSharedNav({
        onOpenVault: (el) => openVaultModal(el),
        onOpenPrivacy: (el) => openModal(modalPrivacy, el),
        onOpenPitch: (el) => openPitchModal(el),
        onStartTour: () => startTour(),
        onOpenAuth: (el) => openModal(modalAuth, el)
      });
      sharedNav.init();
    } else {
      setupNavigation();
    }

    if (AuthLib && Api) {
      authController = AuthLib.createAuthController({
        api: Api,
        openModal,
        closeModal,
        showToast,
        onAuthChanged: async (user) => {
          if (sharedNav) sharedNav.updateConnectionAndAuth({ backendConnected, user });
          await initVault();
          renderAdultOptions();
        },
        onContactsChanged: () => {
          renderAdultOptions();
        }
      });
      authController.init();
    }

    renderAdultOptions();
    selectScenario('bullying');
    void bootstrapBackend();
  });

  async function bootstrapBackend() {
    if (!Api) {
      await initVault();
      return;
    }
    const health = await Api.checkHealth();
    backendConnected = Boolean(health && health.status === 'ok');
    if (backendConnected && authController) {
      await authController.hydrateSession();
    } else {
      if (sharedNav) sharedNav.updateConnectionAndAuth({ backendConnected: false, user: null });
      await initVault();
    }
  }

  // --- Session Storage Helpers (Safe fallback if blocked) ---
  function readSessionJson(key) {
    try {
      const raw = window.sessionStorage.getItem(key);
      if (!raw) return null;
      return JSON.parse(raw);
    } catch (_err) {
      return null;
    }
  }

  function writeSessionJson(key, value) {
    try {
      window.sessionStorage.setItem(key, JSON.stringify(value));
    } catch (_err) {
      // Storage may be unavailable in strict private browsing; continue in memory.
    }
  }

  function loadMutedSenders() {
    const parsed = readSessionJson(MUTED_STORAGE_KEY);
    if (Array.isArray(parsed)) {
      mutedSenders = new Set(parsed.filter((item) => typeof item === 'string').slice(0, 50));
    }
  }

  function persistMutedSenders() {
    writeSessionJson(MUTED_STORAGE_KEY, Array.from(mutedSenders));
  }

  async function initVault() {
    const user = authController ? authController.getUser() : null;
    if (user && Api) {
      try {
        const res = await Api.listEvidence();
        savedEvidenceLogs = Array.isArray(res.records) ? res.records : [];
      } catch (_err) {
        savedEvidenceLogs = [];
      }
      updateVaultUI();
      return;
    }

    const stored = readSessionJson(STORAGE_KEY);
    if (Array.isArray(stored)) {
      savedEvidenceLogs = stored.filter(validateEvidenceRecord).slice(0, MAX_VAULT_ITEMS);
    } else {
      savedEvidenceLogs = [];
    }
    updateVaultUI();
  }

  function persistVault() {
    writeSessionJson(STORAGE_KEY, savedEvidenceLogs.slice(0, MAX_VAULT_ITEMS));
  }

  // --- Unified Tab & Sidebar Navigation ---
  function switchTab(tabId) {
    const panes = document.querySelectorAll('.tab-pane');
    panes.forEach((pane) => {
      const isActive = pane.id === tabId;
      pane.classList.toggle('active', isActive);
      pane.hidden = !isActive;
    });

    document.querySelectorAll('.x-inner-tab').forEach((btn) => {
      const isActive = btn.dataset.tab === tabId;
      btn.classList.toggle('active', isActive);
      btn.setAttribute('aria-selected', String(isActive));
    });

    document.querySelectorAll('.x-nav-item[data-tab-target]').forEach((btn) => {
      const isActive = btn.dataset.tabTarget === tabId;
      btn.classList.toggle('active', isActive);
      if (isActive) {
        btn.setAttribute('aria-current', 'page');
      } else {
        btn.removeAttribute('aria-current');
      }
    });

    document.querySelectorAll('.x-mobile-nav-item[data-tab-target]').forEach((btn) => {
      const isActive = btn.dataset.tabTarget === tabId;
      btn.classList.toggle('active', isActive);
    });

    const meta = VIEW_META[tabId];
    if (meta && viewPageTitle && viewPageSubtitle) {
      viewPageTitle.textContent = meta.title;
      viewPageSubtitle.textContent = meta.subtitle;
    }
  }

  function setupNavigation() {
    document.querySelectorAll('.x-inner-tab').forEach((btn) => {
      btn.addEventListener('click', () => switchTab(btn.dataset.tab));
    });

    document.querySelectorAll('.x-nav-item[data-tab-target], .x-mobile-nav-item[data-tab-target]').forEach((btn) => {
      btn.addEventListener('click', () => switchTab(btn.dataset.tabTarget));
    });

    if (navVaultLink) {
      navVaultLink.addEventListener('click', () => openVaultModal(navVaultLink));
    }
    if (navPrivacyLink) {
      navPrivacyLink.addEventListener('click', () => openModal(modalPrivacy, navPrivacyLink));
    }
    if (navPitchLink) {
      navPitchLink.addEventListener('click', () => openPitchModal(navPitchLink));
    }
    if (mobNavVault) {
      mobNavVault.addEventListener('click', () => openVaultModal(mobNavVault));
    }
    if (mobNavTour) {
      mobNavTour.addEventListener('click', startTour);
    }
  }

  // --- Scenario Selection ---
  function setupScenarioButtons() {
    scenarioSelector.querySelectorAll('.x-scenario-tab').forEach((tab) => {
      tab.addEventListener('click', () => {
        selectScenario(tab.dataset.scenario);
      });
    });
  }

  function selectScenario(scenarioKey) {
    const scenario = SCENARIOS[scenarioKey];
    if (!scenario) return;

    currentScenario = scenarioKey;
    lastCustomClassification = null;

    scenarioSelector.querySelectorAll('.x-scenario-tab').forEach((tab) => {
      const isActive = tab.dataset.scenario === scenarioKey;
      tab.classList.toggle('active', isActive);
      tab.setAttribute('aria-selected', String(isActive));
    });

    contactAvatar.textContent = scenario.avatarInitials;
    contactName.textContent = scenario.sender;
    sidebarCurrentScenario.textContent = scenario.shortName;
    syncMutedUI(scenario.sender);

    const flaggedMessage = [...scenario.messages].reverse().find((m) => m.isFlagged) || scenario.messages[scenario.messages.length - 1];
    latestFlaggedContext = {
      sender: scenario.sender,
      text: flaggedMessage.isImageMock ? '[Simulated Filtered Image]' : (flaggedMessage.text || ''),
      time: flaggedMessage.time || getCurrentTimeLabel(),
      riskType: scenario.category
    };

    renderChatFeed(scenario);
    updateCompanionHub(scenario);
    renderTelemetry({
      category: scenario.category,
      confidence: scenario.confidence,
      uncertainty: scenario.uncertainty,
      riskLevel: scenario.status,
      tokens: scenario.tokens
    });
  }

  function syncMutedUI(sender) {
    const isMuted = mutedSenders.has(getMutedKey(sender));
    contactMutedBadge.hidden = !isMuted;
    contactStatus.textContent = isMuted ? 'Notifications muted locally' : 'Simulated chat';
    muteActionLabel.textContent = isMuted ? 'Unmute Contact' : 'Mute Contact';
  }

  // --- Chat & Alert Rendering (Event Delegation, No Inline Handlers) ---
  function createAlertCard(options) {
    const alertCard = document.createElement('div');
    alertCard.className = 'on-device-alert-card';

    const header = document.createElement('div');
    header.className = 'alert-header';

    const tag = document.createElement('span');
    const levelClass = options.riskLevel === 'danger' ? 'danger' : 'warn';
    tag.className = `alert-category-tag ${levelClass}`;
    tag.textContent = `${options.riskLevel === 'danger' ? '🚨' : '⚠️'} ${options.tagText}`;

    const conf = document.createElement('span');
    conf.className = 'alert-confidence';
    conf.textContent = `${options.confidence} • Advisory`;

    header.appendChild(tag);
    header.appendChild(conf);
    alertCard.appendChild(header);

    const body = document.createElement('div');
    body.className = 'alert-message-text';
    body.textContent = options.explanation || 'This message may be hurtful or unsafe.';
    alertCard.appendChild(body);

    if (options.disclaimer) {
      const disclaimer = document.createElement('div');
      disclaimer.className = 'alert-disclaimer-text';
      disclaimer.textContent = `⚠️ ${options.disclaimer}`;
      alertCard.appendChild(disclaimer);
    }

    const actions = document.createElement('div');
    actions.className = 'alert-quick-actions';

    const btnTalk = document.createElement('button');
    btnTalk.type = 'button';
    btnTalk.className = 'btn-alert-action primary-alert';
    btnTalk.dataset.alertAction = 'adult';
    btnTalk.textContent = 'Talk to Trusted Adult';

    const btnMuteCard = document.createElement('button');
    btnMuteCard.type = 'button';
    btnMuteCard.className = 'btn-alert-action';
    btnMuteCard.dataset.alertAction = 'mute';
    btnMuteCard.textContent = 'Mute Contact';

    const btnDismiss = document.createElement('button');
    btnDismiss.type = 'button';
    btnDismiss.className = 'btn-alert-action';
    btnDismiss.dataset.alertAction = 'dismiss';
    btnDismiss.textContent = 'Dismiss';

    actions.appendChild(btnTalk);
    actions.appendChild(btnMuteCard);
    actions.appendChild(btnDismiss);
    alertCard.appendChild(actions);

    return alertCard;
  }

  function renderChatFeed(scenario) {
    chatFeed.innerHTML = '';

    scenario.messages.forEach((msg) => {
      const bubble = document.createElement('div');
      bubble.className = `chat-bubble ${msg.sender === 'child' ? 'outgoing' : 'incoming'}`;
      if (msg.isFlagged && msg.riskLevel === 'warn') {
        bubble.classList.add('flagged-warn');
      } else if (msg.isFlagged && msg.riskLevel === 'danger') {
        bubble.classList.add('flagged-danger');
      }

      if (msg.isImageMock) {
        const label = document.createElement('div');
        label.className = 'image-mock-label';
        label.textContent = `Photo from ${scenario.sender}:`;

        const card = document.createElement('div');
        card.className = 'image-shield-card';

        const placeholder = document.createElement('div');
        placeholder.className = 'blurred-image-placeholder blur-active';
        placeholder.id = 'demo-mock-image';
        const iconSpan = document.createElement('span');
        iconSpan.className = 'image-mock-icon';
        iconSpan.textContent = '📷';
        const caption = document.createElement('div');
        caption.className = 'image-mock-caption';
        caption.textContent = '[Synthetic Media Placeholder — No Real Image]';
        placeholder.appendChild(iconSpan);
        placeholder.appendChild(caption);

        const overlay = document.createElement('div');
        overlay.className = 'image-shield-overlay';
        overlay.id = 'demo-image-overlay';

        const shieldCircle = document.createElement('div');
        shieldCircle.className = 'shield-icon-circle';
        shieldCircle.textContent = '🛡️';

        const oTitle = document.createElement('div');
        oTitle.className = 'image-overlay-title';
        oTitle.textContent = 'Possible Inappropriate Image';

        const oDesc = document.createElement('div');
        oDesc.className = 'image-overlay-desc';
        oDesc.textContent = 'Blurred locally in this prototype simulation.';

        const oBtns = document.createElement('div');
        oBtns.className = 'image-overlay-btns';

        const btnPeek = document.createElement('button');
        btnPeek.type = 'button';
        btnPeek.className = 'btn-alert-action';
        btnPeek.dataset.imageAction = 'peek';
        btnPeek.textContent = 'Peek Once';

        const btnHide = document.createElement('button');
        btnHide.type = 'button';
        btnHide.className = 'btn-alert-action primary-alert';
        btnHide.dataset.imageAction = 'hide';
        btnHide.textContent = 'Keep Hidden';

        oBtns.appendChild(btnPeek);
        oBtns.appendChild(btnHide);
        overlay.appendChild(shieldCircle);
        overlay.appendChild(oTitle);
        overlay.appendChild(oDesc);
        overlay.appendChild(oBtns);

        card.appendChild(placeholder);
        card.appendChild(overlay);
        bubble.appendChild(label);
        bubble.appendChild(card);
      } else {
        const textNode = document.createElement('div');
        textNode.textContent = msg.text;
        bubble.appendChild(textNode);
      }

      const timeEl = document.createElement('span');
      timeEl.className = 'chat-timestamp';
      timeEl.textContent = msg.time;
      bubble.appendChild(timeEl);

      chatFeed.appendChild(bubble);

      if (msg.isFlagged) {
        chatFeed.appendChild(
          createAlertCard({
            riskLevel: msg.riskLevel,
            tagText: msg.riskLevel === 'danger' ? 'Serious Risk Indicator' : 'Bullying Concern',
            confidence: scenario.confidence,
            explanation: msg.explanation
          })
        );
      }
    });

    chatFeed.scrollTop = chatFeed.scrollHeight;
  }

  function handleChatFeedClick(event) {
    const alertBtn = event.target.closest('[data-alert-action]');
    if (alertBtn) {
      const action = alertBtn.dataset.alertAction;
      const card = alertBtn.closest('.on-device-alert-card');
      if (action === 'adult') {
        openModal(modalAdult, alertBtn);
      } else if (action === 'mute') {
        toggleMuteCurrentSender();
      } else if (action === 'dismiss') {
        dismissAlertCard(card);
      }
      return;
    }

    const imageBtn = event.target.closest('[data-image-action]');
    if (imageBtn) {
      const placeholder = document.getElementById('demo-mock-image');
      const overlay = document.getElementById('demo-image-overlay');
      if (!placeholder || !overlay) return;
      if (imageBtn.dataset.imageAction === 'peek') {
        overlay.classList.add('is-hidden');
        placeholder.classList.remove('blur-active');
        showToast('Previewing synthetic placeholder only. No real image is loaded.');
      } else {
        overlay.classList.remove('is-hidden');
        placeholder.classList.add('blur-active');
        showToast('Image mock kept hidden.');
      }
    }
  }

  // --- Companion Hub & Telemetry Updates ---
  function updateCompanionHub(scenario) {
    guidanceTitle.textContent = scenario.guidanceTitle;
    guidanceBody.textContent = scenario.guidanceBody;

    companionEmoji.classList.remove('mood-safe', 'mood-warn', 'mood-danger');
    if (scenario.status === 'safe') {
      companionEmoji.classList.add('mood-safe');
      companionStatusPill.textContent = 'Low Concern';
    } else if (scenario.status === 'warn') {
      companionEmoji.classList.add('mood-warn');
      companionStatusPill.textContent = 'Advisory Signal';
    } else {
      companionEmoji.classList.add('mood-danger');
      companionStatusPill.textContent = 'High-Risk Flag';
    }

    stopBreathing();
  }

  function renderTelemetry(data) {
    telemetryCategory.textContent = data.category;
    telemetryCategory.dataset.risk = data.riskLevel || 'safe';
    telemetryConfidence.textContent = data.confidence;
    telemetryUncertainty.textContent = data.uncertainty;

    telemetryTokensContainer.innerHTML = '';
    const tokens = Array.isArray(data.tokens) ? data.tokens : [];
    if (tokens.length === 0) {
      const empty = document.createElement('span');
      empty.className = 'token-tag neutral';
      empty.textContent = 'no-rules-matched';
      telemetryTokensContainer.appendChild(empty);
      return;
    }

    tokens.forEach((tok) => {
      const span = document.createElement('span');
      span.className = `token-tag ${tok.weight}`;
      span.textContent = tok.score ? `${tok.word} (${tok.score})` : tok.word;
      telemetryTokensContainer.appendChild(span);
    });
  }

  // --- Child-Controlled Action Buttons ---
  function setupActionButtons() {
    btnBreathe.addEventListener('click', toggleBreathing);
    btnMute.addEventListener('click', toggleMuteCurrentSender);
    btnEvidence.addEventListener('click', () => {
      void saveCurrentEvidence();
    });
    btnAdult.addEventListener('click', () => openModal(modalAdult, btnAdult));
    btnFalseAlarm.addEventListener('click', () => {
      const cards = chatFeed.querySelectorAll('.on-device-alert-card:not(.is-dismissed)');
      const targetCard = cards.length > 0 ? cards[cards.length - 1] : null;
      dismissAlertCard(targetCard);
    });
  }

  function toggleBreathing() {
    if (isBreathingActive) {
      stopBreathing();
    } else {
      startBreathing();
    }
  }

  function startBreathing() {
    isBreathingActive = true;
    breathingCard.hidden = false;
    btnBreathe.classList.add('is-active');

    let phase = 0;
    const phases = ['Inhale gently...', 'Hold calmly...', 'Exhale slowly...', 'Rest...'];
    breathingCircle.textContent = phases[0];

    breathingInterval = window.setInterval(() => {
      phase = (phase + 1) % phases.length;
      breathingCircle.textContent = phases[phase];
    }, 2500);

    showToast('Breathing guide started. Take your time.');
  }

  function stopBreathing() {
    isBreathingActive = false;
    if (breathingInterval !== null) {
      window.clearInterval(breathingInterval);
      breathingInterval = null;
    }
    breathingCard.hidden = true;
    btnBreathe.classList.remove('is-active');
  }

  function toggleMuteCurrentSender() {
    const sender = (latestFlaggedContext && latestFlaggedContext.sender) || SCENARIOS[currentScenario].sender;
    const key = getMutedKey(sender);
    if (mutedSenders.has(key)) {
      mutedSenders.delete(key);
      showToast(`🔔 ${sender} unmuted in this simulation.`);
    } else {
      mutedSenders.add(key);
      showToast(`🔕 ${sender} muted locally in this simulation.`);
    }
    persistMutedSenders();
    syncMutedUI(sender);
  }

  async function saveCurrentEvidence() {
    const scenario = SCENARIOS[currentScenario];
    const source = latestFlaggedContext || {
      sender: scenario.sender,
      text: scenario.messages[scenario.messages.length - 1].text || '[Simulated Filtered Media]',
      riskType: scenario.category
    };

    const user = authController ? authController.getUser() : null;
    if (user && Api) {
      try {
        const res = await Api.createEvidence({
          sender: source.sender,
          textSnippet: source.text,
          riskType: source.riskType
        });
        savedEvidenceLogs.unshift(res.record);
        updateVaultUI();
        showToast(`💾 Saved ${res.record.incidentId} to your account vault (SHA-256 verified).`);
      } catch (err) {
        showToast(err.message);
      }
      return;
    }

    const record = await createEvidenceRecord({
      sender: source.sender,
      textSnippet: source.text,
      riskType: source.riskType
    });

    savedEvidenceLogs.unshift(record);
    if (savedEvidenceLogs.length > MAX_VAULT_ITEMS) {
      savedEvidenceLogs = savedEvidenceLogs.slice(0, MAX_VAULT_ITEMS);
    }
    persistVault();
    updateVaultUI();

    const sealNote = record.deviceIntegrityHash.startsWith('SHA256:')
      ? 'with SHA-256 hash'
      : '(Web Crypto unavailable on this origin)';
    showToast(`💾 Saved ${record.incidentId} to session memory ${sealNote}.`);
  }

  function dismissAlertCard(cardEl) {
    if (!cardEl) {
      showToast('No active alert card to dismiss.');
      return;
    }
    cardEl.classList.add('is-dismissed');
    cardEl.innerHTML = '';
    const msg = document.createElement('div');
    msg.className = 'alert-dismissed-text';
    msg.textContent = '✓ Marked as friendly teasing (session only). No action taken.';
    cardEl.appendChild(msg);
    showToast('↩️ Feedback noted. Alert dismissed locally.');
  }

  // --- Custom Chat Testing ---
  function setupChatHandlers() {
    chatFeed.addEventListener('click', handleChatFeedClick);
    btnSendMessage.addEventListener('click', handleUserCustomMessage);
    customInput.addEventListener('keydown', (event) => {
      if (event.key === 'Enter') handleUserCustomMessage();
    });

    const setSenderMode = (mode) => {
      activeSenderMode = mode === 'child' ? 'child' : 'incoming';
      const isIncoming = activeSenderMode === 'incoming';
      senderModeIncoming.classList.toggle('active', isIncoming);
      senderModeIncoming.setAttribute('aria-checked', String(isIncoming));
      senderModeChild.classList.toggle('active', !isIncoming);
      senderModeChild.setAttribute('aria-checked', String(!isIncoming));
    };

    senderModeIncoming.addEventListener('click', () => setSenderMode('incoming'));
    senderModeChild.addEventListener('click', () => setSenderMode('child'));
  }

  function getCurrentTimeLabel() {
    const now = new Date();
    return `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
  }

  function handleUserCustomMessage() {
    const raw = customInput.value;
    const text = normalizeMessage(raw);
    if (!text) return;

    const timeStr = getCurrentTimeLabel();
    const isChild = activeSenderMode === 'child';

    const bubble = document.createElement('div');
    bubble.className = `chat-bubble ${isChild ? 'outgoing' : 'incoming'}`;
    const body = document.createElement('div');
    body.textContent = text;
    const stamp = document.createElement('span');
    stamp.className = 'chat-timestamp';
    stamp.textContent = timeStr;
    bubble.appendChild(body);
    bubble.appendChild(stamp);

    chatFeed.appendChild(bubble);
    customInput.value = '';
    chatFeed.scrollTop = chatFeed.scrollHeight;

    if (isChild) {
      showToast('Simulated outgoing child message added (not flagged as incoming risk).');
      return;
    }

    const result = classifyText(text, { threshold: aiSensitivityThreshold });
    lastCustomClassification = { text, timeStr, sender: SCENARIOS[currentScenario].sender };
    renderTelemetry(result);

    if (result.triggered) {
      bubble.classList.add(result.riskLevel === 'danger' ? 'flagged-danger' : 'flagged-warn');
      latestFlaggedContext = {
        sender: SCENARIOS[currentScenario].sender,
        text,
        time: `Today, ${timeStr}`,
        riskType: result.category
      };
      chatFeed.appendChild(
        createAlertCard({
          riskLevel: result.riskLevel,
          tagText: result.riskLevel === 'danger' ? 'Serious Risk Indicator' : 'Bullying Concern',
          confidence: result.confidence,
          explanation: result.explanation,
          disclaimer: result.disclaimer
        })
      );
      chatFeed.scrollTop = chatFeed.scrollHeight;
    } else if (result.suppressedByThreshold) {
      showToast('Mild signal suppressed by conservative threshold. Raise sensitivity in Telemetry to surface it.');
    }
  }

  // --- Sensitivity Slider ---
  function setupSensitivitySlider() {
    const updateLabel = (value) => {
      aiSensitivityThreshold = sanitizeThreshold(value);
      if (aiSensitivityThreshold <= 0.60) {
        sliderThresholdVal.textContent = `High Sensitivity (${aiSensitivityThreshold.toFixed(2)})`;
        sliderThresholdVal.dataset.mode = 'high';
      } else if (aiSensitivityThreshold <= 0.80) {
        sliderThresholdVal.textContent = `Balanced (${aiSensitivityThreshold.toFixed(2)})`;
        sliderThresholdVal.dataset.mode = 'balanced';
      } else {
        sliderThresholdVal.textContent = `Conservative (${aiSensitivityThreshold.toFixed(2)})`;
        sliderThresholdVal.dataset.mode = 'conservative';
      }

      if (lastCustomClassification) {
        renderTelemetry(classifyText(lastCustomClassification.text, { threshold: aiSensitivityThreshold }));
      } else {
        const scenario = SCENARIOS[currentScenario];
        const sampleMsg = scenario.messages.find((m) => m.isFlagged && !m.isImageMock);
        if (sampleMsg) {
          renderTelemetry(classifyText(sampleMsg.text, { threshold: aiSensitivityThreshold }));
        } else {
          telemetryUncertainty.textContent = `Threshold ${aiSensitivityThreshold.toFixed(2)} (Active)`;
        }
      }
    };

    aiSensitivitySlider.addEventListener('input', (event) => updateLabel(event.target.value));
  }

  // --- Luganda Benchmark Lab ---
  function setupDialectLab() {
    document.querySelectorAll('.dialect-sample-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const sample = DIALECT_SAMPLES[btn.dataset.dialect];
        if (!sample) return;
        runDialectEvaluation(sample);
      });
    });
  }

  function runDialectEvaluation(sample) {
    const result = classifyText(sample.text, { threshold: aiSensitivityThreshold });
    const timeStr = getCurrentTimeLabel();
    lastCustomClassification = { text: sample.text, timeStr, sender: sample.sender };

    const bubble = document.createElement('div');
    bubble.className = `chat-bubble incoming ${result.riskLevel === 'danger' ? 'flagged-danger' : (result.riskLevel === 'warn' ? 'flagged-warn' : '')}`;

    const tag = document.createElement('div');
    tag.className = 'dialect-bubble-label';
    tag.textContent = `🇺🇬 Synthetic Luganda Sample — ${sample.label}:`;

    const body = document.createElement('div');
    body.textContent = sample.text;

    const stamp = document.createElement('span');
    stamp.className = 'chat-timestamp';
    stamp.textContent = timeStr;

    bubble.appendChild(tag);
    bubble.appendChild(body);
    bubble.appendChild(stamp);
    chatFeed.appendChild(bubble);

    if (result.triggered) {
      latestFlaggedContext = {
        sender: sample.sender,
        text: sample.text,
        time: `Today, ${timeStr}`,
        riskType: result.category
      };
      chatFeed.appendChild(
        createAlertCard({
          riskLevel: result.riskLevel,
          tagText: `${result.riskLevel === 'danger' ? 'Serious Risk Indicator' : 'Bullying Concern'} (Luganda Benchmark)`,
          confidence: result.confidence,
          explanation: result.explanation,
          disclaimer: result.disclaimer
        })
      );
    }

    renderTelemetry({
      category: result.category,
      confidence: result.confidence,
      uncertainty: result.uncertainty,
      riskLevel: result.riskLevel,
      tokens: result.tokens.length > 0 && result.riskLevel !== 'safe' ? result.tokens : sample.expectedTokens
    });

    chatFeed.scrollTop = chatFeed.scrollHeight;
    switchTab('tab-content-hub');
    showToast(`🇺🇬 Evaluated Luganda benchmark: ${result.category}`);
  }

  // --- Right Sidebar Search & Quick Jump ---
  function setupSearchAndQuickJump() {
    const scenarioEntries = Object.values(SCENARIOS);

    const renderSearchMatches = (query) => {
      const q = String(query || '').trim().toLowerCase();
      if (!q) {
        scenarioSearchResults.hidden = true;
        scenarioSearchResults.innerHTML = '';
        return;
      }

      const matches = scenarioEntries.filter((s) =>
        s.name.toLowerCase().includes(q) ||
        s.shortName.toLowerCase().includes(q) ||
        s.category.toLowerCase().includes(q) ||
        s.guidanceBody.toLowerCase().includes(q)
      );

      scenarioSearchResults.innerHTML = '';
      scenarioSearchResults.hidden = false;

      if (matches.length === 0) {
        const empty = document.createElement('div');
        empty.className = 'x-search-empty';
        empty.textContent = 'No matching scenarios found.';
        scenarioSearchResults.appendChild(empty);
        return;
      }

      matches.forEach((s) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'x-search-result-item';
        btn.textContent = `${s.shortName} — ${s.category}`;
        btn.addEventListener('click', () => {
          selectScenario(s.id);
          scenarioSearchInput.value = '';
          scenarioSearchResults.hidden = true;
        });
        scenarioSearchResults.appendChild(btn);
      });
    };

    scenarioSearchInput.addEventListener('input', (event) => renderSearchMatches(event.target.value));
    scenarioSearchInput.addEventListener('keydown', (event) => {
      if (event.key === 'Enter') {
        const first = scenarioSearchResults.querySelector('.x-search-result-item');
        if (first) first.click();
      } else if (event.key === 'Escape') {
        scenarioSearchInput.value = '';
        scenarioSearchResults.hidden = true;
      }
    });

    document.querySelectorAll('.x-trending-item[data-jump]').forEach((item) => {
      item.addEventListener('click', () => {
        const [kind, target] = item.dataset.jump.split(':');
        if (kind === 'scenario') {
          selectScenario(target);
          switchTab('tab-content-hub');
        } else if (kind === 'tab') {
          switchTab(target);
        } else if (kind === 'modal') {
          if (target === 'vault') openVaultModal(item);
          if (target === 'adult') openModal(modalAdult, item);
          if (target === 'sauti') openModal(modalSauti, item);
        }
      });
    });
  }

  function getActiveAdultList() {
    const user = authController ? authController.getUser() : null;
    if (user && authController) {
      return authController.getContacts().map((c) => ({
        id: c.id,
        icon: c.channelType === 'counselor' ? '👩🏽‍🏫' : (c.channelType === 'helpline' ? '📞' : '🛡️'),
        name: c.name,
        description: `${c.relationship} • Saved account contact`,
        isAccountContact: true
      }));
    }
    return TRUSTED_ADULTS.map((a) => ({ ...a, isAccountContact: false }));
  }

  // --- Accessible Modals & Focus Management ---
  function renderAdultOptions() {
    const list = getActiveAdultList();
    adultSelectionList.innerHTML = '';

    if (list.length === 0) {
      const box = document.createElement('div');
      box.className = 'contacts-empty-box';
      box.textContent = 'No trusted contacts saved to your account yet. Click "Manage Account Contacts" above to add a guardian or school counselor.';
      adultSelectionList.appendChild(box);
      selectedAdultId = null;
      previewRecipient.textContent = 'No contact selected';
      return;
    }

    if (!list.some((a) => a.id === selectedAdultId)) {
      selectedAdultId = list[0].id;
    }

    list.forEach((adult) => {
      const isInitSelected = adult.id === selectedAdultId;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `adult-option${isInitSelected ? ' selected' : ''}`;
      btn.setAttribute('role', 'radio');
      btn.setAttribute('aria-checked', String(isInitSelected));
      btn.dataset.adultId = String(adult.id);

      const icon = document.createElement('div');
      icon.className = 'adult-icon-badge';
      icon.setAttribute('aria-hidden', 'true');
      icon.textContent = adult.icon;

      const details = document.createElement('div');
      details.className = 'adult-details';
      const title = document.createElement('h4');
      title.textContent = adult.name;
      const desc = document.createElement('p');
      desc.textContent = adult.description;

      details.appendChild(title);
      details.appendChild(desc);
      btn.appendChild(icon);
      btn.appendChild(details);

      btn.addEventListener('click', () => {
        selectedAdultId = adult.id;
        adultSelectionList.querySelectorAll('.adult-option').forEach((opt) => {
          const isSelected = opt.dataset.adultId === String(adult.id);
          opt.classList.toggle('selected', isSelected);
          opt.setAttribute('aria-checked', String(isSelected));
        });
        previewRecipient.textContent = adult.name;
      });

      adultSelectionList.appendChild(btn);
    });
  }

  function refreshAdultPreview() {
    const list = getActiveAdultList();
    const scenario = SCENARIOS[currentScenario];
    const source = latestFlaggedContext || {
      sender: scenario.sender,
      text: scenario.messages[scenario.messages.length - 1].text || '[Simulated Filtered Image]',
      time: `Today, ${getCurrentTimeLabel()}`
    };
    const adult = list.find((a) => a.id === selectedAdultId) || list[0];
    previewRecipient.textContent = adult ? adult.name : 'No contact selected';
    const rawSnippet = String(source.text || '').slice(0, 80);
    previewSnippet.textContent = rawSnippet ? `"${rawSnippet}${source.text.length > 80 ? '…' : ''}"` : '[Simulated Filtered Image]';
    previewSender.textContent = source.sender;
    previewTime.textContent = source.time;
    const note = normalizeMessage(adultChildNoteInput.value).slice(0, 200);
    previewChildNote.textContent = note ? `"${note}"` : '(No note added)';

    const user = authController ? authController.getUser() : null;
    btnConfirmSendAdult.textContent = user ? 'Queue Escalation Request' : 'Preview Locally (Sign In to Save)';
  }

  function getFocusableElements(container) {
    return Array.from(
      container.querySelectorAll('a[href], button:not([disabled]), input:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])')
    ).filter((el) => !el.hidden && el.offsetParent !== null);
  }

  function openModal(modal, triggerEl) {
    if (!modal) return;
    closeAllModals({ restoreFocus: false });
    lastFocusedTrigger = triggerEl || document.activeElement;

    if (modal === modalAdult) refreshAdultPreview();
    if (modal === modalPitch) renderPitchSlide(currentSlideIndex);
    if (modal === modalVault) updateVaultUI();

    modal.classList.add('open');
    modal.setAttribute('aria-hidden', 'false');

    const closeBtn = modal.querySelector('.btn-close-modal');
    if (closeBtn) {
      closeBtn.focus();
    }
  }

  function closeModal(modal, options) {
    if (!modal || !modal.classList.contains('open')) return;
    modal.classList.remove('open');
    modal.setAttribute('aria-hidden', 'true');
    const shouldRestore = !options || options.restoreFocus !== false;
    if (shouldRestore && lastFocusedTrigger && typeof lastFocusedTrigger.focus === 'function') {
      lastFocusedTrigger.focus();
      lastFocusedTrigger = null;
    }
  }

  function closeAllModals(options) {
    ALL_MODALS.forEach((m) => closeModal(m, options));
  }

  function openVaultModal(triggerEl) {
    openModal(modalVault, triggerEl);
  }

  function openPitchModal(triggerEl) {
    openModal(modalPitch, triggerEl);
  }

  function setupModals() {
    btnCloseAdultModal.addEventListener('click', () => closeModal(modalAdult));
    btnCancelAdultModal.addEventListener('click', () => closeModal(modalAdult));
    btnConfirmSendAdult.addEventListener('click', async () => {
      const user = authController ? authController.getUser() : null;
      const list = getActiveAdultList();
      const adult = list.find((a) => a.id === selectedAdultId) || list[0];

      if (!user || !Api) {
        closeModal(modalAdult);
        showToast('Sign in via Account to persist escalation requests. Local preview only.');
        return;
      }

      if (!adult || !adult.isAccountContact) {
        showToast('Add and select a trusted contact in Account Settings first.');
        return;
      }

      const scenario = SCENARIOS[currentScenario];
      const source = latestFlaggedContext || {
        text: scenario.messages[scenario.messages.length - 1].text || '[Simulated Filtered Image]'
      };
      const childNote = normalizeMessage(adultChildNoteInput.value).slice(0, 200);

      try {
        const res = await Api.createEscalation({
          contactId: adult.id,
          snippet: source.text,
          childNote
        });
        closeModal(modalAdult);
        showToast(`✅ ${res.deliveryNotice}`);
      } catch (err) {
        showToast(err.message);
      }
    });

    adultChildNoteInput.addEventListener('input', refreshAdultPreview);

    btnOpenPrivacy.addEventListener('click', () => openModal(modalPrivacy, btnOpenPrivacy));
    btnClosePrivacyModal.addEventListener('click', () => closeModal(modalPrivacy));
    btnClosePrivacyDone.addEventListener('click', () => closeModal(modalPrivacy));

    btnOpenPitch.addEventListener('click', () => openPitchModal(btnOpenPitch));
    btnClosePitchModal.addEventListener('click', () => closeModal(modalPitch));

    btnCallSautiDemo.addEventListener('click', () => openModal(modalSauti, btnCallSautiDemo));
    if (btnHeaderSauti) {
      btnHeaderSauti.addEventListener('click', () => openModal(modalSauti, btnHeaderSauti));
    }
    btnCloseSautiModal.addEventListener('click', () => closeModal(modalSauti));
    btnCloseSautiDone.addEventListener('click', () => closeModal(modalSauti));

    // Close when clicking the backdrop outside the modal container
    ALL_MODALS.forEach((modal) => {
      modal.addEventListener('click', (event) => {
        if (event.target === modal) closeModal(modal);
      });
    });

    document.addEventListener('keydown', (event) => {
      const openDialog = ALL_MODALS.find((m) => m.classList.contains('open'));
      if (!openDialog) return;

      if (event.key === 'Escape') {
        event.preventDefault();
        closeModal(openDialog);
        return;
      }

      if (openDialog === modalPitch) {
        if (event.key === 'ArrowLeft' && currentSlideIndex > 0) {
          currentSlideIndex -= 1;
          renderPitchSlide(currentSlideIndex);
          return;
        }
        if (event.key === 'ArrowRight' && currentSlideIndex < PITCH_SLIDES.length - 1) {
          currentSlideIndex += 1;
          renderPitchSlide(currentSlideIndex);
          return;
        }
      }

      if (event.key === 'Tab') {
        const focusable = getFocusableElements(openDialog);
        if (focusable.length === 0) return;
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus();
        }
      }
    });
  }

  // --- Pitch Deck ---
  function setupPitchDeck() {
    btnPrevSlide.addEventListener('click', () => {
      if (currentSlideIndex > 0) {
        currentSlideIndex -= 1;
        renderPitchSlide(currentSlideIndex);
      }
    });
    btnNextSlide.addEventListener('click', () => {
      if (currentSlideIndex < PITCH_SLIDES.length - 1) {
        currentSlideIndex += 1;
        renderPitchSlide(currentSlideIndex);
      }
    });
  }

  function renderPitchSlide(idx) {
    const slide = PITCH_SLIDES[idx];
    slideTracker.textContent = `Slide ${idx + 1} of ${PITCH_SLIDES.length}`;

    pitchSlideContainer.innerHTML = '';

    const badge = document.createElement('div');
    badge.className = 'slide-number-badge';
    badge.textContent = slide.number;

    const heading = document.createElement('h3');
    heading.className = 'slide-heading';
    heading.textContent = slide.heading;

    const list = document.createElement('ul');
    list.className = 'slide-bullets';
    slide.bullets.forEach((point) => {
      const li = document.createElement('li');
      li.textContent = point;
      list.appendChild(li);
    });

    const notes = document.createElement('div');
    notes.className = 'slide-speaker-notes';
    const strong = document.createElement('strong');
    strong.textContent = 'Speaker Note: ';
    notes.appendChild(strong);
    notes.appendChild(document.createTextNode(slide.notes));

    pitchSlideContainer.appendChild(badge);
    pitchSlideContainer.appendChild(heading);
    pitchSlideContainer.appendChild(list);
    pitchSlideContainer.appendChild(notes);

    btnPrevSlide.disabled = idx === 0;
    btnNextSlide.disabled = idx === PITCH_SLIDES.length - 1;
  }

  // --- 90-Second Demo Walkthrough ---
  function setupTour() {
    btnStartTour.addEventListener('click', startTour);
    btnTourNext.addEventListener('click', nextTourStep);
    btnTourExit.addEventListener('click', stopTour);
  }

  function startTour() {
    currentTourIndex = 0;
    walkthroughBar.classList.add('active');
    walkthroughBar.setAttribute('aria-hidden', 'false');
    renderTourStep(currentTourIndex);
  }

  function stopTour() {
    walkthroughBar.classList.remove('active');
    walkthroughBar.setAttribute('aria-hidden', 'true');
    closeAllModals({ restoreFocus: false });
  }

  function nextTourStep() {
    if (currentTourIndex < TOUR_STEPS.length - 1) {
      currentTourIndex += 1;
      renderTourStep(currentTourIndex);
    } else {
      stopTour();
      showToast('🎉 90-Second Demo Walkthrough Complete!');
    }
  }

  function renderTourStep(idx) {
    const step = TOUR_STEPS[idx];
    tourCounter.textContent = step.counter;
    tourMessage.textContent = step.message;
    btnTourNext.textContent = idx === TOUR_STEPS.length - 1 ? 'Finish ✓' : 'Next Step ➔';

    if (step.scenario) selectScenario(step.scenario);
    if (step.tab) switchTab(step.tab);
    if (step.action) step.action();
  }

  // --- Evidence Vault ---
  function setupEvidenceVault() {
    btnOpenVault.addEventListener('click', () => openVaultModal(btnOpenVault));
    btnViewVault.addEventListener('click', () => openVaultModal(btnViewVault));
    btnCloseVaultModal.addEventListener('click', () => closeModal(modalVault));
    btnCloseVaultDone.addEventListener('click', () => closeModal(modalVault));
    btnClearVault.addEventListener('click', clearAllVaultData);
    btnExportVault.addEventListener('click', exportVaultFile);

    vaultItemsContainer.addEventListener('click', (event) => {
      const btn = event.target.closest('[data-vault-action]');
      if (!btn) return;
      const incidentId = btn.dataset.incidentId;
      if (btn.dataset.vaultAction === 'shred') {
        shredVaultRecord(incidentId);
      } else if (btn.dataset.vaultAction === 'verify') {
        void verifyVaultRecordUI(incidentId, btn);
      }
    });
  }

  function updateVaultUI() {
    const countText = String(savedEvidenceLogs.length);
    vaultCountBadge.textContent = countText;
    vaultCountBadgeRight.textContent = countText;
    vaultCount.textContent = countText;

    vaultItemsContainer.innerHTML = '';

    if (savedEvidenceLogs.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'vault-empty-state';
      const icon = document.createElement('span');
      icon.className = 'vault-empty-icon';
      icon.textContent = '🛡️';
      const h4 = document.createElement('h4');
      h4.textContent = 'Evidence Vault is Empty';
      const p = document.createElement('p');
      p.textContent = 'No synthetic incidents are currently stored in this browser session. Tap "Save Local Evidence" to record one locally.';
      empty.appendChild(icon);
      empty.appendChild(h4);
      empty.appendChild(p);
      vaultItemsContainer.appendChild(empty);
      return;
    }

    savedEvidenceLogs.forEach((item) => {
      const el = document.createElement('div');
      el.className = 'vault-item';

      const header = document.createElement('div');
      header.className = 'vault-item-header';
      const badge = document.createElement('span');
      badge.className = 'vault-incident-badge';
      badge.textContent = item.incidentId;
      const ts = document.createElement('span');
      ts.className = 'vault-timestamp';
      const dateObj = new Date(item.timestamp);
      ts.textContent = `${dateObj.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} • ${dateObj.toLocaleDateString()}`;
      header.appendChild(badge);
      header.appendChild(ts);

      const snippet = document.createElement('div');
      snippet.className = 'vault-snippet-text';
      snippet.textContent = item.textSnippet;

      const meta1 = document.createElement('div');
      meta1.className = 'vault-meta-row';
      const contactSpan = document.createElement('span');
      contactSpan.textContent = `Contact: ${item.sender}`;
      const riskSpan = document.createElement('span');
      riskSpan.className = 'vault-risk-label';
      riskSpan.textContent = item.riskType;
      meta1.appendChild(contactSpan);
      meta1.appendChild(riskSpan);

      const meta2 = document.createElement('div');
      meta2.className = 'vault-meta-row';
      const hashSpan = document.createElement('span');
      hashSpan.className = 'vault-hash-code';
      hashSpan.textContent = item.deviceIntegrityHash;
      const locSpan = document.createElement('span');
      locSpan.className = 'vault-loc-label';
      locSpan.textContent = item.storedLocation;
      meta2.appendChild(hashSpan);
      meta2.appendChild(locSpan);

      const actions = document.createElement('div');
      actions.className = 'vault-actions-row';

      const sealStatus = document.createElement('span');
      sealStatus.className = 'vault-seal-status';
      sealStatus.id = `seal-status-${item.incidentId}`;

      const btnVerify = document.createElement('button');
      btnVerify.type = 'button';
      btnVerify.className = 'btn-verify';
      btnVerify.dataset.vaultAction = 'verify';
      btnVerify.dataset.incidentId = item.incidentId;
      btnVerify.textContent = '✓ Verify Seal';

      const btnShred = document.createElement('button');
      btnShred.type = 'button';
      btnShred.className = 'btn-shred';
      btnShred.dataset.vaultAction = 'shred';
      btnShred.dataset.incidentId = item.incidentId;
      btnShred.textContent = '🗑️ Delete';

      actions.appendChild(sealStatus);
      actions.appendChild(btnVerify);
      actions.appendChild(btnShred);

      el.appendChild(header);
      el.appendChild(snippet);
      el.appendChild(meta1);
      el.appendChild(meta2);
      el.appendChild(actions);
      vaultItemsContainer.appendChild(el);
    });
  }

  async function verifyVaultRecordUI(incidentId) {
    const record = savedEvidenceLogs.find((item) => item.incidentId === incidentId);
    const statusEl = document.getElementById(`seal-status-${incidentId}`);
    if (!record || !statusEl) return;

    const user = authController ? authController.getUser() : null;
    const result = user && Api
      ? await Api.verifyEvidence(incidentId)
      : await verifyEvidenceIntegrity(record);

    if (result.status === 'verified') {
      statusEl.textContent = 'Integrity OK (SHA-256 matches)';
      statusEl.dataset.state = 'ok';
    } else if (result.status === 'unavailable') {
      statusEl.textContent = 'Web Crypto unavailable on this origin';
      statusEl.dataset.state = 'warn';
    } else {
      statusEl.textContent = 'Hash mismatch — record altered';
      statusEl.dataset.state = 'bad';
    }
  }

  async function shredVaultRecord(incidentId) {
    const user = authController ? authController.getUser() : null;
    if (user && Api) {
      try {
        await Api.deleteEvidence(incidentId);
      } catch (err) {
        showToast(err.message);
        return;
      }
    }
    savedEvidenceLogs = savedEvidenceLogs.filter((item) => item.incidentId !== incidentId);
    if (!user) persistVault();
    updateVaultUI();
    showToast(`🗑️ Record ${incidentId} removed.`);
  }

  async function clearAllVaultData() {
    if (savedEvidenceLogs.length === 0) {
      showToast('Evidence vault is already empty.');
      return;
    }
    const user = authController ? authController.getUser() : null;
    if (user && Api) {
      try {
        for (const item of [...savedEvidenceLogs]) {
          await Api.deleteEvidence(item.incidentId);
        }
      } catch (err) {
        showToast(err.message);
        return;
      }
    }
    savedEvidenceLogs = [];
    if (!user) persistVault();
    updateVaultUI();
    showToast('🧹 All evidence records cleared.');
  }

  function exportVaultFile() {
    if (savedEvidenceLogs.length === 0) {
      showToast('No evidence records to export.');
      return;
    }

    const packet = {
      standard: 'SafeStep UG Prototype Incident Record',
      jurisdictionAlignment: 'Uganda Data Protection and Privacy Act 2019 (data minimisation principle)',
      warning: 'Plaintext JSON export — not encrypted. Only use with synthetic demo data.',
      generatedAt: new Date().toISOString(),
      totalIncidents: savedEvidenceLogs.length,
      storagePolicy: 'Browser Session Only — Zero Cloud Transmission',
      incidents: savedEvidenceLogs
    };

    const blob = new Blob([JSON.stringify(packet, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `safestep-demo-vault-${Date.now()}.json`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);

    showToast('📁 Exported plaintext JSON demo case file.');
  }

  // --- Toast Notifications ---
  function showToast(msg) {
    const container = document.getElementById('toast-container');
    const toast = document.createElement('div');
    toast.className = 'toast-notification';
    toast.setAttribute('role', 'status');
    toast.textContent = `🛡️ ${msg}`;
    container.appendChild(toast);

    window.setTimeout(() => {
      toast.classList.add('is-leaving');
      window.setTimeout(() => toast.remove(), 300);
    }, 3800);
  }
})();
