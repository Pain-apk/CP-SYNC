/**
 * CP Sync — Background Service Worker
 * Handles OAuth token exchange, submission uploads to GitHub, and stats tracking.
 */

// ── OAuth Config ────────────────────────────────────────────────────────────
const OAUTH_CONFIG = {
  CLIENT_ID: 'YOUR_CLIENT_ID',
  CLIENT_SECRET: 'YOUR_CLIENT_SECRET',
  ACCESS_TOKEN_URL: 'https://github.com/login/oauth/access_token',
};

// ── Base64 helpers ──────────────────────────────────────────────────────────
const encode = (str) => btoa(unescape(encodeURIComponent(str)));
const decode = (data) => decodeURIComponent(escape(atob(data)));

// ── On Install ──────────────────────────────────────────────────────────────
chrome.runtime.onInstalled.addListener((details) => {
  if (details.reason === 'install') {
    chrome.storage.local.set({
      sync_stats: true,
      stats: {
        solved: 0,
        easy: 0,
        medium: 0,
        hard: 0,
        platforms: { leetcode: 0, hackerrank: 0, codechef: 0 },
        shas: {},
        recent: [],
      },
    });
  }
});

// ── Message Router ──────────────────────────────────────────────────────────
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  if (!request) return;

  // OAuth: authorize.js sends the code for us to exchange
  if (request.type === 'OAUTH_RESULT') {
    if (request.isSuccess && request.code) {
      exchangeCodeForToken(request.code, sender)
        .then(() => sendResponse({ success: true }))
        .catch((err) => {
          console.error('CP Sync: OAuth exchange failed:', err);
          sendResponse({ success: false, error: err.message });
        });
    } else {
      // OAuth was denied — just close the tab
      if (sender.tab) chrome.tabs.remove(sender.tab.id);
      sendResponse({ success: false });
    }
    return true;
  }

  // Submission from content scripts
  if (request.type === 'SUBMISSION_ACCEPTED') {
    handleSubmission(request.payload)
      .then((result) => sendResponse({ success: true, result }))
      .catch((err) => {
        console.error('CP Sync: Upload failed:', err);
        sendResponse({ success: false, error: err.message });
      });
    return true;
  }

  // Popup asking for stats
  if (request.type === 'GET_STATS') {
    chrome.storage.local.get(['stats', 'cpsync_hook', 'cpsync_username'], (data) => {
      sendResponse(data);
    });
    return true;
  }

  // Welcome page: create repo
  if (request.type === 'CREATE_REPO') {
    createRepo(request.repoName, request.isPrivate)
      .then((repo) => sendResponse({ success: true, repo }))
      .catch((err) => sendResponse({ success: false, error: err.message }));
    return true;
  }

  // Welcome page: list repos
  if (request.type === 'LIST_REPOS') {
    listRepos()
      .then((repos) => sendResponse({ success: true, repos }))
      .catch((err) => sendResponse({ success: false, error: err.message }));
    return true;
  }

  // Welcome page: set hook (link existing repo)
  if (request.type === 'SET_HOOK') {
    chrome.storage.local.set({ cpsync_hook: request.hook, mode_type: 'commit' }, () => {
      sendResponse({ success: true });
    });
    return true;
  }
});

// ── OAuth Token Exchange (runs in background — no CORS issues) ──────────────

async function exchangeCodeForToken(code, sender) {
  console.log('CP Sync: Exchanging OAuth code for token...');

  // Step 1: Exchange code for access token
  const tokenResponse = await fetch(OAUTH_CONFIG.ACCESS_TOKEN_URL, {
    method: 'POST',
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      client_id: OAUTH_CONFIG.CLIENT_ID,
      client_secret: OAUTH_CONFIG.CLIENT_SECRET,
      code: code,
    }),
  });

  if (!tokenResponse.ok) {
    throw new Error(`Token exchange failed: ${tokenResponse.status}`);
  }

  const tokenData = await tokenResponse.json();
  const accessToken = tokenData.access_token;

  if (!accessToken) {
    throw new Error('No access token in response: ' + JSON.stringify(tokenData));
  }

  console.log('CP Sync: Got access token, fetching user info...');

  // Step 2: Fetch user profile to get username
  const userResponse = await fetch('https://api.github.com/user', {
    headers: {
      Authorization: `token ${accessToken}`,
      Accept: 'application/vnd.github.v3+json',
    },
  });

  if (!userResponse.ok) {
    throw new Error(`User fetch failed: ${userResponse.status}`);
  }

  const userData = await userResponse.json();
  const username = userData.login;

  console.log(`CP Sync: Authenticated as ${username}`);

  // Step 3: Store credentials
  await chrome.storage.local.set({
    cpsync_username: username,
    cpsync_token: accessToken,
    pipe_cpsync: false,
  });

  // Step 4: Close the GitHub OAuth tab
  if (sender.tab) {
    chrome.tabs.remove(sender.tab.id);
  }

  // Step 5: Open the welcome/setup page
  const welcomeUrl = chrome.runtime.getURL('welcome.html');
  chrome.tabs.create({ url: welcomeUrl, active: true });
}

// ── GitHub API Helpers ──────────────────────────────────────────────────────

async function getStorageData(keys) {
  return new Promise((resolve) => chrome.storage.local.get(keys, resolve));
}

async function githubAPI(endpoint, options = {}) {
  const { cpsync_token } = await getStorageData('cpsync_token');
  if (!cpsync_token) throw new Error('Not authenticated with GitHub');

  const url = endpoint.startsWith('http') ? endpoint : `https://api.github.com${endpoint}`;
  const res = await fetch(url, {
    ...options,
    headers: {
      Authorization: `token ${cpsync_token}`,
      Accept: 'application/vnd.github.v3+json',
      'Content-Type': 'application/json',
      ...options.headers,
    },
  });

  if (!res.ok) {
    const body = await res.text();
    throw new Error(`GitHub API ${res.status}: ${body}`);
  }
  return res.json();
}

