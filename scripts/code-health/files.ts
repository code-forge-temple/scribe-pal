/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of scribe-pal project                           *
 *    Licensed under the GNU General Public License v3.0.               *
 *    See the LICENSE file in the project root for more information.    *
 ************************************************************************/

import {execFileSync} from "node:child_process";
import {existsSync, readdirSync, readFileSync, statSync} from "node:fs";
import path from "node:path";

export const ROOT = path.resolve(import.meta.dirname, "../..");

const SCANNED = ["src", "e2e", "scripts"];
const SKIPPED_DIRS = new Set(["node_modules", "dist", "build"]);
const posix = (file: string) => file.split(path.sep).join("/");

export const isScored = (file: string) => /\.tsx?$/.test(file) && !/\.d\.ts$/.test(file);

// Through path.relative, which ignores case on Windows: a drive letter may come as h: or H:.
const isInside = (parent: string, child: string) => {
    const relative = path.relative(parent, child);

    return relative !== "" && !relative.startsWith("..") && !path.isAbsolute(relative);
};

const git = (args: string[]): string | null => {
    try {
        return execFileSync("git", args, {cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"], maxBuffer: 64 * 1024 * 1024});
    } catch {
        return null;
    }
};

const walk = (dir: string): string[] => readdirSync(path.join(ROOT, dir)).flatMap((name) => {
    const file = `${dir}/${name}`;

    if (SKIPPED_DIRS.has(name)) return [];

    return statSync(path.join(ROOT, file)).isDirectory() ? walk(file) : [file];
});

/** Every scored file: the TypeScript in src, e2e and scripts. */
export const allFiles = (): string[] => SCANNED.filter(dir => existsSync(path.join(ROOT, dir))).flatMap(walk).filter(isScored);

/** A path in this repo (`src/...`) for an absolute one; null outside it. */
export function repoPath (absolute: string): string | null {
    const resolved = path.resolve(absolute);

    return isInside(ROOT, resolved) ? posix(path.relative(ROOT, resolved)) : null;
}

/** The scored files changed since the last commit; deleted ones left out. */
export function changedFiles (): string[] {
    const files = [
        ...(git(["diff", "--name-only", "HEAD"]) ?? "").split("\n"),
        ...(git(["ls-files", "--others", "--exclude-standard"]) ?? "").split("\n"),
    ].filter(file => file && existsSync(path.join(ROOT, file)) && isScored(file));

    return [...new Set(files)];
}

export const readText = (file: string): string => readFileSync(path.join(ROOT, file), "utf8");

/** The file as committed; null when it's new. */
export const headText = (file: string): string | null => git(["show", `HEAD:${file}`]);

/** How many commits changed each file since `since` (e.g. "6 months ago"). */
export function changeCounts (since: string): Map<string, number> {
    const counts = new Map<string, number>();

    for (const file of (git(["log", `--since=${since}`, "--name-only", "--format="]) ?? "").split("\n").filter(Boolean)) {
        if (isScored(file)) counts.set(file, (counts.get(file) ?? 0) + 1);
    }

    return counts;
}
