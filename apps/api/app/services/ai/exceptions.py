"""Typed exceptions for the RepoPilot AI subsystem."""

from __future__ import annotations


class AIServiceError(Exception):
    """Base exception for AI subsystem errors."""


class ProviderUnavailableError(AIServiceError):
    """Raised when the local LLM provider (e.g. Ollama) cannot be reached."""


class ModelNotFoundError(AIServiceError):
    """Raised when the requested chat or embedding model is not available."""


class ProviderTimeoutError(AIServiceError):
    """Raised when a provider request exceeds the configured timeout."""


class MalformedModelOutputError(AIServiceError):
    """Raised when the model returns unparseable or schema-invalid output."""


class EmptyModelOutputError(MalformedModelOutputError):
    """Raised when the model returns an empty or whitespace-only response."""


class InvalidJSONOutputError(MalformedModelOutputError):
    """Raised when the model response cannot be parsed as a JSON object."""


class MissingAnswerError(MalformedModelOutputError):
    """Raised when a final response is missing a non-empty 'answer' field."""


class InvalidActionError(MalformedModelOutputError):
    """Raised when the model returns an unknown or unsupported 'action' value."""


class ToolExecutionError(AIServiceError):
    """Raised when an agent attempts an unregistered or invalid tool call."""
