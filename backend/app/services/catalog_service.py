import re

from fastapi import HTTPException, status
from sqlalchemy import func, or_
from sqlalchemy.orm import Session, joinedload

from app.models.models import Book, Category, Loan, Reservation, Review, User, utcnow_naive
from app.schemas.schemas import (
    BookCreateRequest,
    BookDetailOut,
    BookSummaryOut,
    BookUpdateRequest,
    CategoryCreateRequest,
    CategoryOut,
)
from app.services.admin_service import record_audit


def _slugify(name: str) -> str:
    slug = re.sub(r"[^a-z0-9]+", "-", name.strip().lower()).strip("-")
    return slug or "category"


def list_categories(db: Session) -> list[CategoryOut]:
    categories = db.query(Category).order_by(Category.name.asc()).all()
    counts = dict(
        db.query(Book.category_id, func.count(Book.id))
        .filter(Book.is_archived == False)  # noqa: E712
        .group_by(Book.category_id)
        .all()
    )
    return [
        CategoryOut(
            id=c.id,
            name=c.name,
            slug=c.slug,
            description=c.description,
            book_count=counts.get(c.id, 0),
        )
        for c in categories
    ]


def create_category(db: Session, payload: CategoryCreateRequest, actor: User) -> CategoryOut:
    name = payload.name.strip()
    slug = _slugify(name)
    exists = (
        db.query(Category)
        .filter(or_(func.lower(Category.name) == name.lower(), Category.slug == slug))
        .first()
    )
    if exists:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="A category with this name already exists.",
        )

    cat = Category(name=name, slug=slug, description=payload.description.strip())
    db.add(cat)
    db.flush()
    record_audit(
        db,
        actor,
        action="create_category",
        entity_type="category",
        entity_id=cat.id,
        details=f"Added category '{cat.name}'.",
    )
    db.commit()
    db.refresh(cat)
    return CategoryOut(
        id=cat.id,
        name=cat.name,
        slug=cat.slug,
        description=cat.description,
        book_count=0,
    )


def delete_category(db: Session, category_id: int, actor: User) -> None:
    cat = db.get(Category, category_id)
    if not cat:
        raise HTTPException(status_code=404, detail="Category not found.")

    book_count = db.query(Book).filter(Book.category_id == category_id).count()
    if book_count > 0:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Cannot delete a category that still contains books.",
        )

    name = cat.name
    db.delete(cat)
    record_audit(
        db,
        actor,
        action="delete_category",
        entity_type="category",
        entity_id=category_id,
        details=f"Deleted empty category '{name}'.",
    )
    db.commit()


def _book_aggregates(db: Session, book_ids: list[int]):
    if not book_ids:
        return {}, {}
    review_rows = (
        db.query(Review.book_id, func.avg(Review.rating), func.count(Review.id))
        .filter(Review.book_id.in_(book_ids))
        .group_by(Review.book_id)
        .all()
    )
    review_map = {
        bid: (round(float(avg_r), 2) if avg_r is not None else None, int(cnt))
        for bid, avg_r, cnt in review_rows
    }

    res_rows = (
        db.query(Reservation.book_id, func.count(Reservation.id))
        .filter(Reservation.book_id.in_(book_ids), Reservation.status == "active")
        .group_by(Reservation.book_id)
        .all()
    )
    res_map = {bid: int(cnt) for bid, cnt in res_rows}
    return review_map, res_map


def _to_book_summary(book: Book, review_map: dict, res_map: dict) -> BookSummaryOut:
    avg_rating, review_count = review_map.get(book.id, (None, 0))
    return BookSummaryOut(
        id=book.id,
        title=book.title,
        author=book.author,
        isbn=book.isbn,
        call_number=book.call_number,
        published_year=book.published_year,
        publisher=book.publisher,
        pages=book.pages,
        description=book.description,
        total_copies=book.total_copies,
        available_copies=book.available_copies,
        category_id=book.category_id,
        category_name=book.category.name,
        is_archived=book.is_archived,
        average_rating=avg_rating,
        review_count=review_count,
        active_reservation_count=res_map.get(book.id, 0),
    )


def list_books(
    db: Session,
    q: str | None = None,
    category_id: int | None = None,
    availability: str = "all",
    sort: str = "title",
    include_archived: bool = False,
) -> list[BookSummaryOut]:
    query = db.query(Book).options(joinedload(Book.category))
    if not include_archived:
        query = query.filter(Book.is_archived == False)  # noqa: E712

    if q and q.strip():
        term = f"%{q.strip()}%"
        query = query.filter(
            or_(
                Book.title.ilike(term),
                Book.author.ilike(term),
                Book.isbn.ilike(term),
                Book.call_number.ilike(term),
            )
        )

    if category_id is not None:
        query = query.filter(Book.category_id == category_id)

    if availability == "available":
        query = query.filter(Book.available_copies > 0)
    elif availability == "out":
        query = query.filter(Book.available_copies == 0)

    if sort == "author":
        query = query.order_by(Book.author.asc(), Book.title.asc())
    elif sort == "year_desc":
        query = query.order_by(Book.published_year.desc(), Book.title.asc())
    elif sort == "newest":
        query = query.order_by(Book.created_at.desc(), Book.id.desc())
    elif sort == "available":
        query = query.order_by(Book.available_copies.desc(), Book.title.asc())
    else:
        query = query.order_by(Book.title.asc())

    books = query.all()
    review_map, res_map = _book_aggregates(db, [b.id for b in books])
    return [_to_book_summary(b, review_map, res_map) for b in books]


