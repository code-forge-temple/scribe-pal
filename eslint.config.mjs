import js from "@eslint/js";
import globals from "globals";
import reactHooks from "eslint-plugin-react-hooks";
import reactRefresh from "eslint-plugin-react-refresh";
import tseslint from "typescript-eslint";
import {codeHealthConfig} from "./eslint.code-health.js";

export default tseslint.config(
    {ignores: ["dist", "node_modules"]},
    {
        extends: [js.configs.recommended, ...tseslint.configs.recommended],
        files: ["**/*.{ts,tsx,js,mjs}"],
        languageOptions: {
            ecmaVersion: 2020,
            globals: globals.browser,
        },
        plugins: {
            "react-hooks": reactHooks,
            "react-refresh": reactRefresh,
        },
        rules: {
            ...reactHooks.configs.recommended.rules,
            "react-refresh/only-export-components": [
                "warn",
                {allowConstantExport: true},
            ],
            "max-len": ["error", {code: 180}],
            indent: [
                "error",
                4,
                {
                    SwitchCase: 1,
                    VariableDeclarator: 1,
                    outerIIFEBody: 1,
                    FunctionDeclaration: {parameters: "first", body: 1},
                    FunctionExpression: {parameters: "first", body: 1},
                    CallExpression: {arguments: "first"},
                    ArrayExpression: 1,
                    ObjectExpression: 1,
                    ImportDeclaration: 1,
                    flatTernaryExpressions: false,
                },
            ],
            "@typescript-eslint/no-explicit-any": "off",
            "no-trailing-spaces": "error", // Disallow trailing spaces
            "no-multi-spaces": "error", // Disallow multiple spaces
            "no-irregular-whitespace": "error", // Disallow irregular whitespace
            "space-in-parens": ["error", "never"], // Enforce spacing inside parentheses
            "space-before-function-paren": ["error", "always"], // Enforce spacing before function parenthesis
            "comma-spacing": ["error", {before: false, after: true}], // Enforce spacing after commas
            "object-curly-spacing": ["error", "never"], // Enforce spacing inside curly braces
            "no-restricted-imports": ["error", {
                paths: [
                    {
                        name: "react-syntax-highlighter",
                        message: "Import the highlighter from its own file, as 'react-syntax-highlighter/dist/esm/prism-light': the package's index loads every highlighter.",
                    },
                    ...["esm", "cjs"].flatMap((format) => ["prism", "hljs"].map((family) => ({
                        name: `react-syntax-highlighter/dist/${format}/styles/${family}`,
                        message: `Import the style from its own file, as 'react-syntax-highlighter/dist/${format}/styles/${family}/<style>': the index loads every style.`,
                    }))),
                ],
            }],
            "no-restricted-exports": ["error", {
                restrictDefaultExports: {direct: true, named: false, defaultFrom: true, namedFrom: false, namespaceFrom: false},
            }],
            // JSON the extension writes or shows is indented by 4, as the code is (compact, with no indent, is fine).
            "no-restricted-syntax": ["error", {
                selector: "CallExpression[callee.object.name='JSON'][callee.property.name='stringify'][arguments.2.type='Literal']:not([arguments.2.value=4])",
                message: "Indent JSON by 4: JSON.stringify(value, null, 4).",
            }],
            "padding-line-between-statements": [
                "error",
                {blankLine: "always", prev: "*", next: "return"},
                {blankLine: "always", prev: ["const", "let", "var"], next: "*"},
                {blankLine: "any", prev: ["const", "let", "var"], next: ["const", "let", "var"]},
                {blankLine: "always", prev: "import", next: "*"},
                {blankLine: "any", prev: "import", next: "import"},
                {blankLine: "always", prev: "*", next: "export"},
                {blankLine: "always", prev: "*", next: "function"},
                {blankLine: "always", prev: "function", next: "*"},
                {blankLine: "always", prev: "*", next: "class"},
                {blankLine: "always", prev: "class", next: "*"},
                {blankLine: "always", prev: "*", next: ["if", "for", "while", "switch", "try"]},
                {blankLine: "always", prev: ["if", "for", "while", "switch", "try"], next: "*"},
                {blankLine: "always", prev: "block", next: "*"},
            ],
        },
    },
    {
        files: ["**/*.{ts,tsx}"],
        languageOptions: {
            parserOptions: {
                projectService: {
                    // not in tsconfig.json: Vitest's setup awaits at the top level, which the extension's ES6 target refuses
                    allowDefaultProject: ["vitest.config.ts", "vitest.setup.ts"],
                },
                tsconfigRootDir: import.meta.dirname,
            },
        },
        rules: {
            "@typescript-eslint/no-floating-promises": "error", // a promise is awaited, caught, or marked `void`
            "@typescript-eslint/no-misused-promises": "error", // no async function where a void callback is expected
            "@typescript-eslint/unbound-method": "error", // methods handed around keep their `this`
            "@typescript-eslint/no-unsafe-assignment": "error", // `any` values don't spread silently
        },
    },
    {
        // The tools read these as default exports, as do the module shapes declared for imports.
        files: ["*.config.{ts,mjs}", "e2e/support/checkBuild.ts", "**/*.d.ts"],
        rules: {"no-restricted-exports": "off"},
    },
    ...codeHealthConfig
);
