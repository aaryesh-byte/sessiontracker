// Shared application state and helpers.
const ROLLSYNC_APP_VERSION = 'v2.6.0';

let appState = {
      currentUser: null,
      authMode: 'login',
      isAuthenticating: false,
      sessions: [],
      customTricks: [],
      emergencyContacts: [],
      editingContactId: null,
      isContactFormOpen: false,
      settings: {
        theme: localStorage.getItem('slalom_theme_mode') || 'dark',
        accent: localStorage.getItem('slalom_accent_color') || 'original'
      },
      sessionItems: [],
      calcSlots: [],
      deletingTrickId: null,
      charts: {},
      isQuickTraining: false,
      activePendingRequestId: null
    };

// TIMEOUT & FAILURE HANDLING HELPER
// Prevents hanging requests, safely aborts, and lets skaters retry without double submissions
async function executeWithTimeout(asyncFn, timeoutMs = 12000, operationName = 'Operation') {
  let timerId = null;
  const timeoutPromise = new Promise((_, reject) => {
    timerId = setTimeout(() => {
      const err = new Error(`${operationName} took longer than expected. Please check your internet connection and try again.`);
      err.isTimeout = true;
      reject(err);
    }, timeoutMs);
  });

  try {
    const result = await Promise.race([asyncFn(), timeoutPromise]);
    clearTimeout(timerId);
    return result;
  } catch (error) {
    clearTimeout(timerId);
    throw error;
  }
}

function showOperationFailureModal(message, retryCallback) {
  let modal = document.getElementById('operationFailureModal');
  if (!modal) {
    modal = document.createElement('div');
    modal.id = 'operationFailureModal';
    modal.className = 'modal-overlay';
    document.body.appendChild(modal);
  }

  modal.innerHTML = `
    <div class="glass-card" style="max-width:380px; width:100%; text-align:center;">
      <div style="font-size:2rem; margin-bottom:8px;">⚠️</div>
      <div class="headline-lg" style="color:var(--accent-coral); margin-bottom:8px;">Task Could Not Finish</div>
      <p style="font-size:0.875rem; color:var(--on-surface-muted); margin-bottom:16px;">
        ${message || 'Task failed. Please try again.'}
      </p>
      <div style="display:flex; gap:10px;">
        <button type="button" class="btn btn-secondary" onclick="closeOperationFailureModal()">Cancel</button>
        ${retryCallback ? `<button type="button" class="btn" id="btnModalRetryTask">🔄 Try Again</button>` : ''}
      </div>
    </div>
  `;

  modal.style.display = 'flex';
  const retryBtn = document.getElementById('btnModalRetryTask');
  if (retryBtn && retryCallback) {
    retryBtn.onclick = () => {
      closeOperationFailureModal();
      retryCallback();
    };
  }
}

function closeOperationFailureModal() {
  const modal = document.getElementById('operationFailureModal');
  if (modal) modal.style.display = 'none';
}

window.executeWithTimeout = executeWithTimeout;
window.showOperationFailureModal = showOperationFailureModal;
window.closeOperationFailureModal = closeOperationFailureModal;
// Deterministic profile picture calculator: stable index 1 to 5 from assets folder
function getDeterministicProfilePic(identifier) {
  const str = String(identifier || '').trim().toLowerCase();
  if (!str) return 'assets/profile1.png';

  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    hash = (hash << 5) - hash + str.charCodeAt(i);
    hash |= 0;
  }
  const index = (Math.abs(hash) % 5) + 1;
  return `assets/profile${index}.png`;
}

function handleUsernameAvatarInput(val) {
  const img = document.getElementById('authDynamicAvatarImg');
  const label = document.getElementById('authVisualUserLabel');
  if (!img) return;

  const targetSrc = getDeterministicProfilePic(val);
  const trimmed = (val || '').trim();

  if (label) {
    label.textContent = trimmed ? trimmed.toUpperCase() : 'SKATER PROTOCOL';
  }

  // Smooth transition when the image source changes
  if (img.getAttribute('data-current') !== targetSrc) {
    img.classList.add('avatar-fading');
    setTimeout(() => {
      img.src = targetSrc;
      img.setAttribute('data-current', targetSrc);
      img.classList.remove('avatar-fading');
    }, 120);
  }
}

window.handleUsernameAvatarInput = handleUsernameAvatarInput;
window.getDeterministicProfilePic = getDeterministicProfilePic;

async function handleAuthSubmit(e) {
      if (e) {
        e.preventDefault();
        e.stopPropagation();
      }

      if (appState.isAuthenticating) return false;

      const uEl = document.getElementById('authUsername');
      const pEl = document.getElementById('authPassword');
      const sEl = document.getElementById('authSkaterName');
      const btn = document.getElementById('authSubmitBtn');

      const u = uEl ? uEl.value.trim() : '';
      const p = pEl ? pEl.value.trim() : '';
      const skaterName = sEl ? sEl.value.trim() : '';

      if (!u || !p) {
        showToast('Please enter both username and password.', 'warning');
        return false;
      }

      if (appState.authMode === 'register' && !skaterName) {
        showToast('Please enter your full skater name.', 'warning');
        return false;
      }

      appState.isAuthenticating = true;
      if (btn) {
        btn.disabled = true;
        btn.innerHTML = `<span>⏳ ${appState.authMode === 'register' ? 'Creating Account...' : 'Verifying...'}</span>`;
      }

      try {
        if (!APPS_SCRIPT_URL || APPS_SCRIPT_URL === "YOUR_APPS_SCRIPT_WEB_APP_URL") {
          throw new Error('Google Apps Script URL is not configured in js/config.js.');
        }

        const payload = { username: u, password: p, skaterName: skaterName };

        const json = await executeWithTimeout(async () => {
          const response = await fetch(APPS_SCRIPT_URL, {
            method: 'POST',
            headers: { 'Content-Type': 'text/plain' },
            body: JSON.stringify({ action: appState.authMode, payload: payload })
          });
          return await response.json();
        }, 14000, 'Sign in');

        if (json.status === 'success') {
          const authenticatedUser = json.user || {
            username: u,
            skaterName: skaterName || u,
            userId: String(u || '').toLowerCase()
          };
          if (authenticatedUser && authenticatedUser.userId !== undefined && authenticatedUser.userId !== null) {
            authenticatedUser.userId = String(authenticatedUser.userId);
          }

          appState.currentUser = authenticatedUser;
          appState.sessions = (json.data && Array.isArray(json.data.sessions)) ? normalizeSessionRecords(json.data.sessions) : [];
          appState.customTricks = (json.data && Array.isArray(json.data.customTricks)) ? json.data.customTricks : [];
          hydrateUserPreferencesAndContacts(authenticatedUser, json.data || {});

          if (appState.authMode === 'register') {
            showToast(`Registration complete: Welcome ${authenticatedUser.skaterName}!`, 'success');
          } else {
            showToast(`Welcome back, ${authenticatedUser.skaterName}!`, 'success');
          }

          onAuthSuccess();
        }
         else {
          const rawMsg = (json.message || '').toLowerCase();

          if (rawMsg.includes('password') || rawMsg.includes('invalid credential') || rawMsg.includes('wrong pass')) {
            showToast('Incorrect password. Please enter your password again.', 'error');
            if (pEl) {
              pEl.value = '';
              pEl.focus();
            }
          } else if (rawMsg.includes('already exists') || rawMsg.includes('duplicate')) {
            showToast('Username already exists. Please choose a different username.', 'error');
          } else if (rawMsg.includes('not found') || rawMsg.includes('no user') || rawMsg.includes('does not exist')) {
            showToast('Account not found. Please verify username or register.', 'error');
          } else {
            showToast(json.message || 'Authentication failed. Please try again.', 'error');
          }
        }

      } catch (err) {
        console.error('Auth Error:', err);
        showToast(err.message || 'Network error connecting to backend.', 'error');
      } finally {
        appState.isAuthenticating = false;
        if (btn) {
          btn.disabled = false;
          btn.innerHTML = `<span>${appState.authMode === 'register' ? 'Create Protocol' : 'Log In'}</span>`;
        }
      }

      return false;
    }
  
    function safeSetInnerHTML(id, html) {
      const el = document.getElementById(id);
      if (el) el.innerHTML = html;
    }

    function safeSetTextContent(id, text) {
      const el = document.getElementById(id);
      if (el) el.textContent = text;
    }
