import express from "express";
import path from "path";
import fs from "fs";
import { createServer as createViteServer } from "vite";

const PORT = process.env.PORT ? parseInt(process.env.PORT, 10) : 3000;
const DEFAULT_PROMO_TARGET = 163;
const MAX_BUILDS_PER_USER = 3;

const ROOT_DIR = process.cwd();
const PUBLIC_DIR = path.join(ROOT_DIR, "public");
const PHOTOS_DIR = path.join(PUBLIC_DIR, "photos");
const PHOTO_DIR = path.join(PUBLIC_DIR, "photo");
const PROPOSITIONS_DIR = path.join(ROOT_DIR, "propositions");
const SELECTIONNEUR_DIR = path.join(ROOT_DIR, "selectionneur");
const TEXTURES_DIR = path.join(ROOT_DIR, "textures");
const DATA_DIR = path.join(ROOT_DIR, "data");
const RESPONSES_DIR = path.join(DATA_DIR, "responses");
const CONFIG_FILE = path.join(ROOT_DIR, "config", "survey-config.json");
const WORKFLOW_OVERRIDES_FILE = path.join(DATA_DIR, "workflow-overrides.json");

const PART_CATEGORIES = ["anneau", "tige", "panneton"] as const;
type PartCategory = (typeof PART_CATEGORIES)[number];

const VALID_PHOTO_EXTENSIONS = new Set([
  ".jpg",
  ".jpeg",
  ".png",
  ".webp",
  ".gif",
  ".avif",
  ".svg",
  ".bmp",
  ".tiff",
  ".tif",
  ".heic",
  ".heif",
]);

const IMAGE_EXTENSIONS = new Set([
  ".jpg",
  ".jpeg",
  ".png",
  ".webp",
  ".gif",
  ".avif",
  ".svg",
]);

const MODEL_EXTENSIONS = new Set([".glb", ".gltf", ".obj", ".stl"]);

// Ensure required directories exist
for (const dir of [
  DATA_DIR,
  RESPONSES_DIR,
  PHOTOS_DIR,
  PROPOSITIONS_DIR,
  SELECTIONNEUR_DIR,
  ...PART_CATEGORIES.map((c) => path.join(SELECTIONNEUR_DIR, c)),
  TEXTURES_DIR,
  PUBLIC_DIR,
]) {
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
}

// --- Phase 1: Historical Photos & Survey Config helpers ---

function cleanFrenchText(str: string): string {
  let cleaned = str;
  try {
    const fixed = Buffer.from(cleaned, "latin1").toString("utf8");
    if (fixed && !fixed.includes("\ufffd")) {
      cleaned = fixed;
    }
  } catch {
    // ignore
  }

  return cleaned
    .replace(/ClÃ©s/gi, "Clés")
    .replace(/ClÃ©/gi, "Clé")
    .replace(/exposÃ©es/gi, "exposées")
    .replace(/Ã©/g, "é")
    .replace(/Ã¨/g, "è")
    .replace(/Ã /g, "à")
    .replace(/Ã¹/g, "ù")
    .replace(/Ã®/g, "î")
    .replace(/Ã´/g, "ô")
    .replace(/d_Ex/gi, "d'Ex")
    .replace(/d_autres/gi, "d'autres")
    .replace(/Clun_s/gi, "Cluny")
    .replace(/Siber_s/gi, "Siber's")
    .replace(/Chalon_s/gi, "Châlons");
}

function stripPunctuationAndAccents(str: string): string {
  let s = str;
  while (s.includes("%")) {
    try {
      const next = decodeURIComponent(s);
      if (next === s) break;
      s = next;
    } catch {
      break;
    }
  }
  s = s.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  return s.toLowerCase().replace(/[^a-z0-9]/g, "");
}

const photoLookupMap = new Map<string, string>();
const photoIdMap = new Map<string, string>();

function rebuildPhotoLookupMap() {
  photoLookupMap.clear();
  photoIdMap.clear();

  const candidateBases = [PHOTOS_DIR, PHOTO_DIR];
  for (const base of candidateBases) {
    if (!fs.existsSync(base)) continue;
    try {
      const files = fs.readdirSync(base);
      for (const f of files) {
        const ext = path.extname(f).toLowerCase();
        if (!VALID_PHOTO_EXTENSIONS.has(ext)) continue;

        const fullPath = path.join(base, f);
        const cleanId = "photo_" + f.replace(/[^a-zA-Z0-9]/g, "_").toLowerCase();
        photoIdMap.set(cleanId, fullPath);

        const keys = [
          f,
          f.toLowerCase(),
          f.normalize("NFC"),
          f.normalize("NFC").toLowerCase(),
          f.normalize("NFD"),
          f.normalize("NFD").toLowerCase(),
          encodeURIComponent(f),
          encodeURIComponent(f).toLowerCase(),
          encodeURIComponent(f.normalize("NFD")),
          encodeURIComponent(f.normalize("NFD")).toLowerCase(),
          cleanFrenchText(f),
          cleanFrenchText(f).toLowerCase(),
          cleanId,
          stripPunctuationAndAccents(f),
        ];

        const slugMatch = f.match(/cl\d+(?:-\d+)*/i);
        if (slugMatch) {
          keys.push(slugMatch[0].toLowerCase());
        }

        for (const k of keys) {
          if (k) photoLookupMap.set(k.toLowerCase(), fullPath);
        }
      }
    } catch (e) {
      console.error("Erreur indexation photos:", e);
    }
  }
}

rebuildPhotoLookupMap();

function parseKeyTitleFromFilename(filename: string): string {
  let cleaned = filename.replace(/\.[^/.]+$/, "");
  cleaned = cleanFrenchText(cleaned);

  const prefixMatch = cleaned.match(/^\d+[-_][A-Za-z0-9]+[-_](.+)$/);
  const rawTitle = prefixMatch && prefixMatch[1] ? prefixMatch[1].trim() : cleaned.trim();

  const clMatch = rawTitle.match(/^(?:Clé\s+)?cl(\d{2,3}(?:-\d{2,3})*)$/i);
  if (clMatch) {
    const numPart = clMatch[1].replace(/^0+/, "");
    return `Clé Cluny ${numPart}`;
  }

  return rawTitle;
}

function parseCategoryAndTags(subDir: string, filename: string): { category: string; tags: string[] } {
  const tags: string[] = [];
  let category = "Clé d'Ex";

  const cleanedSub = cleanFrenchText(subDir.replace(/_/g, " "));
  const lowerSub = cleanedSub.toLowerCase();
  const lowerFile = filename.toLowerCase();

  if (
    lowerSub.includes("clun") ||
    lowerFile.includes("clun") ||
    lowerFile.includes("cl1") ||
    lowerFile.includes("cl2") ||
    lowerFile.includes("cl0")
  ) {
    category = "Cluny";
    tags.push("Cluny");
    if (lowerSub.includes("ex")) tags.push("Ex-Cluny");
  } else if (lowerSub.includes("birse") || lowerSub.includes("lille") || lowerFile.includes("li")) {
    category = "Birse (Lille)";
    tags.push("Lille", "Birse");
  } else if (lowerSub.includes("boquette") || lowerSub.includes("angers") || lowerFile.includes("an")) {
    category = "Boquette (Angers)";
    tags.push("Angers", "Boquette");
  } else if (lowerSub.includes("siber") || lowerSub.includes("aix") || lowerFile.includes("me")) {
    category = "Siber's (Aix-en-Provence)";
    tags.push("Aix", "Siber's");
  } else if (lowerSub.includes("chalon") || lowerFile.includes("ch")) {
    category = "Châlons";
    tags.push("Châlons");
  } else if (lowerSub.includes("paris") || lowerFile.includes("pa")) {
    category = "Paris";
    tags.push("Paris");
  } else if (lowerSub.includes("bordeaux") || lowerFile.includes("bo")) {
    category = "Bordeaux";
    tags.push("Bordeaux");
  } else if (lowerSub.includes("metz")) {
    category = "Metz";
    tags.push("Metz");
  } else if (subDir) {
    const parts = subDir.split(/[/\\]/);
    const lastPart = cleanFrenchText(parts[parts.length - 1].replace(/_/g, " "));
    category = lastPart;
    tags.push(lastPart);
  }

  return { category, tags };
}

interface ScannedPhotoItem {
  relPath: string;
  subDir: string;
  filename: string;
  baseDirName: string;
}

