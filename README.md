# Hyperbeam Bot

Playwright-based automation for [Hyperbeam](https://hyperbeam.com) — a shared browser platform. Automates registration, login, email verification, room creation, and remote browser control.

## Features

- **Turnstile bypass** — Mocks Cloudflare Turnstile with the test sitekey (`1x00000000000000000000AA`) so any token is accepted
- **Account creation** — Full signup flow with email/password
- **Account setup** — Username and date of birth
- **Email verification** — Enters verification code when prompted
- **Room creation** — Creates named rooms
- **Browser control** — Starts the remote browser and navigates to any URL via the shadow DOM URL input

## Prerequisites

- Node.js 18+
- Playwright (installed automatically)

```bash
npm install
npx playwright install chromium
```

## Usage

### CLI demo

```bash
EMAIL=user@example.com PASSWORD=pass CODE=123456 node hyperbeam.js
```

Optional env vars: `USERNAME`, `ROOM`, `URL`.
Runs the full flow: login → setup → verify → create room → start browser → navigate.

### As a module

```js
const HyperbeamBot = require('./hyperbeam.js');

const bot = new HyperbeamBot();
await bot.init();
await bot.login(EMAIL, PASSWORD);
await bot.navigate('https://example.com');
console.log('Current URL:', await bot.getCurrentUrl());
await bot.close();
```

### API

| Method | Description |
|---|---|
| `init()` | Launches headless Chromium, sets up Turnstile mock |
| `login(email, password)` | Logs in at `/login` |
| `completeSetup(username)` | Fills the post-registration setup modal (if shown) |
| `verifyEmail(code)` | Clicks Verify, enters the code |
| `createRoom(name)` | Creates a room and returns its URL |
| `startBrowser()` | Waits for and clicks the "Start Browser" button |
| `navigate(url)` | Sets the URL input inside the shadow DOM and presses Enter |
| `getCurrentUrl()` | Reads the current URL from the remote browser's address bar |
| `screenshot(path)` | Saves a full-page screenshot |
| `close()` | Closes the browser |

## How it works

1. **Turnstile bypass** — The script intercepts `challenges.cloudflare.com/turnstile/*` and returns a mock that immediately invokes the callback with `XXXX.DUMMY.TOKEN.XXXX`. The test sitekey accepts any string.
2. **Room browser** — Hyperbeam's embedded browser renders inside a `<div id="embed">` with an open shadow DOM. Inside it: a `<video>` element for the WebRTC stream and a hidden `<input type="text">` for the URL bar.
3. **Navigation** — `navigate()` focuses the input, sets its value, and dispatches a `keydown` Enter event. The SDK picks this up and sends a `navigate` command to the remote browser via the WebRTC data channel.

## Room URL tracking

The URL input updates automatically when the remote browser navigates. Poll `getCurrentUrl()` after navigating to confirm the page loaded:

```js
await bot.navigate('https://news.ycombinator.com');
await bot.page.waitForTimeout(5000);
console.log(await bot.getCurrentUrl()); // "https://news.ycombinator.com"
```


