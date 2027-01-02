import { Button } from "@goodwork/ui/components/button";
import { Overlay } from "@goodwork/ui/components/overlay";
import { Form, FormActions } from "@goodwork/ui/components/form";
import { Input } from "@goodwork/ui/components/input";
import { Notice } from "@goodwork/ui/components/notice";
import { Progress } from "@goodwork/ui/components/progress";
import { Row } from "@goodwork/ui/components/row";
import { Stack } from "@goodwork/ui/components/stack";
import { Text } from "@goodwork/ui/components/text";
import { useEffect, useState } from "react";
import { Cloud, CloudOff, Download, RefreshCw } from "lucide-react";

import { exportBackupFile } from "../backup";
import { SaveCancelledError } from "../file-save";
import {
  defaultSyncUrl,
  getSyncStatus,
  kick,
  loadSyncConfig,
  replaceLocalWithServer,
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
  // Shown when the user turns sync on: back up first, then merge or
  // replace. Config only saves once a choice is made.
  const [enableDialogOpen, setEnableDialogOpen] = useState(false);
  const [working, setWorking] = useState(false);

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

  async function handleDownloadBackup(): Promise<void> {
    try {
      const { filename } = await exportBackupFile();
      setNotice({ tone: "success", message: `Backup saved to ${filename}.` });
    } catch (error) {
      if (error instanceof SaveCancelledError) return;
      setNotice({
        tone: "error",
        message: error instanceof Error ? error.message : "Backup failed.",
      });
    }
  }

  async function handleEnable(mode: "merge" | "replace"): Promise<void> {
    setWorking(true);
    setNotice(null);
    try {
      const next: SyncConfig = {
        enabled: true,
        url: urlDraft.trim().replace(/\/+$/, "") || defaultSyncUrl(),
        token: tokenDraft.trim(),
      };
      if (next.token === "") {
        setNotice({ tone: "error", message: "Enter the shop's sync token first." });
        setEnableDialogOpen(false);
        return;
      }
      saveSyncConfig(next);
      setConfig(next);
      if (mode === "replace") {
        await replaceLocalWithServer();
      } else {
        await kick();
      }
      setEnableDialogOpen(false);
      const current = getSyncStatus();
      if (current.lastError !== null) {
        setNotice({ tone: "error", message: current.lastError });
      } else {
        setNotice({
          tone: "success",
          message:
            mode === "replace"
              ? "Sync on — this device now matches the server's journal."
              : "Sync on — journals merged with the server. Other devices follow automatically.",
        });
      }
    } catch (error) {
      setNotice({
        tone: "error",
        message: error instanceof Error ? error.message : "Could not enable sync.",
      });
    } finally {
      setWorking(false);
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
            disabled={saving || working}
            aria-label="Enable multi-device sync"
            onCheckedChange={(checked) => {
              if (checked === true) {
                setEnableDialogOpen(true);
              } else {
                handleSave(false);
              }
            }}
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

      <Overlay
        mode="dialog"
        open={enableDialogOpen}
        onOpenChange={(open) => {
          if (!open && !working) setEnableDialogOpen(false);
        }}
        title="Turn on multi-device sync?"
        description="Your data stays in this browser — the server only ever receives a copy of the journal so other devices can fold it. Choose how this device starts:"
        body={
          <Stack gap={3}>
            <Row
              gap={2}
              align="start"
              className="border-border-muted bg-raised rounded-lg border p-3"
            >
              <Stack gap={1} className="grow">
                <Text as="span" size="sm" weight="medium">
                  Merge (recommended)
                </Text>
                <Text as="span" size="xs" tone="muted">
                  Keep this device's journal and merge it with the server's.
                  Both sides end up with everything — this device's offline
                  sales and the other devices' data.
                </Text>
              </Stack>
            </Row>
            <Row
              gap={2}
              align="start"
              className="border-border-muted bg-raised rounded-lg border p-3"
            >
              <Stack gap={1} className="grow">
                <Text as="span" size="sm" weight="medium">
                  Replace this device with the server
                </Text>
                <Text as="span" size="xs" tone="muted">
                  Discard this device's local journal and adopt the server's
                  version. Local-only history is deleted from this device —
                  download a backup first if you might want it back.
                </Text>
              </Stack>
            </Row>
          </Stack>
        }
        actions={
          <FormActions justify="between" gap={2}>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={working}
              icon={<Download className="size-4" />}
              onClick={() => {
                void handleDownloadBackup();
              }}
            >
              Download backup
            </Button>
            <FormActions gap={2}>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                disabled={working}
                onClick={() => setEnableDialogOpen(false)}
              >
                Cancel
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={working}
                onClick={() => {
                  void handleEnable("replace");
                }}
              >
                {working ? "Working…" : "Replace from server"}
              </Button>
              <Button
                type="button"
                variant="accent"
                size="sm"
                disabled={working}
                onClick={() => {
                  void handleEnable("merge");
                }}
              >
                {working ? "Working…" : "Merge with server"}
              </Button>
            </FormActions>
          </FormActions>
        }
      />
    </Stack>
  );
}
