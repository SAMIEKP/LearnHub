import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import App from './App';
import apiClient from './api/client';
import * as clientApi from './api/client';
import { getDueEventReminders, listEvents } from './api/events';
import { deleteResource, listMyCollections, listMyLibrary, listMyReadingProgress, listResources, saveReadingProgress, setSavedResource, submitResource } from './api/resources';
import { updateMyProfile } from './api/profile';
import { createSocialPost, listSuggestedTeachers, loadSocialFeed, setSocialFollow } from './api/social';
import { useAppStore } from './store/useAppStore';

const mockAppUser = {
  id: 'test-user',
  name: 'Test User',
  email: 'test@example.com',
  role: 'Student',
  school: 'Test School',
};

const postedPdfBook = {
  id: 'posted-pdf-book',
  title: 'Uploaded Biology Notes',
  type: 'book',
  resourceType: 'book',
  author: 'Test Contributor',
  school: 'Test School',
  subject: 'Biology',
  description: 'Uploaded PDF study notes.',
  meta: 'Biology · Learn Hub submission',
  fileName: 'biology-notes.pdf',
  fileType: 'application/pdf',
  fileUrl: 'data:application/pdf;base64,JVBERi0xLjQ=',
  image: 'https://example.test/book-cover.jpg',
  likes: 0,
  comments: 0,
  shares: 0,
};

const searchResources = jest.spyOn(clientApi, 'searchResources');

jest.mock('./hooks/useAuth', () => ({
  useAuth: () => ({
    isConfigured: true,
    isSignedIn: true,
    isLoading: false,
    appUser: mockAppUser,
  }),
}));

jest.mock('./api/resources', () => ({
  listResources: jest.fn(() => Promise.resolve([])),
  listMyLibrary: jest.fn(() => Promise.resolve([])),
  listMyCollections: jest.fn(() => Promise.resolve([])),
  listMyReadingProgress: jest.fn(() => Promise.resolve([])),
  submitResource: jest.fn(),
  fetchResourceFile: jest.fn(),
  deleteResource: jest.fn(),
  saveReadingProgress: jest.fn(() => Promise.resolve({})),
  setSavedResource: jest.fn((_resource, active) => Promise.resolve(active)),
}));

jest.mock('./api/profile', () => ({
  updateMyProfile: jest.fn(async (profile) => ({ id: 'test-user', ...profile })),
  listMyBookQuestions: jest.fn().mockResolvedValue([]),
  listMyActivity: jest.fn().mockResolvedValue([]),
}));

jest.mock('./api/events', () => ({
  getDueEventReminders: jest.fn().mockResolvedValue([]),
  listEvents: jest.fn(() => Promise.resolve([])),
  createEvent: jest.fn(),
}));

jest.mock('./api/social', () => ({
  loadSocialFeed: jest.fn(),
  createSocialPost: jest.fn(),
  updateSocialPost: jest.fn(),
  deleteSocialPost: jest.fn(),
  setSocialReaction: jest.fn(),
  createSocialComment: jest.fn(),
  setSocialCommentReaction: jest.fn(),
  updateSocialComment: jest.fn(),
  deleteSocialComment: jest.fn(),
  hideSocialPost: jest.fn(),
  reportSocialPost: jest.fn(),
  listSuggestedTeachers: jest.fn().mockResolvedValue([]),
  setSocialFollow: jest.fn(),
}));

const originalMatchMedia = window.matchMedia;
const originalScrollTo = HTMLElement.prototype.scrollTo;
afterEach(() => {
  window.matchMedia = originalMatchMedia;
  HTMLElement.prototype.scrollTo = originalScrollTo;
});

jest.mock('react-pdf', () => {
  const React = jest.requireActual('react');
  return {
    Document: ({ children, onLoadSuccess }) => {
      const didLoad = React.useRef(false);
      React.useEffect(() => {
        if (didLoad.current) return;
        didLoad.current = true;
        onLoadSuccess?.({ numPages: 3 });
      }, [onLoadSuccess]);
      return children;
    },
    Page: ({ pageNumber, className }) => React.createElement(
      'div',
      {
        className: ['react-pdf__Page', className].filter(Boolean).join(' '),
        'data-page-number': pageNumber,
      },
      React.createElement('canvas'),
    ),
    pdfjs: { GlobalWorkerOptions: {} },
  };
});

beforeEach(() => {
  window.localStorage.clear();
  searchResources.mockReset();
  searchResources.mockResolvedValue({ results: [], total: 0 });
  jest.spyOn(apiClient, 'get').mockResolvedValue({ data: { notifications: [] } });
  listMyCollections.mockResolvedValue([]);
  listResources.mockImplementation(() => new Promise(() => {}));
  listMyLibrary.mockResolvedValue([]);
  listMyReadingProgress.mockResolvedValue([]);
  updateMyProfile.mockReset();
  updateMyProfile.mockImplementation(async (profile) => ({ id: 'test-user', ...profile }));
  saveReadingProgress.mockReset();
  saveReadingProgress.mockResolvedValue({});
  setSavedResource.mockReset();
  setSavedResource.mockImplementation((_resource, active) => Promise.resolve(active));
  deleteResource.mockReset();
  deleteResource.mockResolvedValue();
  getDueEventReminders.mockReset();
  getDueEventReminders.mockResolvedValue([]);
  listSuggestedTeachers.mockReset();
  listSuggestedTeachers.mockResolvedValue([]);
  setSocialFollow.mockReset();
  setSocialFollow.mockResolvedValue();
  submitResource.mockReset();
  listEvents.mockReset();
  listEvents.mockResolvedValue([]);
  loadSocialFeed.mockReset();
  loadSocialFeed.mockImplementation(() => Promise.resolve({
    posts: JSON.parse(window.localStorage.getItem('learnhub-feed-posts') || '[]'),
    commentsByPost: JSON.parse(window.localStorage.getItem('learnhub-post-comments') || '{}'),
    interactions: {},
    hiddenPostIds: [],
    reportedPostIds: [],
    follows: [],
  }));
  createSocialPost.mockReset();
  createSocialPost.mockImplementation(async (post, image) => ({
    ...post,
    id: '00000000-0000-4000-8000-000000000001',
    authorId: post.author_id,
    authorRole: post.author_role,
    author: post.author_name,
    authorAvatar: post.author_avatar,
    type: post.post_type,
    image: image || '',
    likes: 0,
    comments: 0,
    shares: 0,
    time: 'Just now',
    createdDate: new Date().toISOString(),
  }));
  window.history.replaceState({}, '', '/#home');
  useAppStore.getState().login({ id: 'test-user', name: 'Test User', email: 'test@example.com', role: 'Student', school: 'Test School' });
});

