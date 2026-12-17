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
  useQuery,
} from '@hermes/plugin-sdk'
import { useMemo, useState } from 'react'

const PLUGIN_ID = 'plugin-overview'
const PAGE_PATH = '/plugin-overview'

interface ProfileInfo {
  name: string
  is_default: boolean
  gateway_running: boolean
}

interface ProfilePluginState {
  installed: boolean
  enabled: boolean
  status: string
}

interface PluginEntry {
  name: string
  key: string
  version: string
  description: string
  source: string
  profiles: Record<string, ProfilePluginState>
  active_profiles: string[]
  installed_profiles: string[]
}

interface OverviewResponse {
  profiles: ProfileInfo[]
  plugins: PluginEntry[]
}

interface PendingConfirm {
  plugin: PluginEntry
  original: string[]
  draft: string[]
  added: string[]
  removed: string[]
}

function sameSelection(a: string[], b: string[]): boolean {
  if (a.length !== b.length) return false
  const sb = new Set(b)
  return a.every((item) => sb.has(item))
}

function formatSummary(selected: string[], allProfiles: ProfileInfo[]): string {
  if (selected.length === 0) return 'No profiles'
  if (allProfiles.length > 0 && selected.length === allProfiles.length) {
    return `All profiles (${selected.length})`
  }
  if (selected.length <= 2) return selected.join(', ')
  return `${selected.slice(0, 2).join(', ')} +${selected.length - 2}`
}

