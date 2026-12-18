def _login_headers(client, email: str, password: str) -> dict[str, str]:
    resp = client.post(
        "/api/v1/auth/login",
        json={"email": email, "password": password},
    )
    assert resp.status_code == 200, resp.text
    token = resp.json()["access_token"]
    return {"Authorization": f"Bearer {token}"}


def test_health_and_public_settings(client):
    health = client.get("/api/health")
    assert health.status_code == 200
    assert health.json()["status"] == "ok"

    settings = client.get("/api/v1/settings/public")
    assert settings.status_code == 200
    data = settings.json()
    assert data["library_name"] == "BiblioShelf — UITM Library"
    assert data["max_active_loans_per_user"] == 3
    assert data["allow_self_registration"] is True


def test_auth_register_login_logout_and_role_guards(client):
    # Unauthenticated check
    assert client.get("/api/v1/auth/me").status_code == 401
    assert client.get("/api/v1/admin/overview").status_code == 401

    # Register new member
    reg = client.post(
        "/api/v1/auth/register",
        json={
            "email": "elena@uitm.edu",
            "full_name": "Elena Nowak",
            "student_id": "74100",
            "password": "Password123!",
        },
    )
    assert reg.status_code == 201, reg.text
    body = reg.json()
    assert body["user"]["role"] == "member"
    assert body["user"]["card_number"] == "USR-74100"
    member_headers = {"Authorization": f"Bearer {body['access_token']}"}

    me = client.get("/api/v1/auth/me", headers=member_headers)
    assert me.status_code == 200
    assert me.json()["email"] == "elena@uitm.edu"

    # Member cannot access admin endpoints
    assert client.get("/api/v1/admin/overview", headers=member_headers).status_code == 403
    assert client.patch(
        "/api/v1/admin/settings",
        headers=member_headers,
        json={"max_active_loans_per_user": 10},
    ).status_code == 403

    # Logout works
    assert client.post("/api/v1/auth/logout", headers=member_headers).status_code == 200


def test_catalog_search_filters_and_admin_crud(client):
    all_books = client.get("/api/v1/books")
    assert all_books.status_code == 200
    assert len(all_books.json()) == 18

    search = client.get("/api/v1/books", params={"q": "Kleppmann"})
    assert search.status_code == 200
    assert len(search.json()) == 1
    assert "Designing Data-Intensive" in search.json()[0]["title"]

    out_books = client.get("/api/v1/books", params={"availability": "out"})
    assert out_books.status_code == 200
    assert len(out_books.json()) == 2

    admin_headers = _login_headers(client, "admin@biblioshelf.edu", "Admin123!")

    # Create category
    cat_resp = client.post(
        "/api/v1/categories",
        headers=admin_headers,
        json={"name": "Networking", "description": "TCP/IP and distributed protocols."},
    )
    assert cat_resp.status_code == 201
    cat_id = cat_resp.json()["id"]

    # Create book
    book_resp = client.post(
        "/api/v1/books",
        headers=admin_headers,
        json={
            "title": "Computer Networking: A Top-Down Approach",
            "author": "James F. Kurose, Keith W. Ross",
            "isbn": "978-0-13-359414-0",
            "call_number": "TK5105.5 .K87",
            "published_year": 2021,
            "publisher": "Pearson",
            "pages": 864,
            "description": "Layered internet architecture and transport protocols.",
            "total_copies": 4,
            "category_id": cat_id,
        },
    )
    assert book_resp.status_code == 201
    new_book_id = book_resp.json()["id"]

    # Update book copies
    patch_resp = client.patch(
        f"/api/v1/books/{new_book_id}",
        headers=admin_headers,
        json={"total_copies": 6},
    )
    assert patch_resp.status_code == 200
    assert patch_resp.json()["available_copies"] == 6

    # Delete book & empty category
    assert client.delete(f"/api/v1/books/{new_book_id}", headers=admin_headers).status_code == 204
    assert client.delete(f"/api/v1/categories/{cat_id}", headers=admin_headers).status_code == 204


def test_circulation_borrow_return_and_reservations(client):
    member_headers = _login_headers(client, "maksym@biblioshelf.edu", "Member123!")
    books = client.get("/api/v1/books").json()

    avail_book = next(b for b in books if b["title"] == "Clean Architecture")
    out_book = next(b for b in books if b["title"] == "Introduction to Algorithms")

    # Borrow available book
    borrow = client.post(
        "/api/v1/loans/borrow",
        headers=member_headers,
        json={"book_id": avail_book["id"]},
    )
    assert borrow.status_code == 201
    loan_id = borrow.json()["id"]

    # Duplicate active loan rejected
    dup = client.post(
        "/api/v1/loans/borrow",
        headers=member_headers,
        json={"book_id": avail_book["id"]},
    )
    assert dup.status_code == 400

    # Reserve checked-out book
    res = client.post(
        "/api/v1/reservations",
        headers=member_headers,
        json={"book_id": out_book["id"]},
    )
    assert res.status_code == 201
    res_id = res.json()["id"]
    assert res.json()["queue_position"] == 1

    # Return loan
    ret = client.post(f"/api/v1/loans/{loan_id}/return", headers=member_headers)
    assert ret.status_code == 200
    assert ret.json()["status"] == "returned"

    # Cancel reservation
    cancel = client.delete(f"/api/v1/reservations/{res_id}", headers=member_headers)
    assert cancel.status_code == 200
    assert cancel.json()["status"] == "cancelled"


