/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of scribe-pal project                           *
 *    Licensed under the GNU General Public License v3.0.               *
 *    See the LICENSE file in the project root for more information.    *
 ************************************************************************/

import {expect, test} from "@playwright/test";
import {openScribePal} from "./support/suite";

const suite = openScribePal();

test("the popup is read as UTF-8: the token's hint ends with an ellipsis", async () => {
    await expect(suite.app.extension.locator("#agentic-signal-token")).toHaveAttribute("placeholder", "as_\u2026");
});
