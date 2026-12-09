/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of scribe-pal project                           *
 *    Licensed under the GNU General Public License v3.0.               *
 *    See the LICENSE file in the project root for more information.    *
 ************************************************************************/

import {defineConfig} from "@playwright/test";

export default defineConfig({
    testDir: "./e2e",
    globalSetup: "./e2e/support/checkBuild.ts",
    timeout: 90_000,
    // Generous: three browsers at once on a busy machine can stall for seconds; a passing check waits no longer for it.
    expect: {timeout: 15_000},
    reporter: [["list"]],
});
