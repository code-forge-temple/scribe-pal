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

type FilesModalProps = {
    visible: boolean;
    files: AttachedFile[];
    selectedIndex?: number;
    readOnly?: boolean;
    onUpdate: (files: AttachedFile[]) => void;
};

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

export const FilesModal = withShadowStyles(({
    visible,
    files: filesRef,
    selectedIndex = 0,
    readOnly = false,
    onUpdate,
}:FilesModalProps) => {
    const [files, setFiles] = useState(filesRef);
    const [selectedFile, setSelectedFile] = useState<AttachedFile | null>(filesRef[selectedIndex] ?? null);

    // Reset on each opening: an edit dropped by opening another dialog mustn't come back.
    useEffect(() => {
        if (!visible) return;

        setFiles(filesRef);
        setSelectedFile(filesRef[selectedIndex] ?? null);
    }, [visible, filesRef, selectedIndex]);

    if (!visible) return null;

    return (
        <div className="attached-files-modal">
            <div className="contents">
                <ul className="list-group">
                    {files.map((file, index) => (
                        <li
                            key={file.id}
                            className={`menu-item list-group-item${selectedFile === file ? ' selected' : ''}`}
                            onClick={() => setSelectedFile(file)}>
                            <span
                                title={file.name}
                                className="file-name">
                                {file.name}
                            </span>
                            {!readOnly && (
                                <Tooltip text='Delete file'>
                                    <DeleteFileSvg className="delete-file" onClick={(e) => {
                                        e.preventDefault();
                                        e.stopPropagation();

                                        const newFiles = [...files];

                                        newFiles.splice(index, 1);

                                        if(selectedFile === file) {
                                            setSelectedFile(null);
                                        }

                                        setFiles(newFiles);
                                    }} />
                                </Tooltip>
                            )}
                        </li>
                    ))}
                </ul>
                <FilePreview file={selectedFile} />
            </div>
            <div className="modal-buttons">
                {!readOnly && <button onClick={() => { setFiles([]); onUpdate([]) }}>Clear</button>}
                <button onClick={() => { onUpdate(files) }}><SaveOrCloseLabel isChanged={files !== filesRef} /></button>
            </div>
        </div>
    );
}, styles);
