from fastapi import HTTPException, status
from sqlalchemy.orm import Session

from app.core.security import create_access_token, hash_password, verify_password
from app.models.models import User, utcnow_naive
from app.schemas.schemas import AuthResponse, LoginRequest, RegisterRequest, UserSummary
from app.services.admin_service import generate_card_number, get_settings_dict, record_audit


def register_user(db: Session, payload: RegisterRequest) -> AuthResponse:
    settings = get_settings_dict(db)
    if not settings["allow_self_registration"]:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Self-registration is currently disabled by library administrators.",
        )

    existing = db.query(User).filter(User.email == payload.email).first()
    if existing:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="An account with this email already exists.",
        )

    card_number = generate_card_number(db, payload.student_id, "member")
    user = User(
        email=payload.email,
        full_name=payload.full_name,
        student_id=payload.student_id.strip() if payload.student_id else None,
        card_number=card_number,
        password_hash=hash_password(payload.password),
        role="member",
        is_active=True,
        created_at=utcnow_naive(),
    )
    db.add(user)
    db.flush()
    record_audit(
        db,
        user,
        action="register",
        entity_type="user",
        entity_id=user.id,
        details=f"Self-registered member {user.email} ({user.card_number}).",
    )
    db.commit()
    db.refresh(user)

    token = create_access_token(user.id, user.role)
    return AuthResponse(access_token=token, user=UserSummary.model_validate(user))


def authenticate_user(db: Session, payload: LoginRequest) -> AuthResponse:
    email = payload.email.strip().lower()
    user = db.query(User).filter(User.email == email).first()
    if not user or not verify_password(payload.password, user.password_hash):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email or password.",
        )
    if not user.is_active:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="This library account has been suspended. Contact an administrator.",
        )

    token = create_access_token(user.id, user.role)
    return AuthResponse(access_token=token, user=UserSummary.model_validate(user))
