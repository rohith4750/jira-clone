import { useMemo } from "react";
import { useGetBranchesQuery } from "@/frontend/api/services/repo-api";
import { useRepo } from "@/frontend/components/repo/RepoParts";
import { useLivePolling } from "@/frontend/hooks/useLivePolling";
import type { BranchDetails, RepoDTO } from "@/shared/types/repo";

/** `details` is missing when GitHub couldn't tell */
export type Branch = RepoDTO["branches"][number] & { details?: BranchDetails };

const lastChange = (branch: Branch) => branch.details?.lastCommit?.date ?? "";

/** The repository's branches, the latest change first. New pushes show up by themselves. */
export function useBranches() {
  const repo = useRepo();
  const { currentData, error } = useGetBranchesQuery(repo.projectKey, useLivePolling());

  const branches = useMemo(() => {
    const byName = new Map<string, Branch>(repo.branches.map((b) => [b.name, b]));
    // The details are fetched more often, so they can have a branch that the repository doesn't yet
    for (const details of currentData?.branches ?? []) {
      byName.set(details.name, { sha: "", isProtected: false, ...byName.get(details.name), name: details.name, details });
    }
    return [...byName.values()].sort((a, b) => lastChange(b).localeCompare(lastChange(a)));
  }, [repo.branches, currentData]);

  return {
    branches,
    /** Pushed code that isn't in the main branch and has no pull request yet */
    ready: branches.filter((b) => b.name !== repo.defaultBranch && b.details?.state === "IN_PROGRESS" && Boolean(b.details.ahead)),
    isLoading: !currentData && !error,
    error: currentData ? undefined : error,
  };
}
