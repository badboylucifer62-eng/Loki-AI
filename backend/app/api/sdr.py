from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from app.core.security import get_current_user, rate_limiter
from app.database import get_db
from app.models.learning import LearningProgress, SdrCourse, SdrLesson
from app.models.user import User
from app.schemas.schemas import SdrPracticeSubmit
from app.services.sdr_service import ensure_sdr_curriculum_seeded, get_user_sdr_progress

router = APIRouter(prefix='/api/sdr', tags=['sdr'], dependencies=[Depends(rate_limiter.check)])


@router.get('/courses')
async def list_courses(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    await ensure_sdr_curriculum_seeded(db)
    res = await db.execute(select(SdrCourse).order_by(SdrCourse.sort_order.asc()))
    return [
        {'id': c.id, 'slug': c.slug, 'title': c.title, 'description': c.description}
        for c in res.scalars()
    ]


@router.get('/lessons')
async def list_lessons(
    course_slug: str | None = Query(default=None),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    await ensure_sdr_curriculum_seeded(db)
    stmt = select(SdrLesson).join(SdrCourse)
    if course_slug:
        stmt = stmt.where(SdrCourse.slug == course_slug)
    res = await db.execute(stmt)
    return [
        {
            'id': l.id,
            'course_id': l.course_id,
            'level': l.level,
            'title': l.title,
            'content': l.content,
            'real_world_example': l.real_world_example,
            'practical_exercise': l.practical_exercise,
            'quiz': l.quiz_json,
        }
        for l in res.scalars()
    ]


@router.post('/practice')
async def submit_practice(
    payload: SdrPracticeSubmit,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    await ensure_sdr_curriculum_seeded(db)
    c_res = await db.execute(select(SdrCourse).where(SdrCourse.slug == payload.course_slug))
    course = c_res.scalar_one_or_none()
    if not course:
        raise HTTPException(status_code=404, detail='SDR course topic not found.')

    prog_res = await db.execute(
        select(LearningProgress).where(
            LearningProgress.user_id == current_user.id,
            LearningProgress.course_id == course.id,
            LearningProgress.level == payload.level,
        )
    )
    prog = prog_res.scalar_one_or_none()
    if prog:
        prog.completed = payload.completed
        prog.quiz_score = max(prog.quiz_score, payload.quiz_score)
    else:
        prog = LearningProgress(
            user_id=current_user.id,
            course_id=course.id,
            level=payload.level,
            completed=payload.completed,
            quiz_score=payload.quiz_score,
        )
        db.add(prog)
    await db.commit()
    return {'ok': True, 'course_slug': payload.course_slug, 'level': payload.level, 'quiz_score': prog.quiz_score}


@router.get('/progress')
async def get_progress(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    items = await get_user_sdr_progress(db, current_user.id)
    return [
        {
            'id': p.id,
            'course_id': p.course_id,
            'level': p.level,
            'completed': p.completed,
            'quiz_score': p.quiz_score,
        }
        for p in items
    ]
