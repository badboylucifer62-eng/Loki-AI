from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from app.api import (
    ai,
    analytics,
    auth,
    cold_calling,
    conversations,
    email,
    leads,
    memory,
    sdr,
    tasks,
    voice,
)
from app.config import get_settings

settings = get_settings()

app = FastAPI(title=settings.APP_NAME, version='1.0.0')

origins = [o.strip() for o in settings.CORS_ORIGINS.split(',') if o.strip()]
app.add_middleware(
    CORSMiddleware,
    allow_origins=origins,
    allow_credentials=True,
    allow_methods=['GET', 'POST', 'PATCH', 'DELETE', 'OPTIONS'],
    allow_headers=['Authorization', 'Content-Type'],
)


@app.get('/api/health')
async def health():
    return {'ok': True, 'service': 'loki-ai-fastapi'}


app.include_router(auth.router)
app.include_router(ai.router)
app.include_router(voice.router)
app.include_router(conversations.router)
app.include_router(memory.router)
app.include_router(sdr.router)
app.include_router(cold_calling.router)
app.include_router(email.router)
app.include_router(leads.router)
app.include_router(tasks.router)
app.include_router(analytics.router)