function ProfileMultiSelect({
  plugin,
  profiles,
  disabled,
  onCommitRequest,
}: {
  plugin: PluginEntry
  profiles: ProfileInfo[]
  disabled: boolean
  onCommitRequest: (pending: PendingConfirm) => void
}) {
  const [open, setOpen] = useState(false)
  const [draft, setDraft] = useState<string[]>(plugin.active_profiles)
  const [filterText, setFilterText] = useState('')

  const original = plugin.active_profiles

  const handleOpenChange = (nextOpen: boolean) => {
    if (nextOpen) {
      setDraft([...original])
      setFilterText('')
      setOpen(true)
      return
    }
    setOpen(false)
    if (!sameSelection(draft, original)) {
      const origSet = new Set(original)
      const draftSet = new Set(draft)
      const added = profiles.map((p) => p.name).filter((n) => draftSet.has(n) && !origSet.has(n))
      const removed = profiles.map((p) => p.name).filter((n) => origSet.has(n) && !draftSet.has(n))
      onCommitRequest({
        plugin,
        original: [...original],
        draft: [...draft],
        added,
        removed,
      })
    }
  }

  const toggleProfile = (profileName: string) => {
    setDraft((prev) =>
      prev.includes(profileName)
        ? prev.filter((item) => item !== profileName)
        : [...prev, profileName]
    )
  }

  const visibleProfiles = useMemo(() => {
    const q = filterText.trim().toLowerCase()
    if (!q) return profiles
    return profiles.filter((p) => p.name.toLowerCase().includes(q))
  }, [profiles, filterText])

  const shownSelection = open ? draft : original

  return (
    <Popover open={open} onOpenChange={handleOpenChange}>
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={disabled}
          className={cn(
            'po-select-trigger justify-between gap-2 text-left font-normal',
            open && 'border-(--ui-accent)'
          )}
          aria-label={`Select profiles for ${plugin.name}`}
        >
          <span className="truncate text-xs">
            {formatSummary(shownSelection, profiles)}
          </span>
          <span className="flex items-center gap-1.5 shrink-0">
            <Badge variant="secondary" className="text-[11px] px-1.5 py-0">
              {shownSelection.length}/{profiles.length}
            </Badge>
            <Codicon name={open ? 'chevron-up' : 'chevron-down'} className="text-xs opacity-70" />
          </span>
        </Button>
      </PopoverTrigger>
      <PopoverContent
        align="end"
        sideOffset={6}
        className="w-72 p-0 border border-(--ui-stroke-secondary) bg-(--ui-surface-elevated,var(--card)) shadow-lg"
      >
        <div className="p-2.5 border-b border-(--ui-stroke-secondary) space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-(--ui-text-primary) truncate">
              Profiles for {plugin.name}
            </span>
            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                className="text-[11px] text-(--ui-text-secondary) hover:text-(--ui-text-primary) px-1 py-0.5 rounded"
                onClick={() => setDraft(profiles.map((p) => p.name))}
              >
                All
              </button>
              <span className="text-(--ui-text-quaternary)">·</span>
              <button
                type="button"
                className="text-[11px] text-(--ui-text-secondary) hover:text-(--ui-text-primary) px-1 py-0.5 rounded"
                onClick={() => setDraft([])}
              >
                None
              </button>
            </div>
          </div>
          {profiles.length > 6 && (
            <SearchField
              value={filterText}
              onChange={setFilterText}
              placeholder="Filter profiles…"
              aria-label="Filter profiles"
            />
          )}
        </div>
        <div className="max-h-64 overflow-y-auto p-1.5 space-y-0.5">
          {visibleProfiles.length === 0 ? (
            <div className="px-2 py-3 text-xs text-center text-(--ui-text-secondary)">
              No matching profiles
            </div>
          ) : (
            visibleProfiles.map((profile) => {
              const checked = draft.includes(profile.name)
              const state = plugin.profiles[profile.name]
              const isInstalledOnly = state?.installed && !state?.enabled
              return (
                <label
                  key={profile.name}
                  className={cn(
                    'flex items-center justify-between gap-2 px-2 py-1.5 rounded cursor-pointer select-none text-xs transition-colors',
                    'hover:bg-(--chrome-action-hover)',
                    checked && 'text-(--ui-text-primary)'
                  )}
                >
                  <span className="flex items-center gap-2 min-w-0">
                    <Checkbox
                      checked={checked}
                      onCheckedChange={() => toggleProfile(profile.name)}
                    />
                    <span className="truncate font-medium">{profile.name}</span>
                    {profile.is_default && (
                      <Badge variant="outline" className="text-[10px] px-1 py-0">
                        default
                      </Badge>
                    )}
                  </span>
                  <span className="text-[10px] text-(--ui-text-tertiary) shrink-0">
                    {checked
                      ? state?.installed
                        ? 'active'
                        : 'will install'
                      : isInstalledOnly
                        ? 'disabled'
                        : state?.installed
                          ? 'will remove'
                          : ''}
                  </span>
                </label>
              )
            })
          )}
        </div>
        <div className="px-2.5 py-1.5 border-t border-(--ui-stroke-secondary) text-[11px] text-(--ui-text-tertiary)">
          Click outside to review & apply changes
        </div>
      </PopoverContent>
    </Popover>
  )
}

