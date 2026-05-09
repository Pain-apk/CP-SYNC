/**
 * CP Sync — HackerRank Content Script
 * Detects accepted submissions on hackerrank.com/challenges/*
 * Extracts code, problem info, and pushes to GitHub via background.
 */

(function () {
  'use strict';

  console.log('CP Sync: HackerRank watcher active.');

  let hasPushed = false;

  // ── MutationObserver: Watch for Successful Submission ───────────────────

  const observer = new MutationObserver(
    debounce(() => {
      if (hasPushed) return;

      const isSuccess = checkSuccess();
      if (!isSuccess) return;

      hasPushed = true;
      observer.disconnect();
      console.log('CP Sync: HackerRank success detected! Extracting data...');

      extractAndPush();
    }, 500)
  );

  observer.observe(document.body, {
    childList: true,
    subtree: true,
    characterData: true,
  });

  // ── Check for Success ───────────────────────────────────────────────────

  function checkSuccess() {
    const bodyText = document.body.innerText;

    // HackerRank shows these on full success
    if (
      bodyText.includes('Congratulations') ||
      bodyText.includes('You have passed all test cases') ||
      bodyText.includes('You successfully completed')
    ) {
      return true;
    }

    // Check for the success status icon/badge
    const statusEls = document.querySelectorAll('.congrats-wrapper, .congratulations-wrapper, .test-case-result');
    for (const el of statusEls) {
      if (el.textContent.includes('Congratulations') || el.classList.contains('success')) {
        return true;
      }
    }

    return false;
  }

  // ── Extract Data and Push ───────────────────────────────────────────────

  async function extractAndPush() {
    try {
      const data = extractSubmissionData();
      if (!data) {
        console.warn('CP Sync: Could not extract HackerRank submission data.');
        hasPushed = false;
        return;
      }

      console.log('CP Sync: Extracted Data:', data);

      const response = await sendSubmission(data);
      console.log('CP Sync: Background Response:', response);

      if (response && response.success) {
        showNotification('✅ Synced to GitHub!', 'success');
      } else {
        showNotification('❌ Sync failed: ' + (response?.error || 'Unknown error'), 'error');
        hasPushed = false;
      }
    } catch (err) {
      console.error('CP Sync: Error in extractAndPush:', err);
      showNotification('❌ Sync failed', 'error');
      hasPushed = false;
    }
  }

  // ── Extract Submission Data ─────────────────────────────────────────────

  function extractSubmissionData() {
    // Problem slug from URL: /challenges/{slug}/problem or /contests/{contest}/challenges/{slug}
    const urlMatch = window.location.pathname.match(
      /\/challenges\/([^/]+)/
    );
    if (!urlMatch) return null;
    const problemSlug = urlMatch[1];

    // Problem name from title
    const titleEl =
      document.querySelector('.challenge-title') ||
      document.querySelector('.challenge-view h2') ||
      document.querySelector('h1.page-label') ||
      document.querySelector('h1');
    let problemName = titleEl ? titleEl.textContent.trim() : problemSlug;

    // Difficulty
    const diffEl = document.querySelector('.difficulty-label, .sidebar-problem-difficulty, .challenge-sidebar .difficulty');
    let difficulty = null;
    if (diffEl) {
      const text = diffEl.textContent.trim().toLowerCase();
      if (text.includes('easy')) difficulty = 'Easy';
      else if (text.includes('medium')) difficulty = 'Medium';
      else if (text.includes('hard')) difficulty = 'Hard';
    }

    // Language from the language selector
    const langSelect =
      document.querySelector('.select-language .custom-select__value') ||
      document.querySelector('#select-lang .select2-chosen') ||
      document.querySelector('.editor-language-picker .css-1hwfws3') ||
      document.querySelector('[class*="language-selector"] .select__single-value');
    let language = langSelect ? langSelect.textContent.trim().toLowerCase() : 'unknown';
    const languageExtension = getLanguageExtension(language);

    // Code from editor
    const code = extractCode();
    if (!code) return null;

    // Problem statement
    const statementEl =
      document.querySelector('.challenge-body-html') ||
      document.querySelector('.challenge_problem_statement') ||
      document.querySelector('.problem-statement');
    let problemStatement = statementEl ? statementEl.innerText.trim() : '';

    return {
      platform: 'hackerrank',
      problemName,
      problemSlug,
      difficulty,
      language,
      languageExtension,
      code: sanitizeCode(code),
      problemStatement,
      problemUrl: `https://www.hackerrank.com/challenges/${problemSlug}/problem`,
    };
  }

  // ── Extract Code from Editor ────────────────────────────────────────────

  function extractCode() {
    // Monaco editor view-lines
    const viewLines = document.querySelectorAll('.view-lines .view-line');
    if (viewLines.length > 0) {
      return Array.from(viewLines)
        .map((line) => line.textContent)
        .join('\n');
    }

    // CodeMirror
    const cm = document.querySelector('.CodeMirror');
    if (cm && cm.CodeMirror) {
      return cm.CodeMirror.getValue();
    }

    // Ace editor
    const aceEditor = document.querySelector('.ace_editor');
    if (aceEditor && window.ace) {
      try {
        const editor = window.ace.edit(aceEditor);
        return editor.getValue();
      } catch {}
    }

    // Fallback: textarea
    const textareas = document.querySelectorAll('textarea.inputarea, textarea');
    for (const ta of textareas) {
      if (ta.value && ta.value.length > 10) {
        return ta.value;
      }
    }

    return null;
  }

  // ── Visual Notification ─────────────────────────────────────────────────

  function showNotification(message, type) {
    console.log(`[CP Sync Notification] ${type.toUpperCase()}: ${message}`);
    const existing = document.getElementById('cpsync-notification');
    if (existing) existing.remove();

    const div = document.createElement('div');
    div.id = 'cpsync-notification';
    div.textContent = message;
    Object.assign(div.style, {
      position: 'fixed',
      bottom: '24px',
      right: '24px',
      padding: '12px 20px',
      borderRadius: '10px',
      color: '#fff',
      fontSize: '14px',
      fontWeight: '600',
      fontFamily: 'Inter, system-ui, sans-serif',
      zIndex: '99999',
      background:
        type === 'success'
          ? 'linear-gradient(135deg, #10b981, #059669)'
          : 'linear-gradient(135deg, #ef4444, #dc2626)',
      boxShadow: '0 8px 32px rgba(0,0,0,0.3)',
      transition: 'all 0.3s ease',
      opacity: '0',
      transform: 'translateY(10px)',
    });

    document.body.appendChild(div);

    requestAnimationFrame(() => {
      div.style.opacity = '1';
      div.style.transform = 'translateY(0)';
    });

    setTimeout(() => {
      div.style.opacity = '0';
      div.style.transform = 'translateY(10px)';
      setTimeout(() => div.remove(), 300);
    }, 4000);
  }
})();
