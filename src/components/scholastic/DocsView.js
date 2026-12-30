import {
  IconAdjustments,
  IconChevronRight,
  IconShieldCheck,
  IconTrendingUp,
} from "@tabler/icons-react";

export default function DocsView({ onNavigateToView }) {
  return (
    <section
      className="scholastic-view-container"
      aria-label="System guide view"
    >
      <div className="docs-overview-card">
        <div className="card-heading-split">
          <div>
            <span className="eyebrow">Platform Architecture</span>
            <h2>Scholastic System Operations & Standards</h2>
            <p>
              Information about resource browsing, review standards, and study
              milestones.
            </p>
          </div>
        </div>

        <div className="docs-bento-grid">
          <div className="bento-tile">
            <div className="bento-icon-badge">
              <IconShieldCheck size={22} />
            </div>
            <h3>Curriculum Verification Standards</h3>
            <p>
              Resources are contributed by members of the Learn Hub community.
            </p>
            <button
              type="button"
              className="text-action-btn"
              onClick={() => onNavigateToView("review")}
            >
              View Review Queue <IconChevronRight size={14} />
            </button>
          </div>

          <div className="bento-tile">
            <div className="bento-icon-badge">
              <IconTrendingUp size={22} />
            </div>
            <h3>Study Milestones</h3>
            <p>Progress reflects milestones that you add and update.</p>
            <button
              type="button"
              className="text-action-btn"
              onClick={() => onNavigateToView("progress")}
            >
              View Roadmap <IconChevronRight size={14} />
            </button>
          </div>

          <div className="bento-tile">
            <div className="bento-icon-badge">
              <IconAdjustments size={22} />
            </div>
            <h3>Diagnostic & Sync Engine</h3>
            <p>Your library is managed by the Learn Hub backend.</p>
          </div>
        </div>
      </div>
    </section>
  );
}
