import { IconCheck, IconEye, IconFileCheck } from "@tabler/icons-react";

export default function ReviewView({
  reviewQueue,
  reviewFilter,
  onFilterChange,
  onReviewStatus,
  onAction,
  onPreview,
  previewLoading = false,
  busyId = "",
}) {
  return (
    <section
      className="scholastic-view-container"
      aria-label="Submission review queue"
    >
      <div className="review-queue-card">
        <div className="card-heading-split">
          <div>
            <span className="eyebrow">Academic Moderation Desk</span>
            <h2>Teacher & Board Submission Queue</h2>
            <p>
              Submitted learning materials are verified for syllabus fidelity,
              clarity, and formatting before being published nationwide.
            </p>
          </div>
          <div className="review-filter-pills">
            {["all", "Pending review", "Verified", "Rejected"].map((statusKey) => (
              <button
                key={statusKey}
                type="button"
                className={`filter-pill ${reviewFilter === statusKey ? "active" : ""}`}
                onClick={() => onFilterChange(statusKey)}
              >
                {statusKey === "all" ? "All Items" : statusKey}
              </button>
            ))}
          </div>
        </div>

        <div className="review-items-container">
          {reviewQueue.length === 0 && (
            <p className="notifications-empty">
              There are no items in the review queue.
            </p>
          )}
          {reviewQueue
            .filter(
              (item) => reviewFilter === "all" || item.status === reviewFilter,
            )
            .map((item) => (
              <article className="review-item-card" key={item.id}>
                <div className="review-item-header">
                  <div className="review-header-left">
                    <div className="review-thumb-wrapper">
                      <img
                        src={item.image}
                        alt={item.title}
                        className="review-item-img"
                        loading="lazy"
                      />
                    </div>
                    <div>
                      <div className="review-tags-row">
                        <span className="item-subject-tag">{item.subject}</span>
                        <span className="item-type-tag">{item.type}</span>
                        <span
                          className={`item-status-tag ${
                            item.status === "Verified" ? "verified" : item.status === "Rejected" ? "rejected" : "pending"
                          }`}
                        >
                          {item.status}
                        </span>
                      </div>
                      <h3 className="review-title">{item.title}</h3>
                      <p className="review-byline">
                        Submitted by {item.author} · {item.date}
                      </p>
                    </div>
                  </div>
                  <span className="review-file-badge">{item.size}</span>
                </div>

                <div className="review-notes-box">
                  <strong>Reviewer Note:</strong>
                  <span>{item.comments}</span>
                </div>

                <div className="review-card-actions">
                  <button
                    type="button"
                    className="outline-action-btn compact"
                    disabled={busyId === item.id || previewLoading}
                    onClick={() => onPreview?.(item)}
                  >
                    <IconEye size={14} /> {previewLoading ? "Loading resource…" : "Review uploaded resource"}
                  </button>
                  <button
                    type="button"
                    className="outline-action-btn compact"
                    disabled={busyId === item.id}
                    onClick={() =>
                      onAction(`Fingerprint verified for ${item.fileName}`)
                    }
                  >
                    <IconFileCheck size={14} /> Verify Checksum
                  </button>

                  {item.status !== "Verified" && (
                    <button
                      type="button"
                      className="primary-action-btn compact"
                    disabled={busyId === item.id}
                    onClick={() =>
                        onReviewStatus(item.id, "Verified", item.title)
                      }
                    >
                      <IconCheck size={14} /> Approve & Publish
                    </button>
                  )}

                  {item.status !== "Rejected" && (
                    <button type="button" className="outline-action-btn compact" disabled={busyId === item.id} onClick={() => onReviewStatus(item.id, "Rejected", item.title)}>
                      Reject submission
                    </button>
                  )}

                  {item.status === "Verified" && (
                    <button
                      type="button"
                      className="outline-action-btn compact"
                    disabled={busyId === item.id}
                    onClick={() =>
                        onReviewStatus(item.id, "Pending review", item.title)
                      }
                    >
                      Move back to Pending
                    </button>
                  )}
                </div>
              </article>
            ))}
        </div>
      </div>
    </section>
  );
}
