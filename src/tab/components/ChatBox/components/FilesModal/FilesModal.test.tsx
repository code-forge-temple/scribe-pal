/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of scribe-pal project                           *
 *    Licensed under the GNU General Public License v3.0.               *
 *    See the LICENSE file in the project root for more information.    *
 ************************************************************************/
// @vitest-environment jsdom

import React, {ComponentProps, useState} from "react";
import {describe, expect, it, vi} from "vitest";
import {fireEvent, render, screen} from "@testing-library/react";
import {FilesModal} from "./FilesModal";
import {AttachedFile} from "../../../../utils/types";
import {readStoredFile} from "../../../../features/attachedFiles/attachedFiles";

vi.mock("../../../../features/attachedFiles/attachedFiles", () => ({readStoredFile: vi.fn(async () => ({base64: "UElD"}))}));

const file = (name: string, kind: AttachedFile["kind"], mimeType = "text/plain"): AttachedFile => ({id: `id-${name}`, name, mimeType, size: 2048, kind});

const PDF = file("report.pdf", "binary", "application/pdf");
const PNG = file("scan.png", "image", "image/png");

/** Opened at `selectedId`, or the first file; the chat box keeps which one is shown. */
const Dialog = ({selectedId, ...props}: Omit<ComponentProps<typeof FilesModal>, "selectedId" | "onSelect" | "visible"> & {selectedId?: string; visible?: boolean}) => {
    const [shownId, setShownId] = useState(selectedId ?? props.files[0].id);

    return <FilesModal visible={true} {...props} selectedId={shownId} onSelect={setShownId} />;
};

const buttonLabel = () => screen.getByText("Close", {selector: "span"}).classList.contains("hidden") ? "Save" : "Close";

describe("the files dialog", () => {
    it("reads Close until a file is deleted, then Save keeps the deletion", () => {
        const onUpdate = vi.fn();
        const {container} = render(<Dialog files={[PDF, file("notes.md", "binary")]} onUpdate={onUpdate} />);

        expect(buttonLabel()).toBe("Close");
        expect(screen.getByText("Clear")).toBeInTheDocument();

        fireEvent.click(container.querySelectorAll(".delete-file")[1]);

        expect(buttonLabel()).toBe("Save");

        fireEvent.click(screen.getByText("Save").closest("button")!);

        expect(onUpdate).toHaveBeenCalledWith([PDF]);
    });

    it("keeps a deletion that isn't saved yet when another file is attached", () => {
        const onUpdate = vi.fn();
        const notes = file("notes.md", "binary");
        const dropped = file("dropped.zip", "binary");
        const {container, rerender} = render(<Dialog files={[PDF, notes]} onUpdate={onUpdate} />);
        const names = () => [...container.querySelectorAll(".file-name")].map((name) => name.textContent);

        fireEvent.click(screen.getByText("notes.md"));
        fireEvent.click(container.querySelectorAll(".delete-file")[0]);
        rerender(<Dialog files={[PDF, notes, dropped]} onUpdate={onUpdate} />);

        expect(names()).toEqual(["notes.md", "dropped.zip"]);
        expect(container.querySelector(".selected")).toHaveTextContent("notes.md");
        expect(buttonLabel()).toBe("Save");

        fireEvent.click(screen.getByText("Save").closest("button")!);

        expect(onUpdate).toHaveBeenCalledWith([notes, dropped]);
    });

    it("forgets an unsaved deletion when it is opened again", () => {
        const files = [PDF, PNG];
        const {container, rerender} = render(<Dialog files={files} onUpdate={vi.fn()} />);

        fireEvent.click(container.querySelectorAll(".delete-file")[0]);
        rerender(<Dialog visible={false} files={files} onUpdate={vi.fn()} />);
        rerender(<Dialog files={files} onUpdate={vi.fn()} />);

        expect(container.querySelectorAll(".file-name")).toHaveLength(2);
        expect(buttonLabel()).toBe("Close");
    });

    it("opens a sent message's files view-only, at the one clicked", () => {
        const {container} = render(<Dialog files={[PDF, PNG]} selectedId={PNG.id} readOnly={true} onUpdate={vi.fn()} />);

        expect(screen.queryByText("Clear")).not.toBeInTheDocument();
        expect(container.querySelectorAll(".delete-file")).toHaveLength(0);
        expect(container.querySelector(".selected")).toHaveTextContent("scan.png");
    });

    it("shows a spinner until an image is decoded", async () => {
        render(<Dialog files={[PNG]} readOnly={true} onUpdate={vi.fn()} />);

        const image = await screen.findByAltText("scan.png");

        expect(image).toHaveClass("loading");
        expect(screen.getByRole("status", {name: "Loading"})).toBeInTheDocument();

        fireEvent.load(image);

        expect(image).not.toHaveClass("loading");
        expect(screen.queryByRole("status")).not.toBeInTheDocument();
    });

    it("shows another file's type and size without reading it", () => {
        vi.mocked(readStoredFile).mockClear();
        render(<Dialog files={[PDF]} readOnly={true} onUpdate={vi.fn()} />);

        expect(screen.getByText("application/pdf")).toBeInTheDocument();
        expect(screen.getByText("2.0 KB")).toBeInTheDocument();
        expect(readStoredFile).not.toHaveBeenCalled();
    });
});
