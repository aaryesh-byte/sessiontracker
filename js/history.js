// Training history functionality.


    function renderHistory() {
      const container = document.getElementById('historyList');
      if (!container || !appState.currentUser) return;

      const userRecords = typeof getUserFilteredSessions === 'function' ? getUserFilteredSessions() : appState.sessions;

      if (userRecords.length === 0) {
        container.innerHTML = `<div class="glass-card empty-state"><div class="empty-icon">📜</div><div class="empty-text">No practice sessions logged yet.</div><button class="btn" style="max-width:200px; margin:0 auto;" onclick="switchTab('log')">Log Training Session</button></div>`;
        return;
      }

      const typeEl = document.getElementById('histType');
      const typeFilter = typeEl ? typeEl.value : 'ALL';

      const monthEl = document.getElementById('histMonth');
      const monthFilter = monthEl ? monthEl.value : '';

      const dateEl = document.getElementById('histDate');
      const dateFilter = dateEl ? dateEl.value : '';

      const filtered = userRecords.filter(s => {
        const sType = s.sessionType || 'Single';
        if (typeFilter !== 'ALL' && sType !== typeFilter) return false;
        if (dateFilter) {
          if (s.date !== dateFilter) return false;
        } else if (monthFilter && !String(s.date).startsWith(monthFilter)) {
          return false;
        }
        return true;
      });

      if (filtered.length === 0) {
        container.innerHTML = `<div class="glass-card empty-state"><div class="empty-icon">📜</div><div class="empty-text">No practice sessions logged yet.</div><button class="btn" style="max-width:200px; margin:0 auto;" onclick="switchTab('log')">Log Training Session</button></div>`;
        return;
      }

      // Group history items by Date so that the "Generate Summary" button appears once per day/session
      const groupsByDate = {};
      filtered.forEach(s => {
        const d = s.date || 'Unknown Date';
        if (!groupsByDate[d]) groupsByDate[d] = [];
        groupsByDate[d].push(s);
      });

      const sortedDates = Object.keys(groupsByDate).sort((a, b) => b.localeCompare(a));

      container.innerHTML = sortedDates.map(dateKey => {
        const dayItems = groupsByDate[dateKey];
        const isRestDay = dayItems.length === 1 && ((dayItems[0].sessionType || dayItems[0].sessiontype) === 'Rest' || (dayItems[0].trickName || dayItems[0].trickname) === 'Rest Day');
        const formattedDate = typeof formatSummaryDate === 'function' ? formatSummaryDate(dateKey) : dateKey;

        const itemsHtml = dayItems.map(s => {
          const sType = s.sessionType || s.sessiontype || 'Single';
          const isRest = sType === 'Rest' || (s.trickName || s.trickname) === 'Rest Day';
          const isPerformance = sType === 'Performance' || (s.category || '') === 'PERFORMANCE';
          const isCombo = sType === 'Combo';
          const success = s.successRate || s.successrate || 0;
          const target = s.targetCones || s.targetcones || 0;
          const completed = s.completedCones || s.completedcones || 0;
          const missed = s.missedCones || s.kickedmissedcones || s.missedcones || 0;
          const connected = s.connectedCompletion || s.connectedcompletion || 'N/A';

          if (isPerformance) {
            const snapshot = s.performanceSnapshot || { items: [] };

            let scoreData = { completedCount: 0, totalIndividualTricks: 0, isValid: false, totalScore: s.performanceScore || 0, smoothness: s.smoothnessScore || 0, footwork: s.footworkScore || 0 };
            if (typeof PERFORMANCE_SCORING_CONFIG !== 'undefined' && PERFORMANCE_SCORING_CONFIG.calculatePerformanceScore) {
              scoreData = PERFORMANCE_SCORING_CONFIG.calculatePerformanceScore(snapshot);
            } else {
              scoreData.completedCount = s.completedCones || 0;
              scoreData.totalIndividualTricks = s.targetCones || (snapshot.items ? snapshot.items.length : 0);
              scoreData.isValid = scoreData.completedCount >= 9;
            }

            const completedTricks = scoreData.completedCount;
            const totalTricks = scoreData.totalIndividualTricks || (snapshot.items ? snapshot.items.length : 0);
            const isValid = scoreData.isValid;
            const totalPts = s.performanceScore || scoreData.totalScore || 0;
            const smoothnessVal = s.smoothnessScore !== undefined && s.smoothnessScore !== null ? s.smoothnessScore : scoreData.smoothness;
            const footworkVal = s.footworkScore !== undefined && s.footworkScore !== null ? s.footworkScore : scoreData.footwork;

            return `
              <div class="history-item" style="border-left:3px solid #fb7185; margin-bottom:8px;">
                <div class="history-header">
                  <div>
                    <div class="history-title">🎭 ${s.trickName || 'Performance Routine'}</div>
                    <div style="font-size:0.75rem; color:var(--on-surface-muted); margin-top:2px;">
                      <span class="badge badge-perf">Performance</span>
                      <span class="badge ${isValid ? 'badge-combo' : 'badge-danger'}">
                        ${completedTricks}/${PERFORMANCE_SCORING_CONFIG.minCompletedTricksRequired || 9} Completed ${isValid ? '✓' : '(Min 9 Req.)'}
                      </span>
                    </div>
                  </div>
                  <span class="badge badge-combo">${totalPts} pts</span>
                </div>
                <div class="history-stats">
                  <span>🎯 Tricks Completed: ${completedTricks} / ${totalTricks}</span>
                  <span>✨ Smoothness: ${smoothnessVal}</span>
                  <span>⚡ Footwork: ${footworkVal}</span>
                </div>
                ${snapshot.items && snapshot.items.length > 0 ? `
                  <div class="history-perf-items-container" style="margin-top:10px;">
                    ${snapshot.items.map((it, itemIdx) => {
                      const isCombo = it.type === 'combo';
                      if (isCombo) {
                        const comboList = Array.isArray(it.comboTricks) ? it.comboTricks.filter(Boolean) : (it.name ? it.name.split(' → ').filter(Boolean) : []);
                        const subStatus = it.comboSubCompleted || {};
                        return `
                          <div class="history-perf-combo-card" style="background:var(--bg-surface); border:1px solid var(--border-razor); border-radius:var(--radius-md); padding:8px 10px; margin-bottom:6px;">
                            <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:4px;">
                              <span style="font-family:var(--font-mono); font-size:0.75rem; font-weight:700; color:var(--on-surface);">
                                #${itemIdx + 1} [Combo • ${comboList.length} Tricks] ${it.name || 'Combo Sequence'}
                              </span>
                              <span class="badge ${it.completed ? 'badge-combo' : 'badge-danger'}" style="font-size:0.6rem; padding:2px 6px;">
                                ${it.completed ? 'COMBO COMPLETE' : 'PARTIAL / INCOMPLETE'}
                              </span>
                            </div>
                            <div class="history-perf-pills">
                              ${comboList.map((subName, sIdx) => {
                                const isSubDone = subStatus[sIdx] === true || (subStatus[sIdx] === undefined && it.completed === true);
                                return `
                                  <span class="history-perf-pill ${isSubDone ? 'is-done' : 'is-missed'}">
                                    ${isSubDone ? '✓' : '✗'} ${subName}
                                  </span>
                                `;
                              }).join('')}
                            </div>
                          </div>
                        `;
                      } else {
                        return `
                          <div class="history-perf-pills" style="margin-bottom:4px;">
                            <span class="history-perf-pill ${it.completed ? 'is-done' : 'is-missed'}">
                              ${it.completed ? '✓' : '✗'} #${itemIdx + 1} ${it.name || 'Trick'}
                            </span>
                          </div>
                        `;
                      }
                    }).join('')}
                  </div>
                ` : ''}
                ${s.notes ? `<div style="font-size:0.8125rem; color:var(--on-surface); margin-top:8px; font-style:italic; border-top:1px solid var(--border-razor); padding-top:6px;">"${s.notes}"</div>` : ''}
              </div>
            `;
          }

          if (isRest) {
            return `
              <div class="history-item" style="border-left:3px solid #f59e0b; margin-bottom:8px;">
                <div class="history-header">
                  <div>
                    <div class="history-title">🟡 Rest &amp; Recovery Day</div>
                    <div style="font-size:0.75rem; color:var(--on-surface-muted); margin-top:2px;">
                      <span class="badge badge-rest">Rest Day</span>
                    </div>
                  </div>
                </div>
                <div style="font-size:0.8125rem; color:var(--on-surface); font-style:italic; margin-top:4px;">
                  "${s.notes || 'Intentional Recovery'}"
                </div>
              </div>
            `;
          }

          // Extract metadata if notes contain stringified JSON
          let meta = s.itemMetadata || null;
          let displayNotes = s.notes || '';
          if (!meta && typeof displayNotes === 'string' && displayNotes.trim().startsWith('{')) {
            try {
              meta = JSON.parse(displayNotes);
              displayNotes = meta.userNotes || meta.notes || '';
            } catch(e) {}
          } else if (meta && meta.userNotes !== undefined) {
            displayNotes = meta.userNotes;
          }

          let tAttempts = Number(s.targetAttempts || s.targetattempts || (meta && meta.targetAttempts) || 10);
          let taken = Number(s.totalAttemptsTaken || s.totalattemptstaken || (meta && meta.totalAttemptsTaken) || s.completedAttempts || tAttempts);

          if (tAttempts <= 0) tAttempts = 10;
          if (taken <= 0) taken = tAttempts;

          const calculatedRate = (typeof calculateCoachSuccessRate === 'function')
            ? calculateCoachSuccessRate(tAttempts, taken)
            : (taken > 0 ? Math.min(100, parseFloat(((tAttempts / taken) * 100).toFixed(2))) : 100);

          if (isCombo) {
            const subTricks = typeof extractComboSubTricks === 'function' ? extractComboSubTricks(s) : [];
            const allTricks = typeof getAllTricks === 'function' ? getAllTricks() : PREDEFINED_TRICKS;
            const subTricksPills = subTricks.map(sub => {
              const subName = typeof sub === 'object' ? (sub.name || sub.selectedTrick || '') : sub;
              const conesVal = typeof sub === 'object' && sub.cones !== undefined && sub.cones !== '' ? Number(sub.cones) : null;
              const found = allTricks.find(t => (t.name || t.trickname) === subName);
              const subCat = found ? String(found.category || '').toUpperCase() : (typeof sub === 'object' ? String(sub.category || '').toUpperCase() : '');
              const unitLabel = subCat === 'SPINNING' ? 'spins' : 'cones';
              const displayCones = (conesVal !== null && !isNaN(conesVal)) ? `: ${conesVal} ${unitLabel}` : '';
              return `
                <span class="history-perf-pill is-done" style="font-size:0.7rem; padding:3px 8px;">
                  🔗 ${subName}${displayCones}
                </span>
              `;
            }).join('');

            return `
              <div class="history-item" style="margin-bottom:8px; border-left:3px solid var(--primary);">
                <div class="history-header">
                  <div>
                    <div class="history-title" style="color:var(--primary);">🔗 ${s.trickName || s.trickname}</div>
                    <div style="font-size:0.75rem; color:var(--on-surface-muted); margin-top:2px;">
                      <span class="badge badge-combo">Combo Sequence</span> <span class="badge badge-family">Fam ${s.family || 'Custom'}</span>
                    </div>
                  </div>
                  <span class="badge" style="background:${calculatedRate >= 80 ? 'var(--primary-soft)' : 'rgba(245, 158, 11, 0.15)'}; color:${calculatedRate >= 80 ? 'var(--primary)' : 'var(--badge-amber-text)'}; border: 1px solid ${calculatedRate >= 80 ? 'var(--primary-border)' : 'rgba(245, 158, 11, 0.32)'}">
                    ${calculatedRate}% Success
                  </span>
                </div>
                <div class="history-stats">
                  <span style="color:var(--primary); font-weight:700;">🎯 Target Attempts: ${tAttempts} | Total Taken: ${taken}</span>
                </div>
                ${subTricks.length > 0 ? `<div class="history-perf-pills" style="margin-top:8px;">${subTricksPills}</div>` : ''}
                ${displayNotes ? `<div style="font-size:0.8125rem; color:var(--on-surface); margin-top:8px; font-style:italic; border-top:1px solid var(--border-razor); padding-top:6px;">"${displayNotes}"</div>` : ''}
              </div>
            `;
          }

          return `
            <div class="history-item" style="margin-bottom:8px;">
              <div class="history-header" style="align-items:center;">
                <div style="flex:1; min-width:0;">
                  <div class="history-title" style="white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">${s.trickName || s.trickname}</div>
                  <div style="font-size:0.75rem; color:var(--on-surface-muted); margin-top:4px; display:flex; gap:6px; flex-wrap:wrap;">
                    <span class="badge badge-category">${s.category}</span> <span class="badge badge-family">Fam ${s.family}</span>
                  </div>
                </div>
                <span class="badge" style="flex-shrink:0; background:${calculatedRate >= 80 ? 'var(--primary-soft)' : 'rgba(245, 158, 11, 0.15)'}; color:${calculatedRate >= 80 ? 'var(--primary)' : 'var(--badge-amber-text)'}; border: 1px solid ${calculatedRate >= 80 ? 'var(--primary-border)' : 'rgba(245, 158, 11, 0.32)'}">
                  ${calculatedRate}% Success
                </span>
              </div>
              <div class="history-stats">
                <span>🎯 Target Cones: ${target}</span>
                <span style="color:var(--primary); font-weight:700;">🔄 Attempts: ${tAttempts} target / ${taken} taken</span>
              </div>
              ${displayNotes ? `<div style="font-size:0.8125rem; color:var(--on-surface); margin-top:8px; font-style:italic; border-top:1px solid var(--border-razor); padding-top:6px;">"${displayNotes}"</div>` : ''}
            </div>
          `;
        }).join('');

        return `
          <section class="history-day-group">
            <div class="history-day-header">
              <strong>${formattedDate}</strong>
              ${isRestDay ? '<span class="badge badge-rest">Rest Day</span>' : ''}
            </div>
            ${itemsHtml}
            <button class="btn" type="button" onclick="generateDailySummaryFromHistory('${dateKey}')">Generate Summary</button>
          </section>
        `;
      }).join('');
    }

    function clearHistoryDateFilter() {
      const dateEl = document.getElementById('histDate');
      if (dateEl) dateEl.value = '';
      const monthEl = document.getElementById('histMonth');
      if (monthEl) monthEl.value = '';
      renderHistory();
    }
    function generateDailySummaryFromHistory(dateKey) {
      if (!appState.currentUser || !appState.sessions) return;
      const userRecords = typeof getUserFilteredSessions === 'function' ? getUserFilteredSessions() : appState.sessions;
      
      const daySessions = userRecords.filter(s => s.date === dateKey);

      if (daySessions.length === 0) {
        showToast(`No training sessions found for ${dateKey}`, 'warning');
        return;
      }

      const summaryText = typeof generateCoachSummaryText === 'function' ? 
        generateCoachSummaryText(daySessions, dateKey) : `Training summary for ${dateKey}`;

      if (typeof displayFormattedSummaryModal === 'function') {
        displayFormattedSummaryModal(`Training Summary (${dateKey})`, summaryText);
      }
    }

    function getWeekRange(dateInput) {
      const d = dateInput ? new Date(dateInput) : new Date();
      const day = d.getDay();
      const diffToMon = d.getDate() - day + (day === 0 ? -6 : 1);
      
      const mon = new Date(d.setDate(diffToMon));
      const sun = new Date(mon);
      sun.setDate(mon.getDate() + 6);

      const monStr = mon.toISOString().split('T')[0];
      const sunStr = sun.toISOString().split('T')[0];

      return { monday: monStr, sunday: sunStr, monDate: mon, sunDate: sun };
    }

    function handleGenerateWeeklySummaryClick() {
      if (!appState.currentUser || !appState.sessions) return;
      const picker = document.getElementById('histWeeklyPicker');
      const targetDate = (picker && picker.value) ? picker.value : new Date().toISOString().split('T')[0];

      const weekRange = getWeekRange(targetDate);
      const userRecords = typeof getUserFilteredSessions === 'function' ? getUserFilteredSessions() : appState.sessions;

      const weekSessions = userRecords.filter(s => {
        return s.date && s.date >= weekRange.monday && s.date <= weekRange.sunday;
      });

      if (weekSessions.length === 0) {
        showToast(`No training logged for week ${weekRange.monday} to ${weekRange.sunday}`, 'warning');
        return;
      }

      const summaryText = generateWeeklyReportText(weekSessions, weekRange);
      if (typeof displayFormattedSummaryModal === 'function') {
        displayFormattedSummaryModal(`Weekly Training Report (${weekRange.monday} → ${weekRange.sunday})`, summaryText);
      }
    }

    function generateWeeklyReportText(weekSessions, weekRange) {
      const lines = [];
      const fMon = typeof formatSummaryDate === 'function' ? formatSummaryDate(weekRange.monday) : weekRange.monday;
      const fSun = typeof formatSummaryDate === 'function' ? formatSummaryDate(weekRange.sunday) : weekRange.sunday;

      lines.push(`Weekly Training Report: ${fMon} – ${fSun}`);
      lines.push('====================================');
      lines.push('');

      // Group sessions by distinct date
      const dateMap = {};
      weekSessions.forEach(s => {
        if (!dateMap[s.date]) dateMap[s.date] = [];
        dateMap[s.date].push(s);
      });

      const sortedDates = Object.keys(dateMap).sort();

      sortedDates.forEach(d => {
        const dayItems = dateMap[d];
        const isRest = dayItems.some(s => (s.sessionType || s.sessiontype) === 'Rest' || (s.trickName || s.trickname) === 'Rest Day');

        if (isRest) {
          const rRec = dayItems.find(s => (s.sessionType || s.sessiontype) === 'Rest' || (s.trickName || s.trickname) === 'Rest Day');
          lines.push(typeof formatSummaryDate === 'function' ? formatSummaryDate(d) : d);
          lines.push('Rest & Recovery Day');
          if (rRec && rRec.notes) lines.push(`Note: "${rRec.notes}"`);
          lines.push('------------------------------------');
          lines.push('');
        } else {
          const daySummary = typeof generateCoachSummaryText === 'function' ? 
            generateCoachSummaryText(dayItems, d) : `Training completed on ${d}`;
          lines.push(daySummary);
          lines.push('------------------------------------');
          lines.push('');
        }
      });

      // Overall weekly volume summary
      const uniqueTrainingDays = new Set(
        weekSessions.filter(s => (s.sessionType || s.sessiontype) !== 'Rest' && (s.trickName || s.trickname) !== 'Rest Day')
                    .map(s => s.date)
      ).size;
      const totalRestDays = new Set(
        weekSessions.filter(s => (s.sessionType || s.sessiontype) === 'Rest' || (s.trickName || s.trickname) === 'Rest Day')
                    .map(s => s.date)
      ).size;

      lines.push('Weekly Summary:');
      lines.push(`- Active Training Days: ${uniqueTrainingDays}`);
      if (totalRestDays > 0) lines.push(`- Rest Days: ${totalRestDays}`);

      return lines.join('\n');
    }

    window.renderHistory = renderHistory;
    window.clearHistoryDateFilter = clearHistoryDateFilter;
    window.generateDailySummaryFromHistory = generateDailySummaryFromHistory;
    window.handleGenerateWeeklySummaryClick = handleGenerateWeeklySummaryClick;
    window.generateWeeklyReportText = generateWeeklyReportText;