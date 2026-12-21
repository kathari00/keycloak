import JSZip from "jszip";
import {
  type Branding,
  buildBrandingTokens,
  MAX_PRESET_BYTES,
  parseBrandingPreset,
  readBranding,
  serializeBrandingPreset,
} from "./shared-branding/preset";

const LIMIT = 20 * 1024 * 1024;
const SETTINGS_LIMIT = 128 * 1024;
const descriptor = "META-INF/keycloak-themes.json";
const preset = "theme-branding.json";
const legacy = "theme-settings.json";
const overlay = "css/realm-branding.css";

type Json = Record<string, unknown>;
type Entry = JSZip.JSZipObject;

function object(value: unknown): Json | undefined {
  return typeof value === "object" && value !== null && !Array.isArray(value)
    ? (value as Json)
    : undefined;
}

// JSZip's browser streaming API isn't included in its TypeScript declarations.
function read(entry: Entry, limit: number): Promise<Uint8Array> {
  const stream = (
    entry as Entry & {
      internalStream(type: "uint8array"): {
        on(event: "data", handler: (chunk: Uint8Array) => void): void;
        on(event: "end", handler: () => void): void;
        on(event: "error", handler: (error: Error) => void): void;
        pause(): void;
        resume(): void;
      };
    }
  ).internalStream("uint8array");
  return new Promise((resolve, reject) => {
    const chunks: Uint8Array[] = [];
    let size = 0;
    stream.on("data", (chunk) => {
      size += chunk.length;
      if (size > limit) {
        stream.pause();
        reject(new Error("Theme JAR entries exceed the size limit"));
      } else {
        chunks.push(chunk);
      }
    });
    stream.on("error", reject);
    stream.on("end", () => {
      const result = new Uint8Array(size);
      let offset = 0;
      for (const chunk of chunks) {
        result.set(chunk, offset);
        offset += chunk.length;
      }
      resolve(result);
    });
    stream.resume();
  });
}

async function member(zip: JSZip, name: string, limit = SETTINGS_LIMIT) {
  const entry = zip.file(name);
  return entry ? new TextDecoder().decode(await read(entry, limit)) : undefined;
}

function safeName(name: unknown): name is string {
  return (
    typeof name === "string" && /^[a-zA-Z0-9][a-zA-Z0-9._-]{0,95}$/.test(name)
  );
}

export type ThemeArchive = {
  source: File;
  loginNames: string[];
  branding?: Branding;
  legacy: boolean;
  canExport: boolean;
  zip: JSZip;
};

export async function inspectThemeJar(source: File): Promise<ThemeArchive> {
  if (source.size > LIMIT) throw new Error("Theme JAR exceeds the size limit");
  const zip = await JSZip.loadAsync(await source.arrayBuffer());
  const files = Object.values(zip.files);
  if (
    files.length > 2000 ||
    files.some(
      (f) =>
        (!f.dir && f.unsafeOriginalName && f.unsafeOriginalName !== f.name) ||
        // eslint-disable-next-line no-control-regex -- ZIP paths must not contain control characters.
        /[\\\x00-\x1f]|^(?:\/|[a-z]:)/i.test(f.name) ||
        f.name.split("/").some((part) => part === "." || part === ".."),
    )
  )
    throw new Error("Invalid theme archive entries");
  const manifest = object(
    JSON.parse((await member(zip, descriptor)) ?? "null"),
  );
  if (!Array.isArray(manifest?.themes))
    throw new Error("Missing theme descriptor");
  const loginNames = manifest.themes.flatMap((entry: unknown) => {
    const theme = object(entry);
    return safeName(theme?.name) &&
      Array.isArray(theme.types) &&
      theme.types.includes("login") &&
      zip.file("theme/" + theme.name + "/login/theme.properties")
      ? [theme.name]
      : [];
  });
  const archivedPreset = await member(zip, preset, MAX_PRESET_BYTES);
  const oldSettings =
    archivedPreset === undefined ? await member(zip, legacy) : undefined;
  const old =
    oldSettings === undefined ? undefined : object(JSON.parse(oldSettings));
  const light = object(old?.light);
  const dark = object(old?.dark);
  const branding =
    archivedPreset !== undefined
      ? parseBrandingPreset(archivedPreset).branding
      : light || dark
        ? readBranding({
            primaryColor:
              light?.["primary-color--100"] ?? dark?.["primary-color--300"],
          })
        : undefined;
  const isLegacy = archivedPreset === undefined && branding !== undefined;
  const signed = files.some((f) =>
    /^META-INF\/[^/]+\.(?:SF|RSA|DSA|EC)$/i.test(f.name),
  );
  const properties =
    loginNames.length === 1
      ? await member(zip, "theme/" + loginNames[0] + "/login/theme.properties")
      : undefined;
  const canExport =
    !!branding &&
    !signed &&
    /^parent=keycloak\.v3\s*$/m.test(properties ?? "") &&
    /^styles=[^\r\n\\]*$/m.test(properties ?? "") &&
    ((properties ?? "").match(/^styles[\t ]*[:=]/gm) ?? []).length === 1;
  return { source, loginNames, branding, legacy: isLegacy, canExport, zip };
}

export async function exportThemeJar(
  branding: Branding,
  realmName: string,
  archive?: ThemeArchive,
): Promise<{ blob: Blob; name: string }> {
  if (archive && !archive.canExport)
    throw new Error("This archive can only be downloaded unchanged");
  const zip = new JSZip();
  const theme =
    archive?.loginNames[0] ??
    (realmName
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 60) || "realm") + "-login-branding";
  const root = "theme/" + theme + "/login/";
  let properties = "parent=keycloak.v3\nstyles=css/styles.css\n";
  if (archive) {
    let remaining = LIMIT;
    for (const entry of Object.values(archive.zip.files)) {
      if (entry.dir) continue;
      const bytes = await read(entry, remaining);
      remaining -= bytes.byteLength;
      zip.file(entry.name, bytes, { date: entry.date });
      if (entry.name === root + "theme.properties") {
        properties = new TextDecoder().decode(bytes);
      }
    }
  } else {
    zip.file(
      descriptor,
      JSON.stringify({ themes: [{ name: theme, types: ["login"] }] }),
    );
  }

  const css = Object.entries(buildBrandingTokens(branding))
    .map(([key, value]) => `  ${key}: ${value};`)
    .join("\n");
  zip.file(preset, serializeBrandingPreset(branding));
  zip.file(root + "resources/" + overlay, `:root {\n${css}\n}\n`);
  zip.file(
    root + "theme.properties",
    properties.replace(
      /^styles=([^\r\n]*)/m,
      (_, styles: string) =>
        "styles=" +
        [
          ...styles
            .trim()
            .split(/\s+/)
            .filter((value) => value && value !== overlay),
          overlay,
        ].join(" "),
    ),
  );
  const blob = await zip.generateAsync({
    type: "blob",
    mimeType: "application/java-archive",
    compression: "DEFLATE",
  });
  return {
    blob,
    name: archive
      ? archive.source.name.replace(/\.jar$/i, "") + "-edited.jar"
      : theme + ".jar",
  };
}
