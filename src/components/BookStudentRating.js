import { useEffect, useState } from 'react';
import { IconStarFilled } from '@tabler/icons-react';
import { getResourceRating, rateResource } from '../api/resources';
import { useAppStore } from '../store/useAppStore';
import { hasRole } from '../utils/roles';
import { readStoredValue, writeStoredValue } from '../utils/storage';

const noopSummaryChange = () => {};

export default function BookStudentRating({ resource, resourceLabel = 'resource', onSummaryChange = noopSummaryChange }) {
  const user = useAppStore((state) => state.user);
  const bookId = String(resource.id || resource.title);
  const ratingStorageKey = `learnhub-book-ratings-${user?.id || 'guest'}`;
  const isBackendResource = Boolean(
    resource.id &&
      (resource.contributorId || /\/api\/resources\/[^/]+\/file/.test(resource.fileUrl || "")),
  );
  const [ratingData, setRatingData] = useState({
    rating: Number(resource.rating) || 0,
    reviews: Number(resource.reviews) || 0,
    userRating: 0,
  });
  const [selectedRating, setSelectedRating] = useState(0);
  const [feedback, setFeedback] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    if (!hasRole(user, 'Student')) return undefined;

    if (isBackendResource) {
      getResourceRating(bookId)
        .then((summary) => {
          if (!active) return;
          setRatingData(summary);
          setSelectedRating(Number(summary.userRating) || 0);
          onSummaryChange(summary);
        })
        .catch((loadError) => {
          if (active) setError(loadError.error || loadError.message || 'Unable to load resource ratings.');
        });
    } else {
      const savedRatings = readStoredValue(ratingStorageKey, {});
      setRatingData((current) => ({
        ...current,
        userRating: Number(savedRatings[bookId]) || 0,
      }));
      setSelectedRating(Number(savedRatings[bookId]) || 0);
    }

    return () => { active = false; };
  }, [bookId, isBackendResource, onSummaryChange, ratingStorageKey, user]);

  const saveRating = async () => {
    if (!selectedRating) {
      setError('Choose a star rating before submitting.');
      return;
    }
    if (isSaving) return;
    setIsSaving(true);
    setError('');
    try {
      if (isBackendResource) {
        const summary = await rateResource(bookId, selectedRating);
        setRatingData(summary);
        setSelectedRating(Number(summary.userRating) || selectedRating);
        onSummaryChange(summary);
        setFeedback('yes');
      } else {
        const savedRatings = readStoredValue(ratingStorageKey, {});
        writeStoredValue(ratingStorageKey, { ...savedRatings, [bookId]: selectedRating });
        setRatingData((current) => ({ ...current, userRating: selectedRating }));
        setFeedback('yes');
      }
    } catch (saveError) {
      setError(saveError.error || saveError.message || 'Unable to save your rating.');
    } finally {
      setIsSaving(false);
    }
  };

  if (!hasRole(user, 'Student')) return null;

  return (
    <section className="book-feedback-card student-book-rating" aria-label="Ratings and feedback">
      <div className="student-rating-content">
        <span className="eyebrow">Ratings and feedback</span>
      <h3>Was this {resourceLabel} useful?</h3>
        <p>Choose a star rating, then select Yes to submit your review.</p>
      </div>
      <div className="student-rating-form">
      <div className="student-book-rating-stars" role="group" aria-label="Your rating">
        {[1, 2, 3, 4, 5].map((value) => (
          <button
            type="button"
            key={value}
            className={value <= selectedRating ? 'is-selected' : ''}
            aria-label={`Rate this ${resourceLabel} ${value} out of 5`}
            aria-pressed={selectedRating === value}
            disabled={isSaving}
            onClick={() => { setSelectedRating(value); setFeedback(''); setError(''); }}
          >
            <IconStarFilled size={20} aria-hidden="true" />
          </button>
        ))}
      </div>
      <p>
        {ratingData.userRating ? `Your rating: ${ratingData.userRating} out of 5.` : `Choose a star rating to review this ${resourceLabel}.`}
        {` Average: ${ratingData.reviews ? `${ratingData.rating} out of 5 from ${ratingData.reviews} ${ratingData.reviews === 1 ? 'rating' : 'ratings'}` : 'No ratings yet'}.`}
      </p>
      <div className="book-rating-actions">
        <button
          type="button"
          className={feedback === 'yes' ? 'is-selected' : ''}
          disabled={isSaving || !selectedRating}
          onClick={() => void saveRating()}
        >
          {isSaving ? 'Submitting…' : feedback === 'yes' ? 'Submitted' : 'Yes'}
        </button>
        <button
          type="button"
          className={feedback === 'no' ? 'is-selected' : ''}
          disabled={isSaving}
          onClick={() => setFeedback('no')}
        >
          No
        </button>
      </div>
      {error && <p className="student-rating-error" role="alert">{error}</p>}
      </div>
    </section>
  );
}
