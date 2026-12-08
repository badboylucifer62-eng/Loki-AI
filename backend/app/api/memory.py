from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from app.core.permissions import assert_owner
from app.core.security import get_current_user, rate_limiter
from app.database import get_db
from app.models.memory import UserMemory
from app.models.user import User
from app.schemas.schemas import MemoryCreate, MemoryUpdate
from app.services.memory_service import list_user_memories, upsert_memory

router = APIRouter(prefix='/api/memory', tags=['memory'], dependencies=[Depends(rate_limiter.check)])


@router.get('')
async def get_memories(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    items = await list_user_memories(db, current_user.id)
    return [
        {
            'id': m.id,
            'category': m.category,
            'memory_key': m.memory_key,
            'content': m.content,
            'is_approved': m.is_approved,
            'updated_at': m.updated_at,
        }
        for m in items
    ]


@router.post('', status_code=status.HTTP_201_CREATED)
async def create_or_update_memory(
    payload: MemoryCreate,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    try:
        mem = await upsert_memory(
            db,
            current_user.id,
            payload.category,
            payload.memory_key,
            payload.content,
            payload.is_approved,
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    return {
        'id': mem.id,
        'category': mem.category,
        'memory_key': mem.memory_key,
        'content': mem.content,
        'is_approved': mem.is_approved,
    }


@router.patch('/{memory_id}')
async def patch_memory(
    memory_id: str,
    payload: MemoryUpdate,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    res = await db.execute(select(UserMemory).where(UserMemory.id == memory_id))
    mem = res.scalar_one_or_none()
    if not mem:
        raise HTTPException(status_code=404, detail='Memory not found.')
    assert_owner(mem.user_id, current_user.id, 'memory')
    if payload.content is not None:
        mem.content = payload.content.strip()
    if payload.is_approved is not None:
        mem.is_approved = payload.is_approved
    await db.commit()
    await db.refresh(mem)
    return {'id': mem.id, 'content': mem.content, 'is_approved': mem.is_approved}


@router.delete('/{memory_id}')
async def delete_memory(
    memory_id: str,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    res = await db.execute(select(UserMemory).where(UserMemory.id == memory_id))
    mem = res.scalar_one_or_none()
    if not mem:
        raise HTTPException(status_code=404, detail='Memory not found.')
    assert_owner(mem.user_id, current_user.id, 'memory')
    await db.delete(mem)
    await db.commit()
    return {'deleted': True, 'id': memory_id}