test('renders learn hub brand title', () => {
  render(<App />);
  const brandElement = screen.getByRole('heading', { name: /home/i });
  expect(brandElement).toBeInTheDocument();
  expect(screen.getByRole('link', { name: /learn hub/i })).toBeInTheDocument();
});

test('shows Teachers the publishing entry and enforces verification before upload', () => {
  render(<App />);
  expect(screen.queryByRole('button', { name: 'Post a book' })).not.toBeInTheDocument();

  act(() => useAppStore.getState().login({ ...mockAppUser, role: 'Teacher', isVerified: false }));
  fireEvent.click(screen.getByRole('button', { name: 'Post a book' }));
  expect(screen.getByRole('heading', { name: 'Teacher verification pending' })).toBeInTheDocument();
  expect(screen.getByRole('status')).toHaveClass('teacher-verification-notice');
  expect(screen.getByText(/administrator must verify your teacher account/i)).toBeInTheDocument();

  act(() => useAppStore.getState().login({ ...mockAppUser, role: 'Teacher', isVerified: true }));
  expect(screen.getByRole('button', { name: 'Post a book' })).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Post a book' }));
  expect(screen.getByRole('heading', { name: 'Post a resource' })).toBeInTheDocument();
});

test('directs admin accounts to the separate admin sign-in portal', async () => {
  useAppStore.getState().logout();
  window.history.replaceState({}, '', '/admin');
  render(<App />);

  expect(await screen.findByRole('heading', { name: 'Admin sign in' })).toBeInTheDocument();
  expect(screen.queryByRole('link', { name: /sign up/i })).not.toBeInTheDocument();
});

test('redirects an unsigned visitor to login', () => {
  useAppStore.getState().logout();

  render(<App />);

  expect(screen.getByRole('heading', { name: /^welcome$/i })).toBeInTheDocument();
  expect(screen.queryByRole('heading', { name: /home/i })).not.toBeInTheDocument();
  expect(window.location.pathname).toBe('/login');
});

test('shows the signed-in name and profile picture in shared page headers', () => {
  const profileImage = 'data:image/png;base64,dGVzdA==';
  window.localStorage.setItem('learnhub-profile-details-test-user', JSON.stringify({
    name: 'Test User',
    image: profileImage,
  }));

  render(<App />);

  const homeAccountButton = document.querySelector('.header-profile-trigger');
  expect(homeAccountButton).toHaveTextContent('Test User');
  expect(within(homeAccountButton).getByRole('img', { name: 'Test User profile' })).toHaveAttribute('src', profileImage);

  fireEvent.click(screen.getByRole('link', { name: /library/i }));

  const libraryAccountButton = document.querySelector('.header-profile-trigger');
  expect(libraryAccountButton).toHaveTextContent('Test User');
  expect(within(libraryAccountButton).getByRole('img', { name: 'Test User profile' })).toHaveAttribute('src', profileImage);
});

test('redirects an unauthenticated visitor away from profile completion', () => {
  useAppStore.getState().logout();
  window.history.replaceState({}, '', '/complete-profile');

  render(<App />);

  expect(screen.getByRole('heading', { name: /create account/i })).toBeInTheDocument();
});

test('redirects unauthenticated deep links before rendering guest navigation', () => {
  useAppStore.getState().logout();
  window.history.replaceState({}, '', '/settings');
  render(<App />);

  expect(screen.getByRole('heading', { name: /^welcome$/i })).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: /account menu/i })).not.toBeInTheDocument();
  expect(window.location.pathname).toBe('/login');
});

test('logs out from the header menu and stays on the sign-in page', () => {
  render(<App />);

  fireEvent.click(screen.getByRole('button', { name: /account menu/i }));
  fireEvent.click(screen.getByRole('button', { name: /log out/i }));

  expect(screen.getByRole('heading', { name: /^welcome$/i })).toBeInTheDocument();
  expect(useAppStore.getState().user).toBeNull();
  expect(useAppStore.getState().isAuthenticated).toBe(false);
});

test('logs out from Settings and stays on the sign-in page', () => {
  render(<App />);

  fireEvent.click(screen.getByRole('link', { name: /settings/i }));
  fireEvent.click(screen.getByRole('button', { name: /log out/i }));

  expect(screen.getByRole('heading', { name: /^welcome$/i })).toBeInTheDocument();
  expect(useAppStore.getState().user).toBeNull();
  expect(useAppStore.getState().isAuthenticated).toBe(false);
});

test('shows posted books on Home and opens the uploaded PDF', async () => {
  window.matchMedia = jest.fn().mockReturnValue({ matches: false });
  HTMLElement.prototype.scrollTo = jest.fn();
  window.localStorage.setItem('learnhub-posted-resources', JSON.stringify([postedPdfBook]));

  render(<App />);

  expect(screen.getByRole('heading', { name: /recently posted resources/i })).toBeInTheDocument();
  expect(within(document.querySelector('.posted-resources-section'))
    .getByRole('heading', { name: 'Uploaded Biology Notes' })).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: /open pdf/i }));

  const pdfReader = screen.getByRole('region', { name: 'Contents of Uploaded Biology Notes' });
  expect(pdfReader).toBeInTheDocument();
  const pdfPageNavigation = screen.getByRole('navigation', { name: 'PDF page previews' });
  expect(within(pdfPageNavigation).getAllByRole('button')).toHaveLength(3);
  expect(within(pdfPageNavigation).getAllByRole('button')[0].querySelector('canvas.paper-page-thumbnail'))
    .toBeInTheDocument();
  const secondPageButton = within(pdfPageNavigation).getByRole('button', {
    name: 'Preview and go to page 2 of 3',
  });
  fireEvent.click(secondPageButton);
  expect(secondPageButton).toHaveAttribute('aria-current', 'page');
  await waitFor(() => {
    expect(JSON.parse(window.localStorage.getItem('learnhub-recommendation-interactions'))[0])
      .toMatchObject({ type: 'opened', resource: { id: 'posted-pdf-book' }       });
  });

  Object.defineProperties(pdfReader, {
    scrollHeight: { configurable: true, value: 1000 },
    clientHeight: { configurable: true, value: 500 },
    scrollTop: { configurable: true, value: 250 },
  });
  fireEvent.scroll(pdfReader);
  await waitFor(() => {
    expect(JSON.parse(window.localStorage.getItem('learnhub-reading-progress'))[0].progress).toBe(50);
  });
  fireEvent.click(screen.getByRole('button', { name: /back to home/i }));

  const continueReadingTitle = await screen.findByText('Uploaded Biology Notes', { selector: '.continue-title' });
  const continueReadingCard = continueReadingTitle.closest('.continue-card');
  expect(continueReadingCard).toBeInTheDocument();
  fireEvent.click(within(continueReadingCard).getByRole('button', { name: /resume reading/i }));
  expect(await screen.findByRole('region', { name: 'Contents of Uploaded Biology Notes' })).toBeInTheDocument();
}, 60000);

