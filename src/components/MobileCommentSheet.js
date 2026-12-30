import { useEffect, useRef, useState } from 'react';
import { IconX } from '@tabler/icons-react';

export default function MobileCommentSheet({ author, count, onClose, children }) {
  const [isExpanded, setIsExpanded] = useState(false);
  const gesture = useRef(null);
  const closeRef = useRef(onClose);

  useEffect(() => { closeRef.current = onClose; }, [onClose]);

  useEffect(() => {
    if (!window.matchMedia?.('(max-width: 760px)').matches) return undefined;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const closeOnEscape = (event) => {
      if (event.key === 'Escape') closeRef.current?.();
    };
    window.addEventListener('keydown', closeOnEscape);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', closeOnEscape);
    };
  }, []);

  const startGesture = (event) => {
    if (event.target.closest('button')) return;
    event.currentTarget.setPointerCapture?.(event.pointerId);
    gesture.current = { startY: event.clientY, moved: false };
  };

  const moveGesture = (event) => {
    if (gesture.current && Math.abs(event.clientY - gesture.current.startY) > 8) gesture.current.moved = true;
  };

  const finishGesture = (event) => {
    if (!gesture.current) return;
    const deltaY = event.clientY - gesture.current.startY;
    const moved = gesture.current.moved;
    gesture.current = null;
    if (!moved) return;
    if (deltaY < -48) setIsExpanded(true);
    else if (deltaY > 48) {
      if (isExpanded) setIsExpanded(false);
      else closeRef.current?.();
    }
  };

  return <div
    className={`feed-comments-backdrop${isExpanded ? ' is-expanded' : ''}`}
    role="presentation"
    onClick={() => { if (isExpanded) closeRef.current?.(); }}
  >
    <section
      className="feed-comments"
      aria-label={`Comments on ${author}'s post`}
      onClick={(event) => event.stopPropagation()}
    >
      <div
        className="feed-comments-sheet-heading"
        onPointerDown={startGesture}
        onPointerMove={moveGesture}
        onPointerUp={finishGesture}
        onPointerCancel={() => { gesture.current = null; }}
        aria-expanded={isExpanded}
      >
        <strong>Comments</strong><span>{count}</span>
        <button type="button" aria-label="Close comments" onClick={() => closeRef.current?.()}><IconX size={17} /></button>
      </div>
      {children}
    </section>
  </div>;
}
