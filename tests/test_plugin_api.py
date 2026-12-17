"""Unit tests for plugin-overview backend API logic."""

from __future__ import annotations

import json
import sys
import tempfile
import unittest
from pathlib import Path
from types import SimpleNamespace
from unittest import mock

_DASHBOARD_DIR = Path(__file__).resolve().parent.parent / "dashboard"
if str(_DASHBOARD_DIR) not in sys.path:
    sys.path.insert(0, str(_DASHBOARD_DIR))

import plugin_api  # noqa: E402


class PluginOverviewApiTests(unittest.TestCase):
    def test_build_overview_aggregates_profiles_and_plugins(self):
        profiles = [
            SimpleNamespace(name="default", path="/tmp/p_default", is_default=True, gateway_running=True),
            SimpleNamespace(name="researcher", path="/tmp/p_researcher", is_default=False, gateway_running=False),
        ]

        def fake_discover(path: Path):
            if str(path) == "/tmp/p_default":
                return {
                    "alpha": {
                        "name": "alpha",
                        "key": "alpha",
                        "version": "1.0.0",
                        "description": "Alpha plugin",
                        "source": "user",
                        "dir_path": "/tmp/p_default/plugins/alpha",
                        "status": "enabled",
                        "installed": True,
                        "enabled": True,
                    }
                }
            return {
                "beta": {
                    "name": "beta",
                    "key": "beta",
                    "version": "2.0.0",
                    "description": "Beta plugin",
                    "source": "git",
                    "dir_path": "/tmp/p_researcher/plugins/beta",
                    "status": "disabled",
                    "installed": True,
                    "enabled": False,
                }
            }

        with (
            mock.patch.object(plugin_api, "_list_all_profiles", return_value=profiles),
            mock.patch.object(plugin_api, "_discover_profile_plugins", side_effect=fake_discover),
        ):
            overview = plugin_api._build_overview_sync()

        self.assertEqual([p["name"] for p in overview["profiles"]], ["default", "researcher"])
        by_name = {p["name"]: p for p in overview["plugins"]}
        self.assertEqual(set(by_name.keys()), {"alpha", "beta"})
        self.assertEqual(by_name["alpha"]["active_profiles"], ["default"])
        self.assertEqual(by_name["alpha"]["profiles"]["researcher"]["status"], "not_installed")
        self.assertEqual(by_name["beta"]["active_profiles"], [])
        self.assertEqual(by_name["beta"]["profiles"]["researcher"]["status"], "disabled")

    def test_copy_plugin_to_profile_copies_tree_and_metadata(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            src_profile = root / "default"
            dst_profile = root / "researcher"
            src_plugin = src_profile / "plugins" / "demo-plugin"
            src_plugin.mkdir(parents=True)
            (src_plugin / "plugin.yaml").write_text("name: demo-plugin\nversion: 1.0.0\n", encoding="utf-8")
            (src_plugin / "__init__.py").write_text("def register(ctx):\n    pass\n", encoding="utf-8")
            (src_profile / "plugins" / ".install-metadata.json").write_text(
                json.dumps({"demo-plugin": {"source": "https://example.com/demo"}}),
                encoding="utf-8",
            )

            plugin_api._copy_plugin_to_profile("demo-plugin", src_profile, src_plugin, dst_profile)

            copied = dst_profile / "plugins" / "demo-plugin"
            self.assertTrue((copied / "plugin.yaml").is_file())
            self.assertTrue((copied / "__init__.py").is_file())
            meta = json.loads((dst_profile / "plugins" / ".install-metadata.json").read_text(encoding="utf-8"))
            self.assertEqual(meta["demo-plugin"]["source"], "https://example.com/demo")

    def test_apply_changes_installs_enables_and_disables_or_removes(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            p_def = root / "default"
            p_res = root / "researcher"
            src_dir = p_def / "plugins" / "alpha"
            src_dir.mkdir(parents=True)
            (src_dir / "plugin.yaml").write_text("name: alpha\nversion: 1.0.0\n", encoding="utf-8")

            profiles = [
                SimpleNamespace(name="default", path=str(p_def), is_default=True, gateway_running=True),
                SimpleNamespace(name="researcher", path=str(p_res), is_default=False, gateway_running=False),
            ]

            state_by_path = {
                str(p_def): {
                    "alpha": {
                        "name": "alpha",
                        "key": "alpha",
                        "version": "1.0.0",
                        "description": "Alpha",
                        "source": "user",
                        "dir_path": str(src_dir),
                        "status": "enabled",
                        "installed": True,
                        "enabled": True,
                    }
                },
                str(p_res): {},
            }

            calls = []

            def fake_enable(name, *, enabled):
                calls.append(("enable", name, enabled))
                return {"ok": True, "restart_required": True}

            def fake_remove(name):
                calls.append(("remove", name))
                return {"ok": True}

            with (
                mock.patch.object(plugin_api, "_list_all_profiles", return_value=profiles),
                mock.patch.object(plugin_api, "_discover_profile_plugins", side_effect=lambda p: state_by_path[str(p)]),
                mock.patch("hermes_cli.plugins_cmd.dashboard_set_agent_plugin_enabled", side_effect=fake_enable),
                mock.patch("hermes_cli.plugins_cmd.dashboard_remove_user_plugin", side_effect=fake_remove),
            ):
                res = plugin_api._apply_changes_sync(
                    [plugin_api.PluginProfileChange(plugin="alpha", selected_profiles=["researcher"])]
                )

            self.assertTrue(res["ok"])
            self.assertTrue(res["restart_required"])
            self.assertIn(("enable", "alpha", False), calls)  # default is disabled, not deleted
            self.assertIn(("enable", "alpha", True), calls)   # researcher installed & enabled
            self.assertTrue((p_res / "plugins" / "alpha" / "plugin.yaml").is_file())


if __name__ == "__main__":
    unittest.main()
