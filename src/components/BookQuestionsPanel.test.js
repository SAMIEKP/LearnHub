import { act, fireEvent, render, screen } from '@testing-library/react';
import BookQuestionsPanel from './BookQuestionsPanel';
import { useAppStore } from '../store/useAppStore';

beforeEach(() => {
  window.localStorage.clear();
  useAppStore.getState().logout();
});

test('students can ask book questions that teachers can answer', () => {
  useAppStore.getState().login({ id: 'student-one', name: 'Student One', role: 'Student' });
  const { rerender } = render(<BookQuestionsPanel resource={{ id: 'book-one' }} />);

  fireEvent.change(screen.getByRole('textbox', { name: 'Question' }), {
    target: { value: 'How does photosynthesis work?' },
  });
  fireEvent.click(screen.getByRole('button', { name: 'Post question' }));
  expect(screen.getByText('How does photosynthesis work?')).toBeInTheDocument();

  act(() => useAppStore.getState().login({ id: 'teacher-one', name: 'Teacher One', role: 'Teacher' }));
  rerender(<BookQuestionsPanel resource={{ id: 'book-one' }} />);
  fireEvent.change(screen.getByRole('textbox', { name: 'Your answer' }), {
    target: { value: 'Plants use light to convert water and carbon dioxide into glucose.' },
  });
  fireEvent.click(screen.getByRole('button', { name: 'Post answer' }));

  expect(screen.getByText(/plants use light/i)).toBeInTheDocument();
  expect(screen.getByText('Answered by Teacher One')).toBeInTheDocument();
});
