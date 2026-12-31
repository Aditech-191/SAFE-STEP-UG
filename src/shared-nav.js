/* ==========================================================================
   SafeStep UG — Shared Navigation & Topbar Controller
   Syncs desktop left rail, mobile bottom nav, inline tabs, and topbar status.
   ========================================================================== */
(function (root) {
  'use strict';

  const VIEW_META = {
    'tab-content-hub': {
      title: 'Safety Hub',
      subtitle: 'On-device & account-backed child safety workspace'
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

  function createSharedNav({ onOpenVault, onOpenPrivacy, onOpenPitch, onStartTour, onOpenAuth }) {
    const viewPageTitle = document.getElementById('view-page-title');
    const viewPageSubtitle = document.getElementById('view-page-subtitle');
    const headerLivePillText = document.getElementById('header-live-pill-text');
    const aiStatusIndicator = document.getElementById('ai-status-indicator');
    const btnAccount = document.getElementById('btn-account-status');
    const btnAccountLabel = document.getElementById('btn-account-label');

    function switchTab(tabId) {
      document.querySelectorAll('.tab-pane').forEach((pane) => {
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
        btn.classList.toggle('active', btn.dataset.tabTarget === tabId);
      });

      const meta = VIEW_META[tabId];
      if (meta && viewPageTitle && viewPageSubtitle) {
        viewPageTitle.textContent = meta.title;
        viewPageSubtitle.textContent = meta.subtitle;
      }
    }

    function updateConnectionAndAuth({ backendConnected, user }) {
      if (headerLivePillText) {
        if (user) {
          headerLivePillText.textContent = `Account · ${user.displayName}`;
        } else if (backendConnected) {
          headerLivePillText.textContent = 'API Connected · Local Mode';
        } else {
          headerLivePillText.textContent = 'Local Offline · 0 Uploads';
        }
      }

      if (aiStatusIndicator) {
        if (user) {
          aiStatusIndicator.textContent = `Signed in (${user.role})`;
        } else if (backendConnected) {
          aiStatusIndicator.textContent = 'Local Mode (Guest)';
        } else {
          aiStatusIndicator.textContent = 'Offline · Local Engine';
        }
      }

      if (btnAccountLabel) {
        btnAccountLabel.textContent = user ? user.username : 'Sign In';
      }
      if (btnAccount) {
        btnAccount.dataset.authenticated = user ? 'true' : 'false';
      }
    }

    function init() {
      document.querySelectorAll('.x-inner-tab').forEach((btn) => {
        btn.addEventListener('click', () => switchTab(btn.dataset.tab));
      });

      document.querySelectorAll('.x-nav-item[data-tab-target], .x-mobile-nav-item[data-tab-target]').forEach((btn) => {
        btn.addEventListener('click', () => switchTab(btn.dataset.tabTarget));
      });

      const navVaultLink = document.getElementById('nav-vault-link');
      const navPrivacyLink = document.getElementById('nav-privacy-link');
      const navPitchLink = document.getElementById('nav-pitch-link');
      const mobNavVault = document.getElementById('mob-nav-vault');
      const mobNavTour = document.getElementById('mob-nav-tour');

      if (navVaultLink) navVaultLink.addEventListener('click', () => onOpenVault(navVaultLink));
      if (navPrivacyLink) navPrivacyLink.addEventListener('click', () => onOpenPrivacy(navPrivacyLink));
      if (navPitchLink) navPitchLink.addEventListener('click', () => onOpenPitch(navPitchLink));
      if (mobNavVault) mobNavVault.addEventListener('click', () => onOpenVault(mobNavVault));
      if (mobNavTour) mobNavTour.addEventListener('click', onStartTour);
      if (btnAccount && onOpenAuth) btnAccount.addEventListener('click', () => onOpenAuth(btnAccount));
    }

    return {
      init,
      switchTab,
      updateConnectionAndAuth
    };
  }

  root.SafeStepNav = Object.freeze({ createSharedNav });
})(window);
