// Training session functionality.

    function initSessionItems() {
      if (!appState.sessionItems) appState.sessionItems = [];
      appState.sessionItems = [];
      if (typeof renderSessionItems === 'function') {
        renderSessionItems();
      }
    }

    // Attach to window immediately so other scripts can access it regardless of script execution order
    window.initSessionItems = initSessionItems;

    function toggleSessionItemCollapse(idx) {
      if (appState.sessionItems[idx]) {
        appState.sessionItems[idx].isCollapsed = !appState.sessionItems[idx].isCollapsed;
        renderSessionItems();
      }
    }

    function addSessionItem(type) {
      const id = Date.now() + Math.random();
      if (type === 'single') {
        appState.sessionItems.push({
          id,
          type: 'single',
          isCollapsed: false,
          trickName: '',
          category: '',
          family: '',
          targetCones: '',
          targetAttempts: 10,
          totalAttemptsTaken: 10,
          notes: '',
          searchFilter: ''
        });
      } else {
        appState.sessionItems.push({
          id,
          type: 'combo',
          isCollapsed: false,
          trickName: '',
          slots: [
            { categoryFilter: 'ALL', familyFilter: 'ALL', searchFilter: '', selectedTrick: '', cones: '', category: '', family: '' },
            { categoryFilter: 'ALL', familyFilter: 'ALL', searchFilter: '', selectedTrick: '', cones: '', category: '', family: '' }
          ],
          targetAttempts: 10,
          totalAttemptsTaken: 10,
          notes: ''
        });
      }
      renderSessionItems();
    }

    function calculateCoachSuccessRate(targetAttempts, totalAttemptsTaken) {
      const target = Number(targetAttempts) || 0;
      const taken = Number(totalAttemptsTaken) || 0;
      if (target <= 0 || taken <= 0 || taken < target) return 0;
      return Math.min(100, parseFloat(((target / taken) * 100).toFixed(2)));
    }

    function onAttemptInputChange(idx, field, rawVal) {
      const item = appState.sessionItems[idx];
      if (!item) return;

      const numVal = rawVal === '' ? '' : parseInt(rawVal, 10);

      if (field === 'targetAttempts') {
        item.targetAttempts = numVal === '' ? '' : Math.max(1, numVal || 1);
        // If total attempts taken is smaller than target, automatically bump it
        if (item.totalAttemptsTaken !== '' && Number(item.totalAttemptsTaken) < Number(item.targetAttempts)) {
          item.totalAttemptsTaken = item.targetAttempts;
          const takenInput = document.getElementById(`itemTotalAttemptsTaken_${idx}`);
          if (takenInput) takenInput.value = item.totalAttemptsTaken;
        }
      } else if (field === 'totalAttemptsTaken') {
        item.totalAttemptsTaken = numVal === '' ? '' : Math.max(1, numVal || 1);
      }

      updateAttemptProgressBar(idx);
    }

    // Check session date
      if (!date) {
        showToast('Please select a valid training date.', 'warning');
        return false;
      }

      // Check all items for completeness and validity
      for (let i = 0; i < appState.sessionItems.length; i++) {
        const item = appState.sessionItems[i];
        const itemNum = i + 1;
        const isCombo = item.type === 'combo';

        if (!isCombo) {
          // 1. Trick selection
          if (!item.trickName || item.trickName.trim() === '') {
            showToast(`Item #${itemNum}: Please choose a trick from the dropdown.`, 'warning');
            return false;
          }

          // 2. Target Cones
          if (item.targetCones === '' || item.targetCones === undefined || item.targetCones === null) {
            showToast(`Item #${itemNum} (${item.trickName}): Target Cones cannot be empty.`, 'warning');
            return false;
          }
          const tCones = Number(item.targetCones);
          if (isNaN(tCones) || tCones <= 0) {
            showToast(`Item #${itemNum} (${item.trickName}): Target Cones must be a number greater than 0.`, 'warning');
            return false;
          }

          // 3. Target Attempts
          if (item.targetAttempts === '' || item.targetAttempts === undefined || item.targetAttempts === null) {
            showToast(`Item #${itemNum} (${item.trickName}): Target Attempts cannot be empty.`, 'warning');
            return false;
          }
          const tAtt = Number(item.targetAttempts);
          if (isNaN(tAtt) || tAtt <= 0) {
            showToast(`Item #${itemNum} (${item.trickName}): Target Attempts must be greater than 0.`, 'warning');
            return false;
          }

          // 4. Total Attempts Taken
          if (item.totalAttemptsTaken === '' || item.totalAttemptsTaken === undefined || item.totalAttemptsTaken === null) {
            showToast(`Item #${itemNum} (${item.trickName}): Total Attempts Taken cannot be empty.`, 'warning');
            return false;
          }
          const taken = Number(item.totalAttemptsTaken);
          if (isNaN(taken) || taken <= 0) {
            showToast(`Item #${itemNum} (${item.trickName}): Total Attempts Taken must be greater than 0.`, 'warning');
            return false;
          }

          // 5. Total Taken must be >= Target Attempts
          if (taken < tAtt) {
            showToast(`Item #${itemNum} (${item.trickName}): Total Attempts Taken (${taken}) cannot be less than Target Attempts (${tAtt}).`, 'warning');
            return false;
          }

        } else {
          // Combo Sequence Validations
          const slots = item.slots || [];
          if (slots.length < 2) {
            showToast(`Combo #${itemNum}: A combo requires at least 2 trick positions.`, 'warning');
            return false;
          }

          for (let s = 0; s < slots.length; s++) {
            const slot = slots[s];
            if (!slot.selectedTrick || slot.selectedTrick.trim() === '') {
              showToast(`Combo #${itemNum}: Position #${s + 1} has no trick selected.`, 'warning');
              return false;
            }

            if (slot.cones === '' || slot.cones === undefined || slot.cones === null) {
              showToast(`Combo #${itemNum}: Please enter the Cones / Spins count for Position #${s + 1} (${slot.selectedTrick}).`, 'warning');
              return false;
            }
            const sCones = Number(slot.cones);
            if (isNaN(sCones) || sCones < 0) {
              showToast(`Combo #${itemNum}: Position #${s + 1} cones count cannot be negative.`, 'warning');
              return false;
            }
          }

          // Combo Target Attempts
          if (item.targetAttempts === '' || item.targetAttempts === undefined || item.targetAttempts === null) {
            showToast(`Combo #${itemNum}: Target Attempts cannot be empty.`, 'warning');
            return false;
          }
          const tAtt = Number(item.targetAttempts);
          if (isNaN(tAtt) || tAtt <= 0) {
            showToast(`Combo #${itemNum}: Target Attempts must be greater than 0.`, 'warning');
            return false;
          }

          // Combo Total Attempts Taken
          if (item.totalAttemptsTaken === '' || item.totalAttemptsTaken === undefined || item.totalAttemptsTaken === null) {
            showToast(`Combo #${itemNum}: Total Attempts Taken cannot be empty.`, 'warning');
            return false;
          }
          const taken = Number(item.totalAttemptsTaken);
          if (isNaN(taken) || taken <= 0) {
            showToast(`Combo #${itemNum}: Total Attempts Taken must be greater than 0.`, 'warning');
            return false;
          }

          // Total Taken >= Target Attempts
          if (taken < tAtt) {
            showToast(`Combo #${itemNum}: Total Attempts Taken (${taken}) cannot be less than Target Attempts (${tAtt}).`, 'warning');
            return false;
          }
        }
      }

    window.calculateCoachSuccessRate = calculateCoachSuccessRate;

    window.onAttemptInputChange = onAttemptInputChange;
    window.updateAttemptProgressBar = updateAttemptProgressBar;

    // Performance Session Handlers (Strict Initial Incomplete State)
    function addPerformanceToSession() { return;
      if (!appState.sessionPerformances) appState.sessionPerformances = [];
      const master = getMasterPerformance();
      const allTricks = getAllTricks();

      let clonedItems = [];
      if (master && master.items && master.items.length > 0) {
        clonedItems = JSON.parse(JSON.stringify(master.items)).map(it => {
          it.completed = false; // Always enforce initial INCOMPLETE state for training sessions
          it.comboSubCompleted = {};
          if (it.type === 'combo') {
            const list = Array.isArray(it.comboTricks) ? it.comboTricks : (it.name ? it.name.split(' → ') : []);
            list.forEach((_, sIdx) => { it.comboSubCompleted[sIdx] = false; });
          }
          return it;
        });
      } else {
        clonedItems = [
          { id: 'pitem-1', type: 'single', name: allTricks[0] ? (allTricks[0].name || allTricks[0].trickname) : 'Butterfly', category: 'OTHERS', family: 'B', completed: false },
          { id: 'pitem-2', type: 'single', name: allTricks[1] ? (allTricks[1].name || allTricks[1].trickname) : 'Nelson', category: 'OTHERS', family: 'E', completed: false }
        ];
      }

      const newSnapshot = {
        id: 'perf-run-' + Date.now() + Math.random(),
        title: `Performance Run #${appState.sessionPerformances.length + 1}`,
        smoothness: 0,
        footwork: 0,
        notes: '',
        isCollapsed: false,
        items: clonedItems
      };

      appState.sessionPerformances.push(newSnapshot);
      renderSessionPerformanceSection();
      showToast(`Added Performance Run #${appState.sessionPerformances.length} (Tricks set to Incomplete).`, 'success');
    }

    function addSubTrickToSessionCombo(perfIdx, itemIdx) {
      if (!appState.sessionPerformances || !appState.sessionPerformances[perfIdx]) return;
      const item = appState.sessionPerformances[perfIdx].items[itemIdx];
      if (!item.comboTricks) item.comboTricks = [];
      item.comboTricks.push('');
      item.name = item.comboTricks.filter(Boolean).join(' → ');
      renderSessionPerformanceSection();
    }

    function removeSubTrickFromSessionCombo(perfIdx, itemIdx, subIdx) {
      if (!appState.sessionPerformances || !appState.sessionPerformances[perfIdx]) return;
      const item = appState.sessionPerformances[perfIdx].items[itemIdx];
      if (!item.comboTricks || item.comboTricks.length <= 2) {
        showToast('A combo must contain at least two tricks.', 'warning');
        return;
      }
      item.comboTricks.splice(subIdx, 1);
      item.name = item.comboTricks.filter(Boolean).join(' → ');
      renderSessionPerformanceSection();
    }

    function onSessionComboSubTrickChange(perfIdx, itemIdx, subIdx, trickName) {
      if (!appState.sessionPerformances || !appState.sessionPerformances[perfIdx]) return;
      const item = appState.sessionPerformances[perfIdx].items[itemIdx];
      if (!item.comboTricks) item.comboTricks = [];
      item.comboTricks[subIdx] = trickName;
      item.name = item.comboTricks.filter(Boolean).join(' → ');
      renderSessionPerformanceSection();
    }

    function toggleSessionInlineSearch(elemId) {
      const el = document.getElementById(elemId);
      if (el) {
        el.classList.toggle('active');
        if (el.classList.contains('active')) {
          const input = el.querySelector('input');
          if (input) input.focus();
        }
      }
    }

    function onSessionInlineSearchInput(perfIdx, itemIdx, subIdx, query) {
      const isSub = subIdx !== undefined && subIdx !== null;
      const selectId = isSub ? `sessionComboSubSelect_${perfIdx}_${itemIdx}_${subIdx}` : `sessionPerfSingleSelect_${perfIdx}_${itemIdx}`;
      const select = document.getElementById(selectId);
      if (!select) return;

      const allTricks = getAllTricks();
      const filtered = allTricks.filter(t => matchTrickKeywords(t.name || t.trickname, query));

      const item = appState.sessionPerformances[perfIdx].items[itemIdx];
      const currentSelected = isSub ? (item.comboTricks && item.comboTricks[subIdx]) : item.name;

      let optionsHtml = `<option value="" ${!currentSelected ? 'selected' : ''} disabled>-- Choose Trick --</option>`;

      if (currentSelected && !filtered.some(t => (t.name || t.trickname) === currentSelected)) {
        optionsHtml += `<option value="${currentSelected}" selected>${currentSelected}</option>`;
      }

      optionsHtml += filtered.map(t => {
        const name = t.name || t.trickname;
        return `<option value="${name}" ${name === currentSelected ? 'selected' : ''}>${name} (${t.category} - Fam ${t.family})</option>`;
      }).join('');

      select.innerHTML = optionsHtml;
      select.value = currentSelected || '';
    }

    window.addSubTrickToSessionCombo = addSubTrickToSessionCombo;
    window.removeSubTrickFromSessionCombo = removeSubTrickFromSessionCombo;
    window.onSessionComboSubTrickChange = onSessionComboSubTrickChange;
    window.toggleSessionInlineSearch = toggleSessionInlineSearch;
    window.onSessionInlineSearchInput = onSessionInlineSearchInput;

    function removePerformanceFromSession(perfIdx) {
      if (!appState.sessionPerformances || !appState.sessionPerformances[perfIdx]) return;
      appState.sessionPerformances.splice(perfIdx, 1);
      renderSessionPerformanceSection();
    }

    function toggleSessionPerformanceCollapse(perfIdx) {
      if (appState.sessionPerformances && appState.sessionPerformances[perfIdx]) {
        appState.sessionPerformances[perfIdx].isCollapsed = !appState.sessionPerformances[perfIdx].isCollapsed;
        renderSessionPerformanceSection();
      }
    }

    function toggleSessionPerfItemCompletion(perfIdx, itemIdx) {
      if (!appState.sessionPerformances || !appState.sessionPerformances[perfIdx] || !appState.sessionPerformances[perfIdx].items[itemIdx]) return;
      const item = appState.sessionPerformances[perfIdx].items[itemIdx];
      const newStatus = !item.completed;
      item.completed = newStatus;

      // When toggling the whole combo header checkbox, synchronize all its sub-tricks
      if (item.type === 'combo') {
        const comboList = Array.isArray(item.comboTricks) ? item.comboTricks.filter(Boolean) : (item.name ? item.name.split(' → ').filter(Boolean) : []);
        if (!item.comboSubCompleted) item.comboSubCompleted = {};
        for (let s = 0; s < comboList.length; s++) {
          item.comboSubCompleted[s] = newStatus;
        }
      }

      renderSessionPerformanceSection();
    }

    function toggleSessionPerfComboSubTrickCompletion(perfIdx, itemIdx, subIdx) {
      if (!appState.sessionPerformances || !appState.sessionPerformances[perfIdx] || !appState.sessionPerformances[perfIdx].items[itemIdx]) return;
      const item = appState.sessionPerformances[perfIdx].items[itemIdx];
      if (!item.comboSubCompleted) item.comboSubCompleted = {};
      item.comboSubCompleted[subIdx] = !item.comboSubCompleted[subIdx];

      // Recheck if all subtricks are complete to update overall combo badge
      const comboList = Array.isArray(item.comboTricks) ? item.comboTricks.filter(Boolean) : (item.name ? item.name.split(' → ').filter(Boolean) : []);
      const allDone = comboList.length > 0 && comboList.every((_, idx) => item.comboSubCompleted[idx] === true);
      item.completed = allDone;

      renderSessionPerformanceSection();
    }

    window.toggleSessionPerfComboSubTrickCompletion = toggleSessionPerfComboSubTrickCompletion;

    function addSessionPerfItem(perfIdx, type) {
      if (!appState.sessionPerformances || !appState.sessionPerformances[perfIdx]) return;
      const id = 'pitem-' + Date.now();
      const allTricks = getAllTricks();
      if (type === 'combo') {
        appState.sessionPerformances[perfIdx].items.push({
          id,
          type: 'combo',
          name: 'Butterfly → Nelson',
          comboTricks: ['Butterfly', 'Nelson'],
          category: 'OTHERS',
          family: 'Custom',
          completed: false
        });
      } else {
        const def = allTricks[0] || { name: 'Butterfly', category: 'OTHERS', family: 'B' };
        appState.sessionPerformances[perfIdx].items.push({
          id,
          type: 'single',
          name: def.name || def.trickname,
          category: def.category,
          family: def.family,
          completed: false
        });
      }
      renderSessionPerformanceSection();
    }

    function removeSessionPerfItem(perfIdx, itemIdx) {
      if (!appState.sessionPerformances || !appState.sessionPerformances[perfIdx]) return;
      appState.sessionPerformances[perfIdx].items.splice(itemIdx, 1);
      renderSessionPerformanceSection();
    }

    function onSessionPerfItemTrickChange(perfIdx, itemIdx, trickName) {
      if (!appState.sessionPerformances || !appState.sessionPerformances[perfIdx] || !appState.sessionPerformances[perfIdx].items[itemIdx]) return;
      const allTricks = getAllTricks();
      const trickObj = allTricks.find(t => (t.name || t.trickname) === trickName);
      const it = appState.sessionPerformances[perfIdx].items[itemIdx];
      it.name = trickName;
      if (trickObj) {
        it.category = trickObj.category;
        it.family = trickObj.family;
      }
      renderSessionPerformanceSection();
    }

    function removeSessionItem(index) {
      appState.sessionItems.splice(index, 1);
      renderSessionItems();
    }

    function addComboSlot(itemIdx) {
      const item = appState.sessionItems[itemIdx];
      if (!item || !item.slots) return;
      item.slots.push({ categoryFilter: 'ALL', familyFilter: 'ALL', searchFilter: '', selectedTrick: '', cones: '', category: 'OTHERS', family: 'E' });
      renderSessionItems();
    }

    function onComboSlotConesChange(itemIdx, slotIdx, value) {
      const item = appState.sessionItems[itemIdx];
      if (!item || !item.slots || !item.slots[slotIdx]) return;
      item.slots[slotIdx].cones = value === '' ? '' : parseInt(value, 10);
    }

    function removeComboSlot(itemIdx, slotIdx) {
      const item = appState.sessionItems[itemIdx];
      if (!item || !item.slots) return;
      if (item.slots.length <= 2) {
        showToast('A combo sequence requires at least two trick slots.', 'warning');
        return;
      }
      item.slots.splice(slotIdx, 1);
      renderSessionItems();
    }

    function onComboSlotFilterChange(itemIdx, slotIdx, filterType, value) {
      const item = appState.sessionItems[itemIdx];
      if (!item || !item.slots || !item.slots[slotIdx]) return;
      item.slots[slotIdx][filterType] = value;
      renderSessionItems();
    }

    function onComboSlotSearchInput(itemIdx, slotIdx, value) {
      const item = appState.sessionItems[itemIdx];
      if (!item || !item.slots || !item.slots[slotIdx]) return;
      item.slots[slotIdx].searchFilter = value || '';

      const select = document.getElementById(`comboTrickSelect_${itemIdx}_${slotIdx}`);
      if (!select) return;

      const slot = item.slots[slotIdx];
      const allTricks = getAllTricks();
      const filtered = allTricks.filter(t => {
        const matchCat = (slot.categoryFilter === 'ALL' || t.category === slot.categoryFilter);
        const matchFam = (slot.familyFilter === 'ALL' || t.family === slot.familyFilter);
        return matchCat && matchFam && matchTrickKeywords(t.name || t.trickname, value);
      });

      let optionsHtml = `<option value="" ${!slot.selectedTrick ? 'selected' : ''} disabled>-- Choose Trick --</option>`;

      if (slot.selectedTrick && !filtered.some(t => (t.name || t.trickname) === slot.selectedTrick)) {
        optionsHtml += `<option value="${slot.selectedTrick}" selected>${slot.selectedTrick} (${slot.category || 'OTHERS'} - Fam ${slot.family || 'Custom'})</option>`;
      }

      optionsHtml += filtered.map(t => {
        const name = t.name || t.trickname;
        return `<option value="${name}" ${name === slot.selectedTrick ? 'selected' : ''}>${name} (${t.category} - Fam ${t.family})</option>`;
      }).join('');

      select.innerHTML = optionsHtml;
      select.value = slot.selectedTrick || '';
    }

    function updateComboItemName(item) {
      if (!item || item.type !== 'combo' || !Array.isArray(item.slots)) return;
      const selected = item.slots.map(s => s.selectedTrick).filter(Boolean);
      item.trickName = selected.length > 0 ? selected.join(' → ') : 'Combo Sequence';
      if (item.slots[0] && item.slots[0].selectedTrick) {
        item.category = item.slots[0].category || 'OTHERS';
        item.family = item.slots[0].family || 'Custom';
      }
    }

    function onComboSlotTrickChange(itemIdx, slotIdx, trickName) {
      const item = appState.sessionItems[itemIdx];
      if (!item || !item.slots || !item.slots[slotIdx]) return;
      const allTricks = getAllTricks();
      const trickObj = allTricks.find(t => (t.name || t.trickname) === trickName);
      if (trickObj) {
        item.slots[slotIdx].selectedTrick = trickName;
        item.slots[slotIdx].category = trickObj.category;
        item.slots[slotIdx].family = trickObj.family;
      } else {
        item.slots[slotIdx].selectedTrick = trickName;
      }
      updateComboItemName(item);
      renderSessionItems();
    }

    function renderSessionItems() {
      const container = document.getElementById('sessionItemsContainer');
      if (!container) return;
      const allTricks = getAllTricks();

      if (!appState.sessionItems || appState.sessionItems.length === 0) {
        container.innerHTML = `
          <div class="empty-state" style="padding:16px 12px; border:1px dashed var(--border-razor); border-radius:var(--radius-md); margin-bottom:12px; text-align:center; cursor:default;">
            <div style="font-size:1.15rem; line-height:1; color:var(--primary); margin-bottom:4px; animation: bounceDown 1.5s infinite;">↓</div>
            <div style="font-size:0.8125rem; font-weight:600; color:var(--on-surface-muted);">Use the buttons below to add an individual trick or trick combo</div>
          </div>
        `;
        return;
      }

      container.innerHTML = appState.sessionItems.map((item, idx) => {
        const isCombo = item.type === 'combo';
        const isCollapsed = !!item.isCollapsed;
        const displayName = isCombo ? (item.trickName || 'Combo Sequence') : (item.trickName || 'Select Trick');

        const filteredTricks = allTricks.filter(t => t && matchTrickKeywords(t.name || t.trickname, item.searchFilter || ''));
        const hasMatch = item.trickName ? filteredTricks.some(t => t && (t.name || t.trickname) === item.trickName) : false;

        const currentRate = calculateCoachSuccessRate(item.targetAttempts || 10, item.totalAttemptsTaken || 10);

        return `
          <div class="session-item-card ${isCollapsed ? 'is-collapsed' : ''}">
            <div class="session-item-header" onclick="toggleSessionItemCollapse(${idx})">
              <div style="display:flex; align-items:center; gap:8px; overflow:hidden;">
                <span class="collapse-arrow">${isCollapsed ? '▶' : '▼'}</span>
                <span class="badge ${isCombo ? 'badge-combo' : 'badge-family'}">#${idx + 1} ${isCombo ? 'Combo' : 'Trick'}</span>
                <span class="collapsed-item-preview" title="${displayName}">${displayName}</span>
              </div>
              <button type="button" onclick="event.stopPropagation(); removeSessionItem(${idx})" style="background:rgba(239, 68, 68, 0.15); border:1px solid rgba(239, 68, 68, 0.3); color:#f87171; padding:2px 8px; border-radius:var(--radius-pill); font-weight:700; font-size:0.6875rem; cursor:pointer;">✕ Remove</button>
            </div>

            ${!isCollapsed ? `
              <div class="session-item-body">
                ${!isCombo ? `
                  <div class="row-2">
                    <div class="form-group">
                      <label>Select Trick</label>
                      <div class="search-bar-wrap">
                        <span class="search-icon">🔍</span>
                        <input type="text" class="search-input" placeholder="Search trick..." value="${item.searchFilter || ''}" oninput="onSessionItemSearchInput(${idx}, this.value)">
                      </div>
                      <select id="itemTrickSelect_${idx}" onchange="onSessionItemTrickChange(${idx}, this.value)">
                        <option value="" disabled ${!item.trickName ? 'selected' : ''}>-- Select a trick --</option>
                        ${item.trickName && !hasMatch ? `<option value="${item.trickName}" selected>${item.trickName} (${item.category} - Fam ${item.family})</option>` : ''}
                        ${filteredTricks.map(t => {
                          const name = t.name || t.trickname;
                          return `<option value="${name}" ${name === item.trickName ? 'selected' : ''}>${name} (${t.category} - Fam ${t.family})</option>`;
                        }).join('')}
                      </select>
                    </div>
                    <div class="form-group">
                      <label>1. Target Cones</label>
                      <input type="number" min="1" placeholder="e.g. 5" value="${item.targetCones !== undefined && item.targetCones !== '' ? item.targetCones : ''}" oninput="appState.sessionItems[${idx}].targetCones = this.value === '' ? '' : parseInt(this.value, 10);">
                    </div>
                  </div>
                ` : `
                  <div style="margin-bottom:12px;">
                    ${(() => {
                      const pastCombos = getUserPastCombos();
                      if (pastCombos.length === 0) return '';
                      return `
                        <div class="combo-suggestions-wrap">
                          <div class="combo-suggestions-header">
                            <div class="combo-suggestions-title">💡 Previously Logged Combos</div>
                            <span style="font-size:0.65rem; color:var(--on-surface-muted);">Tap to load</span>
                          </div>
                          <div class="combo-suggestions-chips">
                            ${pastCombos.map(comboName => `
                              <button type="button" class="combo-chip" onclick="applySuggestedCombo(${idx}, '${comboName.replace(/'/g, "\\'")}')" title="Load: ${comboName}">
                                <span>🔗</span> ${comboName}
                              </button>
                            `).join('')}
                          </div>
                        </div>
                      `;
                    })()}

                    <div class="label-caps" style="margin-bottom:8px; color:var(--primary);">Combo Independent Trick Slots</div>
                    
                    ${(item.slots || []).map((slot, sIdx) => {
                      const sFiltered = allTricks.filter(t => {
                        const mCat = (slot.categoryFilter === 'ALL' || t.category === slot.categoryFilter);
                        const mFam = (slot.familyFilter === 'ALL' || t.family === slot.familyFilter);
                        return mCat && mFam && matchTrickKeywords(t.name || t.trickname, slot.searchFilter);
                      });
                      const hasSlotMatch = sFiltered.some(t => (t.name || t.trickname) === slot.selectedTrick);

                      return `
                        <div class="combo-position-card">
                          <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:6px;">
                            <span style="font-family:var(--font-mono); font-size:0.75rem; font-weight:700;">Position #${sIdx + 1}: ${slot.selectedTrick || 'Unselected'}</span>
                            ${item.slots.length > 2 ? `<button type="button" onclick="removeComboSlot(${idx}, ${sIdx})" style="background:none; border:none; color:#f87171; cursor:pointer; font-size:0.75rem;">✕ Remove Slot</button>` : ''}
                          </div>
                          <div class="row-2" style="margin-bottom:6px;">
                            <div class="form-group" style="margin-bottom:0;">
                              <label>Category</label>
                              <select style="font-size:0.75rem; padding:6px 8px;" onchange="onComboSlotFilterChange(${idx}, ${sIdx}, 'categoryFilter', this.value)">
                                <option value="ALL" ${slot.categoryFilter === 'ALL' ? 'selected' : ''}>All Categories</option>
                                <option value="SITTING" ${slot.categoryFilter === 'SITTING' ? 'selected' : ''}>Sitting</option>
                                <option value="WHEELING" ${slot.categoryFilter === 'WHEELING' ? 'selected' : ''}>Wheeling</option>
                                <option value="SPINNING" ${slot.categoryFilter === 'SPINNING' ? 'selected' : ''}>Spinning</option>
                                <option value="JUMPING" ${slot.categoryFilter === 'JUMPING' ? 'selected' : ''}>Jumping</option>
                                <option value="OTHERS" ${slot.categoryFilter === 'OTHERS' ? 'selected' : ''}>Others</option>
                              </select>
                            </div>
                            <div class="form-group" style="margin-bottom:0;">
                              <label>Family</label>
                              <select style="font-size:0.75rem; padding:6px 8px;" onchange="onComboSlotFilterChange(${idx}, ${sIdx}, 'familyFilter', this.value)">
                                <option value="ALL" ${slot.familyFilter === 'ALL' ? 'selected' : ''}>All Families</option>
                                <option value="A" ${slot.familyFilter === 'A' ? 'selected' : ''}>Family A</option>
                                <option value="B" ${slot.familyFilter === 'B' ? 'selected' : ''}>Family B</option>
                                <option value="C" ${slot.familyFilter === 'C' ? 'selected' : ''}>Family C</option>
                                <option value="D" ${slot.familyFilter === 'D' ? 'selected' : ''}>Family D</option>
                                <option value="E" ${slot.familyFilter === 'E' ? 'selected' : ''}>Family E</option>
                              </select>
                            </div>
                          </div>
                          <div class="form-group" style="margin-bottom:6px;">
                            <div class="search-bar-wrap" style="margin-bottom:4px;">
                              <span class="search-icon" style="font-size:0.75rem;">🔍</span>
                              <input type="text" class="search-input" style="padding:6px 6px 6px 28px; font-size:0.75rem;" placeholder="Search trick in position..." value="${slot.searchFilter || ''}" oninput="onComboSlotSearchInput(${idx}, ${sIdx}, this.value)">
                            </div>
                            <select id="comboTrickSelect_${idx}_${sIdx}" style="font-size:0.75rem; padding:6px 8px;" onchange="onComboSlotTrickChange(${idx}, ${sIdx}, this.value)">
                              <option value="" disabled ${!slot.selectedTrick ? 'selected' : ''}>-- Add a trick to your combo --</option>
                              ${slot.selectedTrick && !hasSlotMatch ? `<option value="${slot.selectedTrick}" selected>${slot.selectedTrick} (${slot.category} - Fam ${slot.family})</option>` : ''}
                              ${sFiltered.map(t => {
                                const name = t.name || t.trickname;
                                return `<option value="${name}" ${name === slot.selectedTrick ? 'selected' : ''}>${name} (${t.category} - Fam ${t.family})</option>`;
                              }).join('')}
                            </select>
                          </div>
                          <div class="form-group" style="margin-bottom:0;">
                            <label style="font-size:0.75rem;">Cones / Spins Count</label>
                            <input type="number" min="0" style="font-size:0.75rem; padding:6px 8px;" placeholder="Cones/spins completed" value="${slot.cones !== undefined && slot.cones !== '' ? slot.cones : ''}" oninput="onComboSlotConesChange(${idx}, ${sIdx}, this.value)">
                          </div>
                        </div>
                      `;
                    }).join('')}

                    <button type="button" class="btn btn-secondary btn-sm" onclick="addComboSlot(${idx})" style="margin-top:4px; font-size:0.7rem; padding:4px 10px;">+ Add Position Slot</button>
                  </div>
                `}

                <!-- Attempt Tracking & Success Rate Calculation -->
                <div class="attempt-tracker-box">
                  <div class="row-2" style="margin-bottom:8px;">
                    <div class="form-group" style="margin-bottom:0;">
                      <label>${isCombo ? '1.' : '2.'} Target Attempts (Required)</label>
                      <input type="number" min="1" id="itemTargetAttempts_${idx}" value="${item.targetAttempts !== undefined && item.targetAttempts !== '' ? item.targetAttempts : 10}" oninput="onAttemptInputChange(${idx}, 'targetAttempts', this.value)">
                    </div>
                    <div class="form-group" style="margin-bottom:0;">
                      <label>${isCombo ? '2.' : '3.'} Total Attempts Taken</label>
                      <input type="number" min="1" id="itemTotalAttemptsTaken_${idx}" value="${item.totalAttemptsTaken !== undefined && item.totalAttemptsTaken !== '' ? item.totalAttemptsTaken : 10}" oninput="onAttemptInputChange(${idx}, 'totalAttemptsTaken', this.value)">
                    </div>
                  </div>

                  <!-- Live Progress Bar -->
                  <div class="attempt-progress-wrap">
                    <div class="attempt-progress-header">
                      <span class="label-caps" style="font-size:0.625rem;">Calculated Success Rate</span>
                      <span id="attemptProgressText_${idx}" class="attempt-progress-stat">
                        Efficiency: ${currentRate}% (${item.targetAttempts || 10} target / ${item.totalAttemptsTaken || 10} attempts taken)
                      </span>
                    </div>
                    <div class="attempt-progress-track">
                      <div id="attemptProgressFill_${idx}" class="attempt-progress-fill" style="width: ${currentRate}%;"></div>
                    </div>
                  </div>
                </div>

                <div class="form-group" style="margin-bottom:0;">
                  <label>${isCombo ? '3.' : '4.'} Item Notes</label>
                  <input type="text" value="${item.notes || ''}" oninput="appState.sessionItems[${idx}].notes = this.value;" placeholder="Specific notes for this drill">
                </div>
              </div>
            ` : ''}
          </div>
        `;
      }).join('');
    }

    function renderSessionPerformanceSection() { return;
      const container = document.getElementById('sessionPerformanceContainer');
      if (!container) return;

      if (!appState.sessionPerformances || appState.sessionPerformances.length === 0) {
        container.innerHTML = '';
        return;
      }

      const allTricks = getAllTricks();

      container.innerHTML = appState.sessionPerformances.map((perf, pIdx) => {
        const isCollapsed = !!perf.isCollapsed;
        const scoreData = PERFORMANCE_SCORING_CONFIG.calculatePerformanceScore(perf);

        return `
          <div class="session-item-card perf-session-card ${isCollapsed ? 'is-collapsed' : ''}" style="margin-bottom:12px;">
            <div class="session-item-header" onclick="toggleSessionPerformanceCollapse(${pIdx})">
              <div style="display:flex; align-items:center; gap:8px; overflow:hidden;">
                <span class="collapse-arrow">${isCollapsed ? '▶' : '▼'}</span>
                <span class="badge badge-perf">🎭 Performance #${pIdx + 1}</span>
                <span class="badge ${scoreData.isValid ? 'badge-combo' : 'badge-danger'}">
                  ${scoreData.completedCount} / ${PERFORMANCE_SCORING_CONFIG.minCompletedTricksRequired} Completed ${scoreData.isValid ? '✓' : '(Min 9 Req.)'}
                </span>
              </div>
              <button type="button" onclick="event.stopPropagation(); removePerformanceFromSession(${pIdx})" style="background:rgba(239, 68, 68, 0.15); border:1px solid rgba(239, 68, 68, 0.3); color:#f87171; padding:2px 8px; border-radius:var(--radius-pill); font-weight:700; font-size:0.6875rem; cursor:pointer;">✕ Remove</button>
            </div>

            ${!isCollapsed ? `
              <div class="session-item-body" style="margin-top:10px;">
                <div style="font-size:0.75rem; color:var(--on-surface-muted); margin-bottom:10px;">
                  Session Run #${pIdx + 1}: Mark completion and swap components for today's run without modifying master configuration.
                </div>

                <!-- Score Summary Strip -->
                <div class="perf-score-strip">
                  <div>
                    <span class="label-caps">Base Trick Pts</span>
                    <div class="perf-strip-val">${scoreData.basePoints}</div>
                  </div>
                  <div>
                    <span class="label-caps">Smoothness</span>
                    <div class="perf-strip-val">${scoreData.smoothness}</div>
                  </div>
                  <div>
                    <span class="label-caps">Footwork</span>
                    <div class="perf-strip-val">${scoreData.footwork}</div>
                  </div>
                  <div>
                    <span class="label-caps">Est. Score</span>
                    <div class="perf-strip-val" style="color:var(--primary);">${scoreData.totalScore}</div>
                  </div>
                </div>

                <!-- Trick & Combo Interactive Checklist with Tap-to-Toggle -->
                <div class="perf-items-list" style="margin:12px 0;">
                  ${(perf.items || []).map((item, itIdx) => {
                    const isCombo = item.type === 'combo';
                    const comboTricks = item.comboTricks || (item.name ? item.name.split(' → ') : ['', '']);
                    const individualCount = isCombo ? comboTricks.filter(Boolean).length : 1;

                    return `
                      <div class="perf-item-row ${item.completed ? 'is-complete' : 'is-incomplete'}" onclick="toggleSessionPerfItemCompletion(${pIdx}, ${itIdx})">
                        <div class="perf-item-toggle-indicator">
                          <span class="perf-status-symbol">${item.completed ? '✓' : '○'}</span>
                        </div>
                        <div style="flex:1; min-width:0;" onclick="event.stopPropagation()">
                          <div style="display:flex; justify-content:space-between; align-items:center; cursor:pointer;" onclick="toggleSessionPerfItemCompletion(${pIdx}, ${itIdx})">
                            <span style="font-family:var(--font-mono); font-size:0.75rem; font-weight:700; color:var(--on-surface);">
                              #${itIdx + 1} [${isCombo ? `Combo • ${individualCount} Tricks` : 'Trick'}] ${item.name || 'Unassigned'}
                            </span>
                            <span class="badge ${item.completed ? 'badge-combo' : 'badge-danger'}" style="font-size:0.6rem; padding:2px 6px;">
                              ${item.completed ? `COMPLETE (+${individualCount})` : 'INCOMPLETE'}
                            </span>
                          </div>

                          ${!isCombo ? `
                            <div style="display:flex; align-items:center; gap:6px; margin-top:6px;">
                              <button type="button" class="btn-compact-search-trigger" onclick="toggleSessionInlineSearch('sessionSearchSingle_${pIdx}_${itIdx}')" title="Filter list">🔍</button>
                              <div id="sessionSearchSingle_${pIdx}_${itIdx}" class="session-inline-search-bar">
                                <input type="text" placeholder="Search (e.g. Christie)..." oninput="onSessionInlineSearchInput(${pIdx}, ${itIdx}, null, this.value)">
                              </div>
                              <select id="sessionPerfSingleSelect_${pIdx}_${itIdx}" style="font-size:0.75rem; padding:4px 8px; flex:1;" onchange="onSessionPerfItemTrickChange(${pIdx}, ${itIdx}, this.value)">
                                <option value="" disabled ${!item.name ? 'selected' : ''}>-- Swap Trick for Run #${pIdx + 1} --</option>
                                ${allTricks.map(t => {
                                  const name = t.name || t.trickname;
                                  return `<option value="${name}" ${name === item.name ? 'selected' : ''}>${name} (${t.category} - Fam ${t.family})</option>`;
                                }).join('')}
                              </select>
                              <button type="button" onclick="removeSessionPerfItem(${pIdx}, ${itIdx})" class="btn-icon-danger" style="font-size:0.75rem;" title="Remove Trick">✕</button>
                            </div>
                          ` : `
                            <div class="session-combo-edit-box">
                              ${comboTricks.map((subName, subIdx) => {
                                const isSubDone = Boolean(item.comboSubCompleted && item.comboSubCompleted[subIdx]);
                                return `
                                  <div class="session-combo-subtrick-row ${isSubDone ? 'is-sub-done' : ''}">
                                    <!-- Independent Sub-Trick Checkbox -->
                                    <label class="perf-subtrick-checkbox" title="Toggle Trick Complete" onclick="event.stopPropagation()">
                                      <input type="checkbox" ${isSubDone ? 'checked' : ''} onchange="toggleSessionPerfComboSubTrickCompletion(${pIdx}, ${itIdx}, ${subIdx})">
                                      <span class="perf-subtrick-box"></span>
                                    </label>
                                    <span style="font-family:var(--font-mono); font-size:0.6875rem; color:var(--on-surface-muted); width:18px;">${subIdx + 1}.</span>
                                    <button type="button" class="btn-compact-search-trigger" onclick="toggleSessionInlineSearch('sessionSearchSub_${pIdx}_${itIdx}_${subIdx}')" title="Filter list">🔍</button>
                                    <div id="sessionSearchSub_${pIdx}_${itIdx}_${subIdx}" class="session-inline-search-bar">
                                      <input type="text" placeholder="Filter..." oninput="onSessionInlineSearchInput(${pIdx}, ${itIdx}, ${subIdx}, this.value)">
                                    </div>
                                    <select id="sessionComboSubSelect_${pIdx}_${itIdx}_${subIdx}" style="font-size:0.75rem; padding:3px 6px; flex:1;" onchange="onSessionComboSubTrickChange(${pIdx}, ${itIdx}, ${subIdx}, this.value)">
                                      <option value="" disabled ${!subName ? 'selected' : ''}>-- Select Trick --</option>
                                      ${allTricks.map(t => {
                                        const name = t.name || t.trickname;
                                        return `<option value="${name}" ${name === subName ? 'selected' : ''}>${name} (${t.category} - Fam ${t.family})</option>`;
                                      }).join('')}
                                    </select>
                                    ${comboTricks.length > 2 ? `<button type="button" onclick="removeSubTrickFromSessionCombo(${pIdx}, ${itIdx}, ${subIdx})" class="btn-icon-danger" style="font-size:0.75rem;">✕</button>` : ''}
                                  </div>
                                `;
                              }).join('')}
                              <div style="display:flex; justify-content:space-between; align-items:center; margin-top:4px;">
                                <button type="button" class="btn btn-secondary btn-sm" onclick="addSubTrickToSessionCombo(${pIdx}, ${itIdx})" style="font-size:0.65rem; padding:2px 8px;">+ Add Combo Trick</button>
                                <button type="button" onclick="removeSessionPerfItem(${pIdx}, ${itIdx})" class="btn-icon-danger" style="font-size:0.75rem;">✕ Remove Combo</button>
                              </div>
                            </div>
                          `}
                        </div>
                      </div>
                    `;
                  }).join('')}
                </div>

                <div style="display:flex; gap:8px; margin-bottom:12px;">
                  <button type="button" class="btn btn-secondary btn-sm" onclick="addSessionPerfItem(${pIdx}, 'single')">+ Add Trick</button>
                  <button type="button" class="btn btn-secondary btn-sm" onclick="addSessionPerfItem(${pIdx}, 'combo')">+ Add Combo</button>
                </div>

                <div class="row-2">
                  <div class="form-group">
                    <label>Smoothness Score (Judged / Self)</label>
                    <input type="number" min="0" max="20" step="0.5" placeholder="e.g. 8.5" value="${perf.smoothness || ''}" oninput="appState.sessionPerformances[${pIdx}].smoothness = parseFloat(this.value) || 0; renderSessionPerformanceSection();">
                  </div>
                  <div class="form-group">
                    <label>Footwork &amp; Flow Score</label>
                    <input type="number" min="0" max="20" step="0.5" placeholder="e.g. 7.0" value="${perf.footwork || ''}" oninput="appState.sessionPerformances[${pIdx}].footwork = parseFloat(this.value) || 0; renderSessionPerformanceSection();">
                  </div>
                </div>

                <div class="form-group" style="margin-bottom:0;">
                  <label>Run #${pIdx + 1} Notes</label>
                  <input type="text" placeholder="e.g. Routine run-through notes" value="${perf.notes || ''}" oninput="appState.sessionPerformances[${pIdx}].notes = this.value;">
                </div>
              </div>
            ` : ''}
          </div>
        `;
      }).join('');
    }

    window.toggleSessionItemCollapse = toggleSessionItemCollapse;
    window.addPerformanceToSession = addPerformanceToSession;
    window.removePerformanceFromSession = removePerformanceFromSession;
    window.toggleSessionPerformanceCollapse = toggleSessionPerformanceCollapse;
    window.toggleSessionPerfItemCompletion = toggleSessionPerfItemCompletion;
    window.addSessionPerfItem = addSessionPerfItem;
    window.removeSessionPerfItem = removeSessionPerfItem;
    window.onSessionPerfItemTrickChange = onSessionPerfItemTrickChange;

    function onSessionItemSearchInput(idx, value) {
      const item = appState.sessionItems[idx];
      if (!item) return;

      item.searchFilter = value || '';
      const select = document.getElementById(`itemTrickSelect_${idx}`);
      if (!select) return;

      const allTricks = getAllTricks();
      const filteredTricks = allTricks.filter(t => matchTrickKeywords(t.name || t.trickname, value));

      let optionsHtml = `<option value="" ${!item.trickName ? 'selected' : ''} disabled>-- Choose Trick --</option>`;

      if (item.trickName && !filteredTricks.some(t => (t.name || t.trickname) === item.trickName)) {
        optionsHtml += `<option value="${item.trickName}" selected>${item.trickName} (${item.category} - Fam ${item.family})</option>`;
      }

      optionsHtml += filteredTricks.map(t => {
        const name = t.name || t.trickname;
        return `<option value="${name}" ${name === item.trickName ? 'selected' : ''}>${name} (${t.category} - Fam ${t.family})</option>`;
      }).join('');

      select.innerHTML = optionsHtml;
      select.value = item.trickName || '';
    }


    function onSessionItemTrickChange(idx, selectedTrickName) {
      if (!appState.sessionItems[idx]) return;
      const allTricks = getAllTricks();
      const trickObj = allTricks.find(t => (t.name || t.trickname) === selectedTrickName);
      if (trickObj) {
        appState.sessionItems[idx].trickName = selectedTrickName;
        appState.sessionItems[idx].category = trickObj.category;
        appState.sessionItems[idx].family = trickObj.family;
        renderSessionItems();
      } else {
        appState.sessionItems[idx].trickName = selectedTrickName;
      }
    }


    function autoCalcItemMissed(idx) {
      const item = appState.sessionItems[idx];
      if (item && item.target !== '' && item.completed !== '' && item.target >= item.completed) {
        item.missed = item.target - item.completed;
        const el = document.getElementById(`itemMissed_${idx}`);
        if (el) el.value = item.missed;

        if (!item.userModifiedCompAttempts) {
          const tAtt = Number(item.targetAttempts) || 10;
          const tCones = Number(item.target) || 0;
          const cCones = Number(item.completed) || 0;
          if (tCones > 0) {
            item.completedAttempts = Math.min(tAtt, Math.round((cCones / tCones) * tAtt));
            const compEl = document.getElementById(`itemCompAttempts_${idx}`);
            if (compEl) compEl.value = item.completedAttempts;
            updateAttemptProgressBar(idx);
          }
        }
      }
    }


