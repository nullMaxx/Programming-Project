const TOKEN_KEY = "biblioshelf_token";

export function getStoredToken() {
  return localStorage.getItem(TOKEN_KEY);
}

export function setStoredToken(token) {
  if (token) {
    localStorage.setItem(TOKEN_KEY, token);
  } else {
    localStorage.removeItem(TOKEN_KEY);
  }
}

async function request(path, options = {}) {
  const token = getStoredToken();
  const headers = {
    ...(options.body ? { "Content-Type": "application/json" } : {}),
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...(options.headers || {}),
  };

  const response = await fetch(path, {
    ...options,
    headers,
    body: options.body ? JSON.stringify(options.body) : undefined,
  });

  if (response.status === 204) {
    return null;
  }

  let data = null;
  const contentType = response.headers.get("content-type") || "";
  if (contentType.includes("application/json")) {
    data = await response.json();
  } else {
    const text = await response.text();
    data = text ? { detail: text } : null;
  }

  if (!response.ok) {
    const message =
      (data && (data.detail || data.message)) ||
      `Request failed (${response.status})`;
    const err = new Error(typeof message === "string" ? message : JSON.stringify(message));
    err.status = response.status;
    throw err;
  }

  return data;
}

export const api = {
  getPublicSettings: () => request("/api/v1/settings/public"),
  login: (payload) => request("/api/v1/auth/login", { method: "POST", body: payload }),
  register: (payload) => request("/api/v1/auth/register", { method: "POST", body: payload }),
  logout: () => request("/api/v1/auth/logout", { method: "POST" }),
  me: () => request("/api/v1/auth/me"),

  listCategories: () => request("/api/v1/categories"),
  createCategory: (payload) => request("/api/v1/categories", { method: "POST", body: payload }),
  deleteCategory: (id) => request(`/api/v1/categories/${id}`, { method: "DELETE" }),

  listBooks: (params = {}) => {
    const qs = new URLSearchParams();
    if (params.q) qs.set("q", params.q);
    if (params.category_id) qs.set("category_id", String(params.category_id));
    if (params.availability) qs.set("availability", params.availability);
    if (params.sort) qs.set("sort", params.sort);
    if (params.include_archived) qs.set("include_archived", "true");
    const suffix = qs.toString() ? `?${qs.toString()}` : "";
    return request(`/api/v1/books${suffix}`);
  },
  getBook: (id) => request(`/api/v1/books/${id}`),
  createBook: (payload) => request("/api/v1/books", { method: "POST", body: payload }),
  updateBook: (id, payload) => request(`/api/v1/books/${id}`, { method: "PATCH", body: payload }),
  deleteBook: (id) => request(`/api/v1/books/${id}`, { method: "DELETE" }),

  listMyLoans: () => request("/api/v1/loans/me"),
  borrowBook: (book_id) => request("/api/v1/loans/borrow", { method: "POST", body: { book_id } }),
  returnLoan: (loan_id) => request(`/api/v1/loans/${loan_id}/return`, { method: "POST" }),

  listMyReservations: () => request("/api/v1/reservations/me"),
  createReservation: (book_id) =>
    request("/api/v1/reservations", { method: "POST", body: { book_id } }),
  cancelReservation: (id) =>
    request(`/api/v1/reservations/${id}`, { method: "DELETE" }),

  listReviews: (book_id) => request(`/api/v1/books/${book_id}/reviews`),
  upsertReview: (book_id, payload) =>
    request(`/api/v1/books/${book_id}/reviews`, { method: "POST", body: payload }),
  deleteReview: (review_id) =>
    request(`/api/v1/reviews/${review_id}`, { method: "DELETE" }),

  getAdminOverview: () => request("/api/v1/admin/overview"),
  listAdminLoans: (params = {}) => {
    const qs = new URLSearchParams();
    if (params.status) qs.set("status", params.status);
    if (params.q) qs.set("q", params.q);
    const suffix = qs.toString() ? `?${qs.toString()}` : "";
    return request(`/api/v1/admin/loans${suffix}`);
  },
  adminReturnLoan: (loan_id) =>
    request(`/api/v1/admin/loans/${loan_id}/return`, { method: "POST" }),
  listAdminUsers: () => request("/api/v1/admin/users"),
  createAdminUser: (payload) =>
    request("/api/v1/admin/users", { method: "POST", body: payload }),
  updateAdminUser: (id, payload) =>
    request(`/api/v1/admin/users/${id}`, { method: "PATCH", body: payload }),
  getAdminSettings: () => request("/api/v1/admin/settings"),
  updateAdminSettings: (payload) =>
    request("/api/v1/admin/settings", { method: "PATCH", body: payload }),
  listAuditLogs: (limit = 100) =>
    request(`/api/v1/admin/audit-logs?limit=${limit}`),
};
