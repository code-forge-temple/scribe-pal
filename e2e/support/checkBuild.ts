/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of scribe-pal project                           *
 *    Licensed under the GNU General Public License v3.0.               *
 *    See the LICENSE file in the project root for more information.    *
 ************************************************************************/

import fs from "node:fs";
import path from "node:path";
import {EXTENSION_DIR} from "./scribePal";

export default function checkBuild () {
    if (!fs.existsSync(path.join(EXTENSION_DIR, "manifest.json"))) {
        throw new Error("No Chrome build in dist/chrome: run npm run test:e2e, which builds it, or npm run dev:chrome first.");
    }
}
