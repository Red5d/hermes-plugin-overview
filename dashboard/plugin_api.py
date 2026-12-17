"""FastAPI backend for the Plugin Overview desktop plugin.

Mounted by Hermes Dashboard at /api/plugins/plugin-overview/.
"""

from __future__ import annotations

import asyncio
import json
import logging
import shutil
import threading
from pathlib import Path
from typing import Any, Dict, List, Optional

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field

from hermes_constants import reset_hermes_home_override, set_hermes_home_override

logger = logging.getLogger(__name__)

router = APIRouter()
_MUTATION_LOCK = threading.Lock()


class PluginProfileChange(BaseModel):
    plugin: str = Field(..., min_length=1)
    selected_profiles: List[str] = Field(default_factory=list)


class ApplyChangesRequest(BaseModel):
    plugin: Optional[str] = None
    selected_profiles: Optional[List[str]] = None
    changes: Optional[List[PluginProfileChange]] = None


def _list_all_profiles():
    from hermes_cli.profiles import list_profiles

    return list_profiles()


def _discover_profile_plugins(profile_path: Path) -> Dict[str, Dict[str, Any]]:
    """Return {plugin_name: info_dict} for all non-bundled plugins in *profile_path*."""
    from hermes_cli import plugins_cmd as pc

    tok = set_hermes_home_override(profile_path)
    try:
        entries = [e for e in pc._discover_all_plugins() if e[3] != "bundled"]
        enabled = pc._get_enabled_set()
        disabled = pc._get_disabled_set()
        active = pc._category_active_names()
        keys = {e[5] for e in entries}
        result: Dict[str, Dict[str, Any]] = {}
        for name, version, description, source, dir_path, key in entries:
            status = pc._plugin_status(
                name,
                enabled,
                disabled,
                key=key,
                source=source,
                dir_path=dir_path,
                active=active,
                keys=keys,
            )
            result[name] = {
                "name": name,
                "key": key,
                "version": str(version or ""),
                "description": (description or "").strip(),
                "source": source or "user",
                "dir_path": str(dir_path) if dir_path else None,
                "status": status,
                "installed": True,
                "enabled": status == "enabled",
            }
        return result
    finally:
        reset_hermes_home_override(tok)


def _build_overview_sync() -> Dict[str, Any]:
    profiles = _list_all_profiles()
    profile_rows = [
        {
            "name": p.name,
            "is_default": bool(getattr(p, "is_default", p.name == "default")),
            "gateway_running": bool(getattr(p, "gateway_running", False)),
        }
        for p in profiles
    ]

    per_profile: Dict[str, Dict[str, Dict[str, Any]]] = {}
    for p in profiles:
        try:
            per_profile[p.name] = _discover_profile_plugins(Path(p.path))
        except Exception as exc:
            logger.warning("Failed to discover plugins for profile %s: %s", p.name, exc)
            per_profile[p.name] = {}

    all_names = sorted({name for pmap in per_profile.values() for name in pmap})
    plugins_out: List[Dict[str, Any]] = []

    for name in all_names:
        # Prefer metadata from default profile, else first profile that has it.
        sample = None
        if name in per_profile.get("default", {}):
            sample = per_profile["default"][name]
        else:
            for p in profiles:
                if name in per_profile.get(p.name, {}):
                    sample = per_profile[p.name][name]
                    break
        if sample is None:
            continue

        profile_states: Dict[str, Dict[str, Any]] = {}
        active_profiles: List[str] = []
        installed_profiles: List[str] = []

        for p in profiles:
            info = per_profile.get(p.name, {}).get(name)
            if info is not None:
                profile_states[p.name] = {
                    "installed": True,
                    "enabled": bool(info["enabled"]),
                    "status": info["status"],
                }
                installed_profiles.append(p.name)
                if info["enabled"]:
                    active_profiles.append(p.name)
            else:
                profile_states[p.name] = {
                    "installed": False,
                    "enabled": False,
                    "status": "not_installed",
                }

        plugins_out.append(
            {
                "name": name,
                "key": sample["key"],
                "version": sample["version"],
                "description": sample["description"],
                "source": sample["source"],
                "profiles": profile_states,
                "active_profiles": active_profiles,
                "installed_profiles": installed_profiles,
            }
        )

    return {
        "profiles": profile_rows,
        "plugins": plugins_out,
    }


def _copy_plugin_to_profile(plugin_name: str, source_profile_path: Path, source_dir: Path, target_profile_path: Path) -> None:
    """Copy a user/catalog/git plugin directory and its install metadata to *target_profile_path*."""
    target_plugins_dir = target_profile_path / "plugins"
    target_plugins_dir.mkdir(parents=True, exist_ok=True)
    target_dir = target_plugins_dir / source_dir.name

    if not target_dir.exists():
        shutil.copytree(
            source_dir,
            target_dir,
            symlinks=True,
            ignore=shutil.ignore_patterns("__pycache__", "*.pyc", "*.pyo"),
        )

    # Propagate install metadata entry if present in the source profile.
    src_meta_path = source_profile_path / "plugins" / ".install-metadata.json"
    dst_meta_path = target_plugins_dir / ".install-metadata.json"
    if src_meta_path.is_file():
        try:
            src_meta = json.loads(src_meta_path.read_text(encoding="utf-8-sig"))
        except Exception:
            src_meta = {}
        entry_key = source_dir.name if source_dir.name in src_meta else plugin_name
        if isinstance(src_meta, dict) and entry_key in src_meta:
            try:
                dst_meta = (
                    json.loads(dst_meta_path.read_text(encoding="utf-8-sig"))
                    if dst_meta_path.is_file()
                    else {}
                )
                if not isinstance(dst_meta, dict):
                    dst_meta = {}
            except Exception:
                dst_meta = {}
            if entry_key not in dst_meta:
                dst_meta[entry_key] = src_meta[entry_key]
                dst_meta_path.write_text(json.dumps(dst_meta, indent=2), encoding="utf-8")


