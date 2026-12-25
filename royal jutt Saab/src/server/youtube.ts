import type { YouTubeSearchResult } from '../shared/types.ts';

const YT_ID_REGEX = /^[a-zA-Z0-9_-]{11}$/;

export function extractYouTubeVideoId(input: string): string | null {
  const trimmed = input.trim();
  if (!trimmed) return null;
  if (YT_ID_REGEX.test(trimmed)) return trimmed;

  try {
    const withProto = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
    const url = new URL(withProto);
    const host = url.hostname.toLowerCase().replace(/^www\./, '');

    if (host === 'youtu.be') {
      const seg = url.pathname.split('/').filter(Boolean)[0] || '';
      return YT_ID_REGEX.test(seg) ? seg : null;
    }

    if (
      host === 'youtube.com' ||
      host === 'm.youtube.com' ||
      host === 'music.youtube.com' ||
      host === 'youtube-nocookie.com'
    ) {
      const vParam = url.searchParams.get('v');
      if (vParam && YT_ID_REGEX.test(vParam)) return vParam;

      const parts = url.pathname.split('/').filter(Boolean);
      if (parts.length >= 2 && ['shorts', 'live', 'embed', 'v'].includes(parts[0])) {
        return YT_ID_REGEX.test(parts[1]) ? parts[1] : null;
      }
    }
  } catch {
    return null;
  }
  return null;
}

export async function fetchYouTubeOEmbed(videoId: string): Promise<YouTubeSearchResult> {
  const fallback: YouTubeSearchResult = {
    videoId,
    title: `YouTube Video (${videoId})`,
    channel: 'YouTube',
    thumbnail: `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
    durationText: 'Video',
  };

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    const res = await fetch(
      `https://www.youtube.com/oembed?url=${encodeURIComponent(`https://www.youtube.com/watch?v=${videoId}`)}&format=json`,
      { signal: controller.signal }
    );
    clearTimeout(timer);
    if (!res.ok) return fallback;
    const data = (await res.json()) as {
      title?: string;
      author_name?: string;
      thumbnail_url?: string;
    };
    return {
      videoId,
      title: typeof data.title === 'string' && data.title.trim() ? data.title.trim() : fallback.title,
      channel: typeof data.author_name === 'string' && data.author_name.trim() ? data.author_name.trim() : 'YouTube',
      thumbnail:
        typeof data.thumbnail_url === 'string' && data.thumbnail_url.startsWith('https://')
          ? data.thumbnail_url
          : fallback.thumbnail,
      durationText: 'YouTube',
    };
  } catch {
    return fallback;
  }
}

function collectVideoRenderers(node: unknown, out: YouTubeSearchResult[], seen: Set<string>) {
  if (out.length >= 10 || !node || typeof node !== 'object') return;

  if (Array.isArray(node)) {
    for (const item of node) {
      if (out.length >= 10) break;
      collectVideoRenderers(item, out, seen);
    }
    return;
  }

  const obj = node as Record<string, unknown>;
  const vr = obj.videoRenderer as Record<string, unknown> | undefined;
  if (vr && typeof vr.videoId === 'string' && YT_ID_REGEX.test(vr.videoId) && !seen.has(vr.videoId)) {
    const titleObj = vr.title as { runs?: Array<{ text?: string }>; simpleText?: string } | undefined;
    const title =
      titleObj?.runs?.map((r) => r.text || '').join('').trim() ||
      (typeof titleObj?.simpleText === 'string' ? titleObj.simpleText.trim() : '') ||
      'YouTube Video';

    const ownerObj = vr.ownerText as { runs?: Array<{ text?: string }> } | undefined;
    const channel = ownerObj?.runs?.[0]?.text?.trim() || 'YouTube';

    const lenObj = vr.lengthText as { simpleText?: string; runs?: Array<{ text?: string }> } | undefined;
    const durationText =
      lenObj?.simpleText?.trim() ||
      lenObj?.runs?.map((r) => r.text || '').join('').trim() ||
      'LIVE';

    const thumbList = (vr.thumbnail as { thumbnails?: Array<{ url?: string }> } | undefined)?.thumbnails;
    const rawThumb = thumbList?.[thumbList.length - 1]?.url || '';
    const thumbnail = rawThumb.startsWith('https://')
      ? rawThumb
      : `https://i.ytimg.com/vi/${vr.videoId}/hqdefault.jpg`;

    seen.add(vr.videoId);
    out.push({
      videoId: vr.videoId,
      title,
      channel,
      thumbnail,
      durationText,
    });
    return;
  }

  for (const val of Object.values(obj)) {
    if (out.length >= 10) break;
    if (val && typeof val === 'object') {
      collectVideoRenderers(val, out, seen);
    }
  }
}

