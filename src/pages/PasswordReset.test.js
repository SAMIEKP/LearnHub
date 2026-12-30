import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import PasswordReset from './PasswordReset';
import apiClient from '../api/client';

jest.mock('../api/client', () => ({
  __esModule: true,
  default: { post: jest.fn() },
}));

beforeEach(() => {
  apiClient.post.mockReset();
});

test('requires a valid reset token and matching passwords', async () => {
  apiClient.post.mockResolvedValue({ data: { message: 'Password updated. Sign in with your new password.' } });
  render(
    <MemoryRouter initialEntries={['/reset-password?token=one-time-token']}>
      <Routes>
        <Route path="/reset-password" element={<PasswordReset />} />
        <Route path="/login" element={<h1>Sign in</h1>} />
      </Routes>
    </MemoryRouter>,
  );

  fireEvent.change(screen.getByLabelText(/^new password$/i), { target: { value: 'StrongPass1!' } });
  fireEvent.change(screen.getByLabelText(/^confirm new password$/i), { target: { value: 'DifferentPass1!' } });
  fireEvent.click(screen.getByRole('button', { name: /update password/i }));
  expect(screen.getByRole('alert')).toHaveTextContent(/passwords do not match/i);
  expect(apiClient.post).not.toHaveBeenCalled();

  fireEvent.change(screen.getByLabelText(/^confirm new password$/i), { target: { value: 'StrongPass1!' } });
  fireEvent.click(screen.getByRole('button', { name: /update password/i }));
  await waitFor(() => expect(apiClient.post).toHaveBeenCalledWith('/auth/password/reset', {
    token: 'one-time-token',
    password: 'StrongPass1!',
  }));
  expect(await screen.findByRole('alert')).toHaveTextContent(/password updated/i);
  expect(screen.getByRole('link', { name: /continue to sign in/i })).toHaveAttribute('href', '/login');
});
