import { NextRequest } from "next/server";
import { encodePath, github, GithubError, githubHtml, toCommit, withRepo, type RawCommit } from "@/backend/github";
import type { RepoContents, RepoEntry } from "@/shared/types/repo";

interface RawEntry {
  name: string;
  path: string;
  type: string;
  size: number;
}
interface RawFileContent extends RawEntry {
  html_url: string;
  content?: string;
  encoding?: string;
}

const IMAGE_TYPES: Record<string, string> = {
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  gif: "image/gif",
  webp: "image/webp",
  svg: "image/svg+xml",
};

export async function GET(req: NextRequest, context: { params: Promise<{ key: string }> }) {
  return withRepo(context, async ({ repo, meta }): Promise<RepoContents> => {
    const ref = encodeURIComponent(req.nextUrl.searchParams.get("ref") || meta.default_branch);
    const path = encodePath(req.nextUrl.searchParams.get("path") ?? "");
    const found = await github<RawEntry[] | RawFileContent>(`/repos/${repo}/contents/${path}?ref=${ref}`);

    if (Array.isArray(found)) {
      const readmeFile = found.find((e) => e.type === "file" && /^readme(\.(md|markdown|rst|txt))?$/i.test(e.name));
      const [html, commits] = await Promise.all([
        // Neither is worth failing the file list for
        readmeFile ? githubHtml(`/repos/${repo}/contents/${encodePath(readmeFile.path)}?ref=${ref}`).catch(() => null) : null,
        github<RawCommit[]>(`/repos/${repo}/commits?sha=${ref}&path=${path}&per_page=1`).catch(() => []),
      ]);
      return {
        kind: "dir",
        entries: found
          .map((e): RepoEntry => ({ name: e.name, path: e.path, size: e.size, type: e.type === "dir" || e.type === "file" ? e.type : "other" }))
          .sort((a, b) => Number(b.type === "dir") - Number(a.type === "dir") || a.name.localeCompare(b.name)),
        readme: readmeFile && html ? { name: readmeFile.name, html } : null,
        lastCommit: commits[0] ? toCommit(commits[0]) : null,
      };
    }

    if (found.type !== "file") throw new GithubError("This is a link to another place, not a file.", 400);
    const data = found.encoding === "base64" && found.content ? Buffer.from(found.content, "base64") : null;
    const extension = found.name.split(".").pop()?.toLowerCase() ?? "";
    const imageType = IMAGE_TYPES[extension];
    const isText = found.size === 0 || (data !== null && !data.includes(0));
    return {
      kind: "file",
      name: found.name,
      path: found.path,
      size: found.size,
      url: found.html_url,
      text: isText ? (data?.toString("utf8") ?? "") : null,
      html: /^(md|markdown)$/.test(extension) ? await githubHtml(`/repos/${repo}/contents/${path}?ref=${ref}`).catch(() => null) : null,
      image: imageType && data ? `data:${imageType};base64,${data.toString("base64")}` : null,
    };
  });
}
