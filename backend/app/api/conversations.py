from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from app.core.permissions import assert_owner
from app.core.security import get_current_user, rate_limiter
from app.database import get_db
from app.models.conversation import Conversation, ConversationSummary, Message
from app.models.user import User
from app.schemas.schemas import ConversationCreate
from app.services.conversation_service import list_user_conversations

router = APIRouter(prefix='/api/conversations', tags=['conversations'], dependencies=[Depends(rate_limiter.check)])


@router.get('')
async def get_conversations(
    limit: int = Query(default=30, ge=1, le=100),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    items = await list_user_conversations(db, current_user.id, limit=limit)
    return [
        {
            'id': c.id,
            'mode': c.mode,
            'language': c.language,
            'title': c.title,
            'scenario': c.scenario,
            'created_at': c.created_at,
            'updated_at': c.updated_at,
        }
        for c in items
    ]


@router.post('', status_code=status.HTTP_201_CREATED)
async def create_conversation(
    payload: ConversationCreate,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    conv = Conversation(
        user_id=current_user.id,
        title=payload.title.strip(),
        mode=payload.mode,
        language=payload.language,
        scenario=payload.scenario,
    )
    db.add(conv)
    await db.commit()
    await db.refresh(conv)
    return {
        'id': conv.id,
        'mode': conv.mode,
        'language': conv.language,
        'title': conv.title,
        'scenario': conv.scenario,
        'created_at': conv.created_at,
    }


@router.get('/{conversation_id}')
async def get_conversation(
    conversation_id: str,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    res = await db.execute(select(Conversation).where(Conversation.id == conversation_id))
    conv = res.scalar_one_or_none()
    if not conv:
        raise HTTPException(status_code=404, detail='Conversation not found.')
    assert_owner(conv.user_id, current_user.id, 'conversation')

    msgs_res = await db.execute(
        select(Message).where(Message.conversation_id == conv.id).order_by(Message.created_at.asc())
    )
    sum_res = await db.execute(
        select(ConversationSummary).where(ConversationSummary.conversation_id == conv.id)
    )
    summary = sum_res.scalar_one_or_none()
    return {
        'id': conv.id,
        'title': conv.title,
        'mode': conv.mode,
        'language': conv.language,
        'summary': summary.summary_text if summary else '',
        'messages': [
            {'id': m.id, 'role': m.role, 'content': m.content, 'language': m.language, 'created_at': m.created_at}
            for m in msgs_res.scalars()
        ],
    }


@router.delete('/{conversation_id}')
async def delete_conversation(
    conversation_id: str,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    res = await db.execute(select(Conversation).where(Conversation.id == conversation_id))
    conv = res.scalar_one_or_none()
    if not conv:
        raise HTTPException(status_code=404, detail='Conversation not found.')
    assert_owner(conv.user_id, current_user.id, 'conversation')
    await db.delete(conv)
    await db.commit()
    return {'deleted': True, 'id': conversation_id}
