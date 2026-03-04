import { useRef, useState, DragEvent } from 'react';

interface FileUploadProps {
    onFileSelected: (file: File) => void;
    accept?: string;
}

export default function FileUpload({ onFileSelected, accept = '.csv,.txt' }: FileUploadProps) {
    const [dragOver, setDragOver] = useState(false);
    const [fileName, setFileName] = useState<string | null>(null);
    const inputRef = useRef<HTMLInputElement>(null);

    const handleFile = (file: File) => {
        setFileName(file.name);
        onFileSelected(file);
    };

    const handleDrop = (e: DragEvent) => {
        e.preventDefault();
        setDragOver(false);
        const file = e.dataTransfer.files[0];
        if (file) handleFile(file);
    };

    const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (file) handleFile(file);
    };

    return (
        <div
            onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
            onDragLeave={() => setDragOver(false)}
            onDrop={handleDrop}
            onClick={() => inputRef.current?.click()}
            className={`border-2 border-dashed rounded-lg p-6 text-center cursor-pointer transition-colors ${dragOver
                    ? 'border-blue-500 bg-blue-500/10'
                    : 'border-zinc-600 hover:border-zinc-500 bg-zinc-800/50'
                }`}
        >
            <input ref={inputRef} type="file" accept={accept} onChange={handleChange} className="hidden" />
            {fileName ? (
                <div className="text-sm text-zinc-300">
                    <span className="text-blue-400 font-medium">{fileName}</span>
                </div>
            ) : (
                <div className="text-sm text-zinc-400">
                    <p className="mb-1">Drop a CSV or text file here, or click to browse</p>
                    <p className="text-xs text-zinc-500">One email address per line</p>
                </div>
            )}
        </div>
    );
}
