from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.api.deps import get_optional_user, require_admin
from app.core.database import get_db
from app.models.models import User
from app.schemas.schemas import (
    BookCreateRequest,
    BookDetailOut,
    BookSummaryOut,
    BookUpdateRequest,
    CategoryCreateRequest,
    CategoryOut,
)
from app.services import catalog_service

router = APIRouter(prefix="/api/v1", tags=["Catalog"])


@router.get("/categories", response_model=list[CategoryOut])
def get_categories(db: Session = Depends(get_db)):
    return catalog_service.list_categories(db)


@router.post("/categories", response_model=CategoryOut, status_code=201)
def create_category(
    payload: CategoryCreateRequest,
    db: Session = Depends(get_db),
    admin_user: User = Depends(require_admin),
):
    return catalog_service.create_category(db, payload, admin_user)


@router.delete("/categories/{category_id}", status_code=204)
def delete_category(
    category_id: int,
    db: Session = Depends(get_db),
    admin_user: User = Depends(require_admin),
):
    catalog_service.delete_category(db, category_id, admin_user)


@router.get("/books", response_model=list[BookSummaryOut])
def list_books(
    q: str | None = Query(default=None),
    category_id: int | None = Query(default=None),
    availability: str = Query(default="all", pattern="^(all|available|out)$"),
    sort: str = Query(default="title", pattern="^(title|author|year_desc|newest|available)$"),
    include_archived: bool = Query(default=False),
    db: Session = Depends(get_db),
    current_user: User | None = Depends(get_optional_user),
):
    allow_archived = include_archived and current_user is not None and current_user.role == "admin"
    return catalog_service.list_books(
        db,
        q=q,
        category_id=category_id,
        availability=availability,
        sort=sort,
        include_archived=allow_archived,
    )


@router.get("/books/{book_id}", response_model=BookDetailOut)
def get_book(
    book_id: int,
    db: Session = Depends(get_db),
    current_user: User | None = Depends(get_optional_user),
):
    return catalog_service.get_book_detail(db, book_id, current_user)


@router.post("/books", response_model=BookDetailOut, status_code=201)
def create_book(
    payload: BookCreateRequest,
    db: Session = Depends(get_db),
    admin_user: User = Depends(require_admin),
):
    return catalog_service.create_book(db, payload, admin_user)


@router.patch("/books/{book_id}", response_model=BookDetailOut)
def update_book(
    book_id: int,
    payload: BookUpdateRequest,
    db: Session = Depends(get_db),
    admin_user: User = Depends(require_admin),
):
    return catalog_service.update_book(db, book_id, payload, admin_user)


@router.delete("/books/{book_id}", status_code=204)
def delete_book(
    book_id: int,
    db: Session = Depends(get_db),
    admin_user: User = Depends(require_admin),
):
    catalog_service.delete_book(db, book_id, admin_user)
