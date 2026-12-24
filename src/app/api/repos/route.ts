import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import prisma from "@/backend/prisma";
import { requireApiAuth } from "@/backend/auth";
import { getRepoMeta, github, GithubError, githubErrorResponse, githubOwner, githubToken, hasCodeAccess, NO_CODE_ACCESS } from "@/backend/github";
import { denyUnlessProjectRole, getProjectRoles, visibleProjects } from "@/backend/project-access";
import { parseRepoName } from "@/shared/repos";
import { roleAtLeast } from "@/shared/roles";
import type { RepoListDTO, RepoListItem } from "@/shared/types/repo";

const createRepoSchema = z.object({
  projectKey: z.string().min(1, "Choose a project"),
  name: z
    .string()
    .trim()
    .min(1, "Give the repository a name")
    .max(100)
    .regex(/^(?!\.+$)[\w.-]+$/, "Use only letters, numbers, dots, dashes and underscores in the name"),
  description: z.string().trim().max(300).default(""),
  isPrivate: z.boolean().default(true),
});

export async function GET() {
  const auth = await requireApiAuth();
  if (auth.error) return auth.error;

  const projects = await prisma.project.findMany({
    where: visibleProjects(auth.session),
    select: { id: true, key: true, name: true, color: true, githubRepo: true },
    orderBy: { createdAt: "asc" },
  });
  const roles = await getProjectRoles(auth.session, projects.map((p) => p.id));

  const repos = await Promise.all(
    projects.flatMap((p) => {
      const name = parseRepoName(p.githubRepo);
      if (!name) return [];
      return [
        (async (): Promise<RepoListItem> => {
          const item = { projectKey: p.key, projectName: p.name, projectColor: p.color, name, description: "", isPrivate: false, language: null, pushedAt: null };
          try {
            const meta = await getRepoMeta(name);
            if (meta.private && !(await hasCodeAccess(auth.session, p.id, roles.get(p.id) ?? "VIEWER"))) {
              return { ...item, isPrivate: true, problem: NO_CODE_ACCESS };
            }
            return { ...item, description: meta.description ?? "", isPrivate: meta.private, language: meta.language, pushedAt: meta.pushed_at, problem: null };
          } catch (error) {
            if (error instanceof GithubError) return { ...item, problem: error.message };
            throw error;
          }
        })(),
      ];
    })
  );

  const body: RepoListDTO = {
    owner: githubToken() ? githubOwner() : null,
    repos,
    available: projects.filter((p) => !parseRepoName(p.githubRepo) && roleAtLeast(roles.get(p.id), "MANAGER")).map(({ key, name }) => ({ key, name })),
  };
  return NextResponse.json(body);
}

/** Creates a repository on GitHub for a project that has none. */
export async function POST(req: NextRequest) {
  const auth = await requireApiAuth();
  if (auth.error) return auth.error;
  try {
    const parsed = createRepoSchema.safeParse(await req.json());
    if (!parsed.success) throw new GithubError(parsed.error.issues[0]?.message || "Invalid repository", 400);
    const { projectKey, name, description, isPrivate } = parsed.data;

    const project = await prisma.project.findUnique({ where: { key: projectKey }, select: { id: true, githubRepo: true } });
    if (!project) throw new GithubError("Project not found", 404);
    const denied = await denyUnlessProjectRole(auth.session, project.id, "MANAGER");
    if (denied) return denied;
    if (parseRepoName(project.githubRepo)) throw new GithubError("This project already has a repository.", 409);

    const owner = githubOwner();
    if (!githubToken() || !owner) throw new GithubError("Set GITHUB_TOKEN and GITHUB_OWNER on the server first.", 424);

    const me = await github<{ login: string }>("/user");
    const path = me.login.toLowerCase() === owner.toLowerCase() ? "/user/repos" : `/orgs/${encodeURIComponent(owner)}/repos`;
    const created = await github<{ full_name: string }>(path, {
      method: "POST",
      // With a first commit, so there is a branch to show
      body: { name, description, private: isPrivate, auto_init: true },
    });
    await prisma.project.update({ where: { id: project.id }, data: { githubRepo: created.full_name } });
    return NextResponse.json({ name: created.full_name }, { status: 201 });
  } catch (error) {
    return githubErrorResponse(error);
  }
}
