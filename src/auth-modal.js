/* ==========================================================================
   SafeStep UG — Account Authentication & Trusted Contacts Controller
   ========================================================================== */
(function (root) {
  'use strict';

  function createAuthController({ api, openModal, closeModal, showToast, onAuthChanged, onContactsChanged }) {
    const modalAuth = document.getElementById('modal-auth');
    const btnCloseAuthModal = document.getElementById('btn-close-auth-modal');
    const btnCloseAuthDone = document.getElementById('btn-close-auth-done');

    const authTabLogin = document.getElementById('auth-tab-login');
    const authTabRegister = document.getElementById('auth-tab-register');
    const authFormLogin = document.getElementById('auth-form-login');
    const authFormRegister = document.getElementById('auth-form-register');
    const authGuestView = document.getElementById('auth-guest-view');
    const authSignedInView = document.getElementById('auth-signedin-view');

    const authUserSummary = document.getElementById('auth-user-summary');
    const btnLogout = document.getElementById('btn-auth-logout');
    const authErrorBox = document.getElementById('auth-error-box');

    const contactForm = document.getElementById('trusted-contact-form');
    const contactListEl = document.getElementById('account-contacts-list');
    const btnOpenAuthFromAdult = document.getElementById('btn-open-auth-from-adult');

    let currentUser = null;
    let accountContacts = [];

    function showAuthError(msg) {
      if (!authErrorBox) return;
      if (!msg) {
        authErrorBox.hidden = true;
        authErrorBox.textContent = '';
      } else {
        authErrorBox.hidden = false;
        authErrorBox.textContent = msg;
      }
    }

    function setAuthMode(mode) {
      const isLogin = mode === 'login';
      authTabLogin.classList.toggle('active', isLogin);
      authTabLogin.setAttribute('aria-selected', String(isLogin));
      authTabRegister.classList.toggle('active', !isLogin);
      authTabRegister.setAttribute('aria-selected', String(!isLogin));
      authFormLogin.hidden = !isLogin;
      authFormRegister.hidden = isLogin;
      showAuthError('');
    }

    function renderContactsList() {
      if (!contactListEl) return;
      contactListEl.innerHTML = '';

      if (accountContacts.length === 0) {
        const empty = document.createElement('p');
        empty.className = 'x-subtle-caption';
        empty.textContent = 'No trusted contacts saved yet. Add a parent, guardian, or school counselor below.';
        contactListEl.appendChild(empty);
        return;
      }

      accountContacts.forEach((c) => {
        const row = document.createElement('div');
        row.className = 'account-contact-row';

        const meta = document.createElement('div');
        const title = document.createElement('div');
        title.className = 'account-contact-name';
        title.textContent = c.name;
        const sub = document.createElement('div');
        sub.className = 'account-contact-sub';
        sub.textContent = `${c.relationship} • ${c.channelType}`;
        meta.appendChild(title);
        meta.appendChild(sub);

        const delBtn = document.createElement('button');
        delBtn.type = 'button';
        delBtn.className = 'btn-shred';
        delBtn.textContent = 'Remove';
        delBtn.addEventListener('click', async () => {
          try {
            await api.deleteContact(c.id);
            accountContacts = accountContacts.filter((item) => item.id !== c.id);
            renderContactsList();
            if (onContactsChanged) onContactsChanged(accountContacts);
            showToast(`Removed trusted contact ${c.name}.`);
          } catch (err) {
            showToast(err.message);
          }
        });

        row.appendChild(meta);
        row.appendChild(delBtn);
        contactListEl.appendChild(row);
      });
    }

    function syncAuthUI() {
      const signedIn = Boolean(currentUser);
      authGuestView.hidden = signedIn;
      authSignedInView.hidden = !signedIn;
      showAuthError('');

      if (signedIn && authUserSummary) {
        authUserSummary.textContent = `Signed in as ${currentUser.displayName} (@${currentUser.username}, role: ${currentUser.role})`;
        renderContactsList();
      }
    }

    async function refreshContacts() {
      if (!currentUser) {
        accountContacts = [];
        if (onContactsChanged) onContactsChanged(accountContacts);
        return;
      }
      try {
        const res = await api.listContacts();
        accountContacts = Array.isArray(res.contacts) ? res.contacts : [];
        renderContactsList();
        if (onContactsChanged) onContactsChanged(accountContacts);
      } catch (_err) {
        accountContacts = [];
      }
    }

    async function hydrateSession() {
      try {
        const me = await api.getMe();
        currentUser = me && me.authenticated ? me.user : null;
      } catch (_err) {
        currentUser = null;
      }
      syncAuthUI();
      await refreshContacts();
      if (onAuthChanged) await onAuthChanged(currentUser);
      return currentUser;
    }

    function init() {
      if (btnCloseAuthModal) btnCloseAuthModal.addEventListener('click', () => closeModal(modalAuth));
      if (btnCloseAuthDone) btnCloseAuthDone.addEventListener('click', () => closeModal(modalAuth));
      if (authTabLogin) authTabLogin.addEventListener('click', () => setAuthMode('login'));
      if (authTabRegister) authTabRegister.addEventListener('click', () => setAuthMode('register'));

      if (btnOpenAuthFromAdult) {
        btnOpenAuthFromAdult.addEventListener('click', () => {
          closeModal(document.getElementById('modal-trusted-adult'), { restoreFocus: false });
          openModal(modalAuth, btnOpenAuthFromAdult);
        });
      }

      if (authFormLogin) {
        authFormLogin.addEventListener('submit', async (event) => {
          event.preventDefault();
          showAuthError('');
          const username = document.getElementById('login-username').value.trim();
          const password = document.getElementById('login-password').value;
          try {
            const res = await api.login({ username, password });
            currentUser = res.user;
            document.getElementById('login-password').value = '';
            syncAuthUI();
            await refreshContacts();
            if (onAuthChanged) await onAuthChanged(currentUser);
            showToast(`Signed in as ${currentUser.displayName}.`);
          } catch (err) {
            showAuthError(err.message);
          }
        });
      }

      if (authFormRegister) {
        authFormRegister.addEventListener('submit', async (event) => {
          event.preventDefault();
          showAuthError('');
          const username = document.getElementById('reg-username').value.trim();
          const displayName = document.getElementById('reg-display-name').value.trim();
          const role = document.getElementById('reg-role').value;
          const password = document.getElementById('reg-password').value;
          try {
            const res = await api.register({ username, displayName, role, password });
            currentUser = res.user;
            document.getElementById('reg-password').value = '';
            syncAuthUI();
            await refreshContacts();
            if (onAuthChanged) await onAuthChanged(currentUser);
            showToast(`Account created for ${currentUser.displayName}.`);
          } catch (err) {
            showAuthError(err.message);
          }
        });
      }

      if (btnLogout) {
        btnLogout.addEventListener('click', async () => {
          try {
            await api.logout();
          } catch (_err) {
            // proceed clearing client state
          }
          currentUser = null;
          accountContacts = [];
          syncAuthUI();
          if (onContactsChanged) onContactsChanged([]);
          if (onAuthChanged) await onAuthChanged(null);
          showToast('Signed out.');
        });
      }

      if (contactForm) {
        contactForm.addEventListener('submit', async (event) => {
          event.preventDefault();
          const nameInput = document.getElementById('contact-name-input');
          const relInput = document.getElementById('contact-rel-input');
          const typeInput = document.getElementById('contact-type-input');
          try {
            const res = await api.createContact({
              name: nameInput.value.trim(),
              relationship: relInput.value.trim(),
              channelType: typeInput.value
            });
            accountContacts.push(res.contact);
            nameInput.value = '';
            relInput.value = '';
            renderContactsList();
            if (onContactsChanged) onContactsChanged(accountContacts);
            showToast(`Added trusted contact: ${res.contact.name}.`);
          } catch (err) {
            showAuthError(err.message);
          }
        });
      }
    }

    return {
      init,
      hydrateSession,
      getUser: () => currentUser,
      getContacts: () => accountContacts
    };
  }

  root.SafeStepAuthModal = Object.freeze({ createAuthController });
})(window);
