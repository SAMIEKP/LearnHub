import { fireEvent, render, screen } from '@testing-library/react';
import ResourceSearch from './ResourceSearch';

const homeResources = [
  {
    id: 'biology-notes',
    title: 'Biology Form 3 Notes',
    description: 'Cell structure and photosynthesis revision material',
    subject: 'Biology',
    topic: 'Cells',
    resourceType: 'book',
  },
  {
    id: 'biology-paper',
    title: 'Biology Practice Paper',
    description: 'Questions on cells and genetics',
    subject: 'Biology',
    topic: 'Genetics',
    resourceType: 'paper',
  },
  {
    id: 'math-notes',
    title: 'Mathematics Form 2 Notes',
    description: 'Algebra and geometry study material',
    subject: 'Mathematics',
    topic: 'Algebra',
    resourceType: 'book',
  },
];

test('suggests terms from Home resources and searches the selected suggestion', () => {
  const onOpenResource = jest.fn();
  const onSearchCompleted = jest.fn();
  render(
    <ResourceSearch
      resources={homeResources}
      onOpenResource={onOpenResource}
      onSearchCompleted={onSearchCompleted}
    />,
  );

  fireEvent.change(screen.getByRole('searchbox', { name: /search books/i }), {
    target: { value: 'biol' },
  });
  fireEvent.click(screen.getByRole('option', { name: 'biology' }));

  expect(screen.getByText('2 Home resources for “biology”')).toBeInTheDocument();
  expect(screen.getByRole('button', { name: /biology form 3 notes/i })).toBeInTheDocument();
  expect(screen.getByRole('button', { name: /biology practice paper/i })).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: /mathematics form 2 notes/i })).not.toBeInTheDocument();
  expect(onSearchCompleted).toHaveBeenCalledWith('biology', expect.arrayContaining([
    expect.objectContaining({ id: 'biology-notes' }),
  ]), 'all');

  fireEvent.click(screen.getByRole('button', { name: /biology form 3 notes/i }));
  expect(onOpenResource).toHaveBeenCalledWith(expect.objectContaining({
    resource_id: 'biology-notes',
    title: 'Biology Form 3 Notes',
    resource_type: 'book',
  }));
});

test('searches only the provided Home resources and reports unmatched queries', () => {
  render(<ResourceSearch resources={homeResources.slice(0, 1)} />);

  fireEvent.change(screen.getByRole('searchbox', { name: /search books/i }), {
    target: { value: 'algebra' },
  });
  fireEvent.click(screen.getByRole('button', { name: /search home resources/i }));

  expect(screen.getByText('No Home resources found for “algebra”.')).toBeInTheDocument();
});

test('selects an autocomplete suggestion with the keyboard', () => {
  render(<ResourceSearch resources={homeResources} />);
  const input = screen.getByRole('searchbox', { name: /search books/i });

  fireEvent.change(input, { target: { value: 'biol' } });
  fireEvent.keyDown(input, { key: 'ArrowDown' });
  fireEvent.keyDown(input, { key: 'Enter' });

  expect(screen.getByText(/3\s*Home resources/)).toHaveTextContent('Biology Form 3 Notes');
  expect(screen.getByRole('button', { name: /biology form 3 notes/i })).toBeInTheDocument();
});

test('does not allow empty search submissions', () => {
  render(<ResourceSearch resources={homeResources} />);

  expect(screen.getByRole('button', { name: /search home resources/i })).toBeDisabled();
});

test('passes the selected category with submitted search results', () => {
  const onSearchCompleted = jest.fn();
  render(<ResourceSearch resources={homeResources} onSearchCompleted={onSearchCompleted} />);

  fireEvent.change(screen.getByLabelText('Choose a category'), { target: { value: 'math' } });
  fireEvent.change(screen.getByRole('searchbox', { name: /search books/i }), {
    target: { value: 'notes' },
  });
  fireEvent.click(screen.getByRole('button', { name: /search home resources/i }));

  expect(onSearchCompleted).toHaveBeenCalledWith(
    'notes',
    expect.arrayContaining([expect.objectContaining({ id: 'math-notes' })]),
    'math',
  );
  expect(onSearchCompleted.mock.calls[0][1]).toHaveLength(1);
});
