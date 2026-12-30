import { getResourceSuggestions, searchPostedResources } from './resourceSearch';

const resources = [
  {
    id: 'biology-cells',
    title: 'Biology Notes',
    description: 'Cell structure and cell division',
    subject: 'Biology',
    topic: 'Cells',
  },
  {
    id: 'biology-genetics',
    title: 'Biology Genetics Guide',
    description: 'Inheritance and genes',
    subject: 'Biology',
    topic: 'Genetics',
  },
  {
    id: 'math-algebra',
    title: 'Algebra Workbook',
    description: 'Equations and functions',
    subject: 'Mathematics',
    topic: 'Algebra',
  },
];

test('ranks Home resources by TF-IDF similarity across their searchable content', () => {
  const results = searchPostedResources(resources, 'cell biology');

  expect(results.map((resource) => resource.id)).toEqual(['biology-cells', 'biology-genetics']);
});

test('returns no matches for a query with no terms in the Home resource corpus', () => {
  expect(searchPostedResources(resources, 'astronomy')).toEqual([]);
});

test('suggests only words or titles present in the supplied Home resources', () => {
  expect(getResourceSuggestions(resources, 'gene')).toEqual(expect.arrayContaining([
    'genetics',
    'Biology Genetics Guide',
  ]));
  expect(getResourceSuggestions(resources, 'biol')).toContain('Biology Notes');
  expect(getResourceSuggestions(resources, 'astro')).toEqual([]);
});
