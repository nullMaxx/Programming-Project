from datetime import timedelta

from fastapi import HTTPException, status
from sqlalchemy.orm import Session, joinedload

from app.models.models import Book, Loan, Reservation, User, utcnow_naive
from app.schemas.schemas import LoanOut, ReservationOut
from app.services.admin_service import build_loan_out, get_settings_dict, record_audit


def _queue_position(db: Session, reservation: Reservation) -> int | None:
    if reservation.status != "active":
        return None
    ahead = (
        db.query(Reservation)
        .filter(
            Reservation.book_id == reservation.book_id,
            Reservation.status == "active",
            Reservation.created_at <= reservation.created_at,
            Reservation.id <= reservation.id,
        )
        .count()
    )
    return ahead


def _to_reservation_out(db: Session, res: Reservation) -> ReservationOut:
    return ReservationOut(
        id=res.id,
        user_id=res.user_id,
        book_id=res.book_id,
        book_title=res.book.title,
        book_author=res.book.author,
        book_call_number=res.book.call_number,
        book_available_copies=res.book.available_copies,
        created_at=res.created_at,
        expires_at=res.expires_at,
        status=res.status,
        queue_position=_queue_position(db, res),
    )


def list_user_loans(db: Session, user: User) -> list[LoanOut]:
    settings = get_settings_dict(db)
    rows = (
        db.query(Loan)
        .options(joinedload(Loan.user), joinedload(Loan.book))
        .filter(Loan.user_id == user.id)
        .order_by(Loan.status.asc(), Loan.due_at.asc(), Loan.borrowed_at.desc())
        .all()
    )
    return [build_loan_out(l, settings["late_fee_per_day"]) for l in rows]


def list_all_loans(
    db: Session,
    status_filter: str = "all",
    q: str | None = None,
) -> list[LoanOut]:
    settings = get_settings_dict(db)
    rows = (
        db.query(Loan)
        .options(joinedload(Loan.user), joinedload(Loan.book))
        .order_by(Loan.status.asc(), Loan.due_at.asc(), Loan.borrowed_at.desc())
        .all()
    )
    built = [build_loan_out(l, settings["late_fee_per_day"]) for l in rows]
    if status_filter == "active":
        built = [l for l in built if l.status == "active"]
    elif status_filter == "overdue":
        built = [l for l in built if l.is_overdue]
    elif status_filter == "returned":
        built = [l for l in built if l.status == "returned"]

    if q and q.strip():
        needle = q.strip().lower()
        built = [
            l
            for l in built
            if needle in l.book_title.lower()
            or needle in l.user_name.lower()
            or needle in l.user_email.lower()
            or needle in l.user_card_number.lower()
        ]
    return built


def borrow_book(db: Session, user: User, book_id: int) -> LoanOut:
    settings = get_settings_dict(db)
    book = db.get(Book, book_id)
    if not book or book.is_archived:
        raise HTTPException(status_code=404, detail="Book not found.")

    if book.available_copies <= 0:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="No copies are currently available. You can reserve the next copy instead.",
        )

    existing_loan = (
        db.query(Loan)
        .filter(Loan.user_id == user.id, Loan.book_id == book.id, Loan.status == "active")
        .first()
    )
    if existing_loan:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="You already have an active loan for this title.",
        )

    active_count = (
        db.query(Loan)
        .filter(Loan.user_id == user.id, Loan.status == "active")
        .count()
    )
    max_loans = settings["max_active_loans_per_user"]
    if active_count >= max_loans:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Loan limit reached ({active_count}/{max_loans} active loans). Return a book first.",
        )

    now = utcnow_naive()
    loan_days = settings["default_loan_days"]
    loan = Loan(
        user_id=user.id,
        book_id=book.id,
        borrowed_at=now,
        due_at=now + timedelta(days=loan_days),
        returned_at=None,
        status="active",
    )
    book.available_copies -= 1

    # Fulfill user's own active reservation for this title if one exists
    user_res = (
        db.query(Reservation)
        .filter(
            Reservation.user_id == user.id,
            Reservation.book_id == book.id,
            Reservation.status == "active",
        )
        .first()
    )
    if user_res:
        user_res.status = "fulfilled"

    db.add(loan)
    db.flush()
    record_audit(
        db,
        user,
        action="borrow_book",
        entity_type="loan",
        entity_id=loan.id,
        details=f"Borrowed '{book.title}' ({book.call_number}), due in {loan_days} days.",
    )
    db.commit()

    loaded = (
        db.query(Loan)
        .options(joinedload(Loan.user), joinedload(Loan.book))
        .filter(Loan.id == loan.id)
        .first()
    )
    return build_loan_out(loaded, settings["late_fee_per_day"])