test('lets a Teacher delete a resource they posted', async () => {
  const ownedResource = { ...postedPdfBook, contributorId: 'test-user' };
  window.localStorage.setItem('learnhub-posted-resources', JSON.stringify([ownedResource]));
  useAppStore.getState().login({ ...mockAppUser, role: 'Teacher', isVerified: true });
  deleteResource.mockResolvedValue();
  render(<App />);

  fireEvent.click(await screen.findByRole('button', { name: 'Delete resource' }));

  await waitFor(() => expect(deleteResource).toHaveBeenCalledWith(ownedResource.id));
  await waitFor(() => expect(screen.queryByRole('heading', { name: ownedResource.title })).not.toBeInTheDocument());
});

test('Students can follow a suggested Teacher account from Discover', async () => {
  listSuggestedTeachers.mockResolvedValue([{
    id: 'teacher-suggested',
    name: 'Suggested Teacher',
    role: 'Teacher',
    isVerified: true,
    school: 'Learn Hub School',
  }]);
  render(<App />);

  fireEvent.click(screen.getByRole('link', { name: /discover/i }));
  const followButton = await screen.findByRole('button', { name: 'Follow' });
  fireEvent.click(followButton);

  await waitFor(() => expect(setSocialFollow).toHaveBeenCalledWith({
    target_type: 'person',
    target_key: 'teacher-suggested',
    target_name: 'Suggested Teacher',
    target_school: 'Learn Hub School',
    target_role: 'Teacher',
  }, 'test-user', true));
  expect(Array.from(document.querySelectorAll('.sidebar-suggestions .suggestion-item'))
    .some((item) => item.textContent.includes('Suggested Teacher'))).toBe(false);
});

test('reveals home content without hiding it when IntersectionObserver is unavailable', () => {
  const resource = {
    ...postedPdfBook,
    subject: 'Mathematics',
  };
  window.localStorage.setItem('learnhub-posted-resources', JSON.stringify([resource]));
  render(<App />);

  const categorySection = document.querySelector('.category-section');
  expect(document.querySelector('.discovery-page')).toHaveClass('has-scroll-reveal');
  expect(categorySection).toHaveClass('scroll-reveal', 'is-scroll-visible');
});

test('Home search opens results ranked by the indexed search service', async () => {
  const physicsResource = {
    ...postedPdfBook,
    id: 'physics-resource',
    title: 'Physics Motion Notes',
    subject: 'Physics',
    meta: 'Physics · Learn Hub submission',
    description: 'Motion and forces',
  };
  searchResources.mockResolvedValue({
    total: 1,
    results: [{ id: postedPdfBook.id, title: postedPdfBook.title, resource_type: 'book' }],
  });
  window.localStorage.setItem('learnhub-posted-resources', JSON.stringify([postedPdfBook, physicsResource]));
  render(<App />);

  fireEvent.change(screen.getByRole('searchbox', { name: /search books/i }), {
    target: { value: 'biology' },
  });
  expect(screen.getByRole('option', { name: /uploaded biology notes/i })).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: /search home resources/i }));

  await waitFor(() => expect(searchResources).toHaveBeenCalledWith('biology'));
  const heading = await screen.findByRole('heading', { name: 'Uploaded Biology Notes' });
  const results = document.querySelector('.resource-search-page');
  expect(results).toBeInTheDocument();
  expect(heading).toBeInTheDocument();
  expect(within(results).queryByRole('heading', { name: 'Physics Motion Notes' })).not.toBeInTheDocument();
  expect(results).toHaveTextContent('Showing 1 of 1 resource ranked by relevance');
  expect(searchResources).toHaveBeenCalledWith('biology');
});

test('search results use Home resource cards and show a cover when the resource has no image', async () => {
  const originalFetch = global.fetch;
  const searchResultResource = {
    ...postedPdfBook,
    title: 'Search Regression Biology Notes',
    meta: 'Biology · Search result test',
    image: '',
  };
  searchResources.mockResolvedValue({
    total: 1,
    results: [{ id: searchResultResource.id, title: searchResultResource.title, resource_type: 'book' }],
  });
  global.fetch = jest.fn().mockResolvedValue({
    ok: true,
    json: async () => ({ query: { pages: {} } }),
  });
  window.localStorage.setItem('learnhub-posted-resources', JSON.stringify([
    searchResultResource,
  ]));
  window.history.replaceState({}, '', '/search-results?q=Biology');

  try {
    render(<App />);

    await screen.findByRole('heading', { name: 'Search Regression Biology Notes' });
    const card = document.querySelector('.resource-search-page .search-result-card');
    expect(card).toHaveClass('kindle-book-card');
    expect(within(card).getByText('Biology · Search result test')).toBeInTheDocument();
    expect(within(card).getByRole('img', { name: 'Search Regression Biology Notes cover' }))
      .toHaveAttribute('src', expect.stringContaining('data:image/svg+xml'));
    expect(within(card).getByRole('button', { name: 'View resource' })).toBeInTheDocument();
    await waitFor(() => expect(global.fetch).toHaveBeenCalled());
  } finally {
    global.fetch = originalFetch;
  }
});

