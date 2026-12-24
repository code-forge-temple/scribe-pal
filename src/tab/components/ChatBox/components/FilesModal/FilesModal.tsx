/************************************************************************
 *    Copyright (C) 2025 Code Forge Temple                              *
 *    This file is part of scribe-pal project                           *
 *    Licensed under the GNU General Public License v3.0.               *
 *    See the LICENSE file in the project root for more information.    *
 ************************************************************************/

import React, {useState, useEffect, useMemo} from "react";
import styles from "./FilesModal.scss?inline";
import {withShadowStyles} from "../../../../utils/withShadowStyles";
import {AttachedFile} from "../../../../utils/types";
import {base64ToBytes, decodeText, formatFileSize} from "../../../../utils/attachedFiles";
import {readStoredFile} from "../../../../features/attachedFiles/attachedFiles";
import DeleteFileSvg from '../../../../assets/bin-full.svg';
import SpinnerSvg from '../../../../assets/refresh-double.svg';
import {Tooltip} from "../Tooltip";
import {SaveOrCloseLabel} from "../SaveOrCloseLabel";

type FilesDialogProps = {
    files: AttachedFile[];
    selectedIndex?: number;
    readOnly?: boolean;
    onUpdate: (files: AttachedFile[]) => void;
};

type FilesModalProps = FilesDialogProps & {visible: boolean};

type StoredContent = {id: string} & ({base64: string} | {error: string});

const useStoredContent = (file: AttachedFile | null): StoredContent | null => {
    const [content, setContent] = useState<StoredContent | null>(null);

    useEffect(() => {
        if (!file) return;

        let isCurrent = true;

        void readStoredFile(file.id).then((read) => {
            if (isCurrent) setContent({id: file.id, ...read});
        });

        return () => {
            isCurrent = false;
        };
    }, [file]);

    return content && content.id === file?.id ? content : null;
};

const FileDetails = ({file}: {file: AttachedFile}) => (
    <div className="file-preview">
        <dl>
            <dt>Type</dt>
            <dd>{file.mimeType}</dd>
            <dt>Size</dt>
            <dd>{formatFileSize(file.size)}</dd>
        </dl>
        <p>This file can&apos;t be shown here. ScribePal&apos;s model sees only its name; a command gets the file itself.</p>
    </div>
);

const Loading = () => (
    <div className="file-preview-loading" role="status" aria-label="Loading">
        <SpinnerSvg className="file-preview-spinner" />
    </div>
);

// Hidden until the browser has decoded it: a large image shows nothing for a while after its bytes arrive.
const ImagePreview = ({file, base64}: {file: AttachedFile; base64?: string}) => {
    const [isShown, setIsShown] = useState(false);

    return (
        <div className="file-preview">
            {!isShown && <Loading />}
            {base64 !== undefined && (
                <img
                    className={isShown ? "" : "loading"}
                    src={`data:${file.mimeType};base64,${base64}`}
                    alt={file.name}
                    onLoad={() => setIsShown(true)}
                />
            )}
        </div>
    );
};

const FilePreview = ({file}: {file: AttachedFile | null}) => {
    const content = useStoredContent(file?.kind === "binary" ? null : file);
    const base64 = content && "base64" in content ? content.base64 : undefined;
    const text = useMemo(() => (file?.kind === "text" && base64 !== undefined ? decodeText(base64ToBytes(base64)) : ""), [file, base64]);

    if (!file) return <textarea className="textarea" name="fileContent" aria-label="File content" value="" readOnly={true} />;

    if (file.kind === "binary") return <FileDetails file={file} />;

    if (content && "error" in content) return <div className="file-preview">{content.error}</div>;

    if (file.kind === "image") return <ImagePreview key={file.id} file={file} base64={base64} />;

    if (!content) return <div className="file-preview"><Loading /></div>;

    return <textarea className="textarea" name="fileContent" aria-label="File content" value={text} readOnly={true} />;
};

const FilesDialog = ({files, selectedIndex = 0, readOnly = false, onUpdate}: FilesDialogProps) => {
    const [selectedId, setSelectedId] = useState(files[selectedIndex]?.id);
    // Not a list of its own: files attached while the dialog is open join it, and what was deleted here stays deleted.
    const [deletedIds, setDeletedIds] = useState<string[]>([]);
    const kept = files.filter(({id}) => !deletedIds.includes(id));

    return (
        <div className="attached-files-modal">
            <div className="contents">
                <ul className="list-group">
                    {kept.map(({id, name}) => (
                        <li
                            key={id}
                            className={`menu-item list-group-item${selectedId === id ? ' selected' : ''}`}
                            onClick={() => setSelectedId(id)}>
                            <span
                                title={name}
                                className="file-name">
                                {name}
                            </span>
                            {!readOnly && (
                                <Tooltip text='Delete file'>
                                    <DeleteFileSvg className="delete-file" onClick={(e) => {
                                        e.preventDefault();
                                        e.stopPropagation();
                                        setDeletedIds([...deletedIds, id]);
                                    }} />
                                </Tooltip>
                            )}
                        </li>
                    ))}
                </ul>
                <FilePreview file={kept.find(({id}) => id === selectedId) ?? null} />
            </div>
            <div className="modal-buttons">
                {!readOnly && <button onClick={() => onUpdate([])}>Clear</button>}
                <button onClick={() => onUpdate(kept)}><SaveOrCloseLabel isChanged={deletedIds.length > 0} /></button>
            </div>
        </div>
    );
};

// Mounted anew on each opening: an edit dropped by opening another dialog mustn't come back.
export const FilesModal = withShadowStyles(({visible, ...dialog}: FilesModalProps) => (visible ? <FilesDialog {...dialog} /> : null), styles);
