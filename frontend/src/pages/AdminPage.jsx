import { useCallback, useEffect, useState } from "react";
import { Pencil, Plus, Save, Trash2, Undo2 } from "lucide-react";
import { api } from "../lib/api";
import { useAuth } from "../context/AuthContext";
import { StatePill } from "../components/StatePill";
import { EmptyState, ErrorState, LoadingSkeleton } from "../components/States";

const ADMIN_TABS = [
  { id: "overview", label: "Overview" },
  { id: "catalog", label: "Catalog & categories" },
  { id: "loans", label: "Loans" },
  { id: "users", label: "Users" },
  { id: "settings", label: "Settings" },
  { id: "audit", label: "Audit log" },
];

function readTabFromUrl() {
  const tab = new URLSearchParams(window.location.search).get("tab");
  return ADMIN_TABS.some((t) => t.id === tab) ? tab : "overview";
}

function formatDate(iso) {
  if (!iso) return "—";
  return new Date(iso).toLocaleDateString("en-GB", {
    year: "numeric",
    month: "short",
    day: "2-digit",
  });
}

function formatDateTime(iso) {
  if (!iso) return "—";
  return new Date(iso).toLocaleString("en-GB", {
    year: "numeric",
    month: "short",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
}

const EMPTY_BOOK_FORM = {
  title: "",
  author: "",
  isbn: "",
  call_number: "",
  published_year: 2024,
  publisher: "",
  pages: 240,
  description: "",
  total_copies: 2,
  category_id: "",
};

export function AdminPage() {
  const { user, refreshPublicSettings } = useAuth();
  const [tab, setTab] = useState(readTabFromUrl);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const [overview, setOverview] = useState(null);
  const [books, setBooks] = useState([]);
  const [categories, setCategories] = useState([]);
  const [loans, setLoans] = useState([]);
  const [loanFilter, setLoanFilter] = useState("all");
  const [loanQuery, setLoanQuery] = useState("");
  const [users, setUsers] = useState([]);
  const [auditLogs, setAuditLogs] = useState([]);

  // Book editor state
  const [editingBookId, setEditingBookId] = useState(null);
  const [bookForm, setBookForm] = useState(EMPTY_BOOK_FORM);
  const [newCategoryName, setNewCategoryName] = useState("");
  const [newCategoryDesc, setNewCategoryDesc] = useState("");

  // Create user state
  const [newUserForm, setNewUserForm] = useState({
    full_name: "",
    email: "",
    student_id: "",
    password: "",
    role: "member",
  });

  // Live system settings state
  const [settingsForm, setSettingsForm] = useState({
    library_name: "",
    max_active_loans_per_user: 3,
    default_loan_days: 14,
    reservation_hold_days: 3,
    late_fee_per_day: "0.50",
    allow_self_registration: true,
  });

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (tab === "overview") {
      params.delete("tab");
    } else {
      params.set("tab", tab);
    }
    const qs = params.toString();
    const nextUrl = qs ? `${window.location.pathname}?${qs}` : window.location.pathname;
    window.history.replaceState(null, "", nextUrl);
  }, [tab]);

  const loadTabData = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      if (tab === "overview") {
        const data = await api.getAdminOverview();
        setOverview(data);
      } else if (tab === "catalog") {
        const [bookList, catList] = await Promise.all([
          api.listBooks({ include_archived: true, sort: "title" }),
          api.listCategories(),
        ]);
        setBooks(bookList);
        setCategories(catList);
        setBookForm((prev) =>
          prev.category_id || catList.length === 0
            ? prev
            : { ...prev, category_id: String(catList[0].id) }
        );
      } else if (tab === "loans") {
        const loanList = await api.listAdminLoans({
          status: loanFilter,
          q: loanQuery.trim() || undefined,
        });
        setLoans(loanList);
      } else if (tab === "users") {
        const userList = await api.listAdminUsers();
        setUsers(userList);
      } else if (tab === "settings") {
        const rows = await api.getAdminSettings();
        const byKey = Object.fromEntries(rows.map((r) => [r.key, r.value]));
        setSettingsForm({
          library_name: byKey.library_name || "",
          max_active_loans_per_user: Number(byKey.max_active_loans_per_user || 3),
          default_loan_days: Number(byKey.default_loan_days || 14),
          reservation_hold_days: Number(byKey.reservation_hold_days || 3),
          late_fee_per_day: byKey.late_fee_per_day || "0.50",
          allow_self_registration: byKey.allow_self_registration === "true",
        });
      } else if (tab === "audit") {
        const logs = await api.listAuditLogs(100);
        setAuditLogs(logs);
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [tab, loanFilter, loanQuery]);

  useEffect(() => {
    loadTabData();
  }, [loadTabData]);

  async function handleSaveBook(e) {
    e.preventDefault();
    setError("");
    setNotice("");
    const payload = {
      ...bookForm,
      published_year: Number(bookForm.published_year),
      pages: Number(bookForm.pages),
      total_copies: Number(bookForm.total_copies),
      category_id: Number(bookForm.category_id),
    };
    try {
      if (editingBookId) {
        await api.updateBook(editingBookId, payload);
        setNotice(`Updated "${payload.title}".`);
      } else {
        await api.createBook(payload);
        setNotice(`Added "${payload.title}" to the catalog.`);
      }
      setEditingBookId(null);
      setBookForm({
        ...EMPTY_BOOK_FORM,
        category_id: categories[0] ? String(categories[0].id) : "",
      });
      await loadTabData();
    } catch (err) {
      setError(err.message);
    }
  }

  function startEditBook(book) {
    setEditingBookId(book.id);
    setBookForm({
      title: book.title,
      author: book.author,
      isbn: book.isbn,
      call_number: book.call_number,
      published_year: book.published_year,
      publisher: book.publisher,
      pages: book.pages,
      description: book.description,
      total_copies: book.total_copies,
      category_id: String(book.category_id),
    });
  }

  async function handleDeleteBook(book) {
    setError("");
    setNotice("");
    try {
      await api.deleteBook(book.id);
      setNotice(`Removed "${book.title}".`);
      await loadTabData();
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleAddCategory(e) {
    e.preventDefault();
    setError("");
    setNotice("");
    try {
      await api.createCategory({
        name: newCategoryName,
        description: newCategoryDesc,
      });
      setNewCategoryName("");
      setNewCategoryDesc("");
      setNotice("Category added.");
      await loadTabData();
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleDeleteCategory(cat) {
    setError("");
    setNotice("");
    try {
      await api.deleteCategory(cat.id);
      setNotice(`Deleted category "${cat.name}".`);
      await loadTabData();
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleAdminReturn(loanId) {
    setError("");
    setNotice("");
    try {
      await api.adminReturnLoan(loanId);
      setNotice(`Marked loan #${loanId} as returned.`);
      await loadTabData();
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleCreateUser(e) {
    e.preventDefault();
    setError("");
    setNotice("");
    try {
      await api.createAdminUser({
        ...newUserForm,
        student_id: newUserForm.student_id || null,
      });
      setNewUserForm({
        full_name: "",
        email: "",
        student_id: "",
        password: "",
        role: "member",
      });
      setNotice("Created user account.");
      await loadTabData();
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleToggleRole(target) {
    setError("");
    setNotice("");
    const nextRole = target.role === "admin" ? "member" : "admin";
    try {
      await api.updateAdminUser(target.id, { role: nextRole });
      setNotice(`${target.full_name} is now ${nextRole}.`);
      await loadTabData();
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleToggleActive(target) {
    setError("");
    setNotice("");
    try {
      await api.updateAdminUser(target.id, { is_active: !target.is_active });
      setNotice(
        `${target.full_name} ${!target.is_active ? "reactivated" : "suspended"}.`
      );
      await loadTabData();
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleSaveSettings(e) {
    e.preventDefault();
    setError("");
    setNotice("");
    try {
      await api.updateAdminSettings({
        library_name: settingsForm.library_name,
        max_active_loans_per_user: Number(settingsForm.max_active_loans_per_user),
        default_loan_days: Number(settingsForm.default_loan_days),
        reservation_hold_days: Number(settingsForm.reservation_hold_days),
        late_fee_per_day: Number(settingsForm.late_fee_per_day),
        allow_self_registration: Boolean(settingsForm.allow_self_registration),
      });
      await refreshPublicSettings();
      setNotice("Library policies saved and enforced immediately.");
      await loadTabData();
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <div className="container">
      <div className="page-header">
        <div>
          <h1>Administration desk</h1>
          <p className="page-subtitle">
            Manage catalog holdings, circulation loans, member accounts, and live system
            configuration.
          </p>
        </div>
        <div className="mono muted">Signed in as {user.card_number}</div>
      </div>

      <div className="tab-strip" role="tablist" aria-label="Administration sections">
        {ADMIN_TABS.map((item) => (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={tab === item.id}
            className={`tab-btn${tab === item.id ? " is-active" : ""}`}
            onClick={() => {
              setTab(item.id);
              setNotice("");
              setError("");
            }}
          >
            {item.label}
          </button>
        ))}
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

      {loading ? (
        <LoadingSkeleton rows={6} />
      ) : tab === "overview" && overview ? (
        <>
          <div className="stat-grid">
            <div className="stat-well">
              <span className="stat-label">Catalog titles</span>
              <span className="stat-figure">{overview.total_books}</span>
            </div>
            <div className="stat-well">
              <span className="stat-label">Copies on shelf</span>
              <span className="stat-figure stat-figure--in">
                {overview.available_copies} / {overview.total_copies}
              </span>
            </div>
            <div className="stat-well">
              <span className="stat-label">Active loans</span>
              <span className="stat-figure">{overview.active_loans}</span>
            </div>
            <div className="stat-well">
              <span className="stat-label">Overdue loans</span>
              <span className="stat-figure">{overview.overdue_loans}</span>
            </div>
            <div className="stat-well">
              <span className="stat-label">Active members</span>
              <span className="stat-figure">
                {overview.active_members} / {overview.total_members}
              </span>
            </div>
          </div>

          <div className="section-head">
            <h2>Overdue attention list</h2>
            <span className="mono muted">{overview.overdue_loans} overdue</span>
          </div>

          {overview.overdue_items.length === 0 ? (
            <EmptyState
              title="No overdue loans"
              description="All active member loans are currently within their due dates."
            />
          ) : (
            <div className="table-scroll">
              <table className="ledger">
                <thead>
                  <tr>
                    <th>Member</th>
                    <th>Book</th>
                    <th className="num">Due date</th>
                    <th className="num">Overdue</th>
                    <th className="num">Est. fee</th>
                    <th className="num">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {overview.overdue_items.map((loan) => (
                    <tr key={loan.id}>
                      <td>
                        <div className="book-title-cell">{loan.user_name}</div>
                        <div className="book-author-sub mono">{loan.user_card_number}</div>
                      </td>
                      <td>
                        <div className="book-title-cell">{loan.book_title}</div>
                        <div className="book-author-sub mono">{loan.book_call_number}</div>
                      </td>
                      <td className="num">{formatDate(loan.due_at)}</td>
                      <td className="num">{loan.days_overdue}d</td>
                      <td className="num">${loan.estimated_late_fee.toFixed(2)}</td>
                      <td className="num">
                        <button
                          type="button"
                          className="btn btn--sm btn--primary"
                          onClick={() => handleAdminReturn(loan.id)}
                        >
                          <Undo2 size={13} aria-hidden="true" />
                          Mark returned
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <div className="section-head">
            <h2>Recent activity</h2>
            <button
              type="button"
              className="btn btn--sm"
              onClick={() => setTab("audit")}
            >
              View full log
            </button>
          </div>
          <div className="table-scroll">
            <table className="ledger">
              <thead>
                <tr>
                  <th>Time</th>
                  <th>Actor</th>
                  <th>Action</th>
                  <th>Details</th>
                </tr>
              </thead>
              <tbody>
                {overview.recent_audit_logs.map((entry) => (
                  <tr key={entry.id}>
                    <td className="mono">{formatDateTime(entry.created_at)}</td>
                    <td>{entry.actor_name}</td>
                    <td className="mono">{entry.action}</td>
                    <td>{entry.details}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      ) : tab === "catalog" ? (
        <div className="admin-split">
          <div>
            <div className="section-head" style={{ marginTop: 0 }}>
              <h2>Catalog holdings</h2>
              <span className="mono muted">{books.length} books</span>
            </div>
            <div className="table-scroll">
              <table className="ledger">
                <thead>
                  <tr>
                    <th>Call no.</th>
                    <th>Title and author</th>
                    <th className="num">Copies</th>
                    <th className="num">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {books.map((book) => (
                    <tr key={book.id}>
                      <td className="mono">{book.call_number}</td>
                      <td>
                        <div className="book-title-cell">{book.title}</div>
                        <div className="book-author-sub">{book.author}</div>
                      </td>
                      <td className="num">
                        {book.available_copies}/{book.total_copies}
                      </td>
                      <td className="num">
                        <div className="inline-actions" style={{ justifyContent: "flex-end" }}>
                          <button
                            type="button"
                            className="btn btn--sm"
                            aria-label={`Edit ${book.title}`}
                            onClick={() => startEditBook(book)}
                          >
                            <Pencil size={13} aria-hidden="true" />
                            Edit
                          </button>
                          <button
                            type="button"
                            className="btn btn--sm btn--danger"
                            aria-label={`Delete ${book.title}`}
                            onClick={() => handleDeleteBook(book)}
                          >
                            <Trash2 size={13} aria-hidden="true" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="auth-form-stack">
            <form className="well auth-form-stack" onSubmit={handleSaveBook}>
              <div className="inline-actions" style={{ justifyContent: "space-between" }}>
                <h3>{editingBookId ? "Edit book record" : "Add new book"}</h3>
                {editingBookId ? (
                  <button
                    type="button"
                    className="btn btn--sm"
                    onClick={() => {
                      setEditingBookId(null);
                      setBookForm({
                        ...EMPTY_BOOK_FORM,
                        category_id: categories[0] ? String(categories[0].id) : "",
                      });
                    }}
                  >
                    Cancel edit
                  </button>
                ) : null}
              </div>

              <div className="field">
                <label className="field-label" htmlFor="bk-title">Title</label>
                <input
                  id="bk-title"
                  className="input"
                  required
                  value={bookForm.title}
                  onChange={(e) => setBookForm({ ...bookForm, title: e.target.value })}
                />
              </div>

              <div className="field">
                <label className="field-label" htmlFor="bk-author">Author</label>
                <input
                  id="bk-author"
                  className="input"
                  required
                  value={bookForm.author}
                  onChange={(e) => setBookForm({ ...bookForm, author: e.target.value })}
                />
              </div>

              <div className="form-grid-2">
                <div className="field">
                  <label className="field-label" htmlFor="bk-isbn">ISBN</label>
                  <input
                    id="bk-isbn"
                    className="input mono"
                    required
                    value={bookForm.isbn}
                    onChange={(e) => setBookForm({ ...bookForm, isbn: e.target.value })}
                  />
                </div>
                <div className="field">
                  <label className="field-label" htmlFor="bk-call">Call number</label>
                  <input
                    id="bk-call"
                    className="input mono"
                    required
                    value={bookForm.call_number}
                    onChange={(e) => setBookForm({ ...bookForm, call_number: e.target.value })}
                  />
                </div>
              </div>

              <div className="form-grid-2">
                <div className="field">
                  <label className="field-label" htmlFor="bk-cat">Category</label>
                  <select
                    id="bk-cat"
                    className="select"
                    required
                    value={bookForm.category_id}
                    onChange={(e) => setBookForm({ ...bookForm, category_id: e.target.value })}
                  >
                    {categories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="field">
                  <label className="field-label" htmlFor="bk-copies">Total copies</label>
                  <input
                    id="bk-copies"
                    className="input mono"
                    type="number"
                    min={1}
                    max={200}
                    required
                    value={bookForm.total_copies}
                    onChange={(e) => setBookForm({ ...bookForm, total_copies: e.target.value })}
                  />
                </div>
              </div>

              <div className="form-grid-2">
                <div className="field">
                  <label className="field-label" htmlFor="bk-year">Year</label>
                  <input
                    id="bk-year"
                    className="input mono"
                    type="number"
                    min={1450}
                    max={2100}
                    required
                    value={bookForm.published_year}
                    onChange={(e) =>
                      setBookForm({ ...bookForm, published_year: e.target.value })
                    }
                  />
                </div>
                <div className="field">
                  <label className="field-label" htmlFor="bk-pages">Pages</label>
                  <input
                    id="bk-pages"
                    className="input mono"
                    type="number"
                    min={1}
                    required
                    value={bookForm.pages}
                    onChange={(e) => setBookForm({ ...bookForm, pages: e.target.value })}
                  />
                </div>
              </div>

              <div className="field">
                <label className="field-label" htmlFor="bk-pub">Publisher</label>
                <input
                  id="bk-pub"
                  className="input"
                  value={bookForm.publisher}
                  onChange={(e) => setBookForm({ ...bookForm, publisher: e.target.value })}
                />
              </div>

              <div className="field">
                <label className="field-label" htmlFor="bk-desc">Description</label>
                <textarea
                  id="bk-desc"
                  className="textarea"
                  value={bookForm.description}
                  onChange={(e) => setBookForm({ ...bookForm, description: e.target.value })}
                />
              </div>

              <button type="submit" className="btn btn--primary">
                <Plus size={15} aria-hidden="true" />
                {editingBookId ? "Save book changes" : "Add book to catalog"}
              </button>
            </form>

            <div className="well auth-form-stack">
              <h3>Categories</h3>
              <form className="auth-form-stack" onSubmit={handleAddCategory}>
                <div className="field">
                  <label className="field-label" htmlFor="cat-name">New category name</label>
                  <input
                    id="cat-name"
                    className="input"
                    required
                    placeholder="e.g. Artificial Intelligence"
                    value={newCategoryName}
                    onChange={(e) => setNewCategoryName(e.target.value)}
                  />
                </div>
                <div className="field">
                  <label className="field-label" htmlFor="cat-desc">Description</label>
                  <input
                    id="cat-desc"
                    className="input"
                    placeholder="Short shelf note"
                    value={newCategoryDesc}
                    onChange={(e) => setNewCategoryDesc(e.target.value)}
                  />
                </div>
                <button type="submit" className="btn btn--sm btn--primary">
                  Add category
                </button>
              </form>

              <table className="ledger">
                <thead>
                  <tr>
                    <th>Name</th>
                    <th className="num">Books</th>
                    <th className="num">Remove</th>
                  </tr>
                </thead>
                <tbody>
                  {categories.map((cat) => (
                    <tr key={cat.id}>
                      <td>{cat.name}</td>
                      <td className="num">{cat.book_count}</td>
                      <td className="num">
                        <button
                          type="button"
                          className="btn btn--sm"
                          disabled={cat.book_count > 0}
                          title={
                            cat.book_count > 0
                              ? "Move or remove books in this category first"
                              : "Delete category"
                          }
                          onClick={() => handleDeleteCategory(cat)}
                        >
                          <Trash2 size={13} aria-hidden="true" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      ) : tab === "loans" ? (
        <>
          <div className="filter-bar">
            <input
              type="search"
              className="input"
              aria-label="Filter loans by member or book"
              placeholder="Filter by member name, card number, or book title"
              value={loanQuery}
              onChange={(e) => setLoanQuery(e.target.value)}
            />
            <select
              className="select"
              aria-label="Filter loans by status"
              value={loanFilter}
              onChange={(e) => setLoanFilter(e.target.value)}
            >
              <option value="all">All loans</option>
              <option value="active">Active</option>
              <option value="overdue">Overdue</option>
              <option value="returned">Returned</option>
            </select>
          </div>

          {loans.length === 0 ? (
            <EmptyState
              title="No matching loans"
              description="Try switching the loan status filter or clearing the search term."
            />
          ) : (
            <div className="table-scroll">
              <table className="ledger">
                <thead>
                  <tr>
                    <th>Member</th>
                    <th>Book</th>
                    <th className="num">Borrowed</th>
                    <th className="num">Due date</th>
                    <th>State</th>
                    <th className="num">Late fee</th>
                    <th className="num">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {loans.map((loan) => (
                    <tr key={loan.id}>
                      <td>
                        <div className="book-title-cell">{loan.user_name}</div>
                        <div className="book-author-sub mono">{loan.user_card_number}</div>
                      </td>
                      <td>
                        <div className="book-title-cell">{loan.book_title}</div>
                        <div className="book-author-sub mono">{loan.book_call_number}</div>
                      </td>
                      <td className="num">{formatDate(loan.borrowed_at)}</td>
                      <td className="num">{formatDate(loan.due_at)}</td>
                      <td>
                        {loan.status === "returned" ? (
                          <StatePill tone="out">Returned</StatePill>
                        ) : loan.is_overdue ? (
                          <StatePill tone="danger">
                            Overdue {loan.days_overdue}d
                          </StatePill>
                        ) : (
                          <StatePill tone="in">Active</StatePill>
                        )}
                      </td>
                      <td className="num">
                        {loan.estimated_late_fee > 0
                          ? `$${loan.estimated_late_fee.toFixed(2)}`
                          : "$0.00"}
                      </td>
                      <td className="num">
                        {loan.status === "active" ? (
                          <button
                            type="button"
                            className="btn btn--sm btn--primary"
                            onClick={() => handleAdminReturn(loan.id)}
                          >
                            Mark returned
                          </button>
                        ) : (
                          <span className="muted mono">{formatDate(loan.returned_at)}</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      ) : tab === "users" ? (
        <div className="admin-split">
          <div className="table-scroll">
            <table className="ledger">
              <thead>
                <tr>
                  <th>Member</th>
                  <th>Card</th>
                  <th>Role</th>
                  <th>Status</th>
                  <th className="num">Loans</th>
                  <th className="num">Manage</th>
                </tr>
              </thead>
              <tbody>
                {users.map((u) => (
                  <tr key={u.id}>
                    <td>
                      <div className="book-title-cell">{u.full_name}</div>
                      <div className="book-author-sub">{u.email}</div>
                    </td>
                    <td className="mono">{u.card_number}</td>
                    <td>
                      <StatePill tone={u.role === "admin" ? "ink" : "neutral"}>
                        {u.role}
                      </StatePill>
                    </td>
                    <td>
                      <StatePill tone={u.is_active ? "in" : "danger"}>
                        {u.is_active ? "Active" : "Suspended"}
                      </StatePill>
                    </td>
                    <td className="num">{u.active_loans_count}</td>
                    <td className="num">
                      <div className="inline-actions" style={{ justifyContent: "flex-end" }}>
                        <button
                          type="button"
                          className="btn btn--sm"
                          onClick={() => handleToggleRole(u)}
                        >
                          {u.role === "admin" ? "Make member" : "Make admin"}
                        </button>
                        <button
                          type="button"
                          className="btn btn--sm"
                          disabled={u.id === user.id}
                          onClick={() => handleToggleActive(u)}
                        >
                          {u.is_active ? "Suspend" : "Activate"}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <form className="well auth-form-stack" onSubmit={handleCreateUser}>
            <h3>Create account</h3>
            <div className="field">
              <label className="field-label" htmlFor="nu-name">Full name</label>
              <input
                id="nu-name"
                className="input"
                required
                value={newUserForm.full_name}
                onChange={(e) =>
                  setNewUserForm({ ...newUserForm, full_name: e.target.value })
                }
              />
            </div>
            <div className="field">
              <label className="field-label" htmlFor="nu-email">Email</label>
              <input
                id="nu-email"
                className="input"
                type="email"
                required
                value={newUserForm.email}
                onChange={(e) =>
                  setNewUserForm({ ...newUserForm, email: e.target.value })
                }
              />
            </div>
            <div className="form-grid-2">
              <div className="field">
                <label className="field-label" htmlFor="nu-sid">Student ID</label>
                <input
                  id="nu-sid"
                  className="input mono"
                  value={newUserForm.student_id}
                  onChange={(e) =>
                    setNewUserForm({ ...newUserForm, student_id: e.target.value })
                  }
                />
              </div>
              <div className="field">
                <label className="field-label" htmlFor="nu-role">Role</label>
                <select
                  id="nu-role"
                  className="select"
                  value={newUserForm.role}
                  onChange={(e) =>
                    setNewUserForm({ ...newUserForm, role: e.target.value })
                  }
                >
                  <option value="member">Member</option>
                  <option value="admin">Admin</option>
                </select>
              </div>
            </div>
            <div className="field">
              <label className="field-label" htmlFor="nu-pass">Temporary password</label>
              <input
                id="nu-pass"
                className="input"
                type="password"
                required
                minLength={6}
                value={newUserForm.password}
                onChange={(e) =>
                  setNewUserForm({ ...newUserForm, password: e.target.value })
                }
              />
            </div>
            <button type="submit" className="btn btn--primary">
              <Plus size={15} aria-hidden="true" />
              Create account
            </button>
          </form>
        </div>
      ) : tab === "settings" ? (
        <form
          className="well auth-form-stack"
          style={{ maxWidth: "680px" }}
          onSubmit={handleSaveSettings}
        >
          <div>
            <h3>Live application policy</h3>
            <p className="muted" style={{ fontSize: "var(--text-sm)" }}>
              Changes saved here take effect immediately across sign-up, borrowing limits, and due
              date calculation.
            </p>
          </div>

          <div className="field">
            <label className="field-label" htmlFor="set-libname">Library name</label>
            <input
              id="set-libname"
              className="input"
              required
              minLength={2}
              value={settingsForm.library_name}
              onChange={(e) =>
                setSettingsForm({ ...settingsForm, library_name: e.target.value })
              }
            />
          </div>

          <div className="form-grid-2">
            <div className="field">
              <label className="field-label" htmlFor="set-maxloans">
                Max active loans per user
              </label>
              <input
                id="set-maxloans"
                className="input mono"
                type="number"
                min={1}
                max={20}
                required
                value={settingsForm.max_active_loans_per_user}
                onChange={(e) =>
                  setSettingsForm({
                    ...settingsForm,
                    max_active_loans_per_user: e.target.value,
                  })
                }
              />
            </div>

            <div className="field">
              <label className="field-label" htmlFor="set-loandays">
                Default loan period (days)
              </label>
              <input
                id="set-loandays"
                className="input mono"
                type="number"
                min={1}
                max={90}
                required
                value={settingsForm.default_loan_days}
                onChange={(e) =>
                  setSettingsForm({
                    ...settingsForm,
                    default_loan_days: e.target.value,
                  })
                }
              />
            </div>
          </div>

          <div className="form-grid-2">
            <div className="field">
              <label className="field-label" htmlFor="set-holddays">
                Reservation hold window (days)
              </label>
              <input
                id="set-holddays"
                className="input mono"
                type="number"
                min={1}
                max={30}
                required
                value={settingsForm.reservation_hold_days}
                onChange={(e) =>
                  setSettingsForm({
                    ...settingsForm,
                    reservation_hold_days: e.target.value,
                  })
                }
              />
            </div>

            <div className="field">
              <label className="field-label" htmlFor="set-fee">
                Late fee per day ($)
              </label>
              <input
                id="set-fee"
                className="input mono"
                type="number"
                step="0.10"
                min={0}
                max={50}
                required
                value={settingsForm.late_fee_per_day}
                onChange={(e) =>
                  setSettingsForm({
                    ...settingsForm,
                    late_fee_per_day: e.target.value,
                  })
                }
              />
            </div>
          </div>

          <label className="checkbox-row" htmlFor="set-selfreg">
            <input
              id="set-selfreg"
              type="checkbox"
              checked={settingsForm.allow_self_registration}
              onChange={(e) =>
                setSettingsForm({
                  ...settingsForm,
                  allow_self_registration: e.target.checked,
                })
              }
            />
            <div>
              <strong>Allow member self-registration</strong>
              <div className="muted" style={{ fontSize: "var(--text-xs)" }}>
                When unchecked, new visitors cannot register themselves on the sign-in screen.
              </div>
            </div>
          </label>

          <div>
            <button type="submit" className="btn btn--primary">
              <Save size={15} aria-hidden="true" />
              Save policy settings
            </button>
          </div>
        </form>
      ) : tab === "audit" ? (
        auditLogs.length === 0 ? (
          <EmptyState
            title="No audit records yet"
            description="Circulation and administration events appear here automatically."
          />
        ) : (
          <div className="table-scroll">
            <table className="ledger">
              <thead>
                <tr>
                  <th>Timestamp</th>
                  <th>Actor</th>
                  <th>Action</th>
                  <th>Target</th>
                  <th>Details</th>
                </tr>
              </thead>
              <tbody>
                {auditLogs.map((entry) => (
                  <tr key={entry.id}>
                    <td className="mono">{formatDateTime(entry.created_at)}</td>
                    <td>{entry.actor_name}</td>
                    <td className="mono">{entry.action}</td>
                    <td className="mono">
                      {entry.entity_type} #{entry.entity_id}
                    </td>
                    <td>{entry.details}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )
      ) : (
        <ErrorState message={error || "Unable to load admin view."} onRetry={loadTabData} />
      )}
    </div>
  );
}
