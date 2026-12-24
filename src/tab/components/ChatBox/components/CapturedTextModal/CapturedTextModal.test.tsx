/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of scribe-pal project                           *
 *    Licensed under the GNU General Public License v3.0.               *
 *    See the LICENSE file in the project root for more information.    *
 ************************************************************************/
// @vitest-environment jsdom

import React from "react";
import {describe, expect, it, vi} from "vitest";
import {fireEvent, render, screen} from "@testing-library/react";
import {CapturedTextModal} from "./CapturedTextModal";

const field = () => screen.getByRole("textbox") as HTMLTextAreaElement;

describe("the captured text dialog", () => {
    it("shows a new capture made while it's open, and saves that one", () => {
        const onUpdate = vi.fn();
        const {rerender} = render(<CapturedTextModal visible={true} richText="first" savedRichText="first" onUpdate={onUpdate} />);

        fireEvent.change(field(), {target: {value: "first, edited"}});
        rerender(<CapturedTextModal visible={true} richText="second" savedRichText="first" onUpdate={onUpdate} />);
        expect(field().value).toBe("second");

        fireEvent.click(screen.getByText("Save"));
        expect(onUpdate).toHaveBeenCalledExactlyOnceWith("second");
    });

    it("drops an edit that wasn't saved once it's opened again", () => {
        const dialog = (visible: boolean) => <CapturedTextModal visible={visible} richText="text" savedRichText="text" onUpdate={vi.fn()} />;
        const {rerender} = render(dialog(true));

        fireEvent.change(field(), {target: {value: "edited"}});
        rerender(dialog(false));
        rerender(dialog(true));
        expect(field().value).toBe("text");
    });
});
