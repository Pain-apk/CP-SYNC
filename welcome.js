/**
 * CP Sync — Welcome Page Script
 * Handles repo creation and linking during onboarding.
 */

// ── DOM Elements ────────────────────────────────────────────────────────────
const toggleNew = document.getElementById('toggle-new');
const toggleExisting = document.getElementById('toggle-existing');
const formNew = document.getElementById('form-new');
const formExisting = document.getElementById('form-existing');
const btnCreate = document.getElementById('btn-create');
const btnLink = document.getElementById('btn-link');
const statusMsg = document.getElementById('status-msg');
const successCard = document.getElementById('success-card');
const setupCard = document.querySelector('.setup-card:not(.success-card)');

// ── Toggle between New / Existing ───────────────────────────────────────────
toggleNew.addEventListener('click', () => {
  toggleNew.classList.add('active');
  toggleExisting.classList.remove('active');
  formNew.classList.remove('hidden');
  formExisting.classList.add('hidden');
  hideStatus();
});

toggleExisting.addEventListener('click', () => {
  toggleExisting.classList.add('active');
  toggleNew.classList.remove('active');
  formExisting.classList.remove('hidden');
  formNew.classList.add('hidden');
  hideStatus();
  loadRepos();
});

// ── Create New Repo ─────────────────────────────────────────────────────────
btnCreate.addEventListener('click', async () => {
  const name = document.getElementById('new-repo-name').value.trim();
  if (!name) {
    showStatus('Please enter a repository name.', 'error');
    return;
  }

  // Validate repo name (GitHub rules)
  if (!/^[a-zA-Z0-9._-]+$/.test(name)) {
    showStatus('Invalid name. Use only letters, numbers, hyphens, dots, and underscores.', 'error');
    return;
  }

  setLoading(btnCreate, true);
  hideStatus();

  try {
    const response = await sendMessage({
      type: 'CREATE_REPO',
      repoName: name,
      isPrivate: document.getElementById('new-repo-private').checked,
    });

    if (response.success) {
      showSuccess(response.repo.full_name);
    } else {
      showStatus('Failed to create repo: ' + response.error, 'error');
    }
  } catch (err) {
    showStatus('Error: ' + err.message, 'error');
  } finally {
    setLoading(btnCreate, false);
  }
});

// ── Link Existing Repo ──────────────────────────────────────────────────────
btnLink.addEventListener('click', async () => {
  const select = document.getElementById('existing-repo-select');
  const hook = select.value;

  if (!hook) {
    showStatus('Please select a repository.', 'error');
    return;
  }

  setLoading(btnLink, true);
  hideStatus();

  try {
    const response = await sendMessage({
      type: 'SET_HOOK',
      hook,
    });

    if (response.success) {
      showSuccess(hook);
    } else {
      showStatus('Failed to link repo: ' + response.error, 'error');
    }
  } catch (err) {
    showStatus('Error: ' + err.message, 'error');
  } finally {
    setLoading(btnLink, false);
  }
});

// ── Load User's Repos ───────────────────────────────────────────────────────
async function loadRepos() {
  const select = document.getElementById('existing-repo-select');
  select.innerHTML = '<option value="">Loading...</option>';

  try {
    const response = await sendMessage({ type: 'LIST_REPOS' });

    if (response.success && response.repos.length > 0) {
      select.innerHTML = '<option value="">Select a repository...</option>';
      response.repos.forEach((repo) => {
        const opt = document.createElement('option');
        opt.value = repo.full_name;
        opt.textContent = `${repo.name}${repo.private ? ' 🔒' : ''}`;
        select.appendChild(opt);
      });
    } else {
      select.innerHTML = '<option value="">No repositories found</option>';
    }
  } catch (err) {
    select.innerHTML = '<option value="">Error loading repos</option>';
  }
}

// ── Success State ───────────────────────────────────────────────────────────
function showSuccess(repoFullName) {
  setupCard.classList.add('hidden');
  successCard.classList.remove('hidden');

  const linkedRepo = document.getElementById('linked-repo');
  linkedRepo.innerHTML = `<a href="https://github.com/${repoFullName}" target="_blank" rel="noopener">${repoFullName}</a>`;
}

// ── Status Messages ─────────────────────────────────────────────────────────
function showStatus(message, type) {
  statusMsg.textContent = message;
  statusMsg.className = `status-msg ${type}`;
  statusMsg.classList.remove('hidden');
}

function hideStatus() {
  statusMsg.classList.add('hidden');
}

// ── Loading State ───────────────────────────────────────────────────────────
function setLoading(btn, loading) {
  const text = btn.querySelector('.btn-text');
  const loader = btn.querySelector('.btn-loader');

  if (loading) {
    text.classList.add('hidden');
    loader.classList.remove('hidden');
    btn.disabled = true;
  } else {
    text.classList.remove('hidden');
    loader.classList.add('hidden');
    btn.disabled = false;
  }
}

// ── Messaging ───────────────────────────────────────────────────────────────
function sendMessage(msg) {
  return new Promise((resolve, reject) => {
    chrome.runtime.sendMessage(msg, (response) => {
      if (chrome.runtime.lastError) {
        reject(new Error(chrome.runtime.lastError.message));
      } else {
        resolve(response);
      }
    });
  });
}
