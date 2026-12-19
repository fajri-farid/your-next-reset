/**
 * Public repository safety guard.
 *
 * Scans staged files (when Git is present) and tracked source/config directories
 * for accidental secrets, forbidden credential files, unsafe NEXT_PUBLIC_ keys,
 * and local machine paths before changes are committed or published.
 */
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const ROOT_DIR = process.cwd();


const FORBIDDEN_STAGED_PATTERNS = [
  {
    name: "environment file",
    test: (relPath) => {
      const base = path.posix.basename(relPath);
      return /^\.env(\..+)?$/i.test(base) && !/^\.env\.example$/i.test(base);
    },
  },
  {
    name: "Firebase Admin SDK credential JSON",
    test: (relPath) => /firebase-adminsdk.*\.json$/i.test(path.posix.basename(relPath)),
  },
  {
    name: "service account JSON",
    test: (relPath) =>
      /(?:serviceAccount|credentials).*\.json$/i.test(path.posix.basename(relPath)),
  },
  {
    name: "google-services.json",
    test: (relPath) => /^google-services\.json$/i.test(path.posix.basename(relPath)),
  },
  {
    name: "private key or certificate",
    test: (relPath) => /\.(pem|key|p12|pfx)$/i.test(path.posix.basename(relPath)),
  },
];

const INTERNAL_DIR_TOKEN = [".", "agents", "/"].join("");
const WORKSPACE_PREFIX_TOKEN = ["nextreset", "-", "webapp", "/"].join("");
const PEM_PRIVATE_KEY_REGEX = /-----BEGIN (?:[A-Z0-9 -]+ )?PRIVATE KEY-----/;
const BINARY_EXTENSIONS = new Set([
  ".png",
  ".jpg",
  ".jpeg",
  ".gif",
  ".webp",
  ".ico",
  ".woff",
  ".woff2",
  ".ttf",
  ".otf",
  ".pdf",
]);

const CONTENT_PATTERNS = [
  {
    label: "PEM private key",
    regex: PEM_PRIVATE_KEY_REGEX,
  },
  {
    label: "Hardcoded Google API key",
    regex: /AIza[0-9A-Za-z_-]{20,}/,
  },
  {
    label: "Hardcoded secret key (sk-...)",
    regex: /sk-[A-Za-z0-9]{20,}/,
  },
  {
    label: "Hardcoded GitHub token (ghp_...)",
    regex: /ghp_[A-Za-z0-9]{20,}/,
  },
  {
    label: "Sensitive NEXT_PUBLIC_ variable",
    // Firebase Web SDK apiKey is a public client identifier (security is enforced via
    // E2EE + Firestore Security Rules + App Check), while hardcoded AIza... values remain blocked.
    testLine: (line) =>
      /NEXT_PUBLIC_(?!FIREBASE_API_KEY\b)[A-Z0-9_]*(?:SECRET|PRIVATE|SERVICE_ROLE|ADMIN_EMAIL|API_KEY)/.test(
        line,
      ),
  },
  {
    label: "Local machine path or internal reference",
    testLine: (line) =>
      /(?:C:\\Users\\|[E]:[\\/]+[^\\|]|\/Users\/|\/home\/[a-z0-9_-]+\/)/.test(line) ||
      line.includes(INTERNAL_DIR_TOKEN) ||
      line.includes(WORKSPACE_PREFIX_TOKEN),
  },
];

function collectFilesRecursively(dirPath, results) {
  if (!fs.existsSync(dirPath)) {
    return;
  }

  for (const entry of fs.readdirSync(dirPath, { withFileTypes: true })) {
    const fullPath = path.join(dirPath, entry.name);
    if (entry.isDirectory()) {
      if (
        entry.name === "node_modules" ||
        entry.name === ".next" ||
        entry.name === ".git" ||
        entry.name === "out" ||
        entry.name === "build" ||
        entry.name === "coverage"
      ) {
        continue;
      }
      collectFilesRecursively(fullPath, results);
    } else if (entry.isFile()) {
      const ext = path.extname(entry.name).toLowerCase();
      if (!BINARY_EXTENSIONS.has(ext)) {
        results.push(fullPath);
      }
    }
  }
}

function getStagedFiles() {
  if (process.argv.includes("--files-only")) return [];
  if (!fs.existsSync(path.join(ROOT_DIR, ".git"))) return [];
  // A failed Git command must fail the hook instead of silently skipping the index.
  return execFileSync("git", ["diff", "--cached", "--name-only", "--diff-filter=ACMRT", "-z"], {
    cwd: ROOT_DIR,
    encoding: "utf8",
  }).split("\0").filter(Boolean);
}

function main() {
  const findings = [];

  let scannedCount = 0;

  function scan(relPath, content) {
    scannedCount += 1;
    content.split(/\r?\n/).forEach((line, index) => {
      for (const pattern of CONTENT_PATTERNS) {
        if (pattern.regex ? pattern.regex.test(line) : pattern.testLine(line)) {
          findings.push(`${pattern.label} detected in ${relPath}:${index + 1}`);
        }
      }
    });
  }

  for (const stagedPath of getStagedFiles()) {
    const normalized = stagedPath.replace(/\\/g, "/");
    // Partial staging can leave a secret in the index after the working file was fixed.
    if (!BINARY_EXTENSIONS.has(path.extname(normalized).toLowerCase())) {
      const content = execFileSync("git", ["show", ":" + stagedPath], {
        encoding: "utf8", maxBuffer: 16 * 1024 * 1024, stdio: ["ignore", "pipe", "inherit"],
      });
      scan("index/" + normalized, content);
    }
    for (const rule of FORBIDDEN_STAGED_PATTERNS) {
      if (rule.test(normalized)) {
        findings.push(`Staged forbidden ${rule.name}: ${normalized}`);
      }
    }
  }

  const targetFiles = [];
  collectFilesRecursively(path.join(ROOT_DIR, "src"), targetFiles);
  collectFilesRecursively(path.join(ROOT_DIR, "scripts"), targetFiles);
  collectFilesRecursively(path.join(ROOT_DIR, "docs"), targetFiles);
  collectFilesRecursively(path.join(ROOT_DIR, "public"), targetFiles);
  for (const hook of ["pre-commit", "commit-msg"]) {
    const file = path.join(ROOT_DIR, ".husky", hook);
    if (fs.existsSync(file)) targetFiles.push(file);
  }
  collectFilesRecursively(path.join(ROOT_DIR, ".github"), targetFiles);

  for (const rootFile of [
    ".env.example",
    "tsconfig.json",
    "pnpm-lock.yaml",
    "package.json",
    "pnpm-workspace.yaml",
    "vitest.config.mts",
    "commitlint.config.mjs",
    "next.config.ts",
    "eslint.config.mjs",
    "vercel.json",
    "firestore.rules",
    "CHANGELOG.md",
    "README.md",
  ]) {
    const absPath = path.join(ROOT_DIR, rootFile);
    if (fs.existsSync(absPath)) {
      targetFiles.push(absPath);
    }
  }

  for (const filePath of targetFiles) {
    const relPath = path.relative(ROOT_DIR, filePath).replaceAll("\\", "/");
    scan(relPath, fs.readFileSync(filePath, "utf8"));
  }

  if (findings.length > 0) {
    console.error("Public repo security check failed:");
    for (const finding of findings) {
      console.error(` - ${finding}`);
    }
    process.exit(1);
  }

  console.log(`Public repo security check passed (${scannedCount} files scanned, 0 findings).`);
}

main();
