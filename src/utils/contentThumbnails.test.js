import { createThumbnailPlaceholder, findContentThumbnail } from './contentThumbnails';

const originalFetch = global.fetch;

afterEach(() => {
  global.fetch = originalFetch;
  jest.restoreAllMocks();
});

test('searches Wikimedia Commons with resource metadata and returns image attribution', async () => {
  global.fetch = jest.fn().mockResolvedValue({
    ok: true,
    json: async () => ({
      query: {
        pages: {
          12: {
            title: 'File:Photosynthesis diagram.jpg',
            imageinfo: [{
              thumburl: 'https://upload.wikimedia.org/example-thumb.jpg',
              descriptionurl: 'https://commons.wikimedia.org/wiki/File:Photosynthesis_diagram.jpg',
              extmetadata: {
                Artist: { value: '<a>Science contributor</a>' },
                LicenseShortName: { value: 'CC BY-SA 4.0' },
              },
            }],
          },
        },
      },
    }),
  });

  await expect(findContentThumbnail({
    title: 'Photosynthesis',
    subject: 'Biology',
    topic: 'Plant energy',
    content: 'This private post body must not be sent.',
  })).resolves.toEqual({
    url: 'https://upload.wikimedia.org/example-thumb.jpg',
    sourceUrl: 'https://commons.wikimedia.org/wiki/File:Photosynthesis_diagram.jpg',
    credit: 'Science contributor',
    license: 'CC BY-SA 4.0',
  });

  const [requestUrl] = global.fetch.mock.calls[0];
  const search = new URL(requestUrl).searchParams.get('gsrsearch');
  expect(search).toContain('Plant energy Biology Photosynthesis');
  expect(search).not.toContain('private post body');
});

test('returns no thumbnail when Commons has no matching images', async () => {
  global.fetch = jest.fn().mockResolvedValue({
    ok: true,
    json: async () => ({ query: { pages: {} } }),
  });

  await expect(findContentThumbnail({ title: 'Rare topic', subject: 'Biology' })).resolves.toBeNull();
});

test('rejects failed Commons requests so the app can log the failure', async () => {
  global.fetch = jest.fn().mockResolvedValue({ ok: false, status: 503 });

  await expect(findContentThumbnail({ title: 'Astronomy', subject: 'Science' }))
    .rejects.toThrow('Thumbnail search failed with HTTP 503.');
});

test('creates a safe fallback cover containing the resource title and subject', () => {
  const placeholder = createThumbnailPlaceholder('<Study & revise>', 'Biology');
  const svg = decodeURIComponent(placeholder.split(',')[1]);

  expect(placeholder).toMatch(/^data:image\/svg\+xml;charset=utf-8,/);
  expect(svg).toContain('Study &amp; revise');
  expect(svg).toContain('Biology');
  expect(svg).not.toContain('<Study');
});
