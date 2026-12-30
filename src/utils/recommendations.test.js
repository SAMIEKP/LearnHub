import { recommendResources } from './recommendations';

const resources = [
  { id: 'biology', title: 'Cell Biology', subject: 'Biology', school: 'North School', description: 'cell structure' },
  { id: 'biology-related', title: 'Cell Membranes', subject: 'Biology', school: 'East School' },
  { id: 'school', title: 'Algebra', subject: 'Mathematics', school: 'Central School' },
  { id: 'unrelated', title: 'World History', subject: 'History', school: 'South School' },
];

test('ranks resources by selected subjects and school', () => {
  const recommendations = recommendResources(resources, {
    subjects: ['Biology'],
    school: 'Central School',
  });

  expect(recommendations[0].id).toBe('biology');
  expect(recommendations.map((resource) => resource.id)).toContain('school');
  expect(recommendations.map((resource) => resource.id)).not.toContain('unrelated');
});

test('ranks content matching successful search terms', () => {
  const recommendations = recommendResources(resources, {
    searches: [{ query: 'cell structure' }],
  });

  expect(recommendations[0].id).toBe('biology');
  expect(recommendations[0].recommendationScore).toBeGreaterThan(0);
});

test('uses opened content as a signal and excludes already-interacted resources', () => {
  const recommendations = recommendResources(resources, {
    interactions: [{
      type: 'opened',
      resource: { id: 'biology', subject: 'Biology', title: 'Cell Biology', description: 'cell structure' },
    }],
  });

  expect(recommendations.map((resource) => resource.id)).toEqual(['biology-related']);
});

test('uses department, class, and popularity only when those sources are enabled', () => {
  const sourceResources = [
    { id: 'science-form-2', title: 'Science notes', department: 'Science', form: 'Form 2' },
    { id: 'history-form-4', title: 'History notes', department: 'History', form: 'Form 4' },
    { id: 'popular-only', title: 'Popular resource', popularity: 1000 },
  ];

  const personalized = recommendResources(sourceResources, {
    department: 'Science',
    form: 'Form 2',
    includePopularity: false,
  });
  expect(personalized.map((resource) => resource.id)).toEqual(['science-form-2']);

  const popularityOnly = recommendResources(sourceResources, { includePopularity: true });
  expect(popularityOnly.map((resource) => resource.id)).toEqual(['popular-only']);
  expect(recommendResources(sourceResources, { includePopularity: false })).toEqual([]);
});

test('does not treat resources with missing subjects as matches for subject preferences', () => {
  const suggestions = recommendResources([
    { id: 'missing-subject', title: 'Uncategorized resource' },
    { id: 'biology', title: 'Biology notes', subject: 'Biology' },
  ], {
    subjects: ['Biology'],
    includePopularity: false,
  });

  expect(suggestions.map((resource) => resource.id)).toEqual(['biology']);
});

test('does not treat missing resource subjects as matching interaction subjects', () => {
  const suggestions = recommendResources([
    { id: 'uncategorized', title: 'Generic resource' },
    { id: 'biology', title: 'Biology guide', subject: 'Biology' },
  ], {
    interactions: [{
      type: 'saved',
      resource: { id: 'previous-biology', subject: 'Biology', title: 'Biology notes' },
    }],
    includePopularity: false,
  });

  expect(suggestions.map((resource) => resource.id)).toEqual(['biology']);
});
