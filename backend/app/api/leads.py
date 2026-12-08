from fastapi import APIRouter, Body, Depends, HTTPException, Query, status
from sqlalchemy import or_, select
from sqlalchemy.ext.asyncio import AsyncSession
from app.core.permissions import assert_owner
from app.core.security import get_current_user, rate_limiter
from app.database import get_db
from app.models.lead import Lead, LeadInteraction
from app.models.user import User
from app.schemas.schemas import LeadCreate, LeadUpdate
from app.services.crm_service import find_duplicate_lead, import_leads_from_csv

router = APIRouter(prefix='/api/leads', tags=['leads'], dependencies=[Depends(rate_limiter.check)])


@router.get('')
async def get_leads(
    status_filter: str | None = Query(default=None, alias='status'),
    q: str | None = Query(default=None),
    limit: int = Query(default=50, ge=1, le=200),
    offset: int = Query(default=0, ge=0),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    stmt = select(Lead).where(Lead.user_id == current_user.id)
    if status_filter:
        stmt = stmt.where(Lead.status == status_filter)
    if q:
        pattern = f'%{q.strip()}%'
        stmt = stmt.where(
            or_(
                Lead.customer_name.ilike(pattern),
                Lead.company_name.ilike(pattern),
                Lead.email.ilike(pattern),
            )
        )
    stmt = stmt.order_by(Lead.updated_at.desc()).offset(offset).limit(limit)
    res = await db.execute(stmt)
    return [
        {
            'id': l.id,
            'customer_name': l.customer_name,
            'company_name': l.company_name,
            'phone_number': l.phone_number,
            'email': l.email,
            'job_title': l.job_title,
            'industry': l.industry,
            'location': l.location,
            'lead_source': l.lead_source,
            'customer_requirements': l.customer_requirements,
            'status': l.status,
            'preferred_language': l.preferred_language,
            'follow_up_date': l.follow_up_date,
            'notes': l.notes,
            'created_at': l.created_at,
            'updated_at': l.updated_at,
        }
        for l in res.scalars()
    ]


@router.post('', status_code=status.HTTP_201_CREATED)
async def create_lead(
    payload: LeadCreate,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    dup = await find_duplicate_lead(db, current_user.id, payload.email, payload.phone_number)
    if dup:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f'Duplicate lead detected matching {dup.customer_name} ({dup.company_name}).',
        )
    lead = Lead(
        user_id=current_user.id,
        **payload.model_dump(),
    )
    lead.email = lead.email.strip().lower()
    db.add(lead)
    await db.commit()
    await db.refresh(lead)
    return {'id': lead.id, 'customer_name': lead.customer_name, 'status': lead.status}


@router.patch('/{lead_id}')
async def update_lead(
    lead_id: str,
    payload: LeadUpdate,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    res = await db.execute(select(Lead).where(Lead.id == lead_id))
    lead = res.scalar_one_or_none()
    if not lead:
        raise HTTPException(status_code=404, detail='Lead not found.')
    assert_owner(lead.user_id, current_user.id, 'lead')

    for field, value in payload.model_dump(exclude_none=True).items():
        setattr(lead, field, value)
    await db.commit()
    await db.refresh(lead)
    return {'id': lead.id, 'status': lead.status, 'updated_at': lead.updated_at}


@router.delete('/{lead_id}')
async def delete_lead(
    lead_id: str,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    res = await db.execute(select(Lead).where(Lead.id == lead_id))
    lead = res.scalar_one_or_none()
    if not lead:
        raise HTTPException(status_code=404, detail='Lead not found.')
    assert_owner(lead.user_id, current_user.id, 'lead')
    await db.delete(lead)
    await db.commit()
    return {'deleted': True, 'id': lead_id}


@router.post('/import-csv')
async def import_csv(
    csv_text: str = Body(..., embed=True),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    return await import_leads_from_csv(db, current_user.id, csv_text)


@router.post('/{lead_id}/interactions', status_code=status.HTTP_201_CREATED)
async def log_interaction(
    lead_id: str,
    channel: str = Body(..., embed=True),
    summary: str = Body(..., embed=True),
    outcome: str = Body(default='', embed=True),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    res = await db.execute(select(Lead).where(Lead.id == lead_id))
    lead = res.scalar_one_or_none()
    if not lead:
        raise HTTPException(status_code=404, detail='Lead not found.')
    assert_owner(lead.user_id, current_user.id, 'lead')

    item = LeadInteraction(
        lead_id=lead.id,
        user_id=current_user.id,
        channel=channel,
        summary=summary,
        outcome=outcome,
    )
    db.add(item)
    await db.commit()
    await db.refresh(item)
    return {'id': item.id, 'channel': item.channel, 'summary': item.summary}
