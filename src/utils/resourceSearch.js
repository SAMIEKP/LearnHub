const STOP_WORDS = new Set([
  'a', 'an', 'and', 'are', 'as', 'at', 'be', 'by', 'for', 'from', 'in',
  'is', 'it', 'of', 'on', 'or', 'that', 'the', 'this', 'to', 'with',
]);

const COMMON_SEARCH_SUGGESTIONS = [
  'biology', 'chemistry', 'physics', 'mathematics', 'algebra', 'geometry',
  'cells', 'genetics', 'photosynthesis', 'english', 'history', 'geography',
  'past papers', 'study notes', 'form 1', 'form 2', 'form 3', 'form 4',
];

function tokenize(value) {
  return String(value || '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((term) => term && !STOP_WORDS.has(term));
}

function singularize(term) {
  if (term.length > 5 && term.endsWith('ies')) return `${term.slice(0, -3)}y`;
  if (term.length > 4 && term.endsWith('es')) return term.slice(0, -2);
  if (term.length > 3 && term.endsWith('s') && !term.endsWith('ss')) return term.slice(0, -1);
  return term;
}

function editDistance(left, right) {
  const row = Array.from({ length: right.length + 1 }, (_, index) => index);
  for (let i = 1; i <= left.length; i += 1) {
    let diagonal = row[0];
    row[0] = i;
    for (let j = 1; j <= right.length; j += 1) {
      const above = row[j];
      row[j] = Math.min(row[j] + 1, row[j - 1] + 1, diagonal + (left[i - 1] === right[j - 1] ? 0 : 1));
      diagonal = above;
    }
  }
  return row[right.length];
}

function resourceText(resource) {
  return [
    resource.title,
    resource.description,
    resource.subject,
    resource.topic,
    resource.tags,
    resource.form,
    resource.meta,
    resource.author,
    resource.fileName,
    resource.fileType,
    resource.format,
    resource.extracted_text,
  ].flat().filter(Boolean).join(' ');
}

const CATEGORY_KEYWORDS = {
  sciences: ['science', 'stem', 'biology', 'chemistry', 'physics', 'computer studies', 'computing', 'agriculture', 'environmental science'],
  math: ['math', 'algebra', 'geometry', 'arithmetic', 'statistics', 'calculus'],
  languages: ['english', 'chichewa', 'language', 'literature', 'grammar', 'writing', 'reading'],
  social: ['social studies', 'geography', 'history', 'civics', 'civic education', 'government'],
  business: ['business', 'commerce', 'economics', 'accounting', 'entrepreneurship', 'bookkeeping'],
};

export function filterResourcesByCategory(resources, category) {
  const keywords = CATEGORY_KEYWORDS[category];
  if (!keywords) return resources;
  return resources.filter((resource) => {
    const categoryText = [
      resource.subject,
      resource.topic,
      resource.tags,
      resource.department,
      resource.meta,
      resource.title,
      resource.description,
    ].flat().filter(Boolean).join(' ').toLowerCase();
    return keywords.some((keyword) => categoryText.includes(keyword));
  });
}

function createVector(terms, documentCount, termDocumentFrequencies) {
  const frequencies = new Map();
  terms.forEach((term) => frequencies.set(term, (frequencies.get(term) || 0) + 1));
  const vector = new Map();
  frequencies.forEach((frequency, term) => {
    const inverseDocumentFrequency = Math.log((documentCount + 1) / ((termDocumentFrequencies.get(term) || 0) + 1)) + 1;
    vector.set(term, (1 + Math.log(frequency)) * inverseDocumentFrequency);
  });
  return vector;
}

function cosineSimilarity(left, right) {
  let dotProduct = 0;
  let leftMagnitude = 0;
  let rightMagnitude = 0;
  left.forEach((weight, term) => {
    leftMagnitude += weight * weight;
    dotProduct += weight * (right.get(term) || 0);
  });
  right.forEach((weight) => { rightMagnitude += weight * weight; });
  if (!leftMagnitude || !rightMagnitude) return 0;
  return dotProduct / (Math.sqrt(leftMagnitude) * Math.sqrt(rightMagnitude));
}

export function getResourceSuggestions(resources, query, limit = 6) {
  const words = tokenize(query);
  const prefix = words[words.length - 1];
  if (!prefix) return [];

  const wordsInResources = new Set(resources.flatMap((resource) => tokenize(resourceText(resource))));
  const wordSuggestions = [...wordsInResources]
    .filter((word) => word.startsWith(prefix) && word !== prefix)
    .sort((left, right) => left.localeCompare(right))
    .slice(0, limit)
    .map((word) => {
      const previousWords = words.slice(0, -1);
      return [...previousWords, word].join(' ');
    });

  const spellingSuggestions = wordSuggestions.length ? [] : [...wordsInResources]
    .filter((word) => word !== prefix && Math.abs(word.length - prefix.length) <= 2
      && editDistance(prefix, word) <= (prefix.length >= 7 ? 2 : 1))
    .sort((left, right) => editDistance(prefix, left) - editDistance(prefix, right) || left.localeCompare(right))
    .slice(0, limit)
    .map((word) => [...words.slice(0, -1), word].join(' '));

  const fallbackSuggestions = wordSuggestions.length
    ? []
    : COMMON_SEARCH_SUGGESTIONS
      .filter((suggestion) => suggestion.startsWith(prefix) && suggestion !== prefix)
      .slice(0, limit)
      .map((suggestion) => [...words.slice(0, -1), suggestion].join(' '));

  const titleSuggestions = resources
    .map((resource) => resource.title?.trim())
    .filter((title) => title && (
      title.toLowerCase().includes(query.trim().toLowerCase())
      || spellingSuggestions.some((suggestion) => title.toLowerCase().includes(suggestion.toLowerCase()))
    ))
    .slice(0, limit);

  return [...new Set([...titleSuggestions, ...wordSuggestions, ...spellingSuggestions, ...fallbackSuggestions])].slice(0, limit);
}

export function searchPostedResources(resources, query) {
  const queryTerms = tokenize(query);
  if (!queryTerms.length || !resources.length) return [];

  const resourceTerms = resources.map((resource) => tokenize(resourceText(resource)));
  const corpusTerms = [...new Set(resourceTerms.flat())];
  const expandedTerms = queryTerms.map((term) => {
    const variants = new Set([term, singularize(term)]);
    corpusTerms.forEach((candidate) => {
      const stem = singularize(candidate);
      if (candidate.includes(term) || term.includes(candidate) || stem === singularize(term)) variants.add(candidate);
      else if (term.length >= 4 && Math.abs(term.length - candidate.length) <= 2
        && editDistance(term, candidate) <= (term.length >= 7 ? 2 : 1)) variants.add(candidate);
    });
    return variants;
  });
  const termDocumentFrequencies = new Map();
  resourceTerms.forEach((terms) => {
    new Set(terms).forEach((term) => {
      termDocumentFrequencies.set(term, (termDocumentFrequencies.get(term) || 0) + 1);
    });
  });

  const queryVector = createVector([...new Set(expandedTerms.flatMap((terms) => [...terms]))], resources.length, termDocumentFrequencies);
  return resources
    .map((resource, index) => {
      const resourceVector = createVector(resourceTerms[index], resources.length, termDocumentFrequencies);
      const exactHits = expandedTerms.reduce((count, variants) => count + (resourceTerms[index].some((term) => variants.has(term)) ? 1 : 0), 0);
      const score = cosineSimilarity(queryVector, resourceVector) + exactHits / (queryTerms.length * 10);
      return { resource, score, index };
    })
    .filter((result) => result.score > 0)
    .sort((left, right) => right.score - left.score || left.index - right.index)
    .map(({ resource }) => resource);
}
