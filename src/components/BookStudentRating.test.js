import { act, fireEvent, render, screen } from '@testing-library/react';
import BookStudentRating from './BookStudentRating';
import { useAppStore } from '../store/useAppStore';

beforeEach(() => {
  window.localStorage.clear();
  useAppStore.getState().logout();
});

test('lets students adjust a star rating and submit it by account', () => {
  useAppStore.getState().login({ id: 'student-one', role: 'Student' });
  render(<BookStudentRating resource={{ id: 'biology-book', title: 'Biology' }} />);

  fireEvent.click(screen.getByRole('button', { name: 'Rate this book 4 out of 5' }));
  expect(JSON.parse(window.localStorage.getItem('learnhub-book-ratings-student-one') || '{}')).toEqual({});
  fireEvent.click(screen.getByRole('button', { name: 'Yes' }));

  expect(screen.getByText(/Your rating: 4 out of 5/)).toBeInTheDocument();
  expect(JSON.parse(window.localStorage.getItem('learnhub-book-ratings-student-one'))).toEqual({
    'biology-book': 4,
  });
});

test('does not show rating controls to teachers or administrators', () => {
  useAppStore.getState().login({ id: 'teacher-one', role: 'Teacher' });
  const { rerender } = render(<BookStudentRating resource={{ id: 'biology-book', title: 'Biology' }} />);
  expect(screen.queryByRole('group', { name: 'Your rating' })).not.toBeInTheDocument();

  act(() => useAppStore.getState().login({ id: 'admin-one', role: 'Admin' }));
  rerender(<BookStudentRating resource={{ id: 'biology-book', title: 'Biology' }} />);
  expect(screen.queryByRole('group', { name: 'Your rating' })).not.toBeInTheDocument();
});
