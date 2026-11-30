import { router } from '@inertiajs/react';
import { CheckCircle2, RotateCcw, Trash2 } from 'lucide-react';
import {
    forgetFailedJob,
    retryFailedJob,
} from '@/actions/App/Http/Controllers/Platform/PlatformOperationsController';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { type FailedJobItem } from './types';

interface FailedJobsTabProps {
    jobs: FailedJobItem[];
    canManage: boolean;
    busyKey: string | null;
    setBusyKey: (key: string | null) => void;
}

export function FailedJobsTab({
    jobs,
    canManage,
    busyKey,
    setBusyKey,
}: FailedJobsTabProps) {
    const handleRetry = (uuid: string) => {
        setBusyKey(`job-retry-${uuid}`);
        router.post(
            retryFailedJob.url(uuid),
            {},
            {
                preserveScroll: true,
                onFinish: () => setBusyKey(null),
            },
        );
    };

    const handleForget = (uuid: string) => {
        setBusyKey(`job-forget-${uuid}`);
        router.delete(forgetFailedJob.url(uuid), {
            preserveScroll: true,
            onFinish: () => setBusyKey(null),
        });
    };

    if (jobs.length === 0) {
        return (
            <Card>
                <CardContent className="flex flex-col items-center justify-center py-12 text-center">
                    <CheckCircle2 className="mb-3 h-10 w-10 text-emerald-600" />
                    <p className="font-medium">Sin jobs fallidos en cola</p>
                    <p className="text-sm text-muted-foreground">
                        Todos los trabajos en segundo plano se han procesado sin
                        errores recientes.
                    </p>
                </CardContent>
            </Card>
        );
    }

    return (
        <div className="divide-y rounded-lg border bg-card">
            {jobs.map((job) => (
                <div
                    key={job.uuid}
                    className="flex flex-col justify-between gap-4 p-4 sm:flex-row sm:items-center"
                >
                    <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                            <code className="rounded bg-muted px-2 py-0.5 text-xs font-bold">
                                {job.uuid}
                            </code>
                            <Badge variant="outline">Cola: {job.queue}</Badge>
                            <Badge variant="secondary">{job.connection}</Badge>
                            <span className="text-xs text-muted-foreground">
                                {job.failed_at}
                            </span>
                        </div>
                        <p className="truncate font-mono text-xs text-destructive">
                            {job.exception_excerpt}
                        </p>
                    </div>

                    {canManage && (
                        <div className="flex shrink-0 items-center gap-2">
                            <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                className="gap-1.5"
                                disabled={busyKey !== null}
                                onClick={() => handleRetry(job.uuid)}
                            >
                                <RotateCcw className="h-3.5 w-3.5" />
                                Reintentar
                            </Button>
                            <Button
                                type="button"
                                variant="destructive"
                                size="sm"
                                className="gap-1.5"
                                disabled={busyKey !== null}
                                onClick={() => handleForget(job.uuid)}
                            >
                                <Trash2 className="h-3.5 w-3.5" />
                                Descartar
                            </Button>
                        </div>
                    )}
                </div>
            ))}
        </div>
    );
}
