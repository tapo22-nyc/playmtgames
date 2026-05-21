// js/auth.js — MT Games shared OTP auth helper
// Provides: requireLogin(cb), logoutUser(), openAuthModal(), closeAuthModal(), updateNavAuth()

(function () {
  var MTG_TOKEN  = 'mtg_session_token';
  var MTG_ID     = 'mtg_user_id';
  var MTG_NAME   = 'mtg_user_name';
  var MTG_EMAIL  = 'mtg_user_email';
  var LEGACY_ID  = 'mtgames_user_id';
  var LEGACY_NAME = 'mtgames_user_name';

  var _authCallback = null;
  var _pendingEmail = '';

  // ── Public API ────────────────────────────────────────────────

  window.requireLogin = function (callback) {
    var token    = localStorage.getItem(MTG_TOKEN);
    var userName = localStorage.getItem(MTG_NAME);
    if (token && userName) {
      callback({
        user_id:   localStorage.getItem(MTG_ID),
        user_name: userName,
        email:     localStorage.getItem(MTG_EMAIL)
      });
      return;
    }
    _authCallback = callback;
    openAuthModal();
  };

  window.logoutUser = async function () {
    var token = localStorage.getItem(MTG_TOKEN);
    try {
      if (token) {
        await fetch('/api/auth-logout', {
          method: 'POST',
          headers: { 'Authorization': 'Bearer ' + token }
        });
      }
    } catch (e) {}
    _clearAuth();
    updateNavAuth();
    window.location.reload();
  };

  window.openAuthModal = function () {
    var modal = document.getElementById('authModal');
    if (!modal) return;
    modal.classList.add('open');
    _showStep1();
    setTimeout(function () {
      var uEl = document.getElementById('authUsername');
      if (uEl) {
        var legacy = localStorage.getItem(LEGACY_NAME) || '';
        if (legacy && !uEl.value) uEl.value = legacy;
        uEl.focus();
      }
    }, 100);
  };

  window.closeAuthModal = function () {
    var modal = document.getElementById('authModal');
    if (modal) modal.classList.remove('open');
    _authCallback = null;
  };

  window.updateNavAuth = function () {
    var token    = localStorage.getItem(MTG_TOKEN);
    var userName = localStorage.getItem(MTG_NAME);
    var statusEl = document.getElementById('navAuthStatus');
    var signInEl = document.getElementById('navSignIn');
    var logoutEl = document.getElementById('navLogout');

    if (token && userName) {
      if (statusEl) { statusEl.textContent = 'Signed in as ' + userName; statusEl.style.display = ''; }
      if (signInEl) signInEl.style.display = 'none';
      if (logoutEl) logoutEl.style.display = '';
    } else {
      if (statusEl) statusEl.style.display = 'none';
      if (signInEl) signInEl.style.display = '';
      if (logoutEl) logoutEl.style.display = 'none';
    }
  };

  // Step navigation (called from onclick in HTML)
  window.authBackToStep1 = function () {
    _showStep1();
    setTimeout(function () {
      var eEl = document.getElementById('authEmail');
      if (eEl) eEl.focus();
    }, 80);
  };

  window.authSendCode = async function () {
    var uEl   = document.getElementById('authUsername');
    var eEl   = document.getElementById('authEmail');
    var errEl = document.getElementById('authStep1Error');
    var btn   = document.getElementById('authSendBtn');

    var username = (uEl ? uEl.value : '').trim().toLowerCase().replace(/[^a-z0-9_]/g, '');
    var email    = (eEl ? eEl.value : '').trim();

    errEl.textContent = '';

    if (username.length < 3) {
      errEl.textContent = 'Username must be at least 3 characters (letters, numbers, underscore).';
      if (uEl) uEl.focus();
      return;
    }
    if (!email.includes('@') || email.split('@')[1].indexOf('.') < 0) {
      errEl.textContent = 'Please enter a valid email address.';
      if (eEl) eEl.focus();
      return;
    }

    btn.disabled    = true;
    btn.textContent = 'Sending…';

    try {
      var res  = await fetch('/api/auth-start', {
        method:  'POST',
        headers: { 'Content-Type': 'application/json' },
        body:    JSON.stringify({ user_name: username, email: email })
      });
      var data = await res.json();

      if (!res.ok || !data.success) {
        errEl.textContent = data.error || 'Could not send code. Please try again.';
        btn.disabled    = false;
        btn.textContent = 'Send Code';
        return;
      }

      _pendingEmail = email;
      document.getElementById('authStep1').style.display = 'none';
      document.getElementById('authStep2').style.display = '';
      document.getElementById('authStep2Error').textContent = '';
      setTimeout(function () {
        var oEl = document.getElementById('authOtp');
        if (oEl) oEl.focus();
      }, 80);

    } catch (e) {
      errEl.textContent = 'Connection error. Please try again.';
      btn.disabled    = false;
      btn.textContent = 'Send Code';
    }
  };

  window.authVerifyCode = async function () {
    var otpEl = document.getElementById('authOtp');
    var errEl = document.getElementById('authStep2Error');
    var btn   = document.getElementById('authVerifyBtn');

    var otp = (otpEl ? otpEl.value : '').trim();
    errEl.textContent = '';

    if (!/^\d{6}$/.test(otp)) {
      errEl.textContent = 'Please enter the 6-digit code from your email.';
      if (otpEl) otpEl.focus();
      return;
    }

    btn.disabled    = true;
    btn.textContent = 'Verifying…';

    try {
      var res  = await fetch('/api/auth-verify', {
        method:  'POST',
        headers: { 'Content-Type': 'application/json' },
        body:    JSON.stringify({ email: _pendingEmail, otp_code: otp })
      });
      var data = await res.json();

      if (!res.ok || !data.success) {
        errEl.textContent = data.error || 'Incorrect code. Please try again.';
        btn.disabled    = false;
        btn.textContent = 'Verify & Continue';
        return;
      }

      _storeUser(data.session_token, data.user_id, data.user_name, data.email);
      closeAuthModal();
      updateNavAuth();

      if (_authCallback) {
        var cb = _authCallback;
        _authCallback = null;
        cb({ user_id: data.user_id, user_name: data.user_name, email: data.email });
      }

    } catch (e) {
      errEl.textContent = 'Connection error. Please try again.';
      btn.disabled    = false;
      btn.textContent = 'Verify & Continue';
    }
  };

  // ── Private helpers ───────────────────────────────────────────

  function _storeUser(token, userId, userName, email) {
    localStorage.setItem(MTG_TOKEN,  token);
    localStorage.setItem(MTG_ID,     String(userId));
    localStorage.setItem(MTG_NAME,   userName);
    localStorage.setItem(MTG_EMAIL,  email || '');
    localStorage.setItem(LEGACY_ID,  String(userId));
    localStorage.setItem(LEGACY_NAME, userName);
  }

  function _clearAuth() {
    localStorage.removeItem(MTG_TOKEN);
    localStorage.removeItem(MTG_ID);
    localStorage.removeItem(MTG_NAME);
    localStorage.removeItem(MTG_EMAIL);
    localStorage.removeItem(LEGACY_ID);
    localStorage.removeItem(LEGACY_NAME);
  }

  function _showStep1() {
    var s1  = document.getElementById('authStep1');
    var s2  = document.getElementById('authStep2');
    var err = document.getElementById('authStep1Error');
    var btn = document.getElementById('authSendBtn');
    if (s1) s1.style.display = '';
    if (s2) s2.style.display = 'none';
    if (err) err.textContent = '';
    if (btn) { btn.disabled = false; btn.textContent = 'Send Code'; }
  }

  // ── Event listeners ───────────────────────────────────────────

  document.addEventListener('click', function (e) {
    var modal = document.getElementById('authModal');
    if (modal && e.target === modal) closeAuthModal();
  });

  document.addEventListener('keydown', function (e) {
    var modal = document.getElementById('authModal');
    if (!modal || !modal.classList.contains('open')) return;
    if (e.key === 'Escape') { closeAuthModal(); return; }
    if (e.key === 'Enter') {
      var s2 = document.getElementById('authStep2');
      if (s2 && s2.style.display !== 'none') {
        e.preventDefault();
        authVerifyCode();
      } else {
        e.preventDefault();
        authSendCode();
      }
    }
  });

  // Initialize nav state once DOM is ready
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', updateNavAuth);
  } else {
    updateNavAuth();
  }
})();
