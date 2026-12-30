import axios from 'axios';

/**
 * @typedef {Object} AdminUser
 * @property {string} id
 * @property {string} name
 * @property {string} email
 * @property {'Admin'|'Teacher'|'Student'} role
 * @property {number|boolean} isVerified
 * @property {string} [createdAt]
 */

/**
 * @typedef {Object} AdminAnalytics
 * @property {{ users: number, resources: number, activeSessions: number }} totals
 * @property {{ role: string, count: number }[]} usersByRole
 * @property {{ type: string, count: number }[]} resourcesByType
 */

/**
 * @typedef {Object} CommunityReport
 * @property {string} id
 * @property {string} status
 * @property {string} category
 * @property {string} reporterName
 * @property {string} reporterEmail
 * @property {string} authorName
 * @property {string} postType
 * @property {string} postContent
 * @property {string} createdAt
 */

/**
 * @typedef {Object} ResourceRecord
 * @property {string} id
 * @property {string} title
 * @property {string} description
 * @property {'book'|'paper'|'video'} resourceType
 * @property {string} author
 * @property {string} subject
 * @property {string} [form]
 * @property {string} [form]
 * @property {string} fileName
 * @property {string} storageName
 * @property {number} fileSizeBytes
 * @property {string} mimeType
 * @property {string} reviewStatus
 * @property {string} createdAt
 */

/**
 * @typedef {Object} AssistantSource
 * @property {string} [resource_id]
 * @property {string} title
 * @property {string} [topic]
 * @property {string|number} [page_reference]
 * @property {string} [section_reference]
 * @property {number[]} [citation_numbers]
 */

/**
 * @typedef {Object} AssistantResponse
 * @property {string} answer
 * @property {AssistantSource[]} sources
 */

const defaultApiBaseUrl = process.env.NODE_ENV === 'development'
  ? '/api'
  : typeof window === 'undefined'
    ? 'http://localhost:4000/api'
    : `${window.location.protocol}//${window.location.hostname}:4000/api`;

export const API_BASE_URL = process.env.REACT_APP_API_URL || defaultApiBaseUrl;
const apiClient = axios.create({
  baseURL: API_BASE_URL,
  timeout: 10000,
  withCredentials: true,
  headers: { 'Content-Type': 'application/json' },
});

const searchClient = axios.create({
  baseURL: process.env.REACT_APP_SEARCH_API_URL || 'http://localhost:5001',
  timeout: 10000,
});

searchClient.interceptors.response.use(
  (response) => response,
  (error) => Promise.reject(error.response?.data || error),
);

apiClient.interceptors.response.use(
  (response) => response,
  (error) => Promise.reject(error.response?.data || error),
);

export default apiClient;

/**
 * Query the dedicated search service.
 * @param {string} query
 * @param {number} [page]
 * @param {number} [perPage]
 * @returns {Promise<any>} Search service payload (see backend/python/search_algorithms.py).
 */
export const searchResources = async (query, page = 1, perPage = 20, category = 'all') => {
  const response = await searchClient.get('/search', {
    params: { q: query, page, per_page: perPage, category },
  });
  return response.data;
};

/**
 * Ask the LearnHub Assistant a question with optional resource context and history.
 * @param {{ question: string, context?: Record<string, string|undefined>, history?: { role: 'user'|'model', content: string }[] }} payload
 * @param {import('axios').AxiosRequestConfig} [config]
 * @returns {Promise<AssistantResponse>}
 */
export const askLearnHubAssistant = async (payload, config = {}) => {
  const response = await apiClient.post('/assistant/chat', payload, { timeout: 110000, ...config });
  return response.data;
};
