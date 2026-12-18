import { useCallback, useEffect, useState } from "react";
import { Bookmark, BookOpenCheck, Star, Trash2, Undo2, X } from "lucide-react";
import { api } from "../lib/api";
import { StatePill } from "./StatePill";
import { LoadingSkeleton } from "./States";

export function BookDrawer({ bookId, user, publicSettings, onClose, onUpdated }) {
  const [book, setBook] = useState(null);
  const [reviews, setReviews] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [actionBusy, setActionBusy] = useState(false);
  const [feedback, setFeedback] = useState("");

  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState("");
  const [reviewBusy, setReviewBusy] = useState(false);

  const loadDetail = useCallback(async () => {
    if (!bookId) return;
    setLoading(true);
    setError("");
    try {
      const [detail, revList] = await Promise.all([
        api.getBook(bookId),
        api.listReviews(bookId),
      ]);
      setBook(detail);
      setReviews(revList);
      const mine = user ? revList.find((r) => r.user_id === user.id) : null;
      if (mine) {
        setRating(mine.rating);
        setComment(mine.comment);
      } else {
        setRating(5);
        setComment("");
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [bookId, user]);

  useEffect(() => {
    loadDetail();
  }, [loadDetail]);

  useEffect(() => {
    function onKeyDown(e) {
      if (e.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  if (!bookId) return null;

  async function handleBorrow() {
    setActionBusy(true);
    setFeedback("");
    setError("");
    try {
      await api.borrowBook(book.id);
      setFeedback(`Borrowed for ${publicSettings.default_loan_days} days.`);
      await loadDetail();
      onUpdated();
    } catch (err) {
      setError(err.message);
    } finally {
      setActionBusy(false);
    }
  }

  async function handleReturn() {
    if (!book.user_active_loan_id) return;
    setActionBusy(true);
    setFeedback("");
    setError("");
    try {
      await api.returnLoan(book.user_active_loan_id);
      setFeedback("Copy returned to the shelf.");
      await loadDetail();
      onUpdated();
    } catch (err) {
      setError(err.message);
    } finally {
      setActionBusy(false);
    }
  }

  async function handleReserve() {
    setActionBusy(true);
    setFeedback("");
    setError("");
    try {
      const res = await api.createReservation(book.id);
      setFeedback(`Hold queue position #${res.queue_position || 1} confirmed.`);
      await loadDetail();
      onUpdated();
    } catch (err) {
      setError(err.message);
    } finally {
      setActionBusy(false);
    }
  }

  async function handleCancelReservation() {
    if (!book.user_active_reservation_id) return;
    setActionBusy(true);
    setFeedback("");
    setError("");
    try {
      await api.cancelReservation(book.user_active_reservation_id);
      setFeedback("Reservation cancelled.");
      await loadDetail();
      onUpdated();
    } catch (err) {
      setError(err.message);
    } finally {
      setActionBusy(false);
    }
  }

  async function handleSaveReview(e) {
    e.preventDefault();
    setReviewBusy(true);
    setError("");
    try {
      await api.upsertReview(book.id, { rating, comment });
      setFeedback("Review saved.");
      await loadDetail();
      onUpdated();
    } catch (err) {
      setError(err.message);
    } finally {
      setReviewBusy(false);
    }
  }

  async function handleDeleteReview(reviewId) {
    setReviewBusy(true);
    setError("");
    try {
      await api.deleteReview(reviewId);
      setFeedback("Review removed.");
      await loadDetail();
      onUpdated();
    } catch (err) {
      setError(err.message);
    } finally {
      setReviewBusy(false);
    }
  }

  return (
    <div
      className="drawer-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Book record details"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="drawer-panel">
        <div className="drawer-head">
          <div>
            {book ? (
              <>
                <div className="inline-actions">
                  <span className="mono muted">{book.call_number}</span>
                  <StatePill tone={book.available_copies > 0 ? "in" : "out"}>
                    {book.available_copies > 0 ? "In" : "Out"}
                  </StatePill>
                </div>
                <h2 style={{ marginTop: "var(--space-xs)" }}>{book.title}</h2>
                <p className="muted" style={{ marginTop: "var(--space-2xs)" }}>
                  {book.author}
                </p>
              </>
            ) : (
              <h2>Book record</h2>
            )}
          </div>
          <button
            type="button"
            className="btn btn--sm"
            aria-label="Close book detail"
            onClick={onClose}
          >
            <X size={16} aria-hidden="true" />
            Close
          </button>
        </div>

        {error ? (
          <div className="banner banner--error" role="alert">
            <span>{error}</span>
          </div>
        ) : null}

        {feedback ? (
          <div className="banner banner--success" role="status">
            <span>{feedback}</span>
          </div>
        ) : null}

        {loading || !book ? (
          <LoadingSkeleton rows={5} />
        ) : (
          <>
            <p>{book.description || "No catalog summary recorded."}</p>

            <table className="meta-table">
              <tbody>
                <tr>
                  <th>Category</th>
                  <td>{book.category_name}</td>
                </tr>
                <tr>
                  <th>ISBN</th>
                  <td className="mono">{book.isbn}</td>
                </tr>
                <tr>
                  <th>Publisher</th>
                  <td>{book.publisher || "Not listed"}</td>
                </tr>
                <tr>
                  <th>Published</th>
                  <td className="mono">{book.published_year}</td>
                </tr>
                <tr>
                  <th>Length</th>
                  <td className="mono">{book.pages} pages</td>
                </tr>
                <tr>
                  <th>Shelf copies</th>
                  <td className="mono">
                    {book.available_copies} of {book.total_copies} available
                  </td>
                </tr>
                <tr>
                  <th>Rating</th>
                  <td className="mono">
                    {book.average_rating
                      ? `${book.average_rating.toFixed(1)} / 5 (${book.review_count})`
                      : "No reviews yet"}
                  </td>
                </tr>
              </tbody>
            </table>

            {user ? (
              <div className="inline-actions">
                {book.user_has_active_loan ? (
                  <button
                    type="button"
                    className="btn btn--primary"
                    disabled={actionBusy}
                    onClick={handleReturn}
                  >
                    <Undo2 size={16} aria-hidden="true" />
                    {actionBusy ? "Returning..." : "Return copy"}
                  </button>
                ) : book.available_copies > 0 ? (
                  <button
                    type="button"
                    className="btn btn--primary"
                    disabled={actionBusy}
                    onClick={handleBorrow}
                  >
                    <BookOpenCheck size={16} aria-hidden="true" />
                    {actionBusy
                      ? "Borrowing..."
                      : `Borrow for ${publicSettings.default_loan_days} days`}
                  </button>
                ) : book.user_has_active_reservation ? (
                  <button
                    type="button"
                    className="btn"
                    disabled={actionBusy}
                    onClick={handleCancelReservation}
                  >
                    <X size={16} aria-hidden="true" />
                    {actionBusy ? "Cancelling..." : "Cancel reservation"}
                  </button>
                ) : (
                  <button
                    type="button"
                    className="btn btn--accent"
                    disabled={actionBusy}
                    onClick={handleReserve}
                  >
                    <Bookmark size={16} aria-hidden="true" />
                    {actionBusy ? "Reserving..." : "Reserve next copy"}
                  </button>
                )}

                {book.active_reservation_count > 0 ? (
                  <span className="muted mono">
                    {book.active_reservation_count} in hold queue
                  </span>
                ) : null}
              </div>
            ) : null}

            <div>
              <h3 style={{ marginBottom: "var(--space-sm)" }}>Reader notes</h3>
              {user ? (
                <form className="well auth-form-stack" onSubmit={handleSaveReview}>
                  <div className="field">
                    <span className="field-label">Your rating</span>
                    <div className="rating-picker" role="group" aria-label="Rating out of 5">
                      {[1, 2, 3, 4, 5].map((n) => (
                        <button
                          key={n}
                          type="button"
                          className={`star-btn${rating === n ? " is-selected" : ""}`}
                          aria-label={`Rate ${n} out of 5`}
                          aria-pressed={rating === n}
                          onClick={() => setRating(n)}
                        >
                          {n}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="field">
                    <label className="field-label" htmlFor="review-comment">
                      Short note
                    </label>
                    <textarea
                      id="review-comment"
                      className="textarea"
                      placeholder="Write a brief review for other UITM readers..."
                      value={comment}
                      onChange={(e) => setComment(e.target.value)}
                      maxLength={1000}
                    />
                  </div>
                  <div>
                    <button
                      type="submit"
                      className="btn btn--sm btn--primary"
                      disabled={reviewBusy}
                    >
                      {reviewBusy ? "Saving..." : "Save note"}
                    </button>
                  </div>
                </form>
              ) : null}

              <div style={{ marginTop: "var(--space-md)" }}>
                {reviews.length === 0 ? (
                  <p className="muted">No reader notes recorded for this title yet.</p>
                ) : (
                  reviews.map((rev) => (
                    <div key={rev.id} className="review-row">
                      <div className="inline-actions" style={{ justifyContent: "space-between" }}>
                        <div className="inline-actions">
                          <strong>{rev.user_name}</strong>
                          <span className="mono muted">
                            <Star
                              size={12}
                              aria-hidden="true"
                              style={{ display: "inline", verticalAlign: "-1px" }}
                            />{" "}
                            {rev.rating}/5
                          </span>
                        </div>
                        {user && (user.id === rev.user_id || user.role === "admin") ? (
                          <button
                            type="button"
                            className="btn btn--sm"
                            aria-label="Delete review"
                            onClick={() => handleDeleteReview(rev.id)}
                          >
                            <Trash2 size={13} aria-hidden="true" />
                            Remove
                          </button>
                        ) : null}
                      </div>
                      {rev.comment ? (
                        <p style={{ marginTop: "var(--space-2xs)" }}>{rev.comment}</p>
                      ) : null}
                    </div>
                  ))
                )}
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
