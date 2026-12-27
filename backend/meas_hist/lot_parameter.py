"""One Lot's CD values: search the history, read the files, return the numbers.

Built only from the two data functions below, so it has no provider of its own and
nothing to copy at the office. The caller would otherwise join them by hand and
receive 250 KB per measurement for a summary of 400 bytes
(docs/next_gen/2026-12-21-agent-platform-directions.md, 4.3절).

It never guesses. More than one recipe or parameter is answered with the choices,
and "nothing" always says which kind of nothing.
"""

from __future__ import annotations

import logging
from collections import Counter
from datetime import date, datetime, timedelta, timezone
from typing import Any
from urllib.parse import urlencode

from backend.ebeam._tool_specs import SLUG_TO_TOOL_TYPE, ToolType
from backend.meas_hist.contracts import (
    LotParameterCandidate,
    LotParameterItem,
    LotParameterPoint,
    LotParameterRange,
    LotParameterResponse,
    LotRecipeCandidate,
    MeasHistRow,
)
from backend.meas_hist.data import MAX_RESULT_WINDOW, RETENTION_DAYS, search_meas_hist
from backend.msr_file.data import get_msr_file


_LOG = logging.getLogger(__name__)
_KST = timezone(timedelta(hours=9), "KST")
_FAMILIES: tuple[ToolType, ...] = tuple(SLUG_TO_TOOL_TYPE.values())
_SEARCH_PAGE = 500  # the most one search returns

MAX_DAYS = 7
DEFAULT_ITEMS, MAX_ITEMS = 25, 200  # one item is one file read from storage
MAX_POINTS = 500

# minio's S3Error.code when the object is not there (as in chat/figures.py).
_GONE_CODES = frozenset({"NoSuchKey", "NoSuchObject", "NotFound"})
# One file that cannot be read is that file's problem. This many in a row is storage.
_STORAGE_IS_DOWN = 3


def today() -> date:
    return datetime.now(_KST).date()


def resolve_period(first: date | None, last: date | None) -> tuple[date, date]:
    """The last MAX_DAYS days up to today, with whichever end the caller gave."""
    span = MAX_DAYS - 1
    if last is None:
        now = today()
        if first is None:
            last = now
        else:
            last = max(first, now) if (now - first).days <= span else first + timedelta(days=span)
    if first is None:
        first = date.fromordinal(max(last.toordinal() - span, 1))
    return first, last


def _history(
    lot: str, first: date | None, last: date | None, families: tuple[ToolType, ...],
    fab: str | None, eq: str | None, msr: str | None,
) -> tuple[list[MeasHistRow], list[LotParameterRange], bool]:
    """Every measurement of the Lot in the period, newest first and once each, and
    what each family could be asked."""
    first_day, last_day = first and first.isoformat(), last and last.isoformat()
    rows: dict[object, MeasHistRow] = {}
    ranges: list[LotParameterRange] = []
    capped = False
    for family in families:
        offset = 0
        while True:
            page = search_meas_hist(
                tool_type=family, lot=[lot], fab=[fab] if fab else None, eq=[eq] if eq else None,
                msr=[msr] if msr else None, date_from=first_day, date_to=last_day,
                offset=offset, limit=_SEARCH_PAGE,
            )
            for row in page["rows"]:
                day = row["timestamp"][:10]
                # The search's last day runs to 00:00:00 of the next one, inclusive.
                if (not first_day or first_day <= day) and (not last_day or day <= last_day):
                    rows.setdefault(row["msr"] or len(rows), row)
            offset += len(page["rows"])
            if not page["rows"] or offset >= page["total"]:
                break
        capped = capped or page["capped"]
        anchor, out = page["range"]["anchor"], page["out_of_retention"]
        ranges.append(LotParameterRange(
            tool_type=family,
            state="searched" if not out
            else "not_yet_available" if first_day and first_day > anchor else "retention_expired",
            searched_from=None if out else page["range"]["from"],
            searched_to=None if out else page["range"]["to"],
            data_until=anchor,
        ))
    return sorted(rows.values(), key=lambda r: (r["timestamp"], r["msr"]), reverse=True), ranges, capped


