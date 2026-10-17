// ==UserScript==
// @name         Blur IP on Cloudflare Speed Test
// @namespace    https://github.com/Chen017/cloudflare-speedtest-blur-ip
// @version      1.0.0
// @description  Blur IPv4 and IPv6 addresses on Cloudflare Speed Test, including dynamically updated content.
// @match        https://speed.cloudflare.com/*
// @grant        none
// @run-at       document-start
// @noframes
// @license      MIT
// ==/UserScript==

(() => {
    'use strict';

    const INSTANCE = Symbol.for('cloudflare-speedtest-blur-ip.v1');
    if (window[INSTANCE]) return;
    window[INSTANCE] = true;

    const MARK = 'data-cf-speedtest-blur-ip';
    const IGNORE = 'script, style, noscript, template, textarea, input, select, option, '
        + '[contenteditable]:not([contenteditable="false"]), [role="textbox"]';
    const style = document.createElement('style');
    style.setAttribute('data-cf-speedtest-blur-style', '');
    // The live site links its IP value to Radar. CSS covers these links as soon
    // as they are inserted, without waiting for the text scanner or class names.
    style.textContent = `
        a[href^="https://radar.cloudflare.com/ip/"],
        a[href^="/ip/"],
        [${MARK}] {
            filter: blur(10px) !important;
            -webkit-user-select: none !important;
            user-select: none !important;
            pointer-events: none !important;
        }
    `;

    function ensureStyle() {
        if (!style.isConnected && document.documentElement) {
            (document.head || document.documentElement).appendChild(style);
        }
    }

    function isIPv4(value) {
        return /^(?:\d{1,3}\.){3}\d{1,3}$/.test(value)
            && value.split('.').every(part => Number(part) <= 255);
    }

    function isIPv6(value) {
        const zone = value.indexOf('%');
        if (zone !== -1) {
            if (!/^[\w.~%-]+$/.test(value.slice(zone + 1))
                || value.indexOf('%', zone + 1) !== -1) return false;
            value = value.slice(0, zone);
        }
        // An embedded IPv4 tail occupies two 16-bit IPv6 groups.
        if (value.includes('.')) {
            const lastColon = value.lastIndexOf(':');
            if (lastColon === -1 || !isIPv4(value.slice(lastColon + 1))) return false;
            value = value.slice(0, lastColon + 1) + '0:0';
        }
        if (!value.includes(':') || !/^[\da-f:]+$/i.test(value)) return false;
        const halves = value.split('::');
        if (halves.length > 2) return false;
        const groups = halves.flatMap(half => half ? half.split(':') : []);
        if (!groups.every(group => /^[\da-f]{1,4}$/i.test(group))) return false;
        return halves.length === 2 ? groups.length < 8 : groups.length === 8;
    }

    function containsIP(text) {
        const ipv4 = /(?:^|[^\w.])((?:\d{1,3}\.){3}\d{1,3})(?![\w.])/g;
        for (const match of text.matchAll(ipv4)) {
            if (isIPv4(match[1])) return true;
        }
        // Include letters outside a-f so words such as "version:abc" cannot
        // produce a valid-looking IPv6 substring. Brackets delimit IPv6 URLs.
        for (const token of text.match(/[\w.:%~-]+/g) || []) {
            if (isIPv6(token)) return true;
        }
        return false;
    }

    function updateElement(element) {
        // Only inspect direct text; never mark a whole result panel merely
        // because an IP exists somewhere in its descendants. Do not rewrite
        // text nodes: React retains ownership of its DOM.
        const text = Array.from(element.childNodes)
            .filter(node => node.nodeType === Node.TEXT_NODE)
            .map(node => node.nodeValue).join(' ');
        const sensitive = !element.closest(IGNORE) && containsIP(text);
        if (sensitive && !element.hasAttribute(MARK)) element.setAttribute(MARK, '');
        if (!sensitive && element.hasAttribute(MARK)) element.removeAttribute(MARK);
    }

    function scan(root) {
        if (!root.isConnected) return;
        if (root.nodeType === Node.TEXT_NODE) root = root.parentElement;
        if (!root || root.nodeType !== Node.ELEMENT_NODE) return;
        const candidates = new Set([root, ...root.querySelectorAll(`[${MARK}]`)]);
        const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
            acceptNode(node) {
                return node.parentElement.closest(IGNORE)
                    ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT;
            },
        });
        let node;
        while ((node = walker.nextNode())) candidates.add(node.parentElement);
        candidates.forEach(updateElement);
    }

    const pending = new Set();
    let scheduled = false;
    function flush() {
        scheduled = false;
        ensureStyle();
        const roots = Array.from(pending).filter(node => node.isConnected);
        pending.clear();
        // Nested insertions are covered by their highest queued ancestor.
        for (const root of roots) {
            if (!roots.some(other => other !== root && other.contains(root))) scan(root);
        }
    }

    const observer = new MutationObserver(records => {
        for (const record of records) {
            if (record.type === 'characterData') {
                if (record.target.parentElement) pending.add(record.target.parentElement);
            }
            else if (record.type === 'attributes') pending.add(record.target);
            else {
                if (record.target.nodeType === Node.ELEMENT_NODE
                    && record.target.hasAttribute(MARK)) pending.add(record.target);
                record.addedNodes.forEach(node => {
                    if (node.nodeType === Node.ELEMENT_NODE) pending.add(node);
                    if (node.nodeType === Node.TEXT_NODE && node.parentElement) {
                        pending.add(node.parentElement);
                    }
                });
            }
        }
        if (!scheduled) {
            scheduled = true;
            queueMicrotask(flush);
        }
    });

    // Observe before the initial scan, including when body does not exist yet.
    // Our own marker attribute is excluded, so updates cannot trigger a loop.
    observer.observe(document, {
        subtree: true,
        childList: true,
        characterData: true,
        attributes: true,
        attributeFilter: ['href', 'contenteditable', 'role'],
    });
    ensureStyle();
    if (document.documentElement) scan(document.documentElement);
})();
