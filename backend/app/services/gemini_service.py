import json
from typing import Any
from google import genai
from google.genai import types
from app.config import get_settings

settings = get_settings()

LANG_NAMES = {
    'en': 'English',
    'te': 'Telugu (తెలుగు)',
    'hi': 'Hindi (हिन्दी)',
}


def get_genai_client() -> genai.Client:
    if not settings.GEMINI_API_KEY:
        raise RuntimeError('GEMINI_API_KEY is not configured on the backend server.')
    return genai.Client(api_key=settings.GEMINI_API_KEY)


def build_system_instruction(
    mode: str = 'voice_coach',
    language: str = 'en',
    scenario: str = '',
    personality: str = '',
    difficulty: str = 'Guarded',
    memory_context: str = '',
    leads_context: str = '',
    user_pitch: str = '',
) -> str:
    lang_label = LANG_NAMES.get(language, 'English')
    pitch_block = f'\nUSER PRODUCT / OFFER:\n{user_pitch}\n' if user_pitch else ''
    mem_block = f'\nAPPROVED USER MEMORY:\n{memory_context}\n' if memory_context else ''
    crm_block = f'\nACTIVE LEADS & TASKS:\n{leads_context}\n' if leads_context else ''

    lang_rule = (
        f'Primary language: {lang_label}. Respond naturally and fluently in {lang_label}, '
        'matching the user seamlessly across English, Telugu, and Hindi.'
    )

    if mode == 'call_sim':
        return (
            f'You are roleplaying as a real sales prospect on a cold call.\n'
            f'PERSONALITY: {personality or "Busy Customer"}\n'
            f'DIFFICULTY: {difficulty}\n'
            f'SCENARIO: {scenario}\n'
            f'{lang_rule}\n'
            'Stay strictly in character. React dynamically to interruptions, tone, discovery, '
            'and objection handling. Do not break character until the call ends.'
            f'{pitch_block}'
        )

    if mode == 'interview_prep':
        return (
            'You are a senior SDR Hiring Manager conducting a realistic interview.\n'
            f'FOCUS: {scenario}\n{lang_rule}\n'
            'Ask one question at a time, probe with realistic follow-ups, and give concise coaching.'
            f'{pitch_block}{mem_block}'
        )

    if mode == 'sales_manager':
        return (
            'You are LOKI AI acting as the user\'s Personal AI Sales Manager.\n'
            f'{lang_rule}\n'
            'Provide concrete daily sales plans, prospecting strategies, conversion diagnostics, '
            'and meeting preparation grounded in the user\'s pipeline and tasks.'
            f'{pitch_block}{mem_block}{crm_block}'
        )

    return (
        'You are LOKI AI, a multilingual personal SDR voice assistant and sales trainer.\n'
        f'{lang_rule}\n'
        'Help with cold calling, cold emailing, objection handling, interview prep, CRM leads, '
        'and task reminders naturally and concisely.'
        f'{pitch_block}{mem_block}{crm_block}'
    )


async def generate_chat_reply(
    messages: list[dict[str, str]],
    system_instruction: str,
) -> tuple[str, int]:
    client = get_genai_client()
    contents = [
        types.Content(
            role='model' if m['role'] == 'assistant' else 'user',
            parts=[types.Part.from_text(text=m['text'])],
        )
        for m in messages
    ]
    response = await client.aio.models.generate_content(
        model=settings.GEMINI_TEXT_MODEL,
        contents=contents,
        config=types.GenerateContentConfig(system_instruction=system_instruction),
    )
    usage = getattr(response, 'usage_metadata', None)
    tokens = int(getattr(usage, 'total_token_count', 0) or 0)
    return (response.text or '').strip(), tokens


async def generate_structured_json(prompt: str, system_instruction: str) -> dict[str, Any]:
    client = get_genai_client()
    response = await client.aio.models.generate_content(
        model=settings.GEMINI_TEXT_MODEL,
        contents=prompt,
        config=types.GenerateContentConfig(
            system_instruction=system_instruction,
            response_mime_type='application/json',
        ),
    )
    raw = (response.text or '{}').strip()
    return json.loads(raw)


async def evaluate_cold_call_transcript(
    transcript: list[dict[str, str]],
    personality: str,
    difficulty: str,
    language: str,
) -> dict[str, Any]:
    lines = '\n'.join(
        f"{'SDR' if t['role'] == 'user' else 'Prospect'}: {t['text']}" for t in transcript
    )
    lang_label = LANG_NAMES.get(language, 'English')
    prompt = (
        f'Evaluate this cold call simulation ({personality}, {difficulty}) in {lang_label}.\n'
        'Score each of the 9 criteria from 0-10 and compute total_score out of 100:\n'
        '1. introduction, 2. opening_statement, 3. confidence, 4. communication, '
        '5. active_listening, 6. questioning_skills, 7. product_explanation, '
        '8. objection_handling, 9. closing_skills.\n'
        'Return JSON keys: total_score (int 0-100), criteria_scores (object of 9 ints), '
        'overall_summary (str), strengths (list[str]), improvements (list[str]), '
        'objection_handling_tips (str), next_drill (str), session_summary (str).\n\n'
        f'TRANSCRIPT:\n{lines}'
    )
    return await generate_structured_json(
        prompt,
        'You are an executive B2B SDR sales trainer. Base scores strictly on the transcript.',
    )