function scanDirectoryForPhotos(
  rootDir: string = PHOTOS_DIR,
  baseDirName: string = "photos"
): ScannedPhotoItem[] {
  const items: ScannedPhotoItem[] = [];
  if (!fs.existsSync(rootDir)) return items;

  try {
    const entries = fs.readdirSync(rootDir, { withFileTypes: true });
    for (const entry of entries) {
      if (entry.name.startsWith(".")) continue;
      if (entry.isFile()) {
        const ext = path.extname(entry.name).toLowerCase();
        if (VALID_PHOTO_EXTENSIONS.has(ext)) {
          items.push({
            relPath: entry.name,
            subDir: "",
            filename: entry.name,
            baseDirName,
          });
        }
      }
    }
  } catch (err) {
    console.error(`Erreur lors du scan photo dans ${rootDir}:`, err);
  }

  return items;
}

function getLocalPhotosFromDir(): any[] {
  if (!fs.existsSync(PHOTOS_DIR)) return [];
  const allScanned = scanDirectoryForPhotos(PHOTOS_DIR, "photos");
  if (allScanned.length === 0) return [];

  allScanned.sort((a, b) =>
    a.filename.localeCompare(b.filename, undefined, { numeric: true, sensitivity: "base" })
  );

  const fallbackGradients = [
    "from-amber-900 via-stone-900 to-amber-700",
    "from-stone-900 via-zinc-800 to-amber-800",
    "from-yellow-950 via-amber-900 to-stone-800",
    "from-zinc-900 via-stone-800 to-amber-900",
    "from-amber-800 via-stone-900 to-yellow-700",
  ];

  return allScanned.map((item, idx) => {
    const cleanId = "photo_" + item.relPath.replace(/[^a-zA-Z0-9]/g, "_").toLowerCase();
    const title = parseKeyTitleFromFilename(item.filename);
    const { category, tags } = parseCategoryAndTags(item.subDir, item.filename);
    const urlSegments = item.relPath.split(/[/\\]/).map(encodeURIComponent).join("/");
    const imageUrl = `/${item.baseDirName}/${urlSegments}`;

    return {
      id: cleanId,
      title,
      category,
      imageUrl,
      fallbackGradient: fallbackGradients[idx % fallbackGradients.length],
      description: item.subDir
        ? cleanFrenchText(item.subDir.replace(/[/\\]/g, " • ").replace(/_/g, " "))
        : "",
      tags,
    };
  });
}

function readSurveyConfigRaw(): any | null {
  if (!fs.existsSync(CONFIG_FILE)) return null;
  try {
    return JSON.parse(fs.readFileSync(CONFIG_FILE, "utf-8"));
  } catch {
    return null;
  }
}

function getTargetAudience(): number {
  const cfg = readSurveyConfigRaw();
  const target = cfg?.project?.targetAudience;
  return typeof target === "number" && target > 0 ? target : DEFAULT_PROMO_TARGET;
}

type LockableStepId =
  | "survey"
  | "swipe"
  | "post_swipe_survey"
  | "tinder"
  | "selector"
  | "post_3d_survey";

const PHASE1_STEPS: LockableStepId[] = ["survey", "swipe", "post_swipe_survey"];
const PHASE2_STEPS: LockableStepId[] = ["tinder", "selector", "post_3d_survey"];
const ALL_LOCKABLE_STEPS: LockableStepId[] = [...PHASE1_STEPS, ...PHASE2_STEPS];

interface PhaseWorkflowConfig {
  label: string;
  enabled: boolean;
  locked: boolean;
}

interface WorkflowConfig {
  activePhase: "phase1" | "phase2" | "bilan";
  phases: {
    phase1: PhaseWorkflowConfig;
    phase2: PhaseWorkflowConfig;
  };
  defaultBilan: "phase1" | "phase2";
  stepLocks: Record<LockableStepId, boolean>;
  guestModeEnabled: boolean;
}

function parseBoolEnv(val: string | undefined, fallback: boolean): boolean {
  if (val === undefined || val === "") return fallback;
  const lower = val.trim().toLowerCase();
  if (lower === "true" || lower === "1" || lower === "yes") return true;
  if (lower === "false" || lower === "0" || lower === "no") return false;
  return fallback;
}

