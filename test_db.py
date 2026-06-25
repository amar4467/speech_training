import asyncio
import os
from dotenv import load_dotenv
import asyncpg

# Load environment variables from .env file
load_dotenv()

async def test_connection():
    db_url = os.getenv("DATABASE_URL")
    
    if not db_url or db_url == "postgres://user:password@host:port/database_name":
        print("❌ DATABASE_URL is not set properly in .env file.")
        print("Please create a free Neon.tech or Supabase account, get a Postgres connection string, and put it in your .env file.")
        return

    print(f"Attempting to connect to the database...")
    
    try:
        # Try to establish a connection
        conn = await asyncpg.connect(db_url)
        print("✅ Successfully connected to the database!")
        
        # Check PostgreSQL version
        version = await conn.fetchval('SELECT version()')
        print(f"Database version: {version}")
        
        await conn.close()
        print("Connection closed successfully.")
        
    except Exception as e:
        print("❌ Failed to connect to the database.")
        print(f"Error details: {e}")

if __name__ == "__main__":
    asyncio.run(test_connection())
