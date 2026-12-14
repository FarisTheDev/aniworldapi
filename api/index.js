/**
 * ToonsWorld API ™
 * ---------------------------------------------------------------------------
 * A serverless-friendly streaming extraction API for ToonStream's new home,
 * https://tooniboy.xyz  —  built in the spirit of FetchStream API, but sourced
 * from a single target platform only (ToonStream / Tooniboy).
 *
 * Stack : Express 4 + Axios + Cheerio (CommonJS, Vercel @vercel/node ready)
 * Run   : node api/index.js   ->  http://localhost:3000
 * ---------------------------------------------------------------------------
 */

import express from 'express';
import axios from 'axios';
import * as cheerio from 'cheerio';

const app = express();
const PORT = process.env.PORT || 3000;

// ---------------------------------------------------------------------------
// Configuration
// ---------------------------------------------------------------------------

const SOURCE_NAME = 'ToonStream';
const SOURCE_BASE = 'https://tooniboy.xyz';
const TMDB_API_KEY = process.env.TMDB_API_KEY || '';

const REQUEST_TIMEOUT = 12000;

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
    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
    'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8',
    'Accept-Language': 'en-US,en;q=0.9',
    'Referer': refererUrl || 'https://google.com'
});

// Turn any protocol-relative / root-relative href into an absolute URL.
const absUrl = (url, base = SOURCE_BASE) => {
    if (!url) return url;
    const clean = url.trim();
    if (clean.startsWith('//')) return `https:${clean}`;
    if (clean.startsWith('http')) return clean;
    if (clean.startsWith('/')) return `${base}${clean}`;
    return `${base}/${clean}`;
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

        // Primary: the real result grid. Fallback: any grid that is not one of
        // the site's "Random Series / Random Movies" recommendation rails.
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
// Routes
// ---------------------------------------------------------------------------

// 00 — status / service card
const serviceCard = (req, res) => {
    res.json({
        api: 'ToonsWorld API',
        version: '1.0.0',
        status: 'Active',
        message: 'ToonsWorld scraper API is running.',
        sources: [SOURCE_NAME],
        base: SOURCE_BASE,
        endpoints: [
            'GET /search?q=<query>',
            'GET /toonstream/search?q=<query>',
            'GET /toonstream/episodes?url=<series_url>&season=<n>',
            'GET /toonstream/streams?url=<episode_url>',
            'GET /tmdb/episode-thumbnail?title=&season=&episode='
        ]
    });
};

// 00a — status aliases (the console and the docs link here)
app.get('/', serviceCard);
app.get('/status', serviceCard);

// 01 — unified search (ToonStream only, kept as the generic entry point)
app.get('/search', async (req, res) => {
    const query = req.query.q;
    if (!query) return res.status(400).json({ error: "Query parameter 'q' is required" });

    const results = await searchToonStream(query);
    res.json({ query, source: SOURCE_NAME, total: results.length, results });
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
    if (!rawUrl.includes(new URL(SOURCE_BASE).hostname)) {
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
    if (!rawUrl.includes(new URL(SOURCE_BASE).hostname)) {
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

        res.json({
            title: title || null,
            poster_image: poster,
            thumbnail_image: backdrop,
            streams,
            downloads
        });
    } catch (err) {
        handleScraperError(res, err, 'Failed to load streams from ToonStream');
    }
});

// 05 — TMDb metadata / episode stills (the artwork layer)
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

// Catch-all -> structured 404
app.use((req, res) => {
    const removed = /^\/animesalt/i.test(req.path);
    res.status(404).json({
        error: `Unknown endpoint: ${req.method} ${req.path}`,
        hint: removed
            ? 'ToonsWorld API is single-source: there are no /animesalt/* routes. Use /toonstream/search, /toonstream/episodes or /toonstream/streams.'
            : 'See GET /status for the endpoint list.'
    });
});

// Local boot (Vercel runs the exported app itself)
if (process.env.NODE_ENV !== 'production') {
    app.listen(PORT, () => console.log(`ToonsWorld API listening on http://localhost:${PORT}`));
}

export default app;
