"""SQLAlchemy session management and repository index persistence helpers."""

from __future__ import annotations

import json
from pathlib import Path

from sqlalchemy import create_engine, delete
from sqlalchemy.engine import Engine
from sqlalchemy.orm import Session, sessionmaker

from app.database.models import (
    Base,
    CodeChunkRecord,
    DependencyEdgeRecord,
    IndexedFileRecord,
    RepositoryRecord,
    SymbolRecord,
)
from repopilot_core.models import (
    DependencyEdge,
    ExtractedSymbol,
    IndexedFile,
    LanguageStat,
    RepositoryIndex,
)


def create_db_engine(database_url: str) -> Engine:
    """Create a SQLAlchemy engine, ensuring SQLite parent directories exist."""
    if database_url.startswith("sqlite:///"):
        db_path = database_url.removeprefix("sqlite:///")
        if db_path != ":memory:":
            Path(db_path).parent.mkdir(parents=True, exist_ok=True)
    connect_args = {"check_same_thread": False} if database_url.startswith("sqlite") else {}
    return create_engine(database_url, connect_args=connect_args, future=True)


def init_db(engine: Engine) -> None:
    """Create all database tables if they do not exist."""
    Base.metadata.create_all(bind=engine)


def make_session_factory(engine: Engine) -> sessionmaker[Session]:
    """Return a configured SQLAlchemy session factory."""
    return sessionmaker(bind=engine, autoflush=False, autocommit=False, expire_on_commit=False)


def save_repository_index(
    session: Session,
    index: RepositoryIndex,
    description: str = "",
    default_branch: str = "main",
) -> RepositoryRecord:
    """Persist or replace a RepositoryIndex snapshot in SQLite."""
    record = session.get(RepositoryRecord, index.repository_id)
    if record is None:
        record = RepositoryRecord(
            id=index.repository_id,
            name=index.name,
            local_path=index.root_path,
            description=description,
            default_branch=default_branch,
        )
        session.add(record)
    else:
        record.name = index.name
        record.local_path = index.root_path

    record.status = "indexed"
    record.last_indexed_at = index.indexed_at
    record.indexed_files_count = index.total_files
    record.extracted_symbols_count = index.total_symbols
    record.detected_dependencies_count = index.total_dependencies
    record.languages_json = json.dumps([lang.model_dump() for lang in index.languages])

    # Clear previous index rows for this repository
    session.execute(
        delete(IndexedFileRecord).where(IndexedFileRecord.repository_id == index.repository_id)
    )
    session.execute(
        delete(SymbolRecord).where(SymbolRecord.repository_id == index.repository_id)
    )
    session.execute(
        delete(DependencyEdgeRecord).where(
            DependencyEdgeRecord.repository_id == index.repository_id
        )
    )
    session.execute(
        delete(CodeChunkRecord).where(CodeChunkRecord.repository_id == index.repository_id)
    )

    for f in index.files:
        session.add(
            IndexedFileRecord(
                repository_id=index.repository_id,
                file_path=f.file_path,
                language=f.language,
                line_count=f.line_count,
                size_bytes=f.size_bytes,
                sha256=f.sha256,
                imports_json=json.dumps(f.imports),
                exports_json=json.dumps(f.exports),
            )
        )
        for sym in f.symbols:
            session.add(
                SymbolRecord(
                    repository_id=index.repository_id,
                    file_path=sym.file_path,
                    name=sym.name,
                    kind=sym.kind,
                    start_line=sym.start_line,
                    end_line=sym.end_line,
                    signature=sym.signature,
                    parent_symbol=sym.parent_symbol,
                )
            )

    for edge in index.edges:
        session.add(
            DependencyEdgeRecord(
                repository_id=index.repository_id,
                source=edge.source,
                target=edge.target,
                kind=edge.kind,
                imported_symbol=edge.imported_symbol,
            )
        )

    session.commit()
    session.refresh(record)
    return record


def load_repository_index(session: Session, repository_id: str) -> RepositoryIndex | None:
    """Reconstruct a RepositoryIndex from SQLite rows, or return None if not found."""
    record = session.get(RepositoryRecord, repository_id)
    if record is None or record.last_indexed_at is None:
        return None

    symbols_by_file: dict[str, list[ExtractedSymbol]] = {}
    for sym in record.symbols:
        symbols_by_file.setdefault(sym.file_path, []).append(
            ExtractedSymbol(
                name=sym.name,
                kind=sym.kind,  # type: ignore[arg-type]
                file_path=sym.file_path,
                start_line=sym.start_line,
                end_line=sym.end_line,
                signature=sym.signature,
                parent_symbol=sym.parent_symbol,
            )
        )

    files = [
        IndexedFile(
            file_path=f.file_path,
            language=f.language,
            line_count=f.line_count,
            size_bytes=f.size_bytes,
            sha256=f.sha256,
            symbols=symbols_by_file.get(f.file_path, []),
            imports=json.loads(f.imports_json),
            exports=json.loads(f.exports_json),
        )
        for f in record.files
    ]

    edges = [
        DependencyEdge(
            source=e.source,
            target=e.target,
            kind=e.kind,  # type: ignore[arg-type]
            imported_symbol=e.imported_symbol,
        )
        for e in record.edges
    ]

    languages = [LanguageStat(**item) for item in json.loads(record.languages_json)]

    return RepositoryIndex(
        repository_id=record.id,
        name=record.name,
        root_path=record.local_path,
        indexed_at=record.last_indexed_at,
        files=files,
        edges=edges,
        languages=languages,
        total_files=record.indexed_files_count,
        total_symbols=record.extracted_symbols_count,
        total_dependencies=record.detected_dependencies_count,
    )
