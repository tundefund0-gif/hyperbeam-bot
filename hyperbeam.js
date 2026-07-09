const { chromium } = require('playwright');

const FAKE_TOKEN = 'XXXX.DUMMY.TOKEN.XXXX';
const TURNSTILE_MOCK = `
window.turnstile={render:function(c,p){if(typeof c==='string')c=document.querySelector(c);var id='w-'+Math.random().toString(36).substr(2,8);if(c){c.innerHTML='<div id=\"'+id+'\"></div>';var inp=document.createElement('input');inp.type='hidden';inp.name='cf-turnstile-response';inp.id=id+'_response';inp.value='';c.appendChild(inp);}setTimeout(function(){if(p&&p.callback)p.callback("${FAKE_TOKEN}");},200);return id;},execute:function(c,p){if(p&&p.callback)setTimeout(function(){p.callback("${FAKE_TOKEN}");},100);},getResponse:function(){return "${FAKE_TOKEN}";},reset:function(){},remove:function(){},ready:function(fn){if(fn)setTimeout(fn,0);}};if(window.turnstileOnloadCallback)window.turnstileOnloadCallback();
`;

class HyperbeamBot {
  constructor() {
    this.browser = null;
    this.page = null;
  }

  async init() {
    this.browser = await chromium.launch({ headless: true, args: ['--no-sandbox'] });
    const context = await this.browser.newContext({ viewport: { width: 1280, height: 720 } });
    this.page = await context.newPage();
    await this.page.route('**/challenges.cloudflare.com/turnstile/**', (route) =>
      route.fulfill({ status: 200, contentType: 'application/javascript', body: TURNSTILE_MOCK })
    );
    return this;
  }

  async login(email, password) {
    await this.page.goto('https://canary.hyperbeam.com/login', { waitUntil: 'load', timeout: 60000 });
    await this.page.waitForTimeout(2000);
    await this.page.fill('#email', email);
    await this.page.fill('#password', password);
    await this.page.click('button[type="submit"]');
    await this.page.waitForTimeout(5000);
    return this.page.url();
  }

  async completeSetup(username = 'user') {
    const uname = await this.page.$('#username');
    if (!uname) return false;
    await uname.fill(username);
    await this.page.fill('#month', '1');
    await this.page.fill('#day', '1');
    await this.page.fill('#year', '2000');
    await this.page.click('button:has-text("Complete")');
    await this.page.waitForTimeout(3000);
    return true;
  }

  async verifyEmail(code) {
    const verifyBtn = await this.page.$('button:has-text("Verify")');
    if (!verifyBtn) return false;
    await verifyBtn.click({ force: true });
    await this.page.waitForTimeout(2000);
    const codeInput = await this.page.$('#code');
    if (!codeInput) return false;
    await codeInput.fill(code);
    await codeInput.press('Enter');
    await this.page.waitForTimeout(3000);
    return true;
  }

  async createRoom(name) {
    await this.page.click('button:has-text("Create room")', { force: true });
    await this.page.waitForTimeout(1000);
    await this.page.fill('#name', name);
    for (const btn of await this.page.$$('button')) {
      if ((await btn.textContent()).trim() === 'Create') {
        await btn.click({ force: true });
        break;
      }
    }
    await this.page.waitForTimeout(3000);
    return this.page.url();
  }

  async startBrowser() {
    await this.page.waitForFunction(
      () => document.body.innerText.includes('Start Browser'),
      { timeout: 15000 }
    );
    const rect = await this.page.evaluate(() => {
      for (const el of document.querySelectorAll('*')) {
        if (el.textContent.trim() === 'Start Browser' && el.offsetParent !== null) {
          const r = el.getBoundingClientRect();
          return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
        }
      }
      return null;
    });
    if (!rect) throw new Error('Start Browser not found');
    await this.page.mouse.click(rect.x, rect.y);
    await this.page.waitForTimeout(8000);
  }

  async navigate(url) {
    return this.page.evaluate((targetUrl) => {
      const embed = document.getElementById('embed');
      if (!embed?.shadowRoot) return 'no shadow';
      const input = embed.shadowRoot.querySelector('input[type="text"]');
      if (!input) return 'no input';
      input.focus();
      input.value = targetUrl;
      input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
      return 'navigated';
    }, url);
  }

  async getCurrentUrl() {
    return this.page.evaluate(() => {
      const embed = document.getElementById('embed');
      if (!embed?.shadowRoot) return null;
      const input = embed.shadowRoot.querySelector('input[type="text"]');
      return input?.value || null;
    });
  }

  async screenshot(path) {
    await this.page.screenshot({ path, fullPage: true });
  }

  async close() {
    if (this.browser) await this.browser.close();
  }
}

module.exports = HyperbeamBot;

if (require.main === module) {
  const { EMAIL, PASSWORD, CODE } = process.env;
  if (!EMAIL || !PASSWORD) {
    console.error('Usage: EMAIL=user@example.com PASSWORD=pass CODE=123456 node hyperbeam.js');
    process.exit(1);
  }
  (async () => {
    const bot = new HyperbeamBot();
    await bot.init();

    console.log('Logging in...');
    await bot.login(EMAIL, PASSWORD);

    console.log('Completing setup...');
    await bot.completeSetup(process.env.USERNAME || 'user');

    if (CODE) {
      console.log('Verifying email...');
      await bot.verifyEmail(CODE);
    }

    console.log('Creating room...');
    const roomUrl = await bot.createRoom(process.env.ROOM || 'TestRoom');
    console.log('Room:', roomUrl);

    console.log('Starting browser...');
    await bot.startBrowser();

    console.log('Navigating...');
    const target = process.env.URL || 'https://www.google.com';
    const r = await bot.navigate(target);
    await bot.page.waitForTimeout(3000);
    console.log(r, '->', await bot.getCurrentUrl());

    await bot.screenshot('demo.png');
    await bot.close();
    console.log('Done');
  })().catch(console.error);
}
