import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import LearnHubAssistant from './LearnHubAssistant';
import { askLearnHubAssistant } from '../api/client';

jest.mock('../api/client', () => ({
  askLearnHubAssistant: jest.fn(),
}));

beforeEach(() => {
  askLearnHubAssistant.mockReset();
  ['guest', 'student-a', 'student-b'].forEach((userId) => {
    window.localStorage.removeItem(`learnhub-assistant-history-${userId}`);
  });
});

async function askQuestion(question) {
  const input = screen.getByRole('textbox', { name: /ask a question/i });
  fireEvent.change(input, { target: { value: question } });
  fireEvent.keyDown(input, { key: 'Enter' });
  await screen.findByText(`Answer: ${question}`);
}

test('opens with a greeting and keeps sending disabled for an empty question', () => {
  render(<LearnHubAssistant currentPage="home" onOpenResource={jest.fn()} />);

  fireEvent.click(screen.getByRole('button', { name: /ask learnhub/i }));

  expect(screen.getByRole('dialog', { name: /learnhub assistant chat/i })).toBeInTheDocument();
  expect(screen.getByText(/hi! i’m the learnhub assistant/i)).toBeInTheDocument();
  expect(screen.getByAltText('Learn Hub assistant')).toBeInTheDocument();
  expect(screen.getByRole('button', { name: /explain a difficult topic/i })).toBeInTheDocument();
  expect(screen.getByRole('button', { name: /send question/i })).toBeDisabled();
});

test('shows a loading status and disables input while waiting for the answer', async () => {
  let resolveAnswer;
  askLearnHubAssistant.mockImplementation(() => new Promise((resolve) => {
    resolveAnswer = resolve;
  }));
  render(<LearnHubAssistant currentPage="home" onOpenResource={jest.fn()} />);

  fireEvent.click(screen.getByRole('button', { name: /ask learnhub/i }));
  const input = screen.getByRole('textbox', { name: /ask a question/i });
  fireEvent.change(input, { target: { value: 'Explain photosynthesis' } });
  fireEvent.keyDown(input, { key: 'Enter' });

  expect(screen.getByRole('status')).toHaveTextContent(/preparing an answer/i);
  expect(input).toBeDisabled();
  expect(screen.getByRole('button', { name: /send question/i })).toBeDisabled();

  resolveAnswer({ answer: 'Plants use light to make food. [1]', sources: [] });
  await screen.findByText(/plants use light to make food/i);
});

test('sends a question with resource context and opens returned citations', async () => {
  const onOpenResource = jest.fn();
  askLearnHubAssistant.mockResolvedValue({
    answer: 'The cell membrane controls what enters and leaves the cell. [1]',
    sources: [{
      resource_id: 'verified-resource-1',
      title: 'Cell Structure Notes',
      subject: 'Biology',
      topic: 'Cells',
      section_reference: 'Cell membrane',
    }],
  });
  render(
    <LearnHubAssistant
      currentPage="resource"
      resource={{
        id: 'current-resource',
        title: 'Cell Biology',
        meta: 'Biology · Cells',
        resourceType: 'book',
      }}
      onOpenResource={onOpenResource}
    />
  );

  fireEvent.click(screen.getByRole('button', { name: /ask learnhub/i }));
  const input = screen.getByRole('textbox', { name: /ask a question/i });
  fireEvent.change(input, { target: { value: 'What does the cell membrane do?' } });
  fireEvent.keyDown(input, { key: 'Enter', shiftKey: true });
  expect(askLearnHubAssistant).not.toHaveBeenCalled();

  fireEvent.keyDown(input, { key: 'Enter' });
  await waitFor(() => expect(askLearnHubAssistant).toHaveBeenCalledTimes(1));
  expect(askLearnHubAssistant).toHaveBeenCalledWith(expect.objectContaining({
    question: 'What does the cell membrane do?',
    context: expect.objectContaining({
      resource_id: 'current-resource',
      title: 'Cell Biology',
      subject: 'Biology',
    }),
  }), expect.objectContaining({ signal: expect.any(Object) }));

  const citation = await screen.findByRole('button', { name: /cell structure notes/i });
  expect(citation).toHaveTextContent('Section: Cell membrane');
  fireEvent.click(citation);
  expect(onOpenResource).toHaveBeenCalledWith(expect.objectContaining({
    resource_id: 'verified-resource-1',
    title: 'Cell Structure Notes',
  }));
  expect(screen.queryByRole('dialog', { name: /learnhub assistant chat/i })).not.toBeInTheDocument();
});