test('search results include resources found only in indexed document text', async () => {
  const documentResource = {
    ...postedPdfBook,
    id: 'geography-document',
    title: 'Geography Field Notes',
    description: 'Physical geography revision notes.',
    subject: 'Geography',
  };
  searchResources.mockResolvedValue({
    total: 1,
    results: [{
      id: documentResource.id,
      title: documentResource.title,
      subject: documentResource.subject,
      resource_type: 'book',
    }],
  });
  window.localStorage.setItem('learnhub-posted-resources', JSON.stringify([
    documentResource,
  ]));
  window.history.replaceState({}, '', '/search-results?q=Land%20Use');

  render(<App />);

  expect(await screen.findByRole('heading', { name: 'Geography Field Notes' })).toBeInTheDocument();
  expect(searchResources).toHaveBeenCalledWith('Land Use');
});

test('recommends Home resources based on the learner profile', () => {
  const biologyResource = {
    ...postedPdfBook,
    id: 'biology-recommendation',
    title: 'Cell Biology Revision',
    subject: 'Biology',
    school: 'Other School',
  };
  const schoolResource = {
    ...postedPdfBook,
    id: 'school-recommendation',
    title: 'Mathematics Practice',
    subject: 'Mathematics',
    school: 'Test School',
  };
  window.localStorage.setItem('learnhub-profile-details-test-user', JSON.stringify({
    subjects: 'Biology',
    school: 'Test School',
  }));
  window.localStorage.setItem('learnhub-posted-resources', JSON.stringify([
    biologyResource,
    schoolResource,
    { ...postedPdfBook, id: 'unrelated-resource', title: 'World History', subject: 'History', school: 'Another School' },
  ]));

  render(<App />);

  const recommendationTitles = within(document.querySelector('.recommendation-section'))
    .getAllByRole('heading', { level: 3 })
    .map((heading) => heading.textContent);
  expect(recommendationTitles).toEqual(['Cell Biology Revision', 'Mathematics Practice']);
});

test('shows Home categories based on posted resource subjects and counts', async () => {
  const secondBiologyResource = {
    ...postedPdfBook,
    id: 'biology-guide',
    title: 'Cell Biology Guide',
  };
  const mathematicsResource = {
    ...postedPdfBook,
    id: 'math-practice',
    title: 'Mathematics Practice',
    subject: 'Mathematics',
  };
  window.localStorage.setItem('learnhub-posted-resources', JSON.stringify([
    postedPdfBook,
    secondBiologyResource,
    mathematicsResource,
  ]));
  render(<App />);

  const categorySection = screen.getByRole('region', { name: /resource categories/i });
  expect(within(categorySection).getByRole('link', { name: /biology 2 resources/i })).toBeInTheDocument();
  expect(within(categorySection).getByRole('link', { name: /mathematics 1 resource/i })).toBeInTheDocument();
  fireEvent.click(within(categorySection).getByRole('link', { name: /biology 2 resources/i }));
  expect(screen.getByRole('heading', { name: 'Biology' })).toBeInTheDocument();
  expect(screen.getByRole('heading', { name: 'Cell Biology Guide' })).toBeInTheDocument();
  expect(screen.queryByRole('heading', { name: 'Mathematics Practice' })).not.toBeInTheDocument();
});

test('groups Home resources by their assigned class or Form', () => {
  const formFourResource = {
    ...postedPdfBook,
    id: 'form-four-resource',
    title: 'Form 4 Biology Revision',
    form: 'Form 4',
  };
  const formTwoResource = {
    ...postedPdfBook,
    id: 'form-two-resource',
    title: 'Form 2 Biology Revision',
    form: 'Form 2',
  };
  const secondFormTwoResource = {
    ...postedPdfBook,
    id: 'form-two-resource-2',
    title: 'Form 2 Biology Practice',
    form: 'Form 2',
  };
  window.localStorage.setItem('learnhub-posted-resources', JSON.stringify([
    formFourResource,
    formTwoResource,
    secondFormTwoResource,
  ]));
  render(<App />);

  const categorySection = screen.getByRole('region', { name: /resource categories/i });
  const categories = within(categorySection).getAllByRole('link');
  expect(categories.map((category) => category.querySelector('strong').textContent)).toEqual([
    'Form 2',
    'Form 4',
  ]);
  expect(categories[0].querySelector('.category-count')).toHaveTextContent('2 resources');
  expect(categories[1].querySelector('.category-count')).toHaveTextContent('1 resource');
  fireEvent.click(categories[0]);
  expect(screen.getByRole('heading', { name: 'Form 2' })).toBeInTheDocument();
  expect(screen.getByRole('heading', { name: 'Form 2 Biology Revision' })).toBeInTheDocument();
  expect(screen.getByRole('heading', { name: 'Form 2 Biology Practice' })).toBeInTheDocument();
  expect(screen.queryByRole('heading', { name: 'Form 4 Biology Revision' })).not.toBeInTheDocument();
});

test('selecting a category from View all categories opens only its resources', () => {
  const formTwoResource = {
    ...postedPdfBook,
    id: 'directory-form-two',
    title: 'Form 2 Biology Revision',
    form: 'Form 2',
  };
  const formFourResource = {
    ...postedPdfBook,
    id: 'directory-form-four',
    title: 'Form 4 Biology Revision',
    form: 'Form 4',
  };
  window.localStorage.setItem('learnhub-posted-resources', JSON.stringify([
    formTwoResource,
    formFourResource,
  ]));
  render(<App />);

  fireEvent.click(screen.getByRole('button', { name: 'More category options' }));
  expect(screen.getByRole('heading', { name: 'Resource categories' })).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: /Form 2 1 resource/i }));

  expect(screen.getByRole('heading', { name: 'Form 2' })).toBeInTheDocument();
  expect(screen.getByRole('heading', { name: 'Form 2 Biology Revision' })).toBeInTheDocument();
  expect(screen.queryByRole('heading', { name: 'Form 4 Biology Revision' })).not.toBeInTheDocument();
});

test('allows video lessons and past papers to be assigned to a class or Form', async () => {
  act(() => useAppStore.getState().login({
    ...mockAppUser,
    role: 'Teacher',
    isVerified: true,
  }));

  for (const type of ['paper', 'video']) {
    const { unmount } = render(<App />);
    fireEvent.click(screen.getByRole('button', { name: 'Post a book' }));
    fireEvent.change(screen.getByLabelText('What do you want to post?'), {
      target: { value: type },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }));

    const formSelect = await screen.findByLabelText('Class or Form');
    expect(formSelect).toHaveValue('');
    ['Form 1', 'Form 2', 'Form 3', 'Form 4'].forEach((form) => {
      expect(within(formSelect).getByRole('option', { name: form })).toBeInTheDocument();
    });
    unmount();
  }
});

