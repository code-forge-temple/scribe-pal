/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of scribe-pal project                           *
 *    Licensed under the GNU General Public License v3.0.               *
 *    See the LICENSE file in the project root for more information.    *
 ************************************************************************/

import {defineConfig, Plugin} from "vitest/config";

// Webpack's @svgr makes an imported .svg a React component; a test gets a bare <svg> with its props.
const svgAsComponent = (): Plugin => ({
    name: "svg-as-component",
    enforce: "pre",
    load (id) {
        if (!id.split("?")[0].endsWith(".svg")) return null;

        return "import {createElement} from \"react\"; export default (props) => createElement(\"svg\", props);";
    },
});

export default defineConfig({
    plugins: [svgAsComponent()],
    test: {
        include: ["src/**/*.test.{ts,tsx}", "scripts/**/*.test.ts"],
        // Node by default: jsdom takes seconds per file. A file that renders says `// @vitest-environment jsdom` under its header.
        environment: "node",
        pool: "threads",
        setupFiles: ["./vitest.setup.ts"],
    },
});
