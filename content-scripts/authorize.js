/**
 * CP Sync — GitHub OAuth Authorization Handler
 * Injected on github.com/* pages.
 * Captures the OAuth callback code and sends it to the background
 * service worker for token exchange (avoids CSP/CORS issues).
 */

// ── Entry Point ─────────────────────────────────────────────────────────────
// Only run if we're on github.com and the OAuth pipe is open.
if (window.location.host === 'github.com') {
  chrome.storage.local.get('pipe_cpsync', (data) => {
    if (data && data.pipe_cpsync) {
      console.log('CP Sync: OAuth pipe is open, checking for code...');
      handleOAuthRedirect(window.location.href);
    }
  });
}

/**
 * Handle the OAuth redirect — extract the code and send to background.
 */
function handleOAuthRedirect(url) {
  // Check for errors first
  if (url.match(/\?error=(.+)/)) {
    console.error('CP Sync: OAuth error detected.');
    chrome.runtime.sendMessage({
      type: 'OAUTH_RESULT',
      isSuccess: false,
      error: 'OAuth authorization was denied.',
    });
    return;
  }

  // Extract the authorization code
  const codeMatch = url.match(/\?code=([\w\/\-]+)/);
  if (codeMatch && codeMatch[1]) {
    console.log('CP Sync: Authorization code captured, sending to background...');
    chrome.runtime.sendMessage({
      type: 'OAUTH_RESULT',
      isSuccess: true,
      code: codeMatch[1],
    });
  }
}
