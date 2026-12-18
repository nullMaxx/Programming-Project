from datetime import timedelta

from fastapi import HTTPException, status
from sqlalchemy.orm import Session, joinedload

from app.core.security import hash_password
from app.models.models import (
    AuditLog,
    Book,
    Loan,
    Reservation,
    SystemSetting,
    User,
    utcnow_naive,
)
from app.schemas.schemas import (
    AdminCreateUserRequest,
    AdminOverviewOut,
    AdminUpdateUserRequest,
    LoanOut,
    PublicSettingsOut,
    SettingsUpdateRequest,
    UserAdminOut,
)


def record_audit(
    db: Session,
    actor: User | None,
    action: str,
    entity_type: str,
    entity_id: str | int,
    details: str,
) -> None:
    db.add(
        AuditLog(
            actor_user_id=actor.id if actor else None,
            actor_name=actor.full_name if actor else "System",
            action=action,
            entity_type=entity_type,
            entity_id=str(entity_id),
            details=details[:500],
            created_at=utcnow_naive(),
        )
    )


def _parse_setting(row: SystemSetting):
    if row.value_type == "int":
        return int(row.value)
    if row.value_type == "float":
        return float(row.value)
    if row.value_type == "bool":
        return row.value.lower() == "true"
    return row.value


def get_settings_dict(db: Session) -> dict:
    rows = db.query(SystemSetting).all()
    parsed = {row.key: _parse_setting(row) for row in rows}
    return {
        "library_name": parsed.get("library_name", "BiblioShelf — UITM Library"),
        "max_active_loans_per_user": parsed.get("max_active_loans_per_user", 3),
        "default_loan_days": parsed.get("default_loan_days", 14),
        "reservation_hold_days": parsed.get("reservation_hold_days", 3),
        "late_fee_per_day": parsed.get("late_fee_per_day", 0.5),
        "allow_self_registration": parsed.get("allow_self_registration", True),
    }


def get_public_settings(db: Session) -> PublicSettingsOut:
    return PublicSettingsOut(**get_settings_dict(db))


def list_settings(db: Session) -> list[SystemSetting]:
    return db.query(SystemSetting).order_by(SystemSetting.key.asc()).all()


def update_settings(
    db: Session, payload: SettingsUpdateRequest, actor: User
) -> list[SystemSetting]:
    updates = payload.model_dump(exclude_none=True)
    if not updates:
        return list_settings(db)

    now = utcnow_naive()
    changed_keys: list[str] = []
    for key, val in updates.items():
        row = db.get(SystemSetting, key)
        if not row:
            continue
        if row.value_type == "bool":
            serialized = "true" if bool(val) else "false"
        elif row.value_type == "float":
            serialized = f"{float(val):.2f}"
        else:
            serialized = str(val).strip()
        if row.value != serialized:
            row.value = serialized
            row.updated_at = now
            changed_keys.append(f"{key}={serialized}")

    if changed_keys:
        record_audit(
            db,
            actor,
            action="update_settings",
            entity_type="system_settings",
            entity_id="global",
            details="Updated policy: " + ", ".join(changed_keys),
        )
    db.commit()
    return list_settings(db)


def build_loan_out(loan: Loan, late_fee_per_day: float) -> LoanOut:
    now = utcnow_naive()
    is_overdue = loan.status == "active" and loan.due_at < now
    if is_overdue:
        days_overdue = max(1, (now - loan.due_at).days)
        fee = round(days_overdue * late_fee_per_day, 2)
    else:
        days_overdue = 0
        fee = 0.0

    return LoanOut(
        id=loan.id,
        user_id=loan.user_id,
        user_name=loan.user.full_name,
        user_email=loan.user.email,
        user_card_number=loan.user.card_number,
        book_id=loan.book_id,
        book_title=loan.book.title,
        book_author=loan.book.author,
        book_call_number=loan.book.call_number,
        borrowed_at=loan.borrowed_at,
        due_at=loan.due_at,
        returned_at=loan.returned_at,
        status=loan.status,
        is_overdue=is_overdue,
        days_overdue=days_overdue,
        estimated_late_fee=fee,
    )


def get_overview(db: Session) -> AdminOverviewOut:
    settings = get_settings_dict(db)
    late_fee = settings["late_fee_per_day"]

    active_books = db.query(Book).filter(Book.is_archived == False).all()  # noqa: E712
    total_books = len(active_books)
    total_copies = sum(b.total_copies for b in active_books)
    available_copies = sum(b.available_copies for b in active_books)

    active_loans_rows = (
        db.query(Loan)
        .options(joinedload(Loan.user), joinedload(Loan.book))
        .filter(Loan.status == "active")
        .order_by(Loan.due_at.asc())
        .all()
    )
    loans_out = [build_loan_out(l, late_fee) for l in active_loans_rows]
    overdue_items = [l for l in loans_out if l.is_overdue]

    active_reservations = (
        db.query(Reservation).filter(Reservation.status == "active").count()
    )
    total_members = db.query(User).count()
    active_members = db.query(User).filter(User.is_active == True).count()  # noqa: E712
    recent_logs = (
        db.query(AuditLog).order_by(AuditLog.created_at.desc(), AuditLog.id.desc()).limit(10).all()
    )

    return AdminOverviewOut(
        total_books=total_books,
        total_copies=total_copies,
        available_copies=available_copies,
        active_loans=len(active_loans_rows),
        overdue_loans=len(overdue_items),
        active_reservations=active_reservations,
        total_members=total_members,
        active_members=active_members,
        overdue_items=overdue_items,
        recent_audit_logs=recent_logs,
    )


