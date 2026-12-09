/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of scribe-pal project                           *
 *    Licensed under the GNU General Public License v3.0.               *
 *    See the LICENSE file in the project root for more information.    *
 ************************************************************************/

import type {Linter} from "eslint";

export declare const LIMITS: {
    complexity: number;
    cognitiveComplexity: number;
    depth: number;
    params: number;
    nestedCallbacks: number;
    expressionOperators: number;
    functionLines: number;
    componentLines: number;
    fileLines: number;
};

export declare const codeHealthConfig: Linter.Config[];
