/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of scribe-pal project                           *
 *    Licensed under the GNU General Public License v3.0.               *
 *    See the LICENSE file in the project root for more information.    *
 ************************************************************************/

import React, {useMemo} from "react";
import temml from "temml";
import {withShadowStyles} from "../../../utils/withShadowStyles";
import type {Formula as FormulaText} from "./formulas";
import styles from "./Formula.scss?inline";

// MathML, which the browser draws with its own fonts: any others would have to be added to the web page.
const toMathML = (tex: string, isDisplay: boolean): string | undefined => {
    try {
        return temml.renderToString(tex, {displayMode: isDisplay, throwOnError: true});
    } catch {
        return undefined;
    }
};

/** A formula, or its source when its LaTeX has a mistake or isn't known. */
export const Formula = withShadowStyles(React.memo(({tex, isDisplay, source}: FormulaText) => {
    const html = useMemo(() => toMathML(tex, isDisplay), [tex, isDisplay]);

    if (html === undefined) return <>{source}</>;

    return <span className={isDisplay ? "formula display" : "formula"} dangerouslySetInnerHTML={{__html: html}} />;
}), styles);