function promptCloudSyncRetry(errorMessage) {
  return new Promise((resolve) => {
    let modal = document.getElementById('cloudSyncRetryModal');
    if (!modal) {
      modal = document.createElement('div');
      modal.id = 'cloudSyncRetryModal';
      modal.className = 'modal-overlay';
      modal.style.zIndex = '10000';
      document.body.appendChild(modal);
    }
    modal.innerHTML = `
      <div class="glass-card" style="max-width:380px; width:100%; text-align:center;">
        <div style="font-size:2rem; margin-bottom:8px;">⚠️</div>
        <div class="headline-lg" style="color:var(--error); margin-bottom:8px;">Cloud Sync Failed</div>
        <div style="font-size:0.88rem; color:var(--on-surface-muted); margin-bottom:16px;">
          ${errorMessage || 'Unable to connect to RollSync Cloud backend.'}
        </div>
        <div style="display:flex; gap:8px;">
          <button type="button" class="btn btn-secondary" style="flex:1;" id="btnSyncSkip">Save Offline</button>
          <button type="button" class="btn" style="flex:1;" id="btnSyncRetry">🔄 Retry Sync</button>
        </div>
      </div>
    `;
    modal.style.display = 'flex';
    document.getElementById('btnSyncSkip').onclick = () => {
      modal.style.display = 'none';
      resolve(false);
    };
    document.getElementById('btnSyncRetry').onclick = () => {
      modal.style.display = 'none';
      resolve(true);
    };
  });
}

