from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from app.models.conversation import Conversation, ConversationSummary, Message


async def list_user_conversations(db: AsyncSession, user_id: str, limit: int = 30) -> list[Conversation]:
    result = await db.execute(
        select(Conversation)
        .where(Conversation.user_id == user_id)
        .order_by(Conversation.updated_at.desc())
        .limit(limit)
    )
    return list(result.scalars().all())


async def add_message_to_conversation(
    db: AsyncSession,
    user_id: str,
    conversation_id: str,
    role: str,
    content: str,
    language: str = 'en',
    token_count: int = 0,
) -> Message:
    msg = Message(
        conversation_id=conversation_id,
        user_id=user_id,
        role=role,
        content=content,
        language=language,
        token_count=token_count,
    )
    db.add(msg)
    await db.commit()
    await db.refresh(msg)
    return msg


async def upsert_conversation_summary(
    db: AsyncSession,
    user_id: str,
    conversation_id: str,
    summary_text: str,
    key_topics: str = '',
) -> ConversationSummary:
    res = await db.execute(
        select(ConversationSummary).where(ConversationSummary.conversation_id == conversation_id)
    )
    summary = res.scalar_one_or_none()
    if summary:
        summary.summary_text = summary_text
        summary.key_topics = key_topics
    else:
        summary = ConversationSummary(
            conversation_id=conversation_id,
            user_id=user_id,
            summary_text=summary_text,
            key_topics=key_topics,
        )
        db.add(summary)
    await db.commit()
    await db.refresh(summary)
    return summary
