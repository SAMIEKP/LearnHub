import { useEffect, useState } from 'react';
import { useAppStore } from '../store/useAppStore';
import { hasRole } from '../utils/roles';
import { answerBookQuestion, createBookQuestion, listBookQuestions } from '../api/bookQuestions';

export default function BookQuestionsPanel({ resource }) {
  const user = useAppStore((state) => state.user);
  const isStudent = hasRole(user, 'Student');
  const isTeacher = hasRole(user, 'Teacher');
  const canAnswer = isTeacher && Boolean(user?.isVerified);
  const bookId = String(resource.id || resource.title);
  const [questions, setQuestions] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [questionDraft, setQuestionDraft] = useState('');
  const [answerDrafts, setAnswerDrafts] = useState({});

  useEffect(() => {
    let active = true;
    setIsLoading(true);
    setError('');
    listBookQuestions(bookId)
      .then((items) => { if (active) setQuestions(items); })
      .catch((loadError) => { if (active) setError(loadError.error || loadError.message || 'Unable to load book questions.'); })
      .finally(() => { if (active) setIsLoading(false); });
    return () => { active = false; };
  }, [bookId]);

  const submitQuestion = (event) => {
    event.preventDefault();
    const text = questionDraft.trim();
    if (!isStudent || !text || isSubmitting) return;
    setIsSubmitting(true);
    setError('');
    createBookQuestion(bookId, text, resource.title)
      .then((item) => { setQuestions((current) => [item, ...current]); setQuestionDraft(''); })
      .catch((submitError) => setError(submitError.error || submitError.message || 'Unable to post your question.'))
      .finally(() => setIsSubmitting(false));
  };

  const submitAnswer = (questionId, event) => {
    event.preventDefault();
    const answer = answerDrafts[questionId]?.trim();
    if (!canAnswer || !answer || isSubmitting) return;
    setIsSubmitting(true);
    setError('');
    answerBookQuestion(bookId, questionId, answer)
      .then((updated) => {
        setQuestions((current) => current.map((question) => question.id === questionId ? updated : question));
        setAnswerDrafts((current) => ({ ...current, [questionId]: '' }));
      })
      .catch((submitError) => setError(submitError.error || submitError.message || 'Unable to post your answer.'))
      .finally(() => setIsSubmitting(false));
  };

  if (!isStudent && !isTeacher) return null;

  return (
    <section className="book-info-card book-questions-panel" aria-label="Questions about this book">
      <span className="eyebrow">Questions about this book</span>
      <h3>Learn together</h3>
      {error && <p className="form-inline-error" role="alert">{error}</p>}
      {isStudent && <form className="ask-book-question" onSubmit={submitQuestion}>
        <label>
          Question
          <textarea
            required
            maxLength={2000}
            value={questionDraft}
            onChange={(event) => setQuestionDraft(event.target.value)}
            placeholder="What would you like to understand?"
          />
        </label>
        <button type="submit" className="primary-button" disabled={isSubmitting}>{isSubmitting ? 'Posting…' : 'Post question'}</button>
      </form>}
      {isTeacher && !user?.isVerified && <p className="book-question-pending">Teacher verification is required before you can answer questions.</p>}
      <div className="book-questions-list">
        {isLoading ? <p className="book-question-pending" role="status">Loading questions…</p> : questions.length ? questions.map((question) => (
          <article className="book-question-item" key={question.id}>
            <p>{question.question}</p>
            <small>Asked by {question.author}</small>
            {question.answer ? (
              <div className="book-question-answer">
                <strong>Teacher answer</strong>
                <p>{question.answer}</p>
                <small>Answered by {question.answeredBy}</small>
              </div>
            ) : canAnswer ? (
              <form className="ask-book-question" onSubmit={(event) => submitAnswer(question.id, event)}>
                <label>
                  Your answer
                  <textarea
                    required
                    maxLength={2000}
                    value={answerDrafts[question.id] || ''}
                    onChange={(event) => setAnswerDrafts((currentDrafts) => ({
                      ...currentDrafts,
                      [question.id]: event.target.value,
                    }))}
                    placeholder="Write an answer for this student"
                  />
                </label>
                <button type="submit" className="primary-button" disabled={isSubmitting}>{isSubmitting ? 'Posting…' : 'Post answer'}</button>
              </form>
            ) : <p className="book-question-pending">Waiting for a teacher answer.</p>}
          </article>
        )) : <p className="book-question-pending">No questions yet.</p>}
      </div>
    </section>
  );
}
