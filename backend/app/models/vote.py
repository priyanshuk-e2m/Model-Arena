from datetime import UTC, datetime

from sqlalchemy import Boolean, Column, DateTime, Float, ForeignKey, Integer, String

from app.database import Base


class Vote(Base):
    __tablename__ = "votes"

    id = Column(Integer, primary_key=True, index=True)
    response_id = Column(
        Integer, ForeignKey("responses.id", ondelete="CASCADE"), nullable=False
    )
    task_id = Column(Integer, ForeignKey("tasks.id", ondelete="CASCADE"), nullable=False)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    is_llm_judge = Column(Boolean, nullable=False, default=False)
    judge_model = Column(String, nullable=True)
    quality_score = Column(Integer, nullable=False)
    speed_score = Column(Integer, nullable=False)
    cost_score = Column(Integer, nullable=False)
    combined_score = Column(Float, nullable=False)
    created_at = Column(DateTime(timezone=True), default=lambda: datetime.now(UTC))
