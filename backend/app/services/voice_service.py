import json
from datetime import datetime, timezone
from fastapi import WebSocket, WebSocketDisconnect
from google.genai import types
from app.config import get_settings
from app.core.logging import logger
from app.services.gemini_service import build_system_instruction, get_genai_client

settings = get_settings()


async def run_voice_bridge(
    websocket: WebSocket,
    mode: str,
    language: str,
    voice_name: str,
    scenario: str = '',
    memory_context: str = '',
    leads_context: str = '',
    user_pitch: str = '',
) -> None:
    client = get_genai_client()
    system_instruction = build_system_instruction(
        mode=mode,
        language=language,
        scenario=scenario,
        memory_context=memory_context,
        leads_context=leads_context,
        user_pitch=user_pitch,
    )

    config = types.LiveConnectConfig(
        response_modalities=[types.Modality.AUDIO],
        speech_config=types.SpeechConfig(
            voice_config=types.VoiceConfig(
                prebuilt_voice_config=types.PrebuiltVoiceConfig(voice_name=voice_name or 'Zephyr')
            )
        ),
        input_audio_transcription=types.AudioTranscriptionConfig(),
        output_audio_transcription=types.AudioTranscriptionConfig(),
        system_instruction=system_instruction,
    )

    async with client.aio.live.connect(model=settings.GEMINI_LIVE_MODEL, config=config) as session:
        await websocket.send_json({'type': 'ready', 'started_at': datetime.now(timezone.utc).isoformat()})

        async def forward_from_gemini() -> None:
            async for message in session.receive():
                sc = getattr(message, 'server_content', None)
                if sc:
                    if getattr(sc, 'input_transcription', None) and sc.input_transcription.text:
                        await websocket.send_json(
                            {'type': 'inputTranscript', 'text': sc.input_transcription.text}
                        )
                    if getattr(sc, 'output_transcription', None) and sc.output_transcription.text:
                        await websocket.send_json(
                            {'type': 'outputTranscript', 'text': sc.output_transcription.text}
                        )
                    if getattr(sc, 'interrupted', False):
                        await websocket.send_json({'type': 'interrupted'})
                    if getattr(sc, 'turn_complete', False):
                        await websocket.send_json({'type': 'turnComplete'})
                    model_turn = getattr(sc, 'model_turn', None)
                    if model_turn and model_turn.parts:
                        for part in model_turn.parts:
                            inline = getattr(part, 'inline_data', None)
                            if inline and inline.data:
                                import base64
                                b64 = base64.b64encode(inline.data).decode('ascii') if isinstance(inline.data, (bytes, bytearray)) else inline.data
                                await websocket.send_json({'type': 'audio', 'data': b64})

        import asyncio
        gemini_task = asyncio.create_task(forward_from_gemini())

        try:
            while True:
                raw = await websocket.receive_text()
                payload = json.loads(raw)
                msg_type = payload.get('type')

                if msg_type == 'audio' and payload.get('data'):
                    import base64
                    pcm_bytes = base64.b64decode(payload['data'])
                    await session.send_realtime_input(
                        audio=types.Blob(data=pcm_bytes, mime_type='audio/pcm;rate=16000')
                    )
                elif msg_type == 'text' and payload.get('text'):
                    await session.send_realtime_input(text=payload['text'])
                elif msg_type == 'stop':
                    break
        except WebSocketDisconnect:
            logger.info('Voice WebSocket disconnected by client')
        finally:
            gemini_task.cancel()
