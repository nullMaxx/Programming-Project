from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles

from app.api import admin, auth, books, circulation, reviews
from app.core.config import CORS_ORIGINS, FRONTEND_DIST_DIR
from app.core.database import Base, SessionLocal, engine
from app.core.seed import seed_database


def init_app_database() -> None:
    Base.metadata.create_all(bind=engine)
    with SessionLocal() as db:
        seed_database(db)


@asynccontextmanager
async def lifespan(_app: FastAPI):
    init_app_database()
    yield


app = FastAPI(
    title="BiblioShelf API",
    version="1.0.0",
    description="Multi-user library catalog, circulation, and administration API.",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=CORS_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/api/health", tags=["Health"])
def health_check():
    return {"status": "ok", "service": "biblioshelf-api"}


app.include_router(auth.router)
app.include_router(books.router)
app.include_router(circulation.router)
app.include_router(reviews.router)
app.include_router(admin.router)

if FRONTEND_DIST_DIR.exists():
    assets_dir = FRONTEND_DIST_DIR / "assets"
    if assets_dir.exists():
        app.mount("/assets", StaticFiles(directory=str(assets_dir)), name="assets")

    @app.get("/{full_path:path}", include_in_schema=False)
    def serve_spa(full_path: str):
        if full_path.startswith("api/") or full_path in {"docs", "redoc", "openapi.json"}:
            raise HTTPException(status_code=404, detail="Not found")
        candidate = Path(FRONTEND_DIST_DIR / full_path)
        if full_path and candidate.is_file():
            return FileResponse(candidate)
        return FileResponse(FRONTEND_DIST_DIR / "index.html")
