"""SQLAlchemy ORM models for indexed repositories, symbols, and code chunks."""

from __future__ import annotations

from datetime import datetime, timezone

from sqlalchemy import DateTime, ForeignKey, Integer, String, Text
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column, relationship


class Base(DeclarativeBase):
    """Base class for SQLAlchemy ORM models."""


class RepositoryRecord(Base):
    """Persisted metadata for a registered local repository."""

    __tablename__ = "repositories"

    id: Mapped[str] = mapped_column(String(128), primary_key=True)
    name: Mapped[str] = mapped_column(String(256), nullable=False)
    local_path: Mapped[str] = mapped_column(Text, nullable=False)
    description: Mapped[str] = mapped_column(Text, default="")
    default_branch: Mapped[str] = mapped_column(String(128), default="main")
    status: Mapped[str] = mapped_column(String(64), default="pending_verification")
    last_indexed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    indexed_files_count: Mapped[int] = mapped_column(Integer, default=0)
    extracted_symbols_count: Mapped[int] = mapped_column(Integer, default=0)
    detected_dependencies_count: Mapped[int] = mapped_column(Integer, default=0)
    languages_json: Mapped[str] = mapped_column(Text, default="[]")
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=lambda: datetime.now(timezone.utc)
    )

    files: Mapped[list[IndexedFileRecord]] = relationship(
        back_populates="repository", cascade="all, delete-orphan"
    )
    symbols: Mapped[list[SymbolRecord]] = relationship(
        back_populates="repository", cascade="all, delete-orphan"
    )
    edges: Mapped[list[DependencyEdgeRecord]] = relationship(
        back_populates="repository", cascade="all, delete-orphan"
    )
    chunks: Mapped[list[CodeChunkRecord]] = relationship(
        back_populates="repository", cascade="all, delete-orphan"
    )


class IndexedFileRecord(Base):
    """Persisted metadata for an indexed repository file."""

    __tablename__ = "indexed_files"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    repository_id: Mapped[str] = mapped_column(
        String(128), ForeignKey("repositories.id", ondelete="CASCADE"), index=True
    )
    file_path: Mapped[str] = mapped_column(Text, nullable=False)
    language: Mapped[str] = mapped_column(String(64), nullable=False)
    line_count: Mapped[int] = mapped_column(Integer, default=0)
    size_bytes: Mapped[int] = mapped_column(Integer, default=0)
    sha256: Mapped[str] = mapped_column(String(64), nullable=False)
    imports_json: Mapped[str] = mapped_column(Text, default="[]")
    exports_json: Mapped[str] = mapped_column(Text, default="[]")

    repository: Mapped[RepositoryRecord] = relationship(back_populates="files")


class SymbolRecord(Base):
    """Persisted Tree-sitter symbol extracted from an indexed file."""

    __tablename__ = "symbols"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    repository_id: Mapped[str] = mapped_column(
        String(128), ForeignKey("repositories.id", ondelete="CASCADE"), index=True
    )
    file_path: Mapped[str] = mapped_column(Text, nullable=False, index=True)
    name: Mapped[str] = mapped_column(String(256), nullable=False, index=True)
    kind: Mapped[str] = mapped_column(String(64), nullable=False)
    start_line: Mapped[int] = mapped_column(Integer, nullable=False)
    end_line: Mapped[int] = mapped_column(Integer, nullable=False)
    signature: Mapped[str] = mapped_column(Text, default="")
    parent_symbol: Mapped[str | None] = mapped_column(String(256), nullable=True)

    repository: Mapped[RepositoryRecord] = relationship(back_populates="symbols")


class DependencyEdgeRecord(Base):
    """Persisted dependency edge between files or external packages."""

    __tablename__ = "dependency_edges"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    repository_id: Mapped[str] = mapped_column(
        String(128), ForeignKey("repositories.id", ondelete="CASCADE"), index=True
    )
    source: Mapped[str] = mapped_column(Text, nullable=False)
    target: Mapped[str] = mapped_column(Text, nullable=False)
    kind: Mapped[str] = mapped_column(String(32), nullable=False)
    imported_symbol: Mapped[str | None] = mapped_column(String(256), nullable=True)

    repository: Mapped[RepositoryRecord] = relationship(back_populates="edges")


class CodeChunkRecord(Base):
    """Persisted repository-aware code chunk with optional embedding vector."""

    __tablename__ = "code_chunks"

    id: Mapped[str] = mapped_column(String(256), primary_key=True)
    repository_id: Mapped[str] = mapped_column(
        String(128), ForeignKey("repositories.id", ondelete="CASCADE"), index=True
    )
    file_path: Mapped[str] = mapped_column(Text, nullable=False)
    language: Mapped[str] = mapped_column(String(64), nullable=False)
    start_line: Mapped[int] = mapped_column(Integer, nullable=False)
    end_line: Mapped[int] = mapped_column(Integer, nullable=False)
    symbol_names_json: Mapped[str] = mapped_column(Text, default="[]")
    imports_json: Mapped[str] = mapped_column(Text, default="[]")
    content: Mapped[str] = mapped_column(Text, nullable=False)
    embedding_json: Mapped[str | None] = mapped_column(Text, nullable=True)
    embedding_model: Mapped[str | None] = mapped_column(String(128), nullable=True)

    repository: Mapped[RepositoryRecord] = relationship(back_populates="chunks")


class AnalysisJobRecord(Base):
    """Persisted background analysis job for polling progress."""

    __tablename__ = "analysis_jobs"

    id: Mapped[str] = mapped_column(String(128), primary_key=True)
    repository_id: Mapped[str] = mapped_column(
        String(128), ForeignKey("repositories.id", ondelete="CASCADE"), index=True
    )
    repository_name: Mapped[str] = mapped_column(String(256), nullable=False)
    task: Mapped[str] = mapped_column(String(128), default="Full AST index")
    status: Mapped[str] = mapped_column(String(32), default="queued")
    duration_sec: Mapped[float | None] = mapped_column(nullable=True)
    started_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=lambda: datetime.now(timezone.utc)
    )
    error_message: Mapped[str | None] = mapped_column(Text, nullable=True)


class ActivityEventRecord(Base):
    """Persisted repository activity event."""

    __tablename__ = "activity_events"

    id: Mapped[str] = mapped_column(String(128), primary_key=True)
    repository_id: Mapped[str] = mapped_column(
        String(128), ForeignKey("repositories.id", ondelete="CASCADE"), index=True
    )
    repository_name: Mapped[str] = mapped_column(String(256), nullable=False)
    kind: Mapped[str] = mapped_column(String(32), nullable=False)
    summary: Mapped[str] = mapped_column(Text, nullable=False)
    timestamp: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=lambda: datetime.now(timezone.utc)
    )
