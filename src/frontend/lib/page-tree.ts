import type { PageListItem } from "@/shared/types/api";

export const UNTITLED = "Untitled page";

export interface PageNode extends PageListItem {
  children: PageNode[];
}

/** Nests the pages. One whose parent isn't in the list goes to the top level. */
export function buildPageTree(pages: PageListItem[]): PageNode[] {
  const nodes = new Map<string, PageNode>(pages.map((p) => [p.id, { ...p, children: [] }]));
  const roots: PageNode[] = [];
  for (const node of nodes.values()) {
    const parent = node.parentId ? nodes.get(node.parentId) : undefined;
    (parent ? parent.children : roots).push(node);
  }
  return roots;
}

/** The pages above this one, from the top level down. */
export function getAncestors(pages: PageListItem[], id: string): PageListItem[] {
  const byId = new Map(pages.map((p) => [p.id, p]));
  const path: PageListItem[] = [];
  let page = byId.get(byId.get(id)?.parentId ?? "");
  while (page && !path.includes(page)) {
    path.unshift(page);
    page = byId.get(page.parentId ?? "");
  }
  return path;
}

/** Where a page can move: anywhere but into itself or the pages under it. */
export function getMoveTargets(pages: PageListItem[], id: string): Array<{ id: string; title: string; depth: number }> {
  const targets: Array<{ id: string; title: string; depth: number }> = [];
  const visit = (nodes: PageNode[], depth: number) => {
    for (const node of nodes) {
      if (node.id === id) continue;
      targets.push({ id: node.id, title: node.title, depth });
      visit(node.children, depth + 1);
    }
  };
  visit(buildPageTree(pages), 0);
  return targets;
}
