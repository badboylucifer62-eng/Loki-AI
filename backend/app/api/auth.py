from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from app.core.security import (
    create_access_token,
    get_current_user,
    hash_password,
    rate_limiter,
    verify_password,
)
from app.database import get_db
from app.models.user import User, UserSetting
from app.schemas.schemas import (
    LoginRequest,
    RegisterRequest,
    TokenResponse,
    UserOut,
    UserSettingsUpdate,
)

router = APIRouter(prefix='/api/auth', tags=['auth'], dependencies=[Depends(rate_limiter.check)])


def _to_user_out(user: User, settings: UserSetting) -> UserOut:
    return UserOut(
        id=user.id,
        email=user.email,
        full_name=user.full_name,
        preferred_language=settings.preferred_language,
        preferred_voice=settings.preferred_voice,
        memory_enabled=settings.memory_enabled,
        target_role=settings.target_role,
        product_pitch=settings.product_pitch,
        daily_call_target=settings.daily_call_target,
    )


@router.post('/register', response_model=TokenResponse, status_code=status.HTTP_201_CREATED)
async def register(payload: RegisterRequest, db: AsyncSession = Depends(get_db)):
    email_norm = payload.email.strip().lower()
    existing = await db.execute(select(User).where(User.email == email_norm))
    if existing.scalar_one_or_none():
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail='An account with this email already exists.',
        )

    user = User(
        email=email_norm,
        hashed_password=hash_password(payload.password),
        full_name=payload.full_name.strip(),
    )
    db.add(user)
    await db.flush()

    settings = UserSetting(user_id=user.id)
    db.add(settings)
    await db.commit()
    await db.refresh(user)
    await db.refresh(settings)

    token = create_access_token(user.id)
    return TokenResponse(access_token=token, user=_to_user_out(user, settings))


@router.post('/login', response_model=TokenResponse)
async def login(payload: LoginRequest, db: AsyncSession = Depends(get_db)):
    email_norm = payload.email.strip().lower()
    res = await db.execute(select(User).where(User.email == email_norm, User.is_active.is_(True)))
    user = res.scalar_one_or_none()
    if not user or not verify_password(payload.password, user.hashed_password):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail='Invalid email or password.',
        )

    s_res = await db.execute(select(UserSetting).where(UserSetting.user_id == user.id))
    settings = s_res.scalar_one_or_none()
    if not settings:
        settings = UserSetting(user_id=user.id)
        db.add(settings)
        await db.commit()
        await db.refresh(settings)

    token = create_access_token(user.id)
    return TokenResponse(access_token=token, user=_to_user_out(user, settings))


@router.post('/logout')
async def logout(current_user: User = Depends(get_current_user)):
    return {'ok': True, 'user_id': current_user.id}


@router.get('/me', response_model=UserOut)
async def me(current_user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    s_res = await db.execute(select(UserSetting).where(UserSetting.user_id == current_user.id))
    settings = s_res.scalar_one_or_none()
    if not settings:
        settings = UserSetting(user_id=current_user.id)
        db.add(settings)
        await db.commit()
        await db.refresh(settings)
    return _to_user_out(current_user, settings)


@router.patch('/settings', response_model=UserOut)
async def update_settings(
    payload: UserSettingsUpdate,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    s_res = await db.execute(select(UserSetting).where(UserSetting.user_id == current_user.id))
    settings = s_res.scalar_one_or_none()
    if not settings:
        settings = UserSetting(user_id=current_user.id)
        db.add(settings)

    for field, value in payload.model_dump(exclude_none=True).items():
        setattr(settings, field, value)
    await db.commit()
    await db.refresh(settings)
    return _to_user_out(current_user, settings)
