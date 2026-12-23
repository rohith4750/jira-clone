export interface DiffLine {
  kind: "add" | "remove" | "same" | "hunk";
  text: string;
  oldLine: number | null;
  newLine: number | null;
}

/** The lines of a patch, with their numbers in the old and the new file */
export function parsePatch(patch: string): DiffLine[] {
  let oldLine = 0;
  let newLine = 0;
  return patch.split("\n").flatMap((raw): DiffLine[] => {
    const hunk = /^@@ -(\d+)(?:,\d+)? \+(\d+)(?:,\d+)? @@/.exec(raw);
    if (hunk) {
      oldLine = Number(hunk[1]);
      newLine = Number(hunk[2]);
      return [{ kind: "hunk", text: raw, oldLine: null, newLine: null }];
    }
    const text = raw.slice(1);
    if (raw.startsWith("+")) return [{ kind: "add", text, oldLine: null, newLine: newLine++ }];
    if (raw.startsWith("-")) return [{ kind: "remove", text, oldLine: oldLine++, newLine: null }];
    if (raw.startsWith("\\")) return []; // "No newline at end of file"
    return [{ kind: "same", text, oldLine: oldLine++, newLine: newLine++ }];
  });
}