test('shows a page reference when an approved source includes one', async () => {
  askLearnHubAssistant.mockResolvedValue({
    answer: 'The cell membrane controls what enters and leaves the cell. [1]',
    sources: [{
      resource_id: 'verified-resource-2',
      title: 'Cell Biology Textbook',
      page_reference: 12,
    }],
  });
  render(<LearnHubAssistant currentPage="home" onOpenResource={jest.fn()} />);

  fireEvent.click(screen.getByRole('button', { name: /ask learnhub/i }));
  fireEvent.change(screen.getByRole('textbox', { name: /ask a question/i }), {
    target: { value: 'What does the cell membrane do?' },
  });
  fireEvent.keyDown(screen.getByRole('textbox', { name: /ask a question/i }), { key: 'Enter' });

  expect(await screen.findByRole('button', { name: /cell biology textbook/i })).toHaveTextContent('Page: 12');
});

test('restores a failed question so the student can retry it', async () => {
  askLearnHubAssistant
    .mockRejectedValueOnce({ response: { data: { error: 'The service is unavailable. Please try again.' } } })
    .mockResolvedValueOnce({ answer: 'Cells are basic units of life [1].', sources: [] });
  render(<LearnHubAssistant currentPage="home" onOpenResource={jest.fn()} />);

  fireEvent.click(screen.getByRole('button', { name: /ask learnhub/i }));
  const input = screen.getByRole('textbox', { name: /ask a question/i });
  fireEvent.change(input, { target: { value: 'Explain cells' } });
  fireEvent.keyDown(input, { key: 'Enter' });

  expect(await screen.findByText(/service is unavailable/i)).toBeInTheDocument();
  expect(input).toHaveValue('Explain cells');

  fireEvent.keyDown(input, { key: 'Enter' });
  expect(await screen.findByText(/cells are basic units of life/i)).toBeInTheDocument();
  expect(askLearnHubAssistant).toHaveBeenCalledTimes(2);
});

test('displays API errors returned by the shared client interceptor', async () => {
  askLearnHubAssistant.mockRejectedValue({
    error: 'Sign in to continue.',
  });
  render(<LearnHubAssistant currentPage="home" onOpenResource={jest.fn()} />);

  fireEvent.click(screen.getByRole('button', { name: /ask learnhub/i }));
  const input = screen.getByRole('textbox', { name: /ask a question/i });
  fireEvent.change(input, { target: { value: 'Explain photosynthesis' } });
  fireEvent.keyDown(input, { key: 'Enter' });

  expect(await screen.findByText('Sign in to continue.')).toBeInTheDocument();
  expect(input).toHaveValue('Explain photosynthesis');
});