test('keeps Home resources out of the Discover feed', async () => {
  window.localStorage.setItem('learnhub-posted-resources', JSON.stringify([postedPdfBook]));
  render(<App />);

  fireEvent.click(screen.getByRole('link', { name: /discover/i }));

  expect(screen.queryByRole('heading', { name: 'Uploaded Biology Notes' })).not.toBeInTheDocument();
});

test('shows a fallback thumbnail for a posted resource in Home and Library', async () => {
  const originalFetch = global.fetch;
  global.fetch = jest.fn().mockResolvedValue({
    ok: true,
    json: async () => ({ query: { pages: {} } }),
  });
  window.localStorage.setItem('learnhub-posted-resources', JSON.stringify([{ ...postedPdfBook, image: '' }]));
  listMyLibrary.mockResolvedValue([{ ...postedPdfBook, image: '' }]);

  try {
    render(<App />);

    await waitFor(() => expect(document.querySelector('.posted-resources-section .book-cover')?.getAttribute('src'))
      .toMatch(/^data:image\/svg\+xml/));
    const homeCover = document.querySelector('.posted-resources-section .book-cover');
    await waitFor(() => expect(global.fetch).toHaveBeenCalledTimes(1));

    fireEvent.click(screen.getByRole('link', { name: /library/i }));
    const libraryCards = Array.from(document.querySelectorAll('.library-item-card'))
      .filter((card) => card.querySelector('.library-title')?.textContent === 'Uploaded Biology Notes');
    const libraryCover = libraryCards.map((card) => card.querySelector('.library-cover')).find(Boolean);
    expect(libraryCover).toHaveAttribute('src', homeCover.getAttribute('src'));
  } finally {
    global.fetch = originalFetch;
  }
});

test('keeps Discover-created posts in Discover and Home resources on Home', async () => {
  window.localStorage.setItem('learnhub-posted-resources', JSON.stringify([postedPdfBook]));
  render(<App />);

  fireEvent.click(screen.getByRole('link', { name: /discover/i }));
  fireEvent.click(screen.getByRole('button', { name: /create post/i }));
  fireEvent.change(screen.getByRole('textbox', { name: /what would you like to share/i }), {
    target: { value: 'Discover-only biology question' },
  });
  fireEvent.change(screen.getByRole('combobox', { name: 'Subject' }), { target: { value: 'Biology' } });
  fireEvent.change(screen.getByRole('combobox', { name: /class \/ form/i }), { target: { value: 'Form 2' } });
  fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Post' }));

  expect(await screen.findByText('Discover-only biology question')).toBeInTheDocument();
  await waitFor(() => {
    const savedPosts = JSON.parse(window.localStorage.getItem('learnhub-feed-posts') || '[]');
    expect(savedPosts).toEqual([]);
  });
  expect(document.querySelector('.feed-container .feed-post img')).not.toBeInTheDocument();
  fireEvent.click(within(screen.getByRole('navigation', { name: /sidebar navigation/i }))
    .getByRole('link', { name: /home/i }));

  expect(await within(document.querySelector('.posted-resources-section'))
    .findByRole('heading', { name: 'Uploaded Biology Notes' })).toBeInTheDocument();
  expect(screen.queryByText('Discover-only biology question')).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('link', { name: /discover/i }));
  expect(await screen.findByText('Discover-only biology question')).toBeInTheDocument();
}, 60000);

test('only the comment owner can see the comment edit action', async () => {
  window.localStorage.setItem('learnhub-feed-posts', JSON.stringify([{
    id: 'post-owner-check',
    authorId: 'another-user',
    author: 'Another User',
    authorAvatar: 'AU',
    content: 'Post for comment ownership check',
    time: 'Just now',
    likes: 0,
    comments: 1,
    shares: 0,
  }]));
  window.localStorage.setItem('learnhub-post-comments', JSON.stringify({
    'post-owner-check': [{
      id: 'comment-owner-check',
      authorId: 'another-user',
      author: 'Another User',
      authorAvatar: 'AU',
      content: 'A comment belonging to someone else',
      likes: 0,
      replies: [],
    }],
  }));
  render(<App />);

  fireEvent.click(screen.getByRole('link', { name: /discover/i }));
  expect(await screen.findByText('Post for comment ownership check')).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: /comment on post/i }));

  expect(await screen.findByText('A comment belonging to someone else')).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Edit' })).not.toBeInTheDocument();

  act(() => useAppStore.getState().login({ ...mockAppUser, id: 'another-user' }));
  expect(await screen.findByRole('button', { name: 'Edit' })).toBeInTheDocument();
}, 60000);

