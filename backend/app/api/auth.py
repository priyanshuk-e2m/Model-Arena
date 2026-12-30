from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Request, status
from pydantic import BaseModel, EmailStr
from sqlalchemy.ext.asyncio import AsyncSession

from app.database import get_db
from app.models.user import User
from app.services.auth_service import (
    get_current_user,
    supabase_login,
    supabase_signup,
    sync_local_user,
)

router = APIRouter(prefix="/auth", tags=["auth"])


class RegisterRequest(BaseModel):
    name: str
    email: EmailStr
    password: str


class LoginRequest(BaseModel):
    email: EmailStr
    password: str


class UserSummary(BaseModel):
    id: int
    name: str
    email: EmailStr
    role: str


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserSummary


@router.post("/register", response_model=TokenResponse, status_code=status.HTTP_201_CREATED)
async def register(
    payload: RegisterRequest,
    request: Request,
    db: Annotated[AsyncSession, Depends(get_db)],
):
    data = await supabase_signup(
        request.app.state.http_client,
        name=payload.name,
        email=payload.email,
        password=payload.password,
    )
    sb_user = data.get("user") or {}
    sb_uid = sb_user.get("id")
    if not sb_uid:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Registration failed",
        )

    user = await sync_local_user(
        db,
        supabase_uid=sb_uid,
        email=payload.email,
        name=payload.name,
    )

    access_token = data.get("access_token")
    if not access_token:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Please confirm your email in Supabase before logging in, or disable email confirmation in Supabase Auth settings.",
        )

    return TokenResponse(
        access_token=access_token,
        user=UserSummary(id=user.id, name=user.name, email=user.email, role=user.role),
    )


@router.post("/login", response_model=TokenResponse)
async def login(
    payload: LoginRequest,
    request: Request,
    db: Annotated[AsyncSession, Depends(get_db)],
):
    data = await supabase_login(
        request.app.state.http_client,
        email=payload.email,
        password=payload.password,
    )
    sb_user = data.get("user") or {}
    sb_uid = sb_user.get("id", "")
    meta = sb_user.get("user_metadata") or {}

    user = await sync_local_user(
        db,
        supabase_uid=sb_uid,
        email=payload.email,
        name=meta.get("name"),
    )

    return TokenResponse(
        access_token=data["access_token"],
        user=UserSummary(id=user.id, name=user.name, email=user.email, role=user.role),
    )


@router.get("/me", response_model=UserSummary)
async def get_me(current_user: Annotated[User, Depends(get_current_user)]):
    return UserSummary(
        id=current_user.id,
        name=current_user.name,
        email=current_user.email,
        role=current_user.role,
    )