function readWorkflowOverrides(): Partial<WorkflowConfig> | null {
  try {
    if (!fs.existsSync(WORKFLOW_OVERRIDES_FILE)) return null;
    const raw = fs.readFileSync(WORKFLOW_OVERRIDES_FILE, "utf-8").trim();
    if (!raw) return null;
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

function writeJsonAtomic(filePath: string, data: unknown) {
  const payload = JSON.stringify(data, null, 2);
  const tmpPath = `${filePath}.${process.pid}.${Date.now()}.tmp`;
  try {
    fs.writeFileSync(tmpPath, payload, "utf-8");
    fs.renameSync(tmpPath, filePath);
  } catch {
    try {
      if (fs.existsSync(tmpPath)) fs.unlinkSync(tmpPath);
    } catch {
      // ignore cleanup failure
    }
    fs.writeFileSync(filePath, payload, "utf-8");
  }
}

function isStepLockedServer(wf: WorkflowConfig, step: LockableStepId): boolean {
  if (PHASE1_STEPS.includes(step)) {
    return Boolean(wf.phases.phase1.locked || wf.stepLocks?.[step]);
  }
  return Boolean(wf.phases.phase2.locked || wf.stepLocks?.[step]);
}

function getWorkflowConfig(): WorkflowConfig {
  const cfg = readSurveyConfigRaw();
  const raw = cfg?.workflow || {};
  const overrides = readWorkflowOverrides();

  const p1Raw = raw.phases?.phase1 || {};
  const p2Raw = raw.phases?.phase2 || {};
  const ovP1 = overrides?.phases?.phase1;
  const ovP2 = overrides?.phases?.phase2;

  const baseP1Locked = parseBoolEnv(
    process.env.PHASE1_LOCKED,
    typeof p1Raw.locked === "boolean" ? p1Raw.locked : true
  );
  const baseP2Locked = parseBoolEnv(
    process.env.PHASE2_LOCKED,
    typeof p2Raw.locked === "boolean" ? p2Raw.locked : false
  );

  const p1LockedInit = typeof ovP1?.locked === "boolean" ? ovP1.locked : baseP1Locked;
  const p2LockedInit = typeof ovP2?.locked === "boolean" ? ovP2.locked : baseP2Locked;

  const ovLocks: Partial<Record<LockableStepId, boolean>> = overrides?.stepLocks || {};
  const cfgLocks: Partial<Record<LockableStepId, boolean>> = raw.stepLocks || {};

  const stepLocks: Record<LockableStepId, boolean> = {
    survey:
      typeof ovLocks.survey === "boolean"
        ? ovLocks.survey
        : typeof cfgLocks.survey === "boolean"
          ? cfgLocks.survey
          : p1LockedInit,
    swipe:
      typeof ovLocks.swipe === "boolean"
        ? ovLocks.swipe
        : typeof cfgLocks.swipe === "boolean"
          ? cfgLocks.swipe
          : p1LockedInit,
    post_swipe_survey:
      typeof ovLocks.post_swipe_survey === "boolean"
        ? ovLocks.post_swipe_survey
        : typeof cfgLocks.post_swipe_survey === "boolean"
          ? cfgLocks.post_swipe_survey
          : p1LockedInit,
    tinder:
      typeof ovLocks.tinder === "boolean"
        ? ovLocks.tinder
        : typeof cfgLocks.tinder === "boolean"
          ? cfgLocks.tinder
          : p2LockedInit,
    selector:
      typeof ovLocks.selector === "boolean"
        ? ovLocks.selector
        : typeof cfgLocks.selector === "boolean"
          ? cfgLocks.selector
          : p2LockedInit,
    post_3d_survey:
      typeof ovLocks.post_3d_survey === "boolean"
        ? ovLocks.post_3d_survey
        : typeof cfgLocks.post_3d_survey === "boolean"
          ? cfgLocks.post_3d_survey
          : p2LockedInit,
  };

  // Keep phase.locked consistent with stepLocks when overrides exist
  const p1Locked =
    overrides && (ovLocks.survey !== undefined || ovLocks.swipe !== undefined || ovLocks.post_swipe_survey !== undefined)
      ? stepLocks.survey && stepLocks.swipe && stepLocks.post_swipe_survey
      : p1LockedInit;

  const p2Locked =
    overrides && (ovLocks.tinder !== undefined || ovLocks.selector !== undefined || ovLocks.post_3d_survey !== undefined)
      ? stepLocks.tinder && stepLocks.selector && stepLocks.post_3d_survey
      : p2LockedInit;

  const rawActive = String(
    overrides?.activePhase || process.env.WORKFLOW_ACTIVE_PHASE || raw.activePhase || "phase2"
  ).trim();
  const activePhase: "phase1" | "phase2" | "bilan" =
    rawActive === "phase1" || rawActive === "phase2" || rawActive === "bilan"
      ? rawActive
      : "phase2";

  const candidateBilan = overrides?.defaultBilan || raw.defaultBilan;
  const rawBilan: "phase1" | "phase2" =
    candidateBilan === "phase1" || candidateBilan === "phase2" ? candidateBilan : "phase2";

  const guestModeEnabled =
    typeof overrides?.guestModeEnabled === "boolean"
      ? overrides.guestModeEnabled
      : parseBoolEnv(process.env.GUEST_MODE_ENABLED, Boolean(raw.guestModeEnabled));

  return {
    activePhase,
    phases: {
      phase1: {
        label:
          typeof ovP1?.label === "string" && ovP1.label
            ? ovP1.label
            : typeof p1Raw.label === "string" && p1Raw.label
              ? p1Raw.label
              : "Phase 1 — Sondage initial",
        enabled:
          typeof ovP1?.enabled === "boolean"
            ? ovP1.enabled
            : typeof p1Raw.enabled === "boolean"
              ? p1Raw.enabled
              : true,
        locked: p1Locked,
      },
      phase2: {
        label:
          typeof ovP2?.label === "string" && ovP2.label
            ? ovP2.label
            : typeof p2Raw.label === "string" && p2Raw.label
              ? p2Raw.label
              : "Phase 2 — Premier Vote",
        enabled:
          typeof ovP2?.enabled === "boolean"
            ? ovP2.enabled
            : typeof p2Raw.enabled === "boolean"
              ? p2Raw.enabled
              : true,
        locked: p2Locked,
      },
    },
    defaultBilan: rawBilan,
    stepLocks,
    guestModeEnabled,
  };
}

// --- Phase 2: Propositions & 3D Selector Catalog helpers ---

function formatDisplayName(filename: string): string {
  const base = path.basename(filename, path.extname(filename));
  return base.replace(/[_-]+/g, " ").replace(/\s+/g, " ").trim();
}

function makeSlugId(prefix: string, filename: string): string {
  const normalized = filename
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-zA-Z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .toLowerCase();
  return `${prefix}_${normalized}`;
}

function guessWoodPreviewColor(name: string): string {
  const lower = name.toLowerCase();
  if (lower.includes("ebene") || lower.includes("ébène")) return "#231c18";
  if (lower.includes("noyer")) return "#5c3a21";
  if (lower.includes("acajou") || lower.includes("merisier")) return "#7c321d";
  if (lower.includes("hetre") || lower.includes("hêtre")) return "#d6a97a";
  if (lower.includes("chene") || lower.includes("chêne")) return "#b88952";
  if (lower.includes("olivier")) return "#9e7b45";
  if (lower.includes("erable") || lower.includes("érable")) return "#e2c391";
  return "#a47148";
}

function getFileVersionQuery(filePath: string): string {
  try {
    return `?v=${Math.floor(fs.statSync(filePath).mtimeMs)}`;
  } catch {
    return "";
  }
}

function scanCatalog() {
  const propositions = fs.existsSync(PROPOSITIONS_DIR)
    ? fs
        .readdirSync(PROPOSITIONS_DIR)
        .filter((f) => IMAGE_EXTENSIONS.has(path.extname(f).toLowerCase()))
        .sort((a, b) => a.localeCompare(b, "fr", { numeric: true }))
        .map((filename) => {
          const v = getFileVersionQuery(path.join(PROPOSITIONS_DIR, filename));
          return {
            id: makeSlugId("prop", filename),
            name: formatDisplayName(filename),
            filename,
            url: `/propositions/${encodeURIComponent(filename)}${v}`,
          };
        })
    : [];

  const selectionneur: Record<
    PartCategory,
    Array<{
      id: string;
      name: string;
      filename: string;
      category: PartCategory;
      format: "glb" | "gltf" | "obj" | "stl";
      url: string;
    }>
  > = {
    anneau: [],
    tige: [],
    panneton: [],
  };

  for (const cat of PART_CATEGORIES) {
    const catDir = path.join(SELECTIONNEUR_DIR, cat);
    if (!fs.existsSync(catDir)) continue;
    const files = fs
      .readdirSync(catDir)
      .filter((f) => MODEL_EXTENSIONS.has(path.extname(f).toLowerCase()))
      .sort((a, b) => a.localeCompare(b, "fr", { numeric: true }));

    selectionneur[cat] = files.map((filename) => {
      const ext = path.extname(filename).toLowerCase().slice(1) as
        | "glb"
        | "gltf"
        | "obj"
        | "stl";
      const v = getFileVersionQuery(path.join(catDir, filename));
      return {
        id: makeSlugId(cat, filename),
        name: formatDisplayName(filename),
        filename,
        category: cat,
        format: ext,
        url: `/selectionneur/${cat}/${encodeURIComponent(filename)}${v}`,
      };
    });
  }

  const textures = fs.existsSync(TEXTURES_DIR)
    ? fs
        .readdirSync(TEXTURES_DIR)
        .filter((f) => IMAGE_EXTENSIONS.has(path.extname(f).toLowerCase()))
        .sort((a, b) => a.localeCompare(b, "fr", { numeric: true }))
        .map((filename) => {
          const name = formatDisplayName(filename);
          const v = getFileVersionQuery(path.join(TEXTURES_DIR, filename));
          return {
            id: makeSlugId("tex", filename),
            name,
            filename,
            url: `/textures/${encodeURIComponent(filename)}${v}`,
            previewColor: guessWoodPreviewColor(name),
          };
        })
    : [];

  return {
    propositions,
    selectionneur,
    textures,
    totalPromoTarget: getTargetAudience(),
  };
}

// --- Static serving helpers for Phase 2 ---

const MIME_TYPES: Record<string, string> = {
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".webp": "image/webp",
  ".gif": "image/gif",
  ".avif": "image/avif",
  ".svg": "image/svg+xml",
  ".glb": "model/gltf-binary",
  ".gltf": "model/gltf+json",
  ".obj": "text/plain; charset=utf-8",
  ".stl": "model/stl",
};

function getMimeType(filePath: string): string {
  return MIME_TYPES[path.extname(filePath).toLowerCase()] || "application/octet-stream";
}

interface StaticCacheEntry {
  mtimeMs: number;
  size: number;
  etag: string;
  contentType: string;
  buffer: Buffer;
}

const MAX_CACHE_FILE_BYTES = 15 * 1024 * 1024;
const staticFileCache = new Map<string, StaticCacheEntry>();

function serveSafeStatic(
  baseDir: string,
  reqPath: string,
  req: express.Request,
  res: express.Response
) {
  try {
    const decoded = decodeURIComponent(reqPath).replace(/^\/+/, "");
    const resolved = path.resolve(baseDir, decoded);
    if (!resolved.startsWith(path.resolve(baseDir) + path.sep)) {
      return res.status(404).send("Fichier introuvable");
    }

    let stat: fs.Stats;
    try {
      stat = fs.statSync(resolved);
    } catch {
      return res.status(404).send("Fichier introuvable");
    }
    if (!stat.isFile()) {
      return res.status(404).send("Fichier introuvable");
    }

    const etag = `"${stat.size}-${Math.floor(stat.mtimeMs)}"`;
    const cacheControl = req.query.v
      ? "public, max-age=31536000, immutable"
      : "public, max-age=3600";

    if (req.headers["if-none-match"] === etag) {
      res.setHeader("ETag", etag);
      res.setHeader("Cache-Control", cacheControl);
      return res.status(304).end();
    }

    if (stat.size <= MAX_CACHE_FILE_BYTES) {
      let entry = staticFileCache.get(resolved);
      if (!entry || entry.mtimeMs !== stat.mtimeMs || entry.size !== stat.size) {
        entry = {
          mtimeMs: stat.mtimeMs,
          size: stat.size,
          etag,
          contentType: getMimeType(resolved),
          buffer: fs.readFileSync(resolved),
        };
        staticFileCache.set(resolved, entry);
      }

      res.setHeader("Content-Type", entry.contentType);
      res.setHeader("ETag", entry.etag);
      res.setHeader("Cache-Control", cacheControl);
      return res.send(entry.buffer);
    }

    res.setHeader("ETag", etag);
    res.setHeader("Cache-Control", cacheControl);
    return res.sendFile(resolved);
  } catch {
    return res.status(400).send("Requête invalide");
  }
}

// --- Unified User File Resolution & Data Helpers ---

// App 1 canonical filename: <buque>_famss<famss>.json
function getSafeFileName(buque: string, famss: string): string {
  const cleanBuque = buque.trim().toLowerCase().replace(/[^a-z0-9à-ÿ]/gi, "_");
  const cleanFamss = famss.trim().toLowerCase().replace(/[^a-z0-9]/gi, "_");
  return `${cleanBuque}_famss${cleanFamss}.json`;
}

// App 2 legacy filename: <buque_ascii>_<famss>.json
function getSafeApp2FileName(buque: string, famss: string): string {
  const cleanBuque = buque
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]/g, "_");
  const cleanFamss = famss
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "_");
  return `${cleanBuque}_${cleanFamss}.json`;
}

