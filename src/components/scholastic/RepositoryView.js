import {
  IconChevronRight,
  IconFilter,
  IconSearch,
  IconX,
} from "@tabler/icons-react";

export default function RepositoryView({
  visibleResources,
  query,
  onQueryChange,
  formFilter,
  onFormFilterChange,
  typeFilter,
  onTypeFilterChange,
  sortBy,
  onSortByChange,
  subjectFilter,
  onSubjectFilterChange,
  subjects,
  forms,
  types,
  onOpenResource,
  onResetFilters,
  onReportBook,
  collections = [],
  onAddToCollection,
}) {
  return (
    <section
      className="scholastic-view-container"
      aria-label="Resource repository view"
    >
      {/* Search & Filter Bar */}
      <div className="scholastic-filter-toolbar">
        <div className="scholastic-search-field">
          <IconSearch size={18} />
          <input
            type="search"
            value={query}
            onChange={(e) => onQueryChange(e.target.value)}
            placeholder="Search biology, plant physiology, quadratic equations, marking schemes..."
            aria-label="Search scholastic resources"
          />
          {query && (
            <button
              type="button"
              className="search-clear-btn"
              onClick={() => onQueryChange("")}
              aria-label="Clear search"
            >
              <IconX size={14} />
            </button>
          )}
          <span className="search-mode-tag">Search library</span>
        </div>

        <div className="scholastic-dropdown-group">
          <div className="filter-select-wrapper">
            <IconFilter size={15} />
            <select
              value={formFilter}
              onChange={(e) => onFormFilterChange(e.target.value)}
              aria-label="Filter by form"
            >
              <option>All forms</option>
              {forms.slice(1).map((form) => (
                <option key={form}>{form}</option>
              ))}
            </select>
          </div>

          <div className="filter-select-wrapper">
            <select
              value={typeFilter}
              onChange={(e) => onTypeFilterChange(e.target.value)}
              aria-label="Filter by resource type"
            >
              <option>All types</option>
              {types.slice(1).map((type) => (
                <option key={type}>{type}</option>
              ))}
            </select>
          </div>

          <div className="filter-select-wrapper sort-select">
            <select
              value={sortBy}
              onChange={(e) => onSortByChange(e.target.value)}
              aria-label="Sort resources"
            >
              <option value="relevance">Sort: Relevance</option>
              <option value="title">Sort: Title (A-Z)</option>
              <option value="year">Sort: Year (Newest)</option>
              <option value="size">Sort: File Size (Smallest)</option>
            </select>
          </div>
        </div>
      </div>

      {/* Quick Subject Chips */}
      <div
        className="scholastic-subject-chips"
        role="group"
        aria-label="Subject quick filter"
      >
        {subjects.map((sub) => (
          <button
            key={sub}
            type="button"
            className={`subject-chip-btn ${subjectFilter === sub ? "active" : ""}`}
            onClick={() => onSubjectFilterChange(sub)}
          >
            {sub}
          </button>
        ))}
      </div>

      {/* Results Header */}
      <div className="scholastic-results-header">
        <div>
          <h2>
            {query
              ? `Search Results (${visibleResources.length})`
              : "Resource Repository"}
          </h2>
          <p>{visibleResources.length} resources available in your library.</p>
        </div>
        <div className="results-actions">
          <button
            type="button"
            className="text-action-btn"
            onClick={onResetFilters}
          >
            Reset filters
          </button>
        </div>
      </div>

      {/* Resource Card Grid with Thumbnails */}
      <div className="scholastic-cards-grid">
        {visibleResources.length === 0 && (
          <p className="notifications-empty">
            No resources have been uploaded yet.
          </p>
        )}
        {visibleResources.map((res) => {
          return (
            <article className="scholastic-card" key={res.id}>
              {/* Media Thumbnail Container */}
              <div
                className="scholastic-card-thumbnail"
                onClick={() => onOpenResource(res)}
              >
                {res.image && (
                  <img
                    src={res.image}
                    alt={res.title}
                    className="scholastic-cover-img"
                    loading="lazy"
                  />
                )}
                <div className="card-thumbnail-gradient" />
                <div className="card-thumbnail-overlay">
                  <span
                    className={`card-type-pill ${res.subject.toLowerCase().replace(/\s+/g, "-")}`}
                  >
                    {res.type}
                  </span>
                  <span className="card-size-pill">{res.size} MB</span>
                </div>
              </div>

              <div className="scholastic-card-body">
                <div className="card-meta-row">
                  <span className="card-subject-tag">
                    {res.subject} · {res.form}
                  </span>
                  {res.rating && (
                    <span className="card-rating-tag">★ {res.rating}</span>
                  )}
                </div>

                <h3 className="card-title" onClick={() => onOpenResource(res)}>
                  {res.title}
                </h3>
                <p className="card-author">
                  {[res.author, res.year].filter(Boolean).join(" · ")}
                </p>
                <p className="card-description">{res.description}</p>

                <div className="scholastic-card-footer">
                  {res.resourceType === 'book' || res.type === 'book' ? <button type="button" className="card-open-btn" onClick={() => onReportBook(res)}>Report</button> : null}
                  {collections.length > 0 && <select aria-label={`Add ${res.title} to collection`} defaultValue="" onChange={(event) => { if (event.target.value) onAddToCollection(event.target.value, res); event.target.value = ''; }}><option value="">Add to collection</option>{collections.map((collection) => <option key={collection.id} value={collection.id}>{collection.name}</option>)}</select>}

                  <button
                    type="button"
                    className="card-open-btn"
                    onClick={() => onOpenResource(res)}
                  >
                    <span>Open</span>
                    <IconChevronRight size={14} />
                  </button>
                </div>
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
}
