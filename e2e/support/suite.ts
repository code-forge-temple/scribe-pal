/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of scribe-pal project                           *
 *    Licensed under the GNU General Public License v3.0.               *
 *    See the LICENSE file in the project root for more information.    *
 ************************************************************************/

import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {test} from "@playwright/test";
import {MockBackend} from "./mockBackend";
import {LaunchOptions, ScribePal} from "./scribePal";

export const PNG_BASE64 = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==";

export const MD_TEXT = "# Notes\n\nRun it:\n\n```bash\nnpm start\n```\n";

export const SAMPLE_FILES: Record<string, Buffer> = {
    "notes.md": Buffer.from(MD_TEXT),
    "pic.png": Buffer.from(PNG_BASE64, "base64"),
    "report.pdf": Buffer.concat([Buffer.from("%PDF-1.4\n"), Buffer.from([0, 1, 2, 3, 0, 255, 254])]),
    "data.ts": Buffer.from("const answer: number = 42;\n"),
    "README": Buffer.from("Read me first.\n"),
};

export interface Suite {
    backend: MockBackend;
    app: ScribePal;
    file: (name: string) => string;
    writeFile: (name: string, bytes: Buffer) => string;
}

// One browser and one mock backend for a whole spec file, whose tests run in order and build on each other.
export const openScribePal = (options: LaunchOptions = {}, prepare: (backend: MockBackend) => void = () => {}) => {
    const suite = {} as Suite;
    let filesDir = "";

    test.describe.configure({mode: "serial"});

    test.beforeAll(async () => {
        filesDir = fs.mkdtempSync(path.join(os.tmpdir(), "scribe-pal-e2e-"));
        suite.file = (name) => path.join(filesDir, name);
        suite.writeFile = (name, bytes) => {
            fs.writeFileSync(suite.file(name), bytes);

            return suite.file(name);
        };

        for (const [name, bytes] of Object.entries(SAMPLE_FILES)) suite.writeFile(name, bytes);

        suite.backend = new MockBackend();
        prepare(suite.backend);
        await suite.backend.start();
        suite.app = await ScribePal.launch(suite.backend, options);
    });

    test.afterAll(async () => {
        await suite.app?.close();
        await suite.backend?.close();
        fs.rmSync(filesDir, {recursive: true, force: true});
    });

    return suite;
};
