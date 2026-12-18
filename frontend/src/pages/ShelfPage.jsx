import { useCallback, useEffect, useState } from "react";
import { Undo2, X } from "lucide-react";
import { api } from "../lib/api";
import { useAuth } from "../context/AuthContext";
import { MemberCard } from "../components/MemberCard";
import { StatePill } from "../components/StatePill";
import { EmptyState, ErrorState, LoadingSkeleton } from "../components/States";

function formatDate(iso) {
  if (!iso) return "—";
  return new Date(iso).toLocaleDateString("en-GB", {
    year: "numeric",
    month: "short",
    day: "2-digit",
  });
}

export function ShelfPage({ onNavigateCatalog }) {
  const { user, publicSettings } = useAuth();
  const [loans, setLoans] = useState([]);
  const [reservations, setReservations] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [busyId, setBusyId] = useState(null);
  const [notice, setNotice] = useState("");

  const loadShelf = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [loanRows, resRows] = await Promise.all([
        api.listMyLoans(),
        api.listMyReservations(),
      ]);
      setLoans(loanRows);
      setReservations(resRows);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadShelf();
  }, [loadShelf]);

  const activeLoans = loans.filter((l) => l.status === "active");
  const overdueLoans = activeLoans.filter((l) => l.is_overdue);
  const returnedLoans = loans.filter((l) => l.status === "returned");
  const activeReservations = reservations.filter((r) => r.status === "active");

  async function handleReturn(loan) {
    setBusyId(`loan-${loan.id}`);
    setError("");
    setNotice("");
    try {
      await api.returnLoan(loan.id);
      setNotice(`Returned "${loan.book_title}".`);
      await loadShelf();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusyId(null);
    }
  }

  async function handleCancelReservation(res) {
    setBusyId(`res-${res.id}`);
    setError("");
    setNotice("");
    try {
      await api.cancelReservation(res.id);
      setNotice(`Cancelled reservation for "${res.book_title}".`);
      await loadShelf();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="container">
      <div className="page-header">
        <div>
          <h1>My shelf</h1>
          <p className="page-subtitle">
            Active loans, hold queue reservations, and past returns under your library card.
          </p>
        </div>
        <button type="button" className="btn btn--sm" onClick={onNavigateCatalog}>
          Browse catalogue
        </button>
      </div>

      {notice ? (
        <div className="banner banner--success" role="status">
          <span>{notice}</span>
        </div>
      ) : null}

      {error ? (
        <div className="banner banner--error" role="alert">
          <span>{error}</span>
        </div>
      ) : null}

      <div className="shelf-top-grid">
        <MemberCard
          user={user}
          libraryName={publicSettings.library_name}
          activeLoansCount={activeLoans.length}
          maxLoans={publicSettings.max_active_loans_per_user}
        />

        <div className="stat-grid">
          <div className="stat-well">
            <span className="stat-label">Active loans</span>
            <span className="stat-figure stat-figure--in">{activeLoans.length}</span>
          </div>
          <div className="stat-well">
            <span className="stat-label">Overdue items</span>
            <span className="stat-figure">{overdueLoans.length}</span>
          </div>
          <div className="stat-well">
            <span className="stat-label">Hold queue</span>
            <span className="stat-figure">{activeReservations.length}</span>
          </div>
          <div className="stat-well">
            <span className="stat-label">Returned history</span>
            <span className="stat-figure">{returnedLoans.length}</span>
          </div>
        </div>
      </div>

      {loading ? (
        <LoadingSkeleton rows={6} />
      ) : error && loans.length === 0 ? (
        <ErrorState message={error} onRetry={loadShelf} />
      ) : (
        <>
          <div className="section-head">
            <h2>Active loans</h2>
            <span className="mono muted">{activeLoans.length} checked out</span>
          </div>

          {activeLoans.length === 0 ? (
            <EmptyState
              title="No active loans"
              description="Borrow any available book from the catalogue to start reading."
              action={
                <button
                  type="button"
                  className="btn btn--sm btn--primary"
                  onClick={onNavigateCatalog}
                >
                  Open catalogue
                </button>
              }
            />
          ) : (
            <div className="table-scroll">
              <table className="ledger">
                <thead>
                  <tr>
                    <th>Call no.</th>
                    <th>Title and author</th>
                    <th className="num">Borrowed</th>
                    <th className="num">Due date</th>
                    <th>State</th>
                    <th className="num">Late fee</th>
                    <th className="num">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {activeLoans.map((loan) => (
                    <tr key={loan.id}>
                      <td className="mono">{loan.book_call_number}</td>
                      <td>
                        <div className="book-title-cell">{loan.book_title}</div>
                        <div className="book-author-sub">{loan.book_author}</div>
                      </td>
                      <td className="num">{formatDate(loan.borrowed_at)}</td>
                      <td className="num">{formatDate(loan.due_at)}</td>
                      <td>
                        {loan.is_overdue ? (
                          <StatePill tone="danger">
                            Overdue {loan.days_overdue}d
                          </StatePill>
                        ) : (
                          <StatePill tone="in">On loan</StatePill>
                        )}
                      </td>
                      <td className="num">
                        {loan.estimated_late_fee > 0
                          ? `$${loan.estimated_late_fee.toFixed(2)}`
                          : "$0.00"}
                      </td>
                      <td className="num">
                        <button
                          type="button"
                          className="btn btn--sm btn--primary"
                          disabled={busyId === `loan-${loan.id}`}
                          onClick={() => handleReturn(loan)}
                        >
                          <Undo2 size={13} aria-hidden="true" />
                          {busyId === `loan-${loan.id}` ? "Returning..." : "Return"}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <div className="section-head">
            <h2>Reservations</h2>
            <span className="mono muted">{activeReservations.length} waiting</span>
          </div>

          {activeReservations.length === 0 ? (
            <EmptyState
              title="No active reservations"
              description="When a book has zero copies on shelf, you can reserve the next returned copy."
            />
          ) : (
            <div className="table-scroll">
              <table className="ledger">
                <thead>
                  <tr>
                    <th>Call no.</th>
                    <th>Title and author</th>
                    <th className="num">Requested</th>
                    <th className="num">Queue</th>
                    <th>Hold window</th>
                    <th className="num">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {activeReservations.map((res) => (
                    <tr key={res.id}>
                      <td className="mono">{res.book_call_number}</td>
                      <td>
                        <div className="book-title-cell">{res.book_title}</div>
                        <div className="book-author-sub">{res.book_author}</div>
                      </td>
                      <td className="num">{formatDate(res.created_at)}</td>
                      <td className="num">#{res.queue_position || 1}</td>
                      <td>
                        {res.expires_at ? (
                          <StatePill tone="in">
                            Ready until {formatDate(res.expires_at)}
                          </StatePill>
                        ) : (
                          <StatePill tone="out">Waiting for return</StatePill>
                        )}
                      </td>
                      <td className="num">
                        <button
                          type="button"
                          className="btn btn--sm"
                          disabled={busyId === `res-${res.id}`}
                          onClick={() => handleCancelReservation(res)}
                        >
                          <X size={13} aria-hidden="true" />
                          Cancel
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <div className="section-head">
            <h2>Borrowing history</h2>
            <span className="mono muted">{returnedLoans.length} returned</span>
          </div>

          {returnedLoans.length === 0 ? (
            <p className="muted">No returned books recorded yet.</p>
          ) : (
            <div className="table-scroll">
              <table className="ledger">
                <thead>
                  <tr>
                    <th>Call no.</th>
                    <th>Title and author</th>
                    <th className="num">Borrowed</th>
                    <th className="num">Returned</th>
                    <th>State</th>
                  </tr>
                </thead>
                <tbody>
                  {returnedLoans.map((loan) => (
                    <tr key={loan.id}>
                      <td className="mono">{loan.book_call_number}</td>
                      <td>
                        <div className="book-title-cell">{loan.book_title}</div>
                        <div className="book-author-sub">{loan.book_author}</div>
                      </td>
                      <td className="num">{formatDate(loan.borrowed_at)}</td>
                      <td className="num">{formatDate(loan.returned_at)}</td>
                      <td>
                        <StatePill tone="out">Returned</StatePill>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
    </div>
  );
}
