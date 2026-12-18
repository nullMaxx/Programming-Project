# BiblioShelf — Library Management System

Full-stack multi-user Library Management System built for the Programming Project course at the **University of Information Technology and Management in Rzeszow (WSIiZ / UITM)**.

**Authors:**
- **Maksym Likarchuk** (73877)
- **Sviatoslav Vus** (72995)

---

## Features

- **Catalogue & Search:** Filter books by title, author, ISBN, call number, subject category, and availability; switch between ledger table and cover grid views; inspect book metadata and reader reviews.
- **Circulation & Personal Shelf:** Borrow available books, return active loans, join hold queues for checked-out books, view due dates and overdue fees, and track past borrowing history.
- **Authentication & Roles:** Registration, login, and logout with salted `scrypt` password hashing and JWT bearer authentication.
- **Administration Desk:** Manage catalog books and categories, monitor all active and overdue loans, manage user accounts and roles, inspect audit logs, and configure live library policies (loan limits, loan duration, hold window, late fees, and self-registration).

---

## Technology Stack

- **Backend (`backend/`):** Python 3.12, FastAPI, SQLAlchemy 2, SQLite, Pydantic v2, PyJWT, pytest
- **Frontend (`frontend/`):** HTML5, CSS3, JavaScript, React 19, Vite, Lucide React

---

## Demo Accounts

On first startup, the database seeds 18 books, 6 categories, sample loans/reviews, and the following accounts:

| Role | Email | Password | Card Number |
| :--- | :--- | :--- | :--- |
| Admin | `admin@biblioshelf.edu` | `Admin123!` | `LIB-0001` |
| Member | `maksym@biblioshelf.edu` | `Member123!` | `USR-73877` |
| Member | `sviatoslav@biblioshelf.edu` | `Member123!` | `USR-72995` |

---

## Setup & Running

### 1. Install dependencies

```powershell
# Backend
python -m venv backend\.venv
backend\.venv\Scripts\pip.exe install -r backend\requirements.txt

# Frontend
cd frontend
npm install
npm run build
cd ..
```

### 2. Run the application (single server)

FastAPI serves both the REST API (`/api/v1/*`, Swagger UI at `/docs`) and the built frontend (`frontend/dist/`):

```powershell
cd backend
.venv\Scripts\uvicorn.exe app.main:app --host 127.0.0.1 --port 8000
```

Open `http://127.0.0.1:8000`.

### 3. Development mode (two terminals)

```powershell
# Terminal 1 (Backend)
cd backend
.venv\Scripts\uvicorn.exe app.main:app --reload --port 8000

# Terminal 2 (Frontend)
cd frontend
npm run dev
```

Open `http://127.0.0.1:5173`.

---

## Running Tests

```powershell
backend\.venv\Scripts\pytest.exe backend\tests -v
```

---

## Project Structure

```text
.
├── backend/
│   ├── app/
│   │   ├── api/          # FastAPI route handlers
│   │   ├── core/         # Config, database, security, seed data
│   │   ├── models/       # SQLAlchemy ORM models
│   │   ├── schemas/      # Pydantic request/response schemas
│   │   ├── services/     # Business logic & policy enforcement
│   │   └── main.py       # Application entrypoint
│   ├── tests/            # API integration tests
│   └── requirements.txt
├── frontend/
│   ├── src/
│   │   ├── components/   # Reusable UI components
│   │   ├── context/      # Auth and public settings context
│   │   ├── lib/          # HTTP API client
│   │   ├── pages/        # Auth, Catalogue, My Shelf, Admin pages
│   │   └── styles/       # CSS tokens and stylesheets
│   ├── index.html
│   ├── package.json
│   └── vite.config.js
├── .gitignore
└── README.md
```
