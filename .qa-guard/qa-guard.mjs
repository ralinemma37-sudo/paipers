/**
 * AF-04-B — garde opérateur QA-A (Supabase, EAS, Vercel). Protection contre les ERREURS d'opérateur, en complément
 * de comptes, droits et identifiants séparés ; ce n'est pas une barrière absolue (un chemin absolu vers un outil, un
 * autre terminal ou un jeton global la contournent).
 *
 * Usage : node .qa-guard/qa-guard.mjs <outil> [arguments…]   (appelé par .qa-guard/bin/* et par les scripts npm)
 *         node .qa-guard/qa-guard.mjs --check-args <arguments…>  (code 0 si l'invocation n'est pas dangereuse)
 * Politique AF-04-B : toute commande Supabase, EAS ou Vercel est REFUSÉE. Aucune n'est transmise à l'outil réel, même
 * avec une approbation locale : la transmission contrôlée relèvera d'une autorisation ultérieure.
 */
import { existsSync } from "node:fs";
import { basename, dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

export const GUARDED_TOOLS = Object.freeze(["supabase", "eas", "vercel"]);
const GUARDED_PACKAGES = Object.freeze(["supabase", "eas-cli", "vercel", "@expo/eas-cli"]);

/** Nom d'outil normalisé (chemin absolu, extension Windows, version npm « outil@x » retirés). */
export function normalizeToolName(arg) {
  if (typeof arg !== "string") return "";
  let name = basename(arg.replace(/\\/g, "/")).toLowerCase();
  name = name.replace(/\.(cmd|exe|bat|ps1|js|mjs|cjs)$/, "");
  if (name.startsWith("@")) return arg.toLowerCase().replace(/@[^@/]*$/, "");
  return name.replace(/@.*$/, "");
}

/** Vrai si une liste d'arguments (npx, npm exec, pnpm dlx, yarn dlx, node …) lance un outil gardé. */
export function isDangerousInvocation(args) {
  for (const a of Array.isArray(args) ? args : []) {
    const n = normalizeToolName(a);
    if (GUARDED_TOOLS.indexOf(n) !== -1 || GUARDED_PACKAGES.indexOf(n) !== -1) return true;
    if (/(^|[\\/])node_modules[\\/](supabase|eas-cli|vercel)([\\/]|$)/i.test(String(a))) return true;
  }
  return false;
}

/** Décision pour un outil gardé : toujours un refus dans AF-04-B (avec le motif). */
export function decideGuardedCommand(tool, args, options) {
  const name = normalizeToolName(tool);
  if (GUARDED_TOOLS.indexOf(name) === -1) return { allowed: false, reason: "outil_non_gere" };
  const approvalPresent = Boolean(options && options.approvalFile && existsSync(options.approvalFile));
  if (!approvalPresent) return { allowed: false, reason: "aucune_cible_approuvee" };
  return { allowed: false, reason: "transmission_non_autorisee_af04b" };
}

const isMain = Boolean(process.argv[1]) && resolve(process.argv[1]).toLowerCase() === fileURLToPath(import.meta.url).toLowerCase();
if (isMain) {
  const argv = process.argv.slice(2);
  if (argv[0] === "--check-args") {
    process.exit(isDangerousInvocation(argv.slice(1)) ? 3 : 0);
  }
  const approvalFile = join(dirname(fileURLToPath(import.meta.url)), "approved-target.json");
  const decision = decideGuardedCommand(argv[0], argv.slice(1), { approvalFile });
  console.error(`[QA-A garde] REFUS « ${normalizeToolName(argv[0]) || "?"} » : ${decision.reason}. Aucune commande transmise.`);
  process.exit(3);
}