def _apply_changes_sync(changes: List[PluginProfileChange]) -> Dict[str, Any]:
    from hermes_cli import plugins_cmd as pc

    profiles = _list_all_profiles()
    profile_by_name = {p.name: p for p in profiles}

    results: List[Dict[str, Any]] = []
    errors: List[str] = []
    restart_required = False

    with _MUTATION_LOCK:
        for change in changes:
            plugin_name = change.plugin.strip()
            selected_set = {p for p in change.selected_profiles if p in profile_by_name}

            # Snapshot current state of this plugin across all profiles.
            current_state: Dict[str, Dict[str, Any]] = {}
            source_profile_path: Optional[Path] = None
            source_dir: Optional[Path] = None

            for p in profiles:
                pmap = _discover_profile_plugins(Path(p.path))
                info = pmap.get(plugin_name)
                if info is not None:
                    current_state[p.name] = info
                    if info.get("dir_path") and (source_dir is None or p.name == "default"):
                        cand = Path(info["dir_path"])
                        if cand.is_dir():
                            source_profile_path = Path(p.path)
                            source_dir = cand

            if not current_state:
                errors.append(f"Plugin '{plugin_name}' was not found in any profile.")
                continue

            # Determine how many profiles will remain installed so we never delete the last copy on disk.
            installed_now = set(current_state.keys())
            remaining_after_add = installed_now | selected_set

            for p in profiles:
                pname = p.name
                ppath = Path(p.path)
                info = current_state.get(pname)
                want_active = pname in selected_set
                is_installed = info is not None
                is_enabled = bool(info and info["enabled"])

                if want_active and is_installed and is_enabled:
                    continue
                if not want_active and not is_installed:
                    continue
                if not want_active and is_installed and not is_enabled:
                    # Already disabled/not enabled; remove only if another profile still holds it
                    # and it was explicitly unchecked? Leaving already-disabled copies alone unless
                    # they were active avoids unexpected deletions of disabled default plugins.
                    continue

                tok = set_hermes_home_override(ppath)
                try:
                    if want_active:
                        if not is_installed:
                            if source_dir is None or source_profile_path is None:
                                msg = f"{plugin_name} on {pname}: no source directory available to install from."
                                errors.append(msg)
                                results.append({"plugin": plugin_name, "profile": pname, "action": "install", "ok": False, "error": msg})
                                continue
                            _copy_plugin_to_profile(plugin_name, source_profile_path, source_dir, ppath)
                            res = pc.dashboard_set_agent_plugin_enabled(plugin_name, enabled=True)
                            ok = bool(res.get("ok"))
                            if res.get("restart_required"):
                                restart_required = True
                            if not ok:
                                errors.append(f"{plugin_name} on {pname}: {res.get('error', 'enable failed')}")
                            results.append({"plugin": plugin_name, "profile": pname, "action": "install_and_enable", **res})
                        else:
                            res = pc.dashboard_set_agent_plugin_enabled(plugin_name, enabled=True)
                            ok = bool(res.get("ok"))
                            if res.get("restart_required"):
                                restart_required = True
                            if not ok:
                                errors.append(f"{plugin_name} on {pname}: {res.get('error', 'enable failed')}")
                            results.append({"plugin": plugin_name, "profile": pname, "action": "enable", **res})
                    else:
                        # want_active is False and currently is_installed and is_enabled
                        other_installed = remaining_after_add - {pname}
                        if other_installed and pname != "default":
                            res = pc.dashboard_remove_user_plugin(plugin_name)
                            action = "remove"
                            if res.get("ok"):
                                remaining_after_add.discard(pname)
                                restart_required = True
                        else:
                            res = pc.dashboard_set_agent_plugin_enabled(plugin_name, enabled=False)
                            action = "disable"
                            if res.get("restart_required"):
                                restart_required = True
                        ok = bool(res.get("ok"))
                        if not ok:
                            errors.append(f"{plugin_name} on {pname}: {res.get('error', f'{action} failed')}")
                        results.append({"plugin": plugin_name, "profile": pname, "action": action, **res})
                except Exception as exc:
                    msg = f"{plugin_name} on {pname}: {exc}"
                    logger.exception("Plugin overview apply failed for %s on %s", plugin_name, pname)
                    errors.append(msg)
                    results.append({"plugin": plugin_name, "profile": pname, "action": "error", "ok": False, "error": str(exc)})
                finally:
                    reset_hermes_home_override(tok)

    try:
        from hermes_cli.web_routers.dashboard_ui import _invalidate_plugins_hub_cache

        _invalidate_plugins_hub_cache()
    except Exception:
        pass

    overview = _build_overview_sync()
    return {
        "ok": len(errors) == 0,
        "errors": errors,
        "results": results,
        "restart_required": restart_required,
        "overview": overview,
    }


@router.get("/overview")
async def get_overview():
    return await asyncio.to_thread(_build_overview_sync)


@router.post("/apply")
async def post_apply(body: ApplyChangesRequest):
    changes: List[PluginProfileChange] = []
    if body.changes:
        changes.extend(body.changes)
    elif body.plugin is not None and body.selected_profiles is not None:
        changes.append(PluginProfileChange(plugin=body.plugin, selected_profiles=body.selected_profiles))
    else:
        raise HTTPException(status_code=400, detail="Provide 'changes' or 'plugin' and 'selected_profiles'.")

    return await asyncio.to_thread(_apply_changes_sync, changes)
