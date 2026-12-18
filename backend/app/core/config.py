import os
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent.parent.parent
PROJECT_ROOT = BASE_DIR.parent
DATA_DIR = BASE_DIR / "data"
DATA_DIR.mkdir(parents=True, exist_ok=True)

DEFAULT_DB_PATH = DATA_DIR / "library.db"
DATABASE_URL = os.getenv("BIBLIOSHELF_DB_URL", f"sqlite:///{DEFAULT_DB_PATH.as_posix()}")

JWT_SECRET = os.getenv(
    "BIBLIOSHELF_JWT_SECRET",
    "biblioshelf-uitm-dev-secret-change-in-production-73877-72995",
)
JWT_ALGORITHM = "HS256"
ACCESS_TOKEN_EXPIRE_MINUTES = int(os.getenv("BIBLIOSHELF_TOKEN_EXPIRE_MINUTES", "480"))

CORS_ORIGINS = [
    origin.strip()
    for origin in os.getenv(
        "BIBLIOSHELF_CORS_ORIGINS",
        "http://localhost:5173,http://127.0.0.1:5173,http://localhost:8000,http://127.0.0.1:8000",
    ).split(",")
    if origin.strip()
]

FRONTEND_DIST_DIR = PROJECT_ROOT / "frontend" / "dist"
