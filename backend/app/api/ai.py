from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from app.core.permissions import assert_owner
from app.core.security import get_current_user, rate_limiter
from app.database import get_db
from app.models.conversation import Conversation
from app.models.lead import Lead
from app.models.learning import AnalyticsRecord
from app.models.task import Task
from app.models.user import User, UserSetting
from app.schemas.schemas import AiChatRequest, SummarizeRequest
from app.services.conversation_service import add_message_to_conversation, upsert_conversation_summary
from app.services.gemini_service import build_system_instruction, generate_chat_reply
from app.services.memory_service import build_memory_context

router = APIRouter(prefix='/api/ai', tags=['ai'], dependencies=[Depends(rate_limiter.check)])


async def _load_user_context(db: AsyncSession, user: User) -> tuple[str, str, str]:
    s_res = await db.execute(select(UserSetting).where(UserSetting.user_id == user.id))
    settings = s_res.scalar_one_or_none()
    memory_enabled = settings.memory_enabled if settings else True
    user_pitch = settings.product_pitch if settings else ''

    mem_ctx = await build_memory_context(db, user.id, memory_enabled)
    leads_res = await db.execute(select(Lead).where(Lead.user_id == user.id).limit(12))
    tasks_res = await db.execute(select(Task).where(Task.user_id == user.id, Task.completed.is_(False)).limit(10))
    leads_lines = '\n'.join(f'- {l.customer_name} ({l.company_name}) [{l.status}]' for l in leads_res.scalars())
    tasks_lines = '\n'.join(f'- {t.title} (due {t.due_date}, {t.priority})' for t in tasks_res.scalars())
    crm_ctx = '\n'.join(p for p in [leads_lines, tasks_lines] if p)
    return mem_ctx, crm_ctx, user_pitch


@router.post('/chat')
async def ai_chat(
    payload: AiChatRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    mem_ctx, crm_ctx, user_pitch = await _load_user_context(db, current_user)
    sys_prompt = build_system_instruction(
        mode=payload.mode,
        language=payload.language,
        scenario=payload.scenario,
        memory_context=mem_ctx,
        leads_context=crm_ctx,
        user_pitch=user_pitch,
    )
    try:
        reply, tokens = await generate_chat_reply(
            [{'role': m.role, 'text': m.text} for m in payload.messages],
            sys_prompt,
        )
    except Exception as exc:
        raise HTTPException(status_code=502, detail=str(exc)) from exc

    if payload.conversation_id:
        conv_res = await db.execute(select(Conversation).where(Conversation.id == payload.conversation_id))
        conv = conv_res.scalar_one_or_none()
        if conv:
            assert_owner(conv.user_id, current_user.id, 'conversation')
            last_user = next((m for m in reversed(payload.messages) if m.role == 'user'), None)
            if last_user:
                await add_message_to_conversation(
                    db, current_user.id, conv.id, 'user', last_user.text, payload.language
                )
            await add_message_to_conversation(
                db, current_user.id, conv.id, 'assistant', reply, payload.language, tokens
            )

    if tokens > 0:
        db.add(
            AnalyticsRecord(
                user_id=current_user.id,
                metric_name='ai_tokens_used',
                metric_value=float(tokens),
                metadata_json={'mode': payload.mode, 'language': payload.language},
            )
        )
        await db.commit()

    return {'text': reply, 'tokens_used': tokens}


@router.post('/respond')
async def ai_respond(
    payload: AiChatRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    return await ai_chat(payload, current_user, db)


@router.post('/summarize')
async def ai_summarize(
    payload: SummarizeRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    if not payload.messages:
        return {'summary': ''}
    transcript = '\n'.join(f'{m.role}: {m.text}' for m in payload.messages[-20:])
    try:
        summary, _ = await generate_chat_reply(
            [{'role': 'user', 'text': f'Summarize key takeaways and user goals in 2 sentences:\n{transcript}'}],
            'Summarize accurately without adding unverified facts.',
        )
    except Exception as exc:
        raise HTTPException(status_code=502, detail=str(exc)) from exc

    if payload.conversation_id:
        conv_res = await db.execute(select(Conversation).where(Conversation.id == payload.conversation_id))
        conv = conv_res.scalar_one_or_none()
        if conv:
            assert_owner(conv.user_id, current_user.id, 'conversation')
            await upsert_conversation_summary(db, current_user.id, conv.id, summary)

    return {'summary': summary}
