import { useCallback, useEffect, useState } from "react";
import { LayoutGrid, List, Search } from "lucide-react";
import { api } from "../lib/api";
import { useAuth } from "../context/AuthContext";
import { StatePill } from "../components/StatePill";
import { BookCoverPlate } from "../components/BookCoverPlate";
import { BookDrawer } from "../components/BookDrawer";
import { EmptyState, ErrorState, LoadingSkeleton } from "../components/States";

function readCatalogParams() {
  const params = new URLSearchParams(window.location.search);
  return {
    q: params.get("q") || "",
    categoryId: params.get("category") || "",
    availability: params.get("availability") || "all",
    sort: params.get("sort") || "title",
    view: params.get("view") === "grid" ? "grid" : "list",
  };
}

export function CatalogPage() {
  const { user, publicSettings } = useAuth();
  const initial = readCatalogParams();

  const [q, setQ] = useState(initial.q);
  const [categoryId, setCategoryId] = useState(initial.categoryId);
  const [availability, setAvailability] = useState(initial.availability);
  const [sort, setSort] = useState(initial.sort);
  const [view, setView] = useState(initial.view);

  const [categories, setCategories] = useState([]);
  const [books, setBooks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [selectedBookId, setSelectedBookId] = useState(null);
  const [quickBusyId, setQuickBusyId] = useState(null);
  const [notice, setNotice] = useState("");

  // Sync filter state to URL without reloading
  useEffect(() => {
    const params = new URLSearchParams();
    if (q) params.set("q", q);
    if (categoryId) params.set("category", categoryId);
    if (availability !== "all") params.set("availability", availability);
    if (sort !== "title") params.set("sort", sort);
    if (view !== "list") params.set("view", view);
    const qs = params.toString();
    const nextUrl = qs ? `${window.location.pathname}?${qs}` : window.location.pathname;
    window.history.replaceState(null, "", nextUrl);
  }, [q, categoryId, availability, sort, view]);

  const loadCatalog = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [cats, list] = await Promise.all([
        api.listCategories(),
        api.listBooks({
          q: q.trim() || undefined,
          category_id: categoryId || undefined,
          availability,
          sort,
        }),
      ]);
      setCategories(cats);
      setBooks(list);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [q, categoryId, availability, sort]);

  useEffect(() => {
    const timer = setTimeout(loadCatalog, 150);
    return () => clearTimeout(timer);
  }, [loadCatalog]);

  async function handleQuickBorrow(e, book) {
    e.stopPropagation();
    setQuickBusyId(book.id);
    setNotice("");
    setError("");
    try {
      await api.borrowBook(book.id);
      setNotice(`Borrowed "${book.title}" for ${publicSettings.default_loan_days} days.`);
      await loadCatalog();
    } catch (err) {
      setError(err.message);
    } finally {
      setQuickBusyId(null);
    }
  }

  return (
    <div className="container">
      <div className="page-header">
        <div>
          <h1>Library catalogue</h1>
          <p className="page-subtitle">
            Browse holdings across {categories.length} subject shelves. Standard loans run{" "}
            {publicSettings.default_loan_days} days.
          </p>
        </div>
        <div className="mono muted">
          {books.length} {books.length === 1 ? "title" : "titles"} shown
        </div>
      </div>

      {notice ? (
        <div className="banner banner--success" role="status">
          <span>{notice}</span>
          <button type="button" className="btn btn--sm" onClick={() => setNotice("")}>
            Dismiss
          </button>
        </div>
      ) : null}

      {error && !loading && books.length > 0 ? (
        <div className="banner banner--error" role="alert">
          <span>{error}</span>
        </div>
      ) : null}

      <div className="filter-bar">
        <div className="search-wrap">
          <Search size={16} className="search-icon" aria-hidden="true" />
          <input
            type="search"
            className="input search-input"
            aria-label="Search books by title, author, ISBN, or call number"
            placeholder="Find by title, author, ISBN, or call number"
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
        </div>

        <select
          className="select"
          aria-label="Filter by availability"
          value={availability}
          onChange={(e) => setAvailability(e.target.value)}
        >
          <option value="all">All availability</option>
          <option value="available">In stock</option>
          <option value="out">Checked out</option>
        </select>

        <select
          className="select"
          aria-label="Sort catalog"
          value={sort}
          onChange={(e) => setSort(e.target.value)}
        >
          <option value="title">Title (A to Z)</option>
          <option value="author">Author (A to Z)</option>
          <option value="year_desc">Newest edition</option>
          <option value="available">Most available</option>
        </select>

        <div className="view-toggle" role="group" aria-label="Catalog display mode">
          <button
            type="button"
            className={`view-toggle-btn${view === "list" ? " is-active" : ""}`}
            aria-pressed={view === "list"}
            onClick={() => setView("list")}
          >
            <List size={14} aria-hidden="true" />
            Ledger
          </button>
          <button
            type="button"
            className={`view-toggle-btn${view === "grid" ? " is-active" : ""}`}
            aria-pressed={view === "grid"}
            onClick={() => setView("grid")}
          >
            <LayoutGrid size={14} aria-hidden="true" />
            Plates
          </button>
        </div>
      </div>

      <div className="tab-strip" role="tablist" aria-label="Filter by subject category">
        <button
          type="button"
          role="tab"
          aria-selected={categoryId === ""}
          className={`tab-btn${categoryId === "" ? " is-active" : ""}`}
          onClick={() => setCategoryId("")}
        >
          All subjects
        </button>
        {categories.map((cat) => (
          <button
            key={cat.id}
            type="button"
            role="tab"
            aria-selected={String(cat.id) === categoryId}
            className={`tab-btn${String(cat.id) === categoryId ? " is-active" : ""}`}
            onClick={() => setCategoryId(String(cat.id))}
          >
            {cat.name}
          </button>
        ))}
      </div>

      {loading ? (
        <LoadingSkeleton rows={7} />
      ) : error && books.length === 0 ? (
        <ErrorState message={error} onRetry={loadCatalog} />
      ) : books.length === 0 ? (
        <EmptyState
          title="No matching titles"
          description="Try clearing the search query or switching to all subjects."
          action={
            <button
              type="button"
              className="btn btn--sm"
              onClick={() => {
                setQ("");
                setCategoryId("");
                setAvailability("all");
              }}
            >
              Reset filters
            </button>
          }
        />
      ) : view === "list" ? (
        <div className="table-scroll">
          <table className="ledger">
            <thead>
              <tr>
                <th>Call no.</th>
                <th>Title and author</th>
                <th>Subject</th>
                <th className="num">Year</th>
                <th className="num">Copies</th>
                <th>State</th>
                <th className="num">Action</th>
              </tr>
            </thead>
            <tbody>
              {books.map((book) => (
                <tr
                  key={book.id}
                  className="is-clickable"
                  onClick={() => setSelectedBookId(book.id)}
                >
                  <td className="mono">{book.call_number}</td>
                  <td>
                    <div className="book-title-cell">{book.title}</div>
                    <div className="book-author-sub">{book.author}</div>
                  </td>
                  <td>{book.category_name}</td>
                  <td className="num">{book.published_year}</td>
                  <td className="num">
                    {book.available_copies} / {book.total_copies}
                  </td>
                  <td>
                    <StatePill tone={book.available_copies > 0 ? "in" : "out"}>
                      {book.available_copies > 0 ? "In" : "Out"}
                    </StatePill>
                  </td>
                  <td className="num">
                    {book.available_copies > 0 ? (
                      <button
                        type="button"
                        className="btn btn--sm btn--primary"
                        disabled={quickBusyId === book.id}
                        onClick={(e) => handleQuickBorrow(e, book)}
                      >
                        {quickBusyId === book.id ? "..." : "Borrow"}
                      </button>
                    ) : (
                      <button
                        type="button"
                        className="btn btn--sm"
                        onClick={(e) => {
                          e.stopPropagation();
                          setSelectedBookId(book.id);
                        }}
                      >
                        Reserve
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="catalog-grid">
          {books.map((book) => (
            <button
              key={book.id}
              type="button"
              className="catalog-item"
              onClick={() => setSelectedBookId(book.id)}
            >
              <BookCoverPlate book={book} />
              <div className="catalog-item-meta">
                <div>
                  <div className="book-title-cell">{book.title}</div>
                  <div className="book-author-sub">{book.author}</div>
                </div>
                <StatePill tone={book.available_copies > 0 ? "in" : "out"}>
                  {book.available_copies > 0
                    ? `In (${book.available_copies})`
                    : "Out"}
                </StatePill>
              </div>
            </button>
          ))}
        </div>
      )}

      <BookDrawer
        bookId={selectedBookId}
        user={user}
        publicSettings={publicSettings}
        onClose={() => setSelectedBookId(null)}
        onUpdated={loadCatalog}
      />
    </div>
  );
}
