import { Button } from "@goodwork/ui/components/button";
import { Input } from "@goodwork/ui/components/input";
import { Notice } from "@goodwork/ui/components/notice";
import { Progress } from "@goodwork/ui/components/progress";
import { Row } from "@goodwork/ui/components/row";
import { Stack } from "@goodwork/ui/components/stack";
import { Text } from "@goodwork/ui/components/text";
import { useEffect, useState } from "react";
import { Cloud, CloudOff, RefreshCw } from "lucide-react";

import {
  defaultSyncUrl,
  getSyncStatus,
  kick,
  loadSyncConfig,
  saveSyncConfig,
  subscribeSyncStatus,
  type SyncConfig,
} from "../sync";

/**
 * Multi-device sync section for the Settings panel. Self-contained: reads
 * and writes its own config in localStorage, so it needs no props from
 * the app shell.
 */
export function SyncPanel() {
  const [config, setConfig] = useState<SyncConfig>(() => loadSyncConfig());
  const [tokenDraft, setTokenDraft] = useState<string>(() => loadSyncConfig().token);
  const [urlDraft, setUrlDraft] = useState<string>(() => loadSyncConfig().url);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<{ tone: "success" | "error"; message: string } | null>(null);
  const [syncing, setSyncing] = useState(false);
  const [status, setStatusState] = useState(getSyncStatus());

  useEffect(
    () =>
      subscribeSyncStatus(() => {
        setStatusState(getSyncStatus());
      }),
    []
  );

  function handleSave(enable: boolean) {
    setSaving(true);
    setNotice(null);
    try {
      const next: SyncConfig = {
        enabled: enable,
        url: urlDraft.trim().replace(/\/+$/, "") || defaultSyncUrl(),
        token: tokenDraft.trim(),
      };
      if (enable && next.token === "") {
        setNotice({ tone: "error", message: "Enter the shop's sync token first." });
        return;
      }
      saveSyncConfig(next);
      setConfig(next);
      setNotice({
        tone: "success",
        message: enable
          ? "Sync enabled — this register now shares its journal with the shop's sync server."
          : "Sync disabled. This device keeps its own data; nothing was deleted.",
      });
    } finally {
      setSaving(false);
    }
  }

  async function handleSyncNow() {
    setSyncing(true);
    try {
      await kick();
      const current = getSyncStatus();
      if (current.lastError !== null) {
        setNotice({ tone: "error", message: current.lastError });
      } else {
        setNotice({ tone: "success", message: "Synced." });
      }
    } finally {
      setSyncing(false);
    }
  }

  const connected = config.enabled && status.live;

  return (
    <Stack
      as="section"
      gap={4}
      pad={4}
      aria-label="Multi-device sync"
      className="border-border-muted bg-muted/40 rounded-xl border"
    >
      <Row justify="between" align="center" gap={3}>
        <Row gap={2} align="center">
          {connected ? (
            <Cloud className="text-muted-foreground size-4" aria-hidden="true" />
          ) : (
            <CloudOff className="text-muted-foreground size-4" aria-hidden="true" />
          )}
          <Text as="h3" size="base" weight="semibold">
            Multi-device sync
          </Text>
        </Row>
        {config.enabled ? (
          <Progress kind="badge" variant={status.live ? "default" : "secondary"} size="sm">
            {status.live ? "Live" : "Offline"}
          </Progress>
        ) : null}
      </Row>
      <Text size="xs" tone="muted">
        Share this register's journal with a sync server you deploy yourself
        (Cloudflare Workers + Durable Objects). Your data still lives in this
        browser — the server only holds the same journal so other devices can
        fold it. No accounts, no Cideworks server.
      </Text>

      <Stack gap={3}>
        <Row justify="between" align="center" gap={3} className="border-border-muted bg-card/60 rounded-lg border p-3">
          <Stack gap={0}>
            <Text as="span" size="sm" weight="medium">
              Enable multi-device sync
            </Text>
            <Text as="span" size="xs" tone="muted">
              Uses this site's sync server by default when the app is served
              from one.
            </Text>
          </Stack>
          <Input
            kind="toggle"
            checked={config.enabled}
            disabled={saving}
            aria-label="Enable multi-device sync"
            onCheckedChange={(checked) => handleSave(checked === true)}
          />
        </Row>

        <Row gap={2} align="end" wrap>
          <Stack gap={1} className="min-w-56 grow">
            <Text as="span" size="xs" weight="medium">
              Server URL
            </Text>
            <Input
              kind="text"
              placeholder={defaultSyncUrl()}
              value={urlDraft}
              onChange={(event) => setUrlDraft(event.target.value)}
              aria-label="Sync server URL"
            />
          </Stack>
          <Stack gap={1} className="min-w-44 grow">
            <Text as="span" size="xs" weight="medium">
              Sync token
            </Text>
            <Input
              kind="text"
              type="password"
              placeholder="From the kit deployment"
              value={tokenDraft}
              onChange={(event) => setTokenDraft(event.target.value)}
              aria-label="Sync token"
            />
          </Stack>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={saving}
            onClick={() => handleSave(config.enabled)}
          >
            Save
          </Button>
        </Row>

        {config.enabled ? (
          <Row justify="between" align="center" gap={3} wrap>
            <Text size="xs" tone="muted">
              {status.lastSyncAt
                ? `Last synced ${new Date(status.lastSyncAt).toLocaleTimeString()}`
                : "Not synced yet"}
              {status.lastError !== null ? ` · ${status.lastError}` : ""}
            </Text>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={syncing}
              icon={<RefreshCw className="size-4" />}
              onClick={() => {
                void handleSyncNow();
              }}
            >
              {syncing ? "Syncing…" : "Sync now"}
            </Button>
          </Row>
        ) : null}
      </Stack>

      {notice ? (
        <Notice tone={notice.tone} layout="inline">
          {notice.message}
        </Notice>
      ) : null}
    </Stack>
  );
}