def return_loan(
    db: Session, loan_id: int, actor: User, allow_admin: bool = False
) -> LoanOut:
    settings = get_settings_dict(db)
    loan = (
        db.query(Loan)
        .options(joinedload(Loan.user), joinedload(Loan.book))
        .filter(Loan.id == loan_id)
        .first()
    )
    if not loan:
        raise HTTPException(status_code=404, detail="Loan record not found.")

    if loan.user_id != actor.id and not (allow_admin and actor.role == "admin"):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You are not permitted to return another member's loan.",
        )

    if loan.status == "returned":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="This loan has already been returned.",
        )

    now = utcnow_naive()
    loan.status = "returned"
    loan.returned_at = now
    if loan.book.available_copies < loan.book.total_copies:
        loan.book.available_copies += 1

    # Assign hold expiration window to first waiting reservation if none set yet
    next_res = (
        db.query(Reservation)
        .filter(
            Reservation.book_id == loan.book_id,
            Reservation.status == "active",
            Reservation.expires_at.is_(None),
        )
        .order_by(Reservation.created_at.asc(), Reservation.id.asc())
        .first()
    )
    if next_res:
        next_res.expires_at = now + timedelta(days=settings["reservation_hold_days"])

    record_audit(
        db,
        actor,
        action="return_book",
        entity_type="loan",
        entity_id=loan.id,
        details=f"Returned '{loan.book.title}' (member: {loan.user.full_name}).",
    )
    db.commit()
    db.refresh(loan)
    return build_loan_out(loan, settings["late_fee_per_day"])


def list_user_reservations(db: Session, user: User) -> list[ReservationOut]:
    rows = (
        db.query(Reservation)
        .options(joinedload(Reservation.book))
        .filter(Reservation.user_id == user.id)
        .order_by(Reservation.status.asc(), Reservation.created_at.desc())
        .all()
    )
    return [_to_reservation_out(db, r) for r in rows]


def create_reservation(db: Session, user: User, book_id: int) -> ReservationOut:
    book = db.get(Book, book_id)
    if not book or book.is_archived:
        raise HTTPException(status_code=404, detail="Book not found.")

    if book.available_copies > 0:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Copies are available on the shelf — borrow the book directly.",
        )

    existing_loan = (
        db.query(Loan)
        .filter(Loan.user_id == user.id, Loan.book_id == book.id, Loan.status == "active")
        .first()
    )
    if existing_loan:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="You already hold an active loan for this book.",
        )

    existing_res = (
        db.query(Reservation)
        .filter(
            Reservation.user_id == user.id,
            Reservation.book_id == book.id,
            Reservation.status == "active",
        )
        .first()
    )
    if existing_res:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="You already have an active reservation for this book.",
        )

    res = Reservation(
        user_id=user.id,
        book_id=book.id,
        created_at=utcnow_naive(),
        expires_at=None,
        status="active",
    )
    db.add(res)
    db.flush()
    record_audit(
        db,
        user,
        action="reserve_book",
        entity_type="reservation",
        entity_id=res.id,
        details=f"Reserved '{book.title}' ({book.call_number}).",
    )
    db.commit()

    loaded = (
        db.query(Reservation)
        .options(joinedload(Reservation.book))
        .filter(Reservation.id == res.id)
        .first()
    )
    return _to_reservation_out(db, loaded)


def cancel_reservation(
    db: Session, reservation_id: int, actor: User
) -> ReservationOut:
    res = (
        db.query(Reservation)
        .options(joinedload(Reservation.book))
        .filter(Reservation.id == reservation_id)
        .first()
    )
    if not res:
        raise HTTPException(status_code=404, detail="Reservation not found.")

    if res.user_id != actor.id and actor.role != "admin":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You cannot cancel another member's reservation.",
        )

    if res.status != "active":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Reservation is no longer active.",
        )

    res.status = "cancelled"
    record_audit(
        db,
        actor,
        action="cancel_reservation",
        entity_type="reservation",
        entity_id=res.id,
        details=f"Cancelled reservation for '{res.book.title}'.",
    )
    db.commit()
    db.refresh(res)
    return _to_reservation_out(db, res)
