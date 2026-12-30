import {
  IconAward,
  IconCheck,
  IconClock,
  IconPlus,
} from "@tabler/icons-react";

export default function ProgressView({
  milestones,
  studySessionCount,
  studyStreak,
  overallProgressScore,
  completedCount,
  isAddingMilestone,
  onToggleAdding,
  newMilestoneTitle,
  onNewMilestoneTitleChange,
  newMilestoneSubject,
  onNewMilestoneSubjectChange,
  subjects,
  onAddMilestone,
  onToggleMilestone,
  onBrowseResources,
  onLogStudySession,
  nextMilestone,
  onOpenMilestone,
  onAddFirstMilestone,
}) {
  return (
    <section
      className="scholastic-view-container"
      aria-label="Learning progress view"
    >
      <div className="scholastic-progress-dashboard">
        {/* Left Column: Milestones & Tracker */}
        <div className="progress-main-card">
          <div className="card-heading-split">
            <div>
              <span className="eyebrow">Learning Progress</span>
              <h2>Study Milestones & Goal Targets</h2>
              <p>
                Track revision progress against key syllabus topics and past
                paper drills.
              </p>
            </div>
            <div className="overall-score-pill">
              <strong>{overallProgressScore}%</strong>
              <small>Completed</small>
            </div>
          </div>
          <p className="progress-working-principle">
            Add study targets, mark each one complete when you finish it, and log a session when you study. Goal progress is completed targets divided by all targets; your streak counts consecutive calendar days with at least one logged session.
          </p>

          <div className="progress-large-bar-wrapper">
            <div className="progress-large-bar">
              <span style={{ width: `${overallProgressScore}%` }} />
            </div>
            <div className="progress-bar-labels">
              <span>
                {completedCount} of {milestones.length} milestones complete
              </span>
              <span>Track goals you set</span>
            </div>
          </div>

          {/* Add Milestone Toggle */}
          <div className="milestones-action-bar">
            <h3>Active Milestones</h3>
            <button
              type="button"
              className="outline-action-btn"
              onClick={() => onToggleAdding(!isAddingMilestone)}
            >
              <IconPlus size={15} />
              <span>{isAddingMilestone ? "Close" : "Add Target"}</span>
            </button>
          </div>

          {isAddingMilestone && (
            <form className="add-milestone-form" onSubmit={onAddMilestone}>
              <div className="form-fields-row">
                <input
                  id="progress-milestone-title"
                  type="text"
                  placeholder="Milestone name"
                  value={newMilestoneTitle}
                  onChange={(e) => onNewMilestoneTitleChange(e.target.value)}
                  required
                />
                <select
                  value={newMilestoneSubject}
                  onChange={(e) => onNewMilestoneSubjectChange(e.target.value)}
                >
                  <option value="">Select a subject</option>
                  {subjects.slice(1).map((subject) => (
                    <option key={subject}>{subject}</option>
                  ))}
                </select>
                <button type="submit" className="primary-action-btn">
                  Save Target
                </button>
              </div>
            </form>
          )}

          <div className="milestones-interactive-list">
            {milestones.length === 0 && (
              <p className="notifications-empty">
                No study milestones have been added yet.
              </p>
            )}
            {milestones.map((m) => {
              const milestoneProgress = m.completed ? 100 : 0;
              return (
              <div
                key={m.id}
                className={`interactive-milestone-card ${m.completed ? "is-done" : ""}`}
              >
                <button
                  type="button"
                  className="milestone-checkbox"
                  onClick={() => onToggleMilestone(m.id)}
                  aria-label={`Mark ${m.title} as ${m.completed ? "incomplete" : "complete"}`}
                >
                  {m.completed ? <IconCheck size={16} /> : null}
                </button>

                <div className="milestone-content">
                  <div className="milestone-meta-row">
                    <span className="milestone-sub-badge">{m.subject}</span>
                    <span className="milestone-due-badge">
                      <IconClock size={12} /> {m.due}
                    </span>
                    <span className="milestone-hours-badge">
                      {m.estimatedHours}
                    </span>
                  </div>
                  <h4 className="milestone-heading">{m.title}</h4>
                  <div className="milestone-micro-progress">
                    <span style={{ width: `${milestoneProgress}%` }} />
                  </div>
                </div>

                <div className="milestone-progress-number">
                  <strong>{milestoneProgress}%</strong>
                </div>
              </div>
              );
            })}
          </div>
        </div>

        {/* Right Column: Recommendations & Streak */}
        <div className="progress-side-column">
          <div className="callout-action-card">
            <span className="eyebrow">Next Recommended Action</span>
            <h3>{nextMilestone ? nextMilestone.title : milestones.length ? "All study targets complete" : "Set your first study target"}</h3>
            <p>{nextMilestone ? `Next unfinished target${nextMilestone.subject ? ` in ${nextMilestone.subject}` : ""}. Mark it complete when you finish it.` : milestones.length ? "Great work. Add another target or continue exploring the library." : "Create a study target to start tracking your progress."}</p>
            <button
              type="button"
              className="primary-action-btn full-width"
              onClick={nextMilestone ? () => onOpenMilestone(nextMilestone.id) : milestones.length ? onBrowseResources : onAddFirstMilestone}
            >
              <span>{nextMilestone ? "Mark target complete" : milestones.length ? "Browse Resources" : "Add a study target"}</span>
            </button>
          </div>

          <div className="study-streak-card">
            <div className="streak-header">
              <IconAward size={22} />
              <div>
                <strong>Study Consistency</strong>
                <small>Personal learning activity</small>
              </div>
            </div>
            <p>
              Log at least one session on a day to keep your streak active.
            </p>
            <div className="study-session-stats" aria-live="polite">
              <span><strong>{studySessionCount}</strong>Sessions logged</span>
              <span><strong>{studyStreak}</strong>Day streak</span>
            </div>
            <button
              type="button"
              className="outline-action-btn full-width"
              onClick={onLogStudySession}
            >
              Log Study Session
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
