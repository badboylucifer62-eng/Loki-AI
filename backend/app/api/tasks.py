from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from app.core.permissions import assert_owner
from app.core.security import get_current_user, rate_limiter
from app.database import get_db
from app.models.task import Reminder, Task
from app.models.user import User
from app.schemas.schemas import TaskCreate, TaskUpdate
from app.services.task_service import list_tasks_by_schedule

router = APIRouter(prefix='/api/tasks', tags=['tasks'], dependencies=[Depends(rate_limiter.check)])


@router.get('')
async def get_tasks(
    schedule: str = Query(default='all'),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    tasks = await list_tasks_by_schedule(db, current_user.id, schedule=schedule)
    return [
        {
            'id': t.id,
            'lead_id': t.lead_id,
            'title': t.title,
            'description': t.description,
            'due_date': t.due_date,
            'due_time': t.due_time,
            'priority': t.priority,
            'completed': t.completed,
            'source': t.source,
        }
        for t in tasks
    ]


@router.post('', status_code=status.HTTP_201_CREATED)
async def create_task(
    payload: TaskCreate,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    task = Task(
        user_id=current_user.id,
        lead_id=payload.lead_id,
        title=payload.title.strip(),
        description=payload.description.strip(),
        due_date=payload.due_date,
        due_time=payload.due_time,
        priority=payload.priority,
        source=payload.source,
    )
    db.add(task)
    await db.flush()

    if payload.remind_at:
        db.add(
            Reminder(
                task_id=task.id,
                user_id=current_user.id,
                remind_at=payload.remind_at,
            )
        )
    await db.commit()
    await db.refresh(task)
    return {'id': task.id, 'title': task.title, 'due_date': task.due_date, 'completed': task.completed}


@router.patch('/{task_id}')
async def update_task(
    task_id: str,
    payload: TaskUpdate,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    res = await db.execute(select(Task).where(Task.id == task_id))
    task = res.scalar_one_or_none()
    if not task:
        raise HTTPException(status_code=404, detail='Task not found.')
    assert_owner(task.user_id, current_user.id, 'task')

    for field, value in payload.model_dump(exclude_none=True).items():
        setattr(task, field, value)
    await db.commit()
    await db.refresh(task)
    return {'id': task.id, 'completed': task.completed, 'updated_at': task.updated_at}


@router.delete('/{task_id}')
async def delete_task(
    task_id: str,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    res = await db.execute(select(Task).where(Task.id == task_id))
    task = res.scalar_one_or_none()
    if not task:
        raise HTTPException(status_code=404, detail='Task not found.')
    assert_owner(task.user_id, current_user.id, 'task')
    await db.delete(task)
    await db.commit()
    return {'deleted': True, 'id': task_id}
