import {
  ActionGroup,
  Alert,
  Button,
  FileUpload,
  FormGroup,
  PageSection,
} from "@patternfly/react-core";
import { useId, useState } from "react";
import { useTranslation } from "react-i18next";
import type { Branding } from "./shared-branding/preset";
import {
  exportThemeJar,
  inspectThemeJar,
  type ThemeArchive,
} from "./theme-jar";

type ThemeJarPanelProps = {
  realmName: string;
  draft: Branding;
  archive?: ThemeArchive;
  editingArchive: boolean;
  onArchiveChange: (archive: ThemeArchive | undefined) => void;
  onEdit: (archive: ThemeArchive) => void;
};

function download(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function ThemeJarPanel({
  realmName,
  draft,
  archive,
  editingArchive,
  onArchiveChange,
  onEdit,
}: ThemeJarPanelProps) {
  const { t } = useTranslation();
  const fileId = useId();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<"read" | "write">();

  const pick = async (file?: File) => {
    if (!file) return;
    setBusy(true);
    setError(undefined);
    try {
      onArchiveChange(await inspectThemeJar(file));
    } catch {
      onArchiveChange(undefined);
      setError("read");
    } finally {
      setBusy(false);
    }
  };

  const exportJar = async (selected?: ThemeArchive) => {
    setBusy(true);
    setError(undefined);
    try {
      const file = await exportThemeJar(draft, realmName, selected);
      download(file.blob, file.name);
    } catch {
      setError("write");
    } finally {
      setBusy(false);
    }
  };

  return (
    <PageSection data-testid="theme-jar">
      <Alert isInline variant="info" title={t("themeJarFilesOnly")} />
      <FormGroup
        className="pf-v6-u-mt-lg"
        label={t("themeJarChoose")}
        fieldId={fileId}
        data-testid="theme-jar-file"
      >
        <FileUpload
          id={fileId}
          filename={archive?.source.name ?? ""}
          value={archive?.source}
          filenameAriaLabel={t("themeJarChoose")}
          hideDefaultPreview
          isDisabled={busy}
          isLoading={busy}
          dropzoneProps={{
            accept: { "application/java-archive": [".jar"] },
            onDropRejected: () => setError("read"),
          }}
          onFileInputChange={(_, file) => void pick(file)}
          onClearClick={() => {
            onArchiveChange(undefined);
            setError(undefined);
          }}
        />
      </FormGroup>
      {error && (
        <Alert
          isInline
          variant="danger"
          className="pf-v6-u-mt-md"
          title={t(
            error === "read" ? "themeJarReadError" : "themeJarExportError",
          )}
        />
      )}
      {archive && (
        <div className="pf-v6-u-mt-md">
          {archive.loginNames.length > 0 && (
            <p>{archive.loginNames.join(", ")}</p>
          )}
          <p>
            {t(
              archive.legacy
                ? "themeJarLegacy"
                : archive.branding
                  ? "themeJarPortable"
                  : "themeJarNoPreset",
            )}
          </p>
          <ActionGroup>
            {archive.branding && (
              <Button
                variant="primary"
                isDisabled={busy}
                onClick={() => onEdit(archive)}
                data-testid="theme-jar-edit"
              >
                {t("themeJarEdit")}
              </Button>
            )}
            {editingArchive && archive.canExport && (
              <Button
                variant="secondary"
                isDisabled={busy}
                onClick={() => void exportJar(archive)}
              >
                {t("themeJarExportCopy")}
              </Button>
            )}
            <Button
              variant="link"
              isDisabled={busy}
              onClick={() => download(archive.source, archive.source.name)}
            >
              {t("themeJarOriginal")}
            </Button>
          </ActionGroup>
        </div>
      )}
      <ActionGroup>
        <Button
          variant={archive ? "link" : "secondary"}
          isDisabled={busy}
          onClick={() => void exportJar()}
          data-testid="theme-jar-new"
        >
          {t("themeJarNew")}
        </Button>
      </ActionGroup>
    </PageSection>
  );
}
