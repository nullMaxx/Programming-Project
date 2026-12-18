from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.core.database import get_db
from app.models.models import User
from app.schemas.schemas import (
    BorrowRequest,
    LoanOut,
    ReservationCreateRequest,
    ReservationOut,
)
from app.services import circulation_service

router = APIRouter(prefix="/api/v1", tags=["Circulation"])


@router.get("/loans/me", response_model=list[LoanOut])
def get_my_loans(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    return circulation_service.list_user_loans(db, current_user)


@router.post("/loans/borrow", response_model=LoanOut, status_code=201)
def borrow_book(
    payload: BorrowRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    return circulation_service.borrow_book(db, current_user, payload.book_id)


@router.post("/loans/{loan_id}/return", response_model=LoanOut)
def return_my_loan(
    loan_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    return circulation_service.return_loan(db, loan_id, current_user, allow_admin=True)


@router.get("/reservations/me", response_model=list[ReservationOut])
def get_my_reservations(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    return circulation_service.list_user_reservations(db, current_user)


@router.post("/reservations", response_model=ReservationOut, status_code=201)
def create_reservation(
    payload: ReservationCreateRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    return circulation_service.create_reservation(db, current_user, payload.book_id)


@router.delete("/reservations/{reservation_id}", response_model=ReservationOut)
def cancel_reservation(
    reservation_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    return circulation_service.cancel_reservation(db, reservation_id, current_user)