test('exposes uploaded PDFs and videos in their library sections and opens a video', async () => {
  const video = {
    ...postedPdfBook,
    id: 'posted-video',
    title: 'Uploaded Physics Lesson',
    type: 'video',
    resourceType: 'video',
    fileName: 'physics-lesson.mp4',
    fileType: 'video/mp4',
    fileUrl: 'data:video/mp4;base64,AAAA',
    duration: '12 minutes',
  };
  window.localStorage.setItem('learnhub-posted-resources', JSON.stringify([postedPdfBook, video]));
  listMyLibrary.mockResolvedValue([postedPdfBook, video]);
  render(<App />);

  fireEvent.click(within(screen.getByRole('navigation', { name: /sidebar navigation/i })).getByRole('link', { name: /library/i }));

  expect(await screen.findByRole('heading', { name: /pdf library/i })).toBeInTheDocument();
  const pdfCard = screen.getAllByRole('heading', { name: 'Uploaded Biology Notes' })
    .map((heading) => heading.closest('.library-item-card'))
    .find((card) => within(card).queryByRole('button', { name: /open pdf/i }));
  fireEvent.click(within(pdfCard).getByRole('button', { name: /open pdf/i }));
  expect(await screen.findByRole('region', { name: 'Contents of Uploaded Biology Notes' })).toBeInTheDocument();

  fireEvent.click(screen.getByRole('button', { name: /back to library/i }));
  const videoCard = screen.getByRole('heading', { name: 'Uploaded Physics Lesson' }).closest('.library-item-card');
  fireEvent.click(within(videoCard).getByRole('button', { name: /watch video/i }));
  expect(await screen.findByRole('heading', { name: /video lesson/i })).toBeInTheDocument();
  expect(document.querySelector('.resource-detail-page video')).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: /start lesson/i }));
  expect(await screen.findByRole('heading', { name: /video player/i })).toBeInTheDocument();
  const videoElement = document.querySelector('.resource-video-player video');
  expect(videoElement).toHaveAttribute('autoplay');
  expect(videoElement).not.toHaveAttribute('controls');
  expect(screen.getByRole('button', { name: 'Play video' })).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Back 10 seconds' })).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Forward 10 seconds' })).toBeInTheDocument();
  expect(screen.getByRole('slider', { name: 'Seek video' })).toBeInTheDocument();
  expect(screen.getByRole('slider', { name: 'Volume' })).toBeInTheDocument();
  expect(screen.getByRole('combobox', { name: 'Playback speed' })).toBeInTheDocument();
  Object.defineProperties(videoElement, {
    currentTime: { configurable: true, writable: true, value: 15 },
    duration: { configurable: true, writable: true, value: 60 },
  });
  fireEvent.timeUpdate(videoElement);
  await waitFor(() => {
    expect(JSON.parse(window.localStorage.getItem('learnhub-reading-progress'))[0]).toMatchObject({
      title: 'Uploaded Physics Lesson',
      resourceType: 'video',
      progress: 25,
      progressSeconds: 15,
    });
  });
  fireEvent.change(screen.getByRole('combobox', { name: 'Playback speed' }), { target: { value: '1.5' } });
  expect(videoElement.playbackRate).toBe(1.5);
  expect(screen.getByRole('status', { name: '1.5× speed' })).toHaveTextContent('1.5× speed');
  fireEvent.click(screen.getByRole('button', { name: 'Forward 10 seconds' }));
  expect(videoElement.currentTime).toBe(25);
  expect(screen.getByRole('status', { name: '10 seconds forward' })).toHaveTextContent('10 seconds forward');
  fireEvent.seeked(videoElement);
  await waitFor(() => {
    expect(JSON.parse(window.localStorage.getItem('learnhub-reading-progress'))[0]).toMatchObject({
      progress: 42,
      progressSeconds: 25,
    });
  });
  fireEvent.click(screen.getByRole('button', { name: /back to video details/i }));
  expect(await screen.findByRole('heading', { name: /video lesson/i })).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: /back to library/i }));
  fireEvent.click(within(screen.getByRole('navigation', { name: /sidebar navigation/i })).getByRole('link', { name: /home/i }));
  const videoProgressTitle = await screen.findByText('Uploaded Physics Lesson', { selector: '.continue-title' });
  expect(videoProgressTitle.closest('.continue-card')).toHaveTextContent('42% completed');
}, 60000);

test('hides the Back to Home button for a video lesson opened on Home', async () => {
  const video = {
    ...postedPdfBook,
    id: 'home-video',
    title: 'Home Physics Lesson',
    type: 'video',
    resourceType: 'video',
    fileName: 'physics-lesson.mp4',
    fileType: 'video/mp4',
    fileUrl: 'data:video/mp4;base64,AAAA',
  };
  window.localStorage.setItem('learnhub-posted-resources', JSON.stringify([video]));
  render(<App />);

  fireEvent.click(screen.getByRole('button', { name: /watch video/i }));
  expect(
    await screen.findByRole('heading', { name: 'Video lesson', level: 1 }),
  ).toBeInTheDocument();

  expect(screen.queryByRole('button', { name: /back to home/i })).not.toBeInTheDocument();
});

test('lists and opens related videos from a video details page', async () => {
  const currentVideo = {
    ...postedPdfBook,
    id: 'current-video',
    title: 'Current Physics Lesson',
    type: 'video',
    resourceType: 'video',
    subject: 'Physics',
    instructor: 'Physics instructor',
    contributorName: 'Science Department',
    description: 'An introduction to forces and motion.',
    duration: '12 minutes',
  };
  const relatedVideo = {
    ...postedPdfBook,
    id: 'related-video',
    title: 'Related Physics Lesson',
    type: 'video',
    resourceType: 'video',
    subject: 'Physics',
    duration: '8 minutes',
  };
  window.localStorage.setItem(
    'learnhub-posted-resources',
    JSON.stringify([currentVideo, relatedVideo]),
  );
  render(<App />);

  const currentVideoTitle = (
    await screen.findAllByRole('heading', { name: 'Current Physics Lesson' })
  ).find((heading) => heading.closest('.posted-resource-card'));
  expect(currentVideoTitle).toBeTruthy();
  fireEvent.click(
    within(currentVideoTitle.closest('.posted-resource-card')).getByRole(
      'button',
      { name: 'Watch video' },
    ),
  );

  expect(screen.getByText('About this video')).toBeInTheDocument();
  expect(screen.getByRole('heading', { name: 'Learn with Current Physics Lesson' })).toBeInTheDocument();
  expect(screen.getByText('Video information')).toBeInTheDocument();
  expect(screen.getByRole('heading', { name: 'Lesson details' })).toBeInTheDocument();
  expect(screen.getByText('An introduction to forces and motion.')).toBeInTheDocument();
  expect(screen.getByText('Physics instructor')).toBeInTheDocument();
  expect(screen.getByRole('region', { name: 'Published by' })).toHaveTextContent('Science Department');
  expect(await screen.findByRole('heading', { name: 'Related videos' })).toBeInTheDocument();
  fireEvent.click(
    screen.getByRole('button', { name: 'Watch Related Physics Lesson' }),
  );
  expect(
    await screen.findByRole('heading', { name: 'Related Physics Lesson' }),
  ).toBeInTheDocument();
});

