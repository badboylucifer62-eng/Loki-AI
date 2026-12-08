import uuid
from datetime import datetime
from sqlalchemy import DateTime, ForeignKey, Index, String, Text, func
from sqlalchemy.orm import Mapped, mapped_column, relationship
from app.database import Base


class Lead(Base):
    __tablename__ = 'leads'
    __table_args__ = (
        Index('ix_leads_user_status', 'user_id', 'status'),
        Index('ix_leads_user_email', 'user_id', 'email'),
    )

    id: Mapped[str] = mapped_column(String(64), primary_key=True, default=lambda: str(uuid.uuid4()))
    user_id: Mapped[str] = mapped_column(ForeignKey('users.id', ondelete='CASCADE'), nullable=False)
    customer_name: Mapped[str] = mapped_column(String(140), nullable=False)
    company_name: Mapped[str] = mapped_column(String(140), nullable=False)
    phone_number: Mapped[str] = mapped_column(String(60), default='', nullable=False)
    email: Mapped[str] = mapped_column(String(200), default='', nullable=False)
    job_title: Mapped[str] = mapped_column(String(120), default='', nullable=False)
    industry: Mapped[str] = mapped_column(String(100), default='', nullable=False)
    location: Mapped[str] = mapped_column(String(120), default='', nullable=False)
    lead_source: Mapped[str] = mapped_column(String(80), default='outbound', nullable=False)
    customer_requirements: Mapped[str] = mapped_column(Text, default='', nullable=False)
    status: Mapped[str] = mapped_column(String(32), default='new', nullable=False)
    preferred_language: Mapped[str] = mapped_column(String(10), default='en', nullable=False)
    follow_up_date: Mapped[str] = mapped_column(String(40), default='', nullable=False)
    notes: Mapped[str] = mapped_column(Text, default='', nullable=False)
    ai_summary: Mapped[str] = mapped_column(Text, default='', nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), nullable=False)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now(), nullable=False
    )

    interactions: Mapped[list['LeadInteraction']] = relationship(
        back_populates='lead', cascade='all, delete-orphan'
    )


class LeadInteraction(Base):
    __tablename__ = 'lead_interactions'
    __table_args__ = (Index('ix_lead_interactions_lead_created', 'lead_id', 'created_at'),)

    id: Mapped[str] = mapped_column(String(64), primary_key=True, default=lambda: str(uuid.uuid4()))
    lead_id: Mapped[str] = mapped_column(ForeignKey('leads.id', ondelete='CASCADE'), nullable=False)
    user_id: Mapped[str] = mapped_column(ForeignKey('users.id', ondelete='CASCADE'), nullable=False, index=True)
    channel: Mapped[str] = mapped_column(String(32), nullable=False)
    summary: Mapped[str] = mapped_column(Text, nullable=False)
    outcome: Mapped[str] = mapped_column(String(80), default='', nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), nullable=False)

    lead: Mapped['Lead'] = relationship(back_populates='interactions')
