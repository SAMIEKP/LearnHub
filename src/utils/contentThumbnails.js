const COMMONS_API_URL = 'https://commons.wikimedia.org/w/api.php';
const THUMBNAIL_CACHE_KEY = 'learnhub-thumbnail-lookups-v1';
const THUMBNAIL_CACHE_TTL = 30 * 24 * 60 * 60 * 1000;
const EMPTY_THUMBNAIL_CACHE_TTL = 24 * 60 * 60 * 1000;
const THUMBNAIL_CACHE_LIMIT = 250;
const pendingLookups = new Map();
const cachedLookups = new Map();

function cleanText(value) {
  return String(value || '').replace(/[<>]/g, ' ').replace(/\s+/g, ' ').trim();
}

function escapeXml(value) {
  return cleanText(value)
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

export function createThumbnailPlaceholder(title, subject = 'Learning resource') {
  const safeTitle = escapeXml(title).slice(0, 52) || 'Learning resource';
  const safeSubject = escapeXml(subject).slice(0, 30) || 'Learning resource';
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 420"><rect width="640" height="420" fill="#eae7da"/><circle cx="535" cy="95" r="118" fill="#dff0e8"/><path d="M0 335 190 190l112 91 89-75 249 196v18H0Z" fill="#c6dfd0"/><path d="M230 142c-34-18-67-19-100-8v142c33-11 66-10 100 8 34-18 67-19 100-8V134c-33-11-66-10-100 8Z" fill="#fff"/><path d="M230 142v142m-75-117 51 9m-51 26 51 9m72-44-35 9m35 17-35 9" fill="none" stroke="#164b42" stroke-width="8" stroke-linecap="round"/><text x="54" y="350" fill="#164b42" font-family="Arial,sans-serif" font-size="21" font-weight="700">${safeSubject}</text><text x="54" y="384" fill="#252525" font-family="Arial,sans-serif" font-size="18">${safeTitle}</text></svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

function plainText(html) {
  return String(html || '').replace(/<[^>]*>/g, ' ').replace(/&nbsp;/gi, ' ').replace(/&amp;/gi, '&').replace(/\s+/g, ' ').trim();
}

function getPersistentLookup(key) {
  try {
    if (typeof window === 'undefined') return { found: false };
    const entries = JSON.parse(window.localStorage.getItem(THUMBNAIL_CACHE_KEY) || '{}');
    const entry = entries[key];
    if (!entry || !Number.isFinite(entry.cachedAt)
      || Date.now() - entry.cachedAt > (entry.thumbnail === null ? EMPTY_THUMBNAIL_CACHE_TTL : THUMBNAIL_CACHE_TTL)
      || !(entry.thumbnail === null || (
        typeof entry.thumbnail === 'object'
        && typeof entry.thumbnail.url === 'string'
      ))) return { found: false };
    return { found: true, thumbnail: entry.thumbnail };
  } catch {
    return { found: false };
  }
}

function persistLookup(key, thumbnail) {
  try {
    if (typeof window === 'undefined') return;
    const stored = JSON.parse(window.localStorage.getItem(THUMBNAIL_CACHE_KEY) || '{}');
    const now = Date.now();
    const entries = Object.fromEntries(
      Object.entries(stored)
        .filter(([, entry]) => Number.isFinite(entry?.cachedAt)
          && now - entry.cachedAt <= THUMBNAIL_CACHE_TTL)
        .sort((left, right) => right[1].cachedAt - left[1].cachedAt)
        .slice(0, THUMBNAIL_CACHE_LIMIT - 1),
    );
    entries[key] = { cachedAt: now, thumbnail };
    window.localStorage.setItem(THUMBNAIL_CACHE_KEY, JSON.stringify(entries));
  } catch {
    // Thumbnail caching is optional; keep the lookup usable if storage is full.
  }
}

async function lookupThumbnail({ title, subject, topic }) {
  const terms = [topic, subject, title]
    .map(cleanText)
    .filter(Boolean)
    .join(' ')
    .slice(0, 140);
  if (!terms) return null;

  const params = new URLSearchParams({
    action: 'query',
    generator: 'search',
    gsrsearch: `filetype:bitmap ${terms}`,
    gsrnamespace: '6',
    gsrwhat: 'text',
    gsrlimit: '6',
    prop: 'imageinfo',
    iiprop: 'url|extmetadata',
    iiurlwidth: '900',
    format: 'json',
    origin: '*',
  });
  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), 8000);
  try {
    const response = await fetch(`${COMMONS_API_URL}?${params.toString()}`, {
      signal: controller.signal,
      headers: { Accept: 'application/json' },
    });
    if (!response.ok) throw new Error(`Thumbnail search failed with HTTP ${response.status}.`);
    const payload = await response.json();
    const pages = Object.values(payload?.query?.pages || {});
    const page = pages.find((candidate) => candidate.imageinfo?.[0]?.thumburl);
    if (!page) return null;

    const imageInfo = page.imageinfo[0];
    const metadata = imageInfo.extmetadata || {};
    return {
      url: imageInfo.thumburl,
      sourceUrl: imageInfo.descriptionurl,
      credit: plainText(metadata.Artist?.value) || page.title,
      license: plainText(metadata.LicenseShortName?.value),
    };
  } finally {
    window.clearTimeout(timeout);
  }
}

export function findContentThumbnail(content) {
  const terms = [content?.topic, content?.subject, content?.title]
    .map(cleanText)
    .filter(Boolean)
    .join(' ')
    .slice(0, 140)
    .toLowerCase();
  if (!terms) return Promise.resolve(null);
  if (cachedLookups.has(terms)) return Promise.resolve(cachedLookups.get(terms));
  const persistentLookup = getPersistentLookup(terms);
  if (persistentLookup.found) {
    cachedLookups.set(terms, persistentLookup.thumbnail);
    return Promise.resolve(persistentLookup.thumbnail);
  }
  if (!pendingLookups.has(terms)) {
    const lookup = lookupThumbnail(content)
      .then((thumbnail) => {
        cachedLookups.set(terms, thumbnail);
        persistLookup(terms, thumbnail);
        return thumbnail;
      })
      .finally(() => pendingLookups.delete(terms));
    pendingLookups.set(terms, lookup);
  }
  return pendingLookups.get(terms);
}