test('resumes saved video progress and flushes the latest position on page hide', async () => {
  const video = {
    ...postedPdfBook,
    id: 'resume-video',
    title: 'Resume Physics Lesson',
    type: 'video',
    resourceType: 'video',
    fileName: 'resume-physics.mp4',
    fileType: 'video/mp4',
    fileUrl: 'data:video/mp4;base64,AAAA',
  };
  window.localStorage.setItem('learnhub-posted-resources', JSON.stringify([video]));
  window.localStorage.setItem('learnhub-reading-progress', JSON.stringify([{
    id: video.id,
    title: video.title,
    resourceType: 'video',
    progress: 25,
    progressSeconds: 15,
    durationSeconds: 60,
    pageInfo: '0:15 watched',
  }]));
  render(<App />);

  fireEvent.click(screen.getByRole('button', { name: /watch video/i }));
  fireEvent.click(screen.getByRole('button', { name: /start lesson/i }));
  const videoElement = document.querySelector('.resource-video-player video');
  Object.defineProperties(videoElement, {
    currentTime: { configurable: true, writable: true, value: 0 },
    duration: { configurable: true, writable: true, value: 60 },
  });
  fireEvent.loadedMetadata(videoElement);

  expect(videoElement.currentTime).toBe(15);
  expect(screen.getByRole('slider', { name: 'Seek video' })).toHaveValue('15');

  videoElement.currentTime = 21;
  fireEvent(window, new Event('pagehide'));
  await waitFor(() => {
    expect(JSON.parse(window.localStorage.getItem('learnhub-reading-progress'))[0]).toMatchObject({
      progress: 35,
      progressSeconds: 21,
      durationSeconds: 60,
    });
  });
}, 60000);

test('shows a working Save paper action on past-paper details when the resource uses type only', async () => {
  const paper = {
    ...postedPdfBook,
    id: 'posted-paper',
    title: 'Uploaded Biology Past Paper',
    type: 'paper',
    resourceType: undefined,
  };
  window.localStorage.setItem('learnhub-posted-resources', JSON.stringify([paper]));
  render(<App />);

  fireEvent.click(screen.getAllByRole('heading', { name: paper.title })[0]);

  expect(await screen.findByRole('heading', { name: 'Past paper' })).toBeInTheDocument();
  const saveButton = screen.getByRole('button', { name: 'Save paper' });
  fireEvent.click(saveButton);

  await waitFor(() => {
    expect(JSON.parse(window.localStorage.getItem('learnhub-library-keys'))).toContain(paper.id);
  });
  expect(screen.getByRole('button', { name: 'Paper saved' })).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Start reading' }));
  expect(await screen.findByRole('heading', { name: 'Paper viewer' })).toBeInTheDocument();
  expect(screen.getByRole('region', { name: `Contents of ${paper.title}` })).toBeInTheDocument();
}, 60000);

test('displays feedback messages triggered by app actions', () => {
  render(<App />);

  act(() => useAppStore.getState().showAction('Action completed.'));

  expect(screen.getByRole('status')).toHaveTextContent('Action completed.');
});

test('home resource filters show only the matching resource shelves', () => {
  render(<App />);

  const emptyHomeSections = [
    '.continue-reading-section',
    '.category-section',
    '.recommendation-section',
    '.past-papers-section',
    '.school-uploads-section',
    '.followed-schools-section',
    '.popular-section',
    '.recently-added-section',
    '.posted-resources-section',
    '.dept-resources-section',
  ];
  const expectEmptySectionsHidden = () => {
    emptyHomeSections.forEach((selector) => {
      expect(document.querySelector(selector)).not.toBeInTheDocument();
    });
  };
  expectEmptySectionsHidden();

  fireEvent.click(screen.getByRole('button', { name: /books & notes/i }));
  expect(screen.getByRole('button', { name: /books & notes/i })).toHaveAttribute('aria-pressed', 'true');
  expectEmptySectionsHidden();

  fireEvent.click(screen.getByRole('button', { name: /past papers/i }));
  expect(screen.getByRole('button', { name: /past papers/i })).toHaveAttribute('aria-pressed', 'true');
  expectEmptySectionsHidden();

  fireEvent.click(screen.getByRole('button', { name: /school uploads/i }));
  expect(screen.getByRole('button', { name: /school uploads/i })).toHaveAttribute('aria-pressed', 'true');
  expectEmptySectionsHidden();

  fireEvent.click(screen.getByRole('button', { name: /all resources/i }));
  expect(screen.getByRole('button', { name: /all resources/i })).toHaveAttribute('aria-pressed', 'true');
  expectEmptySectionsHidden();
});

test('hides empty sections on Home and Library pages', () => {
  render(<App />);

  expect(screen.queryByRole('heading', { name: 'Continue Reading' })).not.toBeInTheDocument();
  expect(screen.queryByRole('heading', { name: 'Resource Categories' })).not.toBeInTheDocument();
  expect(screen.queryByRole('heading', { name: 'Recently posted resources' })).not.toBeInTheDocument();

  fireEvent.click(within(screen.getByRole('navigation', { name: /sidebar navigation/i })).getByRole('link', { name: /library/i }));

  ['Books', 'PDF Library', 'Video Library', 'Saved Resources', 'Personal Collections', 'Completed Resources', 'Saved Videos', 'Reading Activity', 'Resource History']
    .forEach((heading) => {
      expect(screen.queryByRole('heading', { name: heading })).not.toBeInTheDocument();
    });
});

test('shows the discover filters as icon-only buttons', () => {
  render(<App />);

  fireEvent.click(screen.getByRole('link', { name: /discover/i }));

  const discoverNav = screen.getByRole('navigation', { name: /primary navigation/i });

  expect(within(discoverNav).getByRole('link', { name: /home/i })).toBeInTheDocument();
  expect(within(discoverNav).getByRole('link', { name: /videos/i })).toBeInTheDocument();
  expect(within(discoverNav).getByRole('link', { name: /followed accounts/i })).toBeInTheDocument();
  expect(within(discoverNav).queryByRole('link', { name: /friends/i })).not.toBeInTheDocument();
  expect(within(discoverNav).queryByRole('link', { name: /groups/i })).not.toBeInTheDocument();
  expect(within(discoverNav).queryByRole('link', { name: /library/i })).not.toBeInTheDocument();
  expect(document.querySelectorAll('svg').length).toBeGreaterThan(0);
});

test('persists profile edits only to the signed-in account', async () => {
  render(<App />);

  fireEvent.click(screen.getByRole('link', { name: /profile/i }));
  fireEvent.click(screen.getByRole('button', { name: /edit profile/i }));

  const dialog = screen.getByRole('dialog', { name: /edit profile/i });
  const nameInput = within(dialog).getByLabelText(/full name/i);
  fireEvent.change(nameInput, { target: { value: 'Grace Banda' } });
  fireEvent.click(within(dialog).getByRole('button', { name: /save changes/i }));

  await waitFor(() => expect(window.localStorage.getItem('learnhub-profile-details-test-user')).not.toBeNull());
  expect(JSON.parse(window.localStorage.getItem('learnhub-profile-details-test-user')).name).toBe('Grace Banda');
  expect(window.localStorage.getItem('learnhub-profile-details')).toBeNull();
});

