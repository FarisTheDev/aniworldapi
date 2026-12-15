/**
 * ToonsWorld API ™
 * ---------------------------------------------------------------------------
 * A serverless-friendly search and stream extraction API for ToonStream
 * (https://tooniboy.xyz) and AnimeSalt (https://animesalt.cx).
 *
 * Stack : Express 4 + Axios + Cheerio (CommonJS, Vercel @vercel/node ready)
 * Run   : node api/index.js   ->  http://localhost:3000
 * ---------------------------------------------------------------------------
 */

import express from 'express';
import axios from 'axios';
import * as cheerio from 'cheerio';
import { lookup } from 'node:dns/promises';
import { isIP } from 'node:net';

const app = express();
const PORT = process.env.PORT || 3000;

// ---------------------------------------------------------------------------
// Configuration
// ---------------------------------------------------------------------------

const SOURCE_NAME = 'ToonStream';
const SOURCE_BASE = 'https://tooniboy.xyz';
const ANIMESALT_NAME = 'AnimeSalt';
const ANIMESALT_BASE = 'https://animesalt.cx';
const TMDB_API_KEY = process.env.TMDB_API_KEY || '';

const REQUEST_TIMEOUT = 12000;
// Some player hosts take longer than 10 seconds to return their embed page.
// Keep the fetch budget below the Vercel function duration configured below.
const PROXY_TIMEOUT = 25000;

// Browser-like User-Agent reused everywhere so the target never rejects us.
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36';

app.use(express.json());

// Alias support: /api/search, /api/toonstream/streams … behave exactly like
// their root-level counterparts. Vercel hands the original path to the
// function, so strip the /api prefix before the router sees it.
app.use((req, _res, next) => {
    if (req.url === '/api') {
        req.url = '/';
    } else if (req.url.startsWith('/api/')) {
        req.url = req.url.slice(4);
    }
    next();
});

// Manual CORS — the console/playground is served from a different origin.
app.use((req, res, next) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET,OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
    if (req.method === 'OPTIONS') return res.sendStatus(204);
    next();
});

// Browser-like headers so the target does not reject the scraper.
const getHeaders = (refererUrl) => ({
    'User-Agent': UA,
    'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8',
    'Accept-Language': 'en-US,en;q=0.9',
    'Referer': refererUrl || 'https://google.com'
});

