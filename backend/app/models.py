from sqlalchemy import Column, String, Text, DateTime, ForeignKey, Integer, Boolean, Float
from sqlalchemy.orm import relationship
from sqlalchemy.ext.declarative import declarative_base
from datetime import datetime
import uuid

Base = declarative_base()

def generate_uuid():
    return str(uuid.uuid4())


class User(Base):
    __tablename__ = "users"
    id = Column(String(255), primary_key=True, default=generate_uuid)
    email = Column(String(255), unique=True, nullable=False)
    name = Column(String(255))
    avatar_url = Column(String(500))
    created_at = Column(DateTime, default=datetime.utcnow)
    projects = relationship("Project", back_populates="user")


class Project(Base):
    __tablename__ = "projects"
    id = Column(String(36), primary_key=True, default=generate_uuid)
    user_id = Column(String(255), ForeignKey("users.id"), nullable=False)
    title = Column(String(500), nullable=False)
    description = Column(Text)
    status = Column(String(50), default="draft")
    goal = Column(Text)
    tone = Column(String(50), default="conversational")
    depth = Column(String(50), default="intermediate")
    export_url = Column(String(1000))
    export_status = Column(String(50), default="")
    suggestions = Column(Text)          # JSON array of AI suggestions
    director_report = Column(Text)      # JSON director agent report
    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)
    user = relationship("User", back_populates="projects")
    scenes = relationship("Scene", back_populates="project", order_by="Scene.order_index")
    documents = relationship("Document", back_populates="project")


class Document(Base):
    __tablename__ = "documents"
    id = Column(String(36), primary_key=True, default=generate_uuid)
    project_id = Column(String(36), ForeignKey("projects.id"), nullable=False)
    filename = Column(String(500))
    content = Column(Text)
    file_type = Column(String(50))
    extracted_figures = Column(Text)    # JSON: {paragraph_index: supabase_url}
    created_at = Column(DateTime, default=datetime.utcnow)
    project = relationship("Project", back_populates="documents")


class Scene(Base):
    __tablename__ = "scenes"
    id = Column(String(36), primary_key=True, default=generate_uuid)
    project_id = Column(String(36), ForeignKey("projects.id"), nullable=False)
    order_index = Column(Integer, default=0)
    title = Column(String(500))
    summary = Column(Text)
    script = Column(Text)
    visual_prompt = Column(Text)
    image_url = Column(String(1000))
    audio_url = Column(String(1000))
    video_url = Column(String(1000))
    infographic_url = Column(String(1000))
    status = Column(String(50), default="pending")
    source_text = Column(Text)
    source_index = Column(Integer, default=0)
    source_total = Column(Integer, default=1)
    tone = Column(String(50))
    depth = Column(String(50))
    voice = Column(String(50), default="nova")
    scene_type = Column(String(50), default="narrative")  # narrative|conceptual|data|methodological
    image_source = Column(String(50), default="ai")        # ai|extracted|diagram
    fact_check_result = Column(Text)
    fact_check_done = Column(Boolean, default=False)
    pipeline_log = Column(Text)         # JSON array of {stage, reasoning, timestamp}
    script_confidence = Column(Float, default=0.0)
    visual_confidence = Column(Float, default=0.0)
    parser_done = Column(Boolean, default=False)
    planner_done = Column(Boolean, default=False)
    script_done = Column(Boolean, default=False)
    visual_done = Column(Boolean, default=False)
    image_done = Column(Boolean, default=False)
    voice_done = Column(Boolean, default=False)
    video_done = Column(Boolean, default=False)
    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)
    project = relationship("Project", back_populates="scenes")
    versions = relationship("SceneVersion", back_populates="scene", order_by="SceneVersion.created_at.desc()")


class SceneVersion(Base):
    """Version history for each stage of each scene."""
    __tablename__ = "scene_versions"
    id = Column(String(36), primary_key=True, default=generate_uuid)
    scene_id = Column(String(36), ForeignKey("scenes.id", ondelete="CASCADE"), nullable=False)
    stage = Column(String(50))
    content = Column(Text)
    instruction = Column(Text)          # The edit instruction that caused this version
    created_at = Column(DateTime, default=datetime.utcnow)
    scene = relationship("Scene", back_populates="versions")
