/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of scribe-pal project                           *
 *    Licensed under the GNU General Public License v3.0.               *
 *    See the LICENSE file in the project root for more information.    *
 ************************************************************************/

import {afterEach} from "vitest";

// Only the files that run in jsdom: jest-dom's matchers (toBeInTheDocument…) need a DOM, and without Vitest's globals
// Testing Library doesn't unmount what a test rendered by itself.
if (typeof document !== "undefined") {
    await import("@testing-library/jest-dom/vitest");

    const {cleanup} = await import("@testing-library/react");

    afterEach(cleanup);
}
