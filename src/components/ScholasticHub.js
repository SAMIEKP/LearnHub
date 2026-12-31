import { useEffect, useMemo, useState } from "react";
import {
  IconBook2,
  IconChevronRight,
  IconFileText,
  IconShieldCheck,
  IconTarget,
  IconTrendingUp,
  IconUsers,
} from "@tabler/icons-react";
import { useAppStore } from "../store/useAppStore";
import { hasRole } from "../utils/roles";
import {
  readIdListFromStorage,
  writeStoredValue,
} from "../utils/storage";
import { rankResource } from "./scholastic/rankResource";
import { searchResources } from "../api/client";
import RepositoryView from "./scholastic/RepositoryView";
import ProgressView from "./scholastic/ProgressView";
import ReviewView from "./scholastic/ReviewView";
import DocsView from "./scholastic/DocsView";
import CollectionsView from "./scholastic/CollectionsView";
import {
  listResourceReviewQueue,
  normalizeReviewItem,
  updateResourceReview,
  reportBook,
  listMyCollections,
  setCollectionResource,
} from "../api/resources";

const initialMilestones = [];
const initialReviewQueue = [];

function studyDateKey(value) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

/**
 * A learning resource as rendered by the Scholastic Hub child views.
 * @typedef {Object} HubResource
 * @property {string|number} id - Unique resource identifier.
 * @property {string} [title] - Display title.
 * @property {string} [subject] - Subject name; defaults to "General".
 * @property {string} [form] - Form/class level, empty when unassigned.
 * @property {string} [type] - Raw resource type (e.g. "paper", "notes").
 * @property {string} [resourceType] - Normalized resource type label.
 * @property {string} [fileSize] - Human-readable size string parsed to a number.
 * @property {string} [description] - Short summary shown in list rows.
 * @property {string} [fileUrl] - Download URL for the stored file.
 * @property {string} [image] - Thumbnail/attribution image URL.
 */

/**
 * A progress-tracking study goal shown in ProgressView.
 * @typedef {Object} HubMilestone
 * @property {string} id - Unique milestone identifier.
 * @property {string} title - Milestone description.
 * @property {string} subject - Subject the milestone belongs to.
 * @property {boolean} completed - Whether the milestone is marked done.
 */

/**
 * A submitted resource awaiting an admin review decision.
 * @typedef {Object} HubReviewItem
 * @property {string|number} id - Unique resource identifier.
 * @property {string} type - Normalized resource type label.
 * @property {string} author - Contributor display name.
 * @property {string} date - Submission date string.
 * @property {string} size - File size string, empty when unknown.
 * @property {string} image - Thumbnail URL, empty when none.
 * @property {string} comments - Reviewer notes or a default placeholder.
 * @property {("Verified"|"Rejected"|"Pending review")} status - Review decision.
 */

/**
 * Central Scholastic Hub container that renders the repository, progress,
 * personal collections, review queue, and guide views.
 *
 * @param {Object} props - Component props.
 * @param {React.ComponentType} [props.HeaderActions] - Optional header slot.
 * @param {(message: string) => void} [props.onAction] - Reports user actions as a toast message.
 * @param {(view: string) => void} [props.onNavigate] - Navigate to another hub area.
 * @param {(resource: HubResource) => void} [props.onOpenResource] - Open a resource detail view.
 * @param {HubResource[]} [props.resources] - Resources available in the repository.
 * @param {("repository"|"progress"|"review"|"docs"|"collections")} [props.initialView] - View to start on.
 * @param {boolean} [props.showOverview] - Whether the overview header is shown.
 * @returns {React.ReactElement} The rendered hub shell.
 */
