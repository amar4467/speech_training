import os
from deepgram import DeepgramClient, PrerecordedOptions, FileSource
from config import settings

# Initialize Deepgram client
deepgram = DeepgramClient(settings.deepgram_api_key)

async def transcribe_audio(audio_buffer: bytes) -> dict:
    """
    Transcribes audio using Deepgram Nova-2 and extracts word timestamps.
    Returns a dictionary containing 'transcript' and 'words'.
    """
    try:
        payload: FileSource = {
            "buffer": audio_buffer,
        }
        
        options = PrerecordedOptions(
            model="nova-2",
            smart_format=True,
            punctuate=True,
            utterances=True,
            diarize=False
        )

        response = await deepgram.listen.asyncprerecorded.v("1").transcribe_file(payload, options)
        
        # Parse the response to get the full transcript and word timestamps
        results = response.results
        channels = results.channels[0]
        alternatives = channels.alternatives[0]
        
        transcript = alternatives.transcript
        words = alternatives.words
        
        # Format words for the LLM prompt
        formatted_words = []
        for word_info in words:
            formatted_words.append({
                "word": word_info.word,
                "start": word_info.start,
                "end": word_info.end,
                "confidence": word_info.confidence
            })
            
        return {
            "transcript": transcript,
            "words": formatted_words
        }

    except Exception as e:
        print(f"Exception in Deepgram transcription: {e}")
        raise