// Turn any protocol-relative / root-relative / directory-relative href into an
// absolute URL, resolving relative paths against the page base correctly.
const absUrl = (url, base = SOURCE_BASE) => {
    if (!url) return url;
    const clean = url.trim();
    if (clean.startsWith('//')) return `https:${clean}`;
    if (/^https?:\/\//i.test(clean)) return clean;
    try {
        return new URL(clean, base || SOURCE_BASE).href;
    } catch {
        return clean;
    }
};

// Preserve exact URL structure, force a trailing slash on page routes.
const fixUrl = (url) => {
    if (!url) return url;
    let cleanUrl = url.trim();
    if (!cleanUrl.endsWith('/') && !cleanUrl.includes('?') && !cleanUrl.includes('#')) {
        cleanUrl += '/';
    }
    return cleanUrl;
};

// Friendly, structured upstream errors.
const handleScraperError = (res, err, contextMessage) => {
    const upstream = err && err.response ? err.response.status : 500;
    let message = contextMessage;

    if (upstream === 404) message = 'Target resource or page not found';
    else if (upstream === 403) message = 'Access blocked by target server (Cloudflare / WAF)';
    else if (err && err.code === 'ECONNABORTED') message = 'Target site timed out';

    return res.status(upstream).json({
        error: message,
        upstream_status: upstream,
        details: err ? err.message : 'Unknown error'
    });
};

// movie | series detection from href + <li> class
const detectType = (link, classText) => {
    if (link && (link.includes('/movies/') || link.includes('/movie/'))) return 'movie';
    if (classText && classText.includes('type-movies')) return 'movie';
    return 'series';
};

// Parse "1x2" -> { season: "1", episode: "2" }
const parseXNum = (num) => {
    const m = String(num || '').match(/(\d+)\s*[xX]\s*(\d+)/);
    return m ? { season: m[1], episode: m[2] } : { season: null, episode: null };
};

const isSourcePageUrl = (rawUrl, baseUrl) => {
    try {
        const target = new URL(rawUrl);
        const source = new URL(baseUrl);
        return ['http:', 'https:'].includes(target.protocol)
            && (target.hostname === source.hostname || target.hostname.endsWith(`.${source.hostname}`));
    } catch {
        return false;
    }
};

const sourcePageUrl = (rawUrl, baseUrl) => {
    if (!isSourcePageUrl(rawUrl, baseUrl)) throw new Error(`Only ${baseUrl} URLs are accepted`);
    return new URL(rawUrl).href;
};

const imageFrom = ($, element, baseUrl) => {
    const img = $(element).find('img').first();
    const raw = img.attr('data-src') || img.attr('data-lazy-src') || img.attr('data-original')
        || img.attr('src') || img.attr('srcset')?.split(',')[0]?.trim().split(/\s+/)[0];
    return raw ? absUrl(raw, baseUrl) : null;
};

const textFrom = (node) => String(node || '').replace(/\s+/g, ' ').trim();

const inferLanguage = (...values) => {
    const pattern = /\b(multi[\s-]?audio|hindi|english|japanese|tamil|telugu|bengali|urdu|korean|chinese|arabic|french|german|spanish)\b/i;
    for (const value of values) {
        const match = textFrom(value).match(pattern);
        if (!match) continue;
        const normalized = match[1].toLowerCase().replace(/[\s-]+/g, '');
        if (normalized === 'multiaudio') return 'Multi Audio';
        return normalized.charAt(0).toUpperCase() + normalized.slice(1);
    }
    return 'Default';
};

// ---------------------------------------------------------------------------
// Scraper: unified search
// ---------------------------------------------------------------------------

const searchToonStream = async (query) => {
    try {
        const { data } = await axios.get(`${SOURCE_BASE}/s?q=${encodeURIComponent(query)}`, {
            headers: getHeaders(SOURCE_BASE),
            maxRedirects: 5,
            timeout: REQUEST_TIMEOUT
        });
        const $ = cheerio.load(data);
        const results = [];
        const seen = new Set();

        let items = $('#aa-movies ul.post-lst li');
        if (!items.length) {
            items = $('ul.post-lst li').filter((i, el) => {
                const heading = $(el).closest('section').find('.section-title').text();
                return !/random/i.test(heading);
            });
        }

        items.each((index, element) => {
            const classText = $(element).attr('class') || '';
            const title = $(element).find('h2.entry-title').text().trim();
            let link = $(element).find('a.lnk-blk').attr('href');
            let image = $(element).find('img').attr('data-src') || $(element).find('img').attr('src');

            if (image) image = absUrl(image, '');
            if (link) link = fixUrl(absUrl(link));
            if (!title || !link || seen.has(link)) return;
            seen.add(link);

            const rating = $(element).find('.vote').text().replace('TMDB', '').trim();
            results.push({
                title,
                link,
                image: image || null,
                type: detectType(link, classText),
                rating: rating || null,
                source: SOURCE_NAME
            });
        });
        return results;
    } catch {
        return [];
    }
};

// AnimeSalt uses a different page theme than ToonStream. These parsers support
// common WordPress/anime-theme card and episode markup, while returning the
// same normalized fields as the ToonStream routes.
const extractAnimeSaltSearchResults = (html) => {
    const $ = cheerio.load(html);
    const results = [];
    const seen = new Set();
    const cards = $('article, .bs, .bsx, .item, .anime-card, .anime-item, .post-item, .flw-item, .film_list-wrap .flw-item');

    const appendResult = (element) => {
        const card = $(element);
        const anchor = card.is('a[href]') ? card : card.find('a[href]').first();
        const href = anchor.attr('href');
        const link = href ? absUrl(href, ANIMESALT_BASE) : null;
        const title = textFrom(
            card.find('.tt, .title, .name, .entry-title, .post-title, h2, h3').first().text()
            || anchor.attr('title') || anchor.text()
        );
        if (!link || !title || !isSourcePageUrl(link, ANIMESALT_BASE) || seen.has(link)) return;
        if (/^(home|search|login|register|next|previous|view all)$/i.test(title)) return;
        seen.add(link);
        const rating = textFrom(card.find('.rating, .score, .imdb, .vote').first().text()) || null;
        results.push({
            title,
            link,
            image: imageFrom($, element, ANIMESALT_BASE),
            type: /movie|film/i.test(`${link} ${card.attr('class') || ''}`) ? 'movie' : 'series',
            rating,
            source: ANIMESALT_NAME
        });
    };

    cards.each((_i, element) => appendResult(element));
    if (!results.length) {
        $('a[href]').each((_i, element) => {
            const href = $(element).attr('href') || '';
            if (!/anime|series|movie|film|watch/i.test(href)) return;
            appendResult(element);
        });
    }
    return results;
};

const searchAnimeSalt = async (query) => {
    const encoded = encodeURIComponent(query);
    const searchUrls = [
        `${ANIMESALT_BASE}/?s=${encoded}`,
        `${ANIMESALT_BASE}/search?keyword=${encoded}`
    ];
    for (const searchUrl of searchUrls) {
        const { data } = await axios.get(searchUrl, {
            headers: getHeaders(ANIMESALT_BASE),
            maxRedirects: 5,
            timeout: REQUEST_TIMEOUT
        });
        const results = extractAnimeSaltSearchResults(data);
        if (results.length) return results;
    }
    return [];
};

const extractAnimeSaltEpisodes = (html, pageUrl, requestedSeason = null) => {
    const $ = cheerio.load(html);
    const seasonMap = new Map();
    $('select option, [data-season], .season-list a, .seasons a, .season a').each((_i, el) => {
        const node = $(el);
        const seasonNum = node.attr('data-season') || node.attr('value')
            || (node.attr('href') || '').match(/season[-/ ]?(\d+)/i)?.[1]
            || node.text().match(/season\s*(\d+)/i)?.[1];
        if (!seasonNum || !/^\d+$/.test(String(seasonNum))) return;
        const n = String(seasonNum);
        if (!seasonMap.has(n)) seasonMap.set(n, {
            name: textFrom(node.text()) || `Season ${n}`,
            seasonNum: n,
            ajaxUrl: node.attr('href') ? absUrl(node.attr('href'), pageUrl) : pageUrl
        });
    });

    const seasons = [...seasonMap.values()];
    const nodes = $('li.episode, .episode-list li, .episodes-list li, .episodes li, .eplister li, .ep-list li, .episode-item, .episodes a, .episode-list a, .episodes-list a, .eplister a');
    const candidates = nodes.length ? nodes : $('a[href]').filter((_i, el) =>
        /episode|watch/i.test(`${$(el).attr('href') || ''} ${$(el).text()}`)
    );
    const episodes = [];
    const seen = new Set();

    candidates.each((i, element) => {
        const node = $(element);
        const anchor = node.is('a[href]') ? node : node.find('a[href]').first();
        const href = anchor.attr('href');
        const link = href ? absUrl(href, pageUrl) : null;
        if (!link || !isSourcePageUrl(link, ANIMESALT_BASE) || seen.has(link)) return;
        const title = textFrom(node.find('.ep-title, .title, .name, h2, h3').first().text()
            || anchor.attr('title') || anchor.text() || node.text());
        const match = `${title} ${node.attr('data-episode') || ''} ${link}`.match(/(?:s(\d+)\s*e(\d+)|(\d+)\s*[xX]\s*(\d+)|(?:episode|ep)[\s-]*(\d+))/i);
        const season = match?.[1] || match?.[3] || requestedSeason || null;
        const episode = match?.[2] || match?.[4] || match?.[5] || null;
        seen.add(link);
        episodes.push({
            epNum: season && episode ? `${season}x${episode}` : (episode ? `E${episode}` : `E${i + 1}`),
            season: season ? String(season) : null,
            episode: episode ? String(episode) : null,
            title: title || `Episode ${i + 1}`,
            link,
            image: imageFrom($, element, pageUrl)
        });
    });

    const title = textFrom($('h1, .entry-title, .anime-title, .series-title').first().text()) || null;
    const poster = $('meta[property="og:image"]').attr('content')
        || $('.poster img, .anime-poster img, .thumb img').first().attr('data-src')
        || $('.poster img, .anime-poster img, .thumb img').first().attr('src');
    return {
        title,
        poster_image: poster ? absUrl(poster, pageUrl) : null,
        thumbnail_image: null,
        page_url: pageUrl,
        seasons,
        episodes
    };
};

const extractAnimeSaltStreams = (html, pageUrl, req) => {
    const $ = cheerio.load(html);
    const streams = [];
    const downloads = [];
    const seen = new Set();
    const addLink = (raw, server, language, download = false) => {
        if (!raw || /^(#|about:|javascript:|data:)/i.test(raw)) return;
        const link = absUrl(raw, pageUrl);
        if (!/^https?:\/\//i.test(link) || link === pageUrl || seen.has(link)) return;
        seen.add(link);
        const item = {
            server: textFrom(server) || `Server ${streams.length + downloads.length + 1}`,
            language: textFrom(language) || 'Default',
            link
        };
        if (download) {
            downloads.push({ ...item, quality: 'Unknown' });
            return;
        }
        const direct = /\.(?:m3u8|mp4|webm)(?:\?|$)/i.test(link);
        streams.push({
            ...item,
            resolved: direct,
            is_bypassed: false,
            type: 'embed',
            video_url: direct ? link : null,
            play_url: `${selfOrigin(req)}/toonstream/play?url=${encodeURIComponent(link)}`
        });
    };

    $('iframe, frame').each((i, el) => {
        const node = $(el);
        const raw = node.attr('src') || node.attr('data-src') || node.attr('data-lazy-src');
        const wrapper = node.closest('.server, .server-item, .player, .video, .tab-pane, li, .item');
        const label = wrapper.find('.server-name, .server, .name, button, a').first().text()
            || wrapper.attr('data-server') || wrapper.text();
        let language = 'Default';
        let context = wrapper;
        for (let depth = 0; depth < 4 && language === 'Default'; depth += 1) {
            const languageLabels = context.find('[data-language], [data-lang], .language, .lang, .audio, .dub, .sub')
                .map((_j, item) => {
                    const entry = $(item);
                    return `${entry.attr('data-language') || ''} ${entry.attr('data-lang') || ''} ${entry.text()}`;
                })
                .get()
                .join(' ');
            language = inferLanguage(
                context.attr('data-language'), context.attr('data-lang'), context.attr('aria-label'),
                context.attr('class'), languageLabels, depth === 0 ? context.text() : '', node.attr('title')
            );
            context = context.parent();
        }
        addLink(raw, label || `Server ${i + 1}`, language);
    });
    $('video source, video[src], source[src]').each((_i, el) => addLink($(el).attr('src'), 'Direct video', 'Default'));
    $('a[href]').each((i, el) => {
        const node = $(el);
        const label = textFrom(node.text() || node.attr('title') || node.attr('aria-label'));
        const raw = node.attr('href');
        if (!raw) return;
        const wrapper = node.closest('.server, .server-item, .player, .video, .tab-pane, li, .item');
        const language = inferLanguage(
            node.attr('data-language'), node.attr('data-lang'),
            wrapper.attr('data-language'), wrapper.attr('data-lang'), wrapper.attr('class'), wrapper.text()
        );
        if (/download/i.test(`${label} ${raw}`)) addLink(raw, label || `Download ${i + 1}`, language, true);
        else if (/watch|play|server|stream|embed|moly|turbo|filemoon|vidstream/i.test(`${label} ${raw}`)) {
            addLink(raw, label || `Server ${streams.length + 1}`, language);
        }
    });

    const title = textFrom($('h1, .entry-title, .episode-title, .anime-title').first().text()) || null;
    const poster = $('meta[property="og:image"]').attr('content') || $('video').attr('poster') || null;
    return {
        title,
        poster_image: poster ? absUrl(poster, pageUrl) : null,
        thumbnail_image: null,
        streams,
        downloads
    };
};

// ---------------------------------------------------------------------------
// Scraper: embed resolver (walks one level of nesting, sniffs m3u8 / mp4)
// ---------------------------------------------------------------------------

const resolveEmbedUrl = async (embedUrl) => {
    try {
        const { data } = await axios.get(embedUrl, {
            headers: getHeaders(SOURCE_BASE),
            timeout: 4000,
            maxRedirects: 5
        });
        const $ = cheerio.load(data);

        const nestedIframe = $('iframe').attr('src') || $('iframe').attr('data-src');
        if (nestedIframe && !nestedIframe.startsWith('about:')) return absUrl(nestedIframe);

        let directVideoUrl = null;
        $('script').each((i, el) => {
            if (directVideoUrl) return;
            const scriptContent = $(el).html();
            if (!scriptContent) return;
            const m3u8 = scriptContent.match(/(https?:\/\/[^\s"'`]+\.m3u8[^\s"'`]*)/i);
            const mp4 = scriptContent.match(/(https?:\/\/[^\s"'`]+\.mp4[^\s"'`]*)/i);
            if (m3u8) directVideoUrl = m3u8[1].replace(/\\/g, '');
            else if (mp4) directVideoUrl = mp4[1].replace(/\\/g, '');
        });

        return directVideoUrl || embedUrl;
    } catch {
        return embedUrl;
    }
};

// ---------------------------------------------------------------------------
// Scraper: universal player proxy
// ---------------------------------------------------------------------------
// Every third-party host here either blocks being framed (X-Frame-Options /
// Cloudflare) or is a file host that only shows a download page. To make *every*
// server playable we serve the player from our own origin (which is framable)
// and recursively proxy any nested frames, while spoofing the Referer so
// anti-leech checks that reject foreign referrers (like toonsworld.bond) pass.

const escapeHtml = (s) =>
    String(s).replace(/[&<>"']/g, (c) => (
        { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
    ));

// Origin the API is being served from — used to build absolute play_url values.
const selfOrigin = (req) => {
    const proto = (req.headers['x-forwarded-proto'] || (req.secure ? 'https' : 'http')).split(',')[0];
    return `${proto}://${req.headers.host}`;
};

// Look for a directly-playable video file somewhere in a page.
const findDirectVideo = (html, pageUrl) => {
    if (!html) return null;
    // 1) explicit <video>/<source> tags
    const tag = html.match(/<(?:video|source)[^>]*\ssrc=["']([^"']+\.(?:m3u8|mp4|webm|m4v|mov)[^"']*)["']/i);
    if (tag) return absUrl(tag[1], pageUrl);
    // 2) file: / src: style assignments in inline JSON/JS
    const json = html.match(/(?:file|src)\s*:\s*["']([^"']+\.(?:m3u8|mp4|webm|m4v|mov)[^"']*)["']/i);
    if (json) return absUrl(json[1], pageUrl);
    // 3) any quoted direct media URL
    const quoted = html.match(/"([^"]+\.(?:m3u8|mp4|webm|m4v|mov)(?:\?[^"]*)?)"/i);
    if (quoted) return absUrl(quoted[1], pageUrl);
    return null;
};

// A self-contained HTML page that plays a direct video file (HLS via hls.js).
const videoPlayerHtml = ({ videoUrl, poster, title }) => {
    const isHls = /\.m3u8(\?|$)/i.test(videoUrl);
    const safeTitle = escapeHtml(title || 'ToonsWorld');
    const hlsScript = isHls
        ? `<script src="https://cdn.jsdelivr.net/npm/hls.js@1.5.13/dist/hls.min.js"></script>
<script>
(function(){
  var v=document.getElementById('tw-video');
  if(window.Hls&&Hls.isSupported()){var h=new Hls();h.loadSource(${JSON.stringify(videoUrl)});h.attachMedia(v);}
  else if(v.canPlayType('application/vnd.apple.mpegurl')){v.src=${JSON.stringify(videoUrl)};}
})();
</script>`
        : '';
    return `<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${safeTitle}</title>
<style>html,body{margin:0;height:100%;background:#000}#tw-video{width:100%;height:100%;display:block;background:#000}</style>
</head><body>
<video id="tw-video" controls autoplay playsinline ${poster ? `poster="${escapeHtml(poster)}"` : ''}></video>
${hlsScript}
</body></html>`;
};

// Turn a remote embed page into something we can safely frame from our origin.
const proxyPageHtml = (html, pageUrl) => {
    const $ = cheerio.load(html);

    // Drop any meta CSP / X-Frame-Options the remote tries to push onto us.
    $('meta[http-equiv]').each((i, el) => {
        const h = ($(el).attr('http-equiv') || '').toLowerCase();
        if (h === 'content-security-policy' || h === 'x-frame-options') $(el).remove();
    });

    // Resolve every relative asset against the real host.
    const base = `${new URL(pageUrl).origin}/`;
    $('base').remove();
    $('head').first().prepend(`<base href="${base}">`);

    // Recurse every nested frame back through our proxy so deep embeds stay
    // framable and inherit our referer spoofing.
    $('iframe, frame, embed').each((i, el) => {
        const node = $(el);
        let src = node.attr('src') || node.attr('data-src') || node.attr('data-lazy-src');
        if (!src || /^(about:|javascript:|data:)/i.test(src)) return;
        const absolute = absUrl(src, pageUrl);
        node.attr('src', `/toonstream/embed?url=${encodeURIComponent(absolute)}`);
        node.removeAttr('data-src').removeAttr('data-lazy-src');
        node.removeAttr('sandbox'); // a sandbox would kill the player
    });

    // Auto-dismiss click-to-play overlays / ad layers and press play.
    const booster = `<script>
(function(){
  function clean(){
    try{
      var kill=['.overlay','.popup','.ads','.ad-container','[id*=ads i]','[class*=ads i]','[class*=overlay i]','[class*=pop i]'];
      kill.forEach(function(s){document.querySelectorAll(s).forEach(function(e){if(e&&e.remove)e.remove();});});
      var triggers=document.querySelectorAll('button,.play-btn,[class*=play i],a[class*=play i]');
      triggers.forEach(function(b){
        var t=(b.textContent||'')+(b.getAttribute('aria-label')||'')+(b.title||'');
        if(/play|▶|►|start|watch/i.test(t)){try{b.click();}catch(e){}}
      });
      var v=document.querySelector('video');
      if(v){var p=v.play&&v.play();if(p&&p.catch)p.catch(function(){});}
    }catch(e){}
  }
  document.addEventListener('DOMContentLoaded',function(){clean();setInterval(clean,1200);});
  window.addEventListener('load',function(){clean();setInterval(clean,1200);});
})();
</script>`;

    $('body').append(booster);
    return $.html();
};

// The player accepts third-party URLs, so guard against being used as an SSRF
// proxy into localhost, private networks, or cloud metadata endpoints.
const isPublicAddress = (address) => {
    const family = isIP(address);
    if (family === 4) {
        const octets = address.split('.').map(Number);
        const [a, b, c] = octets;
        return !(
            a === 0 || a === 10 || a === 127 || a >= 224
            || (a === 100 && b >= 64 && b <= 127)
            || (a === 169 && b === 254)
            || (a === 172 && b >= 16 && b <= 31)
            || (a === 192 && (b === 0 || b === 168))
            || (a === 192 && b === 0 && c === 2)
            || (a === 198 && (b === 18 || b === 19 || (b === 51 && c === 100)))
            || (a === 203 && b === 0 && c === 113)
        );
    }
    if (family === 6) {
        const normalized = address.toLowerCase();
        // Permit global unicast only; reject unique-local, link-local,
        // loopback, mapped IPv4, multicast, and documentation ranges.
        return /^2[0-9a-f]{3}:/i.test(normalized)
            && !/^2001:db8:/i.test(normalized);
    }
    return false;
};

class ProxyTargetError extends Error {}

const validateProxyTarget = async (targetUrl) => {
    const parsed = new URL(targetUrl);
    if (!['http:', 'https:'].includes(parsed.protocol) || parsed.username || parsed.password) {
        throw new ProxyTargetError('Only public HTTP(S) URLs are allowed.');
    }
    const hostname = parsed.hostname.toLowerCase().replace(/\.$/, '');
    if (!hostname || /(^|\.)(localhost|local|internal|test|invalid|example|onion)$/.test(hostname)) {
        throw new ProxyTargetError('Private or reserved hostnames are not allowed.');
    }
    if (process.env.ALLOW_PRIVATE_PROXY_TARGETS === 'true') return;

    const addresses = isIP(hostname)
        ? [{ address: hostname }]
        : await lookup(hostname, { all: true, verbatim: true });
    if (!addresses.length || addresses.some(({ address }) => !isPublicAddress(address))) {
        throw new ProxyTargetError('Private or non-public network targets are not allowed.');
    }
};

// Shared fetcher for the proxy. Redirects are followed manually so each
// destination gets the same public-network check before the next request.
const fetchForProxy = async (targetUrl) => {
    let currentUrl = targetUrl;
    for (let hop = 0; hop <= 5; hop += 1) {
        await validateProxyTarget(currentUrl);
        const host = new URL(currentUrl).hostname;
        const response = await axios.get(currentUrl, {
            headers: {
                'User-Agent': UA,
                'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8',
                'Accept-Language': 'en-US,en;q=0.9',
                'Referer': `${SOURCE_BASE}/`,
                'Origin': `${new URL(currentUrl).protocol}//${host}`
            },
            timeout: PROXY_TIMEOUT,
            maxRedirects: 0,
            responseType: 'text',
            validateStatus: (status) => status < 400
        });
        const location = response.headers.location;
        if (![301, 302, 303, 307, 308].includes(response.status) || !location) return response;
        if (hop === 5) throw new Error('Upstream redirect limit exceeded.');
        currentUrl = new URL(location, currentUrl).href;
    }
    throw new Error('Upstream redirect limit exceeded.');
};

// Frame-friendly response headers for the HTML player routes.
const setPlayerHeaders = (res) => {
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.setHeader('X-Frame-Options', 'ALLOWALL');
    res.setHeader('Content-Security-Policy', 'frame-ancestors *');
    res.setHeader('Access-Control-Allow-Origin', '*');
};

const playerErrorHtml = (message) =>
    `<!doctype html><html><head><meta charset="utf-8"><style>body{margin:0;background:#0b0b0f;color:#e8e8e8;font-family:system-ui,sans-serif;display:flex;align-items:center;justify-content:center;height:100vh}</style></head>` +
    `<body><div style="text-align:center;padding:1.5rem"><div style="font-size:2rem">⚠️</div><p style="opacity:.8">Player unavailable</p><p style="opacity:.5;font-size:.85rem">${escapeHtml(message)}</p></div></body></html>`;

// ---------------------------------------------------------------------------
// Routes
// ---------------------------------------------------------------------------

// 00 — status / service card
const serviceCard = (req, res) => {
    res.json({
        api: 'ToonsWorld API',
        version: '1.0.0',
        status: 'Active',
        message: 'ToonsWorld scraper API is running.',
        sources: [SOURCE_NAME, ANIMESALT_NAME],
        bases: { toonstream: SOURCE_BASE, animesalt: ANIMESALT_BASE },
        base: SOURCE_BASE,
        endpoints: [
            'GET /search?q=<query>',
            'GET /toonstream/search?q=<query>',
            'GET /toonstream/episodes?url=<series_url>&season=<n>',
            'GET /toonstream/streams?url=<episode_url>',
            'GET /animesalt/search?q=<query>',
            'GET /animesalt/episodes?url=<series_url>&season=<n>',
            'GET /animesalt/streams?url=<episode_url>',
            'GET /toonstream/play?url=<stream_link>  (framable universal player)',
            'GET /toonstream/embed?url=<embed_link> (recursive proxy used by /play)',
            'GET /tmdb/episode-thumbnail?title=&season=&episode='
        ]
    });
};

// 00a — status aliases (the console and the docs link here)
app.get('/', serviceCard);
app.get('/status', serviceCard);

// 01 — unified search (defaults to ToonStream; accepts source=animesalt|all)
app.get('/search', async (req, res) => {
    const query = req.query.q;
    if (!query) return res.status(400).json({ error: "Query parameter 'q' is required" });
    const requestedSource = String(req.query.source || 'toonstream').toLowerCase();
    if (!['toonstream', 'animesalt', 'all'].includes(requestedSource)) {
        return res.status(400).json({ error: "source must be 'toonstream', 'animesalt', or 'all'" });
    }

    try {
        const sources = requestedSource === 'all' ? ['toonstream', 'animesalt'] : [requestedSource];
        const resultsBySource = await Promise.all(sources.map((source) =>
            source === 'animesalt' ? searchAnimeSalt(query) : searchToonStream(query)
        ));
        const results = resultsBySource.flat();
        res.json({
            query,
            source: requestedSource === 'all' ? 'All' : (requestedSource === 'animesalt' ? ANIMESALT_NAME : SOURCE_NAME),
            total: results.length,
            results
        });
    } catch (err) {
        handleScraperError(res, err, 'Failed to search requested source');
    }
});

// 02 — dedicated search
app.get('/toonstream/search', async (req, res) => {
    const query = req.query.q;
    if (!query) return res.status(400).json({ error: "Query 'q' is required" });

    const results = await searchToonStream(query);
    res.json({ source: SOURCE_NAME, query, total: results.length, results });
});

// 03 — seasons + episode grid (optional ?season=n pulls the AJAX fragment)
app.get('/toonstream/episodes', async (req, res) => {
    const rawUrl = req.query.url;
    if (!rawUrl) return res.status(400).json({ error: 'URL is required' });
    if (!isSourcePageUrl(rawUrl, SOURCE_BASE)) {
        return res.status(400).json({ error: `Only ${SOURCE_BASE} URLs are accepted` });
    }

    const pageUrl = fixUrl(absUrl(rawUrl));

    try {
        const { data } = await axios.get(pageUrl, {
            headers: getHeaders(SOURCE_BASE),
            maxRedirects: 5,
            timeout: REQUEST_TIMEOUT
        });
        const $ = cheerio.load(data);
        const seasons = [];
        const seenSeasons = new Set();

        $('.season-btn').each((i, el) => {
            const name = $(el).text().trim();
            const seasonNum = $(el).attr('data-season');
            if (!seasonNum || seenSeasons.has(seasonNum)) return;
            seenSeasons.add(seasonNum);
            seasons.push({
                name: name || `Season ${seasonNum}`,
                seasonNum,
                ajaxUrl: absUrl($(el).attr('data-url') || '')
            });
        });

        const title = ($('h1.entry-title').first().text().trim() || '').replace(/\s+/g, ' ');
        let poster = $('.post-thumbnail img').attr('src') || $('.post-thumbnail img').attr('data-src');
        let backdrop = $('.bghd img.TPostBg').attr('src') || $('.bghd img').attr('src');
        poster = poster ? absUrl(poster) : null;
        backdrop = backdrop ? absUrl(backdrop) : null;

        // Optional: fetch a specific season through the site's own AJAX route.
        const wanted = req.query.season ? String(req.query.season) : null;
        let listSource = $;
        let listUrl = pageUrl;
        let fragmentMode = false;

        if (wanted) {
            const match = seasons.find((s) => String(s.seasonNum) === wanted);
            if (!match) {
                return res.status(404).json({
                    error: `Season ${wanted} not found`,
                    available_seasons: seasons.map((s) => s.seasonNum)
                });
            }
            if (match.ajaxUrl) {
                const frag = await axios.get(match.ajaxUrl, {
                    headers: { ...getHeaders(SOURCE_BASE), 'X-Requested-With': 'XMLHttpRequest' },
                    maxRedirects: 5,
                    timeout: REQUEST_TIMEOUT
                });
                listSource = cheerio.load(frag.data);
                listUrl = match.ajaxUrl;
                fragmentMode = true;
            }
        }

        const episodes = [];
        // The season AJAX route returns bare <li> fragments (no #episode_by_temp).
        const listSelector = fragmentMode ? 'li' : '#episode_by_temp li';
        listSource(listSelector).each((i, element) => {
            const numRaw = listSource(element).find('.num-epi').text().trim();
            const label = listSource(element).find('h5.entry-title1').text().trim()
                || listSource(element).find('h2.entry-title').text().trim();
            let link = listSource(element).find('a.lnk-blk').attr('href');
            if (!link) return;
            link = fixUrl(absUrl(link));

            let image = listSource(element).find('img').attr('data-src')
                || listSource(element).find('img').attr('src');
            if (image) image = absUrl(image);

            const { season, episode } = parseXNum(numRaw);
            episodes.push({
                epNum: numRaw || `${season || ''}x${i + 1}`,
                season,
                episode,
                title: label || `Episode ${i + 1}`,
                link,
                image: image || null
            });
        });

        res.json({
            title: title || null,
            poster_image: poster,
            thumbnail_image: backdrop,
            page_url: listUrl,
            seasons,
            episodes
        });
    } catch (err) {
        handleScraperError(res, err, 'Failed to load episodes from ToonStream');
    }
});

// 04 — stream players + direct downloads (ad/embed bypasser)
app.get('/toonstream/streams', async (req, res) => {
    const rawUrl = req.query.url;
    if (!rawUrl) return res.status(400).json({ error: 'URL is required' });
    if (!isSourcePageUrl(rawUrl, SOURCE_BASE)) {
        return res.status(400).json({ error: `Only ${SOURCE_BASE} URLs are accepted` });
    }

    const epUrl = fixUrl(absUrl(rawUrl));

    try {
        const { data } = await axios.get(epUrl, {
            headers: getHeaders(SOURCE_BASE),
            maxRedirects: 5,
            timeout: REQUEST_TIMEOUT
        });
        const $ = cheerio.load(data);

        // --- metadata -------------------------------------------------------
        const title = ($('h1.entry-title').first().text().trim() || '').replace(/\s+/g, ' ');
        let poster = $('.post-thumbnail img').attr('src') || $('.post-thumbnail img').attr('data-src');
        let backdrop = $('.bghd img.TPostBg').attr('src') || $('.bghd img').attr('src');
        poster = poster ? absUrl(poster) : null;
        backdrop = backdrop ? absUrl(backdrop) : null;

        // --- language tabs -> server tabs -> iframes ------------------------
        const iframes = {};
        $('#aa-options .video').each((i, el) => {
            const id = $(el).attr('id') || `options-${i}`;
            const src = $(el).find('iframe').attr('src') || $(el).find('iframe').attr('data-src');
            if (src && src !== 'about:blank') iframes[id] = src;
        });

        const rawStreams = [];
        const languageBlocks = $('.video-options .lrt');

        if (languageBlocks.length) {
            languageBlocks.each((i, block) => {
                const blockId = $(block).attr('id');
                const language = $(`.video-options .btn[tab="${blockId}"]`).text().trim() || 'Default';
                $(block).find('.aa-tbs-video li').each((j, li) => {
                    const href = $(li).find('a.btn').attr('href') || '';
                    const targetId = href.replace('#', '');
                    const server = $(li).find('.server').text().trim()
                        || $(li).find('a.btn').clone().children().remove().end().text().trim()
                        || `Server ${j + 1}`;
                    const src = iframes[targetId];
                    if (src) rawStreams.push({ language, server, link: absUrl(src) });
                });
            });
        } else {
            // Fallback: pair tabs with player panes by index.
            $('.video-options .aa-tbs-video li').each((j, li) => {
                const href = ($(li).find('a.btn').attr('href') || '').replace('#', '');
                const server = $(li).find('.server').text().trim() || `Server ${j + 1}`;
                const src = iframes[href] || iframes[`options-${j}`];
                if (src) rawStreams.push({ language: 'Default', server, link: absUrl(src) });
            });
        }

        // --- resolve each embed (bypass click-ad wrappers) ------------------
        const streams = await Promise.all(
            rawStreams.map(async (stream) => {
                const needsWalk = stream.link.includes('/embed/')
                    || stream.link.includes('/e/')
                    || stream.link.includes('/video/');
                if (!needsWalk) {
                    return { ...stream, resolved: false, is_bypassed: false };
                }
                const bypassed = await resolveEmbedUrl(stream.link);
                return {
                    ...stream,
                    link: bypassed,
                    resolved: bypassed !== stream.link,
                    is_bypassed: bypassed !== stream.link
                };
            })
        );

        // --- download mirrors ----------------------------------------------
        const downloads = [];
        $('.cyber-modal .links-list .link-row').each((i, el) => {
            const server = $(el).find('.server-name').text().trim();
            const link = $(el).find('a.download-btn').attr('href');
            const tags = $(el).find('.tags-container .tag1')
                .map((t, tag) => cheerio.load(`<i>${$(tag).text()}</i>`)('i').text().trim())
                .get()
                .filter(Boolean);
            if (!link) return;
            downloads.push({
                server: server || `Mirror ${i + 1}`,
                language: tags[0] || 'Default',
                quality: tags[1] || 'HD',
                link: absUrl(link)
            });
        });

        const origin = selfOrigin(req);
        const streamsOut = streams.map((s) => {
            // File/download mirrors render a download page, not a player.
            const isFileMirror = /filesforever|filesunny|vidmoly|openx|\/file\/|download/i.test(s.link)
                && !/\/embed\//i.test(s.link);
            return {
                ...s,
                type: isFileMirror ? 'download' : 'embed',
                video_url: s.resolved ? s.link : null,
                play_url: `${origin}/toonstream/play?url=${encodeURIComponent(s.link)}`
            };
        });

        res.json({
            title: title || null,
            poster_image: poster,
            thumbnail_image: backdrop,
            streams: streamsOut,
            downloads
        });
    } catch (err) {
        handleScraperError(res, err, 'Failed to load streams from ToonStream');
    }
});

// 05 — AnimeSalt search
app.get('/animesalt/search', async (req, res) => {
    const query = textFrom(req.query.q);
    if (!query) return res.status(400).json({ error: "Query 'q' is required" });
    try {
        const results = await searchAnimeSalt(query);
        res.json({ source: ANIMESALT_NAME, query, total: results.length, results });
    } catch (err) {
        handleScraperError(res, err, 'Failed to search AnimeSalt');
    }
});

// 06 — AnimeSalt series page -> seasons and episodes
app.get('/animesalt/episodes', async (req, res) => {
    const rawUrl = req.query.url;
    if (!rawUrl || !isSourcePageUrl(rawUrl, ANIMESALT_BASE)) {
        return res.status(400).json({ error: `A valid ${ANIMESALT_BASE} series URL is required` });
    }
    const pageUrl = sourcePageUrl(rawUrl, ANIMESALT_BASE);
    try {
        const { data } = await axios.get(pageUrl, {
            headers: getHeaders(ANIMESALT_BASE),
            maxRedirects: 5,
            timeout: REQUEST_TIMEOUT
        });
        let result = extractAnimeSaltEpisodes(data, pageUrl, req.query.season || null);
        const requestedSeason = req.query.season ? String(req.query.season) : null;
        const season = requestedSeason && result.seasons.find((item) => item.seasonNum === requestedSeason);
        if (season?.ajaxUrl && season.ajaxUrl !== pageUrl && isSourcePageUrl(season.ajaxUrl, ANIMESALT_BASE)) {
            const fragment = await axios.get(season.ajaxUrl, {
                headers: { ...getHeaders(ANIMESALT_BASE), 'X-Requested-With': 'XMLHttpRequest' },
                maxRedirects: 5,
                timeout: REQUEST_TIMEOUT
            });
            const seasonResult = extractAnimeSaltEpisodes(fragment.data, season.ajaxUrl, requestedSeason);
            result = { ...result, episodes: seasonResult.episodes, page_url: season.ajaxUrl };
        }
        res.json({ source: ANIMESALT_NAME, ...result });
    } catch (err) {
        handleScraperError(res, err, 'Failed to load episodes from AnimeSalt');
    }
});

// 07 — AnimeSalt episode page -> available player and download links
app.get('/animesalt/streams', async (req, res) => {
    const rawUrl = req.query.url;
    if (!rawUrl || !isSourcePageUrl(rawUrl, ANIMESALT_BASE)) {
        return res.status(400).json({ error: `A valid ${ANIMESALT_BASE} episode URL is required` });
    }
    const pageUrl = sourcePageUrl(rawUrl, ANIMESALT_BASE);
    try {
        const { data } = await axios.get(pageUrl, {
            headers: getHeaders(ANIMESALT_BASE),
            maxRedirects: 5,
            timeout: REQUEST_TIMEOUT
        });
        res.json({ source: ANIMESALT_NAME, ...extractAnimeSaltStreams(data, pageUrl, req) });
    } catch (err) {
        handleScraperError(res, err, 'Failed to load streams from AnimeSalt');
    }
});

// 08 — TMDb metadata / episode stills (the artwork layer)
app.get('/tmdb/episode-thumbnail', async (req, res) => {
    const { title, season, episode } = req.query;
    if (!title || !season || !episode) {
        return res.status(400).json({ error: "Query parameters 'title', 'season', and 'episode' are required." });
    }
    if (!TMDB_API_KEY) {
        return res.status(503).json({
            error: 'TMDB_API_KEY is not configured on this deployment.',
            hint: 'Set the TMDB_API_KEY environment variable in your Vercel project settings.'
        });
    }

    try {
        const searchUrl = `https://api.themoviedb.org/3/search/tv?api_key=${TMDB_API_KEY}&query=${encodeURIComponent(title)}`;
        const searchRes = await axios.get(searchUrl, { timeout: REQUEST_TIMEOUT });
        const tvShow = searchRes.data.results[0];
        if (!tvShow) return res.status(404).json({ error: `No show found on TMDB matching '${title}'` });

        const epUrl = `https://api.themoviedb.org/3/tv/${tvShow.id}/season/${season}/episode/${episode}?api_key=${TMDB_API_KEY}`;
        const epRes = await axios.get(epUrl, { timeout: REQUEST_TIMEOUT });
        const epData = epRes.data;

        if (epData && epData.still_path) {
            return res.json({
                found: true,
                tv_id: tvShow.id,
                show_title: tvShow.name,
                episode_name: epData.name || `Episode ${episode}`,
                overview: epData.overview || '',
                air_date: epData.air_date || null,
                thumbnails: {
                    w500: `https://image.tmdb.org/t/p/w500${epData.still_path}`,
                    w780: `https://image.tmdb.org/t/p/w780${epData.still_path}`,
                    original: `https://image.tmdb.org/t/p/original${epData.still_path}`
                }
            });
        }
        return res.status(404).json({ error: 'Episode found on TMDB, but no still image exists for it.' });
    } catch (err) {
        handleScraperError(res, err, 'Failed to query TMDB API');
    }
});

// 06 — universal embed proxy (recursively used by nested frames)
app.get('/toonstream/embed', async (req, res) => {
    const target = req.query.url;
    if (!target || !/^https?:\/\//i.test(target)) {
        setPlayerHeaders(res);
        return res.status(400).send(playerErrorHtml('Missing or invalid url parameter.'));
    }
    try {
        const { data, request } = await fetchForProxy(target);
        const finalUrl = request?.res?.responseUrl || target;
        setPlayerHeaders(res);
        res.send(proxyPageHtml(data, finalUrl));
    } catch (err) {
        setPlayerHeaders(res);
        res.status(err instanceof ProxyTargetError ? 400 : 502)
            .send(playerErrorHtml(err?.message || 'Upstream request failed.'));
    }
});

// 07 — top-level player page for any stream link
// Resolves a direct video file when possible (file hosts) and otherwise proxies
// the embed so it can be framed on any site. Always returns framable HTML.
app.get('/toonstream/play', async (req, res) => {
    const target = req.query.url;
    const title = req.query.title;
    const poster = req.query.poster;
    if (!target || !/^https?:\/\//i.test(target)) {
        setPlayerHeaders(res);
        return res.status(400).send(playerErrorHtml('Missing or invalid url parameter.'));
    }
    try {
        const { data, request } = await fetchForProxy(target);
        const finalUrl = request?.res?.responseUrl || target;
        const direct = findDirectVideo(data, finalUrl);
        setPlayerHeaders(res);
        if (direct) {
            res.send(videoPlayerHtml({ videoUrl: direct, poster, title }));
        } else {
            res.send(proxyPageHtml(data, finalUrl));
        }
    } catch (err) {
        setPlayerHeaders(res);
        res.status(err instanceof ProxyTargetError ? 400 : 502)
            .send(playerErrorHtml(err?.message || 'Upstream request failed.'));
    }
});

// Catch-all -> structured 404
app.use((req, res) => {
    res.status(404).json({
        error: `Unknown endpoint: ${req.method} ${req.path}`,
        hint: 'See GET /status for the endpoint list.'
    });
});

// Local boot (Vercel runs the exported app itself)
if (process.env.NODE_ENV !== 'production') {
    app.listen(PORT, () => console.log(`ToonsWorld API listening on http://localhost:${PORT}`));
}

// Vercel needs a longer function window than its short default because player
// hosts can take >10s just to return their embed page.
export const config = { maxDuration: 30 };

export default app;
