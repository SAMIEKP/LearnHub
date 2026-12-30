import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import AdminDashboard from './AdminDashboard';
import apiClient from '../api/client';
import { useAppStore } from '../store/useAppStore';

jest.mock('../api/client', () => ({
  __esModule: true,
  default: { get: jest.fn(), post: jest.fn(), patch: jest.fn() },
}));

jest.mock('../components/ResourceFilePreview', () => () => {
  const React = jest.requireActual('react');
  return React.createElement('div', { 'data-testid': 'resource-file-preview' });
});

beforeEach(() => {
  apiClient.get.mockReset();
  apiClient.get.mockImplementation((path) => Promise.resolve({
    data: path === '/auth/users'
      ? { users: [{ id: 'teacher-id', name: 'Verified Teacher', email: 'teacher@example.test', role: 'Teacher', isVerified: false }] }
      : path === '/social/reports'
        ? { reports: [] }
        : {
        totals: { users: 12, resources: 8, activeSessions: 3 },
        usersByRole: [{ role: 'Student', count: 10 }, { role: 'Teacher', count: 2 }],
        resourcesByType: [{ type: 'book', count: 8 }],
        },
  }));
  apiClient.patch.mockReset();
  apiClient.patch.mockResolvedValue({ data: { user: { id: 'teacher-id', role: 'Teacher', isVerified: true } } });
  useAppStore.getState().login({ id: 'admin-id', name: 'Platform Admin', role: 'Admin' });
});

test('loads platform analytics and account data from protected backend endpoints', async () => {
  render(<MemoryRouter><AdminDashboard /></MemoryRouter>);

  expect(screen.getByRole('heading', { name: 'Dashboard', level: 1 })).toBeInTheDocument();
  expect(screen.getByRole('heading', { name: 'Good to see you, Platform Admin', level: 2 })).toBeInTheDocument();
  expect(await screen.findByRole('heading', { name: 'Users by role' })).toBeInTheDocument();
  expect(await screen.findByText('12', { selector: '.admin-metric-card strong' })).toBeInTheDocument();
  expect(screen.getByText('8', { selector: '.admin-metric-card strong' })).toBeInTheDocument();
  expect(screen.getByText('3')).toBeInTheDocument();
  expect(screen.getByText('Student', { selector: '.admin-pie-legend li span:nth-child(2)' })).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Open admin profile' })).toBeInTheDocument();
  expect(apiClient.get).toHaveBeenCalledWith('/auth/admin/analytics');
  expect(apiClient.get).toHaveBeenCalledWith('/auth/users');
  expect(apiClient.get).toHaveBeenCalledWith('/social/reports');
});

test('reports analytics load errors and supports retry', async () => {
  apiClient.get.mockRejectedValueOnce({ error: 'Admin access required.' });
  render(<MemoryRouter><AdminDashboard /></MemoryRouter>);
  expect(await screen.findByRole('alert')).toHaveTextContent('Admin access required.');

  const callsBeforeRefresh = apiClient.get.mock.calls.length;
  fireEvent.click(screen.getByRole('button', { name: /refresh data/i }));
  await waitFor(() => expect(apiClient.get.mock.calls.length).toBeGreaterThan(callsBeforeRefresh));
  expect(apiClient.get.mock.calls.filter(([path]) => path === '/auth/admin/analytics')).toHaveLength(2);
  expect(await screen.findByText('12', { selector: '.admin-metric-card strong' })).toBeInTheDocument();
});

test('allows an Admin to verify a Teacher account', async () => {
  render(<MemoryRouter><AdminDashboard /></MemoryRouter>);
  fireEvent.click(await screen.findByRole('button', { name: /access management/i }));
  fireEvent.click(await screen.findByRole('button', { name: /verify teacher/i }));
  await waitFor(() => expect(apiClient.patch).toHaveBeenCalledWith('/auth/users/teacher-id/verification', { verified: true }));
  expect(await screen.findByText('Verified')).toBeInTheDocument();
});

