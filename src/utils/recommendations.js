function normalize(value) {
  return String(value || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}

function words(value) {
  return new Set(normalize(value).split(/\s+/).filter((word) => word.length > 1));
}

function resourceId(resource) {
  return String(resource.id || resource.resource_id || resource.title || '');
}

function resourceText(resource) {
  return [
    resource.title,
    resource.subject,
    resource.topic,
    resource.tags,
    resource.description,
    resource.form,
  ].flat().filter(Boolean).join(' ');
}

function subjectValues(subjects) {
  const values = (Array.isArray(subjects) ? subjects : [subjects])
    .flatMap((subject) => (Array.isArray(subject) ? subject : String(subject || '').split(',')));
  return values
    .map((subject) => normalize(subject))
    .filter(Boolean);
}

export function recommendResources(resources, {
  subjects = [],
  school = '',
  department = '',
  form = '',
  searches = [],
  interactions = [],
  includePopularity = true,
  limit = 6,
} = {}) {
  const preferredSubjects = subjectValues(subjects);
  const preferredSchool = normalize(school);
  const preferredDepartment = normalize(department);
  const preferredForm = normalize(form);
  const recentSearches = searches.slice(0, 20);
  const viewedIds = new Set(interactions.map((interaction) => resourceId(interaction.resource || interaction)));
  const interactionSubjects = interactions.flatMap((interaction) => subjectValues([
    interaction.resource?.subject,
    interaction.resource?.topic,
  ]));
  const interactionWords = new Set(
    interactions.flatMap((interaction) => [...words(resourceText(interaction.resource || interaction))]),
  );
  const seen = new Set();
  const ranked = [];

  resources.forEach((resource, index) => {
    const id = resourceId(resource);
    if (!id || seen.has(id) || viewedIds.has(id)) return;
    seen.add(id);

    const normalizedSubject = normalize(resource.subject);
    const normalizedSchool = normalize(resource.school);
    const normalizedDepartment = normalize(resource.department || resource.subject);
    const normalizedForm = normalize(resource.form || resource.classForm);
    const text = normalize(resourceText(resource));
    const resourceWords = words(text);
    let score = 0;

    preferredSubjects.forEach((subject) => {
      if (!normalizedSubject) return;
      if (normalizedSubject === subject) score += 6;
      else if (normalizedSubject.includes(subject) || subject.includes(normalizedSubject)) score += 3;
    });
    if (preferredSchool && normalizedSchool === preferredSchool) score += 5;
    if (preferredDepartment && normalizedDepartment === preferredDepartment) score += 4;
    if (preferredForm && normalizedForm === preferredForm) score += 3;

    recentSearches.forEach((search, searchIndex) => {
      const query = typeof search === 'string' ? search : search.query;
      const queryWords = words(query);
      if (queryWords.size === 0) return;
      const searchWeight = Math.max(1, 3 - searchIndex * 0.1);
      const overlap = [...queryWords].filter((word) => resourceWords.has(word)).length;
      score += (overlap / queryWords.size) * searchWeight * 4;
    });

    const sharedInteractionSubjects = interactionSubjects.filter(
      (subject) => normalizedSubject && subject && (normalizedSubject === subject || normalizedSubject.includes(subject) || subject.includes(normalizedSubject)),
    ).length;
    score += Math.min(sharedInteractionSubjects, 3) * 2;
    const sharedInteractionWords = [...resourceWords].filter((word) => interactionWords.has(word)).length;
    score += Math.min(sharedInteractionWords, 5) * 0.5;
    if (includePopularity) {
      const popularity = Number(resource.popularity || resource.views || resource.downloads || 0);
      const rating = Number(resource.rating || 0);
      if (Number.isFinite(popularity)) score += Math.min(Math.max(popularity, 0), 1000) / 1000;
      if (Number.isFinite(rating)) score += Math.min(Math.max(rating, 0), 5) * 0.2;
    }

    if (score > 0) ranked.push({ ...resource, recommendationScore: score, _recommendationOrder: index });
  });

  return ranked
    .sort((left, right) => right.recommendationScore - left.recommendationScore || left._recommendationOrder - right._recommendationOrder)
    .slice(0, limit)
    .map(({ _recommendationOrder, ...resource }) => resource);
}
