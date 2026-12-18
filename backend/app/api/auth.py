from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.core.database import get_db
from app.models.models import User
from app.schemas.schemas import (
    AuthResponse,
    LoginRequest,
    PublicSettingsOut,
    RegisterRequest,
    UserSummary,
)
from app.services import admin_service, auth_service

router = APIRouter(prefix="/api/v1", tags=["Auth & Settings"])


@router.post("/auth/register", response_model=AuthResponse, status_code=201)
def register(payload: RegisterRequest, db: Session = Depends(get_db)):
    return auth_service.register_user(db, payload)


@router.post("/auth/login", response_model=AuthResponse)
def login(payload: LoginRequest, db: Session = Depends(get_db)):
    return auth_service.authenticate_user(db, payload)


@router.post("/auth/logout")
def logout(current_user: User = Depends(get_current_user)):
    return {"message": "Signed out.", "user_id": current_user.id}


@router.get("/auth/me", response_model=UserSummary)
def get_me(current_user: User = Depends(get_current_user)):
    return UserSummary.model_validate(current_user)


@router.get("/settings/public", response_model=PublicSettingsOut)
def get_public_settings(db: Session = Depends(get_db)):
    return admin_service.get_public_settings(db)
