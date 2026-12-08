from app.services.gemini_service import LANG_NAMES, generate_structured_json


async def generate_outreach_message(
    channel: str,
    tone: str,
    length_format: str,
    language: str,
    prospect_name: str,
    company: str,
    prospect_role: str,
    value_prop: str,
    framework: str,
    existing_text: str = '',
    mode: str = 'generate',
) -> dict:
    lang_label = LANG_NAMES.get(language, 'English')
    if mode == 'improve':
        prompt = (
            f'Critique, fix grammar, and rewrite this {channel} message in {lang_label}.\n'
            f'Tone: {tone}, Length: {length_format}, Framework: {framework}.\n'
            f'Prospect: {prospect_name} ({prospect_role} at {company}). Offer: {value_prop}.\n'
            f'ORIGINAL:\n{existing_text}\n\n'
            'Return JSON: subject, body, critique, improvements (list[str]), subject_alternatives (list[str]).'
        )
    elif mode == 'follow_up':
        prompt = (
            f'Generate a 3-step follow-up sequence for {channel} in {lang_label}.\n'
            f'Tone: {tone}, Length: {length_format}.\n'
            f'Prospect: {prospect_name} ({prospect_role} at {company}). Offer: {value_prop}.\n'
            'Return JSON: subject, body (all 3 steps formatted clearly), critique, improvements (list[str]), subject_alternatives (list[str]).'
        )
    else:
        prompt = (
            f'Write a {length_format} {channel} message in {lang_label}.\n'
            f'Tone: {tone}, Framework: {framework}.\n'
            f'Prospect: {prospect_name} ({prospect_role} at {company}). Offer: {value_prop}.\n'
            'Return JSON: subject, body, critique, improvements (list[str]), subject_alternatives (list[str]).'
        )

    return await generate_structured_json(
        prompt,
        'You are an expert B2B/B2C outreach strategist fluent in English, Telugu, and Hindi. Never invent fake metrics.',
    )
