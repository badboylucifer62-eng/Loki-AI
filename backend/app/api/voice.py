from datetime import datetime, timezone
from fastapi import APIRouter, Depends, HTTPException, WebSocket, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from app.core.permissions import assert_owner
from app.core.security import authenticate_websocket, get_current_user, rate_limiter
from app.database import AsyncSessionLocal, get_db
from app.models.conversation import VoiceSession
from app.models.user import User, UserSetting
from app.schemas.schemas import VoiceSessionCreate
from app.services.memory_service import build_memory_context
from app.services.voice_service import run_voice_bridge

router = APIRouter(tags=['voice'])


@router.post('/api/voice/session', status_code=status.HTTP_201_CREATED, dependencies=[Depends(rate_limiter.check)])
async def create_voice_session(
    payload: VoiceSessionCreate,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    vs = VoiceSession(
        user_id=current_user.id,
        conversation_id=payload.conversation_id,
        mode=payload.mode,
        language=payload.language,
        voice_name=payload.voice_name,
        status='ready',
    )
    db.add(vs)
    await db.commit()
    await db.refresh(vs)
    return {
        'id': vs.id,
        'mode': vs.mode,
        'language': vs.language,
        'voice_name': vs.voice_name,
        'status': vs.status,
        'ws_path': f'/ws/voice/{vs.id}',
    }


@router.get('/api/voice/session/{session_id}', dependencies=[Depends(rate_limiter.check)])
async def get_voice_session(
    session_id: str,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    res = await db.execute(select(VoiceSession).where(VoiceSession.id == session_id))
    vs = res.scalar_one_or_none()
    if not vs:
        raise HTTPException(status_code=404, detail='Voice session not found.')
    assert_owner(vs.user_id, current_user.id, 'voice session')
    return {
        'id': vs.id,
        'mode': vs.mode,
        'language': vs.language,
        'voice_name': vs.voice_name,
        'status': vs.status,
        'duration_seconds': vs.duration_seconds,
        'created_at': vs.created_at,
    }


@router.websocket('/ws/voice/{session_id}')
async def voice_websocket_endpoint(websocket: WebSocket, session_id: str):
    await websocket.accept()
    async with AsyncSessionLocal() as db:
        try:
            user = await authenticate_websocket(websocket, db)
            res = await db.execute(select(VoiceSession).where(VoiceSession.id == session_id))
            vs = res.scalar_one_or_none()
            if not vs:
                await websocket.send_json({'type': 'error', 'message': 'Voice session not found.'})
                await websocket.close(code=1008)
                return
            assert_owner(vs.user_id, user.id, 'voice session')

            vs.status = 'live'
            await db.commit()

            s_res = await db.execute(select(UserSetting).where(UserSetting.user_id == user.id))
            settings = s_res.scalar_one_or_none()
            mem_ctx = await build_memory_context(
                db, user.id, settings.memory_enabled if settings else True
            )

            started = datetime.now(timezone.utc)
            await run_voice_bridge(
                websocket=websocket,
                mode=vs.mode,
                language=vs.language,
                voice_name=vs.voice_name,
                memory_context=mem_ctx,
                user_pitch=settings.product_pitch if settings else '',
            )
            vs.status = 'ended'
            vs.ended_at = datetime.now(timezone.utc)
            vs.duration_seconds = int((vs.ended_at - started).total_seconds())
            await db.commit()
        except Exception as exc:
            await websocket.send_json({'type': 'error', 'message': str(exc)})
            await websocket.close(code=1011)
