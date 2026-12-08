/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of scribe-pal project                           *
 *    Licensed under the GNU General Public License v3.0.               *
 *    See the LICENSE file in the project root for more information.    *
 ************************************************************************/
// @vitest-environment jsdom

import React from "react";
import {describe, expect, it} from "vitest";
import {render, screen} from "@testing-library/react";
import {SaveOrCloseLabel} from "./SaveOrCloseLabel";

describe("the Save or Close label", () => {
    it("shows Close while nothing changed and Save once it has, the other kept in place but hidden", () => {
        const {rerender} = render(<button><SaveOrCloseLabel isChanged={false} /></button>);

        expect(screen.getByText("Close")).not.toHaveClass("hidden");
        expect(screen.getByText("Save")).toHaveClass("hidden");

        rerender(<button><SaveOrCloseLabel isChanged={true} /></button>);

        expect(screen.getByText("Save")).not.toHaveClass("hidden");
        expect(screen.getByText("Close")).toHaveClass("hidden");
    });
});
