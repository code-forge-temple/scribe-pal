/************************************************************************
 *    Copyright (C) 2025 Code Forge Temple                              *
 *    This file is part of scribe-pal project                           *
 *    Licensed under the GNU General Public License v3.0.               *
 *    See the LICENSE file in the project root for more information.    *
 ************************************************************************/

import path from "path";
import CopyWebpackPlugin from "copy-webpack-plugin";
import fs from "fs/promises";

function convertToTitleCase (str) {
    return str
        .split("-")
        .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
        .join("");
}

function convertToDotNotation (str) {
    return str.toLowerCase().trim().split(/\s+/).join(".");
}

const BUILD_FOLDER = "./dist";

const baseConfig = (browser, manifestFile) => ({
    mode: "development",
    devtool: "source-map",
    entry: {
        popup: "./src/popup/popup.ts",
        serviceWorker: "./src/tab/serviceWorker/index.ts",
        injectedScript: "./src/tab/injectedScript.ts",
    },
    output: {
        path: path.resolve(process.cwd(), `${BUILD_FOLDER}/${browser}`),
        filename: "[name].js",
        clean: true,
    },
    optimization: {
        runtimeChunk: false,
        minimizeOptions: {
            javascript: {
                // Replaces webpack's own default, so it's repeated here.
                compress: {passes: 2},
                // Chrome refuses to inject a script with a raw U+FFFF ("It isn't UTF-8 encoded"), which temml's
                // regular expressions have as an escape and the minifier would write out.
                format: {ascii_only: true},
            },
        },
    },
    resolve: {
        extensions: [".js", ".jsx", ".ts", ".tsx"],
    },
    module: {
        rules: [
            {
                test: /\.(ts|tsx|js|jsx)$/,
                exclude: /node_modules/,
                use: {
                    loader: "babel-loader",
                    options: {
                        presets: [
                            "@babel/preset-env",
                            "@babel/preset-react",
                            "@babel/preset-typescript",
                        ],
                    },
                },
            },
            {
                test: /\.scss$/,
                oneOf: [
                    {
                        resourceQuery: /inline/,
                        use: ["raw-loader", "sass-loader"],
                    },
                    {
                        use: ["style-loader", "css-loader", "sass-loader"],
                    },
                ],
            },
            {
                test: /\.svg$/i,
                use: [{
                    loader: "@svgr/webpack",
                    options: {
                        svgoConfig: {
                            plugins: [
                                // By default an icon as large as its viewBox loses it, and is cut instead of scaled.
                                {name: "preset-default", params: {overrides: {removeViewBox: false}}},
                                "prefixIds",
                            ],
                        },
                    },
                }],
                exclude: /node_modules/,
            },
        ],
    },
    plugins: [
        new CopyWebpackPlugin({
            patterns: [
                {from: path.resolve("src/popup/popup.html"), to: "."},
                {from: path.resolve("src/popup/assets"), to: "assets"},
                // Read only when a chat shows a map (serviceWorker/handlers/maps.ts).
                {from: path.resolve("src/tab/assets/land.json"), to: "."},
                // Put into a page only when a chat there shows a molecule (serviceWorker/handlers/structures.ts).
                {from: path.resolve("node_modules/3dmol/build/3Dmol-min.js"), to: "3dmol.js"},
                {from: path.resolve("node_modules/3dmol/LICENSE"), to: "3dmol.LICENSE.txt", toType: "file"},
                {
                    from: path.resolve(manifestFile),
                    to: "./manifest.json",
                    transform: async (content) => {
                        try {
                            const pkgPath = path.resolve("package.json");
                            const pkgData = await fs.readFile(pkgPath, "utf8");
                            const pkg = JSON.parse(pkgData);
                            const manifest = JSON.parse(content.toString());

                            manifest.name = convertToTitleCase(pkg.name);
                            manifest.version = pkg.version;
                            manifest.description = pkg.description;

                            if(manifest.browser_specific_settings) {
                                manifest.browser_specific_settings.gecko.id = `${pkg.name}@${convertToDotNotation(pkg.author)}`;
                            }

                            return JSON.stringify(manifest, null, 4);
                        } catch (error) {
                            console.error("Error updating manifest.json:", error);

                            return content;
                        }
                    },
                },
            ],
        }),
    ],
});

export default baseConfig;
