import re
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from app.models.memory import UserMemory

SENSITIVE_PATTERNS = [
    re.compile(r'\b\d{4}[-\s]?\d{4}[-\s]?\d{4}[-\s]?\d{4}\b'),  # card-like numbers
    re.compile(r'\b\d{3}-\d{2}-\d{4}\b'),  # SSN-like
    re.compile(r'(?i)(password|secret_key|api_key)\s*[:=]'),
]


def contains_sensitive_pii(text: str) -> bool:
    return any(p.search(text) for p in SENSITIVE_PATTERNS)


async def list_user_memories(db: AsyncSession, user_id: str) -> list[UserMemory]:
    result = await db.execute(
        select(UserMemory)
        .where(UserMemory.user_id == user_id)
        .order_by(UserMemory.updated_at.desc())
        .limit(100)
    )
    return list(result.scalars().all())


async def upsert_memory(
    db: AsyncSession,
    user_id: str,
    category: str,
    memory_key: str,
    content: str,
    is_approved: bool = True,
) -> UserMemory:
    if contains_sensitive_pii(content):
        raise ValueError('Sensitive credentials or payment identifiers cannot be stored in memory.')

    existing_q = await db.execute(
        select(UserMemory).where(
            UserMemory.user_id == user_id,
            UserMemory.category == category,
            UserMemory.memory_key == memory_key.strip(),
        )
    )
    mem = existing_q.scalar_one_or_none()
    if mem:
        mem.content = content.strip()
        mem.is_approved = is_approved
    else:
        mem = UserMemory(
            user_id=user_id,
            category=category,
            memory_key=memory_key.strip(),
            content=content.strip(),
            is_approved=is_approved,
        )
        db.add(mem)
    await db.commit()
    await db.refresh(mem)
    return mem


async def build_memory_context(db: AsyncSession, user_id: str, memory_enabled: bool) -> str:
    if not memory_enabled:
        return ''
    memories = await list_user_memories(db, user_id)
    approved = [m for m in memories if m.is_approved][:15]
    return '\n'.join(f'- [{m.category}] {m.memory_key}: {m.content}' for m in approved)