async function createRepo(name, isPrivate = true) {
  const repo = await githubAPI('/user/repos', {
    method: 'POST',
    body: JSON.stringify({
      name,
      private: isPrivate,
      description: 'My competitive programming solutions — synced by CP Sync',
      auto_init: true,
    }),
  });

  // Set the hook
  await chrome.storage.local.set({
    cpsync_hook: repo.full_name,
    mode_type: 'commit',
  });

  return repo;
}

async function listRepos() {
  const repos = await githubAPI('/user/repos?sort=updated&per_page=100&type=owner');
  return repos.map((r) => ({ name: r.name, full_name: r.full_name, private: r.private }));
}

// ── File Upload to GitHub ───────────────────────────────────────────────────

async function getFileSHA(hook, path) {
  try {
    const data = await githubAPI(`/repos/${hook}/contents/${path}`);
    return data.sha;
  } catch {
    return null; // file doesn't exist yet
  }
}

async function uploadFile(hook, path, content, message) {
  const sha = await getFileSHA(hook, path);

  const body = {
    message,
    content: encode(content),
  };
  if (sha) body.sha = sha;

  const result = await githubAPI(`/repos/${hook}/contents/${path}`, {
    method: 'PUT',
    body: JSON.stringify(body),
  });

  return result.content.sha;
}

// ── Submission Handler ──────────────────────────────────────────────────────

async function handleSubmission(payload) {
  const { cpsync_hook, cpsync_token, mode_type } = await getStorageData([
    'cpsync_hook',
    'cpsync_token',
    'mode_type',
  ]);

  if (!cpsync_token) throw new Error('Not authenticated. Please authorize with GitHub first.');
  if (!cpsync_hook || mode_type !== 'commit')
    throw new Error('No repository configured. Please set up a repo first.');

  const {
    platform,
    problemName,
    problemSlug,
    difficulty,
    language,
    languageExtension,
    code,
    problemStatement,
    problemUrl,
  } = payload;

  // Build the file paths
  const platformDir = capitalize(platform);
  const problemDir = slugify(problemName);
  const solutionFilename = problemSlug + languageExtension;
  const solutionPath = `${platformDir}/${problemDir}/${solutionFilename}`;
  const readmePath = `${platformDir}/${problemDir}/README.md`;

  // Generate README
  const readme = generateReadme({
    name: problemName,
    difficulty,
    platform: platformDir,
    statement: problemStatement,
    url: problemUrl,
  });

  // Upload both files (MUST be sequential to prevent 409 GitHub API conflicts)
  const commitMsg = `Add ${problemName} (${platformDir}) — CP Sync`;
  const readmeMsg = `Create README for ${problemName} — CP Sync`;

  const solutionSHA = await uploadFile(cpsync_hook, solutionPath, code, commitMsg);
  const readmeSHA = await uploadFile(cpsync_hook, readmePath, readme, readmeMsg);

  // Update stats
  await updateStats(payload, solutionPath, readmePath, solutionSHA, readmeSHA);

  console.log(`CP Sync: Successfully pushed ${problemName} to ${cpsync_hook}`);
  return { solutionPath, readmePath };
}

// ── Stats Management ────────────────────────────────────────────────────────

async function updateStats(payload, solutionPath, readmePath, solutionSHA, readmeSHA) {
  const { stats } = await getStorageData('stats');
  const s = stats || {
    solved: 0,
    easy: 0,
    medium: 0,
    hard: 0,
    platforms: { leetcode: 0, hackerrank: 0, codechef: 0 },
    shas: {},
    recent: [],
  };

  const problemKey = `${payload.platform}/${payload.problemSlug}`;
  const isNewProblem = !s.shas[problemKey];

  // Track SHAs
  s.shas[problemKey] = { solution: solutionSHA, readme: readmeSHA };

  if (isNewProblem) {
    s.solved += 1;

    // Difficulty
    const diff = (payload.difficulty || '').toLowerCase();
    if (diff === 'easy') s.easy += 1;
    else if (diff === 'medium') s.medium += 1;
    else if (diff === 'hard') s.hard += 1;

    // Platform count
    const plat = payload.platform.toLowerCase();
    if (s.platforms[plat] !== undefined) {
      s.platforms[plat] += 1;
    }
  }

  // Recent activity (keep last 10)
  s.recent.unshift({
    name: payload.problemName,
    platform: payload.platform,
    difficulty: payload.difficulty,
    timestamp: Date.now(),
  });
  if (s.recent.length > 10) s.recent = s.recent.slice(0, 10);

  await chrome.storage.local.set({ stats: s });
}

// ── Helpers ─────────────────────────────────────────────────────────────────

function capitalize(str) {
  if (!str) return '';
  return str.charAt(0).toUpperCase() + str.slice(1).toLowerCase();
}

function slugify(name) {
  return name
    .trim()
    .replace(/[^\w\s-]/g, '')
    .replace(/\s+/g, '-');
}

function generateReadme({ name, difficulty, platform, statement, url }) {
  return [
    `# ${name}`,
    '',
    `| | |`,
    `|---|---|`,
    `| **Platform** | ${platform} |`,
    difficulty ? `| **Difficulty** | ${difficulty} |` : null,
    `| **Link** | [View Problem](${url}) |`,
    '',
    '---',
    '',
    '## Problem Statement',
    '',
    statement || '_Problem statement not available._',
    '',
    '---',
    '',
    `_Synced by CP Sync on ${new Date().toLocaleDateString()}_`,
  ]
    .filter((l) => l !== null)
    .join('\n');
}