from datetime import datetime
from typing import Literal

from pydantic import BaseModel, Field, field_validator


class UserSummary(BaseModel):
    id: int
    email: str
    full_name: str
    student_id: str | None
    card_number: str
    role: str
    is_active: bool
    created_at: datetime

    model_config = {"from_attributes": True}


class UserAdminOut(UserSummary):
    active_loans_count: int = 0
    overdue_loans_count: int = 0


class RegisterRequest(BaseModel):
    email: str = Field(min_length=5, max_length=255)
    full_name: str = Field(min_length=2, max_length=120)
    student_id: str | None = Field(default=None, max_length=32)
    password: str = Field(min_length=6, max_length=128)

    @field_validator("email")
    @classmethod
    def normalize_email(cls, v: str) -> str:
        cleaned = v.strip().lower()
        if "@" not in cleaned or "." not in cleaned.split("@")[-1]:
            raise ValueError("Enter a valid email address.")
        return cleaned

    @field_validator("full_name")
    @classmethod
    def clean_name(cls, v: str) -> str:
        cleaned = v.strip()
        if len(cleaned) < 2:
            raise ValueError("Full name must be at least 2 characters.")
        return cleaned


class LoginRequest(BaseModel):
    email: str
    password: str


class AuthResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserSummary


class PublicSettingsOut(BaseModel):
    library_name: str
    max_active_loans_per_user: int
    default_loan_days: int
    reservation_hold_days: int
    late_fee_per_day: float
    allow_self_registration: bool


class SettingItemOut(BaseModel):
    key: str
    value: str
    value_type: str
    label: str
    description: str
    updated_at: datetime

    model_config = {"from_attributes": True}


class SettingsUpdateRequest(BaseModel):
    library_name: str | None = Field(default=None, min_length=2, max_length=120)
    max_active_loans_per_user: int | None = Field(default=None, ge=1, le=20)
    default_loan_days: int | None = Field(default=None, ge=1, le=90)
    reservation_hold_days: int | None = Field(default=None, ge=1, le=30)
    late_fee_per_day: float | None = Field(default=None, ge=0.0, le=50.0)
    allow_self_registration: bool | None = None


class CategoryOut(BaseModel):
    id: int
    name: str
    slug: str
    description: str
    book_count: int = 0

    model_config = {"from_attributes": True}


class CategoryCreateRequest(BaseModel):
    name: str = Field(min_length=2, max_length=80)
    description: str = Field(default="", max_length=255)


class BookSummaryOut(BaseModel):
    id: int
    title: str
    author: str
    isbn: str
    call_number: str
    published_year: int
    publisher: str
    pages: int
    description: str
    total_copies: int
    available_copies: int
    category_id: int
    category_name: str
    is_archived: bool
    average_rating: float | None = None
    review_count: int = 0
    active_reservation_count: int = 0


class BookDetailOut(BookSummaryOut):
    user_has_active_loan: bool = False
    user_active_loan_id: int | None = None
    user_has_active_reservation: bool = False
    user_active_reservation_id: int | None = None
    created_at: datetime


class BookCreateRequest(BaseModel):
    title: str = Field(min_length=1, max_length=200)
    author: str = Field(min_length=1, max_length=160)
    isbn: str = Field(min_length=5, max_length=32)
    call_number: str = Field(min_length=2, max_length=40)
    published_year: int = Field(ge=1450, le=2100)
    publisher: str = Field(default="", max_length=120)
    pages: int = Field(default=200, ge=1, le=10000)
    description: str = Field(default="", max_length=2000)
    total_copies: int = Field(ge=1, le=200)
    category_id: int


class BookUpdateRequest(BaseModel):
    title: str | None = Field(default=None, min_length=1, max_length=200)
    author: str | None = Field(default=None, min_length=1, max_length=160)
    isbn: str | None = Field(default=None, min_length=5, max_length=32)
    call_number: str | None = Field(default=None, min_length=2, max_length=40)
    published_year: int | None = Field(default=None, ge=1450, le=2100)
    publisher: str | None = Field(default=None, max_length=120)
    pages: int | None = Field(default=None, ge=1, le=10000)
    description: str | None = Field(default=None, max_length=2000)
    total_copies: int | None = Field(default=None, ge=1, le=200)
    category_id: int | None = None
    is_archived: bool | None = None


class BorrowRequest(BaseModel):
    book_id: int


class LoanOut(BaseModel):
    id: int
    user_id: int
    user_name: str
    user_email: str
    user_card_number: str
    book_id: int
    book_title: str
    book_author: str
    book_call_number: str
    borrowed_at: datetime
    due_at: datetime
    returned_at: datetime | None
    status: str
    is_overdue: bool
    days_overdue: int
    estimated_late_fee: float


class ReservationCreateRequest(BaseModel):
    book_id: int


class ReservationOut(BaseModel):
    id: int
    user_id: int
    book_id: int
    book_title: str
    book_author: str
    book_call_number: str
    book_available_copies: int
    created_at: datetime
    expires_at: datetime | None
    status: str
    queue_position: int | None = None


class ReviewCreateRequest(BaseModel):
    rating: int = Field(ge=1, le=5)
    comment: str = Field(default="", max_length=1000)


class ReviewOut(BaseModel):
    id: int
    user_id: int
    user_name: str
    book_id: int
    rating: int
    comment: str
    created_at: datetime


class AdminCreateUserRequest(BaseModel):
    email: str = Field(min_length=5, max_length=255)
    full_name: str = Field(min_length=2, max_length=120)
    student_id: str | None = Field(default=None, max_length=32)
    password: str = Field(min_length=6, max_length=128)
    role: Literal["member", "admin"] = "member"

    @field_validator("email")
    @classmethod
    def normalize_email(cls, v: str) -> str:
        return v.strip().lower()


class AdminUpdateUserRequest(BaseModel):
    full_name: str | None = Field(default=None, min_length=2, max_length=120)
    student_id: str | None = Field(default=None, max_length=32)
    role: Literal["member", "admin"] | None = None
    is_active: bool | None = None


class AuditLogOut(BaseModel):
    id: int
    actor_user_id: int | None
    actor_name: str
    action: str
    entity_type: str
    entity_id: str
    details: str
    created_at: datetime

    model_config = {"from_attributes": True}


class AdminOverviewOut(BaseModel):
    total_books: int
    total_copies: int
    available_copies: int
    active_loans: int
    overdue_loans: int
    active_reservations: int
    total_members: int
    active_members: int
    overdue_items: list[LoanOut]
    recent_audit_logs: list[AuditLogOut]
