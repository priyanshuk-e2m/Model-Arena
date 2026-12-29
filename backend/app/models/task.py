from datetime import UTC, datetime

from sqlalchemy import JSON, Column, DateTime, Float, Integer, String, Text

from app.database import Base


class Task(Base):
    __tablename__ = "tasks"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String, nullable=False)
    default_prompt = Column(Text, nullable=False)
    alpha = Column(Float, nullable=False, default=0.5)
    beta = Column(Float, nullable=False, default=0.25)
    gamma = Column(Float, nullable=False, default=0.25)
    models_config = Column(JSON, nullable=False)
    created_at = Column(DateTime(timezone=True), default=lambda: datetime.now(UTC))
