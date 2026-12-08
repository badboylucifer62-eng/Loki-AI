import uuid
from datetime import datetime
from sqlalchemy import DateTime, ForeignKey, Index, Integer, String, Text, func
from sqlalchemy.orm import Mapped, mapped_column, relationship
from app.database import Base


class Conversation(Base):
    __tablename__ = 'conversations'
    __table_args__ = (Index('ix_conversations_user_updated', 'user_id', 'updated_at'),)

    id: Mapped[str] = mapped_column(String(64), primary_key=True, default=lambda: str(uuid.uuid4()))
    user_id: Mapped[str] = mapped_column(ForeignKey('users.id', ondelete='CASCADE'), nullable=False)
    mode: Mapped[str] = mapped_column(String(32), default='voice_coach', nullable=False)
    language: Mapped[str] = mapped_column(String(10), default='en', nullable=False)
    title: Mapped[str] = mapped_column(String(160), nullable=False)
    scenario: Mapped[str | None] = mapped_column(String(240), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), nullable=False)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now(), nullable=False
    )

    messages: Mapped[list['Message']] = relationship(back_populates='conversation', cascade='all, delete-orphan')
    summary: Mapped['ConversationSummary | None'] = relationship(
        back_populates='conversation', uselist=False, cascade='all, delete-orphan'
    )


class Message(Base):
    __tablename__ = 'messages'
    __table_args__ = (Index('ix_messages_conversation_created', 'conversation_id', 'created_at'),)

    id: Mapped[str] = mapped_column(String(64), primary_key=True, default=lambda: str(uuid.uuid4()))
    conversation_id: Mapped[str] = mapped_column(ForeignKey('conversations.id', ondelete='CASCADE'), nullable=False)
    user_id: Mapped[str] = mapped_column(ForeignKey('users.id', ondelete='CASCADE'), nullable=False, index=True)
    role: Mapped[str] = mapped_column(String(16), nullable=False)
    content: Mapped[str] = mapped_column(Text, nullable=False)
    language: Mapped[str] = mapped_column(String(10), default='en', nullable=False)
    token_count: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), nullable=False)

    conversation: Mapped['Conversation'] = relationship(back_populates='messages')


class VoiceSession(Base):
    __tablename__ = 'voice_sessions'
    __table_args__ = (Index('ix_voice_sessions_user_created', 'user_id', 'created_at'),)

    id: Mapped[str] = mapped_column(String(64), primary_key=True, default=lambda: str(uuid.uuid4()))
    user_id: Mapped[str] = mapped_column(ForeignKey('users.id', ondelete='CASCADE'), nullable=False)
    conversation_id: Mapped[str | None] = mapped_column(
        ForeignKey('conversations.id', ondelete='SET NULL'), nullable=True
    )
    mode: Mapped[str] = mapped_column(String(32), default='voice_coach', nullable=False)
    language: Mapped[str] = mapped_column(String(10), default='en', nullable=False)
    voice_name: Mapped[str] = mapped_column(String(40), default='Zephyr', nullable=False)
    status: Mapped[str] = mapped_column(String(24), default='created', nullable=False)
    duration_seconds: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    ended_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), nullable=False)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now(), nullable=False
    )


class ConversationSummary(Base):
    __tablename__ = 'conversation_summaries'

    id: Mapped[str] = mapped_column(String(64), primary_key=True, default=lambda: str(uuid.uuid4()))
    conversation_id: Mapped[str] = mapped_column(
        ForeignKey('conversations.id', ondelete='CASCADE'), unique=True, nullable=False
    )
    user_id: Mapped[str] = mapped_column(ForeignKey('users.id', ondelete='CASCADE'), nullable=False, index=True)
    summary_text: Mapped[str] = mapped_column(Text, nullable=False)
    key_topics: Mapped[str] = mapped_column(Text, default='', nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), nullable=False)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now(), nullable=False
    )

    conversation: Mapped['Conversation'] = relationship(back_populates='summary')