test('shows the signed-in role and keeps other account profiles read-only', async () => {
  render(<App />);
  fireEvent.click(screen.getByRole('link', { name: /profile/i }));
  expect(screen.getByRole('heading', { name: 'You signed in as Student' })).toBeInTheDocument();
  expect(screen.getByText(/post questions and image posts in discover/i)).toBeInTheDocument();
  expect(screen.getByRole('button', { name: /edit profile/i })).toBeInTheDocument();

  act(() => {
    window.history.pushState({}, '', '/profile/other-user-id');
    window.dispatchEvent(new PopStateEvent('popstate'));
  });
  await waitFor(() => expect(screen.queryByRole('button', { name: /edit profile/i })).not.toBeInTheDocument());
});

test('applies and persists appearance settings across pages and reloads', () => {
  const firstRender = render(<App />);
  fireEvent.click(screen.getByRole('link', { name: /settings/i }));
  fireEvent.click(screen.getByRole('button', { name: /appearance and accessibility/i }));

  fireEvent.click(screen.getByRole('button', { name: /dark/i }));
  fireEvent.click(screen.getByRole('checkbox', { name: /larger text/i }));
  fireEvent.click(screen.getByRole('checkbox', { name: /reduced motion/i }));

  expect(document.querySelector('.app-shell')).toHaveAttribute('data-theme', 'dark');
  expect(document.querySelector('.app-shell')).toHaveClass('is-large-text', 'is-reduced-motion');
  expect(JSON.parse(window.localStorage.getItem('learnhub-settings-preferences'))).toMatchObject({
    theme: 'dark',
    'larger-text': true,
    'reduced-motion': true,
  });

  firstRender.unmount();
  render(<App />);
  expect(document.querySelector('.app-shell')).toHaveAttribute('data-theme', 'dark');
  expect(document.querySelector('.app-shell')).toHaveClass('is-large-text', 'is-reduced-motion');
});

test('applies the selected list view and title sorting to the Library', async () => {
  const libraryResources = [
    { ...postedPdfBook, id: undefined, title: 'Zoology Notes' },
    { ...postedPdfBook, id: undefined, title: 'Anatomy Notes' },
  ];
  window.localStorage.setItem('learnhub-posted-resources', JSON.stringify(libraryResources));
  window.localStorage.setItem('learnhub-library-keys', JSON.stringify(['Zoology Notes', 'Anatomy Notes']));
  listMyLibrary.mockResolvedValue(libraryResources);
  render(<App />);
  fireEvent.click(screen.getByRole('link', { name: /settings/i }));
  fireEvent.click(screen.getByRole('button', { name: /library and downloads/i }));
  fireEvent.change(screen.getByLabelText(/default library view/i), { target: { value: 'list' } });
  fireEvent.change(screen.getByLabelText(/default sorting/i), { target: { value: 'title' } });

  fireEvent.click(within(screen.getByRole('navigation', { name: /sidebar navigation/i }))
    .getByRole('link', { name: /library/i }));

  await screen.findByText('Anatomy Notes');
  expect(document.querySelector('.library-page')).toHaveClass('is-list-view');
  const titles = [...document.querySelectorAll('.library-page .library-title')].map((title) => title.textContent);
  expect(titles.indexOf('Anatomy Notes')).toBeLessThan(titles.indexOf('Zoology Notes'));
});

test('navigates to Scholastic Hub with library-style header and functional tabs', () => {
  render(<App />);

  fireEvent.click(screen.getByRole('link', { name: /scholastic hub/i }));

  // Header matches Library style
  expect(screen.getByRole('heading', { name: /scholastic hub/i, level: 1 })).toBeInTheDocument();

  // Teacher contribution is removed
  expect(screen.queryByRole('button', { name: /teacher contribution/i })).not.toBeInTheDocument();

  // Functional tabs exist inside segmented navigation
  const scholasticNav = screen.getByRole('navigation', { name: /scholastic hub views/i });
  expect(within(scholasticNav).getByRole('button', { name: /resource repository/i })).toBeInTheDocument();
  expect(within(scholasticNav).getByRole('button', { name: /learning progress/i })).toBeInTheDocument();
  expect(within(scholasticNav).getByRole('button', { name: /offline vault/i })).toBeInTheDocument();
  expect(within(scholasticNav).queryByRole('button', { name: /review queue/i })).not.toBeInTheDocument();
  expect(within(scholasticNav).getByRole('button', { name: /system guide/i })).toBeInTheDocument();

  // Switching tab to Offline Vault works
  fireEvent.click(within(scholasticNav).getByRole('button', { name: /offline vault/i }));
  expect(screen.getByRole('heading', { name: /offline vault manager/i })).toBeInTheDocument();
});

test('header matches library style across settings, post resource, and reading views', () => {
  render(<App />);

  // 1. Settings page header
  fireEvent.click(screen.getByRole('link', { name: /settings/i }));
  const settingsHeader = document.querySelector('header.library-header.settings-page-header');
  expect(settingsHeader).toBeInTheDocument();
  expect(within(settingsHeader).getByRole('heading', { name: /settings/i, level: 1 })).toBeInTheDocument();

  // 2. Post resource page header
  act(() => useAppStore.getState().login({ ...mockAppUser, role: 'Teacher', isVerified: true }));
  fireEvent.click(screen.getByRole('button', { name: /post a book/i }));
  const postHeader = document.querySelector('header.library-header.resource-detail-header');
  expect(postHeader).toBeInTheDocument();
  expect(within(postHeader).getByRole('heading', { name: /post a resource/i, level: 1 })).toBeInTheDocument();

  // 3. Library page header
  fireEvent.click(screen.getByRole('link', { name: /library/i }));
  const libraryHeader = document.querySelector('header.library-header');
  expect(libraryHeader).toBeInTheDocument();
  expect(within(libraryHeader).getByRole('heading', { name: /library/i, level: 1 })).toBeInTheDocument();
});