export function parseYouTubeInitialData(html: string): unknown | null {
  const marker = /ytInitialData(?:["']\])?\s*=\s*/g;
  let match: RegExpExecArray | null;
  while ((match = marker.exec(html))) {
    let start = match.index + match[0].length;
    while (/\s/.test(html[start] || '')) start += 1;
    if (html[start] !== '{' && html[start] !== '[') continue;

    let depth = 0;
    let inString = false;
    let escaped = false;
    for (let index = start; index < html.length; index += 1) {
      const character = html[index];
      if (inString) {
        if (escaped) escaped = false;
        else if (character === '\\') escaped = true;
        else if (character === '"') inString = false;
        continue;
      }
      if (character === '"') {
        inString = true;
      } else if (character === '{' || character === '[') {
        depth += 1;
      } else if (character === '}' || character === ']') {
        depth -= 1;
        if (depth === 0) {
          try {
            return JSON.parse(html.slice(start, index + 1)) as unknown;
          } catch {
            break;
          }
        }
      }
    }
  }
  return null;
}

function collectVideoIds(html: string): YouTubeSearchResult[] {
  const results: YouTubeSearchResult[] = [];
  const seen = new Set<string>();
  const pattern = /"videoId"\s*:\s*"([a-zA-Z0-9_-]{11})"/g;
  let match: RegExpExecArray | null;
  while (results.length < 10 && (match = pattern.exec(html))) {
    const videoId = match[1];
    if (seen.has(videoId)) continue;
    seen.add(videoId);
    results.push({
      videoId,
      title: 'YouTube Video',
      channel: 'YouTube',
      thumbnail: `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
      durationText: 'Video',
    });
  }
  return results;
}

async function searchYouTubePublicHtml(cleanQuery: string): Promise<YouTubeSearchResult[]> {
  const res = await fetch(
    `https://www.youtube.com/results?search_query=${encodeURIComponent(cleanQuery)}&hl=en&gl=US`,
    {
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
        'Accept-Language': 'en-US,en;q=0.9',
      },
      signal: AbortSignal.timeout(7500),
    }
  );
  if (!res.ok) {
    throw new Error(`YouTube search failed with HTTP ${res.status}.`);
  }
  const html = await res.text();
  const initialData = parseYouTubeInitialData(html);
  const out: YouTubeSearchResult[] = [];
  const seen = new Set<string>();
  if (initialData) {
    collectVideoRenderers(initialData, out, seen);
  }
  if (out.length > 0) return out;
  return collectVideoIds(html);
}

export async function searchYouTubeVideos(query: string): Promise<YouTubeSearchResult[]> {
  const clean = query.trim();
  if (!clean) return [];

  const directId = extractYouTubeVideoId(clean);
  if (directId) {
    const info = await fetchYouTubeOEmbed(directId);
    return [info];
  }

  const apiKey = process.env.YOUTUBE_API_KEY?.trim();
  if (apiKey) {
    const url = new URL('https://www.googleapis.com/youtube/v3/search');
    url.searchParams.set('part', 'snippet');
    url.searchParams.set('type', 'video');
    url.searchParams.set('maxResults', '10');
    url.searchParams.set('q', clean.slice(0, 120));
    url.searchParams.set('key', apiKey);

    try {
      const response = await fetch(url, { signal: AbortSignal.timeout(7000) });
      if (response.ok) {
        const payload = (await response.json()) as {
          items?: Array<{
            id?: { videoId?: string };
            snippet?: {
              title?: string;
              channelTitle?: string;
              thumbnails?: Record<string, { url?: string }>;
            };
          }>;
        };
        const apiResults = (payload.items || []).flatMap((item): YouTubeSearchResult[] => {
          const videoId = item.id?.videoId;
          if (!videoId || !YT_ID_REGEX.test(videoId)) return [];
          const thumbnails = item.snippet?.thumbnails || {};
          return [{
            videoId,
            title: typeof item.snippet?.title === 'string' ? item.snippet.title : 'YouTube Video',
            channel: typeof item.snippet?.channelTitle === 'string' ? item.snippet.channelTitle : 'YouTube',
            thumbnail:
              thumbnails.maxres?.url ||
              thumbnails.high?.url ||
              thumbnails.medium?.url ||
              thumbnails.default?.url ||
              `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
            durationText: 'Video',
          }];
        });
        if (apiResults.length > 0) return apiResults;
      }
    } catch {
      // Fall through to public YouTube search by song name
    }
  }

  return searchYouTubePublicHtml(clean.slice(0, 120));
}
