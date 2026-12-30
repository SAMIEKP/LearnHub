import axios from 'axios';
import { API_BASE_URL, askLearnHubAssistant, searchResources } from './client';

jest.mock('axios', () => ({
  __esModule: true,
  default: {
    create: jest.fn(() => ({
      get: jest.fn(),
      post: jest.fn(),
      interceptors: { response: { use: jest.fn() } },
    })),
  },
}));

const assistantClient = axios.create.mock.results[0].value;
const searchClient = axios.create.mock.results[1].value;

beforeEach(() => {
  assistantClient.post.mockReset();
});

test('uses the local backend API base URL by default', () => {
  expect(API_BASE_URL).toBe('http://localhost:4000/api');
});

test('sends assistant requests to the authenticated local backend', async () => {
  const payload = { question: 'Explain cells' };
  assistantClient.post.mockResolvedValue({ data: { answer: 'Cells are basic units.' } });

  await expect(askLearnHubAssistant(payload)).resolves.toEqual({
    answer: 'Cells are basic units.',
  });
  expect(assistantClient.post).toHaveBeenCalledWith('/assistant/chat', payload, { timeout: 110000 });
});

test('includes the selected category in search service requests', async () => {
  searchClient.get.mockResolvedValue({ data: { results: [], total: 0 } });

  await searchResources('cells', 1, 20, 'sciences');

  expect(searchClient.get).toHaveBeenCalledWith('/search', {
    params: { q: 'cells', page: 1, per_page: 20, category: 'sciences' },
  });
});
