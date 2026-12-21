"""Typed exceptions for the RepoPilot Python SDK."""

from __future__ import annotations


class RepoPilotSDKError(Exception):
    """Base exception for all RepoPilot SDK errors."""


class RepositoryNotFoundError(RepoPilotSDKError):
    """Raised when a repository ID or local directory path cannot be found."""


class RepositoryNotAnalyzedError(RepoPilotSDKError):
    """Raised when querying analysis artifacts before analyze() has been run."""


class RemoteAPIError(RepoPilotSDKError):
    """Raised when an optional remote RepoPilot API call fails."""


class ReportGenerationError(RepoPilotSDKError):
    """Raised when report generation fails or an unsupported format is requested."""
