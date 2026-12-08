from fastapi import APIRouter, Depends
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession
from app.core.security import get_current_user, rate_limiter
from app.database import get_db
from app.models.conversation import Conversation
from app.models.lead import Lead
from app.models.learning import LearningProgress, PracticeScore
from app.models.task import Task
from app.models.user import User

router = APIRouter(prefix='/api/analytics', tags=['analytics'], dependencies=[Depends(rate_limiter.check)])


@router.get('/dashboard')
async def get_dashboard_analytics(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    leads_res = await db.execute(select(Lead.status, func.count(Lead.id)).where(Lead.user_id == current_user.id).group_by(Lead.status))
    pipeline_counts = {row[0]: row[1] for row in leads_res.all()}

    tasks_total = await db.scalar(select(func.count(Task.id)).where(Task.user_id == current_user.id)) or 0
    tasks_done = await db.scalar(select(func.count(Task.id)).where(Task.user_id == current_user.id, Task.completed.is_(True))) or 0
    conv_count = await db.scalar(select(func.count(Conversation.id)).where(Conversation.user_id == current_user.id)) or 0
    lessons_done = await db.scalar(select(func.count(LearningProgress.id)).where(LearningProgress.user_id == current_user.id, LearningProgress.completed.is_(True))) or 0
    avg_call_score = await db.scalar(select(func.avg(PracticeScore.total_score)).where(PracticeScore.user_id == current_user.id))

    return {
        'total_leads': sum(pipeline_counts.values()),
        'pipeline_breakdown': pipeline_counts,
        'tasks_total': tasks_total,
        'tasks_completed': tasks_done,
        'conversations_count': conv_count,
        'lessons_completed': lessons_done,
        'average_call_score': round(float(avg_call_score), 1) if avg_call_score is not None else None,
    }


@router.get('/performance')
async def get_performance_series(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    scores_res = await db.execute(
        select(PracticeScore)
        .where(PracticeScore.user_id == current_user.id)
        .order_by(PracticeScore.created_at.asc())
        .limit(30)
    )
    return {
        'call_scores': [
            {
                'id': s.id,
                'total_score': s.total_score,
                'criteria_scores': s.criteria_scores,
                'created_at': s.created_at,
            }
            for s in scores_res.scalars()
        ]
    }
