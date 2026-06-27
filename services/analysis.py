import google.generativeai as genai
import json
from config import settings

# Configure Gemini
genai.configure(api_key=settings.gemini_api_key)
model = genai.GenerativeModel('gemini-2.5-flash')

PROMPT_TEMPLATE = """
You are a professional speech coach. Analyze this speech transcript and word timestamps.

Transcript: {transcript}
Word timestamps: {words}

Return ONLY valid JSON, no markdown, no explanation:
{{
  "overall_score": <0-100>,
  "breakdown": {{
    "filler_words": <0-100>,
    "pace": <0-100>,
    "clarity": <0-100>,
    "strong_language": <0-100>
  }},
  "highlights": [
    {{"word": "", "start": 0.0, "end": 0.0, "type": "filler|weak|strong", "better_alternative": ""}}
  ],
  "timeline": [
    {{"timestamp": "0:00", "issue": "", "severity": "low|medium|high"}}
  ],
  "tips": ["", "", ""]
}}

Scoring rules:
- filler_words: 100 = zero fillers, deduct 5 per filler word (um, uh, like, basically, you know, right)
- pace: 100 = 120-150 WPM, deduct for above 170 or below 90
- clarity: judge sentence structure and coherence
- strong_language: reward assertive words, penalize hedging (maybe, I think, sort of)
- overall_score: weighted average (fillers 30%, pace 25%, clarity 25%, strong 20%)
- better_alternative: For filler or weak words in the highlights, provide a confident, alternative sentence or phrase the user could have used instead. If the word was strong, leave this empty.
"""

async def analyze_speech(transcript: str, words: list) -> dict:
    """
    Sends the transcript and timestamps to Gemini to generate the coach report.
    Returns the parsed JSON response.
    """
    try:
        # Format the prompt
        prompt = PROMPT_TEMPLATE.format(
            transcript=transcript,
            words=json.dumps(words, indent=2)
        )

        # Call Gemini (using response_mime_type to enforce JSON output)
        response = model.generate_content(
            prompt,
            generation_config=genai.GenerationConfig(
                response_mime_type="application/json",
            )
        )
        
        # Parse the response text as JSON
        report_json = json.loads(response.text)
        return report_json

    except json.JSONDecodeError as e:
        print(f"Failed to parse Gemini response as JSON: {e}")
        print(f"Raw response: {response.text}")
        raise
    except Exception as e:
        print(f"Exception in Gemini analysis: {e}")
        raise
