/**
 * CP Sync — LeetCode Content Script
 * Detects accepted submissions on leetcode.com/problems/*
 * Extracts code, problem info, and pushes to GitHub via background.
 */

(function () {
  'use strict';

  console.log('CP Sync: LeetCode watcher active.');

  let hasSubmitted = false;

  // ── Detect Submit Button & Hook Events ──────────────────────────────────

  const submitObserver = new MutationObserver((_mutations, observer) => {
    const submitBtn = document.querySelector('[data-e2e-locator="console-submit-button"]');
    if (!submitBtn) return;

    observer.disconnect();
    console.log('CP Sync: Found LeetCode submit button.');

    // Click handler
    submitBtn.addEventListener('click', () => onSubmit());

    // Keyboard shortcut: Ctrl+Enter / Cmd+Enter
    document.addEventListener('keydown', (e) => {
      const isMac = navigator.userAgent.includes('Mac');
      if (e.key === 'Enter' && ((isMac && e.metaKey) || (!isMac && e.ctrlKey))) {
        onSubmit();
      }
    });
  });

  submitObserver.observe(document.body, { childList: true, subtree: true });

  // ── On Submit: Poll for Accepted Result ─────────────────────────────────

  function onSubmit() {
    if (hasSubmitted) return;
    hasSubmitted = true;
    console.log('CP Sync: Submission detected, polling for result...');

    let attempts = 0;
    const maxAttempts = 15;

    const pollInterval = setInterval(async () => {
      attempts++;

      if (attempts > maxAttempts) {
        clearInterval(pollInterval);
        hasSubmitted = false;
        console.log('CP Sync: Timed out waiting for result.');
        return;
      }

      const isAccepted = checkAccepted();
      if (!isAccepted) return;

      clearInterval(pollInterval);
      console.log('CP Sync: Accepted! Extracting data...');

      try {
        const data = extractSubmissionData();
        if (data) {
          const response = await sendSubmission(data);
          if (response && response.success) {
            showNotification('✅ Synced to GitHub!', 'success');
          } else {
            showNotification('❌ Sync failed: ' + (response?.error || 'Unknown error'), 'error');
          }
        }
      } catch (err) {
        console.error('CP Sync: Error extracting data:', err);
        showNotification('❌ Sync failed', 'error');
      }

      // Allow re-submission after a delay
      setTimeout(() => { hasSubmitted = false; }, 5000);
    }, 1000);
  }

  // ── Check if Submission was Accepted ────────────────────────────────────

  function checkAccepted() {
    // LeetCode shows "Accepted" in a result element with green text
    const resultElements = document.querySelectorAll('[data-e2e-locator="submission-result"]');
    for (const el of resultElements) {
      if (el.textContent.trim().toLowerCase() === 'accepted') {
        return true;
      }
    }

    // Fallback: search for "Accepted" text in the result area
    const allText = document.body.innerText;
    // Be specific to avoid false positives — look for it near submission context
    const resultArea = document.querySelector('.flex.items-center.gap-2');
    if (resultArea && resultArea.textContent.includes('Accepted')) {
      return true;
    }

    return false;
  }

  // ── Extract Submission Data ─────────────────────────────────────────────

  function extractSubmissionData() {
    // Problem slug from URL
    const urlMatch = window.location.pathname.match(/\/problems\/([^/]+)/);
    if (!urlMatch) return null;
    const problemSlug = urlMatch[1];

    // Problem name from page title or heading
    const titleEl =
      document.querySelector('[data-cy="question-title"]') ||
      document.querySelector('.text-title-large') ||
      document.querySelector('div[class*="title"] > a') ||
      document.querySelector('h1');
    let problemName = titleEl ? titleEl.textContent.trim() : problemSlug;
    // Clean up problem name (remove leading number like "1. Two Sum")
    problemName = problemName.replace(/^\d+\.\s*/, '');

    // Difficulty
    const diffEl =
      document.querySelector('div[class*="text-difficulty-easy"]') ||
      document.querySelector('div[class*="text-difficulty-medium"]') ||
      document.querySelector('div[class*="text-difficulty-hard"]') ||
      document.querySelector('div[class*="text-olive"]') ||   // Easy (green)
      document.querySelector('div[class*="text-yellow"]') ||   // Medium
      document.querySelector('div[class*="text-pink"]');       // Hard
    let difficulty = null;
    if (diffEl) {
      const text = diffEl.textContent.trim().toLowerCase();
      if (text.includes('easy')) difficulty = 'Easy';
      else if (text.includes('medium')) difficulty = 'Medium';
      else if (text.includes('hard')) difficulty = 'Hard';
    }

    // Language from the language selector
    const langBtn =
      document.querySelector('button[id*="headlessui-listbox-button"]') ||
      document.querySelector('.ant-select-selection-item') ||
      document.querySelector('[class*="lang-btn"]');
    let language = langBtn ? langBtn.textContent.trim().toLowerCase() : 'unknown';
    // Clean up common patterns
    language = language.replace(/[0-9+#]+$/g, '').trim() || language;

    // Get the actual language value more reliably
    const langSelectText = document.querySelector('[class*="select__value"]');
    if (langSelectText) {
      language = langSelectText.textContent.trim().toLowerCase();
    }

    const languageExtension = getLanguageExtension(language);

    // Code from Monaco editor
    const code = extractCode();
    if (!code) {
      console.warn('CP Sync: Could not extract code.');
      return null;
    }

    // Problem statement
    const statementEl = document.querySelector('[data-track-load="description_content"]') ||
      document.querySelector('.elfjS') ||
      document.querySelector('[class*="question-content"]');
    let problemStatement = statementEl ? statementEl.innerText.trim() : '';

    return {
      platform: 'leetcode',
      problemName,
      problemSlug,
      difficulty,
      language,
      languageExtension,
      code: sanitizeCode(code),
      problemStatement,
      problemUrl: `https://leetcode.com/problems/${problemSlug}/`,
    };
  }

  // ── Extract Code from Editor ────────────────────────────────────────────

  function extractCode() {
    // Try Monaco view-lines first
    const viewLines = document.querySelectorAll('.view-lines .view-line');
    if (viewLines.length > 0) {
      return Array.from(viewLines)
        .map((line) => line.textContent)
        .join('\n');
    }

    // Fallback: try textarea
    const textareas = document.querySelectorAll('textarea');
    for (const ta of textareas) {
      if (ta.value && ta.value.length > 20) {
        return ta.value;
      }
    }

    // Fallback: CodeMirror
    const cm = document.querySelector('.CodeMirror');
    if (cm && cm.CodeMirror) {
      return cm.CodeMirror.getValue();
    }

    return null;
  }

  // ── Visual Notification ─────────────────────────────────────────────────

  function showNotification(message, type) {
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
      background: type === 'success'
        ? 'linear-gradient(135deg, #10b981, #059669)'
        : 'linear-gradient(135deg, #ef4444, #dc2626)',
      boxShadow: '0 8px 32px rgba(0,0,0,0.3)',
      transition: 'all 0.3s ease',
      opacity: '0',
      transform: 'translateY(10px)',
    });

    document.body.appendChild(div);

    // Animate in
    requestAnimationFrame(() => {
      div.style.opacity = '1';
      div.style.transform = 'translateY(0)';
    });

    // Auto-remove
    setTimeout(() => {
      div.style.opacity = '0';
      div.style.transform = 'translateY(10px)';
      setTimeout(() => div.remove(), 300);
    }, 4000);
  }
})();
