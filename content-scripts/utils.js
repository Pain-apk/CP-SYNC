/**
 * CP Sync — Shared Utilities
 * Used by all platform content scripts.
 */

// ── Language Extension Mapping ──────────────────────────────────────────────
const LANGUAGE_MAP = {
  'javascript': '.js',
  'python': '.py',
  'python3': '.py',
  'java': '.java',
  'c++': '.cpp',
  'cpp': '.cpp',
  'c': '.c',
  'c#': '.cs',
  'csharp': '.cs',
  'ruby': '.rb',
  'swift': '.swift',
  'go': '.go',
  'golang': '.go',
  'scala': '.scala',
  'kotlin': '.kt',
  'rust': '.rs',
  'php': '.php',
  'typescript': '.ts',
  'racket': '.rkt',
  'erlang': '.erl',
  'elixir': '.ex',
  'dart': '.dart',
  'bash': '.sh',
  'mysql': '.sql',
  'mssql': '.sql',
  'oraclesql': '.sql',
  'sql': '.sql',
  'r': '.r',
  'perl': '.pl',
  'haskell': '.hs',
  'clojure': '.clj',
  'lua': '.lua',
  'pascal': '.pas',
  'objective-c': '.m',
  'fortran': '.f90',
};

/**
 * Maps a language name to its file extension.
 * @param {string} language - The programming language name.
 * @returns {string} The file extension including the dot, e.g. '.js'
 */
function getLanguageExtension(language) {
  if (!language) return '.txt';
  const key = language.toLowerCase().trim();
  return LANGUAGE_MAP[key] || '.txt';
}

/**
 * Cleans and sanitizes extracted code.
 * @param {string} code - Raw code from the editor.
 * @returns {string} Cleaned code string.
 */
function sanitizeCode(code) {
  if (!code) return '';
  // Remove zero-width characters and normalize line endings
  return code
    .replace(/[\u200B-\u200D\uFEFF]/g, '')
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .trim();
}

/**
 * Generates a formatted README markdown for a problem.
 * @param {Object} params
 * @param {string} params.name - Problem name
 * @param {string} params.difficulty - Difficulty level
 * @param {string} params.platform - Platform name
 * @param {string} params.statement - Problem statement (HTML or text)
 * @param {string} params.url - Link to the original problem
 * @returns {string} Formatted markdown README content
 */
function createProblemReadme({ name, difficulty, platform, statement, url }) {
  const diffBadge = difficulty ? `**Difficulty:** ${difficulty}` : '';
  const lines = [
    `# ${name}`,
    '',
    `**Platform:** ${platform}  `,
    diffBadge,
    `**Link:** [View Problem](${url})`,
    '',
    '---',
    '',
    '## Problem Statement',
    '',
    statement || '_Problem statement not available._',
    '',
    '---',
    `_Synced by [CP Sync](https://github.com/) on ${new Date().toLocaleDateString()}_`,
  ];
  return lines.filter(line => line !== false && line !== '').join('\n');
}

/**
 * Sends a submission payload to the background service worker.
 * @param {Object} payload
 * @returns {Promise}
 */
function sendSubmission(payload) {
  return chrome.runtime.sendMessage({
    type: 'SUBMISSION_ACCEPTED',
    payload,
  });
}

/**
 * Waits for a DOM element to appear.
 * @param {string} selector - CSS selector
 * @param {number} timeout - Max wait time in ms (default 15000)
 * @returns {Promise<Element>}
 */
function waitForElement(selector, timeout = 15000) {
  return new Promise((resolve, reject) => {
    const el = document.querySelector(selector);
    if (el) return resolve(el);

    const observer = new MutationObserver(() => {
      const el = document.querySelector(selector);
      if (el) {
        observer.disconnect();
        resolve(el);
      }
    });

    observer.observe(document.body, { childList: true, subtree: true });

    setTimeout(() => {
      observer.disconnect();
      reject(new Error(`Timeout waiting for element: ${selector}`));
    }, timeout);
  });
}

/**
 * Encodes a string to base64 (UTF-8 safe).
 * @param {string} str
 * @returns {string}
 */
function encodeB64(str) {
  return btoa(unescape(encodeURIComponent(str)));
}

/**
 * Decodes a base64 string to UTF-8.
 * @param {string} data
 * @returns {string}
 */
function decodeB64(data) {
  return decodeURIComponent(escape(atob(data)));
}

/**
 * Creates a slug from a problem name.
 * e.g. "Two Sum" → "Two-Sum"
 * @param {string} name
 * @returns {string}
 */
function slugify(name) {
  return name
    .trim()
    .replace(/[^\w\s-]/g, '')
    .replace(/\s+/g, '-');
}

/**
 * Debounce utility.
 */
function debounce(fn, delayMs) {
  let timer;
  return function (...args) {
    clearTimeout(timer);
    timer = setTimeout(() => fn.apply(this, args), delayMs);
  };
}

console.log('CP Sync: Utils loaded.');
