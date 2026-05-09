# CP Sync — Competitive Programming to GitHub

**CP Sync** is a browser extension that automatically pushes your accepted solutions from competitive programming platforms (LeetCode, HackerRank, CodeChef) to your personal GitHub repository. Stay organized and build your portfolio effortlessly!

---

## 🚀 Features

- **Automated Sync:** Pushes code immediately after an "Accepted" verdict.
- **Auto-Generated READMEs:** Each solution includes a well-formatted `README.md` with the problem statement and difficulty.
- **Statistics Dashboard:** Track your progress across different platforms directly from the extension popup.
- **Sequential Uploads:** Robust handling of GitHub API to prevent race conditions and 409 conflicts.
- **Privacy Controls:** Choose between public or private repositories.

---

## 🛠️ Installation

1. **Clone or Download:**
   - Download this repository as a ZIP and extract it.
2. **Load into Chrome:**
   - Open Chrome and navigate to `chrome://extensions/`.
   - Enable **Developer mode** (toggle in the top right).
   - Click **Load unpacked** and select the folder containing this extension.

---

## 🔑 Setup Guide (Self-Hosting)

To use this extension, you need to create your own GitHub OAuth application to handle authentication.

### 1. Create a GitHub OAuth App
1. Go to your GitHub [Developer Settings](https://github.com/settings/developers).
2. Click **New OAuth App**.
3. Fill in the details:
   - **Application Name:** `CP Sync` (or anything you like).
   - **Homepage URL:** `https://github.com`
   - **Authorization callback URL:** `https://github.com/login/oauth/authorize` (Note: The extension handles the redirect internally via `content-scripts/authorize.js`).
4. Click **Register application**.
5. Copy your **Client ID**.
6. Click **Generate a new client secret** and copy the **Client Secret**.

### 2. Configure the Extension
Open the extension folder and update the following files:

#### `background.js`
Update lines 8 and 9 with your credentials:
```javascript
const OAUTH_CONFIG = {
  CLIENT_ID: 'YOUR_CLIENT_ID',
  CLIENT_SECRET: 'YOUR_CLIENT_SECRET',
  // ...
};
```

#### `popup/popup.js`
Update line 8 with your Client ID:
```javascript
const CLIENT_ID = 'YOUR_CLIENT_ID';
```

### 3. Reload the Extension
Go back to `chrome://extensions/` and click the **Reload** icon on the CP Sync card.

---

## 📖 How to Use

1. **Authorize:** Click the extension icon and press **Authorize with GitHub**.
2. **Setup Repo:**
   - Choose to **Create a New Repository** or **Link an Existing One**.
   - If creating, choose between Public or Private.
3. **Solve Problems:**
   - Go to LeetCode, HackerRank, or CodeChef.
   - Solve a problem and click **Submit**.
   - Once the verdict is **Accepted**, CP Sync will automatically push the code to your repo.
4. **View Stats:** Check the popup anytime to see your total solved count and difficulty breakdown.

---

## 🏗️ Technical Stack

- **Vanilla JS:** Core logic and UI.
- **Chrome Extension API:** Background service workers, storage, and message passing.
- **GitHub REST API:** Repository management and file uploads.
- **CSS:** Modern, glassmorphic design system.

---

## 🤝 Contributing

Contributions are welcome! Feel free to open an issue or submit a pull request.

---