async function handleMultiSessionSubmit(e) {
      if (e) { e.preventDefault(); e.stopPropagation(); }

      const submitBtn = document.querySelector('#multiSessionForm button[type="submit"]');

      if (!appState.currentUser || (!appState.currentUser.skaterName && !appState.currentUser.username)) {
        showToast('Error: No active skater profile found. Please sign in.', 'error');
        return false;
      }

      const activeSkater = appState.currentUser.skaterName || appState.currentUser.username;
      const activeUserId = String(appState.currentUser.userId || activeSkater).toLowerCase();

      const dateEl = document.getElementById('logDate');
      const date = dateEl ? dateEl.value : new Date().toISOString().split('T')[0];

      // Strict validation: Prevent future dates
      const todayStr = new Date().toISOString().split('T')[0];
      if (date > todayStr) {
        showToast('You cannot log training for a future date.', 'warning');
        return false;
      }

      const notesEl = document.getElementById('logSessionGlobalNotes');
      const globalNotes = notesEl ? notesEl.value.trim() : '';
      const sessionId = 'SESS-' + Date.now();

      // Detect valid individual drills or combos
      const validDrillItems = (appState.sessionItems || []).filter(item => {
        if (!item) return false;
        if (item.type === 'combo') {
          return item.slots && item.slots.some(s => s && s.selectedTrick && s.selectedTrick.trim() !== '');
        }
        return Boolean(item.trickName && item.trickName.trim() !== '');
      });

      // Detect valid Performance routines
      const validPerfRuns = (appState.sessionPerformances || []).filter(p => p && p.items && p.items.length > 0);

      const hasValidContent = validDrillItems.length > 0 || validPerfRuns.length > 0;

      if (!hasValidContent) {
        showToast('Please add at least one trick drill, combo, or Performance to save this session.', 'warning');
        return false;
      }

      const hasValidPerformance = appState.sessionPerformances && appState.sessionPerformances.length > 0 && appState.sessionPerformances.some(p => p && p.items && p.items.length > 0);

      // Must have at least one valid drill/combo OR at least one Performance
      if (validDrillItems.length === 0 && !hasValidPerformance) {
        showToast('Please add at least one trick drill, combo, or Performance to save this session.', 'warning');
        return;
      }

      // Validate only explicitly configured drill/combo items
      for (let i = 0; i < validDrillItems.length; i++) {
        const item = validDrillItems[i];
        const isCombo = item.type === 'combo';

        const tAtt = Number(item.targetAttempts) || 0;
        const taken = Number(item.totalAttemptsTaken) || 0;

        if (tAtt <= 0) {
          showToast(`Please enter a valid target attempt count (> 0) for #${i + 1}.`, 'warning');
          return;
        }

        if (taken <= 0) {
          showToast(`Please enter a valid total attempts taken count (> 0) for #${i + 1}.`, 'warning');
          return;
        }

        if (isCombo) {
          const validSlots = (item.slots || []).filter(s => s && s.selectedTrick && s.selectedTrick.trim() !== '');
          if (validSlots.length < 2) {
            showToast(`Please select at least 2 tricks for Combo #${i + 1}.`, 'warning');
            return;
          }
        } else {
          const tCones = Number(item.targetCones || item.target || 0);
          if (tCones <= 0) {
            showToast(`Please enter a valid target cone count (> 0) for Item #${i + 1}.`, 'warning');
            return;
          }
        }
      }

      // Lock submit button and show loading indicator
      if (submitBtn) {
        submitBtn.disabled = true;
        submitBtn.dataset.origText = submitBtn.innerHTML;
        submitBtn.innerHTML = '⏳ Saving &amp; Syncing...';
      }

      try {
        const formattedPayloadItems = [];

        // Format individual trick and combo items
        validDrillItems.forEach(item => {
          const isCombo = item.type === 'combo';
          let comboName = item.trickName;
          let comboCat = item.category || 'OTHERS';
          let comboFam = item.family || 'Custom';

          const tAtt = Number(item.targetAttempts) || 10;
          const taken = Number(item.totalAttemptsTaken) || tAtt;
          const itemSuccessRate = calculateCoachSuccessRate(tAtt, taken);

          let targetCones = 0;
          let completedCones = 0;

          if (isCombo) {
            if (item.slots && item.slots.length > 0) {
              const validSlots = item.slots.filter(s => s && s.selectedTrick);
              comboName = validSlots.map(s => s.selectedTrick).join(' → ');
              if (validSlots[0]) {
                comboCat = validSlots[0].category || 'OTHERS';
                comboFam = validSlots[0].family || 'Custom';
              }
              completedCones = validSlots.reduce((acc, s) => acc + (Number(s.cones) || 0), 0);
            }
          } else {
            targetCones = Number(item.targetCones || item.target || 0);
            completedCones = targetCones; // Clean execution target repetitions attained
          }

          const comboSlotsList = isCombo ? (item.slots ? item.slots.filter(s => s && s.selectedTrick).map(s => ({
            name: s.selectedTrick,
            cones: s.cones !== undefined && s.cones !== '' ? Number(s.cones) : 0,
            category: s.category || '',
            family: s.family || ''
          })) : (comboName ? comboName.split(' → ').map(s => ({ name: s.trim(), cones: 0 })) : [])) : [];

          const metaObj = {
            userNotes: item.notes || '',
            targetAttempts: tAtt,
            totalAttemptsTaken: taken,
            completedAttempts: tAtt,
            comboSlots: comboSlotsList
          };

          formattedPayloadItems.push({
            sessionId: sessionId,
            date: date,
            sessionType: isCombo ? 'Combo' : 'Single',
            skaterName: activeSkater,
            userId: activeUserId,
            trickName: comboName || (isCombo ? 'Combo Sequence' : item.trickName),
            category: comboCat,
            family: comboFam,
            targetCones: targetCones,
            completedCones: completedCones,
            missedCones: 0,
            targetAttempts: tAtt,
            totalAttemptsTaken: taken,
            completedAttempts: tAtt,
            falls: 0,
            successRate: itemSuccessRate,
            connectedCompletion: isCombo ? `${itemSuccessRate}%` : 'N/A',
            notes: JSON.stringify(metaObj),
            itemMetadata: metaObj
          });
        });

        // Format all session Performance snapshots included in this training log
        if (appState.sessionPerformances && appState.sessionPerformances.length > 0) {
          appState.sessionPerformances.forEach((perf, pIdx) => {
            if (!perf.items || perf.items.length === 0) return;
            const perfScore = PERFORMANCE_SCORING_CONFIG.calculatePerformanceScore(perf);
            const totalTricksInRun = perfScore.totalIndividualTricks || perf.items.length;
            const perfRecord = {
              sessionId: sessionId,
              date: date,
              sessionType: 'Performance',
              skaterName: activeSkater,
              userId: activeUserId,
              trickName: `Performance Run #${pIdx + 1} (2 min)`,
              category: 'PERFORMANCE',
              family: perfScore.isValid ? 'Valid' : 'Incomplete',
              targetCones: totalTricksInRun,
              completedCones: perfScore.completedCount,
              missedCones: Math.max(0, totalTricksInRun - perfScore.completedCount),
              falls: 0,
              successRate: totalTricksInRun > 0 ? parseFloat(((perfScore.completedCount / totalTricksInRun) * 100).toFixed(1)) : 0,
              connectedCompletion: 'N/A',
              performanceSnapshot: JSON.parse(JSON.stringify(perf)),
              performanceScore: perfScore.totalScore,
              smoothnessScore: perfScore.smoothness,
              footworkScore: perfScore.footwork,
              notes: perf.notes || globalNotes
            };
            formattedPayloadItems.push(perfRecord);
          });
        }

        const normalizedItems = normalizeSessionRecords(formattedPayloadItems);
        normalizedItems.forEach(rec => appState.sessions.unshift(rec));

        if (APPS_SCRIPT_URL && APPS_SCRIPT_URL !== "YOUR_APPS_SCRIPT_WEB_APP_URL") {
          let syncSuccess = false;
          let keepRetrying = true;

          const executeCloudLog = async () => {
            const res = await fetch(APPS_SCRIPT_URL, {
              method: 'POST',
              headers: { 'Content-Type': 'text/plain' },
              body: JSON.stringify({
                action: 'logSession',
                payload: {
                  sessionId: sessionId,
                  date: date,
                  skaterName: activeSkater,
                  userId: activeUserId,
                  username: appState.currentUser.username,
                  sessionNotes: globalNotes,
                  items: formattedPayloadItems
                }
              })
            });
            return await res.json();
          };

          while (!syncSuccess && keepRetrying) {
            try {
              const resJson = await executeWithTimeout(executeCloudLog, 15000, 'Saving practice session');
              if (resJson.status === 'success') {
                syncSuccess = true;
              } else {
                throw new Error(resJson.message || 'Server returned error status');
              }
            } catch(err) {
              console.error('API Error saving session:', err);
              keepRetrying = await promptCloudSyncRetry(err.isTimeout ? 'Saving took too long and timed out.' : (err.message || 'Cloud connection failed.'));
              if (!keepRetrying) {
                showToast('Notice: Saved locally on this device.', 'warning');
              }
            }
          }
        }

        showToast(`Training session saved with ${formattedPayloadItems.length} practice item(s)!`, 'success');
        if (notesEl) notesEl.value = '';

        const summaryStats = calculateSessionSummary(formattedPayloadItems, date);
        const savedItemsSnapshot = JSON.parse(JSON.stringify(formattedPayloadItems));
        initSessionItems();
        populateProgressTrickFilter();
        showSessionSummaryModal(summaryStats, savedItemsSnapshot, date);
      } finally {
        if (submitBtn) {
          submitBtn.disabled = false;
          submitBtn.innerHTML = submitBtn.dataset.origText || 'Finish &amp; Log Session';
        }
      }
    }

    function calculateSessionSummary(items, date) {
      let totalTarget = 0;
      let totalCompleted = 0;
      let totalMissed = 0;
      let singleCount = 0;
      let comboCount = 0;
      let bestItem = 'Training Drills';
      let bestScore = -1;

      items.forEach(it => {
        const sType = it.sessionType || it.sessiontype;
        if (sType !== 'Performance' && sType !== 'Rest') {
          totalTarget += Number(it.targetCones || it.targetcones || 0);
          totalCompleted += Number(it.completedCones || it.completedcones || 0);
          totalMissed += Number(it.missedCones || it.missedcones || 0);

          if (sType === 'Combo') comboCount++;
          else singleCount++;

          const completed = Number(it.completedCones || it.completedcones || 0);
          if (completed > bestScore) {
            bestScore = completed;
            bestItem = it.trickName || it.trickname;
          }
        }
      });

      const overallSuccess = totalTarget > 0 ? ((totalCompleted / totalTarget) * 100).toFixed(1) : '100';

      return {
        date: date,
        singleCount,
        comboCount,
        overallSuccess,
        bestItem: bestItem || 'Drills Complete',
        bestScore: Math.max(0, bestScore)
      };
    }

    function formatSummaryDate(isoDateStr) {
      if (!isoDateStr) return '';
      const parts = String(isoDateStr).split('T')[0].split('-');
      if (parts.length === 3) {
        const d = parseInt(parts[2], 10);
        const m = parseInt(parts[1], 10);
        const y = parts[0].slice(-2);
        return `${d}/${m}/${y}`;
      }
      return isoDateStr;
    }

    function deduplicateSessionItems(items) {
      if (!Array.isArray(items)) return [];
      const seen = new Set();
      return items.filter(it => {
        const key = [
          it.sessionId || it.sessionid || '',
          it.trickName || it.trickname || '',
          it.category || '',
          it.targetCones !== undefined ? it.targetCones : (it.targetcones !== undefined ? it.targetcones : (it.target || '')),
          it.completedCones !== undefined ? it.completedCones : (it.completedcones !== undefined ? it.completedcones : (it.completed || '')),
          it.targetAttempts !== undefined ? it.targetAttempts : (it.targetattempts !== undefined ? it.targetattempts : ''),
          it.completedAttempts !== undefined ? it.completedAttempts : (it.completedattempts !== undefined ? it.completedattempts : ''),
          it.notes || ''
        ].join('|');
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      });
    }

    function generateCoachSummaryText(sessionItems, dateStr) {
      const formattedDate = formatSummaryDate(dateStr);
      const allTricks = typeof getAllTricks === 'function' ? getAllTricks() : PREDEFINED_TRICKS;
      const lines = [];

      lines.push(formattedDate);
      lines.push('');
      lines.push('Classic:');

      const cleanItems = deduplicateSessionItems(sessionItems);
      let sectionCounter = 1;

      // 1. Warmup / Session Notes
      const firstNoteItem = cleanItems.find(it => {
        const n = extractItemUserNotes(it);
        return n && (n.toLowerCase().includes('warmup') || n.toLowerCase().includes('warm up'));
      });

      if (firstNoteItem) {
        const warmupText = extractItemUserNotes(firstNoteItem);
        lines.push(`${sectionCounter}. ${warmupText}`);
        sectionCounter++;
      }

      // 2. Individual Tricks
      const singleTricks = cleanItems.filter(it => {
        const st = it.sessionType || it.sessiontype || 'Single';
        return st === 'Single';
      });

      if (singleTricks.length > 0) {
        lines.push(`${sectionCounter}. Individual tricks`);
        singleTricks.forEach(t => {
          const name = t.trickName || t.trickname || 'Trick';
          const attempts = extractItemAttempts(t);
          const cones = extractItemCones(t);
          lines.push(`   ${name} - Target: ${cones.target} ${cones.unitLabel} | Attempts: ${attempts.target} target / ${attempts.taken} taken (${attempts.rate}%)`);
        });
        sectionCounter++;
      }

      // 3. Combos
      const comboTricks = cleanItems.filter(it => {
        const st = it.sessionType || it.sessiontype;
        return st === 'Combo';
      });

      if (comboTricks.length > 0) {
        lines.push(`${sectionCounter}. Combo`);
        comboTricks.forEach((cb, cIdx) => {
          const name = cb.trickName || cb.trickname || `Combo ${cIdx + 1}`;
          const attempts = extractItemAttempts(cb);
          const subTricks = extractComboSubTricks(cb);

          lines.push(`   Combo ${cIdx + 1} (${name}) - Attempts: ${attempts.target} target / ${attempts.taken} taken (${attempts.rate}%)`);
          if (subTricks.length > 0) {
            subTricks.forEach(sub => {
              const stName = typeof sub === 'object' ? (sub.name || sub.selectedTrick || '') : sub;
              const conesVal = typeof sub === 'object' && sub.cones !== undefined && sub.cones !== '' ? Number(sub.cones) : null;
              const found = allTricks.find(t => (t.name || t.trickname) === stName);
              const subCat = found ? String(found.category || '').toUpperCase() : (typeof sub === 'object' ? String(sub.category || '').toUpperCase() : '');
              const unitLabel = subCat === 'SPINNING' ? 'spins' : 'cones';
              if (conesVal !== null && !isNaN(conesVal)) {
                lines.push(`      ${stName} - ${conesVal} ${unitLabel}`);
              } else {
                lines.push(`      ${stName}`);
              }
            });
          }
        });
        sectionCounter++;
      }

      // 4. Performance
      const perfSessions = cleanItems.filter(it => {
        const st = it.sessionType || it.sessiontype;
        return st === 'Performance' || (it.category || '') === 'PERFORMANCE';
      });

      if (perfSessions.length > 0) {
        perfSessions.forEach(perfRec => {
          const snap = extractPerformanceSnapshot(perfRec);
          lines.push(`${sectionCounter}. Performance`);

          if (snap && snap.items && snap.items.length > 0) {
            snap.items.forEach((pItem, pIdx) => {
              if (pItem.type === 'combo') {
                const subList = Array.isArray(pItem.comboTricks) ? pItem.comboTricks.filter(Boolean) : (pItem.name ? pItem.name.split(' → ').filter(Boolean) : []);
                const subStatus = pItem.comboSubCompleted || {};
                lines.push(`   Combo ${pIdx + 1}:`);
                subList.forEach((subName, sIdx) => {
                  const isDone = subStatus[sIdx] === true || pItem.completed === true;
                  lines.push(`      ${subName} - ${isDone ? 'complete' : 'incomplete'}`);
                });
              } else {
                lines.push(`   ${pItem.name || 'Trick'} - ${pItem.completed ? 'complete' : 'incomplete'}`);
              }
            });
          }

          const smoothness = perfRec.smoothnessScore !== undefined ? perfRec.smoothnessScore : (snap && snap.smoothness);
          const footwork = perfRec.footworkScore !== undefined ? perfRec.footworkScore : (snap && snap.footwork);

          if (smoothness !== undefined && smoothness !== null && smoothness !== '' && Number(smoothness) > 0) {
            lines.push('');
            lines.push(`   Smoothness - ${smoothness}/10`);
          }
          if (footwork !== undefined && footwork !== null && footwork !== '' && Number(footwork) > 0) {
            lines.push(`   Footwork - ${footwork}/10`);
          }

          sectionCounter++;
        });
      }

      return lines.join('\n');
    }

    function extractItemUserNotes(item) {
      if (!item) return '';
      if (item.notes && typeof item.notes === 'string') {
        if (item.notes.startsWith('{')) {
          try {
            const parsed = JSON.parse(item.notes);
            return parsed.userNotes || parsed.notes || '';
          } catch(e) {}
        }
        return item.notes;
      }
      return '';
    }

    function extractItemCones(item) {
      let target = item.targetCones !== undefined ? Number(item.targetCones) : (item.targetcones !== undefined ? Number(item.targetcones) : (item.target !== undefined ? Number(item.target) : 0));
      let completed = item.completedCones !== undefined ? Number(item.completedCones) : (item.completedcones !== undefined ? Number(item.completedcones) : (item.completed !== undefined ? Number(item.completed) : 0));
      const cat = String(item.category || '').toUpperCase();
      const unitLabel = cat === 'SPINNING' ? 'spins' : 'cones';
      return { target, completed, unitLabel };
    }

    function extractItemAttempts(item) {
      let target = item.targetAttempts !== undefined ? Number(item.targetAttempts) : (item.targetattempts !== undefined ? Number(item.targetattempts) : 0);
      let taken = item.totalAttemptsTaken !== undefined ? Number(item.totalAttemptsTaken) : (item.totalattemptstaken !== undefined ? Number(item.totalattemptstaken) : 0);

      if (item.notes && typeof item.notes === 'string' && item.notes.startsWith('{')) {
        try {
          const parsed = JSON.parse(item.notes);
          if (parsed.targetAttempts !== undefined) target = Number(parsed.targetAttempts);
          if (parsed.totalAttemptsTaken !== undefined) taken = Number(parsed.totalAttemptsTaken);
          else if (parsed.completedAttempts !== undefined && taken === 0) taken = Number(parsed.completedAttempts);
        } catch(e) {}
      }

      if (target === 0 || isNaN(target)) target = 10;
      if (taken === 0 || isNaN(taken)) taken = target;

      const rate = calculateCoachSuccessRate(target, taken);
      return { target, taken, rate };
    }

    function extractComboSubTricks(item) {
      if (item.itemMetadata && Array.isArray(item.itemMetadata.comboSlots) && item.itemMetadata.comboSlots.length > 0) {
        return item.itemMetadata.comboSlots;
      }
      if (item.notes && typeof item.notes === 'string' && item.notes.startsWith('{')) {
        try {
          const parsed = JSON.parse(item.notes);
          if (Array.isArray(parsed.comboSlots) && parsed.comboSlots.length > 0) {
            return parsed.comboSlots;
          }
        } catch(e) {}
      }
      const rawName = item.trickName || item.trickname || '';
      if (rawName.includes(' → ')) {
        return rawName.split(' → ').map(s => ({ name: s.trim(), cones: 0 }));
      }
      return [];
    }

    function extractPerformanceSnapshot(perfRec) {
      if (perfRec.performanceSnapshot && typeof perfRec.performanceSnapshot === 'object') {
        return perfRec.performanceSnapshot;
      }
      if (perfRec.notes && typeof perfRec.notes === 'string' && perfRec.notes.startsWith('{')) {
        try {
          const parsed = JSON.parse(perfRec.notes);
          if (parsed.snapshot) return parsed.snapshot;
        } catch(e) {}
      }
      return null;
    }

    function showSessionSummaryModal(summary, savedItems, dateStr) {
      let modal = document.getElementById('sessionSummaryModal');
      if (!modal) {
        modal = document.createElement('div');
        modal.id = 'sessionSummaryModal';
        modal.className = 'modal-overlay';
        document.body.appendChild(modal);
      }

      window._lastSavedSessionData = { items: savedItems, date: dateStr };

      const allTricks = typeof getAllTricks === 'function' ? getAllTricks() : PREDEFINED_TRICKS;

      const itemsListHtml = (savedItems || []).map(it => {
        const sType = it.sessionType || it.sessiontype || 'Single';
        const isCombo = sType === 'Combo';
        const name = it.trickName || it.trickname || 'Trick';
        const tAtt = Number(it.targetAttempts || 10);
        const taken = Number(it.totalAttemptsTaken || tAtt);
        const rate = calculateCoachSuccessRate(tAtt, taken);

        if (isCombo) {
          const subTricks = extractComboSubTricks(it);
          const subTricksHtml = subTricks.map(sub => {
            const subName = typeof sub === 'object' ? (sub.name || sub.selectedTrick || '') : sub;
            const conesVal = typeof sub === 'object' && sub.cones !== undefined && sub.cones !== '' ? Number(sub.cones) : null;
            const found = allTricks.find(t => (t.name || t.trickname) === subName);
            const subCat = found ? String(found.category || '').toUpperCase() : (typeof sub === 'object' ? String(sub.category || '').toUpperCase() : '');
            const unitLabel = subCat === 'SPINNING' ? 'spins' : 'cones';
            const conesText = (conesVal !== null && !isNaN(conesVal)) ? `${conesVal} ${unitLabel}` : unitLabel;
            return `<div style="font-size:0.78rem; color:var(--on-surface-muted); margin-left:12px; margin-top:2px;">
              • ${subName} (${conesText})
            </div>`;
          }).join('');

          return `<div style="font-size:0.85rem; padding:6px 0; border-bottom:1px solid var(--border-razor); text-align:left; color:var(--on-surface);">
            <div style="font-weight:700; color:var(--primary);">🔗 ${name}</div>
            <div style="font-size:0.8rem; color:var(--on-surface); margin-top:2px;">Required: ${tAtt} | Total Taken: ${taken} (${rate}% Success Rate)</div>
            ${subTricksHtml}
          </div>`;
        }

        const cat = String(it.category || '').toUpperCase();
        const unitLabel = cat === 'SPINNING' ? 'spins' : 'cones';
        const tCones = it.targetCones !== undefined ? it.targetCones : (it.targetcones || 0);

        return `<div style="font-size:0.85rem; padding:6px 0; border-bottom:1px solid var(--border-razor); text-align:left; color:var(--on-surface);">
          <span style="font-weight:700;">${name}</span> — Target: ${tCones} ${unitLabel} | Required: ${tAtt} | Total Taken: ${taken} (${rate}% Success Rate)
        </div>`;
      }).join('');

      modal.innerHTML = `
        <div class="glass-card" style="max-width:440px; width:100%; text-align:center; max-height:90vh; overflow-y:auto;">
          <div style="font-size:2.2rem; margin-bottom:4px;">🏁</div>
          <div class="headline-lg" style="color:var(--primary); margin-bottom:4px;">SESSION COMPLETE ✓</div>
          <div class="label-caps">${summary.date}</div>

          <div class="metrics-grid" style="grid-template-columns:repeat(3, 1fr); margin:16px 0 14px 0;">
            <div class="metric-card" style="padding:10px;">
              <div class="metric-label">Tricks</div>
              <div class="metric-value" style="font-size:1.25rem;">${summary.singleCount}</div>
            </div>
            <div class="metric-card" style="padding:10px;">
              <div class="metric-label">Combos</div>
              <div class="metric-value" style="font-size:1.25rem;">${summary.comboCount}</div>
            </div>
            <div class="metric-card" style="padding:10px;">
              <div class="metric-label">Success</div>
              <div class="metric-value" style="font-size:1.25rem;">${summary.overallSuccess}%</div>
            </div>
          </div>

          <div style="background:var(--bg-container); border:1px solid var(--border-razor); border-radius:var(--radius-md); padding:12px; margin-bottom:12px; text-align:left;">
            <div class="label-caps" style="color:var(--primary); margin-bottom:6px;">📝 Practiced Component Details</div>
            ${itemsListHtml}
          </div>

          <div style="background:var(--bg-container); border:1px solid var(--border-razor); border-radius:var(--radius-md); padding:12px; margin-bottom:16px; text-align:left;">
            <div class="label-caps" style="color:var(--primary);">🌟 Best Performance</div>
            <div style="font-size:0.95rem; font-weight:700; margin-top:2px;">${summary.bestItem}</div>
            <div style="font-size:0.75rem; color:var(--on-surface-muted); margin-top:2px;">Completed: ${summary.bestScore} cones</div>
          </div>

          <div style="display:flex; flex-direction:column; gap:8px;">
            <button type="button" class="btn" onclick="openGeneratedSummaryViewModal()">📋 Generate Coach Summary</button>
            <button type="button" class="btn btn-secondary" onclick="closeSessionSummaryModal()">Go to Dashboard</button>
          </div>
        </div>
      `;

      modal.style.display = 'flex';
    }

    function openGeneratedSummaryViewModal() {
      const data = window._lastSavedSessionData;
      if (!data || !data.items || data.items.length === 0) {
        showToast('No session data found to summarize.', 'warning');
        return;
      }

      const summaryText = generateCoachSummaryText(data.items, data.date);
      displayFormattedSummaryModal('Training Summary for Coach', summaryText);
    }

    function displayFormattedSummaryModal(title, textContent) {
      let modal = document.getElementById('coachSummaryDisplayModal');
      if (!modal) {
        modal = document.createElement('div');
        modal.id = 'coachSummaryDisplayModal';
        modal.className = 'modal-overlay';
        document.body.appendChild(modal);
      }

      modal.innerHTML = `
        <div class="summary-modal-wrap">
          <div style="display:flex; justify-content:space-between; align-items:center; border-bottom:1px solid var(--border-razor); padding-bottom:10px;">
            <div>
              <div class="card-title" style="margin-bottom:0; color:var(--primary);">📋 ${title}</div>
              <div class="label-caps" style="margin-top:2px;">Ready to copy &amp; send directly to coach</div>
            </div>
            <button type="button" class="cal-nav-btn" onclick="closeFormattedSummaryModal()" style="width:34px; height:34px;">✕</button>
          </div>

          <pre id="coachSummaryPreContent" class="summary-text-box">${escapeHtml(textContent)}</pre>

          <div style="display:flex; gap:10px;">
            <button type="button" id="btnCopyCoachSummary" class="btn" onclick="copyCoachSummaryText()">
              <span>📋 Copy Summary</span>
            </button>
            <button type="button" class="btn btn-secondary" onclick="closeFormattedSummaryModal()">Done</button>
          </div>
        </div>
      `;

      modal.style.display = 'flex';
    }

    function escapeHtml(str) {
      return String(str)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;');
    }

    async function copyCoachSummaryText() {
      const pre = document.getElementById('coachSummaryPreContent');
      const btn = document.getElementById('btnCopyCoachSummary');
      if (!pre) return;

      const text = pre.textContent || pre.innerText;

      try {
        if (navigator.clipboard && window.isSecureContext) {
          await navigator.clipboard.writeText(text);
        } else {
          const ta = document.createElement('textarea');
          ta.value = text;
          ta.style.position = 'fixed';
          ta.style.opacity = '0';
          document.body.appendChild(ta);
          ta.select();
          document.execCommand('copy');
          document.body.removeChild(ta);
        }

        if (btn) {
          btn.innerHTML = `<span>✓ Copied to Clipboard!</span>`;
          btn.style.background = '#10b981';
          setTimeout(() => {
            btn.innerHTML = `<span>📋 Copy Summary</span>`;
            btn.style.background = 'var(--primary)';
          }, 2500);
        }
        showToast('Training summary copied to clipboard!', 'success');
      } catch (err) {
        showToast('Unable to copy automatically. Please select text manually.', 'error');
      }
    }

    function closeFormattedSummaryModal() {
      const modal = document.getElementById('coachSummaryDisplayModal');
      if (modal) modal.style.display = 'none';
    }

    window.openGeneratedSummaryViewModal = openGeneratedSummaryViewModal;
    window.displayFormattedSummaryModal = displayFormattedSummaryModal;
    window.copyCoachSummaryText = copyCoachSummaryText;
    window.closeFormattedSummaryModal = closeFormattedSummaryModal;
    window.generateCoachSummaryText = generateCoachSummaryText;

    function closeSessionSummaryModal() {
      const modal = document.getElementById('sessionSummaryModal');
      if (modal) modal.style.display = 'none';
      switchTab('dashboard');
    }

    window.closeSessionSummaryModal = closeSessionSummaryModal;
    window.handleRestDaySubmit = handleRestDaySubmit;
    // Global bindings to ensure dynamically loaded HTML handlers execute reliably
    window.initSessionItems = initSessionItems;
    window.addSessionItem = addSessionItem;
    window.removeSessionItem = removeSessionItem;
    window.addComboSlot = addComboSlot;
    window.removeComboSlot = removeComboSlot;
    window.onComboSlotFilterChange = onComboSlotFilterChange;
    window.onComboSlotSearchInput = onComboSlotSearchInput;
    window.onComboSlotTrickChange = onComboSlotTrickChange;
    window.onSessionItemSearchInput = onSessionItemSearchInput;
    window.onSessionItemTrickChange = onSessionItemTrickChange;
    window.autoCalcItemMissed = autoCalcItemMissed;
    window.handleMultiSessionSubmit = handleMultiSessionSubmit;
    // Extract unique saved combos exclusively for the active logged-in user
    function getUserPastCombos() {
      if (!appState.currentUser || !appState.sessions) return [];
      const userSessions = typeof getUserFilteredSessions === 'function' ? getUserFilteredSessions() : appState.sessions;
      
      const userComboSessions = userSessions.filter(s => {
        const isCombo = (s.sessionType || s.sessiontype) === 'Combo';
        const name = s.trickName || s.trickname || '';
        return isCombo && name && name.includes(' → ');
      });

      const uniqueNames = [...new Set(userComboSessions.map(s => s.trickName || s.trickname))];
      return uniqueNames.slice(0, 10);
    }

    // Apply a clicked past combo into the active combo builder slots
    function applySuggestedCombo(itemIdx, comboSequenceStr) {
      const item = appState.sessionItems[itemIdx];
      if (!item || !comboSequenceStr) return;

      const trickNames = comboSequenceStr.split(' → ').map(s => s.trim()).filter(Boolean);
      if (trickNames.length === 0) return;

      const allTricks = getAllTricks();
      item.slots = trickNames.map(name => {
        const found = allTricks.find(t => (t.name || t.trickname) === name);
        return {
          categoryFilter: 'ALL',
          familyFilter: 'ALL',
          searchFilter: '',
          selectedTrick: name,
          category: found ? found.category : 'OTHERS',
          family: found ? found.family : 'Custom'
        };
      });

      item.trickName = comboSequenceStr;
      renderSessionItems();
      showToast(`Loaded combo: ${comboSequenceStr}`, 'success');
    }

    window.onComboSlotConesChange = onComboSlotConesChange;
    window.getUserPastCombos = getUserPastCombos;
    window.applySuggestedCombo = applySuggestedCombo;
