from datetime import datetime
from typing import Literal, Optional
from pydantic import BaseModel, EmailStr, Field

LanguageLiteral = Literal['en', 'te', 'hi']


class RegisterRequest(BaseModel):
    email: EmailStr
    password: str = Field(min_length=8, max_length=128)
    full_name: str = Field(min_length=1, max_length=120)


class LoginRequest(BaseModel):
    email: EmailStr
    password: str = Field(min_length=1, max_length=128)


class UserSettingsUpdate(BaseModel):
    preferred_language: Optional[LanguageLiteral] = None
    preferred_voice: Optional[str] = Field(default=None, max_length=40)
    memory_enabled: Optional[bool] = None
    target_role: Optional[str] = Field(default=None, max_length=120)
    product_pitch: Optional[str] = Field(default=None, max_length=1200)
    daily_call_target: Optional[int] = Field(default=None, ge=1, le=500)


class UserOut(BaseModel):
    id: str
    email: str
    full_name: str
    preferred_language: str
    preferred_voice: str
    memory_enabled: bool
    target_role: str
    product_pitch: str
    daily_call_target: int


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = 'bearer'
    user: UserOut


class ChatTurn(BaseModel):
    role: Literal['user', 'assistant']
    text: str = Field(min_length=1, max_length=6000)


class AiChatRequest(BaseModel):
    conversation_id: Optional[str] = None
    messages: list[ChatTurn] = Field(min_length=1)
    language: LanguageLiteral = 'en'
    mode: str = Field(default='voice_coach', max_length=32)
    scenario: str = Field(default='', max_length=240)


class SummarizeRequest(BaseModel):
    conversation_id: Optional[str] = None
    messages: list[ChatTurn] = Field(default_factory=list)
    language: LanguageLiteral = 'en'


class VoiceSessionCreate(BaseModel):
    mode: str = Field(default='voice_coach', max_length=32)
    language: LanguageLiteral = 'en'
    voice_name: str = Field(default='Zephyr', max_length=40)
    conversation_id: Optional[str] = None


class ConversationCreate(BaseModel):
    title: str = Field(min_length=1, max_length=160)
    mode: str = Field(default='voice_coach', max_length=32)
    language: LanguageLiteral = 'en'
    scenario: Optional[str] = Field(default=None, max_length=240)


class MemoryCreate(BaseModel):
    category: Literal['preference', 'goal', 'script', 'progress', 'summary', 'task']
    memory_key: str = Field(min_length=1, max_length=120)
    content: str = Field(min_length=1, max_length=2000)
    is_approved: bool = True


class MemoryUpdate(BaseModel):
    content: Optional[str] = Field(default=None, min_length=1, max_length=2000)
    is_approved: Optional[bool] = None


class SdrPracticeSubmit(BaseModel):
    course_slug: str = Field(min_length=1, max_length=80)
    level: Literal['beginner', 'intermediate', 'advanced']
    completed: bool = True
    quiz_score: float = Field(default=100.0, ge=0.0, le=100.0)


class ColdCallStartRequest(BaseModel):
    personality: str = Field(min_length=1, max_length=64)
    difficulty: Literal['Warm', 'Guarded', 'Tough Objection'] = 'Guarded'
    language: LanguageLiteral = 'en'


class ColdCallEvaluateRequest(BaseModel):
    practice_session_id: Optional[str] = None
    personality: str = Field(default='Busy Customer', max_length=64)
    difficulty: str = Field(default='Guarded', max_length=32)
    language: LanguageLiteral = 'en'
    transcript: list[ChatTurn] = Field(min_length=1)


class EmailGenerateRequest(BaseModel):
    channel: str = Field(default='cold_email', max_length=48)
    tone: str = Field(default='professional', max_length=40)
    length_format: Literal['short', 'long'] = 'short'
    language: LanguageLiteral = 'en'
    prospect_name: str = Field(default='', max_length=120)
    company: str = Field(default='', max_length=120)
    prospect_role: str = Field(default='', max_length=120)
    value_prop: str = Field(default='', max_length=1500)
    existing_text: str = Field(default='', max_length=6000)
    framework: str = Field(default='Trigger-Based', max_length=60)
    lead_id: Optional[str] = None
    save_draft: bool = False


class LeadCreate(BaseModel):
    customer_name: str = Field(min_length=1, max_length=140)
    company_name: str = Field(min_length=1, max_length=140)
    phone_number: str = Field(default='', max_length=60)
    email: str = Field(default='', max_length=200)
    job_title: str = Field(default='', max_length=120)
    industry: str = Field(default='', max_length=100)
    location: str = Field(default='', max_length=120)
    lead_source: str = Field(default='outbound', max_length=80)
    customer_requirements: str = Field(default='', max_length=1500)
    status: str = Field(default='new', max_length=32)
    preferred_language: LanguageLiteral = 'en'
    follow_up_date: str = Field(default='', max_length=40)
    notes: str = Field(default='', max_length=2000)


class LeadUpdate(BaseModel):
    customer_name: Optional[str] = Field(default=None, min_length=1, max_length=140)
    company_name: Optional[str] = Field(default=None, min_length=1, max_length=140)
    phone_number: Optional[str] = Field(default=None, max_length=60)
    email: Optional[str] = Field(default=None, max_length=200)
    job_title: Optional[str] = Field(default=None, max_length=120)
    industry: Optional[str] = Field(default=None, max_length=100)
    location: Optional[str] = Field(default=None, max_length=120)
    lead_source: Optional[str] = Field(default=None, max_length=80)
    customer_requirements: Optional[str] = Field(default=None, max_length=1500)
    status: Optional[str] = Field(default=None, max_length=32)
    preferred_language: Optional[LanguageLiteral] = None
    follow_up_date: Optional[str] = Field(default=None, max_length=40)
    notes: Optional[str] = Field(default=None, max_length=2000)


class TaskCreate(BaseModel):
    title: str = Field(min_length=1, max_length=200)
    description: str = Field(default='', max_length=1000)
    due_date: str = Field(min_length=1, max_length=40)
    due_time: str = Field(default='', max_length=20)
    priority: Literal['high', 'medium', 'low'] = 'medium'
    lead_id: Optional[str] = None
    source: Literal['manual', 'voice'] = 'manual'
    remind_at: Optional[datetime] = None


class TaskUpdate(BaseModel):
    title: Optional[str] = Field(default=None, min_length=1, max_length=200)
    description: Optional[str] = Field(default=None, max_length=1000)
    due_date: Optional[str] = Field(default=None, max_length=40)
    due_time: Optional[str] = Field(default=None, max_length=20)
    priority: Optional[Literal['high', 'medium', 'low']] = None
    completed: Optional[bool] = None
