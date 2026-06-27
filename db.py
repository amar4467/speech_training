import asyncpg
import logging
from config import settings

logger = logging.getLogger(__name__)

_pool = None

async def get_db_pool():
    global _pool
    if _pool is None:
        try:
            _pool = await asyncpg.create_pool(settings.database_url)
        except Exception as e:
            logger.error(f"Failed to connect to database: {e}")
            raise
    return _pool

async def init_db():
    """Initialize the database schema."""
    pool = await get_db_pool()
    async with pool.acquire() as conn:
        await conn.execute('''
            CREATE TABLE IF NOT EXISTS reports (
                id UUID PRIMARY KEY,
                audio_duration FLOAT,
                transcript TEXT,
                report_json JSONB,
                created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
            );
        ''')
        logger.info("Database initialized successfully.")
