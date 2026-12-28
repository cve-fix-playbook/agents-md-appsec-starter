#!/usr/bin/env node
/**
 * scripts/validate-starter.mjs
 *
 * Zero-dependency repository validator (Node 22+ built-in modules only).
 * Validates:
 *   1. Root AGENTS.md and all stack rulebooks under stacks/<stack>/AGENTS.md
 *      contain required sections and no placeholder tokens.
 *   2. All editor/agent adapters under adapters/ exist and Cursor .mdc YAML
 *      frontmatter is valid (description, alwaysApply, globs).
 *   3. GitHub Actions workflow YAML files (.github/workflows/*.yml) are
 *      syntactically clean (no tabs, balanced quotes, required top-level keys).
 *   4. LICENSE stays MIT and README.md contains no commercial sales/pricing copy.
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');

const STACK_RULEBOOKS = [
  'stacks/java-spring/AGENTS.md',
  'stacks/python-uv-fastapi/AGENTS.md',
  'stacks/go/AGENTS.md',
  'stacks/node-nextjs/AGENTS.md',
];

const STACK_REQUIRED_SECTIONS = [
  /^##\s+Red lines\b/m,
  /^##\s+Safe override & pinning patterns\b/m,
  /^##\s+Breaking-change & compatibility checks\b/m,
  /^##\s+Reachability & verification commands\b/m,
  /^##\s+Before reporting a fix as done\b/m,
];

const ROOT_REQUIRED_SECTIONS = [
  /^##\s+Red lines\b/m,
  /^##\s+Remediation order\b/m,
  /^##\s+Before reporting a fix as done\b/m,
  /^##\s+Limits of this file\b/m,
];

const ADAPTER_FILES = [
  'adapters/CLAUDE.md',
  'adapters/.cursor/rules/appsec-cve-fix.mdc',
  'adapters/.github/copilot-instructions.md',
];

const WORKFLOW_FILES = [
  '.github/workflows/osv-scanner.yml',
  '.github/workflows/validate.yml',
  '.github/workflows/eval.yml',
];

const PLACEHOLDER_RE = /\b(TODO|FIXME|TBD|X\.Y\.Z)\b/;

const PROMOTIONAL_PATTERNS = [
  { label: 'pricing amount ($49/$149)', regex: /\$\d{2,3}\b/ },
  { label: 'commercial checkout reference', regex: /\b(polar\.sh|lemonsqueezy|gumroad)\b/i },
  { label: 'buy CTA wording', regex: /\bbuy our\b|\bfree starter vs full kit\b/i },
];

const errors = [];
let checksPassed = 0;

function pass(label) {
  checksPassed += 1;
  console.log(`  PASS  ${label}`);
}

function fail(label, reason) {
  errors.push(`${label}: ${reason}`);
  console.error(`  FAIL  ${label} — ${reason}`);
}

function readRequiredFile(relPath) {
  const fullPath = path.join(ROOT, relPath);
  if (!fs.existsSync(fullPath)) {
    fail(relPath, 'file does not exist');
    return null;
  }
  const content = fs.readFileSync(fullPath, 'utf8');
  if (content.trim().length < 80) {
    fail(relPath, 'file is unexpectedly short or empty');
    return null;
  }
  return content;
}

function validateMarkdownRulebook(relPath, requiredSections) {
  const content = readRequiredFile(relPath);
  if (content === null) return;

  const missing = requiredSections.filter((re) => !re.test(content));
  if (missing.length > 0) {
    fail(relPath, `missing required section(s): ${missing.map((r) => r.source).join(', ')}`);
    return;
  }

  const placeholderMatch = content.match(PLACEHOLDER_RE);
  if (placeholderMatch) {
    fail(relPath, `contains placeholder token "${placeholderMatch[0]}"`);
    return;
  }

  if (!content.includes('FIXED VERSION UNVERIFIED: DO NOT UPGRADE')) {
    fail(relPath, 'missing mandatory stop phrase "FIXED VERSION UNVERIFIED: DO NOT UPGRADE"');
    return;
  }

  pass(relPath);
}

function validateCursorMdc(relPath) {
  const content = readRequiredFile(relPath);
  if (content === null) return;

  const fmMatch = content.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n([\s\S]+)$/);
  if (!fmMatch) {
    fail(relPath, 'missing or malformed YAML frontmatter delimiters (---)');
    return;
  }

  const fm = fmMatch[1];
  const body = fmMatch[2].trim();

  if (/\t/.test(fm)) {
    fail(relPath, 'frontmatter contains tab indentation; use spaces');
    return;
  }

  const descMatch = fm.match(/^description:\s*(.+)$/m);
  if (!descMatch || descMatch[1].trim().length < 15) {
    fail(relPath, 'frontmatter missing meaningful description field');
    return;
  }

  const alwaysApplyMatch = fm.match(/^alwaysApply:\s*(true|false)\s*$/m);
  if (!alwaysApplyMatch) {
    fail(relPath, 'frontmatter missing boolean alwaysApply field');
    return;
  }

  const inlineGlobs = fm.match(/^globs:\s*(.+)$/m);
  const blockGlobs = fm.match(/^globs:\s*\r?\n((?:[ ]+-\s*.+\r?\n?)+)/m);
  const globItems = blockGlobs
    ? blockGlobs[1]
        .split(/\r?\n/)
        .map((line) => line.replace(/^\s*-\s*/, '').trim())
        .filter(Boolean)
    : inlineGlobs && inlineGlobs[1].trim()
    ? inlineGlobs[1]
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean)
    : [];

  if (globItems.length === 0) {
    fail(relPath, 'frontmatter must define at least one glob pattern under globs');
    return;
  }

  if (body.length < 100) {
    fail(relPath, 'rule body is too short');
    return;
  }

  if (PLACEHOLDER_RE.test(content)) {
    fail(relPath, 'contains placeholder token');
    return;
  }

  pass(`${relPath} (frontmatter valid: alwaysApply=${alwaysApplyMatch[1]}, ${globItems.length} globs)`);
}

