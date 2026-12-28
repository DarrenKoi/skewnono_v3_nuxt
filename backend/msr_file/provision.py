"""What a Provision measurement file means. Pure; both providers use it.

``parameter`` of a Provision row is a CSV column (``DM000``), which says nothing
about what was measured. The loader copies the CSV's Labels Legend into the
pickle, ``exe_detail_info["provision_dm_labels"]``::

    {"DM000": {"measurement_name": "...", "attribute_name": "...",
               "measurement_type": "Dimension"}, ...}

Only ``Dimension`` is a CD. A pickle from before the legend does not say, and
nothing here guesses: ``is_cd`` is None and its values stay (user-confirmed
2026-12-29).
"""

from collections.abc import Iterable, Mapping
from typing import Any

from backend.msr_file.contracts import ParameterLabel

LABELS_KEY = "provision_dm_labels"
RUN_IMAGE_PATH_KEY = "provision_results_image_path"

_CD_TYPE = "dimension"
# What the CSV writes where there is no value (user-confirmed 2026-12-29).
NO_VALUE = -999.0


def _said(value: Any) -> str:
    return value.strip() if isinstance(value, str) else ""


def parameter_labels(exe_raw: Mapping[str, Any], parameters: Iterable[str]) -> dict[str, ParameterLabel]:
    """One entry per named parameter of the file, whether or not the legend has it."""
    legend = exe_raw.get(LABELS_KEY)
    legend = legend if isinstance(legend, Mapping) else {}
    labels = {}
    for parameter in sorted({p for p in parameters if p}):
        entry = legend.get(parameter)
        entry = entry if isinstance(entry, Mapping) else {}
        kind = _said(entry.get("measurement_type"))
        labels[parameter] = ParameterLabel(
            measurement_name=_said(entry.get("measurement_name")),
            attribute_name=_said(entry.get("attribute_name")),
            measurement_type=kind,
            is_cd=kind.casefold() == _CD_TYPE if kind else None,
        )
    return labels


def cd_value(value: float | None, label: ParameterLabel | None) -> float | None:
    """The row's CD, or None when it has none: ``-999``, or not a Dimension."""
    if value == NO_VALUE or (label is not None and label["is_cd"] is False):
        return None
    return value