test('provides a dedicated searchable Access Management page', async () => {
  apiClient.get.mockImplementation((path) => Promise.resolve({
    data: path === '/auth/users'
      ? { users: [
        { id: 'student-id', name: 'Student Example', email: 'student@example.test', role: 'Student' },
        { id: 'teacher-id', name: 'Teacher Example', email: 'teacher@example.test', role: 'Teacher', isVerified: false },
      ] }
      : path === '/social/reports'
        ? { reports: [] }
        : {
          totals: { users: 2, resources: 0, activeSessions: 2 },
          usersByRole: [{ role: 'Student', count: 1 }, { role: 'Teacher', count: 1 }],
          resourcesByType: [],
        },
  }));
  render(<MemoryRouter><AdminDashboard /></MemoryRouter>);

  fireEvent.click(await screen.findByRole('button', { name: /access management/i }));
  expect(await screen.findByRole('heading', { name: 'Manage user access' })).toBeInTheDocument();
  expect(screen.getByText('Student Example')).toBeInTheDocument();
  expect(screen.getByText('Teacher Example')).toBeInTheDocument();

  fireEvent.change(screen.getByRole('searchbox', { name: 'Search accounts' }), { target: { value: 'teacher@' } });
  expect(screen.getByText('Teacher Example')).toBeInTheDocument();
  expect(screen.queryByText('Student Example')).not.toBeInTheDocument();

  fireEvent.change(screen.getByRole('searchbox', { name: 'Search accounts' }), { target: { value: '' } });
  fireEvent.change(screen.getByRole('combobox', { name: 'Filter accounts by role' }), { target: { value: 'Student' } });
  expect(screen.getByText('Student Example')).toBeInTheDocument();
  expect(screen.queryByText('Teacher Example')).not.toBeInTheDocument();
});

test('navigates to the admin profile and saves workspace preferences', async () => {
  render(<MemoryRouter><AdminDashboard /></MemoryRouter>);

  fireEvent.click(await screen.findByRole('button', { name: 'Open admin profile' }));
  fireEvent.click(screen.getByRole('button', { name: /profile settings/i }));
  expect(await screen.findByRole('heading', { name: 'Platform Admin' })).toBeInTheDocument();
  expect(screen.getByText('Administrator account')).toBeInTheDocument();

  fireEvent.click(screen.getByRole('button', { name: /settings/i }));
  expect(await screen.findByRole('heading', { name: 'Dashboard settings' })).toBeInTheDocument();
  fireEvent.click(screen.getByRole('checkbox', { name: /compact account lists/i }));
  expect(screen.getByRole('checkbox', { name: /compact account lists/i })).toBeChecked();
});

test('loads reports and lets an Admin mark a report as reviewed', async () => {
  const report = {
    id: 'report-id',
    category: 'spam',
    status: 'pending',
    createdAt: '2026-01-02T03:04:05.000Z',
    reporterName: 'Reporting Student',
    reporterEmail: 'reporter@example.test',
    authorName: 'Post Author',
    postType: 'question',
    postContent: 'Please review this post.',
  };
  apiClient.get.mockImplementation((path) => Promise.resolve({
    data: path === '/social/reports' ? { reports: [report] } : path === '/auth/users'
      ? { users: [] }
      : {
        totals: { users: 1, resources: 0, activeSessions: 1 },
        usersByRole: [{ role: 'Student', count: 1 }],
        resourcesByType: [],
      },
  }));
  apiClient.patch.mockResolvedValue({ data: { report: { ...report, status: 'reviewed' } } });
  const confirmSpy = jest.spyOn(window, 'confirm').mockReturnValue(true);
  render(<MemoryRouter><AdminDashboard /></MemoryRouter>);

  fireEvent.click(await screen.findByRole('button', { name: /reports/i }));
  expect(await screen.findByText('Please review this post.')).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: /mark reviewed/i }));
  await waitFor(() => expect(apiClient.patch).toHaveBeenCalledWith('/social/reports/report-id/status', { status: 'reviewed' }));
  fireEvent.change(screen.getByLabelText('Show reports'), { target: { value: 'reviewed' } });
  expect(await screen.findByText('reviewed')).toBeInTheDocument();
  confirmSpy.mockRestore();
});
