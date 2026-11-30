import { ImagePlus, Trash2, Upload, User } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import InputError from '@/components/input-error';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';

interface CompanyImageUploadProps {
    id: string;
    label: string;
    hint?: string;
    currentUrl: string | null;
    file: File | null;
    removed: boolean;
    aspect?: 'square' | 'wide' | 'avatar';
    maxSizeMb?: number;
    error?: string;
    onFileChange: (file: File | null) => void;
    onRemove: () => void;
}

const ACCEPTED_MIME_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);

export function CompanyImageUpload({
    id,
    label,
    hint,
    currentUrl,
    file,
    removed,
    aspect = 'square',
    maxSizeMb = 2,
    error,
    onFileChange,
    onRemove,
}: CompanyImageUploadProps) {
    const inputRef = useRef<HTMLInputElement | null>(null);
    const [localError, setLocalError] = useState<string | null>(null);

    const filePreviewUrl = useMemo(() => {
        if (!file) {
            return null;
        }
        return URL.createObjectURL(file);
    }, [file]);

    useEffect(() => {
        return () => {
            if (filePreviewUrl) {
                URL.revokeObjectURL(filePreviewUrl);
            }
        };
    }, [filePreviewUrl]);

    const displayUrl = filePreviewUrl ?? (!removed ? currentUrl : null);

    const handleSelectedFile = (selected: File | null) => {
        if (!selected) {
            return;
        }

        if (!ACCEPTED_MIME_TYPES.has(selected.type)) {
            setLocalError('Solo se permiten imágenes PNG, JPG o WEBP.');
            return;
        }

        if (selected.size > maxSizeMb * 1024 * 1024) {
            setLocalError(`La imagen no debe superar los ${maxSizeMb} MB.`);
            return;
        }

        setLocalError(null);
        onFileChange(selected);
    };

    const previewBoxClass =
        aspect === 'wide'
            ? 'h-24 w-40 rounded-lg'
            : aspect === 'avatar'
              ? 'h-20 w-20 rounded-full'
              : 'h-20 w-20 rounded-lg';

    return (
        <div className="space-y-1.5">
            <Label htmlFor={id}>{label}</Label>

            <div className="flex items-center gap-3 rounded-lg border bg-muted/20 p-2.5">
                <button
                    type="button"
                    onClick={() => inputRef.current?.click()}
                    className={`group relative flex shrink-0 items-center justify-center overflow-hidden border bg-background transition-colors hover:border-primary/60 ${previewBoxClass}`}
                    title="Seleccionar imagen"
                >
                    {displayUrl ? (
                        <img
                            src={displayUrl}
                            alt={label}
                            className="h-full w-full object-cover"
                        />
                    ) : aspect === 'avatar' ? (
                        <User className="h-7 w-7 text-muted-foreground/70" />
                    ) : (
                        <ImagePlus className="h-6 w-6 text-muted-foreground/70" />
                    )}
                </button>

                <div className="flex min-w-0 flex-1 flex-col gap-1.5">
                    {hint && (
                        <p className="text-[11px] leading-snug text-muted-foreground">
                            {hint}
                        </p>
                    )}

                    <div className="flex flex-wrap items-center gap-1.5">
                        <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            className="h-7 gap-1 px-2.5 text-xs"
                            onClick={() => inputRef.current?.click()}
                        >
                            <Upload className="h-3 w-3" />
                            {displayUrl ? 'Cambiar' : 'Subir'}
                        </Button>

                        {displayUrl && (
                            <Button
                                type="button"
                                size="sm"
                                variant="ghost"
                                className="h-7 gap-1 px-2 text-xs text-destructive hover:text-destructive"
                                onClick={() => {
                                    setLocalError(null);
                                    if (inputRef.current) {
                                        inputRef.current.value = '';
                                    }
                                    onRemove();
                                }}
                            >
                                <Trash2 className="h-3 w-3" />
                                Quitar
                            </Button>
                        )}
                    </div>

                    {file && (
                        <p className="truncate text-[11px] text-emerald-700 dark:text-emerald-300">
                            Archivo listo: {file.name}
                        </p>
                    )}
                </div>

                <input
                    ref={inputRef}
                    id={id}
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    className="hidden"
                    onChange={(e) => {
                        const nextFile = e.target.files?.[0] ?? null;
                        handleSelectedFile(nextFile);
                    }}
                />
            </div>

            <InputError message={localError ?? error} />
        </div>
    );
}
