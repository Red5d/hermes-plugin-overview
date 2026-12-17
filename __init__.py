"""Plugin Overview Hermes plugin.

Provides a Desktop full-page UI and Dashboard API for viewing and managing
installed plugins across all Hermes profiles.
"""

from __future__ import annotations

from typing import Any


def register(ctx: Any) -> None:
    """No-op root registration; UI and API live in desktop/ and dashboard/."""
    return None