def _range_warnings(ranges: list[LotParameterRange], first: date | None, last: date | None) -> list[str]:
    found = []
    for r in ranges:
        if r["state"] == "not_yet_available":
            found.append(f"{r['tool_type']}: {r['data_until']}까지만 수집되어 있어 요청한 기간의 데이터가 아직 없습니다.")
        elif r["state"] == "retention_expired":
            found.append(f"{r['tool_type']}: 측정 이력은 {r['data_until']}까지의 {RETENTION_DAYS}일만 보관합니다. 요청한 기간은 그보다 오래되었습니다.")
        else:
            if first and r["searched_from"] > first.isoformat():
                found.append(f"{r['tool_type']}: 보관 기간이 지나 {r['searched_from']}부터만 찾았습니다.")
            if last and r["searched_to"] < last.isoformat():
                found.append(f"{r['tool_type']}: {r['searched_to']}까지만 수집되어 있습니다. 그 뒤는 측정이 없는 것이 아니라 아직 모르는 것입니다.")
    return found


def _why_nothing(ranges: list[LotParameterRange]) -> str:
    states = {r["state"] for r in ranges}
    if "searched" in states:
        return "no_measurement"
    return "not_yet_available" if "not_yet_available" in states else "retention_expired"


def _read(rows: list[MeasHistRow]) -> tuple[list[tuple[MeasHistRow, dict[str, Any]]], int, int]:
    """(row, file) of each file that could be read, how many are gone, how many broke.

    Only the msr is passed on. With class_name and total_images as well, a mock
    msr_file next to an office meas_hist would invent values for a real MSR.
    """
    files, missing, broken, in_a_row = [], 0, 0, 0
    for row in rows:
        try:
            found = get_msr_file(row["msr"])
        except Exception as exc:  # noqa: BLE001 -- counted, and re-raised when it is not this file's fault
            if getattr(exc, "code", None) in _GONE_CODES:
                missing += 1
                continue
            broken += 1
            in_a_row += 1
            if in_a_row >= _STORAGE_IS_DOWN:
                raise
            _LOG.warning("lot-parameter: %s could not be read: %s", row["msr"], exc)
            continue
        in_a_row = 0
        if found is None:
            missing += 1
        else:
            files.append((row, found))
    return files, missing, broken


def _item(row: MeasHistRow, summary: dict[str, Any]) -> LotParameterItem:
    return LotParameterItem(
        msr=row["msr"], measured_at=f"{row['timestamp'][:19]}+09:00", fab_name=row["fab_name"],
        tool_type=row["tool_type"], eqp_id=row["eqp_id"], eqp_model_cd=row["eqp_model_cd"],
        recipe=row["full_name"], parameter=summary["parameter"], unit=summary["unit"],
        count=summary["count"], mean=summary["mean"],
        std=summary["std"] if summary["count"] > 1 else None,
        min=summary["min"], max=summary["max"],
    )


def _next(offset: int, limit: int, total: int) -> int | None:
    return offset + limit if offset + limit < total else None


