from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.core.database import get_db
from app.models.models import User
from app.schemas.schemas import ReviewCreateRequest, ReviewOut
from app.services import review_service

router = APIRouter(prefix="/api/v1", tags=["Reviews"])


@router.get("/books/{book_id}/reviews", response_model=list[ReviewOut])
def get_book_reviews(book_id: int, db: Session = Depends(get_db)):
    return review_service.list_reviews(db, book_id)


@router.post("/books/{book_id}/reviews", response_model=ReviewOut, status_code=201)
def upsert_book_review(
    book_id: int,
    payload: ReviewCreateRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    return review_service.upsert_review(db, book_id, current_user, payload)


@router.delete("/reviews/{review_id}", status_code=204)
def delete_review(
    review_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    review_service.delete_review(db, review_id, current_user)
