import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import AuthPage from './AuthPage';
import Login from './Login';
import { useAppStore } from '../store/useAppStore';
import { createLocalAccount } from '../auth/localAuth';
import apiClient from '../api/client';

jest.mock('../api/client', () => ({
  __esModule: true,
  default: { post: jest.fn() },
}));

function CurrentPath() {
  const location = useLocation();
  return <output aria-label="Current path">{location.pathname}</output>;
}

beforeEach(() => {
  window.localStorage.clear();
  apiClient.post.mockReset();
  apiClient.post.mockImplementation((route, payload) => {
    if (route === '/auth/register' || route === '/auth/login') {
      return Promise.resolve({
        data: {
          user: {
            id: 'backend-user-id',
            name: payload.name || 'Learner Banda',
            email: payload.email.toLowerCase(),
            role: payload.role || 'Student',
            school: 'Not specified',
          },
        },
      });
    }
    if (route === '/auth/password/forgot') {
      return Promise.resolve({ data: { message: 'If an account exists for that email, a password reset link has been sent.' } });
    }
    return Promise.resolve({});
  });
  useAppStore.getState().logout();
});

test('uses the footer links to move between login and signup without top switch buttons', () => {
  render(
    <MemoryRouter initialEntries={['/login']}>
      <Routes>
        <Route path="/login" element={<AuthPage />} />
        <Route path="/register" element={<AuthPage />} />
      </Routes>
      <CurrentPath />
    </MemoryRouter>
  );

  expect(screen.getByRole('heading', { name: /^welcome$/i })).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: /log in|sign up/i })).not.toBeInTheDocument();
  expect(screen.queryByRole('link', { name: /admin sign in/i })).not.toBeInTheDocument();

  fireEvent.click(screen.getByRole('link', { name: /sign up/i }));
  expect(screen.getByRole('heading', { name: /create account/i })).toBeInTheDocument();
  expect(screen.getByLabelText(/full name/i)).toBeInTheDocument();
  expect(screen.getByLabelText(/current path/i)).toHaveTextContent('/register');

  fireEvent.click(screen.getByRole('link', { name: /sign in/i }));
  expect(screen.getByRole('heading', { name: /^welcome$/i })).toBeInTheDocument();
  expect(screen.getByLabelText(/current path/i)).toHaveTextContent('/login');
});

test('password recovery sends a reset link request and social sign-in explains its limitation', async () => {
  render(
    <MemoryRouter initialEntries={['/login']}>
      <Routes>
        <Route path="/login" element={<AuthPage />} />
      </Routes>
    </MemoryRouter>
  );

  fireEvent.click(screen.getByRole('button', { name: /forgot password/i }));
  expect(screen.getByRole('alert')).toHaveTextContent(/enter your email address/i);

  fireEvent.change(screen.getByRole('textbox', { name: /email address/i }), { target: { value: 'learner@example.test' } });
  fireEvent.click(screen.getByRole('button', { name: /forgot password/i }));
  expect(await screen.findByRole('alert')).toHaveTextContent(/password reset link has been sent/i);
  expect(apiClient.post).toHaveBeenCalledWith('/auth/password/forgot', { email: 'learner@example.test' });

  fireEvent.click(screen.getByRole('button', { name: /google/i }));
  expect(screen.getByRole('alert')).toHaveTextContent(/unavailable for local accounts/i);
});

test('uses the dedicated admin sign-in endpoint and redirects to the dashboard', async () => {
  apiClient.post.mockImplementationOnce(() => Promise.resolve({
    data: {
      user: {
        id: 'admin-user-id',
        name: 'Platform Admin',
        email: 'admin@example.test',
        role: 'Admin',
      },
    },
  }));
  render(
    <MemoryRouter initialEntries={['/admin/login']}>
      <Routes>
        <Route path="/admin/login" element={<Login adminPortal />} />
        <Route path="/admin" element={<h1>Admin analytics</h1>} />
      </Routes>
    </MemoryRouter>
  );
  fireEvent.change(screen.getByRole('textbox', { name: /email address/i }), {
    target: { value: 'admin@example.test' },
  });
  fireEvent.change(screen.getByLabelText(/^password$/i), {
    target: { value: 'StrongPass1!' },
  });
  fireEvent.click(screen.getByRole('button', { name: /sign in/i }));

  expect(await screen.findByRole('heading', { name: 'Admin analytics' })).toBeInTheDocument();
  expect(apiClient.post).toHaveBeenCalledWith('/auth/admin/login', {
    email: 'admin@example.test',
    password: 'StrongPass1!',
  });
});