async function handleRestDaySubmit(e) {
      if (e) { e.preventDefault(); e.stopPropagation(); }

      if (!appState.currentUser) {
        showToast('Please sign in to log activity.', 'error');
        return false;
      }

      const activeSkater = appState.currentUser.skaterName || appState.currentUser.username;
      const dateEl = document.getElementById('logRestDate');
      const notesEl = document.getElementById('logRestNotes');

      const date = dateEl ? dateEl.value : '';
      const notes = notesEl ? notesEl.value.trim() : '';

      if (!date) {
        showToast('Please select a date for your rest day.', 'warning');
        return false;
      }

      // Strict validation: Prevent future dates
      const todayStr = new Date().toISOString().split('T')[0];
      if (date > todayStr) {
        showToast('You cannot log training for a future date.', 'warning');
        return false;
      }

      const restPayload = {
        sessionId: 'REST-' + Date.now(),
        date: date,
        sessionType: 'Rest',
        skaterName: activeSkater,
        userId: activeSkater,
        trickName: 'Rest Day',
        category: 'REST',
        family: '-',
        targetCones: 0,
        completedCones: 0,
        missedCones: 0,
        falls: 0,
        successRate: 0,
        connectedCompletion: 'N/A',
        notes: notes || 'Intentional Recovery'
      };

      appState.sessions.unshift(restPayload);

      if (APPS_SCRIPT_URL && APPS_SCRIPT_URL !== "YOUR_APPS_SCRIPT_WEB_APP_URL") {
        try {
          fetch(APPS_SCRIPT_URL, {
            method: 'POST',
            headers: { 'Content-Type': 'text/plain' },
            body: JSON.stringify({
              action: 'logSession',
              payload: {
                sessionId: restPayload.sessionId,
                date: date,
                skaterName: activeSkater,
                userId: activeSkater,
                sessionNotes: notes || 'Rest Day',
                items: [restPayload]
              }
            })
          });
        } catch(err) { console.error('API Error:', err); }
      }

      showToast(`Rest day recorded for ${date}!`, 'success');
      if (notesEl) notesEl.value = '';
      switchTab('dashboard');
      return false;
    }

    window.handleRestDaySubmit = handleRestDaySubmit;