def list_users(db: Session) -> list[UserAdminOut]:
    users = db.query(User).order_by(User.created_at.desc(), User.id.asc()).all()
    now = utcnow_naive()
    active_loans = db.query(Loan).filter(Loan.status == "active").all()

    counts: dict[int, tuple[int, int]] = {}
    for loan in active_loans:
        total, overdue = counts.get(loan.user_id, (0, 0))
        counts[loan.user_id] = (total + 1, overdue + (1 if loan.due_at < now else 0))

    result: list[UserAdminOut] = []
    for u in users:
        total, overdue = counts.get(u.id, (0, 0))
        result.append(
            UserAdminOut(
                id=u.id,
                email=u.email,
                full_name=u.full_name,
                student_id=u.student_id,
                card_number=u.card_number,
                role=u.role,
                is_active=u.is_active,
                created_at=u.created_at,
                active_loans_count=total,
                overdue_loans_count=overdue,
            )
        )
    return result


def generate_card_number(db: Session, student_id: str | None, role: str) -> str:
    prefix = "LIB" if role == "admin" else "USR"
    if student_id and student_id.strip():
        candidate = f"{prefix}-{student_id.strip()}"
        if not db.query(User).filter(User.card_number == candidate).first():
            return candidate
    base = 1000 + db.query(User).count() + 1
    while True:
        candidate = f"{prefix}-{base}"
        if not db.query(User).filter(User.card_number == candidate).first():
            return candidate
        base += 1


def create_user_by_admin(
    db: Session, payload: AdminCreateUserRequest, actor: User
) -> UserAdminOut:
    existing = db.query(User).filter(User.email == payload.email).first()
    if existing:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="An account with this email already exists.",
        )

    card_number = generate_card_number(db, payload.student_id, payload.role)
    user = User(
        email=payload.email,
        full_name=payload.full_name.strip(),
        student_id=payload.student_id.strip() if payload.student_id else None,
        card_number=card_number,
        password_hash=hash_password(payload.password),
        role=payload.role,
        is_active=True,
        created_at=utcnow_naive(),
    )
    db.add(user)
    db.flush()
    record_audit(
        db,
        actor,
        action="create_user",
        entity_type="user",
        entity_id=user.id,
        details=f"Created {user.role} account for {user.email} ({user.card_number}).",
    )
    db.commit()
    db.refresh(user)
    return UserAdminOut(
        id=user.id,
        email=user.email,
        full_name=user.full_name,
        student_id=user.student_id,
        card_number=user.card_number,
        role=user.role,
        is_active=user.is_active,
        created_at=user.created_at,
        active_loans_count=0,
        overdue_loans_count=0,
    )


def update_user_by_admin(
    db: Session, user_id: int, payload: AdminUpdateUserRequest, actor: User
) -> UserAdminOut:
    target = db.get(User, user_id)
    if not target:
        raise HTTPException(status_code=404, detail="User not found.")

    active_admins = (
        db.query(User)
        .filter(User.role == "admin", User.is_active == True)  # noqa: E712
        .count()
    )
    if target.role == "admin" and target.is_active:
        demoting = payload.role is not None and payload.role != "admin"
        deactivating = payload.is_active is False
        if (demoting or deactivating) and active_admins <= 1:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Cannot demote or suspend the last active administrator.",
            )

    if target.id == actor.id and payload.is_active is False:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="You cannot suspend your own signed-in account.",
        )

    changes: list[str] = []
    if payload.full_name is not None:
        target.full_name = payload.full_name.strip()
        changes.append("name")
    if payload.student_id is not None:
        target.student_id = payload.student_id.strip() or None
        changes.append("student_id")
    if payload.role is not None and payload.role != target.role:
        target.role = payload.role
        changes.append(f"role={payload.role}")
    if payload.is_active is not None and payload.is_active != target.is_active:
        target.is_active = payload.is_active
        changes.append(f"active={payload.is_active}")

    if changes:
        record_audit(
            db,
            actor,
            action="update_user",
            entity_type="user",
            entity_id=target.id,
            details=f"Updated {target.email}: {', '.join(changes)}.",
        )
    db.commit()
    db.refresh(target)

    now = utcnow_naive()
    user_loans = db.query(Loan).filter(Loan.user_id == target.id, Loan.status == "active").all()
    overdue_count = sum(1 for l in user_loans if l.due_at < now)
    return UserAdminOut(
        id=target.id,
        email=target.email,
        full_name=target.full_name,
        student_id=target.student_id,
        card_number=target.card_number,
        role=target.role,
        is_active=target.is_active,
        created_at=target.created_at,
        active_loans_count=len(user_loans),
        overdue_loans_count=overdue_count,
    )


def list_audit_logs(db: Session, limit: int = 100) -> list[AuditLog]:
    return (
        db.query(AuditLog)
        .order_by(AuditLog.created_at.desc(), AuditLog.id.desc())
        .limit(limit)
        .all()
    )
