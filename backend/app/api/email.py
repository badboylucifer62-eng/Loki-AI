from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from app.core.security import get_current_user, rate_limiter
from app.database import get_db
from app.models.learning import EmailDraft
from app.models.user import User
from app.schemas.schemas import EmailGenerateRequest
from app.services.email_service import generate_outreach_message

router = APIRouter(prefix='/api/email', tags=['email'], dependencies=[Depends(rate_limiter.check)])


async def _handle_email_action(
    payload: EmailGenerateRequest, mode: str, user: User, db: AsyncSession
):
    try:
        data = await generate_outreach_message(
            channel=payload.channel,
            tone=payload.tone,
            length_format=payload.length_format,
            language=payload.language,
            prospect_name=payload.prospect_name,
            company=payload.company,
            prospect_role=payload.prospect_role,
            value_prop=payload.value_prop,
            framework=payload.framework,
            existing_text=payload.existing_text,
            mode=mode,
        )
    except Exception as exc:
        raise HTTPException(status_code=502, detail=str(exc)) from exc

    if payload.save_draft and data.get('subject') and data.get('body'):
        draft = EmailDraft(
            user_id=user.id,
            lead_id=payload.lead_id,
            channel=payload.channel,
            tone=payload.tone,
            language=payload.language,
            subject=str(data['subject'])[:240],
            body=str(data['body']),
            critique=str(data.get('critique', '')),
            is_approved=True,
        )
        db.add(draft)
        await db.commit()
    return data


@router.post('/generate')
async def generate_email(
    payload: EmailGenerateRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    return await _handle_email_action(payload, 'generate', current_user, db)


@router.post('/improve')
async def improve_email(
    payload: EmailGenerateRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    return await _handle_email_action(payload, 'improve', current_user, db)


@router.post('/follow-up')
async def followup_sequence(
    payload: EmailGenerateRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    return await _handle_email_action(payload, 'follow_up', current_user, db)


@router.get('/drafts')
async def list_drafts(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    res = await db.execute(
        select(EmailDraft)
        .where(EmailDraft.user_id == current_user.id)
        .order_by(EmailDraft.updated_at.desc())
        .limit(50)
    )
    return [
        {
            'id': d.id,
            'channel': d.channel,
            'tone': d.tone,
            'language': d.language,
            'subject': d.subject,
            'body': d.body,
            'critique': d.critique,
            'updated_at': d.updated_at,
        }
        for d in res.scalars()
    ]
