import csv
import io
from sqlalchemy import or_, select
from sqlalchemy.ext.asyncio import AsyncSession
from app.models.lead import Lead


async def find_duplicate_lead(
    db: AsyncSession, user_id: str, email: str, phone_number: str
) -> Lead | None:
    conditions = []
    if email.strip():
        conditions.append(Lead.email == email.strip().lower())
    if phone_number.strip():
        conditions.append(Lead.phone_number == phone_number.strip())
    if not conditions:
        return None
    res = await db.execute(select(Lead).where(Lead.user_id == user_id, or_(*conditions)).limit(1))
    return res.scalar_one_or_none()


async def import_leads_from_csv(db: AsyncSession, user_id: str, csv_text: str) -> dict[str, int]:
    reader = csv.DictReader(io.StringIO(csv_text))
    created = 0
    duplicates_skipped = 0
    for row in reader:
        name = (row.get('customer_name') or row.get('name') or '').strip()
        company = (row.get('company_name') or row.get('company') or '').strip()
        if not name or not company:
            continue
        email = (row.get('email') or '').strip().lower()
        phone = (row.get('phone_number') or row.get('phone') or '').strip()
        dup = await find_duplicate_lead(db, user_id, email, phone)
        if dup:
            duplicates_skipped += 1
            continue
        lead = Lead(
            user_id=user_id,
            customer_name=name[:140],
            company_name=company[:140],
            email=email[:200],
            phone_number=phone[:60],
            job_title=(row.get('job_title') or row.get('role') or '')[:120],
            industry=(row.get('industry') or '')[:100],
            location=(row.get('location') or '')[:120],
            lead_source=(row.get('lead_source') or 'csv_import')[:80],
            status=(row.get('status') or 'new')[:32],
            notes=(row.get('notes') or '')[:2000],
        )
        db.add(lead)
        created += 1
    await db.commit()
    return {'created': created, 'duplicates_skipped': duplicates_skipped}