function PluginOverviewPage({ ctx }: { ctx: any }) {
  const [search, setSearch] = useState('')
  const [profileFilter, setProfileFilter] = useState<string>('all')
  const [pending, setPending] = useState<PendingConfirm | null>(null)
  const [dropdownResetEpoch, setDropdownResetEpoch] = useState<Record<string, number>>({})

  const overviewQuery = useQuery<OverviewResponse>({
    queryKey: [PLUGIN_ID, 'overview'],
    queryFn: () => ctx.rest('/overview'),
    retry: 1,
  })

  const applyMutation = useMutation({
    mutationFn: (payload: { plugin: string; selected_profiles: string[] }) =>
      ctx.rest('/apply', { method: 'POST', body: payload }),
    onSuccess: (data: any) => {
      if (data?.overview) {
        queryClient.setQueryData([PLUGIN_ID, 'overview'], data.overview)
      } else {
        void queryClient.invalidateQueries({ queryKey: [PLUGIN_ID, 'overview'] })
      }
      if (data?.ok) {
        host.notify?.({
          kind: 'info',
          message: data.restart_required
            ? 'Plugin changes applied. Restart affected profile gateways to unload/load tools.'
            : 'Plugin changes applied.',
        })
      } else {
        const errMsg = Array.isArray(data?.errors) && data.errors.length > 0
          ? data.errors.join('; ')
          : 'Some plugin changes failed.'
        host.notify?.({ kind: 'error', message: errMsg })
      }
      setPending(null)
    },
    onError: (err: any) => {
      host.notify?.({
        kind: 'error',
        message: err?.message || 'Failed to apply plugin changes.',
      })
      setPending(null)
    },
  })

  const profiles = overviewQuery.data?.profiles ?? []
  const plugins = overviewQuery.data?.plugins ?? []

  const filteredPlugins = useMemo(() => {
    const q = search.trim().toLowerCase()
    return plugins.filter((p) => {
      if (profileFilter !== 'all') {
        const st = p.profiles[profileFilter]
        if (!st || !st.installed) return false
      }
      if (!q) return true
      return (
        p.name.toLowerCase().includes(q) ||
        p.description.toLowerCase().includes(q) ||
        p.source.toLowerCase().includes(q)
      )
    })
  }, [plugins, search, profileFilter])

  const handleCancelPending = () => {
    if (pending) {
      setDropdownResetEpoch((prev) => ({
        ...prev,
        [pending.plugin.name]: (prev[pending.plugin.name] || 0) + 1,
      }))
    }
    setPending(null)
  }

  const handleApplyPending = () => {
    if (!pending) return
    applyMutation.mutate({
      plugin: pending.plugin.name,
      selected_profiles: pending.draft,
    })
  }

  return (
    <main className="h-full overflow-auto po-page text-sm text-(--ui-text-primary)">
      <style>{`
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
      `}</style>
      <header className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-1 min-w-0">
            <h1 className="text-xl font-semibold tracking-tight">Plugin Overview</h1>
            <p className="text-xs text-(--ui-text-secondary)">
              All plugins installed across your Hermes profiles. Toggle profile assignments on the right.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={overviewQuery.isFetching || applyMutation.isPending}
              onClick={() => void overviewQuery.refetch()}
            >
              {overviewQuery.isFetching ? (
                <GlyphSpinner className="mr-1.5" />
              ) : (
                <Codicon name="refresh" className="mr-1.5" />
              )}
              Refresh
            </Button>
          </div>
        </div>

        <div className="po-toolbar">
          <div className="flex-1 min-w-0">
            <SearchField
              value={search}
              onChange={setSearch}
              placeholder="Search plugins by name or description…"
              aria-label="Search plugins"
            />
          </div>
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
            <Button
              type="button"
              size="sm"
              variant={profileFilter === 'all' ? 'secondary' : 'outline'}
              onClick={() => setProfileFilter('all')}
              className="shrink-0 text-xs"
            >
              All ({plugins.length})
            </Button>
            {profiles.map((prof) => {
              const count = plugins.filter((pl) => pl.profiles[prof.name]?.enabled).length
              return (
                <Button
                  key={prof.name}
                  type="button"
                  size="sm"
                  variant={profileFilter === prof.name ? 'secondary' : 'outline'}
                  onClick={() => setProfileFilter(prof.name)}
                  className="shrink-0 text-xs"
                >
                  {prof.name} ({count})
                </Button>
              )
            })}
          </div>
        </div>
      </header>

      {overviewQuery.isLoading ? (
        <div className="space-y-3">
          {[1, 2, 3, 4, 5].map((i) => (
            <div
              key={i}
              className="rounded-md border border-(--ui-stroke-secondary) p-4 space-y-2"
            >
              <Skeleton className="h-4 w-44" />
              <Skeleton className="h-3 w-full max-w-xl" />
            </div>
          ))}
        </div>
      ) : overviewQuery.isError ? (
        <ErrorState
          title="Could not load plugins"
          description={(overviewQuery.error as any)?.message || 'Failed to query plugin overview backend.'}
          onRetry={() => void overviewQuery.refetch()}
        />
      ) : filteredPlugins.length === 0 ? (
        <EmptyState
          title="No plugins found"
          description={search ? 'Try clearing your search filter.' : 'No non-bundled plugins are installed in any profile.'}
        />
      ) : (
        <div className="divide-y divide-(--ui-stroke-secondary) rounded-md border border-(--ui-stroke-secondary)">
          {filteredPlugins.map((plugin) => (
            <div key={plugin.name} className="po-row">
              <div className="po-row-main space-y-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-semibold text-sm text-(--ui-text-primary)">
                    {plugin.name}
                  </span>
                  {plugin.version && (
                    <Badge variant="outline" className="text-[11px] px-1.5 py-0 font-mono">
                      v{plugin.version}
                    </Badge>
                  )}
                  <Badge variant="secondary" className="text-[11px] px-1.5 py-0">
                    {plugin.source}
                  </Badge>
                </div>
                <p className="text-xs leading-relaxed text-(--ui-text-secondary)">
                  {plugin.description || 'No description provided.'}
                </p>
                {plugin.active_profiles.length > 0 && (
                  <div className="flex flex-wrap gap-1 pt-0.5">
                    {plugin.active_profiles.map((pname) => (
                      <Badge
                        key={pname}
                        variant="outline"
                        className="text-[10px] px-1.5 py-0 text-(--ui-text-secondary)"
                      >
                        {pname}
                      </Badge>
                    ))}
                  </div>
                )}
              </div>

              <div className="po-row-action">
                <ProfileMultiSelect
                  key={`${plugin.name}:${dropdownResetEpoch[plugin.name] || 0}:${plugin.active_profiles.join(',')}`}
                  plugin={plugin}
                  profiles={profiles}
                  disabled={applyMutation.isPending}
                  onCommitRequest={setPending}
                />
              </div>
            </div>
          ))}
        </div>
      )}

      <ConfirmDialog
        open={!!pending}
        onOpenChange={(isOpen) => {
          if (!isOpen && !applyMutation.isPending) {
            handleCancelPending()
          }
        }}
        title={pending ? `Apply changes to ${pending.plugin.name}?` : 'Apply changes?'}
        description={
          pending
            ? [
                pending.added.length > 0
                  ? `Install / enable on: ${pending.added.join(', ')}.`
                  : null,
                pending.removed.length > 0
                  ? `Disable / remove from: ${pending.removed.join(', ')}.`
                  : null,
              ]
                .filter(Boolean)
                .join(' ')
            : ''
        }
        confirmLabel={applyMutation.isPending ? 'Applying…' : 'Apply'}
        cancelLabel="Cancel"
        onConfirm={handleApplyPending}
      />
    </main>
  )
}

export default {
  id: PLUGIN_ID,
  name: 'Plugin Overview',
  register(ctx: any) {
    const routesArea = ROUTES_AREA ?? 'routes'
    const navArea = SIDEBAR_NAV_AREA ?? 'sidebar.nav'
    const paletteArea = PALETTE_AREA ?? 'palette'

    const contribs = [
      {
        id: 'page',
        area: routesArea,
        data: { path: PAGE_PATH },
        render: () => <PluginOverviewPage ctx={ctx} />,
      },
      {
        id: 'nav',
        area: navArea,
        data: { path: PAGE_PATH, label: 'Plugin Overview', codicon: 'extensions' },
      },
      {
        id: 'open-palette',
        area: paletteArea,
        data: {
          id: `${PLUGIN_ID}.open`,
          label: 'Open Plugin Overview',
          keywords: ['plugins', 'profiles', 'overview', 'extensions', 'enable', 'disable'],
          run: () => host.navigate(PAGE_PATH),
        },
      },
    ]

    if (typeof ctx.registerMany === 'function') {
      ctx.registerMany(contribs)
    } else {
      for (const c of contribs) ctx.register(c)
    }
  },
}
