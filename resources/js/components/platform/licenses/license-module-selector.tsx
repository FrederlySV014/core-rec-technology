import { Lock } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Checkbox } from '@/components/ui/checkbox';
import { toggleModuleWithCascade } from './license-validation';
import type { SelectableModuleItem } from './types';

interface LicenseModuleSelectorProps {
    modulesCatalog: SelectableModuleItem[];
    coreModuleIds: number[];
    selectedIds: number[];
    onChange: (nextIds: number[]) => void;
    disabled?: boolean;
}

export function LicenseModuleSelector({
    modulesCatalog,
    coreModuleIds,
    selectedIds,
    onChange,
    disabled = false,
}: LicenseModuleSelectorProps) {
    return (
        <div className="grid gap-2.5 sm:grid-cols-2">
            {modulesCatalog.map((mod) => {
                const isSelected = selectedIds.includes(mod.id);
                const isLocked =
                    disabled || mod.is_core || mod.status !== 'active';

                return (
                    <label
                        key={mod.id}
                        className={`flex items-start gap-3 rounded-lg border p-3 text-sm transition-colors ${
                            isSelected
                                ? 'border-primary/50 bg-primary/5'
                                : 'hover:bg-muted/40'
                        } ${isLocked ? 'cursor-not-allowed opacity-75' : 'cursor-pointer'}`}
                    >
                        <Checkbox
                            checked={isSelected}
                            disabled={isLocked}
                            onCheckedChange={(checked) =>
                                onChange(
                                    toggleModuleWithCascade(
                                        modulesCatalog,
                                        coreModuleIds,
                                        selectedIds,
                                        mod.id,
                                        checked === true,
                                    ),
                                )
                            }
                            className="mt-0.5"
                        />
                        <div className="min-w-0 flex-1 space-y-1">
                            <div className="flex flex-wrap items-center gap-1.5 font-medium">
                                <span>{mod.name}</span>
                                <code className="rounded bg-muted px-1 py-0.5 text-[10px]">
                                    {mod.slug}
                                </code>
                                {mod.is_core && (
                                    <Badge
                                        variant="secondary"
                                        className="text-[10px]"
                                    >
                                        <Lock className="mr-1 h-2.5 w-2.5" />
                                        Core Obligatorio
                                    </Badge>
                                )}
                                {mod.status !== 'active' && (
                                    <Badge
                                        variant="destructive"
                                        className="text-[10px]"
                                    >
                                        Inactivo
                                    </Badge>
                                )}
                            </div>
                            {mod.description && (
                                <p className="text-xs leading-snug text-muted-foreground">
                                    {mod.description}
                                </p>
                            )}
                            {mod.dependencies.length > 0 && (
                                <p className="text-[11px] text-muted-foreground">
                                    Requiere:{' '}
                                    <span className="font-medium text-foreground">
                                        {mod.dependencies
                                            .map((d) => d.name)
                                            .join(', ')}
                                    </span>
                                </p>
                            )}
                        </div>
                    </label>
                );
            })}
        </div>
    );
}
