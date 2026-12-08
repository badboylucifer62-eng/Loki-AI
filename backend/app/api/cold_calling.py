from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from app.core.permissions import assert_owner
from app.core.security import get_current_user, rate_limiter
from app.database import get_db
from app.models.learning import AnalyticsRecord, PracticeScore, PracticeSession
from app.models.user import User
from app.schemas.schemas import ColdCallEvaluateRequest, ColdCallStartRequest
from app.services.gemini_service import evaluate_cold_call_transcript

router = APIRouter(prefix='/api/cold-calling', tags=['cold-calling'], dependencies=[Depends(rate_limiter.check)])


@router.post('/start', status_code=status.HTTP_201_CREATED)
async def start_cold_call(
    payload: ColdCallStartRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    ps = PracticeSession(
        user_id=current_user.id,
        practice_type='cold_call',
        personality=payload.personality,
        difficulty=payload.difficulty,
        language=payload.language,
        transcript_json=[],
    )
    db.add(ps)
    await db.commit()
    await db.refresh(ps)
    return {
        'id': ps.id,
        'personality': ps.personality,
        'difficulty': ps.difficulty,
        'language': ps.language,
    }


@router.post('/evaluate')
async def evaluate_cold_call(
    payload: ColdCallEvaluateRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    transcript = [{'role': t.role, 'text': t.text} for t in payload.transcript]
    try:
        evaluation = await evaluate_cold_call_transcript(
            transcript,
            payload.personality,
            payload.difficulty,
            payload.language,
        )
    except Exception as exc:
        raise HTTPException(status_code=502, detail=str(exc)) from exc

    ps: PracticeSession | None = None
    if payload.practice_session_id:
        res = await db.execute(
            select(PracticeSession).where(PracticeSession.id == payload.practice_session_id)
        )
        ps = res.scalar_one_or_none()
        if ps:
            assert_owner(ps.user_id, current_user.id, 'practice session')
            ps.transcript_json = transcript
    if not ps:
        ps = PracticeSession(
            user_id=current_user.id,
            practice_type='cold_call',
            personality=payload.personality,
            difficulty=payload.difficulty,
            language=payload.language,
            transcript_json=transcript,
        )
        db.add(ps)
        await db.flush()

    total_score = int(evaluation.get('total_score', 70))
    score_row = PracticeScore(
        practice_session_id=ps.id,
        user_id=current_user.id,
        total_score=max(0, min(100, total_score)),
        criteria_scores=evaluation.get('criteria_scores', {}),
        strengths=evaluation.get('strengths', []),
        improvements=evaluation.get('improvements', []),
        summary=evaluation.get('overall_summary', ''),
    )
    db.add(score_row)
    db.add(
        AnalyticsRecord(
            user_id=current_user.id,
            metric_name='cold_call_score',
            metric_value=float(score_row.total_score),
            metadata_json={'personality': payload.personality, 'difficulty': payload.difficulty},
        )
    )
    await db.commit()
    return {'practice_session_id': ps.id, **evaluation}


@router.get('/history')
async def get_cold_call_history(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    res = await db.execute(
        select(PracticeSession, PracticeScore)
        .outerjoin(PracticeScore, PracticeScore.practice_session_id == PracticeSession.id)
        .where(PracticeSession.user_id == current_user.id)
        .order_by(PracticeSession.created_at.desc())
        .limit(30)
    )
    rows = []
    for ps, score in res.all():
        rows.append(
            {
                'id': ps.id,
                'personality': ps.personality,
                'difficulty': ps.difficulty,
                'language': ps.language,
                'total_score': score.total_score if score else None,
                'criteria_scores': score.criteria_scores if score else None,
                'summary': score.summary if score else '',
                'created_at': ps.created_at,
            }
        )
    return rows