function normalizeUserText(str: string): string {
  return str
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
}

function stripNonAlnum(str: string): string {
  return normalizeUserText(str).replace(/[^a-z0-9]/g, "");
}

function getNormalizedUserKey(buque: string, famss: string): string {
  const normBuque = normalizeUserText(buque || "");
  const normFamss = normalizeUserText(famss || "");
  return `${normBuque}__${normFamss}`;
}

function isSameUserIdentity(
  buqueA: string,
  famssA: string,
  buqueB: string,
  famssB: string
): boolean {
  const fA = normalizeUserText(famssA);
  const fB = normalizeUserText(famssB);
  if (!fA || fA !== fB) return false;

  const bA = normalizeUserText(buqueA);
  const bB = normalizeUserText(buqueB);
  if (bA && bA === bB) return true;

  const sA = stripNonAlnum(buqueA);
  const sB = stripNonAlnum(buqueB);
  if (sA.length >= 2 && sB.length >= 2 && sA === sB) return true;

  return false;
}

function isAdminIdentity(buque: string, famss: string): boolean {
  return isSameUserIdentity(buque, famss, "Echo", "151");
}

function findExistingResponseFile(
  buque: string,
  famss: string
): { filename: string; filePath: string } | null {
  if (!fs.existsSync(RESPONSES_DIR)) return null;

  const targetApp1 = getSafeFileName(buque, famss);
  const directApp1 = path.join(RESPONSES_DIR, targetApp1);
  if (fs.existsSync(directApp1)) {
    return { filename: targetApp1, filePath: directApp1 };
  }

  let files: string[] = [];
  try {
    files = fs.readdirSync(RESPONSES_DIR).filter((f) => f.toLowerCase().endsWith(".json"));
  } catch {
    return null;
  }

  // Level 1: App 1 filename match (case-insensitive)
  const matchedApp1 = files.find((f) => f.toLowerCase() === targetApp1.toLowerCase());
  if (matchedApp1) {
    return { filename: matchedApp1, filePath: path.join(RESPONSES_DIR, matchedApp1) };
  }

  // Level 2: App 2 filename match (case-insensitive)
  const targetApp2 = getSafeApp2FileName(buque, famss);
  const matchedApp2 = files.find((f) => f.toLowerCase() === targetApp2.toLowerCase());
  if (matchedApp2) {
    return { filename: matchedApp2, filePath: path.join(RESPONSES_DIR, matchedApp2) };
  }

  // Level 3: Scan JSON contents for normalized (buque, famss) match (handles emojis/accents)
  for (const file of files) {
    const fullPath = path.join(RESPONSES_DIR, file);
    try {
      const raw = fs.readFileSync(fullPath, "utf-8").trim();
      if (!raw) continue;
      const data = JSON.parse(raw);
      if (data && data.buque && data.famss && isSameUserIdentity(buque, famss, data.buque, data.famss)) {
        return { filename: file, filePath: fullPath };
      }
    } catch {
      // ignore empty/corrupted JSON
    }
  }

  return null;
}

function readAllResponses(): any[] {
  if (!fs.existsSync(RESPONSES_DIR)) return [];
  const files = fs.readdirSync(RESPONSES_DIR).filter((f) => f.toLowerCase().endsWith(".json"));
  const results: any[] = [];
  for (const file of files) {
    try {
      const raw = fs.readFileSync(path.join(RESPONSES_DIR, file), "utf-8").trim();
      if (!raw) continue;
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === "object") {
        results.push(parsed);
      }
    } catch {
      // ignore corrupted/empty file
    }
  }
  return results;
}

function hasPhase1Data(r: any): boolean {
  const hasAnswers = Boolean(r?.answers && Object.keys(r.answers).length > 0);
  const hasSwipes = Boolean(r?.swipes && Object.keys(r.swipes).length > 0);
  return hasAnswers || hasSwipes;
}

function hasPhase2Data(r: any): boolean {
  const hasVoteSwipes = Boolean(r?.voteSwipes && Object.keys(r.voteSwipes).length > 0);
  const hasBuilds = Boolean(Array.isArray(r?.builds) && r.builds.length > 0);
  const hasVoteAnswers = Boolean(r?.voteAnswers && Object.keys(r.voteAnswers).length > 0);
  return hasVoteSwipes || hasBuilds || hasVoteAnswers;
}

function deduplicateResponses(responses: any[], timestampField: "updatedAt" | "voteUpdatedAt"): any[] {
  const map = new Map<string, any>();
  for (const r of responses) {
    const key = getNormalizedUserKey(r.buque || "", r.famss || "");
    const existing = map.get(key);
    if (!existing) {
      map.set(key, r);
      continue;
    }
    const curTime = new Date(r[timestampField] || r.updatedAt || r.submittedAt || 0).getTime();
    const prevTime = new Date(
      existing[timestampField] || existing.updatedAt || existing.submittedAt || 0
    ).getTime();
    if (curTime > prevTime) {
      map.set(key, r);
    }
  }
  return Array.from(map.values());
}

// --- Express App & API Routes ---

