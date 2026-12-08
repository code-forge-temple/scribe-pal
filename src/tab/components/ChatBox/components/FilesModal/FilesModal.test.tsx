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
import {FilesModal} from "./FilesModal";
import {AttachedFile} from "../../../../utils/types";
import {readStoredFile} from "../../../../features/attachedFiles/attachedFiles";

vi.mock("../../../../features/attachedFiles/attachedFiles", () => ({readStoredFile: vi.fn(async () => ({base64: "UElD"}))}));

const file = (name: string, kind: AttachedFile["kind"], mimeType = "text/plain"): AttachedFile => ({id: `id-${name}`, name, mimeType, size: 2048, kind});

const PDF = file("report.pdf", "binary", "application/pdf");
const PNG = file("scan.png", "image", "image/png");

const buttonLabel = () => screen.getByText("Close", {selector: "span"}).classList.contains("hidden") ? "Save" : "Close";

describe("the files dialog", () => {
    it("reads Close until a file is deleted, then Save keeps the deletion", () => {
        const onUpdate = vi.fn();
        const {container} = render(<FilesModal visible={true} files={[PDF, file("notes.md", "binary")]} onUpdate={onUpdate} />);

        expect(buttonLabel()).toBe("Close");
        expect(screen.getByText("Clear")).toBeInTheDocument();

        fireEvent.click(container.querySelectorAll(".delete-file")[1]);

        expect(buttonLabel()).toBe("Save");

        fireEvent.click(screen.getByText("Save").closest("button")!);

        expect(onUpdate).toHaveBeenCalledWith([PDF]);
    });

    it("opens a sent message's files view-only, at the one clicked", () => {
        const {container} = render(<FilesModal visible={true} files={[PDF, PNG]} selectedIndex={1} readOnly={true} onUpdate={vi.fn()} />);

        expect(screen.queryByText("Clear")).not.toBeInTheDocument();
        expect(container.querySelectorAll(".delete-file")).toHaveLength(0);
        expect(container.querySelector(".selected")).toHaveTextContent("scan.png");
    });

    it("shows a spinner until an image is decoded", async () => {
        render(<FilesModal visible={true} files={[PNG]} readOnly={true} onUpdate={vi.fn()} />);

        const image = await screen.findByAltText("scan.png");

        expect(image).toHaveClass("loading");
        expect(screen.getByRole("status", {name: "Loading"})).toBeInTheDocument();

        fireEvent.load(image);

        expect(image).not.toHaveClass("loading");
        expect(screen.queryByRole("status")).not.toBeInTheDocument();
    });

    it("shows another file's type and size without reading it", () => {
        vi.mocked(readStoredFile).mockClear();
        render(<FilesModal visible={true} files={[PDF]} readOnly={true} onUpdate={vi.fn()} />);

        expect(screen.getByText("application/pdf")).toBeInTheDocument();
        expect(screen.getByText("2.0 KB")).toBeInTheDocument();
        expect(readStoredFile).not.toHaveBeenCalled();
    });
});
