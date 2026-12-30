import os
from datetime import UTC, datetime, timedelta
from typing import Annotated, Any

import httpx
from fastapi import Depends, HTTPException, Request, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from jose import JWTError, jwt
from passlib.context import CryptContext
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.database import get_db
from app.models.user import User

JWT_ALGORITHM = os.getenv("JWT_ALGORITHM", "HS256")
ACCESS_TOKEN_EXPIRE_MINUTES = int(os.getenv("ACCESS_TOKEN_EXPIRE_MINUTES", "1440"))

pwd_context = CryptContext(schemes=["bcrypt"], deprecated="auto")
security = HTTPBearer()
_jwks_cache: dict[str, Any] | None = None


async def _get_jwks(client: httpx.AsyncClient, force_refresh: bool = False) -> dict[str, Any]:
    global _jwks_cache
    if _jwks_cache is not None and not force_refresh:
        return _jwks_cache
    url, _ = _get_supabase_config()
    resp = await client.get(f"{url}/auth/v1/.well-known/jwks.json")
    resp.raise_for_status()
    _jwks_cache = resp.json()
    return _jwks_cache


async def _decode_jwt(token: str, client: httpx.AsyncClient | None = None) -> dict[str, Any]:
    header = jwt.get_unverified_header(token)
    alg = header.get("alg", JWT_ALGORITHM)

    if alg in ("ES256", "RS256"):
        if client is None:
            raise JWTError("HTTP client unavailable for JWKS fetch")
        jwks = await _get_jwks(client)
        kid = header.get("kid")
        keys = jwks.get("keys", [])
        matching = [k for k in keys if not kid or k.get("kid") == kid]
        if not matching:
            jwks = await _get_jwks(client, force_refresh=True)
            matching = [k for k in jwks.get("keys", []) if not kid or k.get("kid") == kid]
        if not matching:
            raise JWTError("Matching JWK not found")
        return jwt.decode(
            token,
            matching[0],
            algorithms=[alg],
            options={"verify_aud": False},
        )

    return jwt.decode(
        token,
        _get_jwt_secret(),
        algorithms=[JWT_ALGORITHM],
        options={"verify_aud": False},
    )


def _get_jwt_secret() -> str:
    return (
        os.getenv("SUPABASE_JWT_SECRET")
        or os.getenv("JWT_SECRET_KEY")
        or "dev-secret-change-in-production"
    )


def _get_supabase_config() -> tuple[str, str]:
    url = os.getenv("SUPABASE_URL", "").rstrip("/")
    anon_key = os.getenv("SUPABASE_ANON_KEY", "")
    if not url or not anon_key:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Supabase Auth is not configured (missing SUPABASE_URL or SUPABASE_ANON_KEY)",
        )
    return url, anon_key


def hash_password(password: str) -> str:
    return pwd_context.hash(password)


def verify_password(plain_password: str, password_hash: str) -> bool:
    return pwd_context.verify(plain_password, password_hash)


def create_access_token(data: dict, expires_delta: timedelta | None = None) -> str:
    to_encode = data.copy()
    expire = datetime.now(UTC) + (
        expires_delta or timedelta(minutes=ACCESS_TOKEN_EXPIRE_MINUTES)
    )
    to_encode.update({"exp": expire, "aud": "authenticated"})
    return jwt.encode(to_encode, _get_jwt_secret(), algorithm=JWT_ALGORITHM)


async def supabase_signup(
    client: httpx.AsyncClient, name: str, email: str, password: str
) -> dict[str, Any]:
    url, anon_key = _get_supabase_config()
    resp = await client.post(
        f"{url}/auth/v1/signup",
        headers={"apikey": anon_key, "Content-Type": "application/json"},
        json={"email": email, "password": password, "data": {"name": name}},
    )
    if resp.status_code >= 400:
        detail = resp.json().get("msg") or resp.json().get("error_description") or resp.text
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(detail))
    return resp.json()


async def supabase_login(
    client: httpx.AsyncClient, email: str, password: str
) -> dict[str, Any]:
    url, anon_key = _get_supabase_config()
    resp = await client.post(
        f"{url}/auth/v1/token?grant_type=password",
        headers={"apikey": anon_key, "Content-Type": "application/json"},
        json={"email": email, "password": password},
    )
    if resp.status_code >= 400:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email or password",
        )
    return resp.json()


async def sync_local_user(
    db: AsyncSession,
    supabase_uid: str,
    email: str,
    name: str | None = None,
) -> User:
    user = (
        await db.execute(select(User).where(User.supabase_uid == supabase_uid))
    ).scalar_one_or_none()
    if user:
        return user

    user = (
        await db.execute(select(User).where(User.email == email))
    ).scalar_one_or_none()
    if user:
        user.supabase_uid = supabase_uid
        await db.commit()
        await db.refresh(user)
        return user

    user = User(
        supabase_uid=supabase_uid,
        name=name or email.split("@")[0],
        email=email,
        role="user",
    )
    db.add(user)
    await db.commit()
    await db.refresh(user)
    return user


async def get_current_user(
    request: Request,
    credentials: Annotated[HTTPAuthorizationCredentials, Depends(security)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> User:
    credentials_exception = HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Could not validate credentials",
        headers={"WWW-Authenticate": "Bearer"},
    )
    try:
        http_client = getattr(request.app.state, "http_client", None)
        payload = await _decode_jwt(credentials.credentials, client=http_client)
        sub: str | None = payload.get("sub")
        if sub is None:
            raise credentials_exception
    except (JWTError, httpx.HTTPError):
        raise credentials_exception

    # Look up by supabase_uid first, then fallback to numeric id for legacy tokens
    user = (
        await db.execute(select(User).where(User.supabase_uid == sub))
    ).scalar_one_or_none()
    if not user and sub.isdigit():
        user = (
            await db.execute(select(User).where(User.id == int(sub)))
        ).scalar_one_or_none()

    if not user and payload.get("email"):
        meta = payload.get("user_metadata") or {}
        user = await sync_local_user(
            db,
            supabase_uid=sub,
            email=payload["email"],
            name=meta.get("name"),
        )

    if user is None:
        raise credentials_exception
    return user


async def require_admin(
    current_user: Annotated[User, Depends(get_current_user)],
) -> User:
    if current_user.role != "admin":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Admin access required",
        )
    return current_user
