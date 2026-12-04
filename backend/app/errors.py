from typing import Any, Optional


class AppError(Exception):
    def __init__(self, message: str, status_code: int = 500, details: Any = None, headers: Optional[dict] = None):
        super().__init__(message)
        self.message = message
        self.status_code = status_code
        self.details = details
        self.headers = headers or {}