def get_book_detail(
    db: Session, book_id: int, current_user: User | None = None
) -> BookDetailOut:
    book = (
        db.query(Book)
        .options(joinedload(Book.category))
        .filter(Book.id == book_id)
        .first()
    )
    if not book:
        raise HTTPException(status_code=404, detail="Book not found.")

    review_map, res_map = _book_aggregates(db, [book.id])
    summary = _to_book_summary(book, review_map, res_map)

    active_loan = None
    active_res = None
    if current_user:
        active_loan = (
            db.query(Loan)
            .filter(
                Loan.book_id == book.id,
                Loan.user_id == current_user.id,
                Loan.status == "active",
            )
            .first()
        )
        active_res = (
            db.query(Reservation)
            .filter(
                Reservation.book_id == book.id,
                Reservation.user_id == current_user.id,
                Reservation.status == "active",
            )
            .first()
        )

    return BookDetailOut(
        **summary.model_dump(),
        user_has_active_loan=active_loan is not None,
        user_active_loan_id=active_loan.id if active_loan else None,
        user_has_active_reservation=active_res is not None,
        user_active_reservation_id=active_res.id if active_res else None,
        created_at=book.created_at,
    )


def create_book(db: Session, payload: BookCreateRequest, actor: User) -> BookDetailOut:
    if not db.get(Category, payload.category_id):
        raise HTTPException(status_code=404, detail="Category not found.")

    isbn = payload.isbn.strip()
    if db.query(Book).filter(Book.isbn == isbn).first():
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="A book with this ISBN already exists in the catalog.",
        )

    book = Book(
        title=payload.title.strip(),
        author=payload.author.strip(),
        isbn=isbn,
        call_number=payload.call_number.strip(),
        published_year=payload.published_year,
        publisher=payload.publisher.strip(),
        pages=payload.pages,
        description=payload.description.strip(),
        total_copies=payload.total_copies,
        available_copies=payload.total_copies,
        category_id=payload.category_id,
        is_archived=False,
        created_at=utcnow_naive(),
    )
    db.add(book)
    db.flush()
    record_audit(
        db,
        actor,
        action="create_book",
        entity_type="book",
        entity_id=book.id,
        details=f"Cataloged '{book.title}' ({book.call_number}, {book.total_copies} copies).",
    )
    db.commit()
    return get_book_detail(db, book.id, actor)


def update_book(
    db: Session, book_id: int, payload: BookUpdateRequest, actor: User
) -> BookDetailOut:
    book = db.get(Book, book_id)
    if not book:
        raise HTTPException(status_code=404, detail="Book not found.")

    if payload.category_id is not None and not db.get(Category, payload.category_id):
        raise HTTPException(status_code=404, detail="Category not found.")

    if payload.isbn is not None:
        cleaned_isbn = payload.isbn.strip()
        dup = (
            db.query(Book)
            .filter(Book.isbn == cleaned_isbn, Book.id != book_id)
            .first()
        )
        if dup:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="Another book already uses this ISBN.",
            )
        book.isbn = cleaned_isbn

    if payload.total_copies is not None:
        checked_out_count = (
            db.query(Loan)
            .filter(Loan.book_id == book.id, Loan.status == "active")
            .count()
        )
        if payload.total_copies < checked_out_count:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Total copies cannot be lower than active loans ({checked_out_count}).",
            )
        book.total_copies = payload.total_copies
        book.available_copies = payload.total_copies - checked_out_count

    for field in ("title", "author", "call_number", "publisher", "description"):
        val = getattr(payload, field)
        if val is not None:
            setattr(book, field, val.strip())

    for field in ("published_year", "pages", "category_id", "is_archived"):
        val = getattr(payload, field)
        if val is not None:
            setattr(book, field, val)

    record_audit(
        db,
        actor,
        action="update_book",
        entity_type="book",
        entity_id=book.id,
        details=f"Updated catalog record for '{book.title}'.",
    )
    db.commit()
    return get_book_detail(db, book.id, actor)


def delete_book(db: Session, book_id: int, actor: User) -> None:
    book = db.get(Book, book_id)
    if not book:
        raise HTTPException(status_code=404, detail="Book not found.")

    active_loans = (
        db.query(Loan).filter(Loan.book_id == book_id, Loan.status == "active").count()
    )
    if active_loans > 0:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Cannot delete a book while copies are checked out.",
        )

    title = book.title
    db.delete(book)
    record_audit(
        db,
        actor,
        action="delete_book",
        entity_type="book",
        entity_id=book_id,
        details=f"Removed '{title}' from the catalog.",
    )
    db.commit()