def test_live_admin_configuration_enforcement(client):
    admin_headers = _login_headers(client, "admin@biblioshelf.edu", "Admin123!")
    member_headers = _login_headers(client, "maksym@biblioshelf.edu", "Member123!")

    # Maksym starts with 1 active seeded loan. Set max_active_loans_per_user to 1.
    upd = client.patch(
        "/api/v1/admin/settings",
        headers=admin_headers,
        json={
            "library_name": "UITM Central Shelf",
            "max_active_loans_per_user": 1,
            "allow_self_registration": False,
        },
    )
    assert upd.status_code == 200

    # Public settings update immediately
    pub = client.get("/api/v1/settings/public").json()
    assert pub["library_name"] == "UITM Central Shelf"
    assert pub["max_active_loans_per_user"] == 1
    assert pub["allow_self_registration"] is False

    # 2nd simultaneous loan for Maksym is immediately blocked
    avail_book = next(
        b for b in client.get("/api/v1/books").json() if b["title"] == "Database Internals"
    )
    blocked_borrow = client.post(
        "/api/v1/loans/borrow",
        headers=member_headers,
        json={"book_id": avail_book["id"]},
    )
    assert blocked_borrow.status_code == 400
    assert "Loan limit reached" in blocked_borrow.json()["detail"]

    # Self-registration is immediately blocked
    blocked_reg = client.post(
        "/api/v1/auth/register",
        json={
            "email": "blocked@uitm.edu",
            "full_name": "Blocked User",
            "password": "Password123!",
        },
    )
    assert blocked_reg.status_code == 403


def test_admin_user_management_and_self_lockout_guard(client):
    admin_headers = _login_headers(client, "admin@biblioshelf.edu", "Admin123!")
    users = client.get("/api/v1/admin/users", headers=admin_headers).json()
    admin_user = next(u for u in users if u["email"] == "admin@biblioshelf.edu")
    sviatoslav = next(u for u in users if u["email"] == "sviatoslav@biblioshelf.edu")

    # Last active admin cannot demote or deactivate themselves
    assert (
        client.patch(
            f"/api/v1/admin/users/{admin_user['id']}",
            headers=admin_headers,
            json={"role": "member"},
        ).status_code
        == 400
    )

    # Admin suspends Sviatoslav -> login immediately returns 403
    deact = client.patch(
        f"/api/v1/admin/users/{sviatoslav['id']}",
        headers=admin_headers,
        json={"is_active": False},
    )
    assert deact.status_code == 200
    assert deact.json()["is_active"] is False

    login_attempt = client.post(
        "/api/v1/auth/login",
        json={"email": "sviatoslav@biblioshelf.edu", "password": "Member123!"},
    )
    assert login_attempt.status_code == 403

    # Admin creates a new staff/member account
    created = client.post(
        "/api/v1/admin/users",
        headers=admin_headers,
        json={
            "email": "assistant@biblioshelf.edu",
            "full_name": "Marek Zielinski",
            "password": "Password123!",
            "role": "admin",
        },
    )
    assert created.status_code == 201
    assert created.json()["role"] == "admin"


def test_reviews_and_audit_logs(client):
    member_headers = _login_headers(client, "maksym@biblioshelf.edu", "Member123!")
    admin_headers = _login_headers(client, "admin@biblioshelf.edu", "Admin123!")
    book = next(
        b for b in client.get("/api/v1/books").json() if b["title"] == "Exhalation"
    )

    rev = client.post(
        f"/api/v1/books/{book['id']}/reviews",
        headers=member_headers,
        json={"rating": 5, "comment": "Quiet, rigorous speculative stories."},
    )
    assert rev.status_code == 201
    rev_id = rev.json()["id"]

    detail = client.get(f"/api/v1/books/{book['id']}", headers=member_headers).json()
    assert detail["average_rating"] == 5.0
    assert detail["review_count"] == 1

    # Audit log captures review creation
    logs = client.get("/api/v1/admin/audit-logs", headers=admin_headers).json()
    assert any(l["action"] == "create_review" for l in logs)

    # Delete review
    assert client.delete(f"/api/v1/reviews/{rev_id}", headers=member_headers).status_code == 204
