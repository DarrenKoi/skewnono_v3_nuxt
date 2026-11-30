"""The one definition of "this tool family has no office adapter yet".

docs/back-end/vendor-onboarding.md §3.4-3.5: a new family's missing adapter
answers 501, never mock data under an office switch. Subclassing werkzeug's
NotImplemented is what makes the app's JSON error handler emit 501 rather
than 500, so every feature must raise this one class.
"""

from werkzeug.exceptions import NotImplemented as NotImplementedHTTP


class AdapterNotWired(NotImplementedHTTP):
    def __init__(self, feature: str, family: str, missing: str | None = None) -> None:
        # HTTPException puts its first argument in the response body verbatim,
        # so the sentence names what is missing and where. `missing` overrides
        # the default when the gap is elsewhere (e.g. a stale root office.py).
        super().__init__(
            f"{feature} 의 {family} 계열은 아직 사무실 어댑터가 없습니다 "
            f"({missing or f'providers/{family}/office.py 미작성'})."
        )
