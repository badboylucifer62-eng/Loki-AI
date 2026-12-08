from datetime import date, timedelta
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from app.models.task import Task


async def list_tasks_by_schedule(
    db: AsyncSession, user_id: str, schedule: str = 'all'
) -> list[Task]:
    stmt = select(Task).where(Task.user_id == user_id)
    today_str = date.today().isoformat()
    if schedule == 'daily':
        stmt = stmt.where(Task.due_date == today_str)
    elif schedule == 'weekly':
        end_str = (date.today() + timedelta(days=7)).isoformat()
        stmt = stmt.where(Task.due_date >= today_str, Task.due_date <= end_str)
    elif schedule == 'pending':
        stmt = stmt.where(Task.completed.is_(False))
    stmt = stmt.order_by(Task.due_date.asc(), Task.created_at.desc()).limit(100)
    res = await db.execute(stmt)
    return list(res.scalars().all())