test('saves conversations, reopens them, and starts a separate new conversation', async () => {
  askLearnHubAssistant.mockImplementation(async ({ question: text }) => ({
    answer: `Answer: ${text}`,
    sources: [],
  }));
  const firstRender = render(
    <LearnHubAssistant currentPage="home" userId="student-a" onOpenResource={jest.fn()} />,
  );
  fireEvent.click(screen.getByRole('button', { name: /ask learnhub/i }));
  await askQuestion('What is a cell?');
  firstRender.unmount();

  render(<LearnHubAssistant currentPage="home" userId="student-a" onOpenResource={jest.fn()} />);
  fireEvent.click(screen.getByRole('button', { name: /ask learnhub/i }));
  fireEvent.click(screen.getByRole('button', { name: /chat history/i }));
  expect(await screen.findByRole('button', { name: 'Open conversation: What is a cell?' })).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Open conversation: What is a cell?' }));
  expect(screen.getByText('Answer: What is a cell?')).toBeInTheDocument();

  fireEvent.click(screen.getByRole('button', { name: /new conversation/i }));
  expect(screen.queryByText('Answer: What is a cell?')).not.toBeInTheDocument();
  expect(screen.getByText(/hi! i’m the learnhub assistant/i)).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: /chat history/i }));
  expect(screen.getByRole('button', { name: 'Open conversation: What is a cell?' })).toBeInTheDocument();

  fireEvent.click(screen.getByRole('button', { name: /close assistant/i }));
  render(<LearnHubAssistant currentPage="home" userId="student-b" onOpenResource={jest.fn()} />);
  fireEvent.click(screen.getAllByRole('button', { name: /ask learnhub/i }).at(-1));
  fireEvent.click(screen.getAllByRole('button', { name: /chat history/i }).at(-1));
  expect(screen.getAllByText(/your previous conversations will appear here/i).at(-1)).toBeInTheDocument();
});

test('resets active chat and restores the correct history when the account changes', async () => {
  askLearnHubAssistant.mockImplementation(async ({ question: text }) => ({
    answer: `Answer: ${text}`,
    sources: [],
  }));
  const props = { currentPage: 'home', onOpenResource: jest.fn() };
  const { rerender } = render(<LearnHubAssistant {...props} userId="student-a" />);

  fireEvent.click(screen.getByRole('button', { name: /ask learnhub/i }));
  await askQuestion('First question');
  await waitFor(() => {
    expect(JSON.parse(window.localStorage.getItem('learnhub-assistant-history-student-a'))).toHaveLength(1);
  });

  rerender(<LearnHubAssistant {...props} userId="student-b" />);
  await waitFor(() => {
    expect(screen.queryByText('Answer: First question')).not.toBeInTheDocument();
    expect(window.localStorage.getItem('learnhub-assistant-history-student-b')).toBe('[]');
  });

  fireEvent.click(screen.getByRole('button', { name: /ask learnhub/i }));
  fireEvent.click(screen.getByRole('button', { name: /chat history/i }));
  expect(await screen.findByText(/your previous conversations will appear here/i)).toBeInTheDocument();

  rerender(<LearnHubAssistant {...props} userId="student-a" />);
  fireEvent.click(screen.getByRole('button', { name: /ask learnhub/i }));
  fireEvent.click(screen.getByRole('button', { name: /chat history/i }));
  expect(await screen.findByRole('button', { name: 'Open conversation: First question' })).toBeInTheDocument();
});

test('deletes one conversation and clears all remaining chat history', async () => {
  askLearnHubAssistant.mockImplementation(async ({ question: text }) => ({
    answer: `Answer: ${text}`,
    sources: [],
  }));
  render(<LearnHubAssistant currentPage="home" userId="student-a" onOpenResource={jest.fn()} />);
  fireEvent.click(screen.getByRole('button', { name: /ask learnhub/i }));
  await askQuestion('First question');
  fireEvent.click(screen.getByRole('button', { name: /new conversation/i }));
  await askQuestion('Second question');
  fireEvent.click(screen.getByRole('button', { name: /chat history/i }));

  fireEvent.click(screen.getByRole('button', { name: 'Delete conversation: First question' }));
  expect(screen.queryByRole('button', { name: 'Open conversation: First question' })).not.toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Open conversation: Second question' })).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: /clear all/i }));
  expect(screen.queryByRole('button', { name: 'Open conversation: Second question' })).not.toBeInTheDocument();
  expect(screen.getByText(/your previous conversations will appear here/i)).toBeInTheDocument();
});
