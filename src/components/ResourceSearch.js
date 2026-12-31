import { useState } from 'react';
import { IconSearch } from '@tabler/icons-react';
import { filterResourcesByCategory, getResourceSuggestions, searchPostedResources } from '../utils/resourceSearch';

function resourceMeta(resource) {
  return [resource.subject, resource.form, resource.topic || (!resource.subject && resource.meta)]
    .filter(Boolean)
    .join(' · ');
}

export default function ResourceSearch({ compact = false, resources = [], onOpenResource, onInputFocus, onSearchCompleted }) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState([]);
  const [submittedQuery, setSubmittedQuery] = useState('');
  const [isSuggestionsOpen, setIsSuggestionsOpen] = useState(false);
  const [activeSuggestionIndex, setActiveSuggestionIndex] = useState(-1);
  const [category, setCategory] = useState('all');
  const categoryResources = filterResourcesByCategory(resources, category);
  const suggestions = isSuggestionsOpen ? getResourceSuggestions(categoryResources, query) : [];

  const runSearch = (searchQuery, searchCategory = category) => {
    const normalizedQuery = searchQuery.trim();
    if (!normalizedQuery) return;
    setQuery(normalizedQuery);
    setIsSuggestionsOpen(false);
    setActiveSuggestionIndex(-1);
    setSubmittedQuery(normalizedQuery);
    const matches = searchPostedResources(
      filterResourcesByCategory(resources, searchCategory),
      normalizedQuery,
    );
    setResults(matches);
    onSearchCompleted?.(normalizedQuery, matches, searchCategory);
  };

  const handleSubmit = (event) => {
    event.preventDefault();
    runSearch(query);
  };

  const handleQueryChange = (event) => {
    setQuery(event.target.value);
    setIsSuggestionsOpen(Boolean(event.target.value.trim()));
    setActiveSuggestionIndex(-1);
    setSubmittedQuery('');
    setResults([]);
  };

  const handleSuggestionKeyDown = (event) => {
    if (!suggestions.length) return;
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      setActiveSuggestionIndex((index) => (index + 1) % suggestions.length);
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      setActiveSuggestionIndex((index) => (index <= 0 ? suggestions.length - 1 : index - 1));
    } else if (event.key === 'Enter' && activeSuggestionIndex >= 0) {
      event.preventDefault();
      runSearch(suggestions[activeSuggestionIndex]);
    } else if (event.key === 'Escape') {
      setIsSuggestionsOpen(false);
      setActiveSuggestionIndex(-1);
    }
  };

  return (
    <div className="resource-search-container">
      <form className="book-search" role="search" onSubmit={handleSubmit}>
        <label htmlFor="category" className="visually-hidden">Choose a category</label>
        <select
          id="category"
          value={category}
          onChange={(event) => {
            const nextCategory = event.target.value;
            setCategory(nextCategory);
            setActiveSuggestionIndex(-1);
            if (submittedQuery) runSearch(query, nextCategory);
          }}
        >
          <option value="all">All Categories</option>
          <option value="sciences">Sciences &amp; STEM</option>
          <option value="math">Mathematics</option>
          <option value="languages">Languages &amp; Literature</option>
          <option value="social">Social Studies</option>
          <option value="business">Business &amp; Commerce</option>
        </select>
        <span className="search-divider" aria-hidden="true" />
        <label htmlFor="book-search-input" className="visually-hidden">Search books</label>
        <input
          id="book-search-input"
          type="search"
          role="combobox"
          value={query}
          onChange={handleQueryChange}
          onFocus={(event) => {
            onInputFocus?.(event);
            setIsSuggestionsOpen(Boolean(query.trim()));
          }}
          onKeyDown={handleSuggestionKeyDown}
          placeholder="Find books, past papers, notes..."
          aria-autocomplete="list"
          aria-expanded={suggestions.length > 0}
          aria-controls="home-resource-search-suggestions"
        />
        <button
          type="submit"
          className="search-submit-btn"
          aria-label="Search Home resources"
          title="Search"
          disabled={!query.trim()}
        >
          {compact ? <IconSearch size={16} stroke={2} /> : 'Search'}
        </button>
      </form>
      {suggestions.length > 0 && (
        <section className="resource-search-results resource-search-suggestions" aria-label="Search suggestions">
          <ul id="home-resource-search-suggestions" role="listbox">
            {suggestions.map((suggestion, index) => (
              <li key={suggestion} role="presentation">
                <button
                  type="button"
                  role="option"
                  aria-selected={activeSuggestionIndex === index}
                  className={activeSuggestionIndex === index ? 'is-active' : ''}
                  onMouseEnter={() => setActiveSuggestionIndex(index)}
                  onClick={() => runSearch(suggestion)}
                >
                  <IconSearch size={15} stroke={2} aria-hidden="true" />
                  <strong>{suggestion}</strong>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
      {submittedQuery && (
        <section className="resource-search-results" aria-label="Resource search results" aria-live="polite">
          {results.length ? (
            <>
              <p className="resource-search-summary">{results.length} Home resource{results.length === 1 ? '' : 's'} for “{submittedQuery}”</p>
              <ul>
                {results.map((resource) => (
                  <li key={resource.id || resource.title}>
                    <button
                      type="button"
                      onClick={() => onOpenResource({
                        resource_id: resource.id,
                        title: resource.title,
                        subject: resource.subject,
                        topic: resource.topic,
                        resource_type: resource.resourceType || resource.type,
                      })}
                    >
                      <strong>{resource.title}</strong>
                      {resourceMeta(resource) && <span>{resourceMeta(resource)}</span>}
                    </button>
                  </li>
                ))}
              </ul>
            </>
          ) : (
            <p>No Home resources found for “{submittedQuery}”.</p>
          )}
        </section>
      )}
    </div>
  );
}
