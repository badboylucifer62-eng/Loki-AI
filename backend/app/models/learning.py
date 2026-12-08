import uuid
from datetime import datetime
from sqlalchemy import Boolean, DateTime, Float, ForeignKey, Index, Integer, JSON, String, Text, func
from sqlalchemy.orm import Mapped, mapped_column, relationship
from app.database import Base


class SdrCourse(Base):
    __tablename__ = 'sdr_courses'

    id: Mapped[str] = mapped_column(String(64), primary_key=True, default=lambda: str(uuid.uuid4()))
    slug: Mapped[str] = mapped_column(String(80), unique=True, nullable=False, index=True)
    title: Mapped[str] = mapped_column(String(120), nullable=False)
    description: Mapped[str] = mapped_column(Text, nullable=False)
    sort_order: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), nullable=False)

    lessons: Mapped[list['SdrLesson']] = relationship(back_populates='course', cascade='all, delete-orphan')


class SdrLesson(Base):
    __tablename__ = 'sdr_lessons'
    __table_args__ = (Index('ix_sdr_lessons_course_level', 'course_id', 'level'),)

    id: Mapped[str] = mapped_column(String(64), primary_key=True, default=lambda: str(uuid.uuid4()))
    course_id: Mapped[str] = mapped_column(ForeignKey('sdr_courses.id', ondelete='CASCADE'), nullable=False)
    level: Mapped[str] = mapped_column(String(24), nullable=False)
    title: Mapped[str] = mapped_column(String(160), nullable=False)
    content: Mapped[str] = mapped_column(Text, nullable=False)
    real_world_example: Mapped[str] = mapped_column(Text, default='', nullable=False)
    practical_exercise: Mapped[str] = mapped_column(Text, default='', nullable=False)
    quiz_json: Mapped[dict] = mapped_column(JSON, default=dict, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), nullable=False)

    course: Mapped['SdrCourse'] = relationship(back_populates='lessons')


class LearningProgress(Base):
    __tablename__ = 'learning_progress'
    __table_args__ = (Index('ix_learning_progress_user_course', 'user_id', 'course_id'),)

    id: Mapped[str] = mapped_column(String(64), primary_key=True, default=lambda: str(uuid.uuid4()))
    user_id: Mapped[str] = mapped_column(ForeignKey('users.id', ondelete='CASCADE'), nullable=False)
    course_id: Mapped[str] = mapped_column(ForeignKey('sdr_courses.id', ondelete='CASCADE'), nullable=False)
    lesson_id: Mapped[str | None] = mapped_column(ForeignKey('sdr_lessons.id', ondelete='SET NULL'), nullable=True)
    level: Mapped[str] = mapped_column(String(24), nullable=False)
    completed: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    quiz_score: Mapped[float] = mapped_column(Float, default=0.0, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), nullable=False)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now(), nullable=False
    )


class PracticeSession(Base):
    __tablename__ = 'practice_sessions'
    __table_args__ = (Index('ix_practice_sessions_user_created', 'user_id', 'created_at'),)

    id: Mapped[str] = mapped_column(String(64), primary_key=True, default=lambda: str(uuid.uuid4()))
    user_id: Mapped[str] = mapped_column(ForeignKey('users.id', ondelete='CASCADE'), nullable=False)
    practice_type: Mapped[str] = mapped_column(String(32), default='cold_call', nullable=False)
    personality: Mapped[str] = mapped_column(String(64), default='Busy Customer', nullable=False)
    difficulty: Mapped[str] = mapped_column(String(32), default='Guarded', nullable=False)
    language: Mapped[str] = mapped_column(String(10), default='en', nullable=False)
    transcript_json: Mapped[list] = mapped_column(JSON, default=list, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), nullable=False)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now(), nullable=False
    )

    score: Mapped['PracticeScore | None'] = relationship(
        back_populates='practice_session', uselist=False, cascade='all, delete-orphan'
    )


