const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const source = fs.readFileSync(path.join(__dirname, '..', 'cloudflare-speedtest-blur-ip.user.js'), 'utf8');
const resultsDir = path.join(__dirname, '..', 'test-results');
fs.mkdirSync(resultsDir, { recursive: true });
const results = [];
const mark = '[data-cf-speedtest-blur-ip]';
let browser;

(async () => {
    browser = await chromium.launch({ headless: true,
        ...(process.env.PLAYWRIGHT_CHANNEL ? { channel: process.env.PLAYWRIGHT_CHANNEL } : {}),
    });
    const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    const settle = () => page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    const blurred = selector => page.locator(selector).evaluate(element => getComputedStyle(element).filter === 'blur(10px)');
    const check = async (name, fn) => {
        await fn();
        results.push({ name, status: 'passed' });
        console.log(`PASS ${name}`);
    };

    // Execute before any body exists, just as a document-start userscript does.
    await page.route('https://fixture.test/**', route => route.fulfill({ contentType: 'text/html', body: `<!doctype html><html><head><meta charset="utf-8"><script>${source}</script></head><body>
        <h1>Cloudflare Speed Test — IP blur test</h1>
        <section id="panel"><h2>Server Location</h2><p id="label">Your IP address:</p>
        <b style="font-weight:500"><a id="radar" href="https://radar.cloudflare.com/ip/203.0.113.42" target="_blank" rel="noreferrer">203.0.113.42</a></b>
        <p id="speed">Download: 123.45 Mbps</p><button id="start" onclick="this.dataset.clicked='yes'">START</button></section>
        <p id="plain">198.51.100.8</p><p id="dynamic">Waiting</p><div id="cases"></div><textarea id="editable">192.0.2.99</textarea>
        </body></html>` }));
    await page.goto('https://fixture.test/');
    await settle();
    await check('document-start: current Radar markup and plain IPv4', async () => {
        assert(await blurred('#radar'));
        assert(await blurred('#plain'));
        assert.equal(await page.locator('style[data-cf-speedtest-blur-style]').count(), 1);
    });
    await check('only the IP value is blurred; labels, metrics and button remain usable', async () => {
        for (const selector of ['#panel', '#label', '#speed', '#start', '#editable']) assert.equal(await blurred(selector), false);
        await page.locator('#start').click();
        assert.equal(await page.locator('#start').getAttribute('data-clicked'), 'yes');
    });
    await check('IPv6: compressed, full, mapped IPv4, scoped and bracketed forms', async () => {
        const ips = ['2001:db8::1', '2001:0db8:85a3:0000:0000:8a2e:0370:7334', '::1', '::', '::ffff:192.0.2.128', 'fe80::1%eth0', '[2001:db8::2]:443'];
        await page.evaluate(values => {
            document.querySelector('#cases').replaceChildren(...values.map((text, index) => {
                const p = document.createElement('p'); p.id = `v6-${index}`; p.textContent = text; return p;
            }));
        }, ips);
        await settle();
        for (let i = 0; i < ips.length; i++) assert(await blurred(`#v6-${i}`), `IPv6 case ${i}`);
    });
    await check('reject invalid IPs, ordinary numbers, version strings, MAC addresses and times', async () => {
        const values = ['999.1.2.3', '1.2.3.456', '1.2.3.4.5', 'v1.2.3.4', '2001:::1', '2001:db8:1', '12:34:56', 'aa:bb:cc:dd:ee:ff', 'version:abc', '123.45 Mbps', '10:20 ms', '2001:db8:1:2:3:4:5:6:7'];
        await page.evaluate(texts => {
            texts.forEach((text, index) => {
                const p = document.createElement('p'); p.id = `safe-${index}`; p.textContent = text;
                document.querySelector('#cases').appendChild(p);
            });
        }, values);
        await settle();
        for (let i = 0; i < values.length; i++) assert.equal(await blurred(`#safe-${i}`), false, `safe case ${i}`);
    });
    await check('characterData update, textContent replacement and removal of stale blur', async () => {
        await page.evaluate(() => { document.querySelector('#dynamic').firstChild.data = '192.0.2.1'; });
        await settle(); assert(await blurred('#dynamic'));
        await page.evaluate(() => { document.querySelector('#dynamic').textContent = '2001:db8::55'; });
        await settle(); assert(await blurred('#dynamic'));
        await page.evaluate(() => { document.querySelector('#dynamic').replaceChildren('Download: 20 Mbps'); });
        await settle(); assert.equal(await blurred('#dynamic'), false);
    });
    await check('React-like element replacement and class-name changes', async () => {
        await page.evaluate(() => {
            const a = document.createElement('a'); a.id = 'radar'; a.className = 'new-generated-class';
            a.href = 'https://radar.cloudflare.com/ip/2001:db8::99'; a.textContent = '2001:db8::99';
            document.querySelector('#radar').replaceWith(a);
        });
        await settle(); assert(await blurred('#radar'));
        await page.evaluate(() => { document.querySelector('#radar').setAttribute('class', 'another-name'); });
        await settle(); assert(await blurred('#radar'));
    });
    await check('href-only IP links have immediate CSS coverage', async () => {
        await page.evaluate(() => {
            const a = document.createElement('a'); a.id = 'link-only'; a.textContent = 'View address';
            a.href = 'https://radar.cloudflare.com/ip/192.0.2.3'; document.body.appendChild(a);
        });
        assert(await blurred('#link-only'));
        await page.evaluate(() => { document.querySelector('#link-only').href = 'https://radar.cloudflare.com/'; });
        await settle(); assert.equal(await blurred('#link-only'), false);
    });
    await check('ignore editors and script/style content; blur inline spans without replacing DOM', async () => {
        await page.evaluate(() => {
            const box = document.createElement('div'); box.id = 'edit'; box.contentEditable = 'true'; box.textContent = '192.0.2.4'; document.body.appendChild(box);
            const inline = document.createElement('p'); inline.id = 'inline'; inline.innerHTML = 'IP: <span id="inline-value">192.0.2.5</span> — connected'; document.body.appendChild(inline);
        });
        await settle();
        assert.equal(await blurred('#edit'), false);
        assert.equal(await blurred('#inline'), false);
        assert(await blurred('#inline-value'));
        assert.equal(await page.locator('#inline-value').textContent(), '192.0.2.5');
    });
    await check('removed text records are safe and empty elements lose stale markers', async () => {
        await page.evaluate(() => {
            const p = document.querySelector('#plain'); p.firstChild.data = '192.0.2.6'; p.replaceChildren();
        });
        await settle(); assert.equal(await page.locator('#plain').getAttribute('data-cf-speedtest-blur-ip'), null);
    });
    await check('stylesheet self-repair and duplicate execution protection', async () => {
        await page.evaluate(() => { document.querySelector('style[data-cf-speedtest-blur-style]').remove(); });
        await settle(); assert(await blurred('#radar'));
        await page.evaluate(source);
        await settle(); assert.equal(await page.locator('style[data-cf-speedtest-blur-style]').count(), 1);
    });
    await check('burst of 500 dynamic rows settles without an observer loop', async () => {
        await page.evaluate(() => {
            const fragment = document.createDocumentFragment();
            for (let i = 0; i < 500; i++) {
                const p = document.createElement('p'); p.className = 'burst'; p.textContent = `192.0.2.${i % 256}`; fragment.appendChild(p);
            }
            document.body.appendChild(fragment);
        });
        await settle();
        assert.equal(await page.locator(`.burst${mark}`).count(), 500);
        const changes = await page.evaluate(() => new Promise(resolve => {
            let count = 0; const observer = new MutationObserver(records => { count += records.length; });
            observer.observe(document, { subtree: true, childList: true, attributes: true, characterData: true });
            setTimeout(() => { observer.disconnect(); resolve(count); }, 150);
        }));
        assert.equal(changes, 0);
        assert.deepEqual(errors, []);
    });

    if (process.argv.includes('--live')) {
        const live = await context.newPage();
        // Add the exact userscript at navigation start, without editing the site
        // or installing anything into the user's normal browser profile.
        await live.addInitScript({ content: source });
        await live.goto('https://speed.cloudflare.com/', { waitUntil: 'domcontentloaded', timeout: 60000 });
        const ipLink = live.locator('a[href^="https://radar.cloudflare.com/ip/"]');
        await ipLink.first().waitFor({ state: 'visible', timeout: 60000 });
        await check('LIVE: the actual Cloudflare IP link is blurred on initial load', async () => {
            assert(await ipLink.first().evaluate(element => getComputedStyle(element).filter === 'blur(10px)'));
            assert.equal(await ipLink.first().evaluate(element => getComputedStyle(element).pointerEvents), 'none');
            await live.getByRole('button', { name: /^start$/i }).waitFor({ state: 'visible', timeout: 15000 });
        });
        await check('LIVE: navigation reload preserves IP blur', async () => {
            await live.reload({ waitUntil: 'domcontentloaded' });
            await ipLink.first().waitFor({ state: 'visible', timeout: 60000 });
            assert(await ipLink.first().evaluate(element => getComputedStyle(element).filter === 'blur(10px)'));
        });
        // Public evidence uses documentation-only addresses. Never publish the
        // real network address, ASN, location, or unredacted site HTML.
        await live.evaluate(() => {
            for (const a of document.querySelectorAll('a[href^="https://radar.cloudflare.com/ip/"]')) {
                a.textContent = '203.0.113.42'; a.href = 'https://radar.cloudflare.com/ip/203.0.113.42';
            }
        });
        await live.screenshot({ path: path.join(resultsDir, 'live-blur.png'), fullPage: false });
        await live.close();
    }
    fs.writeFileSync(path.join(resultsDir, 'results.json'), JSON.stringify({ testedAt: new Date().toISOString(), results }, null, 2));
    console.log(`${results.length} checks passed.`);
})().catch(error => {
    console.error(error);
    process.exitCode = 1;
}).finally(async () => { if (browser) await browser.close(); });
