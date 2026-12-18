from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.api.deps import require_admin
from app.core.database import get_db
from app.models.models import User
from app.schemas.schemas import (
    AdminCreateUserRequest,
    AdminOverviewOut,
    AdminUpdateUserRequest,
    AuditLogOut,
    LoanOut,
    SettingItemOut,
    SettingsUpdateRequest,
    UserAdminOut,
)
from app.services import admin_service, circulation_service

router = APIRouter(prefix="/api/v1/admin", tags=["Admin"])


@router.get("/overview", response_model=AdminOverviewOut)
def get_overview(
    db: Session = Depends(get_db),
    _admin: User = Depends(require_admin),
):
    return admin_service.get_overview(db)


@router.get("/loans", response_model=list[LoanOut])
def list_loans(
    status: str = Query(default="all", pattern="^(all|active|overdue|returned)$"),
    q: str | None = Query(default=None),
    db: Session = Depends(get_db),
    _admin: User = Depends(require_admin),
):
    return circulation_service.list_all_loans(db, status_filter=status, q=q)


@router.post("/loans/{loan_id}/return", response_model=LoanOut)
def admin_return_loan(
    loan_id: int,
    db: Session = Depends(get_db),
    admin_user: User = Depends(require_admin),
):
    return circulation_service.return_loan(db, loan_id, admin_user, allow_admin=True)


@router.get("/users", response_model=list[UserAdminOut])
def list_users(
    db: Session = Depends(get_db),
    _admin: User = Depends(require_admin),
):
    return admin_service.list_users(db)


@router.post("/users", response_model=UserAdminOut, status_code=201)
def create_user(
    payload: AdminCreateUserRequest,
    db: Session = Depends(get_db),
    admin_user: User = Depends(require_admin),
):
    return admin_service.create_user_by_admin(db, payload, admin_user)


@router.patch("/users/{user_id}", response_model=UserAdminOut)
def update_user(
    user_id: int,
    payload: AdminUpdateUserRequest,
    db: Session = Depends(get_db),
    admin_user: User = Depends(require_admin),
):
    return admin_service.update_user_by_admin(db, user_id, payload, admin_user)


@router.get("/settings", response_model=list[SettingItemOut])
def get_settings(
    db: Session = Depends(get_db),
    _admin: User = Depends(require_admin),
):
    return admin_service.list_settings(db)


@router.patch("/settings", response_model=list[SettingItemOut])
def update_settings(
    payload: SettingsUpdateRequest,
    db: Session = Depends(get_db),
    admin_user: User = Depends(require_admin),
):
    return admin_service.update_settings(db, payload, admin_user)


@router.get("/audit-logs", response_model=list[AuditLogOut])
def get_audit_logs(
    limit: int = Query(default=100, ge=1, le=500),
    db: Session = Depends(get_db),
    _admin: User = Depends(require_admin),
):
    return admin_service.list_audit_logs(db, limit=limit)