test('creates an account through the backend and signs the user in', async () => {
  render(
    <MemoryRouter initialEntries={['/register']}>
      <Routes>
        <Route path="/register" element={<AuthPage />} />
      </Routes>
    </MemoryRouter>
  );

  fireEvent.change(screen.getByLabelText(/full name/i), { target: { value: 'Taylor Banda' } });
  fireEvent.change(screen.getByLabelText(/email address/i), { target: { value: 'TAYLOR@example.com' } });
  fireEvent.change(screen.getByLabelText(/^password$/i), { target: { value: 'StrongPass1!' } });
  fireEvent.change(screen.getByLabelText(/confirm password/i), { target: { value: 'StrongPass1!' } });
  fireEvent.click(screen.getByRole('checkbox', { name: /i agree/i }));
  fireEvent.click(screen.getByRole('button', { name: /create account/i }));

  await waitFor(() => expect(useAppStore.getState().isAuthenticated).toBe(true));
  expect(useAppStore.getState().user).toMatchObject({
    email: 'taylor@example.com',
    name: 'Taylor Banda',
  });
  expect(apiClient.post).toHaveBeenCalledWith('/auth/register', {
    name: 'Taylor Banda',
    email: 'taylor@example.com',
    password: 'StrongPass1!',
    role: 'Student',
  });
  expect(JSON.parse(window.localStorage.getItem('learnhub-local-session'))).toMatchObject({
    id: 'backend-user-id',
    email: 'taylor@example.com',
  });
});

test('lets a new account choose Teacher but never offers Admin registration', async () => {
  render(
    <MemoryRouter initialEntries={['/register']}>
      <Routes>
        <Route path="/register" element={<AuthPage />} />
      </Routes>
    </MemoryRouter>
  );

  expect(screen.getByRole('option', { name: 'Student' })).toBeInTheDocument();
  expect(screen.getByRole('option', { name: 'Teacher' })).toBeInTheDocument();
  expect(screen.queryByRole('option', { name: 'Admin' })).not.toBeInTheDocument();
  fireEvent.change(screen.getByLabelText('I am a'), { target: { value: 'Teacher' } });
  fireEvent.change(screen.getByLabelText(/full name/i), { target: { value: 'Teacher Banda' } });
  fireEvent.change(screen.getByLabelText(/email address/i), { target: { value: 'teacher@example.test' } });
  fireEvent.change(screen.getByLabelText(/^password$/i), { target: { value: 'StrongPass1!' } });
  fireEvent.change(screen.getByLabelText(/confirm password/i), { target: { value: 'StrongPass1!' } });
  fireEvent.click(screen.getByRole('checkbox', { name: /i agree/i }));
  fireEvent.click(screen.getByRole('button', { name: /create account/i }));

  await waitFor(() => expect(apiClient.post).toHaveBeenCalledWith('/auth/register', {
    name: 'Teacher Banda',
    email: 'teacher@example.test',
    password: 'StrongPass1!',
    role: 'Teacher',
  }));
  expect(useAppStore.getState().user.role).toBe('Teacher');
});

test('signs in through the backend and restores its cached session', async () => {
  const createdUser = await createLocalAccount({
    name: 'Learner Banda',
    email: 'learner@example.test',
    password: 'StrongPass1!',
  });
  useAppStore.getState().logout();

  render(
    <MemoryRouter initialEntries={['/login']}>
      <Routes>
        <Route path="/login" element={<Login />} />
        <Route path="/" element={<h1>Learn Hub home</h1>} />
      </Routes>
    </MemoryRouter>
  );
  fireEvent.change(screen.getByRole('textbox', { name: /email address/i }), {
    target: { value: 'LEARNER@example.test' },
  });
  fireEvent.change(screen.getByLabelText(/^password$/i), {
    target: { value: 'StrongPass1!' },
  });
  fireEvent.click(screen.getByRole('button', { name: /sign in/i }));

  expect(await screen.findByRole('heading', { name: /learn hub home/i })).toBeInTheDocument();
  expect(useAppStore.getState().user).toMatchObject({ id: createdUser.id, email: 'learner@example.test' });
  expect(JSON.parse(window.localStorage.getItem('learnhub-local-session'))).toMatchObject({
    id: createdUser.id,
    email: 'learner@example.test',
  });
});