def get_lot_parameter(
    lot: str,
    first: date | None = None,
    last: date | None = None,
    *,
    recipe: str | None = None,
    parameter: str | None = None,
    fab: str | None = None,
    tool_type: ToolType | None = None,
    eq: str | None = None,
    msr: str | None = None,
    offset: int = 0,
    limit: int = DEFAULT_ITEMS,
) -> LotParameterResponse:
    """One line per measurement, or with ``msr`` the points of that one measurement."""
    history, ranges, capped = _history(
        lot, first, last, (tool_type,) if tool_type else _FAMILIES, fab, eq, msr)
    warnings = _range_warnings(ranges, first, last)
    if capped:
        warnings.append(f"측정이 {MAX_RESULT_WINDOW:,}건을 넘어 일부만 보았습니다. 기간, tool_type, eq로 좁히십시오.")
    answer = LotParameterResponse(
        status="ok", view="rows" if msr else "summary",
        lot=lot, recipe=None, parameter=None, fab=fab, tool_type=tool_type, eq=eq,
        requested={"from": first and first.isoformat(), "to": last and last.isoformat()},
        ranges=ranges, fetched_at=datetime.now(_KST).isoformat(timespec="seconds"),
        coverage={
            "history": len(history), "msr": sum(1 for r in history if r["msr"]), "read": 0,
            "file_missing": 0, "unreadable": 0, "parameter_missing": 0, "no_valid_value": 0,
        },
        recipes=[], parameters=[], items=[], rows=[],
        offset=offset, limit=limit, next_offset=None, warnings=warnings, page_url=None,
    )
    if not history:
        answer["status"] = _why_nothing(ranges)
        if answer["status"] == "no_measurement":
            warnings.append("lot에는 Lot 번호(lot_id, 예: RJKT259738) 전체를 넣어야 합니다. 제품 코드(lot_cd)로는 찾지 않습니다.")
        return answer

    # ── which recipe ── the same name in another fab or family is another recipe.
    found = Counter((r["fab_name"], r["tool_type"], r["full_name"]) for r in history)
    matching = [key for key in found if recipe in (None, key[2])]
    if len(matching) != 1 or (capped and recipe is None):
        answer["status"] = "choose_recipe"
        answer["recipes"] = [
            LotRecipeCandidate(fab_name=key[0], tool_type=key[1], recipe=key[2], measurements=found[key])
            for key in sorted(matching or found, key=lambda k: (-found[k], k))
        ]
        if not matching:
            warnings.append(f"이 Lot을 recipe {recipe!r}로 측정한 기록이 없습니다. recipes에서 전체 이름을 고르십시오.")
        elif recipe:
            warnings.append("같은 이름의 recipe가 여러 fab이나 장비군에 있습니다. fab과 tool_type을 함께 지정하십시오.")
        return answer
    answer["fab"], answer["tool_type"], answer["recipe"] = matching[0]
    answer["page_url"] = f"/ebeam/{matching[0][1]}/skewvoir?{urlencode({'q': f'lot:{lot}'})}"

    # ── the files ── offset walks measurements, or the points of the one measurement.
    chosen = [r for r in history if r["full_name"] == answer["recipe"]
              and (r["fab_name"], r["tool_type"]) == matching[0][:2]]
    with_file = [r for r in chosen if r["msr"]]
    page = with_file if msr else with_file[offset:offset + limit]
    if not msr:
        answer["next_offset"] = _next(offset, limit, len(with_file))
    files, missing, broken = _read(page)
    coverage = answer["coverage"]
    coverage.update(history=len(chosen), msr=len(with_file), read=len(files),
                    file_missing=missing, unreadable=broken)
    without_name = len(chosen) - len(with_file)
    if missing or broken or without_name:
        answer["status"] = "partial"
        warnings.append(
            f"값을 받지 못한 측정이 있습니다. 이번에 읽은 {len(page)}건 가운데 파일 없음 {missing}건, "
            f"읽기 실패 {broken}건이고, 전체에서 파일 이름이 없는 측정이 {without_name}건입니다.")

    # ── which parameter ── the unnamed one is the setup before the measurement.
    names = [{r["parameter"] for r in file["rows"] if r["parameter"].strip()} for _, file in files]
    valid = [{s["parameter"]: s for s in file["parameters"]} for _, file in files]
    msr_count = Counter(name for each in names for name in each)
    whole = offset == 0 and answer["next_offset"] is None
    if parameter is None and len(msr_count) == 1 and (whole or msr):
        parameter = next(iter(msr_count))
    if parameter is not None:
        coverage["parameter_missing"] = sum(parameter not in each for each in names)
        coverage["no_valid_value"] = sum(
            parameter in each and parameter not in summary for each, summary in zip(names, valid, strict=True))
    if msr_count and (parameter is None or (parameter not in msr_count and offset == 0)):
        answer["status"] = "choose_parameter"
        answer["parameters"] = [
            LotParameterCandidate(
                parameter=name, msr_count=msr_count[name],
                valid_count=sum(summary[name]["count"] for summary in valid if name in summary))
            for name in sorted(msr_count, key=lambda n: (-msr_count[n], n))
        ]
        if parameter is not None:
            warnings.append(f"읽은 파일에 parameter {parameter!r}가 없습니다. parameters에서 고르십시오.")
        if answer["next_offset"] is not None:
            warnings.append("아직 읽지 않은 측정이 있어 parameter가 더 있을 수 있습니다.")
        return answer
    answer["parameter"] = parameter
    answer["items"] = [
        _item(row, summary[parameter])
        for (row, _), summary in zip(files, valid, strict=True) if parameter in summary]
    if msr:
        points = [
            LotParameterPoint(sequence=r["sequence"], chip_number=r["chip_number"], cd_value=r["cd_value"])
            for _, file in files for r in file["rows"] if r["parameter"] == parameter
        ]
        answer["rows"] = points[offset:offset + limit]
        answer["next_offset"] = _next(offset, limit, len(points))
    return answer