// Canonical data normalizer to eradicate 'undefined' and unparsed JSON across all devices
    function normalizeSessionRecords(rawRecords) {
      if (!Array.isArray(rawRecords)) return [];
      return rawRecords.map(r => {
        const sType = r.sessionType || r.sessiontype || 'Single';
        const tName = r.trickName || r.trickname || r.trickcombo || (sType === 'Rest' ? 'Rest Day' : 'Training Drill');

        let pScore = r.performanceScore !== undefined ? Number(r.performanceScore) : (r.performancescore !== undefined ? Number(r.performancescore) : 0);
        let sScore = r.smoothnessScore !== undefined ? Number(r.smoothnessScore) : (r.smoothnessscore !== undefined ? Number(r.smoothnessscore) : 0);
        let fScore = r.footworkScore !== undefined ? Number(r.footworkScore) : (r.footworkscore !== undefined ? Number(r.footworkscore) : 0);
        let pSnapshot = r.performanceSnapshot || null;

        // Parse performance data if stored in performancedata or stringified notes
        const rawPerf = r.performanceData || r.performancedata || '';
        if (rawPerf) {
          let pObj = null;
          if (typeof rawPerf === 'string' && rawPerf.trim().startsWith('{')) {
            try { pObj = JSON.parse(rawPerf); } catch(e) {}
          } else if (typeof rawPerf === 'object') {
            pObj = rawPerf;
          }
          if (pObj) {
            if (pObj.performanceScore !== undefined) pScore = Number(pObj.performanceScore);
            if (pObj.smoothnessScore !== undefined) sScore = Number(pObj.smoothnessScore);
            if (pObj.footworkScore !== undefined) fScore = Number(pObj.footworkScore);
            if (pObj.snapshot) pSnapshot = pObj.snapshot;
          }
        }

        // Clean user notes (strip raw JSON strings)
        let cleanNotes = String(r.notes || '').trim();
        let parsedTargetAttempts = undefined;
        let parsedCompletedAttempts = undefined;
        if (cleanNotes.startsWith('{') && cleanNotes.endsWith('}')) {
          try {
            const parsed = JSON.parse(cleanNotes);
            if (parsed.snapshot && !pSnapshot) {
              pSnapshot = parsed.snapshot;
              if (parsed.performanceScore !== undefined) pScore = Number(parsed.performanceScore);
              if (parsed.smoothnessScore !== undefined) sScore = Number(parsed.smoothnessScore);
              if (parsed.footworkScore !== undefined) fScore = Number(parsed.footworkScore);
            }
            if (parsed.targetAttempts !== undefined) parsedTargetAttempts = Number(parsed.targetAttempts);
            if (parsed.completedAttempts !== undefined) parsedCompletedAttempts = Number(parsed.completedAttempts);
            cleanNotes = parsed.userNotes || parsed.notes || '';
          } catch(e) {}
        }

        // Ensure pSnapshot itself is parsed if it's a JSON string
        if (typeof pSnapshot === 'string' && pSnapshot.trim().startsWith('{')) {
          try { pSnapshot = JSON.parse(pSnapshot); } catch(e) {}
        }

        // Align smoothness and footwork between snapshot and session record
        if (pSnapshot && typeof pSnapshot === 'object') {
          if (sScore === 0 && pSnapshot.smoothness !== undefined) sScore = Number(pSnapshot.smoothness);
          if (fScore === 0 && pSnapshot.footwork !== undefined) fScore = Number(pSnapshot.footwork);
          if (pSnapshot.smoothness === undefined) pSnapshot.smoothness = sScore;
          if (pSnapshot.footwork === undefined) pSnapshot.footwork = fScore;

          if (typeof PERFORMANCE_SCORING_CONFIG !== 'undefined' && PERFORMANCE_SCORING_CONFIG.calculatePerformanceScore) {
            const calc = PERFORMANCE_SCORING_CONFIG.calculatePerformanceScore(pSnapshot);
            if (pScore === 0 || pScore !== calc.totalScore) pScore = calc.totalScore;
            if (sScore === 0) sScore = calc.smoothness;
            if (fScore === 0) fScore = calc.footwork;
          }
        }

        const targetCones = r.targetCones !== undefined ? Number(r.targetCones) : Number(r.targetcones || 0);
        const completedCones = r.completedCones !== undefined ? Number(r.completedCones) : Number(r.completedcones || 0);
        let targetAttempts = r.targetAttempts !== undefined ? Number(r.targetAttempts) : (r.targetattempts !== undefined ? Number(r.targetattempts) : (parsedTargetAttempts !== undefined ? parsedTargetAttempts : 10));
        let totalAttemptsTaken = r.totalAttemptsTaken !== undefined ? Number(r.totalAttemptsTaken) : (r.totalattemptstaken !== undefined ? Number(r.totalattemptstaken) : undefined);
        let completedAttempts = r.completedAttempts !== undefined ? Number(r.completedAttempts) : (r.completedattempts !== undefined ? Number(r.completedattempts) : (parsedCompletedAttempts !== undefined ? parsedCompletedAttempts : undefined));

        // Backward compatibility fallback for legacy logs
        if (totalAttemptsTaken === undefined || totalAttemptsTaken <= 0) {
          if (completedAttempts !== undefined && completedAttempts > 0 && targetAttempts > 0) {
            totalAttemptsTaken = targetAttempts >= completedAttempts 
              ? Math.round(targetAttempts * (targetAttempts / completedAttempts)) 
              : targetAttempts;
          } else {
            totalAttemptsTaken = targetAttempts || 10;
          }
        }

        if (completedAttempts === undefined) {
          completedAttempts = targetAttempts;
        }

        let parsedDate = '';
        if (r.date) {
          if (typeof r.date === 'string') {
            parsedDate = r.date.includes('T') ? r.date.split('T')[0] : r.date.trim();
          } else if (r.date instanceof Date) {
            const yyyy = r.date.getFullYear();
            const mm = String(r.date.getMonth() + 1).padStart(2, '0');
            const dd = String(r.date.getDate()).padStart(2, '0');
            parsedDate = `${yyyy}-${mm}-${dd}`;
          } else {
            parsedDate = String(r.date).split('T')[0];
          }
        }

        // Smart Success Rate Parsing across devices & Google Sheets formats
        let rawRate = r.successRate !== undefined ? r.successRate : (r.successrate !== undefined ? r.successrate : (r['Success Rate'] || r['success_rate']));
        let parsedRate = null;

        if (rawRate !== undefined && rawRate !== null && rawRate !== '') {
          if (typeof rawRate === 'string') {
            const cleaned = rawRate.replace('%', '').trim();
            const num = parseFloat(cleaned);
            if (!isNaN(num)) {
              parsedRate = (num > 0 && num <= 1) ? parseFloat((num * 100).toFixed(1)) : num;
            }
          } else if (typeof rawRate === 'number' && !isNaN(rawRate)) {
            parsedRate = (rawRate > 0 && rawRate <= 1) ? parseFloat((rawRate * 100).toFixed(1)) : rawRate;
          }
        }

        let calculatedSuccessRate = 0;
        if (targetAttempts > 0 && totalAttemptsTaken > 0) {
          calculatedSuccessRate = Math.min(100, parseFloat(((targetAttempts / totalAttemptsTaken) * 100).toFixed(2)));
        } else if (parsedRate !== null && parsedRate > 0) {
          calculatedSuccessRate = parsedRate;
        } else if (targetCones > 0 && completedCones > 0) {
          calculatedSuccessRate = parseFloat(((completedCones / targetCones) * 100).toFixed(2));
        }

        return {
          sessionId: r.sessionId || r.sessionid || ('SESS-' + Date.now()),
          userId: r.userId || r.userid || '',
          skaterName: r.skaterName || r.skatername || '',
          date: parsedDate,
          sessionType: sType,
          trickName: tName,
          category: r.category || (sType === 'Performance' ? 'PERFORMANCE' : 'OTHERS'),
          family: r.family || (sType === 'Performance' ? 'Valid' : 'Custom'),
          targetCones: targetCones,
          completedCones: completedCones,
          missedCones: r.missedCones !== undefined ? Number(r.missedCones) : Number(r.missedcones || 0),
          falls: Number(r.falls || 0),
          successRate: calculatedSuccessRate,
          connectedCompletion: r.connectedCompletion || r.connectedcompletion || 'N/A',
          targetAttempts: targetAttempts,
          totalAttemptsTaken: totalAttemptsTaken,
          completedAttempts: completedAttempts,
          performanceScore: pScore,
          smoothnessScore: sScore,
          footworkScore: fScore,
          performanceSnapshot: pSnapshot,
          notes: cleanNotes
        };
      });
    }

    window.normalizeSessionRecords = normalizeSessionRecords;
    window.addEventListener('DOMContentLoaded', () => {
      const savedThemeMode = localStorage.getItem('slalom_theme_mode') || localStorage.getItem('slalom_theme') || 'dark';
      const savedAccent = localStorage.getItem('slalom_accent_color') || 'original';
      appState.settings = { theme: savedThemeMode, accent: savedAccent };
      applyTheme(savedThemeMode);
      applyAccent(savedAccent);

      if (window.matchMedia) {
        const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');
        const onSystemThemeChange = () => {
          if ((appState.settings && appState.settings.theme) === 'system') {
            applyTheme('system');
          }
        };
        if (mediaQuery.addEventListener) mediaQuery.addEventListener('change', onSystemThemeChange);
        else if (mediaQuery.addListener) mediaQuery.addListener(onSystemThemeChange);
      }

      const loginForm = document.getElementById('loginForm');
      if (loginForm) {
        loginForm.addEventListener('submit', handleAuthSubmit);
      }

      // Safe invocation after all scripts have finished mounting
      if (typeof initSessionItems === 'function') {
        initSessionItems();
      } else {
        appState.sessionItems = [];
      }

      const overlay = document.getElementById('authOverlay');
      if (overlay) overlay.style.display = 'flex';
    });

    window.handleAuthSubmit = handleAuthSubmit;
    window.switchAuthMode = switchAuthMode;
    window.togglePasswordVisibility = togglePasswordVisibility;
    window.logout = logout;
    window.toggleTheme = toggleTheme;

    function getUserStorageSuffix() {
      if (!appState.currentUser) return 'guest';
      return String(appState.currentUser.userId || appState.currentUser.username || appState.currentUser.skaterName || 'guest').trim().toLowerCase();
    }

    function escapeProfileHtml(str) {
      return String(str || '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
    }

    function hydrateUserPreferencesAndContacts(user, cloudData) {
      const userKey = String(user.userId || user.username || user.skaterName || 'guest').trim().toLowerCase();

      // Hydrate Theme & Accent Settings (Cloud takes precedence when available)
      let localSettings = null;
      try {
        const raw = localStorage.getItem(`rollsync_settings_${userKey}`);
        if (raw) localSettings = JSON.parse(raw);
      } catch (e) {}

      const cloudSettings = cloudData && cloudData.settings && typeof cloudData.settings === 'object' ? cloudData.settings : null;
      const resolvedTheme = (cloudSettings && cloudSettings.theme) || (localSettings && localSettings.theme) || localStorage.getItem('slalom_theme_mode') || 'dark';
      const resolvedAccent = (cloudSettings && cloudSettings.accent) || (localSettings && localSettings.accent) || localStorage.getItem('slalom_accent_color') || 'original';

      appState.settings = { theme: resolvedTheme, accent: resolvedAccent };
      applyTheme(resolvedTheme);
      applyAccent(resolvedAccent);

      try {
        localStorage.setItem(`rollsync_settings_${userKey}`, JSON.stringify(appState.settings));
      } catch (e) {}

      // Hydrate Emergency Contacts
      let localContacts = [];
      try {
        const rawContacts = localStorage.getItem(`rollsync_contacts_${userKey}`);
        if (rawContacts) localContacts = JSON.parse(rawContacts);
      } catch (e) {}

      if (cloudData && Array.isArray(cloudData.emergencyContacts)) {
        appState.emergencyContacts = cloudData.emergencyContacts;
        try {
          localStorage.setItem(`rollsync_contacts_${userKey}`, JSON.stringify(appState.emergencyContacts));
        } catch (e) {}
      } else {
        appState.emergencyContacts = Array.isArray(localContacts) ? localContacts : [];
      }
    }

    function openEditorialProfilePanel() {
      if (!appState.currentUser) return;
      let modal = document.getElementById('editorialProfileModal');
      if (!modal) {
        modal = document.createElement('div');
        modal.id = 'editorialProfileModal';
        modal.className = 'modal-overlay';
        document.body.appendChild(modal);
      }

      appState.editingContactId = null;
      appState.isContactFormOpen = false;
      renderEditorialProfileModalContent();
      modal.style.display = 'flex';
    }

    function renderEditorialProfileModalContent() {
      const modal = document.getElementById('editorialProfileModal');
      if (!modal || !appState.currentUser) return;

      const skaterName = appState.currentUser.skaterName || appState.currentUser.username || 'Skater';
      const username = appState.currentUser.username || '';
      const userId = appState.currentUser.userId || username;
      const contacts = Array.isArray(appState.emergencyContacts) ? appState.emergencyContacts : [];
      const editingContact = appState.editingContactId
        ? contacts.find(c => String(c.id || c.contactId) === String(appState.editingContactId))
        : null;

      modal.innerHTML = `
        <div class="profile-editorial-wrap" style="max-width:540px;">
          <div class="profile-editorial-header">
            <div style="display:flex; align-items:center; gap:12px;">
              <div class="profile-editorial-avatar">🛼</div>
              <div>
                <h2 style="font-family:var(--font-display); font-size:1.25rem; font-weight:800; line-height:1.2;">${escapeProfileHtml(skaterName)}</h2>
                <div class="label-caps" style="color:var(--primary); margin-top:2px;">@${escapeProfileHtml(username)} • ID: ${escapeProfileHtml(userId)}</div>
              </div>
            </div>
            <button type="button" class="cal-nav-btn" onclick="closeEditorialProfilePanel()" style="width:36px; height:36px;" title="Close Profile">✕</button>
          </div>

          <div>
            <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:12px; gap:10px; flex-wrap:wrap;">
              <div>
                <div class="card-title" style="font-size:1rem; margin-bottom:2px;">🚨 Emergency Contacts</div>
                <div style="font-size:0.75rem; color:var(--on-surface-muted);">People to contact in case of injury or emergency</div>
              </div>
              ${!appState.isContactFormOpen ? `
                <button type="button" class="btn btn-sm" onclick="openEmergencyContactForm(null)">+ Add Contact</button>
              ` : ''}
            </div>

            <div class="ec-list">
              ${contacts.length === 0 ? `
                <div class="empty-state" style="padding:20px 12px; border:1px dashed var(--border-razor); border-radius:var(--radius-md);">
                  <div class="empty-text" style="margin-bottom:0;">No emergency contacts added yet.</div>
                </div>
              ` : contacts.map(c => {
                const cid = c.id || c.contactId;
                return `
                  <div class="ec-card">
                    <div style="min-width:0; flex:1;">
                      <div style="font-family:var(--font-display); font-weight:800; font-size:0.95rem; color:var(--on-surface);">
                        ${escapeProfileHtml(c.name)}
                      </div>
                      <div style="font-family:var(--font-mono); font-size:0.72rem; color:var(--primary); margin-top:2px;">
                        ${escapeProfileHtml(c.relationship || 'Contact')} • ${escapeProfileHtml(c.phone)}
                      </div>
                      ${c.notes ? `<div style="font-size:0.78rem; color:var(--on-surface-muted); margin-top:4px;">${escapeProfileHtml(c.notes)}</div>` : ''}
                    </div>
                    <div class="ec-card-actions">
                      <button type="button" class="btn btn-secondary btn-sm" onclick="openEmergencyContactForm('${escapeProfileHtml(cid)}')">Edit</button>
                      <button type="button" class="btn btn-danger btn-sm" onclick="deleteEmergencyContact('${escapeProfileHtml(cid)}')">Delete</button>
                    </div>
                  </div>
                `;
              }).join('')}
            </div>

            ${appState.isContactFormOpen ? `
              <form class="ec-form-box" onsubmit="saveEmergencyContactSubmit(event)">
                <div class="card-title" style="font-size:0.95rem; margin-bottom:12px;">
                  ${editingContact ? 'Edit Emergency Contact' : 'Add Emergency Contact'}
                </div>
                <div class="row-2">
                  <div class="form-group">
                    <label>Full Name</label>
                    <input type="text" id="ecInputName" placeholder="e.g. Jordan Lee" value="${editingContact ? escapeProfileHtml(editingContact.name) : ''}" required>
                  </div>
                  <div class="form-group">
                    <label>Relationship</label>
                    <input type="text" id="ecInputRel" placeholder="e.g. Parent, Coach" value="${editingContact ? escapeProfileHtml(editingContact.relationship) : ''}" required>
                  </div>
                </div>
                <div class="row-2">
                  <div class="form-group">
                    <label>Phone Number</label>
                    <input type="text" id="ecInputPhone" placeholder="e.g. +1 555 234 5678" value="${editingContact ? escapeProfileHtml(editingContact.phone) : ''}" required>
                  </div>
                  <div class="form-group">
                    <label>Notes (Optional)</label>
                    <input type="text" id="ecInputNotes" placeholder="e.g. Primary ICE contact" value="${editingContact ? escapeProfileHtml(editingContact.notes || '') : ''}">
                  </div>
                </div>
                <div style="display:flex; gap:10px; margin-top:8px;">
                  <button type="button" class="btn btn-secondary" onclick="cancelEmergencyContactForm()">Cancel</button>
                  <button type="submit" id="btnSaveEmergencyContact" class="btn">${editingContact ? 'Update Contact' : 'Save Contact'}</button>
                </div>
              </form>
            ` : ''}
          </div>
        </div>
      `;
    }

    function openEmergencyContactForm(contactId) {
      appState.editingContactId = contactId || null;
      appState.isContactFormOpen = true;
      renderEditorialProfileModalContent();
    }

    function cancelEmergencyContactForm() {
      appState.editingContactId = null;
      appState.isContactFormOpen = false;
      renderEditorialProfileModalContent();
    }

    async function saveEmergencyContactSubmit(e) {
      if (e) e.preventDefault();
      if (!appState.currentUser) return;

      const name = (document.getElementById('ecInputName').value || '').trim();
      const relationship = (document.getElementById('ecInputRel').value || '').trim();
      const phone = (document.getElementById('ecInputPhone').value || '').trim();
      const notes = (document.getElementById('ecInputNotes').value || '').trim();

      if (!name || !relationship || !phone) {
        showToast('Please fill in Name, Relationship, and Phone Number.', 'warning');
        return;
      }

      const userKey = getUserStorageSuffix();
      const contactId = appState.editingContactId || ('EC-' + Date.now());
      const contactObj = {
        id: contactId,
        contactId: contactId,
        userId: userKey,
        name,
        relationship,
        phone,
        notes
      };

      const list = Array.isArray(appState.emergencyContacts) ? [...appState.emergencyContacts] : [];
      const existingIdx = list.findIndex(c => String(c.id || c.contactId) === String(contactId));
      if (existingIdx >= 0) list[existingIdx] = contactObj;
      else list.push(contactObj);

      appState.emergencyContacts = list;
      try {
        localStorage.setItem(`rollsync_contacts_${userKey}`, JSON.stringify(list));
      } catch (err) {}

      appState.editingContactId = null;
      appState.isContactFormOpen = false;
      renderEditorialProfileModalContent();
      showToast(existingIdx >= 0 ? 'Emergency contact updated!' : 'Emergency contact added!', 'success');

      if (APPS_SCRIPT_URL && APPS_SCRIPT_URL !== "YOUR_APPS_SCRIPT_WEB_APP_URL") {
        try {
          fetch(APPS_SCRIPT_URL, {
            method: 'POST',
            headers: { 'Content-Type': 'text/plain' },
            body: JSON.stringify({
              action: 'saveEmergencyContact',
              payload: contactObj
            })
          });
        } catch (err) { console.error('Cloud contact save error:', err); }
      }
    }

    async function deleteEmergencyContact(contactId) {
      if (!appState.currentUser) return;
      const userKey = getUserStorageSuffix();
      appState.emergencyContacts = (appState.emergencyContacts || []).filter(
        c => String(c.id || c.contactId) !== String(contactId)
      );
      try {
        localStorage.setItem(`rollsync_contacts_${userKey}`, JSON.stringify(appState.emergencyContacts));
      } catch (err) {}

      renderEditorialProfileModalContent();
      showToast('Emergency contact deleted.', 'success');

      if (APPS_SCRIPT_URL && APPS_SCRIPT_URL !== "YOUR_APPS_SCRIPT_WEB_APP_URL") {
        try {
          fetch(APPS_SCRIPT_URL, {
            method: 'POST',
            headers: { 'Content-Type': 'text/plain' },
            body: JSON.stringify({
              action: 'deleteEmergencyContact',
              payload: { id: contactId, userId: userKey }
            })
          });
        } catch (err) { console.error('Cloud contact delete error:', err); }
      }
    }

    function closeEditorialProfilePanel() {
      const modal = document.getElementById('editorialProfileModal');
      if (modal) modal.style.display = 'none';
    }

    window.hydrateUserPreferencesAndContacts = hydrateUserPreferencesAndContacts;
    window.openEditorialProfilePanel = openEditorialProfilePanel;
    window.closeEditorialProfilePanel = closeEditorialProfilePanel;
    window.openEmergencyContactForm = openEmergencyContactForm;
    window.cancelEmergencyContactForm = cancelEmergencyContactForm;
    window.saveEmergencyContactSubmit = saveEmergencyContactSubmit;
    window.deleteEmergencyContact = deleteEmergencyContact;
// 1. WORLD SKATE STANDARD — DETAILED RULES VIEWER
    function openWorldSkateRulesModal(sectionAnchor) {
      let modal = document.getElementById('worldSkateRulesModal');
      if (!modal) {
        modal = document.createElement('div');
        modal.id = 'worldSkateRulesModal';
        modal.className = 'modal-overlay';
        document.body.appendChild(modal);
      }

      modal.innerHTML = `
        <div class="rulebook-modal-wrap">
          <div style="display:flex; justify-content:space-between; align-items:flex-start; margin-bottom:16px; border-bottom:1px solid var(--border-razor); padding-bottom:12px;">
            <div>
              <h2 style="font-family:var(--font-display); font-size:1.35rem; font-weight:800; color:var(--primary);">📖 World Skate Inline Freestyle Rules 2026</h2>
              <div class="label-caps" style="margin-top:2px;">Freestyle Slalom Classic Official Regulations</div>
            </div>
            <button type="button" class="cal-nav-btn" onclick="closeWorldSkateRulesModal()" style="width:34px; height:34px;">✕</button>
          </div>

          <!-- Section 1: Competition Area -->
          <div class="rule-block">
            <div class="rule-block-title">🏟️ 1. Competition Area &amp; Course Requirements</div>
            <div class="rule-text-content">
              <ul>
                <li><strong>3 Cone Lines</strong> parallel to each other, spaced <strong>2 meters</strong> apart.</li>
                <li><strong>50 cm Line</strong>: 20 Cones (closest to judges).</li>
                <li><strong>80 cm Line</strong>: 20 Cones (center line, base execution standard).</li>
                <li><strong>120 cm Line</strong>: 14 Cones (furthest from judges).</li>
                <li>The center of each cone line must align with the judges' table.</li>
                <li><strong>Course Requirement</strong>: Skaters must perform in all three cone lines and cross every cone interval.</li>
              </ul>
            </div>
          </div>

          <!-- Section 2: Competition Regulations & Starting Order -->
          <div class="rule-block">
            <div class="rule-block-title">📋 2. Competition Regulations &amp; Starting Order</div>
            <div class="rule-text-content">
              <ul>
                <li><strong>Rounds</strong>: Standard single round. Qualification rounds added when skater volume is high. Top-ranked skaters may be prequalified.</li>
                <li><strong>Starting Order</strong>: Determined by latest International World Ranking, lowest ranked performing first. Unranked skaters perform first in random order.</li>
                <li>Qualification and Final performance regulations and grading criteria are identical.</li>
              </ul>
            </div>
          </div>

          <!-- Section 3: Timing -->
          <div class="rule-block">
            <div class="rule-block-title">⏱️ 3. Timing Regulations</div>
            <div class="rule-text-content">
              <ul>
                <li><strong>Allowed Duration</strong>: <strong>105 seconds – 120 seconds</strong> (1 min 45 sec to 2 min).</li>
                <li><strong>Start</strong>: Timing begins when the music starts (music starts when the skater signals readiness).</li>
                <li><strong>End</strong>: Timing stops when the skater signals completion or the music stops.</li>
                <li><strong>Timing Penalty</strong>: Runs finishing under 105s or exceeding 120s receive a <strong>10-point penalty</strong>.</li>
              </ul>
            </div>
          </div>

          <!-- Section 4: Clothing & Performance Behaviour -->
          <div class="rule-block">
            <div class="rule-block-title">🥋 4. Clothing, Behaviour &amp; Music Regulations</div>
            <div class="rule-text-content">
              <ul>
                <li><strong>Clothing</strong>: Must be dignified, appropriate for sport, and not overly revealing. Props are strictly prohibited (results in disqualification).</li>
                <li><strong>Accessories</strong>: Integral costume accessories (hairbands, wristbands) permitted; deliberate removal or throwing constitutes a prop violation.</li>
                <li><strong>Behaviour</strong>: Disrespectful, insulting, or unsportsmanlike movements toward judges result in penalties or disqualification.</li>
                <li><strong>Music Neutrality</strong>: Must respect Olympic Charter Rule 50 (political and religious neutrality; no racist, political, violent, or offensive content). Late music submission incurs a 10-point penalty.</li>
              </ul>
            </div>
          </div>

          <!-- Section 5: Grading & Score (anchor: grading) -->
          <div class="rule-block" id="ruleSectionGrading">
            <div class="rule-block-title">🎯 5. Grading Components &amp; Score (Max 130 Points)</div>
            <div class="rule-text-content">
              <ul>
                <li><strong>Technique Score (10 – 60 Points)</strong>: Evaluates slalom trick difficulty based on the Tricks Matrix, execution speed, continuity, variety across families, and freestyle footwork. Must successfully execute at least <strong>8 tricks</strong>.</li>
                <li><strong>Artistic Score (0 – 70 Points)</strong>: Evaluates body performance/synchronization, musical expression/rhythm matching, and strategic trick management across lines. Guideline range: Technique Score ±10 pts.</li>
                <li><strong>Final Score</strong>: (Technique + Artistic) − Penalty Deductions. Processed using the Victory Point System for judge rankings.</li>
              </ul>
            </div>
          </div>

          <!-- Section 6: Trick Standards & Execution -->
          <div class="rule-block">
            <div class="rule-block-title">⚡ 6. Trick Standard, Minimums &amp; Footwork</div>
            <div class="rule-text-content">
              <ul>
                <li><strong>Minimum Execution</strong>: Non-spinning tricks require at least <strong>4 cones</strong>; spinning tricks require at least <strong>3 rotations</strong>.</li>
                <li><strong>Baseline standard</strong> assumes smoothness and average speed on an <strong>80 cm cone line</strong>.</li>
                <li>Transitions and foot switches between families must be continuous without pauses. Unclear execution, touching during jumps, or loss of trajectory invalidates the trick.</li>
              </ul>
            </div>
          </div>

          <!-- Section 7: Trick Families -->
          <div class="rule-block">
            <div class="rule-block-title">🛼 7. The Five Trick Families</div>
            <div class="rule-text-content">
              <ul>
                <li><strong>Sitting</strong>: Squatting position with waist at or below knee level throughout the cone passage.</li>
                <li><strong>Jumping</strong>: Both feet must be airborne simultaneously during the interval.</li>
                <li><strong>Spinning</strong>: At least one wheel touching while rotating, remaining within the cone line.</li>
                <li><strong>Wheeling</strong>: Linear forward or backward movement with only one wheel touching the ground.</li>
                <li><strong>Others</strong>: Technical slalom patterns, eagles, and footwork outside the four main families.</li>
              </ul>
            </div>
          </div>

          <!-- Section 8: Penalties Reference -->
          <div class="rule-block">
            <div class="rule-block-title">⚠️ 8. Penalties &amp; Deductions Reference</div>
            <div class="rule-text-content">
              <ul>
                <li><strong>Moved/Kicked Cone</strong>: <strong>−1 point</strong> for each cone moved enough to reveal its center point mark.</li>
                <li><strong>Missed Intervals</strong>: <strong>−5 points</strong> if more than 5 intervals are missed during the run.</li>
                <li><strong>Loss of Balance</strong>: <strong>−0.5 to −1.5 points</strong> per occurrence.</li>
                <li><strong>Falls</strong>: <strong>−2 points</strong> (light fall) to <strong>−5 points</strong> (heavy impact fall).</li>
                <li><strong>Missing Tricks / Families</strong>: <strong>−2 points</strong> per trick under 8; <strong>−3 points</strong> per missing required trick family.</li>
                <li><strong>Internal Interruption</strong>: <strong>−5 points</strong> (performance judged up to stopping point).</li>
              </ul>
            </div>
          </div>
        </div>
      `;

      modal.style.display = 'flex';

      if (sectionAnchor === 'grading') {
        setTimeout(() => {
          const el = document.getElementById('ruleSectionGrading');
          if (el) el.scrollIntoView({ behavior: 'smooth' });
        }, 100);
      }
    }

    function closeWorldSkateRulesModal() {
      const modal = document.getElementById('worldSkateRulesModal');
      if (modal) modal.style.display = 'none';
    }

    // 2. TRICKS MATRIX — OFFICIAL IMAGE VIEWER
    function openMatrixImageModal() {
      let modal = document.getElementById('matrixImageModal');
      if (!modal) {
        modal = document.createElement('div');
        modal.id = 'matrixImageModal';
        modal.className = 'modal-overlay';
        document.body.appendChild(modal);
      }

      modal.innerHTML = `
        <div class="matrix-image-modal-wrap">
          <div style="display:flex; justify-content:space-between; align-items:center; border-bottom:1px solid var(--border-razor); padding-bottom:12px;">
            <div style="text-align:left;">
              <h2 style="font-family:var(--font-display); font-size:1.25rem; font-weight:800; color:var(--primary);">📊 Freestyle Slalom Tricks Matrix 2026</h2>
              <div class="label-caps" style="margin-top:2px;">Appendix A: Official Difficulty &amp; Family Ratings</div>
            </div>
            <button type="button" class="cal-nav-btn" onclick="closeMatrixImageModal()" style="width:34px; height:34px;">✕</button>
          </div>

          <div class="matrix-img-container">
            <img src="assets/trickmatrix.png" class="matrix-full-img" alt="Official Freestyle Slalom Tricks Matrix 2026" onerror="this.alt='Matrix image not found at assets/trickmatrix.png';">
          </div>
        </div>
      `;

      modal.style.display = 'flex';
    }

    function closeMatrixImageModal() {
      const modal = document.getElementById('matrixImageModal');
      if (modal) modal.style.display = 'none';
    }

    window.openWorldSkateRulesModal = openWorldSkateRulesModal;
    window.closeWorldSkateRulesModal = closeWorldSkateRulesModal;
    window.openMatrixImageModal = openMatrixImageModal;
    window.closeMatrixImageModal = closeMatrixImageModal;

    function openSkaterProfileModal() {
      if (!appState.currentUser) return;
      let modal = document.getElementById('skaterProfileModal');
      if (!modal) {
        modal = document.createElement('div');
        modal.id = 'skaterProfileModal';
        modal.className = 'modal-overlay';
        document.body.appendChild(modal);
      }

      const skaterName = appState.currentUser.skaterName || appState.currentUser.username || 'Skater';
      const userSessions = typeof getUserFilteredSessions === 'function' ? getUserFilteredSessions() : appState.sessions;

      const trainingDays = new Set(userSessions.filter(s => (s.sessionType || s.sessiontype) !== 'Rest' && (s.trickName || s.trickname) !== 'Rest Day').map(s => s.date).filter(Boolean)).size;
      const uniqueDays = new Set(userSessions.map(s => s.date).filter(Boolean)).size;
      const totalTricks = userSessions.filter(s => (s.sessionType || s.sessiontype) === 'Single').length;
      const totalCombos = userSessions.filter(s => (s.sessionType || s.sessiontype) === 'Combo').length;
      const uniqueTricks = new Set(userSessions.map(s => s.trickName || s.trickname).filter(Boolean)).size;
      const totalCompletedCones = userSessions.reduce((acc, curr) => acc + Number(curr.completedCones || curr.completedcones || 0), 0);

      const streaks = typeof calculateSkaterStreaks === 'function' ? calculateSkaterStreaks() : { current: 0, longest: 0 };

      // Calculate Milestones
      const milestoneDefinitions = [
        { id: 'm1', icon: '🎉', title: 'First Training Session', desc: 'Log your very first practice session', achieved: totalSessions >= 1 },
        { id: 'm2', icon: '🏆', title: '10 Training Sessions', desc: 'Complete 10 logged sessions', achieved: totalSessions >= 10 },
        { id: 'm3', icon: '🚀', title: '50 Training Sessions', desc: 'Reach 50 practice sessions milestone', achieved: totalSessions >= 50 },
        { id: 'm4', icon: '🔥', title: '3-Day Streak', desc: 'Train for 3 consecutive days', achieved: streaks.longest >= 3 },
        { id: 'm5', icon: '🔥', title: '7-Day Streak', desc: 'Maintain a 1-week continuous streak', achieved: streaks.longest >= 7 },
        { id: 'm6', icon: '🔥', title: '30-Day Master Streak', desc: 'Log training for 30 consecutive days', achieved: streaks.longest >= 30 },
        { id: 'm7', icon: '🛼', title: '10 Tricks Practiced', desc: 'Practice 10 unique trick drills', achieved: uniqueTricks >= 10 },
        { id: 'm8', icon: '🛼', title: '25 Tricks Practiced', desc: 'Add 25 unique items to My Tricks', achieved: uniqueTricks >= 25 },
        { id: 'm9', icon: '⚡', title: '100 Cones Conquered', desc: 'Accumulate 100 successfully completed cones', achieved: totalCompletedCones >= 100 },
        { id: 'm10', icon: '⚡', title: '500 Cones Conquered', desc: 'Accumulate 500 successfully completed cones', achieved: totalCompletedCones >= 500 },
        { id: 'm11', icon: '🎯', title: '10 Training Days', desc: 'Log practice across 10 unique days', achieved: uniqueDays >= 10 },
        { id: 'm12', icon: '🎯', title: '30 Training Days', desc: 'Log practice across 30 unique days', achieved: uniqueDays >= 30 }
      ];

      const achievedCount = milestoneDefinitions.filter(m => m.achieved).length;

      modal.innerHTML = `
        <div class="glass-card" style="max-width:540px; width:100%;">
          <div class="card-title">
            <span>👤 Skater Profile</span>
            <button type="button" onclick="closeSkaterProfileModal()" style="background:none; border:none; color:var(--on-surface-muted); font-size:1.2rem; cursor:pointer;">✕</button>
          </div>

          <div style="display:flex; align-items:center; gap:14px; margin-bottom:16px;">
            <div style="width:52px; height:52px; border-radius:50%; background:var(--primary-dark); border:2px solid var(--primary); display:flex; align-items:center; justify-content:center; font-size:1.6rem;">
              🛼
            </div>
            <div>
              <h3 style="font-size:1.2rem; font-weight:800;">${skaterName}</h3>
              <div class="label-caps" style="color:var(--primary);">Protocol ID: ${appState.currentUser.username || skaterName}</div>
            </div>
          </div>

          <div class="metrics-grid" style="grid-template-columns:repeat(3, 1fr); margin-bottom:16px;">
            <div class="metric-card" style="padding:10px;">
              <div class="metric-label">Sessions</div>
              <div class="metric-value" style="font-size:1.2rem;">${trainingDays}</div>
            </div>
            <div class="metric-card" style="padding:10px;">
              <div class="metric-label">Active Days</div>
              <div class="metric-value" style="font-size:1.2rem;">${uniqueDays}</div>
            </div>
            <div class="metric-card" style="padding:10px;">
              <div class="metric-label">Max Streak</div>
              <div class="metric-value" style="font-size:1.2rem;">${streaks.longest}d</div>
            </div>
          </div>

          <div>
            <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:4px;">
              <span class="card-title" style="margin-bottom:0; font-size:0.95rem;">🎖️ Journey Milestones</span>
              <span class="badge badge-combo">${achievedCount} / ${milestoneDefinitions.length} Unlocked</span>
            </div>

            <div class="milestones-grid">
              ${milestoneDefinitions.map(m => `
                <div class="milestone-card ${m.achieved ? 'achieved' : 'locked'}">
                  <div class="milestone-badge">${m.icon}</div>
                  <div>
                    <div class="milestone-text-title">${m.title}</div>
                    <div class="milestone-text-desc">${m.achieved ? '✓ Achieved' : m.desc}</div>
                  </div>
                </div>
              `).join('')}
            </div>
          </div>
        </div>
      `;

      modal.style.display = 'flex';
    }

    function closeSkaterProfileModal() {
      const modal = document.getElementById('skaterProfileModal');
      if (modal) modal.style.display = 'none';
    }


    function resolveEffectiveTheme(themeMode) {
      if (themeMode === 'system') {
        return (window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches) ? 'dark' : 'light';
      }
      return themeMode === 'light' ? 'light' : 'dark';
    }

    function applyTheme(themeMode) {
      const mode = (themeMode === 'system' || themeMode === 'light' || themeMode === 'dark') ? themeMode : 'dark';
      const resolvedTheme = resolveEffectiveTheme(mode);

      document.documentElement.setAttribute('data-theme', resolvedTheme);
      localStorage.setItem('slalom_theme_mode', mode);
      localStorage.setItem('slalom_theme', resolvedTheme);
      if (!appState.settings) appState.settings = {};
      appState.settings.theme = mode;

      const isDark = resolvedTheme === 'dark';
      Chart.defaults.color = isDark ? '#83958c' : '#52635a';
      Chart.defaults.borderColor = isDark ? 'rgba(255, 255, 255, 0.08)' : 'rgba(0, 0, 0, 0.08)';

      const dashTab = document.getElementById('tab-dashboard');
      if (appState.currentUser && dashTab && dashTab.classList.contains('active')) {
        if (typeof updateSkaterHeroBanner === 'function') updateSkaterHeroBanner();
        if (typeof renderTrainingCalendar === 'function') renderTrainingCalendar();
        if (typeof renderAnalytics === 'function') renderAnalytics();
      }

      const settingsTab = document.getElementById('tab-settings');
      if (settingsTab && settingsTab.classList.contains('active')) {
        renderSettingsPage();
      }
    }

    function applyAccent(accentKey) {
      const allowed = ['original', 'blue', 'red', 'orange'];
      const accent = allowed.includes(accentKey) ? accentKey : 'original';

      document.documentElement.setAttribute('data-accent', accent);
      localStorage.setItem('slalom_accent_color', accent);
      if (!appState.settings) appState.settings = {};
      appState.settings.accent = accent;

      const dashTab = document.getElementById('tab-dashboard');
      if (appState.currentUser && dashTab && dashTab.classList.contains('active')) {
        if (typeof renderAnalytics === 'function') renderAnalytics();
      }

      const settingsTab = document.getElementById('tab-settings');
      if (settingsTab && settingsTab.classList.contains('active')) {
        renderSettingsPage();
      }
    }

    async function persistUserSettingsToCloud() {
      if (!appState.currentUser) return;
      const userKey = getUserStorageSuffix();
      try {
        localStorage.setItem(`rollsync_settings_${userKey}`, JSON.stringify(appState.settings));
      } catch (e) {}

      if (APPS_SCRIPT_URL && APPS_SCRIPT_URL !== "YOUR_APPS_SCRIPT_WEB_APP_URL") {
        try {
          fetch(APPS_SCRIPT_URL, {
            method: 'POST',
            headers: { 'Content-Type': 'text/plain' },
            body: JSON.stringify({
              action: 'saveUserSettings',
              payload: {
                userId: userKey,
                theme: appState.settings.theme,
                accent: appState.settings.accent
              }
            })
          });
        } catch (err) { console.error('Cloud settings sync error:', err); }
      }
    }

    function setAppTheme(themeMode) {
      applyTheme(themeMode);
      persistUserSettingsToCloud();
    }

    function setAppAccent(accentKey) {
      applyAccent(accentKey);
      persistUserSettingsToCloud();
    }

    function toggleTheme() {
      const current = document.documentElement.getAttribute('data-theme') || 'dark';
      setAppTheme(current === 'light' ? 'dark' : 'light');
    }

    function renderSettingsPage() {
      const container = document.getElementById('pageContainer');
      if (!container) return;

      const activeTheme = (appState.settings && appState.settings.theme) || localStorage.getItem('slalom_theme_mode') || 'dark';
      const activeAccent = (appState.settings && appState.settings.accent) || localStorage.getItem('slalom_accent_color') || 'original';

      const accents = [
        { key: 'original', label: 'Original', swatch: '#00ffc2' },
        { key: 'blue', label: 'Blue', swatch: '#3b82f6' },
        { key: 'red', label: 'Red', swatch: '#ef4444' },
        { key: 'orange', label: 'Orange', swatch: '#f97316' }
      ];

      container.innerHTML = `
        <div id="tab-settings" class="tab-content active">
          <div class="settings-section-card">
            <div class="card-title">🎨 Appearance</div>

            <div class="settings-group-label">Theme</div>
            <div class="theme-segmented-group" role="group" aria-label="Theme selection">
              <button type="button" class="theme-seg-btn ${activeTheme === 'system' ? 'active' : ''}" onclick="setAppTheme('system')">
                <span>💻</span><span>System</span>
              </button>
              <button type="button" class="theme-seg-btn ${activeTheme === 'light' ? 'active' : ''}" onclick="setAppTheme('light')">
                <span>☀️</span><span>Light</span>
              </button>
              <button type="button" class="theme-seg-btn ${activeTheme === 'dark' ? 'active' : ''}" onclick="setAppTheme('dark')">
                <span>🌙</span><span>Dark</span>
              </button>
            </div>

            <div class="settings-group-label">Accent Colour</div>
            <div class="accent-grid" role="group" aria-label="Accent colour selection">
              ${accents.map(a => `
                <button type="button" class="accent-option-btn ${activeAccent === a.key ? 'active' : ''}" onclick="setAppAccent('${a.key}')">
                  <span class="accent-swatch" style="background:${a.swatch};"></span>
                  <span style="flex:1;">${a.label}</span>
                  ${activeAccent === a.key ? '<span style="color:var(--primary); font-weight:800;">✓</span>' : ''}
                </button>
              `).join('')}
            </div>
          </div>

          <div class="settings-section-card">
            <div class="card-title">ℹ️ About</div>
            <div class="about-row">
              <span style="color:var(--on-surface-muted); font-weight:600;">App Version</span>
              <span style="font-family:var(--font-mono); font-weight:700; color:var(--primary);">${ROLLSYNC_APP_VERSION}</span>
            </div>
          </div>
        </div>
      `;
    }

    window.applyAccent = applyAccent;
    window.setAppTheme = setAppTheme;
    window.setAppAccent = setAppAccent;
    window.renderSettingsPage = renderSettingsPage;


    function showToast(message, type = 'warning') {
      const container = document.getElementById('toastContainer');
      if (!container) return;
      const toast = document.createElement('div');
      toast.className = `toast toast-${type}`;
      toast.innerHTML = `<span>${type === 'success' ? '⚡' : type === 'error' ? '🚨' : '⚠️'}</span><span>${message}</span>`;
      container.appendChild(toast);
      setTimeout(() => {
        toast.style.opacity = '0';
        toast.style.transform = 'translateY(-10px)';
        setTimeout(() => toast.remove(), 300);
      }, 3500);
    }


    function togglePasswordVisibility() {
      const pwd = document.getElementById('authPassword');
      if (pwd) pwd.type = pwd.type === 'password' ? 'text' : 'password';
    }


    function switchAuthMode(mode) {
      appState.authMode = mode;
      const isReg = mode === 'register';

      safeSetTextContent('authHeadingText', isReg ? 'Create Skater Account' : 'Sign In');
      safeSetTextContent('authSubtitleText', isReg ? 'Set up your skater profile' : 'Access your skater account and training logs');
      safeSetTextContent('authSwitchPrompt', isReg ? 'Already have an account?' : "Don't have an account?");
      safeSetTextContent('authSwitchBtn', isReg ? 'Log In' : 'Sign Up');

      const skaterField = document.getElementById('skaterNameField');
      if (skaterField) skaterField.style.display = isReg ? 'block' : 'none';

      safeSetInnerHTML('authSubmitBtn', `<span>${isReg ? 'Create Account' : 'Log In'}</span>`);
    }


    function onAuthSuccess() {
      const overlay = document.getElementById('authOverlay');
      if (overlay) overlay.style.display = 'none';

      const skaterName = (appState.currentUser && (appState.currentUser.skaterName || appState.currentUser.username)) || 'Skater';
      safeSetTextContent('headerSkaterName', skaterName);

      const logSkater = document.getElementById('logSkater');
      if (logSkater) logSkater.value = skaterName;

      if (typeof populateProgressTrickFilter === 'function') {
        populateProgressTrickFilter();
      }
      if (typeof initSessionItems === 'function') {
        initSessionItems();
      }

      switchTab('dashboard');
      setTimeout(syncAllNavGliders, 150);
    }

    function logout() {
      closeEditorialProfilePanel();
      appState.currentUser = null;
      appState.sessions = [];
      appState.customTricks = [];
      appState.emergencyContacts = [];

      const u = document.getElementById('authUsername');
      if (u) u.value = '';
      const p = document.getElementById('authPassword');
      if (p) p.value = '';
      const s = document.getElementById('authSkaterName');
      if (s) s.value = '';

      const pageContainer = document.getElementById('pageContainer');
      if (pageContainer) pageContainer.innerHTML = '';

      safeSetTextContent('headerSkaterName', 'Skater: -');

      const overlay = document.getElementById('authOverlay');
      if (overlay) overlay.style.display = 'flex';

      showToast('Logged out of RollSync.', 'success');
    }

function updateNavGlider(containerId, gliderId, activeItemSelector) {
  const container = document.getElementById(containerId);
  const glider = document.getElementById(gliderId);
  if (!container || !glider) return;

  const activeItem = container.querySelector(activeItemSelector);
  if (!activeItem || activeItem.offsetWidth === 0) {
    glider.style.opacity = '0';
    return;
  }

  // Calculate subpixel geometry relative to container inner padding-box
  const containerRect = container.getBoundingClientRect();
  const itemRect = activeItem.getBoundingClientRect();

  const leftOffset = Math.round(itemRect.left - containerRect.left);
  const topOffset = Math.round(itemRect.top - containerRect.top);
  const width = Math.round(itemRect.width);
  const height = Math.round(itemRect.height);

  glider.style.width = `${width}px`;
  glider.style.height = `${height}px`;
  glider.style.transform = `translate3d(${leftOffset}px, ${topOffset}px, 0)`;
  glider.style.opacity = '1';
}

function syncAllNavGliders() {
  updateNavGlider('mobileBottomNavContainer', 'mobileNavGlider', '.nav-item.active');
}

window.addEventListener('resize', () => {
  syncAllNavGliders();
});

async function switchTab(tabId, el) {
  const pageMap = {
    dashboard: 'dashboard',
    log: 'training',
    calc: 'combo-calculator',
    history: 'history',
    tricks: 'custom-tricks',
    settings: 'settings'
  };
  const page = pageMap[tabId];
  if (!page) return;

  // Instant scroll to top on page transition
  window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
  document.documentElement.scrollTop = 0;
  document.body.scrollTop = 0;

  document.querySelectorAll('.bottom-nav .nav-item').forEach(n => n.classList.remove('active'));
  const mobNavEl = document.getElementById(`mobNav-${tabId}`);
  if (mobNavEl) {
    mobNavEl.classList.add('active');
  } else {
    const indexMap = { dashboard: 0, log: 1, history: 2, tricks: 3, settings: 4 };
    const navItems = document.querySelectorAll('.bottom-nav .nav-item');
    if (indexMap[tabId] !== undefined && navItems[indexMap[tabId]]) {
      navItems[indexMap[tabId]].classList.add('active');
    }
  }

  // Trigger fluid spring animation to the selected tab
  requestAnimationFrame(() => {
    syncAllNavGliders();
  });

  const container = document.getElementById('pageContainer');
  if (!container) return;

  if (tabId === 'settings') {
    container.dataset.page = 'settings';
    renderSettingsPage();
    return;
  }

  try {
    container.innerHTML = `
      <div class="skeleton-card">
        <div class="skeleton skeleton-title"></div>
        <div class="skeleton skeleton-text"></div>
        <div class="skeleton skeleton-text" style="width:80%;"></div>
      </div>
      <div class="skeleton-card">
        <div class="skeleton skeleton-title" style="width:40%;"></div>
        <div class="skeleton skeleton-text"></div>
        <div class="skeleton skeleton-text" style="width:65%;"></div>
      </div>
    `;

    // First try the root directory, fallback to pages/ if deployed in subfolders
    let response = await fetch(`${page}.html`, { cache: 'no-store' });
    if (!response.ok) {
      response = await fetch(`pages/${page}.html`, { cache: 'no-store' });
    }
    if (!response.ok) throw new Error(`Failed to load ${page}.html (${response.status})`);
    container.innerHTML = await response.text();
    container.dataset.page = tabId;

    const tabContent = container.querySelector('.tab-content');
    if (tabContent) tabContent.classList.add('active');

    // Initialize controls belonging to the newly loaded page.
    // Initialize controls belonging to the newly loaded page.
    if (tabId === 'log') {
      const todayIso = new Date().toISOString().split('T')[0];
      const logDateEl = document.getElementById('logDate');
      if (logDateEl) {
        logDateEl.max = todayIso;
        if (!logDateEl.value) logDateEl.value = todayIso;
      }
      const logRestDateEl = document.getElementById('logRestDate');
      if (logRestDateEl) {
        logRestDateEl.max = todayIso;
        if (!logRestDateEl.value) logRestDateEl.value = todayIso;
      }
      const logSkater = document.getElementById('logSkater');
      if (logSkater) {
        if (appState.currentUser && (appState.currentUser.skaterName || appState.currentUser.username)) {
          logSkater.value = appState.currentUser.skaterName || appState.currentUser.username;
        } else {
          logSkater.value = '';
        }
      }

      if (!appState.sessionItems || appState.sessionItems.length === 0) {
        if (typeof initSessionItems === 'function') {
          initSessionItems();
        } else {
          appState.sessionItems = [];
          if (typeof renderSessionItems === 'function') renderSessionItems();
        }
      } else {
        if (typeof renderSessionItems === 'function') renderSessionItems();
      }
    }
    if (tabId === 'dashboard') {
      const progMonthEl = document.getElementById('progMonth');
      if (progMonthEl && !progMonthEl.value) progMonthEl.value = new Date().toISOString().slice(0, 7);
      populateProgressTrickFilter();
      renderAnalytics();
    }
    if (tabId === 'history') renderHistory();
    if (tabId === 'tricks') renderCustomTricksList();
    if (tabId === 'calc') renderCalcSlots();

    // Re-apply theme preference & accent after injecting page markup.
    const themeMode = (appState.settings && appState.settings.theme) || localStorage.getItem('slalom_theme_mode') || 'dark';
    const accentKey = (appState.settings && appState.settings.accent) || localStorage.getItem('slalom_accent_color') || 'original';
    applyTheme(themeMode);
    applyAccent(accentKey);
  } catch (error) {
    console.error('Page load error:', error);
    container.innerHTML = `<div class="glass-card empty-state"><div class="empty-icon">⚠️</div><div class="empty-text">Could not load this section. Please run the project through a local web server such as VS Code Live Server.</div></div>`;
  }
}


    function getAllTricks() {
      if (!appState.currentUser) return PREDEFINED_TRICKS;
      const userCustom = appState.customTricks.filter(t => 
        String(t.skaterName || t.skatername).toLowerCase() === String(appState.currentUser.skaterName).toLowerCase()
      );
      return [...PREDEFINED_TRICKS, ...userCustom];
    }

// QUICK TRAIN POPUP SYSTEM
let quickTrainType = 'single';

function openQuickTrainModal() {
  if (!appState.currentUser) {
    showToast('Please sign in to log a practice.', 'warning');
    return;
  }
  const modal = document.getElementById('quickTrainModal');
  if (!modal) return;

  setQuickTrainType('single');
  populateQuickTrainSelects();
  modal.style.display = 'flex';
}

function closeQuickTrainModal() {
  const modal = document.getElementById('quickTrainModal');
  if (modal) modal.style.display = 'none';
}

function setQuickTrainType(type) {
  quickTrainType = type;
  const isSingle = type === 'single';

  const btnSingle = document.getElementById('btnQtTypeSingle');
  const btnCombo = document.getElementById('btnQtTypeCombo');
  const singleGroup = document.getElementById('qtSingleSelectGroup');
  const comboGroup = document.getElementById('qtComboInputGroup');

  if (btnSingle && btnCombo) {
    btnSingle.style.borderColor = isSingle ? 'var(--primary)' : 'var(--border-razor)';
    btnSingle.style.color = isSingle ? 'var(--primary)' : 'var(--on-surface)';
    btnCombo.style.borderColor = !isSingle ? 'var(--primary)' : 'var(--border-razor)';
    btnCombo.style.color = !isSingle ? 'var(--primary)' : 'var(--on-surface)';
  }

  if (singleGroup) singleGroup.style.display = isSingle ? 'block' : 'none';
  if (comboGroup) comboGroup.style.display = isSingle ? 'none' : 'block';

  const conesGroup = document.getElementById('qtTargetConesGroup');
  if (conesGroup) conesGroup.style.display = isSingle ? 'block' : 'none';
}

function populateQuickTrainSelects() {
  const allTricks = getAllTricks();
  const trickSelect = document.getElementById('qtTrickSelect');
  const cb1 = document.getElementById('qtComboTrick1');
  const cb2 = document.getElementById('qtComboTrick2');

  const optionsHtml = '<option value="" disabled selected>-- Choose trick --</option>' +
    allTricks.map(t => `<option value="${t.name || t.trickname}">${t.name || t.trickname} (${t.category})</option>`).join('');

  if (trickSelect) trickSelect.innerHTML = optionsHtml;
  if (cb1) cb1.innerHTML = optionsHtml;
  if (cb2) cb2.innerHTML = optionsHtml;
}

function filterQuickTrainTricks(query) {
  const allTricks = getAllTricks();
  const trickSelect = document.getElementById('qtTrickSelect');
  if (!trickSelect) return;

  const filtered = allTricks.filter(t => matchTrickKeywords(t.name || t.trickname, query));
  trickSelect.innerHTML = '<option value="" disabled selected>-- Choose trick --</option>' +
    filtered.map(t => `<option value="${t.name || t.trickname}">${t.name || t.trickname} (${t.category})</option>`).join('');
}

function onQuickTrainTrickSelect(name) {
  // auto-adjust cones label if spinning
  const allTricks = getAllTricks();
  const t = allTricks.find(x => (x.name || x.trickname) === name);
  const conesInput = document.getElementById('qtTargetCones');
  if (conesInput && t) {
    conesInput.value = t.category === 'SPINNING' ? '10' : '20';
  }
}

async function handleQuickTrainSubmit(e) {
  if (e) e.preventDefault();
  const btn = document.getElementById('btnQuickTrainSubmit');
  if (appState.isQuickTraining) return;

  const isCombo = quickTrainType === 'combo';
  let trickName = '';
  let category = 'OTHERS';
  let family = 'Custom';

  const allTricks = getAllTricks();

  if (!isCombo) {
    const sel = document.getElementById('qtTrickSelect');
    trickName = sel ? sel.value : '';
    if (!trickName) {
      showToast('Please choose a trick.', 'warning');
      return;
    }
    const found = allTricks.find(t => (t.name || t.trickname) === trickName);
    if (found) {
      category = found.category || 'OTHERS';
      family = found.family || 'Custom';
    }
  } else {
    const cb1 = document.getElementById('qtComboTrick1').value;
    const cb2 = document.getElementById('qtComboTrick2').value;
    const customCb = document.getElementById('qtComboCustomName').value.trim();

    if (customCb) {
      trickName = customCb;
    } else if (cb1 && cb2) {
      trickName = `${cb1} → ${cb2}`;
    } else {
      showToast('Please pick 2 combo tricks or type a combo name.', 'warning');
      return;
    }
  }

  const targetAttempts = parseInt(document.getElementById('qtTargetAttempts').value, 10) || 10;
  const completedAttempts = parseInt(document.getElementById('qtCompletedAttempts').value, 10) || 0;
  const targetCones = isCombo ? 0 : (parseInt(document.getElementById('qtTargetCones').value, 10) || 20);
  const completedCones = isCombo ? 0 : (parseInt(document.getElementById('qtCompletedCones').value, 10) || 0);
  const falls = parseInt(document.getElementById('qtFalls').value, 10) || 0;

  const todayIso = new Date().toISOString().split('T')[0];
  const activeSkater = appState.currentUser.skaterName || appState.currentUser.username;
  const activeUserId = String(appState.currentUser.userId || activeSkater).toLowerCase();
  const sessionId = 'SESS-' + Date.now();

  const calcRate = isCombo
    ? (targetAttempts > 0 ? parseFloat(((completedAttempts / targetAttempts) * 100).toFixed(1)) : 0)
    : (targetCones > 0 ? parseFloat(((completedCones / targetCones) * 100).toFixed(1)) : 0);

  const newRecord = {
    sessionId,
    date: todayIso,
    sessionType: isCombo ? 'Combo' : 'Single',
    skaterName: activeSkater,
    userId: activeUserId,
    trickName: trickName,
    category: category,
    family: family,
    targetCones: targetCones,
    completedCones: completedCones,
    missedCones: Math.max(0, targetCones - completedCones),
    targetAttempts: targetAttempts,
    completedAttempts: completedAttempts,
    falls: falls,
    successRate: calcRate,
    connectedCompletion: isCombo ? `${calcRate}%` : 'N/A',
    notes: 'Quick Train Log'
  };

  appState.isQuickTraining = true;
  if (btn) {
    btn.disabled = true;
    btn.innerHTML = '<span>⏳ Saving...</span>';
  }

  const saveOperation = async () => {
    if (APPS_SCRIPT_URL && APPS_SCRIPT_URL !== "YOUR_APPS_SCRIPT_WEB_APP_URL") {
      const res = await fetch(APPS_SCRIPT_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain' },
        body: JSON.stringify({
          action: 'logSession',
          payload: {
            sessionId: sessionId,
            date: todayIso,
            skaterName: activeSkater,
            userId: activeUserId,
            username: appState.currentUser.username,
            sessionNotes: 'Quick Train Log',
            items: [newRecord]
          }
        })
      });
      return await res.json();
    }
    return { status: 'success' };
  };

  try {
    await executeWithTimeout(saveOperation, 12000, 'Saving Quick Practice');
    appState.sessions.unshift(newRecord);
    closeQuickTrainModal();
    showToast(`Quick Practice saved: ${trickName}!`, 'success');

    if (typeof renderAnalytics === 'function') renderAnalytics();
    if (typeof renderHistory === 'function') renderHistory();
  } catch (err) {
    console.error('Quick train failed:', err);
    showOperationFailureModal(
      err.isTimeout ? 'Saving practice timed out. Please check connection and try again.' : 'Could not save practice to cloud.',
      () => handleQuickTrainSubmit(null)
    );
  } finally {
    appState.isQuickTraining = false;
    if (btn) {
      btn.disabled = false;
      btn.innerHTML = '<span>Save Practice</span>';
    }
  }
}

window.openQuickTrainModal = openQuickTrainModal;
window.closeQuickTrainModal = closeQuickTrainModal;
window.setQuickTrainType = setQuickTrainType;
window.populateQuickTrainSelects = populateQuickTrainSelects;
window.filterQuickTrainTricks = filterQuickTrainTricks;
window.onQuickTrainTrickSelect = onQuickTrainTrickSelect;
window.handleQuickTrainSubmit = handleQuickTrainSubmit;
