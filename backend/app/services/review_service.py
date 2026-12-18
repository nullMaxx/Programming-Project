from fastapi import HTTPException, status
from sqlalchemy.orm import Session, joinedload

from app.models.models import Book, Review, User, utcnow_naive
from app.schemas.schemas import ReviewCreateRequest, ReviewOut
from app.services.admin_service import record_audit


def _to_review_out(review: Review) -> ReviewOut:
    return ReviewOut(
        id=review.id,
        user_id=review.user_id,
        user_name=review.user.full_name,
        book_id=review.book_id,
        rating=review.rating,
        comment=review.comment,
        created_at=review.created_at,
    )


def list_reviews(db: Session, book_id: int) -> list[ReviewOut]:
    if not db.get(Book, book_id):
        raise HTTPException(status_code=404, detail="Book not found.")
    rows = (
        db.query(Review)
        .options(joinedload(Review.user))
        .filter(Review.book_id == book_id)
        .order_by(Review.created_at.desc(), Review.id.desc())
        .all()
    )
    return [_to_review_out(r) for r in rows]


def upsert_review(
    db: Session, book_id: int, user: User, payload: ReviewCreateRequest
) -> ReviewOut:
    book = db.get(Book, book_id)
    if not book:
        raise HTTPException(status_code=404, detail="Book not found.")

    existing = (
        db.query(Review)
        .filter(Review.book_id == book_id, Review.user_id == user.id)
        .first()
    )
    if existing:
        existing.rating = payload.rating
        existing.comment = payload.comment.strip()
        existing.created_at = utcnow_naive()
        target = existing
        action = "update_review"
    else:
        target = Review(
            user_id=user.id,
            book_id=book_id,
            rating=payload.rating,
            comment=payload.comment.strip(),
            created_at=utcnow_naive(),
        )
        db.add(target)
        db.flush()
        action = "create_review"

    record_audit(
        db,
        user,
        action=action,
        entity_type="review",
        entity_id=target.id,
        details=f"Rated '{book.title}' {payload.rating}/5.",
    )
    db.commit()
    loaded = (
        db.query(Review)
        .options(joinedload(Review.user))
        .filter(Review.id == target.id)
        .first()
    )
    return _to_review_out(loaded)


def delete_review(db: Session, review_id: int, actor: User) -> None:
    review = db.get(Review, review_id)
    if not review:
        raise HTTPException(status_code=404, detail="Review not found.")

    if review.user_id != actor.id and actor.role != "admin":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You can only delete your own review.",
        )

    db.delete(review)
    record_audit(
        db,
        actor,
        action="delete_review",
        entity_type="review",
        entity_id=review_id,
        details=f"Removed review #{review_id} on book #{review.book_id}.",
    )
    db.commit()
