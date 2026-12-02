"""Проверка артефакта главной и список разрешённых ресурсов пилота."""

import json
from dataclasses import dataclass
from pathlib import Path

ASSET_DIRECTORY = "pilot-assets"
ASSET_URL = "/portal/" + ASSET_DIRECTORY


@dataclass(frozen=True)
class PortalPilot:
    index: Path
    assets: dict[str, Path]


def load_portal_pilot(dist: Path, page: str = "index.html") -> PortalPilot | None:
    """Проверяет согласованность HTML, манифеста Vite и файлов."""
    try:
        root = dist.resolve()
        index = (root / page).resolve()
        asset_root = (root / ASSET_DIRECTORY).resolve()
        manifest_path = (root / ".vite" / "manifest.json").resolve()
        if (
            index != root / page or asset_root != root / ASSET_DIRECTORY
            or manifest_path != root / ".vite" / "manifest.json"
        ):
            return None

        html = index.read_text(encoding="utf-8")
        manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
        entry = manifest[page]
        if entry.get("isEntry") is not True or f'src="/portal/{entry["file"]}"' not in html:
            return None
        if not entry.get("css") or any(f'href="/portal/{name}"' not in html for name in entry["css"]):
            return None

        allowed = {}
        pending = [page]
        visited = set()
        while pending:
            key = pending.pop()
            if key in visited:
                continue
            visited.add(key)
            chunk = manifest[key]
            assets = [chunk["file"], *chunk.get("css", []), *chunk.get("assets", [])]
            for name in assets:
                candidate = root / name
                if candidate.parent != asset_root or candidate.resolve() != candidate or not candidate.is_file():
                    return None
                allowed[candidate.name] = candidate
            pending.extend(chunk.get("imports", []))
            pending.extend(chunk.get("dynamicImports", []))
    except (OSError, ValueError, KeyError, TypeError, AttributeError):
        return None

    return PortalPilot(index, allowed)