async function startServer() {
  const app = express();
  app.use(express.json({ limit: "2mb" }));

  // Phase 1 historical photos route
  app.get(["/photos/*", "/photo/*", "/api/photo/:id"], (req, res) => {
    try {
      const rawKey =
        req.params.id || req.params[0] || req.path.replace(/^\/(?:photos|photo|api\/photo)\//, "");

      let decodedKey = rawKey;
      while (decodedKey.includes("%")) {
        try {
          const next = decodeURIComponent(decodedKey);
          if (next === decodedKey) break;
          decodedKey = next;
        } catch {
          break;
        }
      }

      let resolvedFile: string | null = null;
      const candidates = [
        rawKey.toLowerCase(),
        decodedKey.toLowerCase(),
        decodedKey.normalize("NFC").toLowerCase(),
        decodedKey.normalize("NFD").toLowerCase(),
        cleanFrenchText(decodedKey).toLowerCase(),
        stripPunctuationAndAccents(decodedKey),
      ];

      for (const c of candidates) {
        if (photoLookupMap.has(c)) {
          resolvedFile = photoLookupMap.get(c)!;
          break;
        }
        if (photoIdMap.has(c)) {
          resolvedFile = photoIdMap.get(c)!;
          break;
        }
      }

      if (!resolvedFile) {
        const candidateBases = [PHOTOS_DIR, PHOTO_DIR];
        for (const base of candidateBases) {
          if (!fs.existsSync(base)) continue;
          const checkPaths = [
            path.join(base, decodedKey),
            path.join(base, rawKey),
            path.join(base, decodedKey.normalize("NFC")),
            path.join(base, decodedKey.normalize("NFD")),
          ];
          for (const cp of checkPaths) {
            if (fs.existsSync(cp) && fs.statSync(cp).isFile()) {
              resolvedFile = cp;
              break;
            }
          }
          if (resolvedFile) break;
        }
      }

      if (!resolvedFile) {
        const strippedTarget = stripPunctuationAndAccents(decodedKey);
        if (strippedTarget.length >= 3) {
          for (const [key, fullPath] of photoLookupMap.entries()) {
            if (stripPunctuationAndAccents(key) === strippedTarget) {
              resolvedFile = fullPath;
              break;
            }
          }
        }
      }

      if (resolvedFile && fs.existsSync(resolvedFile)) {
        res.setHeader("Access-Control-Allow-Origin", "*");
        res.setHeader("Cross-Origin-Resource-Policy", "cross-origin");
        res.setHeader("Cache-Control", "public, max-age=31536000, immutable");
        res.setHeader("X-Content-Type-Options", "nosniff");

        const ext = path.extname(resolvedFile).toLowerCase();
        if (ext === ".jpg" || ext === ".jpeg") res.setHeader("Content-Type", "image/jpeg");
        else if (ext === ".png") res.setHeader("Content-Type", "image/png");
        else if (ext === ".webp") res.setHeader("Content-Type", "image/webp");

        return res.sendFile(resolvedFile, {
          maxAge: 31536000000,
          etag: true,
          lastModified: true,
          acceptRanges: true,
        });
      }

      return res.status(404).type("text/plain").send("Photo not found");
    } catch {
      return res.status(500).type("text/plain").send("Error loading photo");
    }
  });

  // Phase 2 dynamic asset folders
  app.get("/propositions/*", (req, res) => {
    const rel = req.path.replace(/^\/propositions\//, "");
    serveSafeStatic(PROPOSITIONS_DIR, rel, req, res);
  });

  app.get("/selectionneur/*", (req, res) => {
    const rel = req.path.replace(/^\/selectionneur\//, "");
    serveSafeStatic(SELECTIONNEUR_DIR, rel, req, res);
  });

  app.get("/textures/*", (req, res) => {
    const rel = req.path.replace(/^\/textures\//, "");
    serveSafeStatic(TEXTURES_DIR, rel, req, res);
  });

  // 1. Health check
  app.get("/api/health", (_req, res) => {
    const workflow = getWorkflowConfig();
    res.json({
      status: "ok",
      workflow,
      phase1Locked: workflow.phases.phase1.locked,
      timestamp: new Date().toISOString(),
    });
  });

  // 2. Survey & photos configuration (workflow read dynamically)
  app.get("/api/config", (_req, res) => {
    try {
      const config = readSurveyConfigRaw();
      if (!config) {
        return res.status(404).json({ error: "Fichier de configuration introuvable" });
      }
      const workflow = getWorkflowConfig();
      const localPhotos = getLocalPhotosFromDir();
      if (localPhotos.length > 0) {
        config.photos = localPhotos;
      }
      if (!config.swipeBatchSize && !config.project?.swipeBatchSize) {
        config.swipeBatchSize = 30;
      }
      config.workflow = workflow;
      config.phase1Locked = workflow.phases.phase1.locked;
      return res.json(config);
    } catch (err) {
      console.error("Erreur lecture config:", err);
      return res.status(500).json({ error: "Erreur lecture configuration" });
    }
  });

  // Phase 1 config updates (locked when workflow.phases.phase1.locked === true)
  app.post("/api/config", (req, res) => {
    const workflow = getWorkflowConfig();
    if (workflow.phases.phase1.locked) {
      return res.status(403).json({ error: "La phase 1 est verrouillée" });
    }
    try {
      const { swipeBatchSize, targetAudience } = req.body || {};
      const config = readSurveyConfigRaw();
      if (!config) {
        return res.status(404).json({ error: "Fichier de configuration introuvable" });
      }
      if (typeof swipeBatchSize === "number" && swipeBatchSize > 0) {
        config.swipeBatchSize = Math.round(swipeBatchSize);
        if (config.project) config.project.swipeBatchSize = Math.round(swipeBatchSize);
        if (!config.settings) config.settings = {};
        config.settings.swipeBatchSize = Math.round(swipeBatchSize);
      }
      if (typeof targetAudience === "number" && targetAudience > 0) {
        if (config.project) config.project.targetAudience = Math.round(targetAudience);
      }
      fs.writeFileSync(CONFIG_FILE, JSON.stringify(config, null, 2), "utf-8");
      const localPhotos = getLocalPhotosFromDir();
      if (localPhotos.length > 0) {
        config.photos = localPhotos;
      }
      config.workflow = getWorkflowConfig();
      config.phase1Locked = config.workflow.phases.phase1.locked;
      return res.json({ success: true, config });
    } catch (err) {
      console.error("Erreur mise à jour config:", err);
      return res.status(500).json({ error: "Erreur mise à jour configuration" });
    }
  });

  // 3. Phase 2 catalog (propositions, 3D parts, wood textures)
  app.get("/api/catalog", (_req, res) => {
    res.json(scanCatalog());
  });

  // 4. Get existing user response (both Phase 1 + Phase 2)
  app.get("/api/user-response", (req, res) => {
    const buque = String(req.query.buque || "").trim();
    const famss = String(req.query.famss || "").trim();

    if (!buque || !famss) {
      return res.status(400).json({ error: "Buque et Fam'ss obligatoires" });
    }

    const existing = findExistingResponseFile(buque, famss);
    if (existing && fs.existsSync(existing.filePath)) {
      try {
        const raw = fs.readFileSync(existing.filePath, "utf-8").trim();
        if (raw) {
          const data = JSON.parse(raw);
          return res.json({ found: true, data });
        }
      } catch {
        return res.status(500).json({ error: "Erreur lecture données existantes" });
      }
    }

    return res.json({ found: false, data: null });
  });

  // 5. Save response — dynamically enforces per-step & phase locks from workflow config
  app.post("/api/response", (req, res) => {
    const {
      buque,
      famss,
      answers,
      swipes,
      superlikeNotes,
      voteSwipes,
      voteSuperlikeNotes,
      builds,
      voteAnswers,
    } = req.body || {};

    if (!buque || !famss || !String(buque).trim() || !String(famss).trim()) {
      return res.status(400).json({ error: "La buque et la fam'ss sont requises" });
    }

    if (
      req.body?.isGuest === true ||
      isSameUserIdentity(String(buque), String(famss), "Invite", "Demo")
    ) {
      return res.json({
        success: true,
        ok: true,
        guest: true,
        message: "Mode invité : réponse non enregistrée dans les statistiques.",
      });
    }

    const workflow = getWorkflowConfig();
    const surveyLocked = isStepLockedServer(workflow, "survey");
    const swipeLocked = isStepLockedServer(workflow, "swipe");
    const postSwipeLocked = isStepLockedServer(workflow, "post_swipe_survey");
    const tinderLocked = isStepLockedServer(workflow, "tinder");
    const selectorLocked = isStepLockedServer(workflow, "selector");
    const post3dLocked = isStepLockedServer(workflow, "post_3d_survey");

    const hasP1Answers = answers !== undefined;
    const hasP1Swipes = swipes !== undefined || superlikeNotes !== undefined;
    const hasP1Payload = hasP1Answers || hasP1Swipes;

    const hasP2Tinder = voteSwipes !== undefined || voteSuperlikeNotes !== undefined;
    const hasP2Selector = builds !== undefined;
    const hasP2Post3d = voteAnswers !== undefined;
    const hasP2Payload = hasP2Tinder || hasP2Selector || hasP2Post3d;

    const canWriteP1Answers = hasP1Answers && (!surveyLocked || !postSwipeLocked);
    const canWriteP1Swipes = hasP1Swipes && !swipeLocked;
    const canWriteP1 = canWriteP1Answers || canWriteP1Swipes;

    const canWriteP2Tinder = hasP2Tinder && !tinderLocked;
    const canWriteP2Selector = hasP2Selector && !selectorLocked;
    const canWriteP2Post3d = hasP2Post3d && !post3dLocked;
    const canWriteP2 = canWriteP2Tinder || canWriteP2Selector || canWriteP2Post3d;

    if ((hasP1Payload || hasP2Payload) && !canWriteP1 && !canWriteP2) {
      if (hasP1Payload && !hasP2Payload) {
        return res.status(403).json({ error: "La phase 1 est verrouillée" });
      }
      if (hasP2Payload && !hasP1Payload) {
        return res.status(403).json({ error: "Cette partie du vote est verrouillée" });
      }
      return res.status(403).json({ error: "Toutes les phases sont verrouillées" });
    }

    const existing = findExistingResponseFile(String(buque), String(famss));
    const filename = existing ? existing.filename : getSafeFileName(String(buque), String(famss));
    const filePath = existing ? existing.filePath : path.join(RESPONSES_DIR, filename);

    let record: any = {};
    if (fs.existsSync(filePath)) {
      try {
        const raw = fs.readFileSync(filePath, "utf-8").trim();
        if (raw) {
          record = JSON.parse(raw);
        }
      } catch {
        record = {};
      }
    }

    const now = new Date().toISOString();
    // Preserve original canonical casing
    record.buque = record.buque || String(buque).trim();
    record.famss = record.famss || String(famss).trim();

    // Update Phase 1 per unlocked step
    if (canWriteP1) {
      if (canWriteP1Answers && answers && typeof answers === "object") {
        if (!surveyLocked && !postSwipeLocked) {
          record.answers = answers;
        } else {
          const prevAnswers =
            record.answers && typeof record.answers === "object" ? { ...record.answers } : {};
          for (const [k, v] of Object.entries(answers)) {
            const isPostKey = k.startsWith("post_");
            if (isPostKey && !postSwipeLocked) {
              prevAnswers[k] = v;
            } else if (!isPostKey && !surveyLocked) {
              prevAnswers[k] = v;
            }
          }
          record.answers = prevAnswers;
        }
      }
      if (canWriteP1Swipes) {
        if (swipes !== undefined) record.swipes = swipes;
        if (superlikeNotes !== undefined) record.superlikeNotes = superlikeNotes;
      }
      record.submittedAt = record.submittedAt || now;
      record.updatedAt = now;
    }

    // Update Phase 2 per unlocked step (preserving locked parts on disk)
    if (canWriteP2) {
      if (canWriteP2Tinder) {
        if (voteSwipes !== undefined) record.voteSwipes = voteSwipes;
        if (voteSuperlikeNotes !== undefined) record.voteSuperlikeNotes = voteSuperlikeNotes;
      }
      if (canWriteP2Selector && builds !== undefined) {
        record.builds = Array.isArray(builds) ? builds.slice(0, MAX_BUILDS_PER_USER) : [];
      }
      if (canWriteP2Post3d && voteAnswers !== undefined) {
        record.voteAnswers = voteAnswers;
      }
      record.voteSubmittedAt = record.voteSubmittedAt || now;
      record.voteUpdatedAt = now;
    }

    try {
      writeJsonAtomic(filePath, record);
      return res.json({
        success: true,
        ok: true,
        message: "Réponses enregistrées avec succès !",
        data: record,
      });
    } catch (err) {
      console.error("Erreur écriture réponse:", err);
      return res.status(500).json({ error: "Erreur lors de la sauvegarde du fichier" });
    }
  });

  // 5b. Admin endpoint (Echo 151 only) — live lock/unlock of phases & individual steps
  app.post("/api/admin/workflow", (req, res) => {
    const { buque, famss, workflow: incomingWorkflow, reset } = req.body || {};
    if (!isAdminIdentity(String(buque || ""), String(famss || ""))) {
      return res
        .status(403)
        .json({ error: "Accès réservé à l'administrateur (Echo 151)" });
    }

    try {
      if (reset === true) {
        if (fs.existsSync(WORKFLOW_OVERRIDES_FILE)) {
          fs.unlinkSync(WORKFLOW_OVERRIDES_FILE);
        }
        return res.json({ success: true, workflow: getWorkflowConfig() });
      }

      const current = getWorkflowConfig();
      const raw = incomingWorkflow && typeof incomingWorkflow === "object" ? incomingWorkflow : {};

      const activePhase: "phase1" | "phase2" | "bilan" =
        raw.activePhase === "phase1" || raw.activePhase === "phase2" || raw.activePhase === "bilan"
          ? raw.activePhase
          : current.activePhase;

      const defaultBilan: "phase1" | "phase2" =
        raw.defaultBilan === "phase1" || raw.defaultBilan === "phase2"
          ? raw.defaultBilan
          : current.defaultBilan;

      const nextStepLocks: Record<LockableStepId, boolean> = { ...current.stepLocks };
      if (raw.stepLocks && typeof raw.stepLocks === "object") {
        for (const stepId of ALL_LOCKABLE_STEPS) {
          if (typeof raw.stepLocks[stepId] === "boolean") {
            nextStepLocks[stepId] = raw.stepLocks[stepId];
          }
        }
      }

      const rawP1 = raw.phases?.phase1;
      const rawP2 = raw.phases?.phase2;

      // If caller updated stepLocks, keep phase.locked true iff all steps of that phase are locked
      const p1Locked =
        raw.stepLocks !== undefined
          ? PHASE1_STEPS.every((s) => nextStepLocks[s])
          : typeof rawP1?.locked === "boolean"
            ? rawP1.locked
            : current.phases.phase1.locked;

      const p2Locked =
        raw.stepLocks !== undefined
          ? PHASE2_STEPS.every((s) => nextStepLocks[s])
          : typeof rawP2?.locked === "boolean"
            ? rawP2.locked
            : current.phases.phase2.locked;

      if (raw.stepLocks === undefined && typeof rawP1?.locked === "boolean") {
        for (const s of PHASE1_STEPS) nextStepLocks[s] = rawP1.locked;
      }
      if (raw.stepLocks === undefined && typeof rawP2?.locked === "boolean") {
        for (const s of PHASE2_STEPS) nextStepLocks[s] = rawP2.locked;
      }

      const nextOverrides: WorkflowConfig = {
        activePhase,
        phases: {
          phase1: {
            label:
              typeof rawP1?.label === "string" && rawP1.label
                ? rawP1.label
                : current.phases.phase1.label,
            enabled:
              typeof rawP1?.enabled === "boolean"
                ? rawP1.enabled
                : current.phases.phase1.enabled,
            locked: p1Locked,
          },
          phase2: {
            label:
              typeof rawP2?.label === "string" && rawP2.label
                ? rawP2.label
                : current.phases.phase2.label,
            enabled:
              typeof rawP2?.enabled === "boolean"
                ? rawP2.enabled
                : current.phases.phase2.enabled,
            locked: p2Locked,
          },
        },
        defaultBilan,
        stepLocks: nextStepLocks,
        guestModeEnabled:
          typeof raw.guestModeEnabled === "boolean"
            ? raw.guestModeEnabled
            : current.guestModeEnabled,
      };

      writeJsonAtomic(WORKFLOW_OVERRIDES_FILE, nextOverrides);
      return res.json({ success: true, workflow: getWorkflowConfig() });
    } catch (err) {
      console.error("Erreur mise à jour workflow admin:", err);
      return res.status(500).json({ error: "Erreur sauvegarde configuration admin" });
    }
  });

  // 6. Phase 1 stats ONLY (Sondage initial)
  app.get("/api/stats", (_req, res) => {
    try {
      const targetAudience = getTargetAudience();
      const allResponses = readAllResponses().filter(hasPhase1Data);
      const responses = deduplicateResponses(allResponses, "updatedAt");

      const questionStats: Record<string, Record<string, number>> = {};
      const textResponses: Record<string, Array<{ buque: string; famss: string; text: string }>> =
        {};
      const superlikeHighlights: Array<{
        buque: string;
        famss: string;
        photoId: string;
        element: string;
        reason: string;
      }> = [];
      const photoStats: Record<
        string,
        { like: number; superlike: number; dislike: number; score: number }
      > = {};

      const respondents = responses
        .map((r) => ({
          buque: r.buque,
          famss: r.famss,
          updatedAt: r.updatedAt || r.submittedAt || "",
          hasAnswers: Object.keys(r.answers || {}).length > 0,
          hasSwipes: Object.keys(r.swipes || {}).length > 0,
        }))
        .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());

      for (const r of responses) {
        if (r.answers) {
          for (const [qId, ans] of Object.entries(r.answers)) {
            if (!questionStats[qId]) questionStats[qId] = {};
            if (Array.isArray(ans)) {
              for (const item of ans) {
                questionStats[qId][item] = (questionStats[qId][item] || 0) + 1;
              }
            } else if (typeof ans === "string" && ans.trim()) {
              questionStats[qId][ans] = (questionStats[qId][ans] || 0) + 1;
              if (!textResponses[qId]) textResponses[qId] = [];
              textResponses[qId].push({
                buque: r.buque || "PG",
                famss: r.famss || "",
                text: ans.trim(),
              });
            }
          }
        }

        if (r.superlikeNotes) {
          for (const [photoId, note] of Object.entries(r.superlikeNotes as Record<string, any>)) {
            if (note && (note.element || note.reason)) {
              superlikeHighlights.push({
                buque: r.buque || "PG",
                famss: r.famss || "",
                photoId,
                element: note.element || "Coup de cœur",
                reason: note.reason || "",
              });
            }
          }
        }

        if (r.swipes) {
          for (const [photoId, vote] of Object.entries(r.swipes)) {
            if (!photoStats[photoId]) {
              photoStats[photoId] = { like: 0, superlike: 0, dislike: 0, score: 0 };
            }
            if (vote === "superlike") {
              photoStats[photoId].superlike += 1;
              photoStats[photoId].score += 2;
            } else if (vote === "like") {
              photoStats[photoId].like += 1;
              photoStats[photoId].score += 1;
            } else if (vote === "dislike") {
              photoStats[photoId].dislike += 1;
              photoStats[photoId].score -= 1;
            }
          }
        }
      }

      return res.json({
        totalResponses: responses.length,
        targetAudience,
        completionRate: Math.min(100, Math.round((responses.length / targetAudience) * 100)),
        questionStats,
        photoStats,
        respondents,
        textResponses,
        superlikeHighlights,
      });
    } catch (err) {
      console.error("Erreur calcul stats Phase 1:", err);
      return res.status(500).json({ error: "Erreur calcul statistiques Phase 1" });
    }
  });

  // 7. Phase 2 stats ONLY (Premier Vote & Sélectionneur 3D)
  app.get("/api/vote-stats", (_req, res) => {
    try {
      const catalog = scanCatalog();
      const targetAudience = catalog.totalPromoTarget;
      const allResponses = readAllResponses().filter(hasPhase2Data);
      const responses = deduplicateResponses(allResponses, "voteUpdatedAt");

      interface PropStatEntry {
        id: string;
        name: string;
        url: string;
        likes: number;
        superlikes: number;
        dislikes: number;
        totalVotes: number;
        score: number;
        approvalRate: number;
        notes: Array<{ buque: string; famss: string; comment: string }>;
      }

      const propMap = new Map<string, PropStatEntry>(
        catalog.propositions.map((p) => [
          p.id,
          {
            id: p.id,
            name: p.name,
            url: p.url,
            likes: 0,
            superlikes: 0,
            dislikes: 0,
            totalVotes: 0,
            score: 0,
            approvalRate: 0,
            notes: [],
          },
        ])
      );

      const countPart = (
        items: Array<{ id: string; name: string }>,
        extractor: (build: any) => string[]
      ) => {
        const counts = new Map<string, number>();
        for (const item of items) counts.set(item.id, 0);

        let totalSelections = 0;
        for (const r of responses) {
          const builds = Array.isArray(r.builds) ? r.builds : [];
          for (const b of builds) {
            for (const id of extractor(b)) {
              if (id && counts.has(id)) {
                counts.set(id, (counts.get(id) || 0) + 1);
                totalSelections++;
              }
            }
          }
        }

        return items
          .map((item) => {
            const count = counts.get(item.id) || 0;
            return {
              id: item.id,
              name: item.name,
              count,
              percentage: totalSelections > 0 ? Math.round((count / totalSelections) * 100) : 0,
            };
          })
          .sort((a, b) => b.count - a.count);
      };

      const nameLookup = new Map<string, string>();
      for (const p of [
        ...catalog.selectionneur.anneau,
        ...catalog.selectionneur.tige,
        ...catalog.selectionneur.panneton,
        ...catalog.textures,
      ]) {
        nameLookup.set(p.id, p.name);
      }

      const comboMap = new Map<
        string,
        {
          key: string;
          anneauId: string;
          tigeId: string;
          pannetonId: string;
          woodMode: "uniform" | "per_part";
          woods: {
            uniform?: string;
            anneau?: string;
            tige?: string;
            panneton?: string;
          };
          anneauName: string;
          tigeName: string;
          pannetonName: string;
          woodSummary: string;
          count: number;
          voters: string[];
        }
      >();

      let totalBuildsSaved = 0;

      for (const r of responses) {
        const voteSwipes = r.voteSwipes || {};
        const voteNotes = r.voteSuperlikeNotes || {};
        for (const [propId, vote] of Object.entries(voteSwipes)) {
          const stat = propMap.get(propId);
          if (!stat) continue;
          if (vote === "like") stat.likes++;
          else if (vote === "superlike") stat.superlikes++;
          else if (vote === "dislike") stat.dislikes++;
        }
        for (const [propId, noteObj] of Object.entries(voteNotes) as Array<[string, any]>) {
          const stat = propMap.get(propId);
          if (stat && noteObj?.comment?.trim()) {
            stat.notes.push({
              buque: r.buque,
              famss: r.famss,
              comment: noteObj.comment.trim(),
            });
          }
        }

        const builds = Array.isArray(r.builds) ? r.builds : [];
        for (const b of builds) {
          totalBuildsSaved++;
          const isPerPart = b.woodMode === "per_part";
          const fallbackWood =
            b.woods?.uniform || b.woods?.anneau || b.woods?.tige || b.woods?.panneton || "";
          const resolvedWoods = isPerPart
            ? {
                anneau: b.woods?.anneau || fallbackWood,
                tige: b.woods?.tige || fallbackWood,
                panneton: b.woods?.panneton || fallbackWood,
              }
            : {
                anneau: fallbackWood,
                tige: fallbackWood,
                panneton: fallbackWood,
              };

          const allSameWood =
            resolvedWoods.anneau === resolvedWoods.tige &&
            resolvedWoods.tige === resolvedWoods.panneton;
          const normalizedWoodMode: "uniform" | "per_part" = allSameWood ? "uniform" : "per_part";
          const normalizedWoods =
            normalizedWoodMode === "uniform"
              ? { uniform: resolvedWoods.anneau }
              : {
                  anneau: resolvedWoods.anneau,
                  tige: resolvedWoods.tige,
                  panneton: resolvedWoods.panneton,
                };

          const woodDesc =
            normalizedWoodMode === "uniform"
              ? nameLookup.get(resolvedWoods.anneau) || "Bois"
              : [
                  nameLookup.get(resolvedWoods.anneau),
                  nameLookup.get(resolvedWoods.tige),
                  nameLookup.get(resolvedWoods.panneton),
                ]
                  .filter(Boolean)
                  .join(" / ") || "Mixte";

          const comboKey = `${b.anneau}|${b.tige}|${b.panneton}|${resolvedWoods.anneau}|${resolvedWoods.tige}|${resolvedWoods.panneton}`;
          const existing = comboMap.get(comboKey);
          const voterLabel = `${r.buque} ${r.famss}`;
          if (existing) {
            existing.count++;
            if (!existing.voters.includes(voterLabel)) {
              existing.voters.push(voterLabel);
            }
          } else {
            comboMap.set(comboKey, {
              key: comboKey,
              anneauId: b.anneau,
              tigeId: b.tige,
              pannetonId: b.panneton,
              woodMode: normalizedWoodMode,
              woods: normalizedWoods,
              anneauName: nameLookup.get(b.anneau) || b.anneau,
              tigeName: nameLookup.get(b.tige) || b.tige,
              pannetonName: nameLookup.get(b.panneton) || b.panneton,
              woodSummary: woodDesc,
              count: 1,
              voters: [voterLabel],
            });
          }
        }
      }

      const propositionRanking = Array.from(propMap.values())
        .map((s) => {
          const totalVotes = s.likes + s.superlikes + s.dislikes;
          const positive = s.likes + s.superlikes;
          return {
            ...s,
            totalVotes,
            score: s.likes + s.superlikes * 2,
            approvalRate: totalVotes > 0 ? Math.round((positive / totalVotes) * 100) : 0,
          };
        })
        .sort((a, b) => b.score - a.score || b.approvalRate - a.approvalRate);

      const partStats = {
        anneau: countPart(catalog.selectionneur.anneau, (b) => [b.anneau]),
        tige: countPart(catalog.selectionneur.tige, (b) => [b.tige]),
        panneton: countPart(catalog.selectionneur.panneton, (b) => [b.panneton]),
        textures: countPart(catalog.textures, (b) => {
          if (b.woodMode === "uniform") return b.woods?.uniform ? [b.woods.uniform] : [];
          return [b.woods?.anneau, b.woods?.tige, b.woods?.panneton].filter(Boolean);
        }),
      };

      const topCombos = Array.from(comboMap.values())
        .sort((a, b) => b.count - a.count)
        .slice(0, 10);

      const questionStats: Record<string, Record<string, number>> = {};
      const textResponses: Record<string, Array<{ buque: string; famss: string; text: string }>> =
        {};

      for (const r of responses) {
        if (r.voteAnswers && typeof r.voteAnswers === "object") {
          for (const [qId, ans] of Object.entries(r.voteAnswers)) {
            if (!questionStats[qId]) questionStats[qId] = {};
            if (Array.isArray(ans)) {
              for (const item of ans) {
                questionStats[qId][item] = (questionStats[qId][item] || 0) + 1;
              }
            } else if (typeof ans === "string" && ans.trim()) {
              questionStats[qId][ans] = (questionStats[qId][ans] || 0) + 1;
              if (!textResponses[qId]) textResponses[qId] = [];
              textResponses[qId].push({
                buque: r.buque || "PG",
                famss: r.famss || "",
                text: ans.trim(),
              });
            }
          }
        }
      }

      const respondents = responses
        .map((r) => ({
          buque: r.buque,
          famss: r.famss,
          voteUpdatedAt: r.voteUpdatedAt || r.voteSubmittedAt || "",
          swipesCount: Object.keys(r.voteSwipes || {}).length,
          buildsCount: Array.isArray(r.builds) ? r.builds.length : 0,
        }))
        .sort(
          (a, b) =>
            new Date(b.voteUpdatedAt).getTime() - new Date(a.voteUpdatedAt).getTime()
        );

      return res.json({
        totalResponses: responses.length,
        totalPromoTarget: targetAudience,
        totalBuildsSaved,
        propositionRanking,
        partStats,
        topCombos,
        questionStats,
        textResponses,
        respondents,
      });
    } catch (err) {
      console.error("Erreur calcul stats Phase 2:", err);
      return res.status(500).json({ error: "Erreur calcul statistiques Phase 2" });
    }
  });

  // 8. Exports (App 1 array format & App 2 wrapped format, with optional ?phase=1|2)
  app.get("/api/export", (req, res) => {
    try {
      const phase = String(req.query.phase || "");
      let responses = readAllResponses();
      if (phase === "1") responses = responses.filter(hasPhase1Data);
      else if (phase === "2") responses = responses.filter(hasPhase2Data);

      const filename =
        phase === "1"
          ? "reponses_cle_dex_225_phase1_sondage.json"
          : phase === "2"
            ? "reponses_cle_dex_225_phase2_vote.json"
            : "reponses_cle_dex_225.json";

      res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);
      res.setHeader("Content-Type", "application/json; charset=utf-8");
      return res.send(JSON.stringify(responses, null, 2));
    } catch {
      return res.status(500).json({ error: "Erreur export" });
    }
  });

  app.get("/api/export-responses", (req, res) => {
    try {
      const phase = String(req.query.phase || "");
      const all = readAllResponses();
      const phase1Count = all.filter(hasPhase1Data).length;
      const phase2Count = all.filter(hasPhase2Data).length;

      let responses = all;
      if (phase === "1") responses = all.filter(hasPhase1Data);
      else if (phase === "2") responses = all.filter(hasPhase2Data);

      const filename =
        phase === "1"
          ? "reponses_cle_dex_225_phase1_sondage.json"
          : phase === "2"
            ? "reponses_cle_dex_225_phase2_premier_vote.json"
            : "reponses_cle_dex_225_complet.json";

      res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);
      res.setHeader("Content-Type", "application/json; charset=utf-8");
      return res.send(
        JSON.stringify(
          {
            exportedAt: new Date().toISOString(),
            count: responses.length,
            phase1Count,
            phase2Count,
            responses,
          },
          null,
          2
        )
      );
    } catch {
      return res.status(500).json({ error: "Erreur export" });
    }
  });

  // 9. CSV Export (Excel FR friendly: UTF-8 BOM + semicolon separator)
  app.get("/api/export-csv", (req, res) => {
    try {
      const phase = String(req.query.phase || "2");
      const catalog = scanCatalog();
      const nameLookup = new Map<string, string>();
      for (const item of [
        ...catalog.propositions,
        ...catalog.selectionneur.anneau,
        ...catalog.selectionneur.tige,
        ...catalog.selectionneur.panneton,
        ...catalog.textures,
      ]) {
        nameLookup.set(item.id, item.name);
      }

      const csvEscape = (value: unknown): string => {
        const str = String(value ?? "").replace(/\r?\n/g, " ");
        if (str.includes(";") || str.includes('"') || str.includes("\n")) {
          return `"${str.replace(/"/g, '""')}"`;
        }
        return str;
      };

      const allResponses = readAllResponses().filter(hasPhase2Data);
      const responses = deduplicateResponses(allResponses, "voteUpdatedAt").sort(
        (a, b) =>
          new Date(b.voteUpdatedAt || b.voteSubmittedAt || 0).getTime() -
          new Date(a.voteUpdatedAt || a.voteSubmittedAt || 0).getTime()
      );

      const post3dQuestions = (readSurveyConfigRaw()?.questions || []).filter(
        (q: any) => q.phase === "post_3d"
      );

      const header = [
        "Buque",
        "Fam'ss",
        "Dernière MAJ",
        "Votes Tinder",
        "J'aime",
        "Coups de cœur",
        "Écartés",
        "Nb Configs 3D",
        "Config 1",
        "Config 2",
        "Config 3",
        "Commentaires Coups de cœur",
        ...post3dQuestions.map((q: any) => q.title || q.id),
      ];

      const formatBuildCell = (b: any): string => {
        if (!b) return "";
        const anneau = nameLookup.get(b.anneau) || b.anneau || "";
        const tige = nameLookup.get(b.tige) || b.tige || "";
        const panneton = nameLookup.get(b.panneton) || b.panneton || "";
        const wood =
          b.woodMode === "per_part"
            ? [
                nameLookup.get(b.woods?.anneau),
                nameLookup.get(b.woods?.tige),
                nameLookup.get(b.woods?.panneton),
              ]
                .filter(Boolean)
                .join(" / ") || "Mixte"
            : nameLookup.get(b.woods?.uniform) || "Bois";
        const base = `${anneau} / ${tige} / ${panneton} (${wood})`;
        return b.comment ? `${base} — "${b.comment}"` : base;
      };

      const formatAnswerCell = (q: any, voteAnswers: Record<string, any> | undefined): string => {
        if (!voteAnswers) return "";
        const val = voteAnswers[q.id];
        if (!val) return "";
        let text = "";
        if (Array.isArray(val)) {
          text = val
            .map((v) => q.options?.find((o: any) => o.value === v)?.label || v)
            .join(", ");
        } else if (typeof val === "string") {
          text = q.options?.find((o: any) => o.value === val)?.label || val.trim();
        }
        const autre = voteAnswers[`${q.id}_autre`];
        if (autre && String(autre).trim()) {
          text = text ? `${text} (${String(autre).trim()})` : String(autre).trim();
        }
        return text;
      };

      const rows = responses.map((r) => {
        const voteSwipes = Object.values(r.voteSwipes || {});
        const likes = voteSwipes.filter((v) => v === "like").length;
        const superlikes = voteSwipes.filter((v) => v === "superlike").length;
        const dislikes = voteSwipes.filter((v) => v === "dislike").length;
        const builds = Array.isArray(r.builds) ? r.builds : [];

        const notesList = Object.entries(
          (r.voteSuperlikeNotes || {}) as Record<string, { comment?: string }>
        )
          .filter(([, n]) => n && n.comment && String(n.comment).trim())
          .map(([propId, n]) => `${nameLookup.get(propId) || propId}: ${String(n.comment).trim()}`)
          .join(" | ");

        return [
          r.buque || "",
          r.famss || "",
          r.voteUpdatedAt || r.voteSubmittedAt || "",
          voteSwipes.length,
          likes,
          superlikes,
          dislikes,
          builds.length,
          formatBuildCell(builds[0]),
          formatBuildCell(builds[1]),
          formatBuildCell(builds[2]),
          notesList,
          ...post3dQuestions.map((q: any) => formatAnswerCell(q, r.voteAnswers)),
        ]
          .map(csvEscape)
          .join(";");
      });

      const csvContent = "\uFEFF" + [header.map(csvEscape).join(";"), ...rows].join("\r\n");
      const filename =
        phase === "2"
          ? "reponses_cle_dex_225_phase2.csv"
          : "reponses_cle_dex_225.csv";

      res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);
      res.setHeader("Content-Type", "text/csv; charset=utf-8");
      return res.send(csvContent);
    } catch (err) {
      console.error("Erreur export CSV:", err);
      return res.status(500).json({ error: "Erreur export CSV" });
    }
  });

  // Vite middleware or production static build
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.join(ROOT_DIR, "dist");
    app.use(express.static(distDir));
    app.get("*", (_req, res) => {
      res.sendFile(path.join(distDir, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Serveur Clé d'Ex 225 (Complet) démarré sur http://localhost:${PORT}`);
  });
}

startServer();
