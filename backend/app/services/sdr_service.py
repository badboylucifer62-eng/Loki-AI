from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from app.models.learning import LearningProgress, SdrCourse, SdrLesson

SDR_TOPICS_CATALOG = [
    ('cold-calling', 'Cold Calling', 'Master pattern-interrupt openers, tone control, and 30-second permission hooks.'),
    ('cold-emailing', 'Cold Emailing', 'Write relevant, concise outbound emails that earn replies without spam triggers.'),
    ('lead-generation', 'Lead Generation', 'Build high-intent prospect lists using trigger events and ICP filters.'),
    ('lead-qualification', 'Lead Qualification', 'Run BANT, MEDDIC, and pain-first qualification without sounding like an interrogation.'),
    ('b2b-sales', 'B2B Sales', 'Navigate multi-stakeholder buying committees, ROI cases, and enterprise cycles.'),
    ('b2c-sales', 'B2C Sales', 'Drive fast emotional clarity, trust, and same-call conversions with consumers.'),
    ('linkedin-prospecting', 'LinkedIn Prospecting', 'Convert profile views, connection notes, and voice notes into booked meetings.'),
    ('sales-pitching', 'Sales Pitching', 'Anchor value propositions to buyer pain rather than reciting feature lists.'),
    ('objection-handling', 'Objection Handling', 'Acknowledge, isolate, and reframe common brush-offs like "send an email" or "no budget".'),
    ('appointment-setting', 'Appointment Setting', 'Lock in calendar invites with clear agendas and high show-up rates.'),
    ('follow-up-strategies', 'Follow-up Strategies', 'Design multi-channel 14-day follow-up cadences that add fresh value on every touch.'),
    ('crm-management', 'CRM Management', 'Maintain clean pipeline hygiene, next-step dates, and interaction notes.'),
    ('sales-pipeline-management', 'Sales Pipeline Management', 'Balance top-of-funnel volume with stage conversion velocity.'),
    ('negotiation', 'Negotiation', 'Trade value for value, protect pricing integrity, and close win-win terms.'),
    ('sales-analytics', 'Sales Analytics', 'Track dial-to-connect, reply rates, and meeting conversion metrics daily.'),
    ('business-development', 'Business Development', 'Spot strategic partnerships, expansion accounts, and new market verticals.'),
    ('communication-skills', 'Communication Skills', 'Improve pacing, vocal tonality, mirroring, and concise executive storytelling.'),
    ('market-research', 'Market Research', 'Synthesize industry shifts, annual reports, and buyer personas before outreach.'),
    ('competitor-analysis', 'Competitor Analysis', 'Build battlecards to win against entrenched vendors ethically and credibly.'),
    ('time-management', 'Time Management', 'Run strict power-hour call blocks and batch research for maximum daily output.'),
]


async def ensure_sdr_curriculum_seeded(db: AsyncSession) -> None:
    existing = await db.execute(select(SdrCourse).limit(1))
    if existing.scalar_one_or_none():
        return

    for idx, (slug, title, desc) in enumerate(SDR_TOPICS_CATALOG):
        course = SdrCourse(slug=slug, title=title, description=desc, sort_order=idx + 1)
        db.add(course)
        await db.flush()
        for level in ('beginner', 'intermediate', 'advanced'):
            lesson = SdrLesson(
                course_id=course.id,
                level=level,
                title=f'{title} — {level.capitalize()} Mastery',
                content=f'{level.capitalize()} curriculum for {title}: {desc}',
                real_world_example=f'Real SDR scenario applying {title} ({level}) on a live prospect.',
                practical_exercise=f'Practice a 60-second voice drill demonstrating {title} at the {level} tier.',
                quiz_json={
                    'question': f'What is the highest-leverage habit in {title} ({level})?',
                    'options': [
                        'Lead with buyer-specific relevance and a clear next step',
                        'Read a generic 2-minute script without pausing',
                        'Avoid asking discovery questions',
                    ],
                    'answer_index': 0,
                },
            )
            db.add(lesson)
    await db.commit()


async def get_user_sdr_progress(db: AsyncSession, user_id: str) -> list[LearningProgress]:
    res = await db.execute(select(LearningProgress).where(LearningProgress.user_id == user_id))
    return list(res.scalars().all())
