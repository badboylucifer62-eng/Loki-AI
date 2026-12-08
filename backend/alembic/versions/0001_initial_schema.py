"""Initial 20-table LOKI AI schema

Revision ID: 0001_initial_schema
Revises:
Create Date: 2026-12-07
"""
from typing import Sequence, Union
from alembic import op
import sqlalchemy as sa

revision: str = '0001_initial_schema'
down_revision: Union[str, None] = None
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        'users',
        sa.Column('id', sa.String(64), primary_key=True),
        sa.Column('email', sa.String(255), nullable=False, unique=True),
        sa.Column('hashed_password', sa.String(255), nullable=False),
        sa.Column('full_name', sa.String(120), nullable=False),
        sa.Column('firebase_uid', sa.String(128), nullable=True, unique=True),
        sa.Column('is_active', sa.Boolean(), nullable=False, server_default=sa.text('true')),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column('updated_at', sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
    )
    op.create_index('ix_users_email', 'users', ['email'])

    op.create_table(
        'user_settings',
        sa.Column('id', sa.String(64), primary_key=True),
        sa.Column('user_id', sa.String(64), sa.ForeignKey('users.id', ondelete='CASCADE'), nullable=False),
        sa.Column('preferred_language', sa.String(10), nullable=False, server_default='en'),
        sa.Column('preferred_voice', sa.String(40), nullable=False, server_default='Zephyr'),
        sa.Column('memory_enabled', sa.Boolean(), nullable=False, server_default=sa.text('true')),
        sa.Column('target_role', sa.String(120), nullable=False, server_default='B2B SaaS SDR'),
        sa.Column('product_pitch', sa.Text(), nullable=False, server_default=''),
        sa.Column('daily_call_target', sa.Integer(), nullable=False, server_default='30'),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column('updated_at', sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
    )
    op.create_index('ix_user_settings_user_id', 'user_settings', ['user_id'], unique=True)

    op.create_table(
        'conversations',
        sa.Column('id', sa.String(64), primary_key=True),
        sa.Column('user_id', sa.String(64), sa.ForeignKey('users.id', ondelete='CASCADE'), nullable=False),
        sa.Column('mode', sa.String(32), nullable=False, server_default='voice_coach'),
        sa.Column('language', sa.String(10), nullable=False, server_default='en'),
        sa.Column('title', sa.String(160), nullable=False),
        sa.Column('scenario', sa.String(240), nullable=True),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column('updated_at', sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
    )
    op.create_index('ix_conversations_user_updated', 'conversations', ['user_id', 'updated_at'])

    op.create_table(
        'messages',
        sa.Column('id', sa.String(64), primary_key=True),
        sa.Column('conversation_id', sa.String(64), sa.ForeignKey('conversations.id', ondelete='CASCADE'), nullable=False),
        sa.Column('user_id', sa.String(64), sa.ForeignKey('users.id', ondelete='CASCADE'), nullable=False),
        sa.Column('role', sa.String(16), nullable=False),
        sa.Column('content', sa.Text(), nullable=False),
        sa.Column('language', sa.String(10), nullable=False, server_default='en'),
        sa.Column('token_count', sa.Integer(), nullable=False, server_default='0'),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
    )
    op.create_index('ix_messages_conversation_created', 'messages', ['conversation_id', 'created_at'])

    op.create_table(
        'voice_sessions',
        sa.Column('id', sa.String(64), primary_key=True),
        sa.Column('user_id', sa.String(64), sa.ForeignKey('users.id', ondelete='CASCADE'), nullable=False),
        sa.Column('conversation_id', sa.String(64), sa.ForeignKey('conversations.id', ondelete='SET NULL'), nullable=True),
        sa.Column('mode', sa.String(32), nullable=False, server_default='voice_coach'),
        sa.Column('language', sa.String(10), nullable=False, server_default='en'),
        sa.Column('voice_name', sa.String(40), nullable=False, server_default='Zephyr'),
        sa.Column('status', sa.String(24), nullable=False, server_default='created'),
        sa.Column('duration_seconds', sa.Integer(), nullable=False, server_default='0'),
        sa.Column('ended_at', sa.DateTime(timezone=True), nullable=True),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column('updated_at', sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
    )
    op.create_index('ix_voice_sessions_user_created', 'voice_sessions', ['user_id', 'created_at'])

    op.create_table(
        'conversation_summaries',
        sa.Column('id', sa.String(64), primary_key=True),
        sa.Column('conversation_id', sa.String(64), sa.ForeignKey('conversations.id', ondelete='CASCADE'), nullable=False, unique=True),
        sa.Column('user_id', sa.String(64), sa.ForeignKey('users.id', ondelete='CASCADE'), nullable=False),
        sa.Column('summary_text', sa.Text(), nullable=False),
        sa.Column('key_topics', sa.Text(), nullable=False, server_default=''),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column('updated_at', sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
    )

    op.create_table(
        'user_memories',
        sa.Column('id', sa.String(64), primary_key=True),
        sa.Column('user_id', sa.String(64), sa.ForeignKey('users.id', ondelete='CASCADE'), nullable=False),
        sa.Column('category', sa.String(32), nullable=False),
        sa.Column('memory_key', sa.String(120), nullable=False),
        sa.Column('content', sa.Text(), nullable=False),
        sa.Column('is_approved', sa.Boolean(), nullable=False, server_default=sa.text('true')),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column('updated_at', sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.UniqueConstraint('user_id', 'category', 'memory_key', name='uq_user_memories_user_cat_key'),
    )
    op.create_index('ix_user_memories_user_category', 'user_memories', ['user_id', 'category'])

    op.create_table(
        'sdr_courses',
        sa.Column('id', sa.String(64), primary_key=True),
        sa.Column('slug', sa.String(80), nullable=False, unique=True),
        sa.Column('title', sa.String(120), nullable=False),
        sa.Column('description', sa.Text(), nullable=False),
        sa.Column('sort_order', sa.Integer(), nullable=False, server_default='0'),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
    )

    op.create_table(
        'sdr_lessons',
        sa.Column('id', sa.String(64), primary_key=True),
        sa.Column('course_id', sa.String(64), sa.ForeignKey('sdr_courses.id', ondelete='CASCADE'), nullable=False),
        sa.Column('level', sa.String(24), nullable=False),
        sa.Column('title', sa.String(160), nullable=False),
        sa.Column('content', sa.Text(), nullable=False),
        sa.Column('real_world_example', sa.Text(), nullable=False, server_default=''),
        sa.Column('practical_exercise', sa.Text(), nullable=False, server_default=''),
        sa.Column('quiz_json', sa.JSON(), nullable=False),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
    )
    op.create_index('ix_sdr_lessons_course_level', 'sdr_lessons', ['course_id', 'level'])

    op.create_table(
        'learning_progress',
        sa.Column('id', sa.String(64), primary_key=True),
        sa.Column('user_id', sa.String(64), sa.ForeignKey('users.id', ondelete='CASCADE'), nullable=False),
        sa.Column('course_id', sa.String(64), sa.ForeignKey('sdr_courses.id', ondelete='CASCADE'), nullable=False),
        sa.Column('lesson_id', sa.String(64), sa.ForeignKey('sdr_lessons.id', ondelete='SET NULL'), nullable=True),
        sa.Column('level', sa.String(24), nullable=False),
        sa.Column('completed', sa.Boolean(), nullable=False, server_default=sa.text('false')),
        sa.Column('quiz_score', sa.Float(), nullable=False, server_default='0'),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column('updated_at', sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
    )
    op.create_index('ix_learning_progress_user_course', 'learning_progress', ['user_id', 'course_id'])

    op.create_table(
        'practice_sessions',
        sa.Column('id', sa.String(64), primary_key=True),
        sa.Column('user_id', sa.String(64), sa.ForeignKey('users.id', ondelete='CASCADE'), nullable=False),
        sa.Column('practice_type', sa.String(32), nullable=False, server_default='cold_call'),
        sa.Column('personality', sa.String(64), nullable=False, server_default='Busy Customer'),
        sa.Column('difficulty', sa.String(32), nullable=False, server_default='Guarded'),
        sa.Column('language', sa.String(10), nullable=False, server_default='en'),
        sa.Column('transcript_json', sa.JSON(), nullable=False),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column('updated_at', sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
    )

    op.create_table(
        'practice_scores',
        sa.Column('id', sa.String(64), primary_key=True),
        sa.Column('practice_session_id', sa.String(64), sa.ForeignKey('practice_sessions.id', ondelete='CASCADE'), nullable=False, unique=True),
        sa.Column('user_id', sa.String(64), sa.ForeignKey('users.id', ondelete='CASCADE'), nullable=False),
        sa.Column('total_score', sa.Integer(), nullable=False),
        sa.Column('criteria_scores', sa.JSON(), nullable=False),
        sa.Column('strengths', sa.JSON(), nullable=False),
        sa.Column('improvements', sa.JSON(), nullable=False),
        sa.Column('summary', sa.Text(), nullable=False, server_default=''),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
    )

    op.create_table(
        'leads',
        sa.Column('id', sa.String(64), primary_key=True),
        sa.Column('user_id', sa.String(64), sa.ForeignKey('users.id', ondelete='CASCADE'), nullable=False),
        sa.Column('customer_name', sa.String(140), nullable=False),
        sa.Column('company_name', sa.String(140), nullable=False),
        sa.Column('phone_number', sa.String(60), nullable=False, server_default=''),
        sa.Column('email', sa.String(200), nullable=False, server_default=''),
        sa.Column('job_title', sa.String(120), nullable=False, server_default=''),
        sa.Column('industry', sa.String(100), nullable=False, server_default=''),
        sa.Column('location', sa.String(120), nullable=False, server_default=''),
        sa.Column('lead_source', sa.String(80), nullable=False, server_default='outbound'),
        sa.Column('customer_requirements', sa.Text(), nullable=False, server_default=''),
        sa.Column('status', sa.String(32), nullable=False, server_default='new'),
        sa.Column('preferred_language', sa.String(10), nullable=False, server_default='en'),
        sa.Column('follow_up_date', sa.String(40), nullable=False, server_default=''),
        sa.Column('notes', sa.Text(), nullable=False, server_default=''),
        sa.Column('ai_summary', sa.Text(), nullable=False, server_default=''),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column('updated_at', sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
    )
    op.create_index('ix_leads_user_status', 'leads', ['user_id', 'status'])

    op.create_table(
        'lead_interactions',
        sa.Column('id', sa.String(64), primary_key=True),
        sa.Column('lead_id', sa.String(64), sa.ForeignKey('leads.id', ondelete='CASCADE'), nullable=False),
        sa.Column('user_id', sa.String(64), sa.ForeignKey('users.id', ondelete='CASCADE'), nullable=False),
        sa.Column('channel', sa.String(32), nullable=False),
        sa.Column('summary', sa.Text(), nullable=False),
        sa.Column('outcome', sa.String(80), nullable=False, server_default=''),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
    )

    op.create_table(
        'email_drafts',
        sa.Column('id', sa.String(64), primary_key=True),
        sa.Column('user_id', sa.String(64), sa.ForeignKey('users.id', ondelete='CASCADE'), nullable=False),
        sa.Column('lead_id', sa.String(64), sa.ForeignKey('leads.id', ondelete='SET NULL'), nullable=True),
        sa.Column('channel', sa.String(48), nullable=False, server_default='cold_email'),
        sa.Column('tone', sa.String(40), nullable=False, server_default='professional'),
        sa.Column('language', sa.String(10), nullable=False, server_default='en'),
        sa.Column('subject', sa.String(240), nullable=False),
        sa.Column('body', sa.Text(), nullable=False),
        sa.Column('critique', sa.Text(), nullable=False, server_default=''),
        sa.Column('is_approved', sa.Boolean(), nullable=False, server_default=sa.text('true')),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column('updated_at', sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
    )

    op.create_table(
        'tasks',
        sa.Column('id', sa.String(64), primary_key=True),
        sa.Column('user_id', sa.String(64), sa.ForeignKey('users.id', ondelete='CASCADE'), nullable=False),
        sa.Column('lead_id', sa.String(64), sa.ForeignKey('leads.id', ondelete='SET NULL'), nullable=True),
        sa.Column('title', sa.String(200), nullable=False),
        sa.Column('description', sa.Text(), nullable=False, server_default=''),
        sa.Column('due_date', sa.String(40), nullable=False),
        sa.Column('due_time', sa.String(20), nullable=False, server_default=''),
        sa.Column('priority', sa.String(16), nullable=False, server_default='medium'),
        sa.Column('completed', sa.Boolean(), nullable=False, server_default=sa.text('false')),
        sa.Column('source', sa.String(24), nullable=False, server_default='manual'),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column('updated_at', sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
    )
    op.create_index('ix_tasks_user_due', 'tasks', ['user_id', 'due_date'])

    op.create_table(
        'reminders',
        sa.Column('id', sa.String(64), primary_key=True),
        sa.Column('task_id', sa.String(64), sa.ForeignKey('tasks.id', ondelete='CASCADE'), nullable=False),
        sa.Column('user_id', sa.String(64), sa.ForeignKey('users.id', ondelete='CASCADE'), nullable=False),
        sa.Column('remind_at', sa.DateTime(timezone=True), nullable=False),
        sa.Column('channel', sa.String(24), nullable=False, server_default='in_app'),
        sa.Column('sent', sa.Boolean(), nullable=False, server_default=sa.text('false')),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
    )

    op.create_table(
        'interview_sessions',
        sa.Column('id', sa.String(64), primary_key=True),
        sa.Column('user_id', sa.String(64), sa.ForeignKey('users.id', ondelete='CASCADE'), nullable=False),
        sa.Column('target_role', sa.String(120), nullable=False, server_default='B2B SaaS SDR'),
        sa.Column('category', sa.String(64), nullable=False, server_default='SDR Interview'),
        sa.Column('language', sa.String(10), nullable=False, server_default='en'),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
    )

    op.create_table(
        'interview_answers',
        sa.Column('id', sa.String(64), primary_key=True),
        sa.Column('interview_session_id', sa.String(64), sa.ForeignKey('interview_sessions.id', ondelete='CASCADE'), nullable=False),
        sa.Column('user_id', sa.String(64), sa.ForeignKey('users.id', ondelete='CASCADE'), nullable=False),
        sa.Column('question', sa.Text(), nullable=False),
        sa.Column('answer_text', sa.Text(), nullable=False),
        sa.Column('score', sa.Integer(), nullable=False, server_default='0'),
        sa.Column('verdict', sa.Text(), nullable=False, server_default=''),
        sa.Column('upgraded_answer', sa.Text(), nullable=False, server_default=''),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
    )

    op.create_table(
        'analytics_records',
        sa.Column('id', sa.String(64), primary_key=True),
        sa.Column('user_id', sa.String(64), sa.ForeignKey('users.id', ondelete='CASCADE'), nullable=False),
        sa.Column('metric_name', sa.String(64), nullable=False),
        sa.Column('metric_value', sa.Float(), nullable=False),
        sa.Column('metadata_json', sa.JSON(), nullable=False),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
    )
    op.create_index('ix_analytics_records_user_metric', 'analytics_records', ['user_id', 'metric_name', 'created_at'])


def downgrade() -> None:
    for tbl in [
        'analytics_records',
        'interview_answers',
        'interview_sessions',
        'reminders',
        'tasks',
        'email_drafts',
        'lead_interactions',
        'leads',
        'practice_scores',
        'practice_sessions',
        'learning_progress',
        'sdr_lessons',
        'sdr_courses',
        'user_memories',
        'conversation_summaries',
        'voice_sessions',
        'messages',
        'conversations',
        'user_settings',
        'users',
    ]:
        op.drop_table(tbl)
