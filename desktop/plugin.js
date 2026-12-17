// src/plugin.tsx
import {
  Badge,
  Button,
  Checkbox,
  Codicon,
  ConfirmDialog,
  EmptyState,
  ErrorState,
  GlyphSpinner,
  PALETTE_AREA,
  Popover,
  PopoverContent,
  PopoverTrigger,
  ROUTES_AREA,
  SearchField,
  SIDEBAR_NAV_AREA,
  Skeleton,
  cn,
  host,
  queryClient,
  useMutation,
  useQuery
} from "@hermes/plugin-sdk";
import { useMemo, useState } from "react";
import { jsx, jsxs } from "react/jsx-runtime";
var PLUGIN_ID = "plugin-overview";
var PAGE_PATH = "/plugin-overview";
function sameSelection(a, b) {
  if (a.length !== b.length) return false;
  const sb = new Set(b);
  return a.every((item) => sb.has(item));
}
function formatSummary(selected, allProfiles) {
  if (selected.length === 0) return "No profiles";
  if (allProfiles.length > 0 && selected.length === allProfiles.length) {
    return `All profiles (${selected.length})`;
  }
  if (selected.length <= 2) return selected.join(", ");
  return `${selected.slice(0, 2).join(", ")} +${selected.length - 2}`;
}
function ProfileMultiSelect({
  plugin,
  profiles,
  disabled,
  onCommitRequest
}) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState(plugin.active_profiles);
  const [filterText, setFilterText] = useState("");
  const original = plugin.active_profiles;
  const handleOpenChange = (nextOpen) => {
    if (nextOpen) {
      setDraft([...original]);
      setFilterText("");
      setOpen(true);
      return;
    }
    setOpen(false);
    if (!sameSelection(draft, original)) {
      const origSet = new Set(original);
      const draftSet = new Set(draft);
      const added = profiles.map((p) => p.name).filter((n) => draftSet.has(n) && !origSet.has(n));
      const removed = profiles.map((p) => p.name).filter((n) => origSet.has(n) && !draftSet.has(n));
      onCommitRequest({
        plugin,
        original: [...original],
        draft: [...draft],
        added,
        removed
      });
    }
  };
  const toggleProfile = (profileName) => {
    setDraft(
      (prev) => prev.includes(profileName) ? prev.filter((item) => item !== profileName) : [...prev, profileName]
    );
  };
  const visibleProfiles = useMemo(() => {
    const q = filterText.trim().toLowerCase();
    if (!q) return profiles;
    return profiles.filter((p) => p.name.toLowerCase().includes(q));
  }, [profiles, filterText]);
  const shownSelection = open ? draft : original;
  return /* @__PURE__ */ jsxs(Popover, { open, onOpenChange: handleOpenChange, children: [
    /* @__PURE__ */ jsx(PopoverTrigger, { asChild: true, children: /* @__PURE__ */ jsxs(
      Button,
      {
        type: "button",
        variant: "outline",
        size: "sm",
        disabled,
        className: cn(
          "po-select-trigger justify-between gap-2 text-left font-normal",
          open && "border-(--ui-accent)"
        ),
        "aria-label": `Select profiles for ${plugin.name}`,
        children: [
          /* @__PURE__ */ jsx("span", { className: "truncate text-xs", children: formatSummary(shownSelection, profiles) }),
          /* @__PURE__ */ jsxs("span", { className: "flex items-center gap-1.5 shrink-0", children: [
            /* @__PURE__ */ jsxs(Badge, { variant: "secondary", className: "text-[11px] px-1.5 py-0", children: [
              shownSelection.length,
              "/",
              profiles.length
            ] }),
            /* @__PURE__ */ jsx(Codicon, { name: open ? "chevron-up" : "chevron-down", className: "text-xs opacity-70" })
          ] })
        ]
      }
    ) }),
    /* @__PURE__ */ jsxs(
      PopoverContent,
      {
        align: "end",
        sideOffset: 6,
        className: "w-72 p-0 border border-(--ui-stroke-secondary) bg-(--ui-surface-elevated,var(--card)) shadow-lg",
        children: [
          /* @__PURE__ */ jsxs("div", { className: "p-2.5 border-b border-(--ui-stroke-secondary) space-y-2", children: [
            /* @__PURE__ */ jsxs("div", { className: "flex items-center justify-between gap-2", children: [
              /* @__PURE__ */ jsxs("span", { className: "text-xs font-medium text-(--ui-text-primary) truncate", children: [
                "Profiles for ",
                plugin.name
              ] }),
              /* @__PURE__ */ jsxs("div", { className: "flex items-center gap-1 shrink-0", children: [
                /* @__PURE__ */ jsx(
                  "button",
                  {
                    type: "button",
                    className: "text-[11px] text-(--ui-text-secondary) hover:text-(--ui-text-primary) px-1 py-0.5 rounded",
                    onClick: () => setDraft(profiles.map((p) => p.name)),
                    children: "All"
                  }
                ),
                /* @__PURE__ */ jsx("span", { className: "text-(--ui-text-quaternary)", children: "\xB7" }),
                /* @__PURE__ */ jsx(
                  "button",
                  {
                    type: "button",
                    className: "text-[11px] text-(--ui-text-secondary) hover:text-(--ui-text-primary) px-1 py-0.5 rounded",
                    onClick: () => setDraft([]),
                    children: "None"
                  }
                )
              ] })
            ] }),
            profiles.length > 6 && /* @__PURE__ */ jsx(
              SearchField,
              {
                value: filterText,
                onChange: setFilterText,
                placeholder: "Filter profiles\u2026",
                "aria-label": "Filter profiles"
              }
            )
          ] }),
          /* @__PURE__ */ jsx("div", { className: "max-h-64 overflow-y-auto p-1.5 space-y-0.5", children: visibleProfiles.length === 0 ? /* @__PURE__ */ jsx("div", { className: "px-2 py-3 text-xs text-center text-(--ui-text-secondary)", children: "No matching profiles" }) : visibleProfiles.map((profile) => {
            const checked = draft.includes(profile.name);
            const state = plugin.profiles[profile.name];
            const isInstalledOnly = state?.installed && !state?.enabled;
            return /* @__PURE__ */ jsxs(
              "label",
              {
                className: cn(
                  "flex items-center justify-between gap-2 px-2 py-1.5 rounded cursor-pointer select-none text-xs transition-colors",
                  "hover:bg-(--chrome-action-hover)",
                  checked && "text-(--ui-text-primary)"
                ),
                children: [
                  /* @__PURE__ */ jsxs("span", { className: "flex items-center gap-2 min-w-0", children: [
                    /* @__PURE__ */ jsx(
                      Checkbox,
                      {
                        checked,
                        onCheckedChange: () => toggleProfile(profile.name)
                      }
                    ),
                    /* @__PURE__ */ jsx("span", { className: "truncate font-medium", children: profile.name }),
                    profile.is_default && /* @__PURE__ */ jsx(Badge, { variant: "outline", className: "text-[10px] px-1 py-0", children: "default" })
                  ] }),
                  /* @__PURE__ */ jsx("span", { className: "text-[10px] text-(--ui-text-tertiary) shrink-0", children: checked ? state?.installed ? "active" : "will install" : isInstalledOnly ? "disabled" : state?.installed ? "will remove" : "" })
                ]
              },
              profile.name
            );
          }) }),
          /* @__PURE__ */ jsx("div", { className: "px-2.5 py-1.5 border-t border-(--ui-stroke-secondary) text-[11px] text-(--ui-text-tertiary)", children: "Click outside to review & apply changes" })
        ]
      }
    )
  ] });
}
function PluginOverviewPage({ ctx }) {
  const [search, setSearch] = useState("");
  const [profileFilter, setProfileFilter] = useState("all");
  const [pending, setPending] = useState(null);
  const [dropdownResetEpoch, setDropdownResetEpoch] = useState({});
  const overviewQuery = useQuery({
    queryKey: [PLUGIN_ID, "overview"],
    queryFn: () => ctx.rest("/overview"),
    retry: 1
  });
  const applyMutation = useMutation({
    mutationFn: (payload) => ctx.rest("/apply", { method: "POST", body: payload }),
    onSuccess: (data) => {
      if (data?.overview) {
        queryClient.setQueryData([PLUGIN_ID, "overview"], data.overview);
      } else {
        void queryClient.invalidateQueries({ queryKey: [PLUGIN_ID, "overview"] });
      }
      if (data?.ok) {
        host.notify?.({
          kind: "info",
          message: data.restart_required ? "Plugin changes applied. Restart affected profile gateways to unload/load tools." : "Plugin changes applied."
        });
      } else {
        const errMsg = Array.isArray(data?.errors) && data.errors.length > 0 ? data.errors.join("; ") : "Some plugin changes failed.";
        host.notify?.({ kind: "error", message: errMsg });
      }
      setPending(null);
    },
    onError: (err) => {
      host.notify?.({
        kind: "error",
        message: err?.message || "Failed to apply plugin changes."
      });
      setPending(null);
    }
  });
  const profiles = overviewQuery.data?.profiles ?? [];
  const plugins = overviewQuery.data?.plugins ?? [];
  const filteredPlugins = useMemo(() => {
    const q = search.trim().toLowerCase();
    return plugins.filter((p) => {
      if (profileFilter !== "all") {
        const st = p.profiles[profileFilter];
        if (!st || !st.installed) return false;
      }
      if (!q) return true;
      return p.name.toLowerCase().includes(q) || p.description.toLowerCase().includes(q) || p.source.toLowerCase().includes(q);
    });
  }, [plugins, search, profileFilter]);
  const handleCancelPending = () => {
    if (pending) {
      setDropdownResetEpoch((prev) => ({
        ...prev,
        [pending.plugin.name]: (prev[pending.plugin.name] || 0) + 1
      }));
    }
    setPending(null);
  };
  const handleApplyPending = () => {
    if (!pending) return;
    applyMutation.mutate({
      plugin: pending.plugin.name,
      selected_profiles: pending.draft
    });
  };
  return /* @__PURE__ */ jsxs("main", { className: "h-full overflow-auto po-page text-sm text-(--ui-text-primary)", children: [
    /* @__PURE__ */ jsx("style", { children: `
        .po-page {
          padding: 16px;
          display: flex;
          flex-direction: column;
          gap: 20px;
        }
        .po-toolbar {
          display: flex;
          flex-direction: column;
          gap: 10px;
        }
        .po-row {
          display: flex;
          flex-direction: column;
          gap: 12px;
          padding: 16px;
        }
        .po-row-main {
          flex: 1 1 auto;
          min-width: 0;
        }
        .po-row-action {
          flex: 0 0 auto;
          width: 100%;
        }
        .po-select-trigger {
          width: 100%;
        }
        @media (min-width: 640px) {
          .po-page {
            padding: 24px;
          }
          .po-toolbar {
            flex-direction: row;
            align-items: center;
          }
          .po-row {
            flex-direction: row;
            align-items: center;
            justify-content: space-between;
            gap: 16px;
          }
          .po-row-action {
            width: 240px;
          }
          .po-select-trigger {
            width: 240px;
          }
        }
      ` }),
    /* @__PURE__ */ jsxs("header", { className: "space-y-3", children: [
      /* @__PURE__ */ jsxs("div", { className: "flex flex-wrap items-center justify-between gap-3", children: [
        /* @__PURE__ */ jsxs("div", { className: "space-y-1 min-w-0", children: [
          /* @__PURE__ */ jsx("h1", { className: "text-xl font-semibold tracking-tight", children: "Plugin Overview" }),
          /* @__PURE__ */ jsx("p", { className: "text-xs text-(--ui-text-secondary)", children: "All plugins installed across your Hermes profiles. Toggle profile assignments on the right." })
        ] }),
        /* @__PURE__ */ jsx("div", { className: "flex items-center gap-2", children: /* @__PURE__ */ jsxs(
          Button,
          {
            type: "button",
            variant: "outline",
            size: "sm",
            disabled: overviewQuery.isFetching || applyMutation.isPending,
            onClick: () => void overviewQuery.refetch(),
            children: [
              overviewQuery.isFetching ? /* @__PURE__ */ jsx(GlyphSpinner, { className: "mr-1.5" }) : /* @__PURE__ */ jsx(Codicon, { name: "refresh", className: "mr-1.5" }),
              "Refresh"
            ]
          }
        ) })
      ] }),
      /* @__PURE__ */ jsxs("div", { className: "po-toolbar", children: [
        /* @__PURE__ */ jsx("div", { className: "flex-1 min-w-0", children: /* @__PURE__ */ jsx(
          SearchField,
          {
            value: search,
            onChange: setSearch,
            placeholder: "Search plugins by name or description\u2026",
            "aria-label": "Search plugins"
          }
        ) }),
        /* @__PURE__ */ jsxs("div", { className: "flex items-center gap-1.5 overflow-x-auto pb-1", children: [
          /* @__PURE__ */ jsxs(
            Button,
            {
              type: "button",
              size: "sm",
              variant: profileFilter === "all" ? "secondary" : "outline",
              onClick: () => setProfileFilter("all"),
              className: "shrink-0 text-xs",
              children: [
                "All (",
                plugins.length,
                ")"
              ]
            }
          ),
          profiles.map((prof) => {
            const count = plugins.filter((pl) => pl.profiles[prof.name]?.enabled).length;
            return /* @__PURE__ */ jsxs(
              Button,
              {
                type: "button",
                size: "sm",
                variant: profileFilter === prof.name ? "secondary" : "outline",
                onClick: () => setProfileFilter(prof.name),
                className: "shrink-0 text-xs",
                children: [
                  prof.name,
                  " (",
                  count,
                  ")"
                ]
              },
              prof.name
            );
          })
        ] })
      ] })
    ] }),
    overviewQuery.isLoading ? /* @__PURE__ */ jsx("div", { className: "space-y-3", children: [1, 2, 3, 4, 5].map((i) => /* @__PURE__ */ jsxs(
      "div",
      {
        className: "rounded-md border border-(--ui-stroke-secondary) p-4 space-y-2",
        children: [
          /* @__PURE__ */ jsx(Skeleton, { className: "h-4 w-44" }),
          /* @__PURE__ */ jsx(Skeleton, { className: "h-3 w-full max-w-xl" })
        ]
      },
      i
    )) }) : overviewQuery.isError ? /* @__PURE__ */ jsx(
      ErrorState,
      {
        title: "Could not load plugins",
        description: overviewQuery.error?.message || "Failed to query plugin overview backend.",
        onRetry: () => void overviewQuery.refetch()
      }
    ) : filteredPlugins.length === 0 ? /* @__PURE__ */ jsx(
      EmptyState,
      {
        title: "No plugins found",
        description: search ? "Try clearing your search filter." : "No non-bundled plugins are installed in any profile."
      }
    ) : /* @__PURE__ */ jsx("div", { className: "divide-y divide-(--ui-stroke-secondary) rounded-md border border-(--ui-stroke-secondary)", children: filteredPlugins.map((plugin) => /* @__PURE__ */ jsxs("div", { className: "po-row", children: [
      /* @__PURE__ */ jsxs("div", { className: "po-row-main space-y-1.5", children: [
        /* @__PURE__ */ jsxs("div", { className: "flex flex-wrap items-center gap-2", children: [
          /* @__PURE__ */ jsx("span", { className: "font-semibold text-sm text-(--ui-text-primary)", children: plugin.name }),
          plugin.version && /* @__PURE__ */ jsxs(Badge, { variant: "outline", className: "text-[11px] px-1.5 py-0 font-mono", children: [
            "v",
            plugin.version
          ] }),
          /* @__PURE__ */ jsx(Badge, { variant: "secondary", className: "text-[11px] px-1.5 py-0", children: plugin.source })
        ] }),
        /* @__PURE__ */ jsx("p", { className: "text-xs leading-relaxed text-(--ui-text-secondary)", children: plugin.description || "No description provided." }),
        plugin.active_profiles.length > 0 && /* @__PURE__ */ jsx("div", { className: "flex flex-wrap gap-1 pt-0.5", children: plugin.active_profiles.map((pname) => /* @__PURE__ */ jsx(
          Badge,
          {
            variant: "outline",
            className: "text-[10px] px-1.5 py-0 text-(--ui-text-secondary)",
            children: pname
          },
          pname
        )) })
      ] }),
      /* @__PURE__ */ jsx("div", { className: "po-row-action", children: /* @__PURE__ */ jsx(
        ProfileMultiSelect,
        {
          plugin,
          profiles,
          disabled: applyMutation.isPending,
          onCommitRequest: setPending
        },
        `${plugin.name}:${dropdownResetEpoch[plugin.name] || 0}:${plugin.active_profiles.join(",")}`
      ) })
    ] }, plugin.name)) }),
    /* @__PURE__ */ jsx(
      ConfirmDialog,
      {
        open: !!pending,
        onOpenChange: (isOpen) => {
          if (!isOpen && !applyMutation.isPending) {
            handleCancelPending();
          }
        },
        title: pending ? `Apply changes to ${pending.plugin.name}?` : "Apply changes?",
        description: pending ? [
          pending.added.length > 0 ? `Install / enable on: ${pending.added.join(", ")}.` : null,
          pending.removed.length > 0 ? `Disable / remove from: ${pending.removed.join(", ")}.` : null
        ].filter(Boolean).join(" ") : "",
        confirmLabel: applyMutation.isPending ? "Applying\u2026" : "Apply",
        cancelLabel: "Cancel",
        onConfirm: handleApplyPending
      }
    )
  ] });
}
var plugin_default = {
  id: PLUGIN_ID,
  name: "Plugin Overview",
  register(ctx) {
    const routesArea = ROUTES_AREA ?? "routes";
    const navArea = SIDEBAR_NAV_AREA ?? "sidebar.nav";
    const paletteArea = PALETTE_AREA ?? "palette";
    const contribs = [
      {
        id: "page",
        area: routesArea,
        data: { path: PAGE_PATH },
        render: () => /* @__PURE__ */ jsx(PluginOverviewPage, { ctx })
      },
      {
        id: "nav",
        area: navArea,
        data: { path: PAGE_PATH, label: "Plugin Overview", codicon: "extensions" }
      },
      {
        id: "open-palette",
        area: paletteArea,
        data: {
          id: `${PLUGIN_ID}.open`,
          label: "Open Plugin Overview",
          keywords: ["plugins", "profiles", "overview", "extensions", "enable", "disable"],
          run: () => host.navigate(PAGE_PATH)
        }
      }
    ];
    if (typeof ctx.registerMany === "function") {
      ctx.registerMany(contribs);
    } else {
      for (const c of contribs) ctx.register(c);
    }
  }
};
export {
  plugin_default as default
};