export default function ScholasticHub({
  HeaderActions,
  onAction = () => {},
  onNavigate,
  onOpenResource,
  resources = [],
  initialView = "repository",
  showOverview = true,
}) {
  const signedInUser = useAppStore((state) => state.user);
  const studySessionsStorageKey = `learnhub-scholastic-study-sessions-${signedInUser?.id || "guest"}`;
  const milestonesStorageKey = `learnhub-scholastic-milestones-${signedInUser?.id || "guest"}`;
  const canReviewQueue = hasRole(signedInUser, "Admin");
  const [activeView, setActiveView] = useState(
    initialView === "review" && !canReviewQueue ? "repository" : initialView,
  );
  const [query, setQuery] = useState("");
  const [indexedSearch, setIndexedSearch] = useState(null);
  const [subjectFilter, setSubjectFilter] = useState("All subjects");
  const [formFilter, setFormFilter] = useState("All forms");
  const [typeFilter, setTypeFilter] = useState("All types");
  const [sortBy, setSortBy] = useState("relevance");
  const [collections, setCollections] = useState([]);
  const signedInUserId = signedInUser?.id;
  useEffect(() => { if (!signedInUserId) return; listMyCollections().then(setCollections).catch(() => {}); }, [signedInUserId]);

  useEffect(() => {
    const searchQuery = query.trim();
    if (!searchQuery) {
      setIndexedSearch(null);
      return undefined;
    }

    let isCurrentSearch = true;
    setIndexedSearch(null);
    const timeoutId = window.setTimeout(() => {
      searchResources(searchQuery)
        .then((response) => {
          if (isCurrentSearch) {
            setIndexedSearch({
              query: searchQuery.toLowerCase(),
              ids: (response.results || []).map((result) => String(result.id)),
            });
          }
        })
        .catch(() => {
          if (isCurrentSearch) setIndexedSearch(null);
        });
    }, 250);

    return () => {
      isCurrentSearch = false;
      window.clearTimeout(timeoutId);
    };
  }, [query]);
  const repositoryResources = useMemo(
    () =>
      resources.map((resource) => {
        const parsedSize = Number.parseFloat(resource.fileSize);
        return {
          ...resource,
          subject: resource.subject || "General",
          form: resource.form || "",
          type: resource.type === "paper" ? "Past Paper" : resource.type,
          resourceType: resource.resourceType || resource.type,
          size: Number.isFinite(parsedSize) ? parsedSize : 0,
          description: resource.description || "",
        };
      }),
    [resources],
  );

  // Milestones / Progress state
  const [milestones, setMilestones] = useState(() =>
    readIdListFromStorage(
      milestonesStorageKey,
      initialMilestones,
    ).filter((item) => !/^m[1-4]$/.test(item.id)),
  );
  const [studySessions, setStudySessions] = useState(() =>
    readIdListFromStorage(studySessionsStorageKey),
  );

  useEffect(() => {
    setStudySessions(readIdListFromStorage(studySessionsStorageKey));
  }, [studySessionsStorageKey]);

  useEffect(() => {
    setMilestones(readIdListFromStorage(milestonesStorageKey).filter((item) => !/^m[1-4]$/.test(item.id)));
  }, [milestonesStorageKey]);

  const logStudySession = () => {
    const session = {
      id: `study-${Date.now()}`,
      createdAt: new Date().toISOString(),
    };
    setStudySessions((currentSessions) => {
      const nextSessions = [session, ...currentSessions];
      writeStoredValue(studySessionsStorageKey, nextSessions);
      return nextSessions;
    });
    onAction("Study session logged.");
  };

  const studyDateSet = new Set(
    studySessions.map((session) => studyDateKey(session.createdAt)),
  );
  let studyStreak = 0;
  const streakDate = new Date();
  if (!studyDateSet.has(studyDateKey(streakDate)))
    streakDate.setDate(streakDate.getDate() - 1);
  while (studyDateSet.has(studyDateKey(streakDate))) {
    studyStreak += 1;
    streakDate.setDate(streakDate.getDate() - 1);
  }

  // Review queue state
  const [reviewQueue, setReviewQueue] = useState(initialReviewQueue);
  const [reviewError, setReviewError] = useState("");
  const [reviewBusyId, setReviewBusyId] = useState("");
  const [reviewLoading, setReviewLoading] = useState(false);

  const [reviewFilter, setReviewFilter] = useState("all");
  const [isAddingMilestone, setIsAddingMilestone] = useState(false);
  const [newMilestoneTitle, setNewMilestoneTitle] = useState("");
  const [newMilestoneSubject, setNewMilestoneSubject] = useState("");

  useEffect(() => {
    if (initialView === "review" && !canReviewQueue) return;
    if (initialView) {
      setActiveView(initialView);
    }
  }, [initialView, canReviewQueue]);

  useEffect(() => {
    if (!canReviewQueue || activeView !== "review") return undefined;
    let active = true;
    setReviewLoading(true);
    setReviewError("");
    listResourceReviewQueue()
      .then((items) => {
        if (!active) return;
        try {
          setReviewQueue(
            (Array.isArray(items) ? items : []).map(normalizeReviewItem),
          );
        } catch (error) {
          setReviewError(error.message || "Unable to load the review queue.");
        }
      })
      .catch((error) => {
        if (active)
          setReviewError(error.message || "Unable to load the review queue.");
      })
      .finally(() => {
        if (active) setReviewLoading(false);
      });
    return () => {
      active = false;
    };
  }, [canReviewQueue, activeView]);

  // Toggle milestone completion
  const toggleMilestone = (id) => {
    const next = milestones.map((m) => {
      if (m.id === id) {
        const completed = !m.completed;
        return {
          ...m,
          completed,
          progress: completed ? 100 : 0,
        };
      }
      return m;
    });
    setMilestones(next);
    writeStoredValue(milestonesStorageKey, next);
  };

  // Add custom milestone
  const addMilestone = (e) => {
    e.preventDefault();
    if (!newMilestoneTitle.trim()) return;
    const newItem = {
      id: `m-${Date.now()}`,
      title: newMilestoneTitle.trim(),
      subject: newMilestoneSubject || "General",
      progress: 0,
      completed: false,
      due: "No deadline",
      estimatedHours: "No time estimate",
    };
    const next = [newItem, ...milestones];
    setMilestones(next);
    writeStoredValue(milestonesStorageKey, next);
    setNewMilestoneTitle("");
    setIsAddingMilestone(false);
    onAction("New study milestone added.");
  };

  // Moderation Review Actions
  const handleReviewStatus = async (id, newStatus, title) => {
    setReviewBusyId(id);
    setReviewError("");
    try {
      const status =
        newStatus === "Verified"
          ? "verified"
          : newStatus === "Rejected"
            ? "rejected"
            : "pending";
      const updated = await updateResourceReview(id, status);
      setReviewQueue((items) =>
        items.map((item) =>
          item.id === id ? { ...item, ...updated, status: newStatus } : item,
        ),
      );
      onAction(`“${title}” marked as ${newStatus.toLowerCase()}.`);
    } catch (error) {
      setReviewError(error.message || "Unable to update this submission.");
    } finally {
      setReviewBusyId("");
    }
  };

  // Open resource
  const handleOpenResource = (res) => {
    if (onOpenResource) {
      onOpenResource({
        id: res.id,
        title: res.title,
        resourceType: res.resourceType || res.type,
        author: res.author,
        form: res.form || "",
        meta: [res.subject, res.form].filter(Boolean).join(" · "),
        image: res.image || "",
        year: res.year,
        fileSize: res.fileSize || `${res.size} MB`,
        rating: res.rating,
        fileName: res.fileName,
        fileType: res.fileType,
        fileUrl: res.fileUrl,
        duration: res.duration,
      });
    } else {
      onAction(`Opening “${res.title}” in reader.`);
    }
  };

  // Filtered resources
  const visibleResources = useMemo(() => {
    const indexedIds = indexedSearch?.query === query.trim().toLowerCase()
      ? indexedSearch.ids
      : [];
    const indexedRanks = new Map(indexedIds.map((id, index) => [id, indexedIds.length - index]));
    let list = repositoryResources
      .filter(
        (item) =>
          subjectFilter === "All subjects" || item.subject === subjectFilter,
      )
      .filter((item) => formFilter === "All forms" || item.form === formFilter)
      .filter((item) => typeFilter === "All types" || item.type === typeFilter)
      .map((item) => {
        const metadataScore = rankResource(item, query);
        const indexedScore = indexedRanks.get(String(item.id)) || 0;
        return { ...item, score: Math.max(metadataScore, indexedScore ? 100 + indexedScore : 0) };
      })
      .filter((item) => !query || item.score > 0);

    if (sortBy === "title") {
      list.sort((a, b) => a.title.localeCompare(b.title));
    } else if (sortBy === "year") {
      list.sort((a, b) => b.year - a.year);
    } else if (sortBy === "size") {
      list.sort((a, b) => a.size - b.size);
    } else {
      list.sort((a, b) => b.score - a.score);
    }
    return list;
  }, [
    repositoryResources,
    query,
    indexedSearch,
    subjectFilter,
    formFilter,
    typeFilter,
    sortBy,
  ]);

  // Overall progress calculation
  const completedCount = milestones.filter((m) => m.completed).length;
  const overallProgressScore = Math.round(
    (completedCount / (milestones.length || 1)) * 100,
  );
  const nextMilestone = milestones.find((milestone) => !milestone.completed) || null;

  const subjects = [
    "All subjects",
    ...new Set(
      repositoryResources.map((resource) => resource.subject).filter(Boolean),
    ),
  ];
  const forms = [
    "All forms",
    ...new Set(
      repositoryResources.map((resource) => resource.form).filter(Boolean),
    ),
  ];
  const types = [
    "All types",
    ...new Set(
      repositoryResources.map((resource) => resource.type).filter(Boolean),
    ),
  ];
  const viewRoutes = {
    repository: "scholastic-repository",
    progress: "scholastic-progress",
    review: "scholastic-review",
    docs: "scholastic-docs",
    collections: "scholastic-collections",
  };
  const openView = (view) => {
    if (view === "review" && !canReviewQueue) return;
    if (onNavigate && viewRoutes[view]) {
      onNavigate(viewRoutes[view]);
      return;
    }
    setActiveView(view);
  };
  const resetFilters = () => {
    setQuery("");
    setSubjectFilter("All subjects");
    setFormFilter("All forms");
    setTypeFilter("All types");
  };
  const handleReportBook = async (resource) => {
    const reasonInput = window.prompt(`Report “${resource.title}”\nChoose a reason: copyright, inappropriate, incorrect, or other.`, 'other');
    if (reasonInput === null) return;
    const reasons = ['copyright', 'inappropriate', 'incorrect', 'other'];
    const reason = reasons.includes(reasonInput.trim().toLowerCase()) ? reasonInput.trim().toLowerCase() : 'other';
    const details = window.prompt('Add details to help the admin team review this report (optional).', '');
    if (details === null) return;
    try { await reportBook(resource.id, reason, details.trim().slice(0, 1000)); onAction('Book report sent to the admin team.'); }
    catch (error) { onAction(error.message || 'Unable to submit this report.'); }
  };
  const handleAddToCollection = async (collectionId, resource) => {
    try { await setCollectionResource(collectionId, resource.id, true); setCollections((all) => all.map((item) => item.id === collectionId ? { ...item, resources: [...item.resources.filter((entry) => entry.id !== resource.id), resource] } : item)); onAction('Resource added to your collection.'); }
    catch (error) { onAction(error.message || 'Unable to add this resource.'); }
  };

  return (
    <div
      className={`product-page scholastic-page${showOverview ? " scholastic-page-overview" : " scholastic-page-standalone"}`}
    >
      {/* 1. Header Matching Library Page */}
      <header className="library-header scholastic-page-header">
        <div className="library-header-content">
          <div className="page-heading">
            <h1>
              {showOverview
                ? "Scholastic Hub"
                : {
                    repository: "Resource Repository",
                    progress: "Learning Progress",
                    review: "Review Queue",
                    docs: "System Guide",
            collections: "My Collections",
                  }[activeView]}
            </h1>
          </div>
          {HeaderActions && (
            <HeaderActions onNavigate={onNavigate} onAction={onAction} />
          )}
        </div>
      </header>

      {/* Hero Header Decorative Backgrounds */}
      <div
        className="scholastic-background scholastic-background-top"
        aria-hidden="true"
      />
      <div
        className="scholastic-background scholastic-background-bottom"
        aria-hidden="true"
      />

      <main className="scholastic-main-content">
        {showOverview && (
          <>
            {/* Hero Banner & Status Pill */}
            <div className="scholastic-hero-banner">
              <div className="scholastic-hero-text">
                <div className="scholastic-badge-row">
                  <span className="eyebrow">Learn Hub</span>
                  <span className="scholastic-live-pill">
                    <span className="live-dot" /> Resource Library
                  </span>
                </div>
                <h2>Curriculum & Examination Hub</h2>
                <p>
                  Browse resources shared by learners and educators, track your
                  own study milestones, and organize useful resources into
                  personal collections.
                </p>
              </div>
              <div className="scholastic-hero-action-box">
                <div className="scholastic-node-status">
                  <div className="node-icon-wrapper">
                    <IconShieldCheck size={22} />
                  </div>
                  <div className="node-info">
                    <strong>Learn Hub Library</strong>
                    <small>Resources shared by the community</small>
                  </div>
                </div>
              </div>
            </div>

            {/* 2. Senior-Designer Stat Widgets */}
            <section
              className="scholastic-stat-cards-grid"
              aria-label="Scholastic metrics summary"
            >
              <button
                type="button"
                className={`scholastic-stat-tile ${activeView === "repository" ? "is-selected" : ""}`}
                onClick={() => openView("repository")}
              >
                <div className="stat-tile-top">
                  <div className="stat-icon-badge icon-green">
                    <IconBook2 size={20} />
                  </div>
                  <span className="stat-trend-tag positive">
                    {resources.length} available
                  </span>
                </div>
                <div className="stat-tile-numbers">
                  <strong>{resources.length}</strong>
                  <span>Library Resources</span>
                </div>
                <div className="stat-tile-footer">
                  <small>Explore subjects & past papers</small>
                  <IconChevronRight size={14} />
                </div>
              </button>

              <button
                type="button"
                className={`scholastic-stat-tile ${activeView === "progress" ? "is-selected" : ""}`}
                onClick={() => openView("progress")}
              >
                <div className="stat-tile-top">
                  <div className="stat-icon-badge icon-coral">
                    <IconTarget size={20} />
                  </div>
                  <span className="stat-trend-tag highlight">
                    {completedCount} of {milestones.length} done
                  </span>
                </div>
                <div className="stat-tile-numbers">
                  <strong>{overallProgressScore}%</strong>
                  <span>Study Goal Progress</span>
                </div>
                <div className="stat-tile-footer">
                  <small>View study milestone targets</small>
                  <IconChevronRight size={14} />
                </div>
              </button>

              {canReviewQueue && (
                <button
                  type="button"
                  className={`scholastic-stat-tile ${activeView === "review" ? "is-selected" : ""}`}
                  onClick={() => openView("review")}
                >
                  <div className="stat-tile-top">
                    <div className="stat-icon-badge icon-teal">
                      <IconUsers size={20} />
                    </div>
                    <span className="stat-trend-tag neutral">
                      {
                        reviewQueue.filter((q) => q.status === "Pending review")
                          .length
                      }{" "}
                      in queue
                    </span>
                  </div>
                  <div className="stat-tile-numbers">
                    <strong>{reviewQueue.length}</strong>
                    <span>Items in Review Queue</span>
                  </div>
                  <div className="stat-tile-footer">
                    <small>Check moderation standards</small>
                    <IconChevronRight size={14} />
                  </div>
                </button>
              )}
            </section>
          </>
        )}

        {/* Destination navigation remains available on large screens and dedicated pages. */}
        <nav
          className="scholastic-segmented-nav"
          aria-label="Scholastic Hub views"
        >
          <div className="segmented-pill-container">
            {[
              ["repository", "Resource Repository", IconBook2],
              ["progress", "Learning Progress", IconTrendingUp],
              ["collections", "My Collections", IconBook2],
              ["review", "Review Queue", IconShieldCheck],
              ["docs", "System Guide", IconFileText],
            ]
              .filter(([key]) => key !== "review" || canReviewQueue)
              .map(([key, label, IconComponent]) => (
                <button
                  key={key}
                  type="button"
                  className={`segmented-tab-btn ${activeView === key ? "active" : ""}`}
                  onClick={() => openView(key)}
                >
                  <IconComponent size={16} />
                  <span>{label}</span>
                  {key === "review" && (
                    <span className="tab-counter-badge warning">
                      {
                        reviewQueue.filter((i) => i.status === "Pending review")
                          .length
                      }
                    </span>
                  )}
                </button>
              ))}
          </div>
        </nav>

        {activeView === "repository" && (
          <RepositoryView
            visibleResources={visibleResources}
            query={query}
            onQueryChange={setQuery}
            formFilter={formFilter}
            onFormFilterChange={setFormFilter}
            typeFilter={typeFilter}
            onTypeFilterChange={setTypeFilter}
            sortBy={sortBy}
            onSortByChange={setSortBy}
            subjectFilter={subjectFilter}
            onSubjectFilterChange={setSubjectFilter}
            subjects={subjects}
            forms={forms}
            types={types}
            onOpenResource={handleOpenResource}
            onResetFilters={resetFilters}
            onReportBook={handleReportBook}
            collections={collections}
            onAddToCollection={handleAddToCollection}
          />
        )}

        {activeView === "progress" && (
          <ProgressView
            milestones={milestones}
            studySessionCount={studySessions.length}
            studyStreak={studyStreak}
            overallProgressScore={overallProgressScore}
            completedCount={completedCount}
            isAddingMilestone={isAddingMilestone}
            onToggleAdding={setIsAddingMilestone}
            newMilestoneTitle={newMilestoneTitle}
            onNewMilestoneTitleChange={setNewMilestoneTitle}
            newMilestoneSubject={newMilestoneSubject}
            onNewMilestoneSubjectChange={setNewMilestoneSubject}
            subjects={subjects}
            onAddMilestone={addMilestone}
            onToggleMilestone={toggleMilestone}
            onBrowseResources={() => openView("repository")}
            onLogStudySession={logStudySession}
            nextMilestone={nextMilestone}
            onOpenMilestone={toggleMilestone}
            onAddFirstMilestone={() => {
              setIsAddingMilestone(true);
              window.setTimeout(() => document.getElementById("progress-milestone-title")?.focus(), 0);
            }}
          />
        )}

        {activeView === "review" && canReviewQueue && (
          <>
            {reviewLoading && !reviewError && (
              <p className="muted-note">Loading the review queue…</p>
            )}
            {reviewError && (
              <p className="form-inline-error" role="alert">
                {reviewError}
              </p>
            )}
            <ReviewView
              reviewQueue={reviewQueue}
              reviewFilter={reviewFilter}
              onFilterChange={setReviewFilter}
              onReviewStatus={handleReviewStatus}
              onAction={onAction}
              busyId={reviewBusyId}
            />
          </>
        )}

        {activeView === "docs" && <DocsView onNavigateToView={openView} />}
        {activeView === "collections" && <CollectionsView onAction={onAction} />}
      </main>
    </div>
  );
}
