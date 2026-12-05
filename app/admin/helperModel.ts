import { canNavigateAdmin } from "../../lib/adminNavigationAccess";
import type { PlatformAccessRole } from "../../lib/platformCapabilities";
import { adminDestination, adminNavigation } from "./navigation";

const workflowPaths = [
  "/admin/support", "/admin/organizations", "/admin/onboarding", "/admin/billing",
  "/admin/health", "/admin/catalog-templates", "/admin/security",
];

const contextPaths: Record<string, string[]> = {
  "/admin": workflowPaths,
  "/admin/support": ["/admin/organizations", "/admin/users", "/admin/onboarding"],
  "/admin/organizations": ["/admin/onboarding", "/admin/users", "/admin/support"],
  "/admin/users": ["/admin/organizations", "/admin/support", "/admin/onboarding"],
  "/admin/onboarding": ["/admin/organizations", "/admin/support", "/admin/catalog-templates"],
  "/admin/billing": ["/admin/revenue", "/admin/organizations", "/admin/integrations"],
  "/admin/revenue": ["/admin/billing", "/admin/analytics"],
  "/admin/health": ["/admin/operations", "/admin/integrations", "/admin/alerts"],
  "/admin/catalog-templates": ["/admin/catalog-readiness", "/admin/organizations"],
  "/admin/security": ["/admin/sessions", "/admin/access", "/admin/audit-log"],
};

export function isTenantSupportWorkspace(path: string) {
  return /^\/admin\/organizations\/[^/]+\/support\/?$/.test(path);
}

export function getPlatformHelper(role: PlatformAccessRole, pathname: string, query = "") {
  const destinations = adminNavigation.flatMap(group => group.links);
  const allowed = destinations.filter(destination => canNavigateAdmin(role, destination.href));
  const current = adminDestination(pathname);
  const byPath = new Map(allowed.map(destination => [destination.href, destination]));
  const candidates = contextPaths[current?.href || "/admin"] || workflowPaths;
  const suggested = [...candidates, ...workflowPaths, ...allowed.map(d => d.href)]
    .filter((href, index, all) => all.indexOf(href) === index && href !== current?.href)
    .flatMap(href => {const destination = byPath.get(href); return destination ? [destination] : [];})
    .slice(0, 4);
  const terms = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const groups = adminNavigation.map(group => ({
    name: group.name,
    links: group.links.filter(d => byPath.has(d.href) && terms.every(term => (d.label + " " + d.description).toLowerCase().includes(term))),
  })).filter(group => group.links.length);
  return {current: current && byPath.has(current.href) ? current.label : "Platform workspace", suggested, groups};
}
