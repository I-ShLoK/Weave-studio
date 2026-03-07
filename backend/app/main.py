from pathlib import Path
from dotenv import load_dotenv

# Load .env FIRST before any other imports read os.getenv()
_env_path = Path(__file__).resolve().parent.parent / ".env"
load_dotenv(dotenv_path=_env_path, override=True)

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from app.routers import documents, scenes, projects
from app.routers.debug import router as debug_router
from app.database import engine
import app.models as models
import os

models.Base.metadata.create_all(bind=engine)

for d in ["./generated/images", "./generated/audio", "./generated/videos"]:
    Path(d).mkdir(parents=True, exist_ok=True)

app = FastAPI(title="StoryWeaver Studio API", version="1.0.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(projects.router, prefix="/projects", tags=["projects"])
app.include_router(documents.router, prefix="/documents", tags=["documents"])
app.include_router(scenes.router, prefix="/scenes", tags=["scenes"])
app.include_router(debug_router, tags=["debug"])

app.mount("/generated", StaticFiles(directory="./generated"), name="generated")

@app.get("/")
def root():
    return {"message": "StoryWeaver Studio API", "status": "running"}

@app.get("/health")
def health():
    return {"status": "healthy"}
