/**
 * CP Sync — Popup Script
 * Manages the popup UI state: auth, repo setup, and stats display.
 */

// ── OAuth Config ────────────────────────────────────────────────────────────
// Replace with YOUR GitHub OAuth App Client ID
const CLIENT_ID = 'YOUR_CLIENT_ID';
const SCOPES = ['public_repo'];
const AUTHORIZE_URL = `https://github.com/login/oauth/authorize?client_id=${CLIENT_ID}&scope=${SCOPES.join('%20')}`;

// ── DOM Elements ────────────────────────────────────────────────────────────
const stateUnauth = document.getElementById('state-unauth');
const stateNoRepo = document.getElementById('state-no-repo');
const stateActive = document.getElementById('state-active');

const btnAuthorize = document.getElementById('btn-authorize');
const btnSetup = document.getElementById('btn-setup');
const btnUnlink = document.getElementById('btn-unlink');

// ── Initialize ──────────────────────────────────────────────────────────────
document.addEventListener('DOMContentLoaded', async () => {
  const data = await getStorage([
    'cpsync_token',
    'cpsync_username',
    'cpsync_hook',
    'mode_type',
    'stats',
  ]);

  if (!data.cpsync_token) {
    showState('unauth');
  } else if (!data.cpsync_hook || data.mode_type !== 'commit') {
    showState('no-repo');
    document.getElementById('display-username-norep').textContent = `@${data.cpsync_username}`;
  } else {
    showState('active');
    populateActiveState(data);
  }
});

// ── State Management ────────────────────────────────────────────────────────

function showState(state) {
  stateUnauth.classList.add('hidden');
  stateNoRepo.classList.add('hidden');
  stateActive.classList.add('hidden');

  if (state === 'unauth') stateUnauth.classList.remove('hidden');
  else if (state === 'no-repo') stateNoRepo.classList.remove('hidden');
  else if (state === 'active') stateActive.classList.remove('hidden');
}

function populateActiveState(data) {
  // Username
  document.getElementById('display-username').textContent = `@${data.cpsync_username}`;

  // Repo link
  const repoLink = document.getElementById('repo-url');
  repoLink.href = `https://github.com/${data.cpsync_hook}`;
  repoLink.textContent = data.cpsync_hook;

  // Stats
  const stats = data.stats || {};
  document.getElementById('stat-total').textContent = stats.solved || 0;
  document.getElementById('stat-easy').textContent = stats.easy || 0;
  document.getElementById('stat-medium').textContent = stats.medium || 0;
  document.getElementById('stat-hard').textContent = stats.hard || 0;

  // Platform counts
  const plats = stats.platforms || {};
  document.getElementById('plat-leetcode').textContent = plats.leetcode || 0;
  document.getElementById('plat-hackerrank').textContent = plats.hackerrank || 0;
  document.getElementById('plat-codechef').textContent = plats.codechef || 0;

  // Recent activity
  const recent = stats.recent || [];
  const recentSection = document.getElementById('recent-section');
  const recentList = document.getElementById('recent-list');

  if (recent.length > 0) {
    recentSection.classList.remove('hidden');
    recentList.innerHTML = '';

    recent.slice(0, 5).forEach((item) => {
      const li = document.createElement('li');

      const nameSpan = document.createElement('span');
      nameSpan.className = 'problem-name';
      nameSpan.textContent = item.name;

      const metaSpan = document.createElement('span');
      metaSpan.className = 'recent-meta';
      const platformTag = item.platform === 'leetcode' ? 'LC' : item.platform === 'hackerrank' ? 'HR' : 'CC';
      metaSpan.textContent = platformTag;

      li.appendChild(nameSpan);
      li.appendChild(metaSpan);
      recentList.appendChild(li);
    });
  }
}

// ── Event Handlers ──────────────────────────────────────────────────────────

btnAuthorize.addEventListener('click', () => {
  // Set the pipe flag so authorize.js knows to capture the redirect
  chrome.storage.local.set({ pipe_cpsync: true }, () => {
    // Open GitHub OAuth page in a new tab (more reliable than window.open)
    chrome.tabs.create({ url: AUTHORIZE_URL, active: true });
  });
});

btnSetup.addEventListener('click', () => {
  const welcomeUrl = chrome.runtime.getURL('welcome.html');
  chrome.tabs.create({ url: welcomeUrl, active: true });
  window.close();
});

btnUnlink.addEventListener('click', () => {
  if (confirm('Unlink your repository? Your stats will be preserved.')) {
    chrome.storage.local.remove(['cpsync_hook', 'mode_type'], () => {
      showState('no-repo');
    });
  }
});

// Reset buttons — clear ALL extension data and start fresh
function resetExtension() {
  if (confirm('This will clear all settings, stats, and credentials. Continue?')) {
    chrome.storage.local.clear(() => {
      // Re-initialize default stats
      chrome.storage.local.set({
        stats: {
          solved: 0, easy: 0, medium: 0, hard: 0,
          platforms: { leetcode: 0, hackerrank: 0, codechef: 0 },
          shas: {}, recent: [],
        },
      }, () => {
        showState('unauth');
      });
    });
  }
}

document.getElementById('btn-reset-unauth').addEventListener('click', resetExtension);
document.getElementById('btn-reset-norep').addEventListener('click', resetExtension);

// ── Helpers ──────────────────────────────────────────────────────────────────

function getStorage(keys) {
  return new Promise((resolve) => chrome.storage.local.get(keys, resolve));
}