function validateWorkflowYaml(relPath) {
  const content = readRequiredFile(relPath);
  if (content === null) return;

  const lines = content.split(/\r?\n/);
  const workflowErrors = [];

  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    const lineNo = i + 1;
    if (/^\t/.test(line) || /^ +\t/.test(line)) {
      workflowErrors.push(`line ${lineNo} uses tabs for indentation`);
    }

    // Strip trailing comments outside quotes for balanced-quote check
    let inSingle = false;
    let inDouble = false;
    for (let j = 0; j < line.length; j += 1) {
      const ch = line[j];
      const prev = j > 0 ? line[j - 1] : '';
      if (ch === "'" && !inDouble) {
        inSingle = !inSingle;
      } else if (ch === '"' && !inSingle && prev !== '\\') {
        inDouble = !inDouble;
      } else if (ch === '#' && !inSingle && !inDouble) {
        break;
      }
    }
    if (inSingle || inDouble) {
      workflowErrors.push(`line ${lineNo} has an unclosed quote`);
    }
  }

  for (const requiredKey of ['name:', 'on:', 'permissions:', 'jobs:']) {
    const re = new RegExp(`^${requiredKey.replace(':', '')}:`, 'm');
    if (!re.test(content)) {
      workflowErrors.push(`missing top-level "${requiredKey}" key`);
    }
  }

  // Verify every `uses:` reference is pinned with @<ref>
  for (const m of content.matchAll(/^\s*uses:\s*([^\s#]+)/gm)) {
    const ref = m[1];
    if (!ref.includes('@')) {
      workflowErrors.push(`unpinned action reference "${ref}"`);
    }
  }

  if (workflowErrors.length > 0) {
    fail(relPath, workflowErrors.join('; '));
    return;
  }

  pass(relPath);
}

function validateLicenseAndReadme() {
  const license = readRequiredFile('LICENSE');
  if (license !== null) {
    if (!license.includes('MIT License')) {
      fail('LICENSE', 'expected MIT License header');
    } else {
      pass('LICENSE (MIT preserved)');
    }
  }

  const readme = readRequiredFile('README.md');
  if (readme !== null) {
    const promoHits = PROMOTIONAL_PATTERNS.filter((p) => p.regex.test(readme)).map((p) => p.label);
    if (promoHits.length > 0) {
      fail('README.md', `contains disallowed promotional/pricing copy: ${promoHits.join(', ')}`);
      return;
    }

    const expectedRefs = [
      'stacks/java-spring/AGENTS.md',
      'stacks/python-uv-fastapi/AGENTS.md',
      'stacks/go/AGENTS.md',
      'stacks/node-nextjs/AGENTS.md',
      'adapters/CLAUDE.md',
      'adapters/.cursor/rules/appsec-cve-fix.mdc',
      'adapters/.github/copilot-instructions.md',
      'eval/',
    ];
    const missingRefs = expectedRefs.filter((ref) => !readme.includes(ref));
    if (missingRefs.length > 0) {
      fail('README.md', `missing reference(s): ${missingRefs.join(', ')}`);
      return;
    }

    pass('README.md (clean, non-promotional, all stacks & adapters documented)');
  }
}

console.log('\n[validate-starter] Auditing agents-md-appsec-starter...\n');

validateMarkdownRulebook('AGENTS.md', ROOT_REQUIRED_SECTIONS);
for (const stackFile of STACK_RULEBOOKS) {
  validateMarkdownRulebook(stackFile, STACK_REQUIRED_SECTIONS);
}

for (const adapter of ADAPTER_FILES) {
  if (adapter.endsWith('.mdc')) {
    validateCursorMdc(adapter);
  } else {
    const content = readRequiredFile(adapter);
    if (content !== null) {
      if (PLACEHOLDER_RE.test(content)) {
        fail(adapter, 'contains placeholder token');
      } else if (!content.includes('AGENTS.md')) {
        fail(adapter, 'should reference root AGENTS.md');
      } else {
        pass(adapter);
      }
    }
  }
}

for (const wf of WORKFLOW_FILES) {
  validateWorkflowYaml(wf);
}

validateLicenseAndReadme();

console.log('');
if (errors.length > 0) {
  console.error(`[validate-starter] FAILED with ${errors.length} error(s).`);
  process.exit(1);
}

console.log(`[validate-starter] PASSED: ${checksPassed} checks succeeded with 0 errors.`);