class PracticeScore(Base):
    __tablename__ = 'practice_scores'

    id: Mapped[str] = mapped_column(String(64), primary_key=True, default=lambda: str(uuid.uuid4()))
    practice_session_id: Mapped[str] = mapped_column(
        ForeignKey('practice_sessions.id', ondelete='CASCADE'), unique=True, nullable=False
    )
    user_id: Mapped[str] = mapped_column(ForeignKey('users.id', ondelete='CASCADE'), nullable=False, index=True)
    total_score: Mapped[int] = mapped_column(Integer, nullable=False)
    criteria_scores: Mapped[dict] = mapped_column(JSON, default=dict, nullable=False)
    strengths: Mapped[list] = mapped_column(JSON, default=list, nullable=False)
    improvements: Mapped[list] = mapped_column(JSON, default=list, nullable=False)
    summary: Mapped[str] = mapped_column(Text, default='', nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), nullable=False)

    practice_session: Mapped['PracticeSession'] = relationship(back_populates='score')


class EmailDraft(Base):
    __tablename__ = 'email_drafts'
    __table_args__ = (Index('ix_email_drafts_user_created', 'user_id', 'created_at'),)

    id: Mapped[str] = mapped_column(String(64), primary_key=True, default=lambda: str(uuid.uuid4()))
    user_id: Mapped[str] = mapped_column(ForeignKey('users.id', ondelete='CASCADE'), nullable=False)
    lead_id: Mapped[str | None] = mapped_column(ForeignKey('leads.id', ondelete='SET NULL'), nullable=True)
    channel: Mapped[str] = mapped_column(String(48), default='cold_email', nullable=False)
    tone: Mapped[str] = mapped_column(String(40), default='professional', nullable=False)
    language: Mapped[str] = mapped_column(String(10), default='en', nullable=False)
    subject: Mapped[str] = mapped_column(String(240), nullable=False)
    body: Mapped[str] = mapped_column(Text, nullable=False)
    critique: Mapped[str] = mapped_column(Text, default='', nullable=False)
    is_approved: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), nullable=False)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now(), nullable=False
    )


class InterviewSession(Base):
    __tablename__ = 'interview_sessions'
    __table_args__ = (Index('ix_interview_sessions_user_created', 'user_id', 'created_at'),)

    id: Mapped[str] = mapped_column(String(64), primary_key=True, default=lambda: str(uuid.uuid4()))
    user_id: Mapped[str] = mapped_column(ForeignKey('users.id', ondelete='CASCADE'), nullable=False)
    target_role: Mapped[str] = mapped_column(String(120), default='B2B SaaS SDR', nullable=False)
    category: Mapped[str] = mapped_column(String(64), default='SDR Interview', nullable=False)
    language: Mapped[str] = mapped_column(String(10), default='en', nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), nullable=False)

    answers: Mapped[list['InterviewAnswer']] = relationship(
        back_populates='session', cascade='all, delete-orphan'
    )


class InterviewAnswer(Base):
    __tablename__ = 'interview_answers'

    id: Mapped[str] = mapped_column(String(64), primary_key=True, default=lambda: str(uuid.uuid4()))
    interview_session_id: Mapped[str] = mapped_column(
        ForeignKey('interview_sessions.id', ondelete='CASCADE'), nullable=False
    )
    user_id: Mapped[str] = mapped_column(ForeignKey('users.id', ondelete='CASCADE'), nullable=False, index=True)
    question: Mapped[str] = mapped_column(Text, nullable=False)
    answer_text: Mapped[str] = mapped_column(Text, nullable=False)
    score: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    verdict: Mapped[str] = mapped_column(Text, default='', nullable=False)
    upgraded_answer: Mapped[str] = mapped_column(Text, default='', nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), nullable=False)

    session: Mapped['InterviewSession'] = relationship(back_populates='answers')


class AnalyticsRecord(Base):
    __tablename__ = 'analytics_records'
    __table_args__ = (Index('ix_analytics_records_user_metric', 'user_id', 'metric_name', 'created_at'),)

    id: Mapped[str] = mapped_column(String(64), primary_key=True, default=lambda: str(uuid.uuid4()))
    user_id: Mapped[str] = mapped_column(ForeignKey('users.id', ondelete='CASCADE'), nullable=False)
    metric_name: Mapped[str] = mapped_column(String(64), nullable=False)
    metric_value: Mapped[float] = mapped_column(Float, nullable=False)
    metadata_json: Mapped[dict] = mapped_column(JSON, default=dict, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), nullable=False)
