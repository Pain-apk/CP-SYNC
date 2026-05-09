/**
 * CP Sync — CodeChef Content Script
 * Detects accepted submissions on codechef.com/problems/*
 * Extracts code, problem info, and pushes to GitHub via background.
 */

(function () {
  'use strict';

  console.log('CP Sync: CodeChef watcher active.');

  let hasPushed = false;

  // ── MutationObserver: Watch for Successful Submission ───────────────────

  const observer = new MutationObserver(
    debounce(() => {
      if (hasPushed) return;

      const isSuccess = checkSuccess();
      if (!isSuccess) return;

      hasPushed = true;
      observer.disconnect();
      console.log('CP Sync: CodeChef Accepted detected! Extracting data...');

      extractAndPush();
    }, 500)
  );

  observer.observe(document.body, {
    childList: true,
    subtree: true,
    characterData: true,
  });

  // ── Check for Accepted ──────────────────────────────────────────────────

  function checkSuccess() {
    // CodeChef shows verdict in various ways depending on the page version:

    // 1. Check for "Accepted" text in result/verdict area
    const verdictEls = document.querySelectorAll(
      '._result_status, .result-message, [class*="status"], [class*="verdict"], [class*="result"]'
    );
    for (const el of verdictEls) {
      const text = el.textContent.trim().toLowerCase();
      if (text === 'accepted' || text.includes('accepted') || text === 'ac') {
        return true;
      }
    }

    // 2. Check for green success indicators
    const successEl = document.querySelector(
      '[class*="accepted"], [class*="correct"], .success-icon'
    );
    if (successEl) return true;

    // 3. Broader text scan in the result area
    const resultArea = document.querySelector('#status-table, .status-table, [class*="submission"]');
    if (resultArea) {
      const text = resultArea.textContent.toLowerCase();
      if (text.includes('accepted') && !text.includes('not accepted') && !text.includes('partially')) {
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
        console.warn('CP Sync: Could not extract CodeChef submission data.');
        hasPushed = false;
        return;
      }

      const response = await sendSubmission(data);
      if (response && response.success) {
        showNotification('✅ Synced to GitHub!', 'success');
      } else {
        showNotification('❌ Sync failed: ' + (response?.error || 'Unknown error'), 'error');
        hasPushed = false;
      }
    } catch (err) {
      console.error('CP Sync: Error:', err);
      showNotification('❌ Sync failed', 'error');
      hasPushed = false;
    }
  }

  // ── Extract Submission Data ─────────────────────────────────────────────

  function extractSubmissionData() {
    // Problem code from URL
    // URLs can be: /problems/FLOW001, /submit/FLOW001, /PRACTICE/problems/FLOW001
    const urlMatch = window.location.pathname.match(
      /\/(?:problems|submit)\/([A-Za-z0-9_]+)/
    );
    if (!urlMatch) return null;
    const problemSlug = urlMatch[1];

    // Problem name from title
    const titleEl =
      document.querySelector('h1.problem-name') ||
      document.querySelector('.breadcrumb .active') ||
      document.querySelector('h1') ||
      document.querySelector('.problem-statement h3');
    let problemName = titleEl ? titleEl.textContent.trim() : problemSlug;
    // Clean up: if it starts with the code, keep it; otherwise use it as-is
    if (problemName === '' || problemName.length > 100) {
      problemName = problemSlug;
    }

    // Difficulty — CodeChef doesn't always show difficulty cleanly
    const diffEl = document.querySelector(
      '[class*="difficulty"], .problem-difficulty, .diff-tag'
    );
    let difficulty = null;
    if (diffEl) {
      const text = diffEl.textContent.trim().toLowerCase();
      if (text.includes('easy') || text.includes('beginner') || text.includes('school')) difficulty = 'Easy';
      else if (text.includes('medium') || text.includes('intermediate')) difficulty = 'Medium';
      else if (text.includes('hard') || text.includes('challenge') || text.includes('advanced')) difficulty = 'Hard';
    }

    // Language from the language picker
    const langSelect =
      document.querySelector('.language-selector .selected, [class*="language"] select, [class*="lang-select"]') ||
      document.querySelector('.react-select__single-value');
    let language = langSelect ? langSelect.textContent.trim().toLowerCase() : 'unknown';
    const languageExtension = getLanguageExtension(language);

    // Code from editor
    const code = extractCode();
    if (!code) return null;

    // Problem statement
    const statementEl =
      document.querySelector('.problem-statement') ||
      document.querySelector('.problem_content') ||
      document.querySelector('[class*="problem-description"]');
    let problemStatement = statementEl ? statementEl.innerText.trim() : '';

    return {
      platform: 'codechef',
      problemName,
      problemSlug,
      difficulty,
      language,
      languageExtension,
      code: sanitizeCode(code),
      problemStatement,
      problemUrl: `https://www.codechef.com/problems/${problemSlug}`,
    };
  }

  // ── Extract Code from Editor ────────────────────────────────────────────

  function extractCode() {
    // Monaco editor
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
    if (aceEditor) {
      const aceContent = aceEditor.querySelector('.ace_text-layer');
      if (aceContent) {
        return Array.from(aceContent.querySelectorAll('.ace_line'))
          .map((line) => line.textContent)
          .join('\n');
      }
    }

    // Fallback: textarea
    const textareas = document.querySelectorAll('textarea');
    for (const ta of textareas) {
      if (ta.value && ta.value.length > 10) {
        return ta.value;
      }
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
