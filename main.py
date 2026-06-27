from fastapi import FastAPI, File, UploadFile, HTTPException, Depends
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
import uuid
import json
from datetime import datetime

from db import get_db_pool, init_db
from services.transcription import transcribe_audio
from services.analysis import analyze_speech

app = FastAPI(title="AI Speech Confidence Coach API")

# Configure CORS
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"], # Allow all origins for development
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

@app.on_event("startup")
async def startup_event():
    await init_db()

@app.get("/")
async def root():
    return {"message": "AI Speech Confidence Coach API is running"}

@app.post("/analyze")
async def analyze_endpoint(file: UploadFile = File(...)):
    """
    Receives an audio file, transcribes it, analyzes it, and saves the report.
    """
    if not file.content_type.startswith("audio/") and file.content_type not in ["video/webm"]:
         raise HTTPException(status_code=400, detail="Invalid file type. Please upload an audio file.")

    try:
        # Read the file into memory
        audio_buffer = await file.read()
        
        # 1. Transcribe with Deepgram
        transcription_result = await transcribe_audio(audio_buffer)
        transcript = transcription_result["transcript"]
        words = transcription_result["words"]
        
        # Note: In a real production app, you might want to calculate exact duration here 
        # or get it from Deepgram's metadata. For simplicity, we'll estimate or leave it null 
        # if not strictly required, but let's try to extract from the last word's end time.
        audio_duration = 0.0
        if words:
            audio_duration = words[-1]["end"]

        # 2. Analyze with Gemini
        report_json = await analyze_speech(transcript, words)
        
        # 3. Store in PostgreSQL
        report_id = uuid.uuid4()
        
        pool = await get_db_pool()
        async with pool.acquire() as conn:
            await conn.execute(
                '''
                INSERT INTO reports (id, audio_duration, transcript, report_json)
                VALUES ($1, $2, $3, $4)
                ''',
                report_id, audio_duration, transcript, json.dumps(report_json)
            )

        # 4. Return the complete report (including the ID for future lookup)
        return {
            "id": str(report_id),
            "transcript": transcript,
            "report": report_json
        }

    except Exception as e:
        print(f"Error during analysis pipeline: {e}")
        raise HTTPException(status_code=500, detail=str(e))


@app.get("/report/{report_id}")
async def get_report(report_id: uuid.UUID):
    """
    Retrieves a previously saved report by its UUID.
    """
    try:
        pool = await get_db_pool()
        async with pool.acquire() as conn:
            row = await conn.fetchrow(
                'SELECT transcript, report_json FROM reports WHERE id = $1',
                report_id
            )
            
        if not row:
            raise HTTPException(status_code=404, detail="Report not found")
            
        return {
            "id": str(report_id),
            "transcript": row["transcript"],
            "report": json.loads(row["report_json"])
        }
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

@app.get("/reports")
async def get_all_reports():
    """
    Retrieves all previously saved reports (summary only) ordered by newest first.
    """
    try:
        pool = await get_db_pool()
        async with pool.acquire() as conn:
            rows = await conn.fetch(
                'SELECT id, audio_duration, created_at, report_json FROM reports ORDER BY created_at DESC LIMIT 50'
            )
            
        reports = []
        for row in rows:
            report_data = json.loads(row["report_json"])
            reports.append({
                "id": str(row["id"]),
                "audio_duration": row["audio_duration"],
                "created_at": row["created_at"].isoformat() if row["created_at"] else None,
                "overall_score": report_data.get("overall_score", 0)
            })
            
        return reports
    except Exception as e:
        print(f"Error fetching history: {e}")
        raise HTTPException(status_code=500, detail=str(e))
