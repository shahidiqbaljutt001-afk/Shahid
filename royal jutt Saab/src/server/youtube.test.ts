import assert from 'node:assert/strict';
import test from 'node:test';
import { searchYouTubeVideos } from './youtube.ts';

test('searches through the official YouTube Data API', async () => {
  const originalFetch = globalThis.fetch;
  const originalKey = process.env.YOUTUBE_API_KEY;
  process.env.YOUTUBE_API_KEY = 'test-key';
  globalThis.fetch = async (input) => {
    const url = new URL(String(input));
    assert.equal(url.origin, 'https://www.googleapis.com');
    assert.equal(url.pathname, '/youtube/v3/search');
    assert.equal(url.searchParams.get('type'), 'video');
    assert.equal(url.searchParams.get('q'), 'music');
    return Response.json({
      items: [{
        id: { videoId: 'dQw4w9WgXcQ' },
        snippet: {
          title: 'Video title',
          channelTitle: 'Channel',
          thumbnails: { high: { url: 'https://example.com/thumb.jpg' } },
        },
      }],
    });
  };
  try {
    const results = await searchYouTubeVideos('music');
    assert.equal(results[0]?.videoId, 'dQw4w9WgXcQ');
    assert.equal(results[0]?.title, 'Video title');
    assert.equal(results[0]?.channel, 'Channel');
    assert.equal(results[0]?.thumbnail, 'https://example.com/thumb.jpg');
  } finally {
    globalThis.fetch = originalFetch;
    if (originalKey === undefined) delete process.env.YOUTUBE_API_KEY;
    else process.env.YOUTUBE_API_KEY = originalKey;
  }
});

test('searches YouTube by song name without requiring YOUTUBE_API_KEY', async () => {
  const originalFetch = globalThis.fetch;
  const originalKey = process.env.YOUTUBE_API_KEY;
  delete process.env.YOUTUBE_API_KEY;
  const fakeInitialData = {
    contents: {
      videoRenderer: {
        videoId: '5Eqb_-j3FDA',
        title: { runs: [{ text: 'Pasoori - Ali Sethi x Shae Gill' }] },
        ownerText: { runs: [{ text: 'Coke Studio Pakistan' }] },
        lengthText: { simpleText: '4:37' },
        thumbnail: { thumbnails: [{ url: 'https://i.ytimg.com/vi/5Eqb_-j3FDA/hqdefault.jpg' }] },
      },
    },
  };
  globalThis.fetch = async (input) => {
    const url = new URL(String(input));
    assert.equal(url.hostname, 'www.youtube.com');
    assert.equal(url.pathname, '/results');
    assert.equal(url.searchParams.get('search_query'), 'pasoori');
    return new Response(`<script>var ytInitialData = ${JSON.stringify(fakeInitialData)};</script>`, {
      status: 200,
      headers: { 'Content-Type': 'text/html' },
    });
  };
  try {
    const results = await searchYouTubeVideos('pasoori');
    assert.equal(results[0]?.videoId, '5Eqb_-j3FDA');
    assert.equal(results[0]?.title, 'Pasoori - Ali Sethi x Shae Gill');
    assert.equal(results[0]?.channel, 'Coke Studio Pakistan');
    assert.equal(results[0]?.durationText, '4:37');
  } finally {
    globalThis.fetch = originalFetch;
    if (originalKey !== undefined) process.env.YOUTUBE_API_KEY = originalKey;
  }
});
