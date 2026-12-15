import { ChevronLeft, ChevronRight } from 'lucide-react';
import { Button } from './Button';

interface Props {
  page: number;
  totalPages: number;
  total: number;
  pageSize: number;
  onChange: (page: number) => void;
}

export function Pagination({ page, totalPages, total, pageSize, onChange }: Props) {
  const from = total === 0 ? 0 : (page - 1) * pageSize + 1;
  const to = Math.min(page * pageSize, total);
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line px-5 py-3 text-sm text-muted">
      <span className="tabular">
        {from}–{to} de {total}
      </span>
      <div className="flex items-center gap-1">
        <Button variant="ghost" size="sm" onClick={() => onChange(page - 1)} disabled={page <= 1} icon={<ChevronLeft className="size-4" />} aria-label="Página anterior">
          Anterior
        </Button>
        <span className="tabular px-2">
          {page} / {totalPages}
        </span>
        <Button variant="ghost" size="sm" onClick={() => onChange(page + 1)} disabled={page >= totalPages} aria-label="Próxima página">
          Próxima
          <ChevronRight className="size-4" />
        </Button>
      </div>
    </div>
  );
}
